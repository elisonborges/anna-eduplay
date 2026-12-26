// AnnA EduPlay Live — v0.6.0. The existing SQLite Durable Object namespace is preserved.
const ORIGIN='https://eduplay.annaone.com.br', AUTH='https://anna-one-auditoria.elisonborg.workers.dev/v1/eduplay/context';
const VERSION='0.6.0', AUTH_REVISION='r1', MAX_PLAYERS=100, ROOM_LIFE=3*60*60*1000,TICKET_LIFE=120000;
const TIMES=[10,15,20,30,45,60,90,120],MULT=[1,2,3], AVATARS=['😀','😎','🤖','🦊','🐱','🐼','🦁','🐸','🚀','⭐','🦄','🐙'];
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const err=(error,status=400)=>json({error},status);
const clone=x=>JSON.parse(JSON.stringify(x));
const tokenOK=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{48,100}$/.test(s);
const nonceOK=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{24,100}$/.test(s);
const clean=s=>typeof s==='string'?s.trim().replace(/[<>\x00-\x1f]/g,'').slice(0,30):'';
async function hash(value){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}
const makeToken=()=>crypto.randomUUID()+crypto.randomUUID();
async function body(request,max=160000){if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw Error('JSON obrigatório');if(Number(request.headers.get('Content-Length'))>max)throw Error('Arquivo muito grande');const reader=request.body?.getReader();if(!reader)throw Error('Corpo ausente');const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});let text='',count=0;while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>max){await reader.cancel();throw Error('Arquivo muito grande')}text+=decoder.decode(value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}
export async function authorizeHost(bearer,organizationId,env={},fetcher){
 if(!bearer?.startsWith('Bearer ')||typeof organizationId!=='string'||!organizationId)return {error:'Login central necessário',status:401};
 let res,context;
 try{
  // A service Fetcher receives a Request directly, without an external signal or bound method.
  // Do not retry via a public route after the private service has failed.
  const request=new Request(AUTH,{method:'GET',headers:{Authorization:bearer,Accept:'application/json',Origin:ORIGIN},redirect:'manual'});
  res=fetcher?await fetcher(request):env.CENTRAL_AUTH?await env.CENTRAL_AUTH.fetch(request):await fetch(request);
 }catch{console.warn('eduplay_auth_transport_failed',env.CENTRAL_AUTH?'service':'public');return {error:'Portal indisponível',status:503}}
 if(!res.ok){
  if(res.status===401||res.status===403)return {error:'Acesso não autorizado',status:403};
  console.warn('eduplay_auth_upstream_status',res.status);
  return {error:'Portal indisponível',status:503};
 }
 try{context=await res.json()}catch{console.warn('eduplay_auth_invalid_response');return {error:'Portal indisponível',status:503}}
 if(context?.authenticated!==true||context.scope!=='eduplay-context-v1'||typeof context.user_id!=='string'||!Array.isArray(context.institutions))return {error:'Acesso não autorizado',status:403};
 const i=context.institutions.find(x=>x.id===organizationId&&['master','teacher','institution_admin','manager'].includes(x.role));
 if(!i)return {error:'Organização não autorizada',status:403};
 // Without a configured exact pilot ID, permit only Master in the unique AnnA One organization.
 const pilot=env.PILOT_ORG_ID?i.id===env.PILOT_ORG_ID:i.name==='AnnA One'&&context.master===true&&context.institutions.filter(x=>x.name==='AnnA One').length===1;
 if(!pilot)return {error:'EduPlay Live está em piloto exclusivo AnnA One',status:403};
 return {userId:context.user_id,organizationId:i.id,master:context.master===true,role:i.role};
}
function cors(request,response){const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');headers.set('Vary','Origin');if(request.headers.get('Origin')===ORIGIN){headers.set('Access-Control-Allow-Origin',ORIGIN);headers.set('Access-Control-Allow-Methods','GET,POST,OPTIONS');headers.set('Access-Control-Allow-Headers','Content-Type, Authorization')}return new Response(response.body,{status:response.status,headers})}
async function internal(stub,path,data){return stub.fetch('https://room/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin'),reply=(r)=>cors(request,r);
 if(origin&&origin!==ORIGIN)return reply(err('Origem não autorizada',403));
 if(request.method==='OPTIONS')return reply(new Response(null,{status:origin===ORIGIN?204:403}));
 if(url.pathname==='/health'&&request.method==='GET')return reply(json({service:'anna-eduplay-live',version:VERSION,authRevision:AUTH_REVISION,gamesRevision:'r8b',missionsRevision:'r10',lessonsRevision:'r11',studiesRevision:'r12b',classroomRevision:'r13',authBinding:Boolean(env.CENTRAL_AUTH),ready:Boolean(env.SESSIONS),pilot:'AnnA One',maxParticipants:MAX_PLAYERS},env.SESSIONS?200:503));
 if(!env.SESSIONS)return reply(err('Servidor indisponível',503));
 if(url.pathname.startsWith('/games/')||url.pathname.startsWith('/missions/')||url.pathname.startsWith('/lessons/')||url.pathname.startsWith('/studies/'))return reply(await gameGateway(request,env,url.pathname));
 if(url.pathname==='/sessions'&&request.method==='POST'){
  let input;try{input=await body(request,4096)}catch{return reply(err('Requisição inválida'))}
  if(!nonceOK(input?.requestId)||!['individual','team'].includes(input?.participation))return reply(err('Configuração inválida'));
  const actor=await authorizeHost(request.headers.get('Authorization'),input.organizationId,env);if(actor.error)return reply(err(actor.error,actor.status));
  if(input.simulation===true&&!actor.master)return reply(err('Sala de teste exclusiva Master',403));
  // Deterministic candidate sequence makes retries safe even after an uncertain response.
  for(let attempt=0;attempt<8;attempt++){
   const key=await hash(actor.userId+':'+actor.organizationId+':'+input.requestId+':'+attempt),pin=String(parseInt(key.slice(0,8),16)%900000+100000);
   const stub=env.SESSIONS.get(env.SESSIONS.idFromName(pin));
   try{const res=await internal(stub,'init',{pin,actor,requestId:input.requestId,participation:input.participation,simulation:input.simulation===true});if(res.ok)return reply(res);if(res.status!==409)return reply(res)}catch{return reply(err('Resultado incerto. Tente novamente com a mesma solicitação.',503))}
  }return reply(err('Não foi possível reservar um PIN',503));
 }
 const match=url.pathname.match(/^\/sessions\/(\d{6})\/(config|join|connect|host-ticket|command)$/);
 if(!match)return reply(err('Rota não encontrada',404));
 const [,pin,action]=match,stub=env.SESSIONS.get(env.SESSIONS.idFromName(pin));
 if(action==='connect'){
  if(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||origin!==ORIGIN)return reply(err('Conexão não autorizada',403));
  return stub.fetch(new Request('https://room/connect',{headers:{Upgrade:'websocket',Origin:ORIGIN}}));
 }
 if(action==='config'&&request.method==='GET')return reply(await stub.fetch('https://room/config'));
 if(request.method!=='POST')return reply(err('Método não permitido',405));
 let input;try{input=await body(request,action==='command'?160000:4096)}catch{return reply(err('Requisição inválida'))}
 if(action==='join')return reply(await internal(stub,'join',input));
 if(action==='host-ticket'||action==='command'){
  const actor=await authorizeHost(request.headers.get('Authorization'),input?.organizationId,env);if(actor.error)return reply(err(actor.error,actor.status));
  return reply(await internal(stub,action,{...input,actor}));
 }return reply(err('Rota não encontrada',404));
}};
export function newRoom(input,now=Date.now()){
 return {format:'eduplay-room-v2',pin:input.pin,ownerId:input.actor.userId,organizationId:input.actor.organizationId,requestId:input.requestId,participation:input.participation,simulation:Boolean(input.simulation),createdAt:now,expiresAt:now+ROOM_LIFE,phase:'waiting',locked:false,questions:[],mode:'full',index:-1,deadline:0,participants:{},commands:[],hostTicket:null,revision:0,finishedAt:null};
}
export const expired=(room,now=Date.now())=>now>=room.expiresAt;
const owner=(room,actor)=>actor?.userId===room.ownerId&&actor?.organizationId===room.organizationId;
const validQuestion=q=>q&&typeof q.prompt==='string'&&q.prompt.trim()&&q.prompt.length<=300&&Array.isArray(q.options)&&[2,4].includes(q.options.length)&&q.options.every(x=>typeof x==='string'&&x.trim()&&x.length<=180)&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length;
export function normalizeQuestions(qs){if(!Array.isArray(qs)||!qs.length||qs.length>100||!qs.every(validQuestion))throw Error('Quiz inválido (1 a 100 perguntas válidas)');return qs.map(q=>({prompt:q.prompt,options:q.options.slice(),correct:q.correct,timeLimit:TIMES.includes(Number(q.timeLimit))?Number(q.timeLimit):30,pointsMultiplier:MULT.includes(Number(q.pointsMultiplier))?Number(q.pointsMultiplier):1}))}
const finalPhase=room=>['finished','cancelled'].includes(room.phase);
export function advanceClock(room,now=Date.now()){
 if(!room||finalPhase(room))return room;
 if(expired(room,now))return {...room,phase:'finished',finishedAt:now,deadline:0,locked:true,revision:room.revision+1};
 if(room.phase==='question'&&now>=room.deadline)return {...room,phase:'reveal',deadline:0,revision:room.revision+1};
 return room;
}
export function hostCommand(room,input,now=Date.now()){
 if(!owner(room,input.actor))return {room,error:'Anfitrião não autorizado',status:403};
 if(!nonceOK(input.commandId))return {room,error:'Comando inválido',status:400};
 if(room.commands.includes(input.commandId))return {room,duplicate:true};
 if(expired(room,now)||finalPhase(room))return {room,error:'Sala encerrada',status:409};if(room.commands.length>=1000)return {room,error:'Limite de comandos da sala atingido',status:409};
 let next=clone(room);
 if(input.command==='prepare'){
  if(room.phase!=='waiting')return {room,error:'Quiz já preparado',status:409};
  try{next.questions=normalizeQuestions(input.questions)}catch(e){return {room,error:e.message,status:400}}
  next.mode=input.mode==='buttons'?'buttons':'full';next.phase='ready';next.locked=true;
 }else if(input.command==='next'){
  if(!['ready','reveal'].includes(room.phase))return {room,error:'Revele a resposta antes de avançar',status:409};
  if(room.index+1>=room.questions.length){next.phase='finished';next.finishedAt=now;next.deadline=0}
  else{next.index++;next.phase='question';next.deadline=now+next.questions[next.index].timeLimit*1000}
 }else if(input.command==='reveal'){
  if(room.phase!=='question')return {room,error:'Nenhuma pergunta aberta',status:409};next.phase='reveal';next.deadline=0;
 }else if(input.command==='lock'){
  if(room.phase!=='waiting')return {room,error:'Sala em andamento',status:409};next.locked=input.locked===true;
 }else if(input.command==='finish'){
  next.phase=room.index<0?'cancelled':'finished';next.deadline=0;next.finishedAt=now;next.locked=true;
 }else return {room,error:'Comando desconhecido',status:400};
 next.commands.push(input.commandId);next.revision++;return {room:next};
}
export async function joinRoom(room,input,now=Date.now()){
 if(!tokenOK(input?.token))return {room,error:'Token de reconexão inválido',status:400};
 const digest=await hash(input.token),id=digest.slice(0,24),old=room.participants[id];
 if(old&&old.hash===digest&&!expired(room,now))return {room,id,reconnected:true};
 if(expired(room,now)||room.phase!=='waiting'||room.locked)return {room,error:'Sala fechada ou partida já iniciada',status:409};
 if(Object.keys(room.participants).length>=MAX_PLAYERS)return {room,error:'Sala cheia',status:429};
 const name=clean(input.name),members=room.participation==='team'&&Array.isArray(input.members)?input.members.map(clean):[];
 if(!name||room.participation==='team'&&(members.length<2||members.length>8||members.some(x=>!x)))return {room,error:'Apelido ou equipe inválidos',status:400};
 if(Object.values(room.participants).some(p=>p.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR')))return {room,error:'Apelido já usado nesta sala',status:409};
 const next=clone(room);next.participants[id]={id,hash:digest,name,members,avatar:AVATARS.includes(input.avatar)?input.avatar:AVATARS[0],score:0,answers:{},joinedAt:now};next.revision++;return {room:next,id};
}
export function acceptAnswer(room,id,input,now=Date.now()){
 const p=room.participants[id];if(!p)return {room,error:'Participante não reconhecido'};
 if(input.index!==room.index)return {room,error:'Pergunta diferente da atual'};
 if(Object.hasOwn(p.answers,String(input.index)))return {room,duplicate:true};
 if(room.phase!=='question'||now>=room.deadline||expired(room,now))return {room,error:'Prazo encerrado'};
 const q=room.questions[room.index];if(!Number.isInteger(input.choice)||input.choice<0||input.choice>=q.options.length)return {room,error:'Alternativa inválida'};
 const next=clone(room),player=next.participants[id];player.answers[room.index]=input.choice;if(input.choice===q.correct)player.score+=1000*q.pointsMultiplier;next.revision++;return {room:next};
}
export function snapshot(room,role,id,online=new Set(),now=Date.now()){
 const r=room,players=Object.values(r.participants),host=role==='host',current=r.questions[r.index],p=r.participants[id],reveal=r.phase==='reveal'||r.phase==='finished';
 const out={type:'snapshot',pin:r.pin,phase:r.phase,participation:r.participation,simulation:r.simulation,locked:r.locked,count:r.questions.length,index:r.index,deadline:r.deadline,serverNow:now,mode:r.mode,playerCount:players.length,answeredCount:r.index>=0?players.filter(x=>Object.hasOwn(x.answers,String(r.index))).length:0,revision:r.revision};
 if(host){out.roster=players.map(x=>({id:x.id,name:x.name,avatar:x.avatar,members:x.members,score:x.score,online:online.has(x.id)}));out.host=true}
 if(p){out.me={id:p.id,name:p.name,avatar:p.avatar,members:p.members,answered:Object.hasOwn(p.answers,String(r.index)),score:reveal?p.score:null}}
 if(current&&(r.phase==='question'||reveal)){out.question={prompt:host||r.mode==='full'?current.prompt:null,options:host||r.mode==='full'?current.options:null,answerCount:current.options.length,multiplier:current.pointsMultiplier};if(reveal)out.question.correct=current.correct}
 if(reveal){out.leaderboard=players.map(x=>({name:x.name,avatar:x.avatar,score:x.score})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'pt-BR')).slice(0,10)}
 return out;
}
export class EduPlayRoom{
 constructor(state){this.state=state;this.room=null;this.queue=Promise.resolve();this.ready=state.blockConcurrencyWhile(async()=>{this.room=await state.storage.get('room-v2')||null;this.legacy=Boolean(await state.storage.get('room'))})}
 serial(fn){const job=this.queue.then(async()=>{await this.ready;return fn()});this.queue=job.catch(()=>{});return job}
 async save(next){const previous=this.room;await this.state.storage.put('room-v2',next);this.room=next;if(previous&&previous.phase===next.phase&&previous.deadline===next.deadline)return;try{if(!finalPhase(next))await this.state.storage.setAlarm(next.phase==='question'?Math.min(next.deadline,next.expiresAt):next.expiresAt);else await this.state.storage.deleteAlarm()}catch{/* Every event independently enforces the deadline. */}}
 sockets(){return this.state.getWebSockets()}
 attached(ws){try{return ws.deserializeAttachment()||{role:'pending'}}catch{return {role:'pending'}}}
 online(){return new Set(this.sockets().map(ws=>this.attached(ws)).filter(x=>x.role==='student').map(x=>x.id))}
 send(ws,value){try{ws.send(JSON.stringify(value))}catch{}}
 broadcast(hostOnly=false){const online=this.online(),time=Date.now();for(const ws of this.sockets()){const a=this.attached(ws);if(a.role==='host'&&time>=a.leaseUntil){try{ws.close(1008,'Renovar autorização')}catch{}continue}if(a.role==='host'||!hostOnly&&a.role==='student')this.send(ws,snapshot(this.room,a.role,a.id,online,time))}}
 async clock(){if(!this.room)return;const next=advanceClock(this.room);if(next!==this.room){await this.save(next);this.broadcast()}}
 async fetch(request){return this.serial(async()=>{
  const action=new URL(request.url).pathname;
  if(action.startsWith('/games/')||action.startsWith('/missions/')||action.startsWith('/lessons/')||action.startsWith('/studies/')){if(this.room||this.legacy)return err('Objeto de sala reservado',409);const kind=action.startsWith('/studies/')?'studies':action.startsWith('/lessons/')?'lessons':action.startsWith('/missions/')?'missions':'games';return gameStorage(this.state.storage,action.slice(kind.length+2),await request.json(),Date.now(),kind);}
  if(action==='/init'){
   const input=await request.json();if(this.legacy)return err('PIN reservado',409);
   if(this.room){if(owner(this.room,input.actor)&&this.room.requestId===input.requestId&&this.room.participation===input.participation&&this.room.simulation===Boolean(input.simulation)&&!expired(this.room))return json({pin:this.room.pin,simulation:this.room.simulation,reused:true});return err('PIN reservado',409)}
   await this.save(newRoom(input));return json({pin:this.room.pin,simulation:this.room.simulation,reused:false},201);
  }
  if(!this.room)return err('Sala não encontrada',404);await this.clock();
  if(expired(this.room))return err('Sala expirada',410);
  if(action==='/config'){if(this.room.phase!=='waiting'||this.room.locked)return err('Sala fechada ou partida já iniciada',409);return json({participation:this.room.participation,phase:'waiting',simulation:this.room.simulation})}
  if(action==='/join'){const r=await joinRoom(this.room,await request.json());if(r.error)return err(r.error,r.status);if(r.room!==this.room){await this.save(r.room);this.broadcast(true)}return json({id:r.id,reconnected:Boolean(r.reconnected)})}
  if(action==='/host-ticket'){const i=await request.json();if(!owner(this.room,i.actor))return err('Anfitrião não autorizado',403);const token=makeToken(),next=clone(this.room);next.hostTicket={hash:await hash(token),expiresAt:Date.now()+TICKET_LIFE};await this.save(next);return json({token,expiresAt:next.hostTicket.expiresAt,snapshot:snapshot(this.room,'host',null,this.online())})}
  if(action==='/command'){const i=await request.json(),r=hostCommand(this.room,i);if(r.error)return err(r.error,r.status);if(r.room!==this.room){await this.save(r.room);this.broadcast()}return json({duplicate:Boolean(r.duplicate),snapshot:snapshot(this.room,'host',null,this.online())})}
  if(action==='/connect'&&request.headers.get('Upgrade')==='websocket'){
   const now=Date.now();let pending=0;for(const ws of this.sockets()){const a=this.attached(ws);if(a.role==='pending'){if(now-a.since>10000){try{ws.close(1008,'Autenticação pendente')}catch{}}else pending++}}
   if(pending>=8||this.sockets().length>MAX_PLAYERS+12)return err('Servidor ocupado',429);
   const pair=new WebSocketPair(),client=pair[0],server=pair[1];this.state.acceptWebSocket(server);server.serializeAttachment({role:'pending',since:now});return new Response(null,{status:101,webSocket:client});
  }return err('Rota inválida',404)
 })}
 async webSocketMessage(ws,raw){return this.serial(async()=>{
  if(!this.room||typeof raw!=='string'||raw.length>4096)return;await this.clock();const a=this.attached(ws);if(expired(this.room)){ws.close(1008,'Sala expirada');return}
  let input;try{input=JSON.parse(raw)}catch{return}
  if(a.role==='pending'){
   if(Date.now()-a.since>10000||input?.type!=='auth'||!tokenOK(input.token)){ws.close(1008,'Autenticação inválida');return}
   const digest=await hash(input.token);let verified;
   if(input.role==='host'&&this.room.hostTicket?.hash===digest&&Date.now()<this.room.hostTicket.expiresAt){verified={role:'host',leaseUntil:this.room.hostTicket.expiresAt};const next=clone(this.room);next.hostTicket=null;await this.save(next)}
   else if(input.role==='student'){const id=digest.slice(0,24);if(this.room.participants[id]?.hash===digest)verified={role:'student',id}}
   if(!verified){ws.close(1008,'Credencial inválida');return}
   // A reconnection replaces only its matching previous socket, never another participant.
   for(const other of this.sockets()){if(other===ws)continue;const old=this.attached(other);if((verified.role==='host'&&old.role==='host')||(verified.role==='student'&&old.role==='student'&&old.id===verified.id)){try{other.close(4001,'Conexão substituída')}catch{}}}
   ws.serializeAttachment(verified);this.send(ws,snapshot(this.room,verified.role,verified.id,this.online()));this.broadcast(true);return;
  }
  if(a.role==='host'){if(Date.now()>=a.leaseUntil)ws.close(1008,'Renovar autorização');return}
  if(a.role==='student'&&input.type==='answer'){const r=acceptAnswer(this.room,a.id,input);if(r.error){this.send(ws,{type:'answerRejected',error:r.error});return}if(r.room!==this.room)await this.save(r.room);this.send(ws,{type:'answerReceived',index:input.index,duplicate:Boolean(r.duplicate)});this.broadcast(true)}
 })}
 async webSocketClose(ws){return this.serial(async()=>{try{ws.close()}catch{}if(this.room)this.broadcast(true)})}
 async webSocketError(ws){return this.webSocketClose(ws)}
 async alarm(){return this.serial(()=>this.clock())}
}

// Interactive Games: private pilot directory in a separate named SQLite DO.
// The existing room namespace, room storage keys, class and migration stay intact.
const GAME_PATHS=['read','sync','publish','list','revoke','open','inspect'];
const GAME_FORMAT='anna-eduplay-interactive-v1',GAME_TYPES=['association','memory','classification'];
const gameToken=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const gameId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const sameGame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function gameText(x,max,optional=false){if(optional&&(x===undefined||x===null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Texto inválido');return x.trim()}
const uniqueGame=xs=>new Set(xs.map(x=>x.normalize('NFKC').trim().toLocaleLowerCase('pt-BR'))).size===xs.length;
export function sanitizeGame(x){
 if(!x||x.format!==GAME_FORMAT||!GAME_TYPES.includes(x.type))throw Error('Formato inválido');
 const type=x.type,title=gameText(x.title,80),instructions=gameText(x.instructions,240),subject=gameText(x.subject,60,true),grade=gameText(x.grade,40,true);
 if(!Array.isArray(x.entries)||x.entries.length<2||x.entries.length>(type==='classification'?20:12))throw Error('Itens inválidos');
 const entries=x.entries.map(e=>({left:gameText(e?.left,80),right:gameText(e?.right,80)}));
 const groups=[...new Set(entries.map(e=>e.right))];
 if(!uniqueGame(entries.map(e=>e.left))||(type==='classification'?groups.length<2||groups.length>8||!uniqueGame(groups):!uniqueGame(entries.map(e=>e.right))))throw Error('Correspondências inválidas');
 return {format:GAME_FORMAT,type,title,instructions,subject,grade,entries};
}
const gameDate=x=>typeof x==='string'&&x.length<=30&&Number.isFinite(Date.parse(x));
function gameRecord(x){
 if(!gameId(x?.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!gameDate(x.createdAt)||!gameDate(x.updatedAt)||!(x.archivedAt===null||gameDate(x.archivedAt)))throw Error('Registro inválido');
 return {...sanitizeGame(x),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
}
function gameRecords(xs){if(!Array.isArray(xs)||xs.length>200)throw Error('Limite de 200 jogos');const result=xs.map(gameRecord);if(new Set(result.map(x=>x.id)).size!==result.length)throw Error('Identificador duplicado');return result.sort((a,b)=>a.id.localeCompare(b.id))}
async function gameGateway(request,env,path){
 const kind=path.startsWith('/studies/')?'studies':path.startsWith('/lessons/')?'lessons':path.startsWith('/missions/')?'missions':'games',action=path.slice(kind.length+2);
 if(!GAME_PATHS.includes(action))return err('Rota não encontrada',404);
 if(request.method!=='POST')return err('Método não permitido',405);
 let input;try{input=await body(request,action==='sync'?2000000:8192)}catch{return err('Requisição inválida')}
 if(!input||typeof input!=='object'||Array.isArray(input))return err('Requisição inválida');
 let actor;
 if(action!=='open'){
  if(!env.CENTRAL_AUTH)return err('Portal indisponível',503);
  actor=await authorizeHost(request.headers.get('Authorization'),input.organizationId,env);if(actor.error)return err(actor.error,actor.status);
 }
 try{
  const stub=env.SESSIONS.get(env.SESSIONS.idFromName(kind==='studies'?'study-lab-pilot-v1':kind==='lessons'?'interactive-lessons-pilot-v1':kind==='missions'?'mission-lab-pilot-v1':'interactive-games-pilot-v1'));
  return await internal(stub,kind+'/'+action,{input,actor});
 }catch{return err('Resultado incerto. Confira a nuvem antes de repetir.',503)}
}
/** @param {any} storage @param {string} key @param {(xs:any)=>any[]} [recordReader] */
async function gameLibrary(storage,key,recordReader=gameRecords){
 const meta=await storage.get(key+':meta');
 if(!meta)return {revision:0,records:[]};
 const records=[];
 for(let i=0;i<meta.chunks;i++)records.push(...await storage.get(key+':'+i));
 return {revision:meta.revision,records:recordReader(records)};
}
async function gameSave(storage,key,revision,records){
 // Chunked values stay well below the SQLite value limit. Atomic multikey put.
 const chunks=[];let part=[];
 for(const r of records){if(part.length&&new TextEncoder().encode(JSON.stringify([...part,r])).length>64000){chunks.push(part);part=[]}part.push(r)}
 if(part.length)chunks.push(part);
 /** @type {Record<string,any>} */
 const writes={[key+':meta']:{revision,chunks:chunks.length}};chunks.forEach((x,i)=>writes[key+':'+i]=x);
 await storage.put(writes);
}
function pubView(p,digest,now){return {id:digest,gameId:p.gameId,version:p.version,title:p.activity.title,createdAt:p.createdAt,expiresAt:p.expiresAt,revokedAt:p.revokedAt,status:p.revokedAt?'revoked':now>=p.expiresAt?'expired':'active'}}
const gamePublic=(p,now)=>p&&!p.revokedAt&&now<p.expiresAt;
export async function gameStorage(storage,action,{actor,input},now=Date.now(),kind='games'){
 const isMission=kind==='missions',prefix=kind+':pub:',recordReader=kind==='studies'?serverStudyRecords:kind==='lessons'?serverLessonRecords:isMission?serverMissionRecords:gameRecords,sanitizer=kind==='studies'?sanitizeStudy:kind==='lessons'?(x=>sanitizeLesson(x,sanitizeGame,missionQuiz)):isMission?(x=>sanitizeMission(x,sanitizeGame)):sanitizeGame;
 if(!input||!GAME_PATHS.includes(action))return err('Requisição inválida');
 if(action==='open'){
  if(!gameToken(input.token))return err('Link inválido ou indisponível',404);
  const p=await storage.get(prefix+await hash(input.token));
  if(!gamePublic(p,now))return err('Link expirado, revogado ou indisponível',404);
  return json({activity:sanitizer(p.activity),expiresAt:p.expiresAt});
 }
 if(!actor||!actor.userId||!actor.organizationId||!['master','teacher','institution_admin','manager'].includes(actor.role))return err('Não autorizado',403);
 if(action==='inspect'){
  if(!gameToken(input.token))return err('Publicação não encontrada',404);
  const digest=await hash(input.token),p=await storage.get(prefix+digest);
  if(!gamePublic(p,now)||p.org!==actor.organizationId||!actor.master&&p.owner!==actor.userId)return err('Publicação não encontrada',404);
  return json({kind,id:digest,title:p.activity.title,version:p.version,expiresAt:p.expiresAt});
 }
 const key=kind+':lib:'+await hash(JSON.stringify([actor.organizationId,actor.userId]));
 // Direct internal calls are isolated from public routes; all actor fields come from Portal context.
 if(action==='read')return json(await gameLibrary(storage,key,recordReader));
 if(action==='sync'){
  let records;try{records=recordReader(input.records)}catch(e){return err(e.message)}
  const old=await gameLibrary(storage,key,recordReader);
  if(sameGame(old.records,records))return json(old);
  if(input.revision!==old.revision)return err('Versão da nuvem alterada. Sincronize novamente.',409);
  for(const record of old.records){
   const next=records.find(x=>x.id===record.id);
   if(!next||next.createdAt!==record.createdAt||next.version<record.version||next.version===record.version&&!sameGame(record,next))return err('Conflito de versão. Nenhum jogo foi substituído.',409);
  }
  await gameSave(storage,key,old.revision+1,records);return json({revision:old.revision+1,records});
 }
 if(action==='publish'){
  if(!gameToken(input.token)||!gameId(input.id)||!Number.isSafeInteger(input.version)||!(kind==='studies'?[1,7,30,90,180,365]:[1,7,30]).includes(input.days))return err('Publicação inválida');
  const digest=await hash(input.token),pubKey=prefix+digest,prior=await storage.get(pubKey);
  if(prior)return prior.owner===actor.userId&&prior.org===actor.organizationId&&prior.gameId===input.id&&prior.version===input.version&&gamePublic(prior,now)?json(pubView(prior,digest,now)):err('Identificador indisponível',409);
  const lib=await gameLibrary(storage,key,recordReader),record=lib.records.find(x=>x.id===input.id);
  if(!record||record.archivedAt||record.version!==input.version)return err('Sincronize a versão ativa antes de publicar.',409);
  const p={owner:actor.userId,org:actor.organizationId,gameId:record.id,version:record.version,activity:sanitizer(record),createdAt:now,expiresAt:now+input.days*86400000,revokedAt:null};
  await storage.put(pubKey,p);return json(pubView(p,digest,now),201);
 }
 if(action==='revoke'){
  if(!gameToken(input.id))return err('Publicação inválida');
  const pubKey=prefix+input.id,p=await storage.get(pubKey);
  if(!p||p.org!==actor.organizationId||!actor.master&&p.owner!==actor.userId)return err('Publicação não encontrada',404);
  if(!p.revokedAt){p.revokedAt=now;await storage.put(pubKey,p)}
  return json(pubView(p,input.id,now));
 }
 if(action==='list'){
  const start=typeof input.cursor==='string'&&input.cursor.startsWith(prefix)&&gameToken(input.cursor.slice(prefix.length))?input.cursor:undefined;
  const items=await storage.list({prefix,limit:100,...(start?{startAfter:start}:{})});
  const publications=[...items].filter(([,p])=>p.org===actor.organizationId&&(actor.master||p.owner===actor.userId)).map(([k,p])=>pubView(p,k.slice(prefix.length),now));
  return json({publications,cursor:items.size===100?[...items.keys()].at(-1):null});
 }
 return err('Rota não encontrada',404);
}

// Shared Mission Lab format, also included verbatim in the Worker release.
export const MISSION_FORMAT='anna-eduplay-mission-v1',MISSION_TYPES=['task','quiz','game','robot'];
export const MISSION_LIMIT=40;
const missionText=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo vazio ou acima do limite.');return x.trim()};
const missionInt=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
export function robotMove(board,state,command){
 if(!['F','L','R'].includes(command))return {error:'Comando inválido.'};
 const directions=['N','E','S','W'],dir=directions.indexOf(state.direction);
 if(command==='L'||command==='R')return {...state,direction:directions[(dir+(command==='L'?3:1))%4]};
 const row=Math.floor((state.cell-1)/5),col=(state.cell-1)%5,delta=[[-1,0],[0,1],[1,0],[0,-1]][dir],r=row+delta[0],c=col+delta[1];
 if(r<0||r>=5||c<0||c>=5)return {error:'O robô saiu do tabuleiro.'};
 const cell=r*5+c+1;if(board.obstacles.includes(cell))return {error:'O robô encontrou um obstáculo.'};return {cell,direction:state.direction};
}
export function robotProgram(board,commands){
 if(!Array.isArray(commands)||!commands.length||commands.length>board.maxCommands)return {ok:false,error:'Informe de 1 a '+board.maxCommands+' comandos.',trail:[]};
 let state={cell:board.start,direction:board.direction};const trail=[state];
 for(const cmd of commands){const next=robotMove(board,state,cmd);if(next.error)return {ok:false,error:next.error,trail};state=next;trail.push(state)}
 return {ok:state.cell===board.goal,error:state.cell===board.goal?'':'O robô ainda não chegou ao destino.',trail};
}
export function robotReachable(board){
 const queue=[{cell:board.start,direction:board.direction,depth:0}],seen=new Set();
 for(let i=0;i<queue.length;i++){const a=queue[i],key=a.cell+':'+a.direction;if(seen.has(key))continue;seen.add(key);if(a.cell===board.goal)return true;if(a.depth>=board.maxCommands)continue;
  for(const cmd of ['F','L','R']){const b=robotMove(board,a,cmd);if(!b.error)queue.push({...b,depth:a.depth+1})}}
 return false;
}
export function normalizeBoard(x){
 if(!x||!missionInt(x.start,1,25)||!missionInt(x.goal,1,25)||x.start===x.goal||!['N','E','S','W'].includes(x.direction)||!missionInt(x.maxCommands,1,20)||!Array.isArray(x.obstacles)||x.obstacles.length>12||x.obstacles.some(o=>!missionInt(o,1,25)||o===x.start||o===x.goal)||new Set(x.obstacles).size!==x.obstacles.length)throw Error('Tabuleiro inválido: use células 1 a 25 e até 12 obstáculos distintos.');
 const board={start:x.start,goal:x.goal,direction:x.direction,maxCommands:x.maxCommands,obstacles:[...x.obstacles].sort((a,b)=>a-b)};
 if(!robotReachable(board))throw Error('Não há caminho até o destino com esse limite de comandos.');return board;
}
function missionResource(value){
 if(value==null||value==='')return '';
 try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.hostname==='labpc.annaone.com.br'&&!u.port&&u.href.length<=240)return u.href}catch{}
 throw Error('Use apenas um endereço HTTPS de atividade do LabPC (sem parâmetros).');
}
export function missionQuiz(x){
 if(!x||!Array.isArray(x.questions)||x.questions.length<1||x.questions.length>10)throw Error('Escolha um quiz com 1 a 10 perguntas.');
 return {title:missionText(x.title,100),questions:x.questions.map(q=>{if(!q||!Array.isArray(q.options)||![2,4].includes(q.options.length)||!missionInt(q.correct,0,q.options.length-1))throw Error('Pergunta sem gabarito válido.');return {prompt:missionText(q.prompt,300),options:q.options.map(a=>missionText(a,180)),correct:q.correct}})};
}
export function sanitizeMission(x,gameSanitizer){
 if(!x||x.format!==MISSION_FORMAT||!Array.isArray(x.steps)||x.steps.length<1||x.steps.length>8)throw Error('Informe de uma a oito etapas.');
 const title=missionText(x.title,100),objective=missionText(x.objective,300),subject=missionText(x.subject,80,true),grade=missionText(x.grade,60,true);
 const steps=x.steps.map(s=>{
  if(!s||!MISSION_TYPES.includes(s.type))throw Error('Tipo de etapa inválido.');
  const base={type:s.type,title:missionText(s.title,80),instructions:missionText(s.instructions,300)};
  if(s.type==='task'){if(!Array.isArray(s.items)||s.items.length<1||s.items.length>6)throw Error('Informe de um a seis itens de verificação.');const items=s.items.map(i=>missionText(i,140));if(new Set(items.map(i=>i.toLocaleLowerCase('pt-BR'))).size!==items.length)throw Error('Itens repetidos.');return {...base,items,resource:missionResource(s.resource)}}
  if(s.type==='quiz')return {...base,quiz:missionQuiz(s.quiz)};
  if(s.type==='game')return {...base,game:gameSanitizer(s.game)};
  return {...base,board:normalizeBoard(s.board)};
 });
 const result={format:MISSION_FORMAT,title,objective,subject,grade,steps};
 if(new TextEncoder().encode(JSON.stringify(result)).length>48000)throw Error('Missão acima do limite de conteúdo.');return result;
}

function serverMissionRecords(xs){
 if(!Array.isArray(xs)||xs.length>MISSION_LIMIT)throw Error('Limite de 40 missões.');
 const records=xs.map(x=>{
  if(!gameId(x?.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!gameDate(x.createdAt)||!gameDate(x.updatedAt)||!(x.archivedAt===null||gameDate(x.archivedAt)))throw Error('Registro inválido.');
  return {...sanitizeMission(x,sanitizeGame),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(records.map(x=>x.id)).size!==records.length||new TextEncoder().encode(JSON.stringify(records)).length>1500000)throw Error('Acervo duplicado ou acima do limite.');return records;
}

// Shared Interactive Lessons validation; included verbatim in the Live Worker.
export const LESSON_FORMAT='anna-eduplay-lesson-v1',LESSON_LIMIT=40,LESSON_TYPES=['reading','reflection','quiz','game'];
const lessonText=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo vazio ou acima do limite.');return x.trim()};
export function sanitizeLesson(x,gameSanitizer,quizSanitizer){
 if(!x||x.format!==LESSON_FORMAT||!Array.isArray(x.steps)||x.steps.length<1||x.steps.length>12)throw Error('Informe de uma a doze páginas.');
 const title=lessonText(x.title,100),objective=lessonText(x.objective,300),subject=lessonText(x.subject,80,true),grade=lessonText(x.grade,60,true);
 const steps=x.steps.map(s=>{
  if(!s||!LESSON_TYPES.includes(s.type))throw Error('Tipo de página inválido.');
  const base={type:s.type,title:lessonText(s.title,80),instructions:lessonText(s.instructions,1200)};
  if(s.type==='quiz')return {...base,quiz:quizSanitizer(s.quiz)};
  if(s.type==='game')return {...base,game:gameSanitizer(s.game)};
  if(s.type==='reflection')return {...base,prompt:lessonText(s.prompt,300)};
  let resource='';
  if(s.resource){try{const u=new URL(s.resource);if(u.protocol==='https:'&&u.hostname==='labpc.annaone.com.br'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href.length<=240)resource=u.href}catch{}if(!resource)throw Error('Use um endereço HTTPS de atividade do LabPC (sem parâmetros).')}
  return {...base,example:lessonText(s.example,600,true),resource};
 });
 const result={format:LESSON_FORMAT,title,objective,subject,grade,steps};
 if(new TextEncoder().encode(JSON.stringify(result)).length>48000)throw Error('Aula acima do limite de conteúdo.');return result;
}

function serverLessonRecords(xs){
 if(!Array.isArray(xs)||xs.length>LESSON_LIMIT)throw Error('Limite de 40 aulas.');
 const records=xs.map(x=>{
  if(!gameId(x?.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!gameDate(x.createdAt)||!gameDate(x.updatedAt)||!(x.archivedAt===null||gameDate(x.archivedAt)))throw Error('Registro inválido.');
  return {...sanitizeLesson(x,sanitizeGame,missionQuiz),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(records.map(x=>x.id)).size!==records.length||new TextEncoder().encode(JSON.stringify(records)).length>1500000)throw Error('Acervo duplicado ou acima do limite.');return records;
}

// Shared Study Lab canonical content; embedded verbatim in Live Worker.
export const STUDY_FORMAT='anna-eduplay-study-v1',STUDY_LIMIT=40,STUDY_CARD_LIMIT=30;
const studyText=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo ausente ou acima do limite.');return x.trim()};
export function sanitizeStudy(x){
 if(!x||x.format!==STUDY_FORMAT||!Array.isArray(x.cards)||!x.cards.length||x.cards.length>STUDY_CARD_LIMIT)throw Error('Informe de 1 a 30 cartões.');
 const title=studyText(x.title,100),objective=studyText(x.objective,300),subject=studyText(x.subject,80,true),grade=studyText(x.grade,60,true);
 const cards=x.cards.map(c=>{
  if(!c||!['flash','choice'].includes(c.type))throw Error('Tipo de cartão inválido.');
  const base={type:c.type,prompt:studyText(c.prompt,300),explanation:studyText(c.explanation,500,true)};
  if(c.type==='flash')return {...base,answer:studyText(c.answer,500)};
  if(!Array.isArray(c.options)||![2,4].includes(c.options.length)||!Number.isInteger(c.correct)||c.correct<0||c.correct>=c.options.length)throw Error('Alternativas ou resposta correta inválidas.');
  const options=c.options.map(o=>studyText(o,180));if(new Set(options.map(o=>o.toLocaleLowerCase('pt-BR'))).size!==options.length)throw Error('Alternativas duplicadas.');
  return {...base,options,correct:c.correct};
 });
 const result={format:STUDY_FORMAT,title,objective,subject,grade,cards};
 if(new TextEncoder().encode(JSON.stringify(result)).length>48000)throw Error('Baralho acima do limite.');return result;
}

function serverStudyRecords(xs){
 if(!Array.isArray(xs)||xs.length>STUDY_LIMIT)throw Error('Limite de 40 baralhos.');
 const records=xs.map(x=>{
  if(!gameId(x?.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!gameDate(x.createdAt)||!gameDate(x.updatedAt)||!(x.archivedAt===null||gameDate(x.archivedAt)))throw Error('Registro inválido.');
  return {...sanitizeStudy(x),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(records.map(x=>x.id)).size!==records.length||new TextEncoder().encode(JSON.stringify(records)).length>1500000)throw Error('Acervo duplicado ou acima do limite.');return records;
}
