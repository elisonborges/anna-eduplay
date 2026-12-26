export const PUBLIC_API='https://eduplay-live.annaone.com.br';
export const WORKER_API='https://anna-eduplay-live.elisonborg.workers.dev';
export const VERSION='0.6.0';
export const newToken=()=>crypto.randomUUID()+crypto.randomUUID();
export async function discover(fetcher=fetch){
 for(const base of [PUBLIC_API,WORKER_API]){try{const r=await fetcher(base+'/health',{cache:'no-store',signal:AbortSignal.timeout(6000)}),d=await r.json();if(r.ok&&d.ready===true&&d.version===VERSION)return base}catch{}}
 throw Error('Servidor de sessões em manutenção. O Quiz Arena individual continua disponível.');
}
export async function liveRequest(base,path,{method='GET',payload,token,fetcher=fetch}={}){
 if(![PUBLIC_API,WORKER_API].includes(base))throw Error('Servidor não autorizado');
 let response;try{response=await fetcher(base+path,{method,cache:'no-store',redirect:'error',headers:{...(payload?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(15000)})}catch{const e=Error('Conexão interrompida; o resultado da solicitação pode estar pendente.');e.uncertain=true;throw e}
 let value;try{value=await response.json()}catch{value={error:'Servidor indisponível'}}
 if(!response.ok){const e=Error(value.error||'Solicitação não concluída');e.status=response.status;e.uncertain=response.status>=500;throw e}return value;
}
export function socketURL(base,pin){if(![PUBLIC_API,WORKER_API].includes(base)||!/^\d{6}$/.test(pin))throw Error('Sala inválida');return base.replace('https:','wss:')+'/sessions/'+pin+'/connect'}
export function readSession(storage,key){try{return JSON.parse(storage.getItem(key)||'null')}catch{return null}}
export function saveSession(storage,key,data){try{if(data)storage.setItem(key,JSON.stringify(data));else storage.removeItem(key);return true}catch{return false}}
export const SIMULATION_QUIZ={id:'simulation-v6',title:'SIMULAÇÃO técnica — sem dados de alunos',questions:[{prompt:'Teste 1: selecione A.',options:['A','B','C','D'],correct:0,timeLimit:30,pointsMultiplier:1},{prompt:'Teste 2: selecione B.',options:['A','B','C','D'],correct:1,timeLimit:30,pointsMultiplier:2}]};
export const phaseLabel=phase=>({waiting:'Sala de espera',ready:'Quiz preparado',question:'Pergunta aberta',reveal:'Resultado da pergunta',finished:'Partida encerrada',cancelled:'Sala cancelada'}[phase]||'Aguardando');
export const seconds=(snapshot,elapsed)=>Math.max(0,Math.ceil((snapshot.deadline-snapshot.serverNow-elapsed)/1000));
