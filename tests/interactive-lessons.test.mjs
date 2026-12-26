import test from 'node:test';import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import worker,{EduPlayRoom,gameStorage,sanitizeLesson as serverSanitize,sanitizeGame,missionQuiz as serverQuiz} from '../live/worker.js';
import {DEMO_LESSON,normalizeLesson,saveLesson,archiveLesson,readLessons,lessonRecords,missionQuiz,importLessons,progressFor,visitPage,completePage} from '../assets/lesson-engine.mjs';
import {mergeLessons,syncLessons,openLesson,freshLessonToken} from '../assets/lesson-cloud.mjs';
import {DEMO} from '../assets/interactive-games.mjs';
const require=createRequire(import.meta.url),{open}=require('../assets/scoped-library.js');
const time='2026-12-26T20:00:00.000Z',base={...normalizeLesson(DEMO_LESSON),id:'lesson-qa',version:1,createdAt:time,updatedAt:time,archivedAt:null},actor={userId:'teacher',organizationId:'anna',role:'teacher',master:false},master={...actor,userId:'master',role:'master',master:true};
function vault(){const m=new Map();return open({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},'teacher','anna')}
function storage(){const m=new Map();return {m,get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{if(typeof k==='string')m.set(k,structuredClone(v));else for(const [key,value] of Object.entries(k))m.set(key,structuredClone(value))},list:async({prefix,limit,startAfter})=>new Map([...m].filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit))}}
async function call(s,action,input={},who=actor,now=1000,kind='lessons'){return gameStorage(s,action,{actor:who,input},now,kind)}
async function data(...args){const r=await call(...args);assert.ok(r.ok,await r.clone().text());return r.json()}
test('format server and client canonicalize same lesson, remove arbitrary metadata and enforce limits',()=>{
 const x={...DEMO_LESSON,student:'private',steps:[...DEMO_LESSON.steps,{type:'game',title:'Associação',instructions:'Combine os comandos.',game:{...DEMO,author:'private'}}]};
 const m=normalizeLesson(x);assert.deepEqual(m,serverSanitize(m,sanitizeGame,serverQuiz));assert.equal(m.student,undefined);assert.equal(m.steps[3].game.author,undefined);
 assert.throws(()=>normalizeLesson({...x,steps:Array(13).fill(x.steps[0])}));assert.throws(()=>normalizeLesson({...x,steps:[{...x.steps[0],resource:'https://evil.example'}]}));assert.throws(()=>normalizeLesson({...x,steps:[{...x.steps[0],resource:'https://labpc.annaone.com.br/a?token=test'}]}));
 assert.equal(normalizeLesson({...x,steps:[{...x.steps[0],resource:'https://labpc.annaone.com.br/aprender/'}]}).steps[0].resource,'https://labpc.annaone.com.br/aprender/');
});
test('reading examples and reflections are bounded and strip all other data',()=>{
 const m=normalizeLesson(DEMO_LESSON);assert.equal(m.steps[0].example,DEMO_LESSON.steps[0].example);
 assert.throws(()=>normalizeLesson({...m,steps:[{...m.steps[0],instructions:'a'.repeat(1201)}]}));assert.throws(()=>normalizeLesson({...m,steps:[{...m.steps[1],prompt:''}]}));
 assert.throws(()=>normalizeLesson({...m,steps:[{...m.steps[0],type:'robot'}]}));assert.equal(normalizeLesson({...m,steps:[{...m.steps[0],private:'x'}]}).steps[0].private,undefined);
});
test('reuse quiz snapshot validates gabarito and avoids copying identities/metadata',()=>{
 const quiz={id:'private',title:'Quizz',questions:[{prompt:'Q?',options:['A','B'],correct:1,student:'private'}]};const snapshot=missionQuiz(quiz);assert.equal(snapshot.id,undefined);assert.equal(snapshot.questions[0].student,undefined);assert.throws(()=>missionQuiz({...quiz,questions:Array(11).fill(quiz.questions[0])}));assert.throws(()=>missionQuiz({...quiz,questions:[{...quiz.questions[0],correct:2}]}));
});
test('local lesson author lifecycle, preserves quizzes, games, CardScan and safe backup import',()=>{
 const v=vault();v.replace({quizzes:[{id:'quiz'}],interactiveGames:[{id:'game'}],cardscanRuns:[{id:'card'}],missions:[{id:'mission'}]},0);
 const m=saveLesson(v,DEMO_LESSON,{makeId:()=> 'lesson-qa',now:time});assert.equal(m.version,1);
 const a=archiveLesson(v,m.id,m.version,true,time);assert.equal(a.version,2);assert.throws(()=>saveLesson(v,DEMO_LESSON,{id:m.id,version:1}));
 const b=archiveLesson(v,m.id,2,false,time);assert.equal(b.version,3);const backup={format:'anna-lesson-backup-v1',lessons:readLessons(v)};
 assert.equal(importLessons(v,backup),0);assert.throws(()=>importLessons(v,{...backup,lessons:[{...b,title:'different'}]}));const fresh=vault();assert.equal(importLessons(fresh,backup),1);
 assert.deepEqual(v.read().quizzes,[{id:'quiz'}]);assert.deepEqual(v.read().interactiveGames,[{id:'game'}]);assert.deepEqual(v.read().cardscanRuns,[{id:'card'}]);assert.deepEqual(v.read().missions,[{id:'mission'}]);
});
test('progress resumes visited page, prohibits skipping and preserves achievement on review',()=>{
 const m=normalizeLesson(DEMO_LESSON);let state=progressFor(m,{format:'anna-lesson-progress-v1',completed:0,cursor:0,student:'x'});assert.equal(state.student,undefined);
 assert.throws(()=>visitPage(m,state,1));state=completePage(m,state);state=completePage(m,state);assert.equal(state.completed,2);
 state=visitPage(m,state,0);assert.equal(state.completed,2);assert.equal(state.cursor,0);state=completePage(m,state);assert.equal(state.completed,2);state=visitPage(m,state,2);
 state=completePage(m,state);assert.equal(state.completed,3);assert.throws(()=>completePage(m,state));assert.equal(progressFor(m,{...state,cursor:2}).cursor,2);assert.equal(progressFor(m,{...state,completed:100}).completed,0);
});
test('lesson cloud CAS, no deletion and cross-scope isolation; separate games keys untouched',async()=>{
 const s=storage();s.m.set('games:lib:kept:meta',{revision:3,chunks:1});
 const r=await data(s,'sync',{revision:0,records:[base]});assert.equal(r.revision,1);
 assert.deepEqual((await data(s,'read',{},master)).records,[]);assert.deepEqual((await data(s,'read',{},{...actor,organizationId:'other'})).records,[]);
 assert.equal((await call(s,'sync',{revision:1,records:[]})).status,409);
 assert.equal((await call(s,'sync',{revision:0,records:[{...base,version:2}]})).status,409);
 assert.equal((await data(s,'sync',{revision:0,records:[base]})).revision,1);assert.deepEqual(s.m.get('games:lib:kept:meta'),{revision:3,chunks:1});
});
test('lesson-specific revocable publications: active version, hash only, no data leak, owner/Master, expiration',async()=>{
 const s=storage(),token=freshLessonToken();const request={token,id:base.id,version:1,days:1};assert.equal((await call(s,'publish',request)).status,409);await data(s,'sync',{revision:0,records:[base]});
 const pub=await data(s,'publish',request);assert.equal((await data(s,'publish',request)).id,pub.id);assert.ok(!JSON.stringify([...s.m]).includes(token));
 const read=await data(s,'open',{token},null);assert.deepEqual(read.activity,normalizeLesson(DEMO_LESSON));assert.equal(read.activity.id,undefined);
 assert.equal((await call(s,'open',{token},null,86401000)).status,404);assert.equal((await call(s,'open',{token},null,1000,'games')).status,404);assert.equal((await call(s,'open',{token},null,1000,'missions')).status,404);
 assert.equal((await call(s,'revoke',{id:pub.id},{...actor,userId:'stranger'})).status,404);assert.equal((await call(s,'revoke',{id:pub.id},{...master,organizationId:'other'})).status,404);
 assert.equal((await data(s,'list',{},master)).publications.length,1);assert.equal((await data(s,'revoke',{id:pub.id},master)).status,'revoked');assert.equal((await call(s,'open',{token},null)).status,404);
});
test('three-way lesson sync restores between devices, handles conflicts without overwrite',async()=>{
 const s=storage(),a=vault(),b=vault();
 saveLesson(a,DEMO_LESSON,{makeId:()=>base.id,now:time});const request=(action,payload)=>data(s,action,payload||{});
 await syncLessons(a,request,()=>true);await syncLessons(b,request,()=>true);assert.equal(readLessons(b).length,1);
 saveLesson(b,{...DEMO_LESSON,title:'Outro dispositivo'},{id:base.id,version:1,now:time});await syncLessons(b,request,()=>true);await syncLessons(a,request,()=>true);assert.equal(readLessons(a)[0].title,'Outro dispositivo');
 const local={...base,version:2,title:'Local'},remote={...base,version:2,title:'Nuvem'};assert.throws(()=>mergeLessons([local],[base],[remote]),/Conflito/);assert.equal(mergeLessons([local],[base],[remote],{copyConflicts:true,makeId:()=> 'copy'}).length,2);
 await assert.rejects(syncLessons(a,request,()=>false),/Organização/);
});
test('HTTP gateway routes lesson and game to distinct existing DO names; denies foreign origin and missing auth',async()=>{
 const objects=new Map(),names=[],env={SESSIONS:{idFromName:x=>{names.push(x);return x},get:id=>{if(!objects.has(id)){const s=storage();objects.set(id,new EduPlayRoom({storage:s,blockConcurrencyWhile:async f=>f()}))}return {fetch:(u,o)=>objects.get(id).fetch(new Request(u,o))}}},CENTRAL_AUTH:{fetch:async()=>Response.json({authenticated:true,scope:'eduplay-context-v1',user_id:'master',master:true,institutions:[{id:'anna',name:'AnnA One',role:'master'}]})}};
 const req=(url,body={},token=true,origin)=>new Request('https://worker/'+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer fixture'}:{}),...(origin?{Origin:origin}:{})},body:JSON.stringify({organizationId:'anna',...body})});
 assert.equal((await worker.fetch(req('lessons/read',{},false),env)).status,401);
 assert.equal((await worker.fetch(req('lessons/read',{},true,'https://evil.example'),env)).status,403);
 assert.equal((await worker.fetch(req('lessons/sync',{revision:0,records:[base]}),env)).status,200);
 assert.equal((await worker.fetch(req('games/read'),env)).status,200);
 assert.equal((await worker.fetch(req('missions/read'),env)).status,200);assert.deepEqual(names,['interactive-lessons-pilot-v1','interactive-games-pilot-v1','mission-lab-pilot-v1']);assert.equal((await worker.fetch(new Request('https://worker/health'),env).then(r=>r.json())).lessonsRevision,'r11');
});
test('student fetch uses token in POST only, no bearer or identity; revoked error blocks',async()=>{
 const token=freshLessonToken();const r=await openLesson('#p='+token,async(u,o)=>{assert.ok(u.endsWith('/lessons/open'));assert.equal(o.headers.Authorization,undefined);assert.deepEqual(JSON.parse(o.body),{token});return Response.json({activity:normalizeLesson(DEMO_LESSON),expiresAt:Date.now()+10000})});assert.deepEqual(r.lesson,normalizeLesson(DEMO_LESSON));await assert.rejects(openLesson('#p='+token,async()=>Response.json({error:'Link revogado'},{status:404})),/revogado/);
});
