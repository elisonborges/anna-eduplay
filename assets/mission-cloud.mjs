import {normalizeMission,missionRecords,readMissions} from './mission-engine.mjs?v=10';
export const MISSIONS_API='https://anna-eduplay-live.elisonborg.workers.dev/missions/';
export const freshMissionToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function missionsReady(fetcher=fetch){try{const r=await fetcher(MISSIONS_API.replace(/missions\/$/,'health'),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)}),d=await r.json();return r.ok&&d.ready===true&&d.authBinding===true&&d.missionsRevision==='r10'}catch{return false}}
export async function missionRequest(action,{authorize,organizationId,payload={},fetcher=fetch}={}){
 let token;if(action!=='open'){const a=await authorize(organizationId);if(a.organizationId!==organizationId||typeof a.token!=='string')throw Error('Organização alterada.');token=a.token}
 const response=await fetcher(MISSIONS_API+action,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({...payload,...(token?{organizationId}:{})}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 let data;try{data=await response.json()}catch{throw Error('Nuvem de missões indisponível.')}if(!response.ok){const e=Error(data.error||'Nuvem de missões indisponível.');e.status=response.status;throw e}return data;
}
export function mergeMissions(local,base,remote,{copyConflicts=false,makeId=()=>crypto.randomUUID()}={}){
 const maps=[local,base,remote].map(a=>new Map(missionRecords(a).map(x=>[x.id,x]))),[l,b,r]=maps,out=[];
 for(const id of new Set([...l.keys(),...b.keys(),...r.keys()])){
  const a=l.get(id),prior=b.get(id),cloud=r.get(id);
  if(eq(a,cloud)){if(a)out.push(a);continue}if(!a){if(cloud)out.push(cloud);continue}if(!cloud){out.push(a);continue}
  if(eq(a,prior)){out.push(cloud);continue}if(eq(cloud,prior)){out.push(a);continue}
  if(copyConflicts){const unique=makeId();if(maps.some(m=>m.has(unique))||out.some(x=>x.id===unique))throw Error('Identificador duplicado.');const t=new Date().toISOString();out.push(cloud,{...a,id:unique,title:a.title.slice(0,82)+' (cópia local)',version:1,createdAt:t,updatedAt:t});continue}
  throw Error('Conflito na missão "'+a.title+'". Nenhuma versão substituída.');
 }return missionRecords(out);
}
function snapshot(x){if(!x||!Number.isSafeInteger(x.revision)||x.revision<0)throw Error('Resposta da nuvem inválida.');return {...x,records:missionRecords(x.records)}}
export async function syncMissions(vault,request,current,options={}){
 const local=readMissions(vault),base=missionRecords(vault.read().missionsCloudBase??[]),remote=snapshot(await request('read'));if(!current())throw Error('Organização alterada.');
 const combined=mergeMissions(local,base,remote.records,options);if(!eq(local,readMissions(vault)))throw Error('Acervo local mudou. Sincronize novamente.');
 const result=eq(combined,remote.records)?remote:snapshot(await request('sync',{revision:remote.revision,records:combined}));
 if(!current()||!eq(local,readMissions(vault)))throw Error('Acervo mudou; confira e sincronize novamente.');
 const latest=vault.read();vault.replace({missions:result.records,missionsCloudBase:result.records,missionsCloudRevision:result.revision},latest.revision);return result;
}
export async function openMission(fragment,fetcher=fetch){
 if(!/^#p=[a-f0-9]{64}$/.test(fragment))throw Error('Link de missão inválido.');const r=await missionRequest('open',{payload:{token:fragment.slice(3)},fetcher});
 if(!Number.isFinite(r.expiresAt)||Date.now()>=r.expiresAt)throw Error('Link expirado.');return {mission:normalizeMission(r.activity),expiresAt:r.expiresAt};
}
