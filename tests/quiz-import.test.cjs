const test=require('node:test');
const assert=require('node:assert/strict');
const {importQuizzes}=require('../assets/quiz-import.js');
const quiz=(title='Ciências',id='old')=>({id,title,subject:'Natureza',questions:[{prompt:'Animal?',type:'multiple',options:['Gato','Pedra','Sol','Copo'],correct:0,difficulty:'medium',timeLimit:45,pointsMultiplier:2}]});
function storage(initial,fail=false){let raw=JSON.stringify(initial),writes=0;return {getItem:()=>raw,setItem:(_,v)=>{if(fail)throw Error('Quota');raw=v;writes++},read:()=>JSON.parse(raw),writes:()=>writes}}
let seq=0;const uid=()=>`new-${++seq}`;
test('preserva registro original, incluindo campos legados',()=>{const old={...quiz(),legacy:'keep'};const s=storage([old]);const r=importQuizzes(s,{quizzes:[quiz('História')]},uid);assert.equal(r.added,1);assert.deepEqual(s.read()[0],old);assert.equal(s.read()[1].questions[0].timeLimit,45);assert.equal(s.read()[1].questions[0].pointsMultiplier,2)});
test('reimportação idempotente e duplicatas no mesmo arquivo',()=>{const s=storage([]);const q=quiz();assert.equal(importQuizzes(s,[q,q],uid).added,1);assert.equal(importQuizzes(s,[q],uid).added,0);assert.equal(s.writes(),1)});
test('ordem das propriedades e defaults não criam duplicata',()=>{const s=storage([{title:'T',questions:[{prompt:'P',options:['V','F'],type:'boolean',correct:0}]}]);assert.equal(importQuizzes(s,[{questions:[{type:'boolean',correct:0,prompt:'P',options:['V','F'],difficulty:'medium',timeLimit:30,pointsMultiplier:1}],title:'T',subject:''}],uid).added,0)});
test('arquivo parcialmente inválido não altera acervo',()=>{const s=storage([quiz()]);assert.throws(()=>importQuizzes(s,[quiz('nova'),{title:'inválido',questions:[]}],uid));assert.equal(s.writes(),0);assert.deepEqual(s.read(),[quiz()])});
test('não elimina entrada antiga não reconhecida',()=>{const legacy={id:'legacy',other:'dados antigos'};const s=storage([legacy]);importQuizzes(s,[quiz()],uid);assert.deepEqual(s.read()[0],legacy)});
test('acervo incompatível não é sobrescrito',()=>{const s=storage({old:'keep'});assert.throws(()=>importQuizzes(s,[quiz()],uid));assert.equal(s.writes(),0)});
test('falha de quota não altera estado salvo',()=>{const s=storage([quiz()],true);assert.throws(()=>importQuizzes(s,[quiz('nova')],uid));assert.deepEqual(s.read(),[quiz()])});
test('colisão de ID não grava dados',()=>{const s=storage([quiz()]);assert.throws(()=>importQuizzes(s,[quiz('nova')],()=> 'old'));assert.equal(s.writes(),0)});
test('limite de arquivo e ausência de conteúdo',()=>{const s=storage([]);for(const input of [[],Array(501).fill(quiz()),null])assert.throws(()=>importQuizzes(s,input,uid));assert.equal(s.writes(),0)});
