import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {newSession,recordAnswers,nextQuestion,DEMO_QUIZ} from '../assets/cardscan-engine.mjs';
import {cardReport,createLiveSummary,saveLiveSummary,readReports,filterReports,summarizeReports,sessionsCSV,questionsCSV,civilDay,dateBR} from '../assets/pedagogical-reports.mjs';
const require=createRequire(import.meta.url),{open:openVault}=require('../assets/scoped-library.js');
const identity={userId:'master',organizationId:'anna',role:'master'},choices=[{id:'anna',name:'AnnA One',role:'master'},{id:'other',name:'Outra organização',role:'master'}];
const date='2026-12-27T01:00:00Z',rid='12345678-1234-4123-8123-123456789abc';
function setup(){
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const open=(u,o)=>openVault(storage,u,o);return {map,open,v:open('master','anna')};
}
function card(simulation=false,id='card-real'){
 let r=newSession({...DEMO_QUIZ,title:'=Ciências QA',subject:'Computação',grade:'2º ano'},3,{id,simulation,now:date});
 r=recordAnswers(r,[{card:1,choice:0},{card:2,choice:0}],{now:date}).run;r=nextQuestion(r,{now:date});
 r=recordAnswers(r,[{card:1,choice:1},{card:2,choice:0}],{now:date}).run;r=nextQuestion(r,{now:date});return r;
}
const room={requestId:rid,pin:'123456',userId:'master',organizationId:'anna',simulation:false,participation:'individual',quizTitle:'Robótica',quizSubject:'Maker',quizGrade:'3º ano'};
const snap={pin:'123456',host:true,phase:'finished',simulation:false,participation:'individual',count:2,index:1,playerCount:2,roster:[{id:'secret-user',name:'Name private',score:3000},{id:'secret-user2',name:'Name private 2',score:1000}],serverNow:Date.parse(date)};
const makeLive=(roomOverride={},snapOverride={})=>createLiveSummary({room:{...room,...roomOverride},snapshot:{...snap,...snapOverride},identity,choices,now:date});
test('CardScan separates response coverage from accuracy; missing answers are not errors',()=>{
 const r=cardReport(card());assert.deepEqual(r.responses,{correct:3,wrong:1,missing:2,expected:6,answered:4,accuracy:75,coverage:66.7});assert.equal(r.questions.length,2);assert.equal(r.questions[0].correct,2);
 assert.equal(civilDay(date),'2026-12-26');assert.equal(dateBR(date),'26/12/2026');
 const open=cardReport(newSession(DEMO_QUIZ,3,{id:'open',now:date}));assert.equal(open.responses,null);assert.equal(open.status,'open');assert.equal(open.questions.length,0);
});
test('live host result projects totals only, no PIN, names, player ids, team roster or individual answers',()=>{
 const r=makeLive();assert.equal(r.totalPoints,4000);assert.equal(r.units,2);assert.equal(r.status,'closed');assert.equal(r.minPoints,1000);assert.equal(r.maxPoints,3000);
 const raw=JSON.stringify(r);for(const x of ['Name private','secret-user','123456"','roster','pin'])assert.ok(!raw.includes(x),x); // UUID may share digits, not the PIN field.
 const team=makeLive({participation:'team'},{participation:'team'});assert.equal(team.participation,'team');assert.equal(team.units,2);
 const early=makeLive({},{index:0,count:3});assert.equal(early.status,'early');
 const cancelled=makeLive({},{phase:'cancelled',index:-1,count:0,roster:[],playerCount:0});assert.equal(cancelled.status,'cancelled');
});
test('reject unauthorized actor, inaccurate roster, non-final, other scope, mismatch and score out of bounds',()=>{
 for(const [r,s,i,c] of [[room,snap,{...identity,organizationId:'other'},choices],[room,snap,{...identity,role:'teacher'},[{...choices[0],role:'teacher'}]],[room,{...snap,host:false},identity,choices],[room,{...snap,phase:'question'},identity,choices],[room,{...snap,simulation:true},identity,choices],[room,{...snap,playerCount:3},identity,choices],[room,{...snap,roster:[{score:999999},{score:0}]},identity,choices]])assert.throws(()=>createLiveSummary({room:r,snapshot:s,identity:i,choices:c,now:date}));
});
test('save Live summary idempotently, preserve previous record and unrelated vault fields',()=>{
 const {v,map}=setup();v.replace({cardscanRuns:[card()],quizzes:[{id:'q'}]},0);
 const r=makeLive();assert.equal(saveLiveSummary(v,r).added,true);const before=JSON.stringify([...map]);
 assert.equal(saveLiveSummary(v,{...r,recordedAt:'2026-12-28T01:00:00Z'}).added,false);assert.equal(JSON.stringify([...map]),before);
 assert.throws(()=>saveLiveSummary(v,{...r,totalPoints:5000}));assert.equal(JSON.stringify([...map]),before);assert.equal(v.read().quizzes.length,1);assert.equal(v.read().cardscanRuns.length,1);
});
test('default operational only, simulation separate, status/date/format filters, no cross-organization read',()=>{
 const {v,open,map}=setup();v.replace({cardscanRuns:[card(),card(true,'sim'),newSession(DEMO_QUIZ,3,{id:'open',now:date})]},0);saveLiveSummary(v,makeLive());
 const before=JSON.stringify([...map]);const data=readReports({identity,choices,open});assert.equal(data.records.length,4);
 const operational=filterReports(data.records);assert.equal(operational.length,2);assert.equal(filterReports(data.records,{simulation:true}).length,1);assert.equal(filterReports(data.records,{status:'open'}).length,1);assert.equal(filterReports(data.records,{source:'cardscan',query:'ciencias computacao',from:'2026-12-26',to:'2026-12-26'}).length,1);assert.equal(filterReports(data.records,{from:'2026-12-27'}).length,0);assert.throws(()=>filterReports(data.records,{from:'2026-12-27',to:'2026-12-26'}));
 const sum=summarizeReports(operational);assert.equal(sum.responseTotals.accuracy,75);assert.equal(sum.liveIndividuals,2);assert.equal(sum.liveTeams,0);
 assert.deepEqual(readReports({identity:{...identity,organizationId:'other'},choices,open:()=>{throw Error('no read')}}).records,[]);assert.equal(JSON.stringify([...map]),before);
});
test('CSV aggregate formula protection, no raw gabarito, no mixed simulation or named participant',()=>{
 const rows=[cardReport(card()),cardReport(card(true,'sim'))];assert.throws(()=>sessionsCSV(rows));assert.throws(()=>questionsCSV(rows));
 const csv=sessionsCSV([rows[0]]),qs=questionsCSV([rows[0]]);assert.ok(csv.includes("'=Ciências QA"));assert.ok(csv.includes('66,7'));assert.ok(csv.includes('75'));assert.ok(qs.includes('Questão'));assert.ok(!qs.includes('Qual seta'));
 assert.equal(questionsCSV([rows[0]]).split('\r\n').length,3);
});
test('corrupt history isolated by source and no false percentages with zero denominator',()=>{
 const {v,open,map}=setup();v.replace({cardscanRuns:[card()],pedagogicalLive:[{bad:true}]},0);const before=JSON.stringify([...map]);const data=readReports({identity,choices,open});assert.equal(data.records.length,1);assert.deepEqual(data.unavailable,['EduPlay Live']);assert.equal(JSON.stringify([...map]),before);const empty=summarizeReports([]);assert.equal(empty.responseTotals.accuracy,null);assert.equal(empty.responseTotals.coverage,null);
});
