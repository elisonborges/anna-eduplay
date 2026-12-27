// Scoped, additive recovery. No cloud publishing, session credentials or public copies.
import {actorAllowed,readGames,normalizeActivity} from './interactive-games.mjs?v=8';
import {readMissions} from './mission-engine.mjs?v=10';
import {readLessons} from './lesson-engine.mjs?v=11';
import {readStudies} from './study-engine.mjs?v=12';
import {sessions,cleanSession} from './cardscan-engine.mjs?v=9';
import {liveRecords} from './pedagogical-reports.mjs?v=17';
export const FORMAT='anna-eduplay-recovery-v1', MAX_BYTES=10*1024*1024;
const clone=x=>JSON.parse(JSON.stringify(x)), bytes=x=>new TextEncoder().encode(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validDate=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const safeId=x=>typeof x==='string'&&x.length>0&&x.length<=180;
const text=(x,max,empty=true)=>{if(typeof x!=='string'||x.length>max||(!empty&&!x.trim()))throw Error('Texto inválido no backup.');return x};
const optional=(x,max)=>text(x??'',max);
function meta(x){if(!safeId(x.id))throw Error('Identificador inválido.');const r={id:x.id};
 for(const k of ['createdAt','updatedAt','archivedAt'])if(x[k]!=null){if(!validDate(x[k]))throw Error('Data inválida.');r[k]=x[k]}
 if(x.archivedAt===null)r.archivedAt=null;
 if(x.version!=null){if(!Number.isSafeInteger(x.version)||x.version<1)throw Error('Versão inválida.');r.version=x.version}
 return r}
function question(q,draft=false){
 const type=q?.type??'multiple';if(!['boolean','multiple'].includes(type)||!Array.isArray(q.options)||q.options.length!==(type==='boolean'?2:4)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)throw Error('Questão inválida.');
 const r={prompt:text(q.prompt,3000,draft),type,difficulty:q.difficulty??'medium',options:q.options.map(x=>text(x,2000,draft)),correct:q.correct,timeLimit:q.timeLimit??30,pointsMultiplier:q.pointsMultiplier??1};
 if(!['easy','medium','hard'].includes(r.difficulty)||![10,15,20,30,45,60,90,120].includes(Number(r.timeLimit))||![1,2,3].includes(Number(r.pointsMultiplier)))throw Error('Configuração de questão inválida.');
 r.timeLimit=Number(r.timeLimit);r.pointsMultiplier=Number(r.pointsMultiplier);if(draft)r.answerSelected=q.answerSelected===true;return r
}
function quiz(q){if(!Array.isArray(q?.questions)||!q.questions.length||q.questions.length>200)throw Error('Quiz inválido.');
 if(q.tags!=null&&(!Array.isArray(q.tags)||q.tags.length>8))throw Error('Etiquetas inválidas.');
 return {...meta(q),title:text(q.title,1000,false),subject:optional(q.subject,1000),grade:optional(q.grade,1000),tags:(q.tags??[]).map(t=>text(t,180)),questions:q.questions.map(x=>question(x))}
}
function draft(d){if(d==null)return null;
 if(!Array.isArray(d.questions)||d.questions.length>200||!Number.isFinite(d.savedAt))throw Error('Rascunho inválido. Preserve a cópia original.');
 // A recovered draft never points at a saved quiz, even on the same computer.
 return {editing:null,title:optional(d.title,1000),subject:optional(d.subject,1000),grade:optional(d.grade,1000),tags:optional(d.tags,1000),questions:d.questions.map(q=>question(q,true)),savedAt:d.savedAt}}
export const LABELS={quizzes:'Quizzes',questions:'Banco de questões',draft:'Rascunho de quiz',interactiveGames:'Jogos interativos',missions:'Missões',lessons:'Aulas interativas',studies:'Baralhos',cardscanRuns:'Sessões CardScan',pedagogicalLive:'Resumos Live'};
const BASE=['quizzes','questions','draft'], PILOT=['interactiveGames','missions','lessons','studies','cardscanRuns','pedagogicalLive'];
function fields(identity,choices){
 if(!identity||!safeId(identity.userId)||!safeId(identity.organizationId)||!['master','teacher','institution_admin','manager'].includes(identity.role)||!choices?.some(c=>c.id===identity.organizationId&&c.role===identity.role))throw Error('Acesso não autorizado.');
 return actorAllowed(identity,choices)?[...BASE,...PILOT]:BASE;
}
function unique(list,limit,clean){if(!Array.isArray(list)||list.length>limit)throw Error('Quantidade de registros inválida.');
 const rs=list.map(clean);if(new Set(rs.map(x=>x.id)).size!==rs.length)throw Error('Identificadores repetidos.');return rs}
function snapshot(raw,keys){
 const v={read:()=>raw};const result={quizzes:unique(raw.quizzes,500,quiz),questions:unique(raw.questions,2000,q=>({...meta(q),...question(q)})),draft:draft(raw.draft)};
 if(keys.includes('interactiveGames')){
  result.interactiveGames=readGames(v).map(x=>({...meta(x),...normalizeActivity(x)}));
  result.missions=readMissions(v);result.lessons=readLessons(v);result.studies=readStudies(v);
  result.cardscanRuns=sessions(v).map(cleanSession);result.pedagogicalLive=liveRecords(v);
 }
 if(bytes(result).length>MAX_BYTES)throw Error('Acervo acima de 10 MB. Preserve as cópias por ambiente.');
 return result
}
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(data))),b=>b.toString(16).padStart(2,'0')).join('');
export async function createBackup(vault,identity,choices,now=new Date().toISOString()){
 const keys=fields(identity,choices),payload={format:FORMAT,createdAt:now,scope:{userId:identity.userId,organizationId:identity.organizationId},data:snapshot(vault.read(),keys)};
 const result={...payload,sha256:await digest(payload)};if(bytes(result).length>MAX_BYTES)throw Error('Arquivo acima de 10 MB.');return result
}
export async function verifyBackup(input,identity,choices){
 const keys=fields(identity,choices);
 if(input?.format!==FORMAT||!validDate(input.createdAt)||input.scope?.userId!==identity.userId||input.scope?.organizationId!==identity.organizationId)throw Error('Este arquivo não pertence à conta e organização selecionadas, ou não é um backup unificado.');
 if(!input.data||Object.keys(input.data).some(k=>!keys.includes(k))||BASE.some(k=>!Object.hasOwn(input.data,k))||bytes(input).length>MAX_BYTES)throw Error('Arquivo incompleto ou com ambientes não autorizados.');
 const {sha256,...payload}=input;if(typeof sha256!=='string'||sha256!==await digest(payload))throw Error('Arquivo alterado ou corrompido. Use a cópia original.');
 // Require all six optional collections together; a base-only backup remains valid.
 const included=PILOT.filter(k=>Object.hasOwn(input.data,k));if(included.length!==0&&included.length!==PILOT.length)throw Error('Backup incompleto.');
 const clean=snapshot(input.data,included.length?[...BASE,...PILOT]:BASE);
 return {createdAt:input.createdAt,scope:clone(input.scope),data:clean}
}
export function planRecovery(vault,verified,identity,choices){
 const keys=fields(identity,choices);
 if(!verified||verified.scope?.userId!==identity.userId||verified.scope?.organizationId!==identity.organizationId||Object.keys(verified.data).some(k=>!keys.includes(k)))throw Error('Organização alterada.');
 const old=vault.read(),canonical=snapshot(old,keys),patch={},summary=[];
 for(const [key,incoming] of Object.entries(verified.data)){
  if(key==='draft'){
   const prior=canonical.draft;const added=!!incoming&&!prior;
   if(added)patch.draft=incoming;
   summary.push({key,added:+added,existing:+!!(incoming&&prior&&same(incoming,prior)),conflicts:+!!(incoming&&prior&&!same(incoming,prior))});continue
  }
  const byId=new Map(canonical[key].map(r=>[r.id,r])), additions=[];let existing=0,conflicts=0;
  for(const row of incoming){const prior=byId.get(row.id);if(prior){if(same(prior,row))existing++;else conflicts++;continue}
   additions.push(row);byId.set(row.id,row)
  }
  // Keep existing raw records byte-for-byte, including locally linked public copies.
  if(additions.length)patch[key]=[...(old[key]??[]),...additions];
  summary.push({key,added:additions.length,existing,conflicts});
 }
 // Validate the entire planned result, including native collection limits, before writing.
 snapshot({...old,...patch},keys);
 return {revision:old.revision,patch,summary};
}
export function applyRecovery(vault,verified,identity,choices,expectedRevision){
 const plan=planRecovery(vault,verified,identity,choices);
 if(plan.revision!==expectedRevision)throw Error('O acervo mudou. Confira o arquivo novamente antes de restaurar.');
 if(Object.keys(plan.patch).length)vault.replace(plan.patch,expectedRevision);
 return plan.summary
}
