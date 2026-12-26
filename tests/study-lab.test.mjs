import test from 'node:test';import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import worker,{EduPlayRoom,gameStorage,sanitizeStudy as serverSanitize} from '../live/worker.js';
import {DEMO_STUDY,normalizeStudy,saveStudy,archiveStudy,readStudies,studyRecords,importStudies,progressFor,brazilDay,dayLabel,dueCards,rateCard,studyStats,cardsFromQuestions} from '../assets/study-engine.mjs';
import {mergeStudies,syncStudies,openStudy,freshStudyToken} from '../assets/study-cloud.mjs';
import {DEMO} from '../assets/interactive-games.mjs';
const require=createRequire(import.meta.url),{open}=require('../assets/scoped-library.js');
const time='2026-12-26T20:00:00.000Z',base={...normalizeStudy(DEMO_STUDY),id:'study-qa',version:1,createdAt:time,updatedAt:time,archivedAt:null},actor={userId:'teacher',organizationId:'anna',role:'teacher',master:false},master={...actor,userId:'master',role:'master',master:true};
function vault(){const m=new Map();return open({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},'teacher','anna')}
function storage(){const m=new Map();return {m,get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{if(typeof k==='string')m.set(k,structuredClone(v));else for(const [key,value] of Object.entries(k))m.set(key,structuredClone(value))},list:async({prefix,limit,startAfter})=>new Map([...m].filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit))}}
async function call(s,action,input={},who=actor,now=1000,kind='studies'){return gameStorage(s,action,{actor:who,input},now,kind)}
async function data(...args){const r=await call(...args);assert.ok(r.ok,await r.clone().text());return r.json()}
test('Study deck canonical validation matches server, bounds content and strips identities',()=>{
 const m=normalizeStudy({...DEMO_STUDY,student:'private',cards:DEMO_STUDY.cards.map(c=>({...c,student:'private'}))});assert.deepEqual(m,serverSanitize(m));assert.equal(m.student,undefined);assert.equal(m.cards[0].student,undefined);
 assert.throws(()=>normalizeStudy({...m,cards:Array(31).fill(m.cards[0])}));assert.throws(()=>normalizeStudy({...m,cards:[{...m.cards[0],answer:''}]}));assert.throws(()=>normalizeStudy({...m,cards:[{...m.cards[1],correct:4}]}));assert.throws(()=>normalizeStudy({...m,cards:[{...m.cards[1],options:['X','x','Y','Z']}]}));
});
test('reuse questions from quiz and lessons as independent copies, no private metadata',()=>{
 const q={prompt:'Qual?',options:['A','B'],correct:1,id:'private',student:'private',explanation:'Explicação'};const cards=cardsFromQuestions([q]);assert.equal(cards[0].correct,1);assert.equal(cards[0].id,undefined);assert.equal(cards[0].student,undefined);assert.equal(cards[0].explanation,'Explicação');q.options[1]='C';assert.equal(cards[0].options[1],'B');assert.throws(()=>cardsFromQuestions([]));assert.throws(()=>cardsFromQuestions(Array(31).fill(q)));
});
test('local study author lifecycle, preserves quizzes, games, CardScan and safe backup import',()=>{
 const v=vault();v.replace({quizzes:[{id:'quiz'}],interactiveGames:[{id:'game'}],cardscanRuns:[{id:'card'}],missions:[{id:'mission'}],lessons:[{id:'lesson'}]},0);
 const m=saveStudy(v,DEMO_STUDY,{makeId:()=> 'study-qa',now:time});assert.equal(m.version,1);
 const a=archiveStudy(v,m.id,m.version,true,time);assert.equal(a.version,2);assert.throws(()=>saveStudy(v,DEMO_STUDY,{id:m.id,version:1}));
 const b=archiveStudy(v,m.id,2,false,time);assert.equal(b.version,3);const backup={format:'anna-study-backup-v1',studies:readStudies(v)};
 assert.equal(importStudies(v,backup),0);assert.throws(()=>importStudies(v,{...backup,studies:[{...b,title:'different'}]}));const fresh=vault();assert.equal(importStudies(fresh,backup),1);
 assert.deepEqual(v.read().quizzes,[{id:'quiz'}]);assert.deepEqual(v.read().interactiveGames,[{id:'game'}]);assert.deepEqual(v.read().cardscanRuns,[{id:'card'}]);assert.deepEqual(v.read().missions,[{id:'mission'}]);assert.deepEqual(v.read().lessons,[{id:'lesson'}]);
});
test('spaced recurrence follows 1,3,7,14,30 days, wrong answers return today and due cards precede new',()=>{
 const m=normalizeStudy(DEMO_STUDY),today=brazilDay(Date.parse('2026-12-26T23:00:00Z'));let p=progressFor(m,null);assert.deepEqual(dueCards(m,p,today),[0,1,2]);
 p=rateCard(m,p,0,true,today);assert.equal(p.cards[0].due,today+1);assert.throws(()=>rateCard(m,p,0,true,today));p=rateCard(m,p,1,false,today);assert.deepEqual(dueCards(m,p,today),[1,2]);
 let day=today+1;for(const interval of [3,7,14,30,30]){p=rateCard(m,p,0,true,day);assert.equal(p.cards[0].due,day+interval);day+=interval}
 p=rateCard(m,p,0,false,day);assert.equal(p.cards[0].level,0);assert.equal(p.cards[0].due,day);
 const s=studyStats(m,p,day);assert.equal(s.studied,2);assert.equal(s.due,3);assert.equal(s.recalled,6);
});
test('Brasilia calendar rollover and valid saved progress; no identifiers and invalid state reset',()=>{
 const a=brazilDay(Date.parse('2026-12-27T02:59:59Z')),b=brazilDay(Date.parse('2026-12-27T03:00:00Z'));assert.equal(b,a+1);assert.equal(dayLabel(a),'26/12/2026');assert.equal(dayLabel(b),'27/12/2026');
 const m=normalizeStudy(DEMO_STUDY);let p=rateCard(m,progressFor(m,null),0,true,a);p.student='private';p.cards[1].level=99;p.cards[2].student='x';const saved=progressFor(m,p);assert.equal(saved.student,undefined);assert.equal(saved.cards[1].level,0);assert.equal(saved.cards[2].student,undefined);assert.equal(saved.cards[0].due,a+1);
});
test('study cloud CAS, no deletion and cross-scope isolation; separate games keys untouched',async()=>{
 const s=storage();s.m.set('games:lib:kept:meta',{revision:3,chunks:1});
 const r=await data(s,'sync',{revision:0,records:[base]});assert.equal(r.revision,1);
 assert.deepEqual((await data(s,'read',{},master)).records,[]);assert.deepEqual((await data(s,'read',{},{...actor,organizationId:'other'})).records,[]);
 assert.equal((await call(s,'sync',{revision:1,records:[]})).status,409);
 assert.equal((await call(s,'sync',{revision:0,records:[{...base,version:2}]})).status,409);
 assert.equal((await data(s,'sync',{revision:0,records:[base]})).revision,1);assert.deepEqual(s.m.get('games:lib:kept:meta'),{revision:3,chunks:1});
});
test('study-specific revocable publications: active version, hash only, no data leak, owner/Master, expiration',async()=>{
 const s=storage(),token=freshStudyToken();const request={token,id:base.id,version:1,days:1};assert.equal((await call(s,'publish',request)).status,409);await data(s,'sync',{revision:0,records:[base]});
 const pub=await data(s,'publish',request);assert.equal((await data(s,'publish',request)).id,pub.id);assert.ok(!JSON.stringify([...s.m]).includes(token));
 const read=await data(s,'open',{token},null);assert.deepEqual(read.activity,normalizeStudy(DEMO_STUDY));assert.equal(read.activity.id,undefined);
 assert.equal((await call(s,'open',{token},null,86401000)).status,404);assert.equal((await call(s,'open',{token},null,1000,'games')).status,404);assert.equal((await call(s,'open',{token},null,1000,'missions')).status,404);assert.equal((await call(s,'open',{token},null,1000,'lessons')).status,404);
 assert.equal((await call(s,'revoke',{id:pub.id},{...actor,userId:'stranger'})).status,404);assert.equal((await call(s,'revoke',{id:pub.id},{...master,organizationId:'other'})).status,404);
 assert.equal((await data(s,'list',{},master)).publications.length,1);assert.equal((await data(s,'revoke',{id:pub.id},master)).status,'revoked');assert.equal((await call(s,'open',{token},null)).status,404);
});
test('three-way study sync restores between devices, handles conflicts without overwrite',async()=>{
 const s=storage(),a=vault(),b=vault();
 saveStudy(a,DEMO_STUDY,{makeId:()=>base.id,now:time});const request=(action,payload)=>data(s,action,payload||{});
 await syncStudies(a,request,()=>true);await syncStudies(b,request,()=>true);assert.equal(readStudies(b).length,1);
 saveStudy(b,{...DEMO_STUDY,title:'Outro dispositivo'},{id:base.id,version:1,now:time});await syncStudies(b,request,()=>true);await syncStudies(a,request,()=>true);assert.equal(readStudies(a)[0].title,'Outro dispositivo');
 const local={...base,version:2,title:'Local'},remote={...base,version:2,title:'Nuvem'};assert.throws(()=>mergeStudies([local],[base],[remote]),/Conflito/);assert.equal(mergeStudies([local],[base],[remote],{copyConflicts:true,makeId:()=> 'copy'}).length,2);
 await assert.rejects(syncStudies(a,request,()=>false),/Organização/);
});
test('HTTP gateway routes study and game to distinct existing DO names; denies foreign origin and missing auth',async()=>{
 const objects=new Map(),names=[],env={SESSIONS:{idFromName:x=>{names.push(x);return x},get:id=>{if(!objects.has(id)){const s=storage();objects.set(id,new EduPlayRoom({storage:s,blockConcurrencyWhile:async f=>f()}))}return {fetch:(u,o)=>objects.get(id).fetch(new Request(u,o))}}},CENTRAL_AUTH:{fetch:async()=>Response.json({authenticated:true,scope:'eduplay-context-v1',user_id:'master',master:true,institutions:[{id:'anna',name:'AnnA One',role:'master'}]})}};
 const req=(url,body={},token=true,origin)=>new Request('https://worker/'+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer fixture'}:{}),...(origin?{Origin:origin}:{})},body:JSON.stringify({organizationId:'anna',...body})});
 assert.equal((await worker.fetch(req('studies/read',{},false),env)).status,401);
 assert.equal((await worker.fetch(req('studies/read',{},true,'https://evil.example'),env)).status,403);
 assert.equal((await worker.fetch(req('studies/sync',{revision:0,records:[base]}),env)).status,200);
 assert.equal((await worker.fetch(req('games/read'),env)).status,200);
 assert.equal((await worker.fetch(req('missions/read'),env)).status,200);assert.equal((await worker.fetch(req('lessons/read'),env)).status,200);assert.deepEqual(names,['study-lab-pilot-v1','interactive-games-pilot-v1','mission-lab-pilot-v1','interactive-lessons-pilot-v1']);assert.equal((await worker.fetch(new Request('https://worker/health'),env).then(r=>r.json())).studiesRevision,'r12b');
});
test('student fetch uses token in POST only, no bearer or identity; revoked error blocks',async()=>{
 const token=freshStudyToken();const r=await openStudy('#p='+token,async(u,o)=>{assert.ok(u.endsWith('/studies/open'));assert.equal(o.headers.Authorization,undefined);assert.deepEqual(JSON.parse(o.body),{token});return Response.json({activity:normalizeStudy(DEMO_STUDY),expiresAt:Date.now()+10000})});assert.deepEqual(r.study,normalizeStudy(DEMO_STUDY));await assert.rejects(openStudy('#p='+token,async()=>Response.json({error:'Link revogado'},{status:404})),/revogado/);
});

test('long study publication supports successive 30-day intervals without extending other modules',async()=>{
 const s=storage();await data(s,'sync',{revision:0,records:[base]});const now=1000,token=freshStudyToken();
 for(const days of [90,180,365]){const t=days===90?token:freshStudyToken(),p=await data(s,'publish',{id:base.id,version:1,days,token:t});assert.equal(p.expiresAt,now+days*86400000);assert.equal((await call(s,'open',{token:t},null,now+(days-1)*86400000)).status,200);assert.equal((await call(s,'open',{token:t},null,p.expiresAt)).status,404)}
 assert.equal((await call(s,'publish',{id:base.id,version:1,days:366,token:freshStudyToken()})).status,400);
 for(const kind of ['games','missions','lessons'])assert.equal((await call(s,'publish',{id:base.id,version:1,days:90,token:freshStudyToken()},actor,now,kind)).status,400);
});
