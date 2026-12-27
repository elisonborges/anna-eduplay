import test from 'node:test';import assert from 'node:assert/strict';
import {draftRequest,buildDraftPrompt,normalizeAIDraft,parseAIDraft} from '../assets/ai-draft-format.mjs';
import {normalizeActivity} from '../assets/interactive-games.mjs';import {normalizeMission} from '../assets/mission-engine.mjs';import {normalizeLesson} from '../assets/lesson-engine.mjs';import {normalizeStudy} from '../assets/study-engine.mjs';
const base={kind:'quiz',topic:'Robótica',subject:'Maker',grade:'2º ano',objective:'Reconhecer comandos',count:2,level:'easy'};
const quiz={title:'Comandos',questions:[{prompt:'Para qual lado?',options:['A','B','C','D'],correct:0},{prompt:'Qual comando?',options:['Avançar','Virar','Parar','Ler'],correct:1}],token:'discard',student:'discard'};
const game={title:'Jogo',instructions:'Associe comandos.',entries:[{left:'Avançar',right:'Seta'},{left:'Parar',right:'Quadrado'}]};
const task={title:'Missão',objective:'Testar ideias',steps:[{title:'Planejar',instructions:'Desenhe o plano.',items:['Desenhar']},{title:'Conferir',instructions:'Compare o plano.',items:['Conferir desenho']}]};
const lesson={title:'Aula',objective:'Aprender',steps:[{title:'Explicação',instructions:'Algoritmos são listas de instruções.',example:'Receita de suco.'},{title:'Exemplo',instructions:'Ordene ações simples.',example:'Arrumar a mochila.'}]};
const study={title:'Cartões',objective:'Revisar',cards:[{prompt:'O que é um comando?',answer:'Instrução',explanation:'Indica ação.'},{prompt:'O que é um algoritmo?',answer:'Sequência de passos',explanation:'Resolve um problema.'}]};
test('validates five formats against native engines, strips identifiers and keeps fixed metadata',()=>{
 const q=normalizeAIDraft(quiz,base);assert.equal(q.questions.length,2);assert.equal(q.token,undefined);assert.equal(q.student,undefined);assert.equal(q.questions[0].difficulty,'easy');assert.equal(q.questions[0].timeLimit,30);
 for(const [kind,raw,fn] of [['game',game,normalizeActivity],['mission',task,normalizeMission],['lesson',lesson,normalizeLesson],['study',study,normalizeStudy]]){const r=normalizeAIDraft(raw,{...base,kind,gameType:'association'});assert.deepEqual(fn(r),r);assert.equal(r.subject,'Maker')}
});
test('safe prompt contract, bounded count, PII and links blocked, arbitrary fields dropped',()=>{
 assert.throws(()=>draftRequest({...base,topic:'aluno@email.test'}));assert.throws(()=>draftRequest({...base,topic:'https://example.com'}));assert.throws(()=>draftRequest({...base,count:6}));assert.throws(()=>draftRequest({...base,kind:'unknown'}));
 assert.ok(buildDraftPrompt(base).includes('exatamente 2 itens'));assert.ok(!buildDraftPrompt({...base,userId:'secret'}).includes('secret'));
});
test('reject malformed, duplicate, incorrect correct index, unexpected counts and HTML',()=>{
 assert.throws(()=>parseAIDraft('not-json',base));assert.throws(()=>parseAIDraft(JSON.stringify({...quiz,questions:[quiz.questions[0]]}),base));
 assert.throws(()=>normalizeAIDraft({...quiz,questions:[{...quiz.questions[0],options:['A','A','C','D']},quiz.questions[1]]},base));
 assert.throws(()=>normalizeAIDraft({...quiz,questions:[{...quiz.questions[0],correct:5},quiz.questions[1]]},base));
 assert.throws(()=>normalizeAIDraft({...quiz,title:'<script>bad</script>'},base));
 assert.equal(parseAIDraft('```json\n'+JSON.stringify(quiz)+'\n```',base).title,'Comandos');
});
test('classification requires at least two groups, generated mission/lesson cannot insert links or executable game fields',()=>{
 assert.throws(()=>normalizeAIDraft({...game,entries:[{left:'A',right:'Grupo'},{left:'B',right:'Grupo'}]},{...base,kind:'game',gameType:'classification'}));
 const m=normalizeAIDraft({...task,steps:task.steps.map(s=>({...s,resource:'https://untrusted.example',board:{start:1}}))},{...base,kind:'mission'});
 assert.equal(m.steps[0].resource,'');assert.equal(m.steps[0].board,undefined);
});
