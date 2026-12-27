import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendations,segments,matchingActivities,GOALS,RESOURCES,MODES,DURATIONS} from '../assets/lesson-prep.mjs';
const master={userId:'qa',organizationId:'anna',role:'master'},choices=[{id:'anna',name:'AnnA One',role:'master'},{id:'other',name:'Outra',role:'master'}];
const base={goal:'review',resource:'online',mode:'individual',minutes:40,units:30};
const ids=(params={},identity=master,allowed=choices)=>recommendations({...base,...params},identity,allowed).map(x=>x.id);
test('metas escolhidas priorizam estudo, aula, Live/CardScan, missão e colaboração',()=>{
 assert.equal(ids()[0],'study');assert.equal(ids({goal:'explain'})[0],'lesson');assert.equal(ids({goal:'assess'})[0],'live');assert.equal(ids({goal:'practice'})[0],'mission');assert.equal(ids({goal:'collaborate',mode:'team'})[0],'stop');
 assert.deepEqual(ids({goal:'assess',resource:'cards'}),['card']);
});
test('limites reais de salas e cartões, sem promessa de capacidade física',()=>{
 assert(ids({units:100}).includes('live'));assert(!ids({units:101}).includes('live'));assert(ids({units:50}).includes('stop'));assert(!ids({units:51}).includes('stop'));
 assert.deepEqual(ids({resource:'cards',units:100}),['card']);assert.deepEqual(ids({resource:'cards',units:101}),[]);
 assert(ids({resource:'lan',units:6}).includes('lan'));assert(!ids({resource:'lan',units:7}).includes('lan'));
 assert(!ids({mode:'collective'}).some(x=>['live','stop'].includes(x)));
});
test('autorização central/piloto e host Master não são ampliados',()=>{
 const teacher={...master,role:'teacher'},teacherChoices=[{id:'anna',name:'AnnA One',role:'teacher'}];
 assert(!ids({},teacher,teacherChoices).includes('live'));assert(ids({},teacher,teacherChoices).includes('stop'));
 assert.deepEqual(ids({}, {...master,organizationId:'other'}),['quiz']);
 assert.deepEqual(ids({resource:'cards'}, {...master,organizationId:'other'}),[]);
 assert.deepEqual(ids({},null),[]);assert.deepEqual(ids({}, {...master,role:'student'}),[]);
 assert.deepEqual(ids({},teacher,choices),[]);
});
test('offline não sugere nuvem/PIN, e orienta preparar pacote antes da desconexão',()=>{
 for(const r of recommendations({...base,resource:'offline'},master,choices)){assert.equal(r.route,'../../offline/');assert.match(r.prepare,/enquanto houver internet/);assert.match(r.deliver,/não é revogável/);assert.equal(r.classroom,false)}
 assert(!ids({resource:'offline'}).some(x=>['live','stop','card','lan'].includes(x)));
 assert.match(recommendations({...base,resource:'projection'},master,choices)[0].deliver,/projetor/);
});
test('roteiro distribui todos os minutos sem prometer tempo de execução',()=>{
 for(const n of DURATIONS){const s=segments(n);assert.equal(s.reduce((a,b)=>a+b.minutes,0),n);assert(s.every(x=>x.minutes>0))}
 assert.throws(()=>segments(0));assert.throws(()=>ids({units:0}));assert.throws(()=>ids({goal:'unknown'}));
});
test('acervo apenas ativo do formato e pesquisa sem acentos',()=>{
 const rows=[{kind:'game',id:'1',title:'Ciência',subject:'Robótica',grade:'2º',tags:[],archivedAt:null},{kind:'game',id:'2',title:'Ciência',subject:'Robótica',tags:[],archivedAt:'2026-01-01'},{kind:'quiz',id:'3',title:'Ciência',subject:'Robótica',tags:[]}];
 assert.deepEqual(matchingActivities(rows,{kind:'game'},'ciencia robotica').map(x=>x.id),['1']);
 assert.deepEqual(matchingActivities(rows,{id:'stop'}),[]);
});
test('todos os cenários aceitos retornam passos de preparação/aplicação/encerramento',()=>{
 let count=0;for(const goal of Object.keys(GOALS))for(const resource of Object.keys(RESOURCES))for(const mode of Object.keys(MODES))for(const units of [1,6,7,50,51,100,101,200]){
  const options=recommendations({goal,resource,mode,minutes:40,units},master,choices);
  for(const x of options){assert(x.prepare&&x.deliver&&x.review&&x.why);count++}
 }assert(count>1000);
});
