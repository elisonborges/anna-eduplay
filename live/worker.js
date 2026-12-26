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
async function body(request,max=160000){if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw Error('JSON obrigatório');if(Number(request.headers.get('Content-Length'))>max)throw Error('Arquivo muito grande');const reader=request.body?.getReader();if(!reader)throw Error('Corpo ausente');const decoder=new TextDecoder('utf-8',{fatal:true});let text='',count=0;while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>max){await reader.cancel();throw Error('Arquivo muito grande')}text+=decoder.decode(value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}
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
 if(url.pathname==='/health'&&request.method==='GET')return reply(json({service:'anna-eduplay-live',version:VERSION,authRevision:AUTH_REVISION,authBinding:Boolean(env.CENTRAL_AUTH),ready:Boolean(env.SESSIONS),pilot:'AnnA One',maxParticipants:MAX_PLAYERS},env.SESSIONS?200:503));
 if(!env.SESSIONS)return reply(err('Servidor indisponível',503));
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
