import {normalizeActivity,readGames} from './interactive-games.mjs?v=8';
export const GAMES_API='https://anna-eduplay-live.elisonborg.workers.dev/games/';
export async function gamesReady(fetcher=fetch){
 try{const r=await fetcher(GAMES_API.replace(/games\/$/,'health'),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});const d=await r.json();return r.ok&&d.ready===true&&d.authBinding===true&&d.gamesRevision==='r8b'}catch{return false}
}
export const freshPublication=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export function canonicalRecord(x){return {...normalizeActivity(x),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt||null}}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function canonicalRecords(xs){return xs.map(canonicalRecord).sort((a,b)=>a.id.localeCompare(b.id))}
export function mergeGames(local,base,remote,{copyConflicts=false,makeId=()=>crypto.randomUUID()}={}){
 const maps=[local,base,remote].map(xs=>new Map(canonicalRecords(xs).map(x=>[x.id,x]))),[l,b,r]=maps,next=[];
 for(const id of new Set([...l.keys(),...r.keys(),...b.keys()])){
  const a=l.get(id),prior=b.get(id),cloud=r.get(id);
  if(equal(a,cloud)){if(a)next.push(a);continue}
  if(!a){if(cloud)next.push(cloud);continue}
  if(!cloud){next.push(a);continue}
  if(equal(a,prior)){next.push(cloud);continue}
  if(equal(cloud,prior)){next.push(a);continue}
  if(copyConflicts){const fresh=makeId();if([l,b,r].some(m=>m.has(fresh))||next.some(x=>x.id===fresh))throw Error('Identificador de cópia duplicado.');next.push(cloud,{...a,id:fresh,title:a.title.slice(0,64)+' (cópia local)',version:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});continue}
  throw Error('Conflito no jogo "'+a.title+'". Preserve o backup; nenhuma versão foi substituída.');
 }
 if(next.length>200)throw Error('Acervo combinado excede 200 jogos. Nenhuma alteração realizada.');
 return canonicalRecords(next);
}
export async function gamesRequest(action,{authorize,organizationId,payload={},fetcher=fetch}={}){
 let token;
 if(action!=='open'){
  const authorization=await authorize(organizationId);
  if(authorization.organizationId!==organizationId||typeof authorization.token!=='string')throw Error('Organização alterada.');
  token=authorization.token;
 }
 const response=await fetcher(GAMES_API+action,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({...payload,...(token?{organizationId}:{})}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 let data;try{data=await response.json()}catch{throw Error('Serviço de jogos indisponível.')}
 if(!response.ok){const e=Error(data.error||'Serviço de jogos indisponível.');e.status=response.status;throw e}return data;
}
function checkSnapshot(value){
 if(!value||!Number.isSafeInteger(value.revision)||value.revision<0||!Array.isArray(value.records)||value.records.length>200||new Set(value.records.map(x=>x.id)).size!==value.records.length)throw Error('Versão de nuvem inválida.');
 return {...value,records:canonicalRecords(value.records)};
}
export async function synchronizeGames(vault,request,stillCurrent,options={}){
 const local=canonicalRecords(readGames(vault)),base=canonicalRecords(vault.read().gamesCloudBase||[]);
 const remote=checkSnapshot(await request('read'));
 if(!stillCurrent())throw Error('Organização alterada.');
 const combined=mergeGames(local,base,remote.records,options);
 // Re-read before sending and before writing: other tabs or a draft cannot be overwritten.
 if(!equal(local,canonicalRecords(readGames(vault))))throw Error('Acervo local atualizado. Sincronize novamente.');
 const result=equal(combined,remote.records)?remote:checkSnapshot(await request('sync',{revision:remote.revision,records:combined}));
 if(!stillCurrent())throw Error('Organização alterada. A nuvem pode ter sido atualizada.');
 const old=vault.read();
 if(!equal(local,canonicalRecords(readGames(vault))))throw Error('Acervo local atualizado. Confira a nuvem e sincronize novamente.');
 vault.replace({interactiveGames:result.records,gamesCloudBase:result.records,gamesCloudRevision:result.revision},old.revision);
 return result;
}
export async function openPublication(fragment,fetcher=fetch){
 if(!/^#p=[a-f0-9]{64}$/.test(fragment))throw Error('Link de publicação inválido.');
 const result=await gamesRequest('open',{payload:{token:fragment.slice(3)},fetcher});
 if(!Number.isFinite(result.expiresAt)||Date.now()>=result.expiresAt)throw Error('Link expirado.');
 return {activity:normalizeActivity(result.activity),expiresAt:result.expiresAt};
}
