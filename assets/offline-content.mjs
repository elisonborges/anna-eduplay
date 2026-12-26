import {normalizeActivity} from './interactive-games.mjs?v=8';
import {normalizeMission} from './mission-engine.mjs?v=10';
import {normalizeLesson} from './lesson-engine.mjs?v=11';
import {normalizeStudy} from './study-engine.mjs?v=12';
export const OFFLINE_FORMAT='anna-eduplay-offline-v1';
const text=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo de conteúdo inválido.');return x.trim()};
function quiz(x){
 if(!x||!Array.isArray(x.questions)||!x.questions.length||x.questions.length>20)throw Error('Use um quiz de 1 a 20 perguntas.');
 return {title:text(x.title,100),subject:text(x.subject,80,true),grade:text(x.grade,60,true),questions:x.questions.map(q=>{if(!q||!Array.isArray(q.options)||![2,4].includes(q.options.length)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)throw Error('Questão inválida.');return {prompt:text(q.prompt,300),options:q.options.map(x=>text(x,180)),correct:q.correct}})};
}
const sanitizers=Object.freeze({quiz,game:normalizeActivity,mission:normalizeMission,lesson:normalizeLesson,study:normalizeStudy});
export function offlinePackage(type,value){
 if(!Object.hasOwn(sanitizers,type))throw Error('Tipo de atividade não suportado.');
 const result={format:OFFLINE_FORMAT,type,content:sanitizers[type](value)};
 if(new TextEncoder().encode(JSON.stringify(result)).length>64000)throw Error('Pacote acima de 64 KB.');
 return result;
}
export function readOfflinePackage(x){if(x?.format!==OFFLINE_FORMAT)throw Error('Selecione um pacote de prática offline do GameLab, não um backup privado.');return offlinePackage(x.type,x.content)}
export function downloadOffline(type,value){
 const data=offlinePackage(type,value);
 if(!confirm('Exportar cópia de prática offline? Ela contém o conteúdo e respostas, não pode ser revogada e não deve incluir dados pessoais. Não use para prova oficial.'))return false;
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.href=url;a.download='anna-eduplay-offline-'+type+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);return true;
}
