import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {quizSnapshot,DEMO_QUIZ,newSession,createSession,updateSession,sessions,restoreSessions,cleanSession,recordAnswers,nextQuestion,summarize,resultCSV,markerChoice,frameAnswers,stableFrames} from '../assets/cardscan-engine.mjs';
import {createDetector,markerBits} from '../assets/cardscan-detector.mjs';
const require=createRequire(import.meta.url),{AR}=require('../assets/vendor/cardscan/aruco.js'),{open}=require('../assets/scoped-library.js');
function vault(){const data=new Map();return open({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},'author','anna')}
function frame(w,h,markers){
 const data=new Uint8ClampedArray(w*h*4).fill(255);
 for(const {id,x,y,cell=8,turn=0,angle=0,damage=[]} of markers){
  const bits=markerBits(AR,id),cx=x+cell*5,cy=y+cell*5,rad=(turn*90+angle)*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad),span=cell*8;
  for(let py=Math.max(0,Math.floor(cy-span));py<Math.min(h,cy+span);py++)for(let px=Math.max(0,Math.floor(cx-span));px<Math.min(w,cx+span);px++){
   const u=Math.floor((cos*(px-cx)+sin*(py-cy))/cell+5),v=Math.floor((-sin*(px-cx)+cos*(py-cy))/cell+5);
   if(u<0||v<0||u>=10||v>=10)continue;
   const i=(v-2)*6+u-2;let white=u===0||u===9||v===0||v===9||(u>1&&u<8&&v>1&&v<8&&(bits[i]==='1')!==damage.includes(i));
   const value=white?255:0,at=(py*w+px)*4;data[at]=data[at+1]=data[at+2]=value;
  }
 }return {width:w,height:h,data};
}
const detector=createDetector(AR);
test('real vendored detector recognizes all 100 numbered markers in four rotations, four per frame',()=>{
 for(let id=1;id<=100;id++){
  const markers=Array.from({length:4},(_,i)=>({id,x:20+(i%2)*120,y:20+Math.floor(i/2)*120,turn:-i}));
  for(let choice=0;choice<4;choice++){const image=frame(140,140,[{...markers[choice],x:20,y:20}]);const results=frameAnswers(detector.detect(image),100,4);assert.deepEqual(results,[{card:id,choice}],`id ${id} choice ${choice}`)}
 }
 const batch=frame(280,280,[{id:1,x:20,y:20,turn:0},{id:2,x:150,y:20,turn:-1},{id:3,x:20,y:150,turn:2},{id:4,x:150,y:150,turn:1}]);
 assert.deepEqual(frameAnswers(detector.detect(batch),100,4),[{card:1,choice:0},{card:2,choice:1},{card:3,choice:2},{card:4,choice:3}]);
});
test('real detector rejects duplicate IDs and invalid rotations, handles small angle and one damaged cell conservatively',()=>{
 const duplicate=frame(300,150,[{id:8,x:20,y:20,turn:0},{id:8,x:160,y:20,turn:1}]);assert.deepEqual(frameAnswers(detector.detect(duplicate),100,4),[]);
 const tilt=frame(190,190,[{id:4,x:50,y:50,angle:30}]);assert.deepEqual(frameAnswers(detector.detect(tilt),100,4),[]);
 const slight=frame(190,190,[{id:4,x:50,y:50,angle:12,turn:-1}]);assert.deepEqual(frameAnswers(detector.detect(slight),100,4),[{card:4,choice:1}]);
 const damaged=frame(130,130,[{id:9,x:20,y:20,damage:[2]}]);assert.deepEqual(frameAnswers(detector.detect(damaged),100,4),[{card:9,choice:0}]);
 const twice=frame(130,130,[{id:9,x:20,y:20,damage:[2,11]}]);assert.deepEqual(frameAnswers(detector.detect(twice),100,4),[]);
});
test('manual orientation guard excludes too-small, unknown and answers C/D for true/false',()=>{
 const m={id:1,hammingDistance:0,corners:[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}]};
 assert.deepEqual(markerChoice(m,1,2),{card:1,choice:0});assert.equal(markerChoice({...m,id:2},1,4),null);assert.equal(markerChoice({...m,corners:m.corners.map(p=>({x:p.x/10,y:p.y/10}))},1,4),null);
 const c={...m,corners:[m.corners[2],m.corners[3],m.corners[0],m.corners[1]]};assert.equal(markerChoice(c,1,2),null);assert.equal(markerChoice({...m,hammingDistance:2},1,4),null);
});
test('camera confirmation needs three successive identical readings and resets on loss or movement',()=>{
 const g=stableFrames();const a=[{card:1,choice:0}],b=[{card:1,choice:1}];assert.deepEqual(g.push(a),[]);assert.deepEqual(g.push(a),[]);assert.deepEqual(g.push(b),[]);assert.deepEqual(g.push(b),[]);assert.deepEqual(g.push(b),b);assert.deepEqual(g.push([]),[]);assert.deepEqual(g.push(b),[]);g.clear();assert.deepEqual(g.push(b),[]);
});
test('reuse quiz snapshot, preserve original and reject archived/incompatible question',()=>{const raw=structuredClone(DEMO_QUIZ),r=newSession(raw,5);raw.questions[0].prompt='Alterado';assert.notEqual(r.quiz.questions[0].prompt,raw.questions[0].prompt);assert.throws(()=>quizSnapshot({...raw,archivedAt:'2026-12-26'}));assert.throws(()=>newSession(raw,101));assert.throws(()=>quizSnapshot({...raw,questions:[{prompt:'x',options:['a','b'],correct:2}]}))});
test('camera is additive, manual correction preserves prior reading; question close blocks stale updates',()=>{
 let r=newSession(DEMO_QUIZ,3,{simulation:true});
 let x=recordAnswers(r,[{card:1,choice:0},{card:2,choice:1}],{source:'camera'});r=x.run;assert.equal(x.applied,2);
 x=recordAnswers(r,[{card:1,choice:2}],{source:'image'});assert.equal(x.run,r);assert.equal(x.ignored,1);
 r=recordAnswers(r,[{card:2,choice:0}],{source:'manual'}).run;assert.equal(r.answers[0][2].history[0].choice,1);
 assert.throws(()=>recordAnswers(r,[{card:1,choice:1},{card:1,choice:2}]));assert.throws(()=>recordAnswers(r,[{card:4,choice:0}]));
 r=nextQuestion(r);assert.throws(()=>recordAnswers(r,[{card:1,choice:1}],{question:0}));
 r=recordAnswers(r,[{card:1,choice:1}],{source:'simulation'}).run;r=nextQuestion(r);
 assert.throws(()=>recordAnswers(r,[{card:1,choice:0}]));assert.ok(r.finishedAt);
 const summary=summarize(r);assert.deepEqual(summary.cards[0],{card:1,correct:2,wrong:0,missing:0,answers:[0,1]});assert.equal(summary.questions[0].missing,1);assert.ok(resultCSV(r).includes('"Sim"'));
});
test('simulation cannot be injected into a real session, report requires closure and protects formulas',()=>{let r=newSession({...DEMO_QUIZ,title:'=HYPERLINK("x")'},1);assert.throws(()=>recordAnswers(r,[{card:1,choice:0}],{source:'simulation'}));assert.throws(()=>resultCSV(r));r=nextQuestion(nextQuestion(r));assert.ok(resultCSV(r).includes("'=HYPERLINK"));assert.equal(summarize(r).cards[0].missing,2)});
test('versioned local history persists on refresh; conflict does not overwrite quizzes or games',()=>{
 const v=vault();v.replace({quizzes:[DEMO_QUIZ],interactiveGames:[{id:'kept'}]},0);
 let r=createSession(v,DEMO_QUIZ,2,{id:'qa'});const old=r.revision;r=updateSession(v,r.id,r.revision,x=>recordAnswers(x,[{card:1,choice:0}]).run);
 assert.throws(()=>updateSession(v,r.id,old,x=>nextQuestion(x)),/outra aba/);
 assert.deepEqual(sessions(v)[0],r);assert.deepEqual(v.read().quizzes,[DEMO_QUIZ]);assert.deepEqual(v.read().interactiveGames,[{id:'kept'}]);
});

test('backup import is additive, validates entire input and rejects divergent existing IDs without changing quizzes',()=>{
 const a=vault(),b=vault();let run=createSession(a,DEMO_QUIZ,2,{id:'backup-qa'});run=updateSession(a,run.id,run.revision,x=>recordAnswers(x,[{card:1,choice:0}]).run);
 const backup={format:'anna-cardscan-backup-v1',sessions:[cleanSession(run)]};
 assert.equal(restoreSessions(b,backup),1);assert.equal(restoreSessions(b,backup),0);assert.deepEqual(sessions(b),[run]);
 const changed={...run,quiz:{...run.quiz,title:'Conflito'}};assert.throws(()=>restoreSessions(b,{...backup,sessions:[changed]}),/Versão diferente/);
 assert.throws(()=>restoreSessions(b,{...backup,sessions:[{...run,id:'novo'}, {...run,id:'inválido',simulation:'yes'}]}));assert.equal(sessions(b).length,1);
});
