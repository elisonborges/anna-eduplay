import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readCatalog,filterRecords,projectRecord,dateBR} from '../assets/workspace-catalog.mjs';
import {DEMO,saveGame} from '../assets/interactive-games.mjs';
import {DEMO_MISSION,saveMission} from '../assets/mission-engine.mjs';
import {DEMO_LESSON,saveLesson} from '../assets/lesson-engine.mjs';
import {DEMO_STUDY,saveStudy} from '../assets/study-engine.mjs';
const require=createRequire(import.meta.url),{open:openVault}=require('../assets/scoped-library.js');
const identity={userId:'teacher',organizationId:'anna',role:'teacher'},choices=[{id:'anna',name:'AnnA One',role:'teacher'},{id:'other',name:'Outra organização',role:'teacher'}];
const now='2026-12-27T01:00:00Z';
function setup(){
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},open=(user,org)=>openVault(storage,user,org);
 const vault=open('teacher','anna');
 vault.replace({quizzes:[{id:'q',title:'Ciências – Robô',subject:'Computação',grade:'2º ano',tags:['Revisão'],questions:[{answer:'não projetar'}],updatedAt:now}],cardscanRuns:[{id:'r',name:'não projetar'}],draft:{title:'não projetar'}},0);
 saveGame(vault,{...DEMO,title:'Jogo da escola'},{makeId:()=> 'g',now});
 saveMission(vault,{...DEMO_MISSION,title:'Missão do robô'},{makeId:()=> 'm',now});
 saveLesson(vault,{...DEMO_LESSON,title:'Aula de robótica'},{makeId:()=> 'l',now});
 saveStudy(vault,{...DEMO_STUDY,title:'Estudo de robótica'},{makeId:()=> 's',now});
 open('teacher','other').replace({quizzes:[{id:'q2',title:'Outra organização'}],interactiveGames:vault.read().interactiveGames},0);
 return {map,open,vault};
}
test('catalog projects exactly five content formats with no answers, session, draft, identity, mutation or duplication',()=>{
 const {map,open}=setup(),before=JSON.stringify([...map]);const r=readCatalog({identity,choices,open});
 assert.equal(r.records.length,5);assert.deepEqual(r.records.map(x=>x.kind),['quiz','game','mission','lesson','study']);assert.equal(r.unavailable.length,0);
 assert.ok(!JSON.stringify(r).includes('não projetar'));assert.ok(!JSON.stringify(r).includes('teacher'));assert.equal(JSON.stringify([...map]),before);
});
test('no scope, other scope, role mismatch and non-pilot preserve selected organization and pilot boundaries',()=>{
 const {open}=setup();for(const id of [null,{...identity,organizationId:'unknown'},{...identity,role:'student'}])assert.deepEqual(readCatalog({identity:id,choices,open:()=>{throw Error('unexpected read')}}).records,[]);
 const r=readCatalog({identity:{...identity,organizationId:'other'},choices,open});assert.deepEqual(r.records.map(x=>x.title),['Outra organização']);assert.equal(r.records[0].kind,'quiz');
});
test('accent-insensitive multiword, state, type and date sorting without modifying original records',()=>{
 const {open}=setup();const data=readCatalog({identity,choices,open}).records;
 assert.equal(filterRecords(data,{query:'ciencias revisao',kind:'quiz'}).length,1);
 assert.equal(filterRecords(data,{query:'robo'}).length,4);
 const archived={...data[0],archivedAt:now};assert.equal(filterRecords([archived]).length,0);assert.deepEqual(filterRecords([archived],{state:'archived'}),[archived]);
 const result=filterRecords(data,{sort:'title'});assert.equal(result[0].kind,'lesson');assert.equal(data[0].kind,'quiz');assert.equal(dateBR(now),'26/12/2026');
});
test('damaged content vault isolates one format; never silently erases invalid records',()=>{
 const {vault,open,map}=setup();const v=vault.read();vault.replace({interactiveGames:[{id:'bad'}]},v.revision);const before=JSON.stringify([...map]);const r=readCatalog({identity,choices,open});assert.equal(r.records.length,4);assert.deepEqual(r.unavailable,['Interactive Games']);assert.equal(JSON.stringify([...map]),before);
});
test('metadata whitelist, unknown kind and invalid records',()=>{
 assert.equal(projectRecord('unexpected',{id:'a',title:'X'}),null);assert.equal(projectRecord('quiz',{title:'X'}),null);
 const r=projectRecord('quiz',{id:'q',title:'Quiz',questions:[{correct:1}],token:'secret',tags:['área',5],userId:'private'});
 assert.deepEqual(Object.keys(r),['kind','id','title','subject','grade','tags','archivedAt','updatedAt','version']);assert.deepEqual(r.tags,['área']);
});
