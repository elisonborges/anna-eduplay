import {discover,liveRequest,socketURL,newToken,readSession,saveSession,phaseLabel,seconds} from './live-client.mjs?v=6';
const $=id=>document.getElementById(id),S='anna-eduplay-live-student-v6',avatars=['😀','😎','🤖','🦊','🐱','🐼','🦁','🐸','🚀','⭐','🦄','🐙'];
let api=null,avatar='😀',socket=null,timer=null,retry=null,participation=null,snapshot=null,receipt=0,joining=false,credential=readSession(sessionStorage,S),retryCount=0;
const show=(id,v)=>$(id).classList.toggle('hidden',!v),make=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e};
for(const emoji of avatars){const b=make('button',emoji);b.type='button';b.setAttribute('aria-label','Avatar '+emoji);b.setAttribute('aria-pressed',String(emoji===avatar));b.onclick=()=>{avatar=emoji;for(const x of $('avatars').children)x.setAttribute('aria-pressed',String(x===b))};$('avatars').append(b)}
function applyMode(mode){participation=mode;const team=mode==='team';show('teamFields',team);$('nameLabel').textContent=team?'Apelido da equipe':'Apelido no jogo';$('name').placeholder=team?'Ex.: Equipe Foguete':'Seu apelido';$('modeInfo').textContent=team?'Participação em equipe. Use apenas apelidos.':'Participação individual. Não informe nome completo ou dados pessoais.'}
const pinFromUrl=new URL(location.href).searchParams.get('pin');if(/^\d{6}$/.test(pinFromUrl||''))$('pin').value=pinFromUrl;
if(credential&&(!pinFromUrl||credential.pin===pinFromUrl)){$('pin').value=credential.pin;show('resumeBox',true)}else show('resumeBox',false);
function close(){clearTimeout(retry);clearInterval(timer);const old=socket;socket=null;if(old)try{old.close()}catch{}}
function forget(){close();credential=null;snapshot=null;retryCount=0;saveSession(sessionStorage,S,null);show('game',false);show('identityStep',false);show('entry',true);show('resumeBox',false);$('name').value='';$('members').value='';$('pinStatus').textContent='Você saiu da participação.'}
for(const id of ['forgetStudent','leaveStudent'])$(id).onclick=()=>{if(confirm('Sair da participação salva? O placar será preservado, mas esta aba perderá a reconexão.'))forget()};
function render(s){
 if(snapshot&&s.revision<snapshot.revision)return;snapshot=s;receipt=performance.now();retryCount=0;show('entry',false);show('identityStep',false);show('game',true);show('reconnectStudent',false);$('gameTitle').textContent=phaseLabel(s.phase);$('identity').textContent=s.me?s.me.avatar+' '+s.me.name+(s.simulation?' · SIMULAÇÃO':''):'';
 $('gameStatus').textContent=s.phase==='waiting'?'Você está na sala. Aguarde o anfitrião.':s.phase==='ready'?'Quiz preparado. Aguarde a primeira pergunta.':s.phase==='question'?(s.me?.answered?'Resposta registrada. Aguarde a próxima.':'Escolha uma alternativa.'):'';
 $('progress').textContent=s.index>=0?'Pergunta '+(s.index+1)+' de '+s.count:'';$('question').textContent=s.question?(s.mode==='full'?s.question.prompt:'Veja a pergunta na tela do anfitrião'):'';
 $('answers').replaceChildren();$('leaderboard').replaceChildren();$('result').textContent='';
 if(s.question&&s.phase==='question'){for(let i=0;i<s.question.answerCount;i++){const label=s.mode==='full'?('ABCD'[i]+'. '+s.question.options[i]):'ABCD'[i];const b=make('button',label);b.disabled=Boolean(s.me?.answered)||seconds(s,performance.now()-receipt)<=0;b.onclick=()=>{if(socket?.readyState!==WebSocket.OPEN||seconds(s,performance.now()-receipt)<=0)return;for(const x of $('answers').children)x.disabled=true;socket.send(JSON.stringify({type:'answer',index:s.index,choice:i}));$('result').textContent='Enviando resposta…'};$('answers').append(b)}}
 if(s.phase==='reveal'||s.phase==='finished'){if(s.question&&Number.isInteger(s.question.correct))$('result').textContent='Resposta correta: '+('ABCD'[s.question.correct]||'')+(s.mode==='full'?' · '+s.question.options[s.question.correct]:'');if(s.me)$('result').textContent+=' · Sua pontuação: '+s.me.score+' pontos';if(s.leaderboard?.length){$('leaderboard').append(make('h3',s.phase==='finished'?'Placar final':'Placar'));s.leaderboard.forEach((p,i)=>{const row=document.createElement('div');row.className='leader-line';row.append(make('strong',(i+1)+'º '+p.avatar+' '+p.name),make('span',p.score+' pontos'));$('leaderboard').append(row)})}}
 clearInterval(timer);const tick=()=>{if(s.phase!=='question'){$('clock').textContent='';return}const n=seconds(s,performance.now()-receipt);$('clock').textContent='Tempo restante: '+n+' s';if(n===0){for(const x of $('answers').children)x.disabled=true;$('result').textContent=s.me?.answered?'Resposta registrada.':'Tempo encerrado. Aguarde o anfitrião.'}};tick();if(s.phase==='question')timer=setInterval(tick,250)
}
async function connect(){
 if(!api||!credential?.pin||!credential?.token)return;close();show('entry',false);show('identityStep',false);show('game',true);$('gameStatus').textContent='Reconectando à sala…';show('reconnectStudent',false);
 const ws=new WebSocket(socketURL(api,credential.pin));socket=ws;ws.onopen=()=>ws.send(JSON.stringify({type:'auth',role:'student',token:credential.token}));
 ws.onmessage=e=>{if(ws!==socket)return;try{const m=JSON.parse(e.data);if(m.type==='snapshot')render(m);if(m.type==='answerReceived'){$('result').textContent='Resposta registrada. Aguarde o resultado.';if(snapshot&&snapshot.index===m.index&&snapshot.me)snapshot.me.answered=true}if(m.type==='answerRejected'){$('result').textContent=m.error;show('reconnectStudent',true)}}catch{}};
 ws.onclose=e=>{if(ws!==socket)return;socket=null;clearInterval(timer);for(const x of $('answers').children)x.disabled=true;$('gameStatus').textContent=e.code===4001?'A participação foi aberta em outra aba.':'Conexão encerrada. O progresso está protegido pela sala.';show('reconnectStudent',true);if(![4001,1008].includes(e.code)&&credential&&retryCount<5&&snapshot?.phase!=='finished'){retryCount++;retry=setTimeout(connect,Math.min(15000,1000*2**retryCount))}};
 ws.onerror=()=>{$('gameStatus').textContent='Conexão indisponível. Aguarde ou use Reconectar.'}
}
$('reconnectStudent').onclick=()=>{retryCount=0;void resume()};
async function resume(){
 if(!api||!credential)return;
 try{await liveRequest(api,'/sessions/'+credential.pin+'/join',{method:'POST',payload:{token:credential.token,name:credential.name,avatar:credential.avatar,members:credential.members}});await connect()}
 catch(e){show('game',false);show('entry',true);show('resumeBox',true);$('pinStatus').textContent=e.message;}
}
$('resumeStudent').onclick=resume;
$('continue').onclick=async()=>{const pin=$('pin').value.trim();if(!api){$('pinStatus').textContent='Servidor indisponível.';return}if(!/^\d{6}$/.test(pin)){$('pinStatus').textContent='Informe um PIN de seis dígitos.';return}if(credential?.pin===pin){await resume();return}if(credential&&!confirm('Há uma participação anterior salva. Deseja sair dela e entrar em outra sala?'))return;if(credential){credential=null;snapshot=null;saveSession(sessionStorage,S,null)}$('continue').disabled=true;$('pinStatus').textContent='Verificando sala…';
 try{const data=await liveRequest(api,'/sessions/'+pin+'/config');if(!['individual','team'].includes(data.participation))throw Error('Configuração da sala inválida.');applyMode(data.participation);show('entry',false);show('identityStep',true);$('pinStatus').textContent=''}catch(e){$('pinStatus').textContent=e.message}finally{$('continue').disabled=false}};
