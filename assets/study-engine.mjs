import {sanitizeStudy,STUDY_FORMAT,STUDY_LIMIT} from './study-format.mjs?v=12';
export {STUDY_FORMAT,STUDY_LIMIT,STUDY_CARD_LIMIT} from './study-format.mjs?v=12';
export const normalizeStudy=x=>sanitizeStudy(x);
export const DEMO_STUDY={format:STUDY_FORMAT,title:'Comandos e algoritmos',objective:'Relembre conceitos de programação no seu ritmo.',subject:'Educação Tecnológica',grade:'2º ano',cards:[
 {type:'flash',prompt:'O que é um algoritmo?',answer:'Uma sequência de instruções para realizar uma tarefa.',explanation:'Exemplo: avançar, virar à direita, avançar novamente.'},
 {type:'choice',prompt:'Qual comando muda a direção do robô?',options:['Avançar','Virar','Parar','Apagar'],correct:1,explanation:'Virar altera a direção, não a posição.'},
 {type:'flash',prompt:'Por que devemos testar a sequência antes de usar?',answer:'Para verificar se ela resolve o problema e corrigir possíveis erros.',explanation:'Testar faz parte da programação.'}
]};
export function cardsFromQuestions(questions){
 if(!Array.isArray(questions)||!questions.length||questions.length>30)throw Error('Selecione de 1 a 30 questões.');
 return sanitizeStudy({...DEMO_STUDY,cards:questions.map(q=>({type:'choice',prompt:q.prompt,options:q.options,correct:q.correct,explanation:typeof q.explanation==='string'?q.explanation:''}))}).cards;
}
const stamp=()=>new Date().toISOString(),validDate=x=>typeof x==='string'&&x.length<=30&&Number.isFinite(Date.parse(x));
export function studyRecord(x){
 if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!validDate(x.createdAt)||!validDate(x.updatedAt)||!(x.archivedAt===null||validDate(x.archivedAt)))throw Error('Registro de baralho inválido.');
 return {...normalizeStudy(x),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
}
export function studyRecords(xs){
 if(!Array.isArray(xs)||xs.length>STUDY_LIMIT)throw Error('Limite de 40 baralhos.');
 const records=xs.map(studyRecord).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(records.map(x=>x.id)).size!==records.length||new TextEncoder().encode(JSON.stringify(records)).length>1500000)throw Error('Acervo duplicado ou acima do limite.');return records;
}
export const readStudies=vault=>studyRecords(vault.read().studies??[]);
export function saveStudy(vault,data,{id,version=0,makeId=()=>crypto.randomUUID(),now=stamp()}={}){
 const base=vault.read(),old=readStudies(vault),prior=old.find(x=>x.id===id);
 if(id&&(!prior||prior.archivedAt||prior.version!==version))throw Error('Baralho alterado. Reabra antes de editar.');
 const record=studyRecord({...normalizeStudy(data),id:id||makeId(),version:prior?prior.version+1:1,createdAt:prior?.createdAt||now,updatedAt:now,archivedAt:null});
 const next=studyRecords(prior?old.map(x=>x.id===id?record:x):[...old,record]);vault.replace({studies:next},base.revision);return record;
}
export function archiveStudy(vault,id,version,archived,now=stamp()){
 const base=vault.read(),old=readStudies(vault),prior=old.find(x=>x.id===id);if(!prior||prior.version!==version)throw Error('Baralho alterado. Atualize.');
 const record={...prior,version:version+1,updatedAt:now,archivedAt:archived?now:null};vault.replace({studies:studyRecords(old.map(x=>x.id===id?record:x))},base.revision);return record;
}
export function importStudies(vault,input){
 if(input?.format!=='anna-study-backup-v1')throw Error('Backup inválido.');
 const old=vault.read(),local=readStudies(vault),incoming=studyRecords(input.studies),map=new Map(local.map(x=>[x.id,x]));let added=0;
 for(const x of incoming){const p=map.get(x.id);if(p){if(JSON.stringify(p)!==JSON.stringify(x))throw Error('Conflito de versão. Nenhum baralho foi importada.')}else{map.set(x.id,x);added++}}
 if(added)vault.replace({studies:studyRecords([...map.values()])},old.revision);return added;
}
// Calendar-based intervals in Brazil (no midnight UTC shift).
const DAY=86400000,intervals=[1,3,7,14,30],safeInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function brazilDay(now=Date.now()){
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now)),get=k=>Number(p.find(x=>x.type===k).value);
 return Math.floor(Date.UTC(get('year'),get('month')-1,get('day'))/DAY);
}
export const dayLabel=day=>new Date(day*DAY).toLocaleDateString('pt-BR',{timeZone:'UTC'});
const emptyCard=()=>({level:0,due:0,attempts:0,recalled:0});
export function progressFor(study,saved){
 const cards=study.cards.map((_,i)=>{const s=saved?.format==='anna-study-progress-v1'&&Array.isArray(saved.cards)?saved.cards[i]:null;
  return s&&safeInt(s.level,0,5)&&safeInt(s.due,0,100000)&&safeInt(s.attempts,0,100000)&&safeInt(s.recalled,0,s.attempts)?{level:s.level,due:s.due,attempts:s.attempts,recalled:s.recalled}:emptyCard()});
 return {format:'anna-study-progress-v1',cards};
}
export function dueCards(study,progress,day=brazilDay()){
 const p=progressFor(study,progress);return p.cards.map((c,i)=>({c,i})).filter(x=>x.c.due<=day).sort((a,b)=>Number(a.c.attempts===0)-Number(b.c.attempts===0)||a.c.due-b.c.due||a.i-b.i).map(x=>x.i);
}
export function rateCard(study,progress,index,recalled,day=brazilDay()){
 if(typeof recalled!=='boolean'||!safeInt(index,0,study.cards.length-1)||!safeInt(day,1,99970))throw Error('Revisão inválida.');
 const p=progressFor(study,progress),old=p.cards[index];
 if(old.due>day)throw Error('Cartão ainda não precisa de revisão.');
 const level=recalled?Math.min(5,old.level+1):0;
 p.cards[index]={level,due:recalled?day+intervals[level-1]:day,attempts:Math.min(100000,old.attempts+1),recalled:Math.min(100000,old.recalled+Number(recalled))};return p;
}
export function studyStats(study,progress,day=brazilDay()){
 const p=progressFor(study,progress),due=dueCards(study,p,day),future=p.cards.filter(x=>x.due>day).map(x=>x.due);
 return {total:p.cards.length,due:due.length,studied:p.cards.filter(x=>x.attempts>0).length,mastered:p.cards.filter(x=>x.level>=3).length,attempts:p.cards.reduce((s,x)=>s+x.attempts,0),recalled:p.cards.reduce((s,x)=>s+x.recalled,0),next:future.length?Math.min(...future):null};
}
