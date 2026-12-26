import {normalizeLesson,lessonRecords,readLessons} from './lesson-engine.mjs?v=11';
export const LESSONS_API='https://anna-eduplay-live.elisonborg.workers.dev/lessons/';
export const freshLessonToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function lessonsReady(fetcher=fetch){try{const r=await fetcher(LESSONS_API.replace(/lessons\/$/,'health'),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)}),d=await r.json();return r.ok&&d.ready===true&&d.authBinding===true&&d.lessonsRevision==='r11'}catch{return false}}
export async function lessonRequest(action,{authorize,organizationId,payload={},fetcher=fetch}={}){
 let token;if(action!=='open'){const a=await authorize(organizationId);if(a.organizationId!==organizationId||typeof a.token!=='string')throw Error('Organização alterada.');token=a.token}
 const response=await fetcher(LESSONS_API+action,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({...payload,...(token?{organizationId}:{})}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 let data;try{data=await response.json()}catch{throw Error('Nuvem de aulas indisponível.')}if(!response.ok){const e=Error(data.error||'Nuvem de aulas indisponível.');e.status=response.status;throw e}return data;
}
export function mergeLessons(local,base,remote,{copyConflicts=false,makeId=()=>crypto.randomUUID()}={}){
 const maps=[local,base,remote].map(a=>new Map(lessonRecords(a).map(x=>[x.id,x]))),[l,b,r]=maps,out=[];
 for(const id of new Set([...l.keys(),...b.keys(),...r.keys()])){
  const a=l.get(id),prior=b.get(id),cloud=r.get(id);
  if(eq(a,cloud)){if(a)out.push(a);continue}if(!a){if(cloud)out.push(cloud);continue}if(!cloud){out.push(a);continue}
  if(eq(a,prior)){out.push(cloud);continue}if(eq(cloud,prior)){out.push(a);continue}
  if(copyConflicts){const unique=makeId();if(maps.some(m=>m.has(unique))||out.some(x=>x.id===unique))throw Error('Identificador duplicado.');const t=new Date().toISOString();out.push(cloud,{...a,id:unique,title:a.title.slice(0,82)+' (cópia local)',version:1,createdAt:t,updatedAt:t});continue}
  throw Error('Conflito na aula "'+a.title+'". Nenhuma versão substituída.');
 }return lessonRecords(out);
}
function snapshot(x){if(!x||!Number.isSafeInteger(x.revision)||x.revision<0)throw Error('Resposta da nuvem inválida.');return {...x,records:lessonRecords(x.records)}}
export async function syncLessons(vault,request,current,options={}){
 const local=readLessons(vault),base=lessonRecords(vault.read().lessonsCloudBase??[]),remote=snapshot(await request('read'));if(!current())throw Error('Organização alterada.');
 const combined=mergeLessons(local,base,remote.records,options);if(!eq(local,readLessons(vault)))throw Error('Acervo local mudou. Sincronize novamente.');
 const result=eq(combined,remote.records)?remote:snapshot(await request('sync',{revision:remote.revision,records:combined}));
 if(!current()||!eq(local,readLessons(vault)))throw Error('Acervo mudou; confira e sincronize novamente.');
 const latest=vault.read();vault.replace({lessons:result.records,lessonsCloudBase:result.records,lessonsCloudRevision:result.revision},latest.revision);return result;
}
export async function openLesson(fragment,fetcher=fetch){
 if(!/^#p=[a-f0-9]{64}$/.test(fragment))throw Error('Link de aula inválido.');const r=await lessonRequest('open',{payload:{token:fragment.slice(3)},fetcher});
 if(!Number.isFinite(r.expiresAt)||Date.now()>=r.expiresAt)throw Error('Link expirado.');return {lesson:normalizeLesson(r.activity),expiresAt:r.expiresAt};
}
