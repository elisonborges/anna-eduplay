// Local, read-only catalog of already authorized authorship records.
import {actorAllowed,readGames} from './interactive-games.mjs?v=8';
import {readMissions} from './mission-engine.mjs?v=10';
import {readLessons} from './lesson-engine.mjs?v=11';
import {readStudies} from './study-engine.mjs?v=12';

export const FORMATS=Object.freeze({
 quiz:{label:'Quiz Arena',section:'gamelab',search:'searchQuizzes',state:'quizState',list:'quizList'},
 game:{label:'Interactive Games',section:'interactiveGames',search:'igSearch',state:'igFilter',list:'igLibrary'},
 mission:{label:'Mission Lab',section:'missionLab',search:'mlSearch',state:'mlFilter',list:'mlLibrary'},
 lesson:{label:'Interactive Lessons',section:'interactiveLessons',search:'ilSearch',state:'ilFilter',list:'ilLibrary'},
 study:{label:'Study Lab',section:'studyLab',search:'slSearch',state:'slFilter',list:'slLibrary'}
});
const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export function projectRecord(kind,item){
 if(!Object.hasOwn(FORMATS,kind)||typeof item?.id!=='string'||!item.id||typeof item.title!=='string')return null;
 return {kind,id:item.id,title:item.title,subject:typeof item.subject==='string'?item.subject:'',grade:typeof item.grade==='string'?item.grade:'',
 tags:kind==='quiz'&&Array.isArray(item.tags)?item.tags.filter(t=>typeof t==='string').slice(0,8):[],archivedAt:item.archivedAt??null,updatedAt:typeof item.updatedAt==='string'?item.updatedAt:'',version:Number.isSafeInteger(item.version)?item.version:1};
}
export function filterRecords(items,{query='',kind='all',state='active',sort='updated'}={}){
 const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
 return items.filter(item=>item&&(kind==='all'||item.kind===kind)&&(state==='all'||(state==='archived'?!!item.archivedAt:!item.archivedAt))&&terms.every(t=>normalize([item.title,item.subject,item.grade,...(Array.isArray(item.tags)?item.tags:[])].join(' ')).includes(t)))
  .sort((a,b)=>sort==='title'?a.title.localeCompare(b.title,'pt-BR'):((Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)||a.title.localeCompare(b.title,'pt-BR')));
}
export function readCatalog({identity,choices,open}){
 if(!identity||!['master','teacher','institution_admin','manager'].includes(identity.role)||!Array.isArray(choices)||!choices.some(c=>c.id===identity.organizationId&&c.role===identity.role)||typeof identity.userId!=='string'||!identity.userId)return {records:[],unavailable:[]};
 const vault=open(identity.userId,identity.organizationId),records=[],unavailable=[];
 const readers={quiz:v=>v.read().quizzes};
 if(actorAllowed(identity,choices))Object.assign(readers,{game:readGames,mission:readMissions,lesson:readLessons,study:readStudies});
 for(const [kind,read] of Object.entries(readers)){
  try{for(const item of read(vault)){const row=projectRecord(kind,item);if(row)records.push(row)}}
  catch{unavailable.push(FORMATS[kind].label)}
 }
 return {records,unavailable};
}
export const dateBR=value=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Fortaleza'}).format(new Date(value)):'Sem data';
