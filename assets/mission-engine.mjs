import {sanitizeMission,MISSION_FORMAT,MISSION_LIMIT} from './mission-format.mjs?v=10';
import {normalizeActivity} from './interactive-games.mjs?v=8';
export {MISSION_FORMAT,MISSION_LIMIT,robotProgram,normalizeBoard,missionQuiz} from './mission-format.mjs?v=10';
export const normalizeMission=x=>sanitizeMission(x,normalizeActivity);
export const DEMO_MISSION={format:MISSION_FORMAT,title:'Missão: robô entregador',objective:'Planeje o trajeto, teste comandos e reflita sobre o resultado.',subject:'Educação Tecnológica',grade:'2º ano',steps:[
 {type:'task',title:'Prepare a entrega',instructions:'Converse com a equipe e combine como o robô deve chegar ao destino.',items:['Identificamos o ponto de saída e a entrega.','Combinamos uma estratégia.'],resource:''},
 {type:'robot',title:'Programe o robô',instructions:'Use avançar e virar para levar o robô até o destino. Evite os obstáculos.',board:{start:21,goal:13,direction:'N',maxCommands:10,obstacles:[17]}},
 {type:'quiz',title:'Verifique sua aprendizagem',instructions:'Responda para completar a missão.',quiz:{title:'Comandos e estratégia',questions:[{prompt:'Qual comando muda a direção do robô?',options:['Virar','Avançar','Parar','Apagar'],correct:0},{prompt:'Devemos testar a sequência antes de entregar?',options:['Sim','Não'],correct:0}]}}
]};
const stamp=()=>new Date().toISOString(),validDate=x=>typeof x==='string'&&x.length<=30&&Number.isFinite(Date.parse(x));
export function missionRecord(x){
 if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)||!Number.isSafeInteger(x.version)||x.version<1||x.version>100000||!validDate(x.createdAt)||!validDate(x.updatedAt)||!(x.archivedAt===null||validDate(x.archivedAt)))throw Error('Registro de missão inválido.');
 return {...normalizeMission(x),id:x.id,version:x.version,createdAt:x.createdAt,updatedAt:x.updatedAt,archivedAt:x.archivedAt};
}
export function missionRecords(xs){
 if(!Array.isArray(xs)||xs.length>MISSION_LIMIT)throw Error('Limite de 40 missões.');
 const records=xs.map(missionRecord).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(records.map(x=>x.id)).size!==records.length||new TextEncoder().encode(JSON.stringify(records)).length>1500000)throw Error('Acervo duplicado ou acima do limite.');return records;
}
export const readMissions=vault=>missionRecords(vault.read().missions??[]);
export function saveMission(vault,data,{id,version=0,makeId=()=>crypto.randomUUID(),now=stamp()}={}){
 const base=vault.read(),old=readMissions(vault),prior=old.find(x=>x.id===id);
 if(id&&(!prior||prior.archivedAt||prior.version!==version))throw Error('Missão alterada. Reabra antes de editar.');
 const record=missionRecord({...normalizeMission(data),id:id||makeId(),version:prior?prior.version+1:1,createdAt:prior?.createdAt||now,updatedAt:now,archivedAt:null});
 const next=missionRecords(prior?old.map(x=>x.id===id?record:x):[...old,record]);vault.replace({missions:next},base.revision);return record;
}
export function archiveMission(vault,id,version,archived,now=stamp()){
 const base=vault.read(),old=readMissions(vault),prior=old.find(x=>x.id===id);if(!prior||prior.version!==version)throw Error('Missão alterada. Atualize.');
 const record={...prior,version:version+1,updatedAt:now,archivedAt:archived?now:null};vault.replace({missions:missionRecords(old.map(x=>x.id===id?record:x))},base.revision);return record;
}
export function importMissions(vault,input){
 if(input?.format!=='anna-mission-backup-v1')throw Error('Backup inválido.');
 const old=vault.read(),local=readMissions(vault),incoming=missionRecords(input.missions),map=new Map(local.map(x=>[x.id,x]));let added=0;
 for(const x of incoming){const p=map.get(x.id);if(p){if(JSON.stringify(p)!==JSON.stringify(x))throw Error('Conflito de versão. Nenhuma missão foi importada.')}else{map.set(x.id,x);added++}}
 if(added)vault.replace({missions:missionRecords([...map.values()])},old.revision);return added;
}
export function progressFor(mission,saved){
 const count=mission.steps.length;
 if(saved&&saved.format==='anna-mission-progress-v1'&&['individual','team'].includes(saved.mode)&&Number.isInteger(saved.completed)&&saved.completed>=0&&saved.completed<=count)return {format:saved.format,mode:saved.mode,completed:saved.completed};
 return {format:'anna-mission-progress-v1',mode:'individual',completed:0};
}
export function completeStep(mission,progress,index){
 if(index!==progress.completed||index<0||index>=mission.steps.length)throw Error('Etapa não disponível.');
 return {...progress,completed:index+1};
}