$('back').onclick=()=>{show('identityStep',false);show('entry',true)};
$('join').onclick=async()=>{
 if(joining||!api)return;const pin=$('pin').value.trim(),name=$('name').value.trim(),team=participation==='team',members=team?$('members').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):[];
 if(!/^\d{6}$/.test(pin)||!name||name.length>30||team&&(members.length<2||members.length>8||members.some(x=>x.length>30))){$('status').textContent='Informe um apelido válido e, se aplicável, de 2 a 8 integrantes.';return}
 if(!credential||credential.pin!==pin)credential={pin,token:newToken(),name,avatar,members};else if(credential.name!==name){$('status').textContent='A primeira solicitação está pendente. Use o apelido anterior para tentar novamente.';return}
 joining=true;$('join').disabled=true;$('status').textContent='Entrando na sala…';if(!saveSession(sessionStorage,S,credential))$('status').textContent='Não foi possível guardar a reconexão desta aba.';
 try{await liveRequest(api,'/sessions/'+pin+'/join',{method:'POST',payload:{token:credential.token,name:credential.name,avatar:credential.avatar,members:credential.members}});await connect()}catch(e){$('status').textContent=e.message;if(!e.uncertain){credential=null;saveSession(sessionStorage,S,null)}}finally{$('join').disabled=false;joining=false}
};
try{api=await discover();$('pinStatus').textContent='Servidor disponível · piloto AnnA One.'}catch(e){$('pinStatus').textContent=e.message;$('continue').disabled=true;$('resumeStudent').disabled=true}
