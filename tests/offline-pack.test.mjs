import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {offlinePackage,readOfflinePackage,OFFLINE_FORMAT} from '../assets/offline-content.mjs';
import {DEMO} from '../assets/interactive-games.mjs';
import {DEMO_MISSION} from '../assets/mission-engine.mjs';
import {DEMO_LESSON} from '../assets/lesson-engine.mjs';
import {DEMO_STUDY} from '../assets/study-engine.mjs';
import {FILES,CACHE_NAME,CACHE_PREFIX,urls,cacheKey} from '../offline/cache-plan.mjs';
const scope='https://eduplay.annaone.com.br/offline/';
const quiz={title:'Teste',questions:[{prompt:'Q?',options:['A','B'],correct:0}]};
for(const [type,activity] of [['quiz',quiz],['game',DEMO],['mission',DEMO_MISSION],['lesson',DEMO_LESSON],['study',DEMO_STUDY]])test(type+' offline export strips account metadata and round trips independently',()=>{
 const raw={...activity,id:'private',userId:'secret',student:'personal',organizationId:'internal',createdAt:'date'};
 const result=offlinePackage(type,raw);assert.equal(result.format,OFFLINE_FORMAT);assert.equal(result.content.id,undefined);assert.equal(result.content.student,undefined);assert.equal(result.content.userId,undefined);assert.equal(result.content.organizationId,undefined);assert.deepEqual(readOfflinePackage(result),result);
});
test('offline package rejects backups, unknown types and invalid quiz; no arbitrary code allowed',()=>{
 assert.throws(()=>readOfflinePackage({format:'anna-study-backup-v1',studies:[]}));assert.throws(()=>offlinePackage('__proto__',quiz));
 assert.throws(()=>offlinePackage('quiz',{...quiz,questions:Array(21).fill(quiz.questions[0])}));assert.throws(()=>offlinePackage('quiz',{...quiz,questions:[{...quiz.questions[0],correct:3}]}));
 const raw=offlinePackage('quiz',{...quiz,title:'<script>alert(1)</script>'});assert.equal(raw.content.title,'<script>alert(1)</script>'); // rendered only as textContent
});
test('offline cache is narrow, versioned, no POST/auth/author/private data or remote origin',()=>{
 assert.ok(CACHE_NAME.startsWith(CACHE_PREFIX));const list=urls(scope);assert.equal(new Set(list).size,FILES.length);
 for(const url of list)assert.ok(cacheKey(url,scope));
 for(const url of ['https://eduplay.annaone.com.br/gamelab/professor/','https://eduplay.annaone.com.br/api','https://eduplay.annaone.com.br/interactive-games/#p=secret','https://eduplay.annaone.com.br/assets/portal-access.mjs?v=1','https://eduplay.annaone.com.br/assets/study-cloud.mjs?v=12','https://anna-eduplay-live.elisonborg.workers.dev/studies/open','https://evil.test/offline/'])assert.equal(cacheKey(url,scope),null);
 assert.equal(cacheKey(scope,scope,'POST'),null);
 assert.equal(cacheKey(scope+'?private=ignored',scope),scope);assert.equal(cacheKey(scope+'index.html',scope),scope);
 const relative='https://elisonborges.github.io/anna-eduplay/offline/';assert.ok(urls(relative).every(u=>u.startsWith('https://elisonborges.github.io/anna-eduplay/')));
});
test('service worker has no dynamic cache or storage clear and scopes only offline practice',()=>{
 const sw=readFileSync(new URL('../offline/sw.js',import.meta.url),'utf8'),page=readFileSync(new URL('../offline/offline.mjs',import.meta.url),'utf8');
 assert.match(sw,/credentials:'omit'/);assert.match(sw,/cacheKey\(event.request.url,self.registration.scope,event.request.method\)/);assert.doesNotMatch(sw,/cache.put\(event.request/);assert.doesNotMatch(page,/localStorage.clear\(/);
 assert.match(page,/register\(new URL\('\.\/sw.js',scope\),\{scope,type:'module'\}\)/);
});
