import test from 'node:test';import assert from 'node:assert/strict';
import {validClassroomResource} from '../assets/classroom-bridge.mjs';
import worker,{gameStorage,sanitizeStudy,sanitizeGame,sanitizeMission,sanitizeLesson,missionQuiz} from '../live/worker.js';
import {DEMO_STUDY} from '../assets/study-engine.mjs';
import {DEMO_LESSON} from '../assets/lesson-engine.mjs';
import {DEMO_MISSION} from '../assets/mission-engine.mjs';
import {DEMO} from '../assets/interactive-games.mjs';
const token='a'.repeat(64),actor={userId:'teacher',organizationId:'anna',role:'teacher',master:false},time='2026-12-26T20:00:00.000Z',now=1000;
function storage(){const m=new Map();return {get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{if(typeof k==='string')m.set(k,structuredClone(v));else for(const [key,value] of Object.entries(k))m.set(key,structuredClone(value))},list:async()=>new Map()}}
const cases=[['games',sanitizeGame(DEMO),'/interactive-games/'],['missions',sanitizeMission(DEMO_MISSION,sanitizeGame),'/mission-lab/'],['lessons',sanitizeLesson(DEMO_LESSON,sanitizeGame,missionQuiz),'/interactive-lessons/'],['studies',sanitizeStudy(DEMO_STUDY),'/study-lab/']];
test('only immutable revocable official capability links may be shared, never portable payload',()=>{
 for(const [, ,path]of cases){const url='https://eduplay.annaone.com.br'+path+'#p='+token;assert.equal(validClassroomResource(url),url)}
 for(const url of ['https://evil.test/study-lab/#p='+token,'https://eduplay.annaone.com.br/study-lab/?x=1#p='+token,'https://eduplay.annaone.com.br/study-lab/#j=abc','https://eduplay.annaone.com.br/game/#p='+token,'https://user@eduplay.annaone.com.br/study-lab/#p='+token])assert.equal(validClassroomResource(url),null);
});
for(const [kind,activity]of cases)test(kind+': authenticated Classroom inspection is org-scoped and does not disclose content or token',async()=>{
 const s=storage(),record={...activity,id:'qa',version:1,createdAt:time,updatedAt:time,archivedAt:null};
 const call=(action,input={},who=actor,t=now)=>gameStorage(s,action,{actor:who,input},t,kind);
 assert.equal((await call('inspect',{token},null)).status,403);
 assert.equal((await call('sync',{revision:0,records:[record]})).status,200);
 const pub=await call('publish',{id:'qa',version:1,days:1,token});assert.equal(pub.status,201);
 const p=await pub.json();const r=await call('inspect',{token});assert.equal(r.status,200);const view=await r.json();assert.deepEqual(Object.keys(view).sort(),['expiresAt','id','kind','title','version']);assert.equal(view.kind,kind);assert.equal(view.id,p.id);assert.ok(!JSON.stringify(view).includes(token));
 assert.equal((await call('inspect',{token},{...actor,userId:'other'})).status,404);assert.equal((await call('inspect',{token},{...actor,organizationId:'other',master:true})).status,404);assert.equal((await call('inspect',{token},{...actor,userId:'master',master:true})).status,200);
 assert.equal((await call('inspect',{token},actor,now+86400000)).status,404);await call('revoke',{id:p.id});assert.equal((await call('inspect',{token})).status,404);
});
test('inspect gateway refuses anonymous or foreign origin before accessing storage',async()=>{
 const env={SESSIONS:{},CENTRAL_AUTH:{}};const req=(origin)=>new Request('https://worker/games/inspect',{method:'POST',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:JSON.stringify({token,organizationId:'anna'})});
 assert.equal((await worker.fetch(req(),env)).status,401);assert.equal((await worker.fetch(req('https://evil.test'),env)).status,403);
});
