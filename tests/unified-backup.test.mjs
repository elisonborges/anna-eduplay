import test from 'node:test';
import assert from 'node:assert/strict';
import lib from '../assets/scoped-library.js';
import {createBackup,verifyBackup,planRecovery,applyRecovery} from '../assets/unified-backup.mjs';
import {DEMO,saveGame} from '../assets/interactive-games.mjs';
import {DEMO_MISSION,saveMission} from '../assets/mission-engine.mjs';
import {DEMO_LESSON,saveLesson} from '../assets/lesson-engine.mjs';
import {DEMO_STUDY,saveStudy} from '../assets/study-engine.mjs';
import {newSession,DEMO_QUIZ} from '../assets/cardscan-engine.mjs';
import {saveLiveSummary} from '../assets/pedagogical-reports.mjs';
const identity={userId:'qa',organizationId:'anna',role:'master'},choices=[{id:'anna',name:'AnnA One',role:'master'},{id:'other',name:'Outra',role:'master'}];
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const vault=(s=storage(),i=identity)=>lib.open(s,i.userId,i.organizationId);
const at='2026-12-27T01:00:00Z',q={prompt:'Pergunta?',type:'boolean',options:['Sim','Não'],correct:0};
function populate(v){
 v.replace({quizzes:[{id:'quiz',title:'Quiz',questions:[q],publicCopyId:'do-not-export'}],questions:[{id:'bank',...q}],draft:{editing:'quiz',title:'draft',questions:[{...q,answerSelected:false}],savedAt:1},cloudRevision:42,secret:'never'},0);
 saveGame(v,DEMO,{makeId:()=> 'game',now:at});saveMission(v,DEMO_MISSION,{makeId:()=> 'mission',now:at});saveLesson(v,DEMO_LESSON,{makeId:()=> 'lesson',now:at});saveStudy(v,DEMO_STUDY,{makeId:()=> 'study',now:at});
 let base=v.read();v.replace({cardscanRuns:[newSession(DEMO_QUIZ,2,{id:'card',simulation:true,now:at})]},base.revision);
 saveLiveSummary(v,{format:'anna-eduplay-live-summary-v1',id:'12345678-1234-4123-8123-123456789abc',title:'Simulação',subject:'',grade:'',simulation:true,status:'closed',participation:'individual',units:1,planned:1,reached:1,totalPoints:1000,minPoints:1000,maxPoints:1000,recordedAt:at});
}
test('cópia integral do acervo local, sem publicações ou credenciais; recuperação em outro navegador',async()=>{
 const a=vault(),b=vault();populate(a);const backup=await createBackup(a,identity,choices,at);
 assert.equal(Object.keys(backup.data).length,9);assert(!JSON.stringify(backup).includes('do-not-export'));assert(!JSON.stringify(backup).includes('never'));assert(!JSON.stringify(backup).includes('cloudRevision'));
 const verified=await verifyBackup(backup,identity,choices),plan=planRecovery(b,verified,identity,choices);assert.equal(plan.summary.reduce((n,r)=>n+r.added,0),9);assert.equal(b.read().revision,0);
 applyRecovery(b,verified,identity,choices,plan.revision);assert.equal(b.read().revision,1);assert.equal(b.read().cloudRevision,0);assert.equal(b.read().draft.editing,null);
 assert.deepEqual((await createBackup(b,identity,choices,at)).data,backup.data);
 const repeat=planRecovery(b,verified,identity,choices);assert.equal(repeat.summary.reduce((n,r)=>n+r.existing,0),9);applyRecovery(b,verified,identity,choices,1);assert.equal(b.read().revision,1);
});
test('divergência não substitui, demais registros são acrescentados',async()=>{
 const a=vault(),b=vault();populate(a);b.replace({quizzes:[{id:'quiz',title:'Preservar',questions:[q],publicCopyId:'atual'}],draft:{title:'Atual',questions:[],savedAt:2}},0);
 const data=await verifyBackup(await createBackup(a,identity,choices),identity,choices);
 const plan=planRecovery(b,data,identity,choices);assert.equal(plan.summary.reduce((n,r)=>n+r.conflicts,0),2);applyRecovery(b,data,identity,choices,0+1);assert.equal(b.read().quizzes[0].title,'Preservar');assert.equal(b.read().quizzes[0].publicCopyId,'atual');assert.equal(b.read().draft.title,'Atual');
});
test('arquivo de outra conta ou organização, perfil sem concessão e corrupção rejeitados',async()=>{
 const a=vault();populate(a);const backup=await createBackup(a,identity,choices);
 await assert.rejects(verifyBackup(backup,{...identity,userId:'else'},choices));await assert.rejects(verifyBackup(backup,{...identity,organizationId:'other'},choices));await assert.rejects(verifyBackup(backup,{...identity,role:'student'},choices));
 backup.data.quizzes[0].title='alterado';await assert.rejects(verifyBackup(backup,identity,choices),/corrompido/);
});
test('organização não piloto exporta só os três campos autorizados',async()=>{
 const who={...identity,organizationId:'other'},v=vault(storage(),who);populate(v);const backup=await createBackup(v,who,choices);
 assert.deepEqual(Object.keys(backup.data),['quizzes','questions','draft']);const parsed=await verifyBackup(backup,who,choices);assert.equal(planRecovery(v,parsed,who,choices).summary.length,3);
});
test('mudança entre prévia e confirmação e falha em gravação preservam tudo',async()=>{
 const a=vault(),s=storage(),b=vault(s);populate(a);const verified=await verifyBackup(await createBackup(a,identity,choices),identity,choices);const p=planRecovery(b,verified,identity,choices);
 b.replace({quizzes:[{id:'existing',title:'Atual',questions:[q]}]},0);const before=s.getItem(b.key);
 assert.throws(()=>applyRecovery(b,verified,identity,choices,p.revision),/mudou/);assert.equal(s.getItem(b.key),before);
 s.setItem=()=>{throw Error('quota')};assert.throws(()=>applyRecovery(b,verified,identity,choices,1),/quota/);assert.equal(s.getItem(b.key),before);
});
test('registro inválido não gera backup enganoso',async()=>{const a=vault();a.replace({quizzes:[{id:'bad',title:'Sem questão',questions:[]}]},0);await assert.rejects(createBackup(a,identity,choices),/Quiz inválido/);});
