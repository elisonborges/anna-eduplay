import {sanitizeLesson,LESSON_FORMAT,LESSON_LIMIT} from './lesson-format.mjs?v=11';
import {normalizeActivity} from './interactive-games.mjs?v=8';
export {LESSON_FORMAT,LESSON_LIMIT} from './lesson-format.mjs?v=11';
import {missionQuiz} from './mission-format.mjs?v=10';
export {missionQuiz};
export const normalizeLesson=x=>sanitizeLesson(x,normalizeActivity,missionQuiz);
export const DEMO_LESSON={format:LESSON_FORMAT,title:'Como o robô segue instruções',objective:'Entender sequências, comandos e testes.',subject:'Educação Tecnológica',grade:'2º ano',steps:[
 {type:'reading',title:'Uma sequência de comandos',instructions:'Um algoritmo é uma sequência de instruções. A ordem importa: para chegar ao destino, o robô executa cada comando na ordem indicada.',example:'Imagine o robô na porta da sala: avançar, virar à direita e avançar novamente.',resource:''},
 {type:'reflection',title:'Pense e converse',instructions:'Um robô recebeu instruções em uma ordem incorreta. O que pode acontecer?',prompt:'Explique em voz alta ou no seu caderno como você mudaria a sequência.'},
 {type:'quiz',title:'Confira o que aprendeu',instructions:'Escolha a resposta e revise se precisar.',quiz:{title:'Sequência e comandos',questions:[{prompt:'Qual comando muda a direção?',options:['Virar','Avançar','Parar','Apagar'],correct:0},{prompt:'A ordem das instruções importa?',options:['Sim','Não'],correct:0}]}}
]};
const stamp=()=>new Date().toISOString(),validDate=x=>typeof x==='string'&&x.length<=30&&Number.isFinite(Date.parse(x));
export function lessonRecord(x){
 if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!validDate(x.createdAt)||!validDate(x.updatedAt)||!(x.archivedAt===null||validDate(x.archivedAt)))throw Error('Registro de aula inválido.');
 return {...normalizeLesson(x),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
}
export function lessonRecords(xs){
 if(!Array.isArray(xs)||xs.length>LESSON_LIMIT)throw Error('Limite de 40 aulas.');
 const records=xs.map(lessonRecord).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(records.map(x=>x.id)).size!==records.length||new TextEncoder().encode(JSON.stringify(records)).length>1500000)throw Error('Acervo duplicado ou acima do limite.');return records;
}
export const readLessons=vault=>lessonRecords(vault.read().lessons??[]);
export function saveLesson(vault,data,{id,version=0,makeId=()=>crypto.randomUUID(),now=stamp()}={}){
 const base=vault.read(),old=readLessons(vault),prior=old.find(x=>x.id===id);
 if(id&&(!prior||prior.archivedAt||prior.version!==version))throw Error('Aula alterada. Reabra antes de editar.');
 const record=lessonRecord({...normalizeLesson(data),id:id||makeId(),version:prior?prior.version+1:1,createdAt:prior?.createdAt||now,updatedAt:now,archivedAt:null});
 const next=lessonRecords(prior?old.map(x=>x.id===id?record:x):[...old,record]);vault.replace({lessons:next},base.revision);return record;
}
export function archiveLesson(vault,id,version,archived,now=stamp()){
 const base=vault.read(),old=readLessons(vault),prior=old.find(x=>x.id===id);if(!prior||prior.version!==version)throw Error('Aula alterada. Atualize.');
 const record={...prior,version:version+1,updatedAt:now,archivedAt:archived?now:null};vault.replace({lessons:lessonRecords(old.map(x=>x.id===id?record:x))},base.revision);return record;
}
export function importLessons(vault,input){
 if(input?.format!=='anna-lesson-backup-v1')throw Error('Backup inválido.');
 const old=vault.read(),local=readLessons(vault),incoming=lessonRecords(input.lessons),map=new Map(local.map(x=>[x.id,x]));let added=0;
 for(const x of incoming){const p=map.get(x.id);if(p){if(JSON.stringify(p)!==JSON.stringify(x))throw Error('Conflito de versão. Nenhuma aula foi importada.')}else{map.set(x.id,x);added++}}
 if(added)vault.replace({lessons:lessonRecords([...map.values()])},old.revision);return added;
}
export function progressFor(lesson,saved){
 const count=lesson.steps.length;
 if(saved?.format==='anna-lesson-progress-v1'&&Number.isInteger(saved.completed)&&saved.completed>=0&&saved.completed<=count&&Number.isInteger(saved.cursor)&&saved.cursor>=0&&saved.cursor<=Math.min(saved.completed,count))return {format:saved.format,completed:saved.completed,cursor:saved.cursor};
 return {format:'anna-lesson-progress-v1',completed:0,cursor:0};
}
export function visitPage(lesson,progress,index){
 if(!Number.isInteger(index)||index<0||index>Math.min(progress.completed,lesson.steps.length))throw Error('Página ainda indisponível.');
 return {...progress,cursor:index};
}
export function completePage(lesson,progress){
 if(progress.cursor<0||progress.cursor>=lesson.steps.length||progress.cursor>progress.completed)throw Error('Página indisponível.');
 return {...progress,completed:Math.max(progress.completed,progress.cursor+1),cursor:progress.cursor+1};
}
