import test from 'node:test';import assert from 'node:assert/strict';
import {DEMO,FORMAT,normalizeActivity,newGame,choose,shareFragment,readFragment,actorAllowed,readGames,saveGame,setArchived,copyActivity,importGames} from '../assets/interactive-games.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),scope=require('../assets/scoped-library.js');
const demo={...DEMO};
const memory={...demo,type:'memory'};
const classification={...demo,type:'classification',entries:[{left:'Gato',right:'Animais'},{left:'Cão',right:'Animais'},{left:'Mesa',right:'Objetos'}]};
const store=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}};
const base=()=>scope.open(store(),'u','annA');
const ids=()=>{let n=0;return()=>String(++n)};
test('associação: erro não conta ponto, cada correspondência conta uma vez, refazer reseta',()=>{
 let state=newGame(demo,()=>0.5);state=choose(state,{kind:'left',id:'0'});state=choose(state,{kind:'right',id:'1'});assert.equal(state.matched.length,0);assert.equal(state.attempts,1);
 for(const id of ['0','1','2']){state=choose(state,{kind:'left',id});state=choose(state,{kind:'right',id})}
 assert.equal(state.finished,true);assert.equal(state.matched.length,3);assert.equal(state.attempts,4);
 assert.deepEqual(choose(state,{kind:'right',id:'1'}),state);assert.equal(newGame(demo).attempts,0)
});
test('memória: mesmo cartão não pontua, erro visível e três pares até conclusão',()=>{
 let state=newGame(memory,()=>0.3);state=choose(state,{kind:'card',id:'0-l'});assert.equal(choose(state,{kind:'card',id:'0-l'}).attempts,0);
 state=choose(state,{kind:'card',id:'1-r'});assert.deepEqual(state.mismatch,['0-l','1-r']);assert.equal(state.matched.length,0);
 for(const id of ['0','1','2']){state=choose(state,{kind:'card',id:id+'-l'});state=choose(state,{kind:'card',id:id+'-r'})}
 assert.equal(state.finished,true);assert.equal(state.attempts,4)
});
test('classificação: grupos podem receber múltiplos itens e erro não conclui',()=>{
 let state=newGame(classification);state=choose(state,{kind:'left',id:'0'});state=choose(state,{kind:'group',id:'1'});assert.equal(state.matched.length,0);
 for(const [id,group] of [['0','0'],['1','0'],['2','1']]){state=choose(state,{kind:'left',id});state=choose(state,{kind:'group',id:group})}
 assert.equal(state.finished,true);assert.equal(state.attempts,4)
});
test('validação: pares duplicados, grupos únicos e tamanhos inválidos são rejeitados',()=>{
 assert.throws(()=>normalizeActivity({...demo,entries:[{left:'A',right:'X'},{left:'a',right:'Y'}]}));assert.throws(()=>normalizeActivity({...demo,entries:[{left:'A',right:'X'},{left:'B',right:'x'}]}));
 assert.throws(()=>normalizeActivity({...classification,entries:[{left:'A',right:'X'},{left:'B',right:'X'}]}));assert.throws(()=>normalizeActivity({...demo,title:'x'.repeat(81)}));assert.throws(()=>normalizeActivity({...demo,type:'html'}));
});
test('link portátil contém só atividade normalizada, sem identificador ou metadados privados',()=>{
 const link=shareFragment({...demo,id:'internal-id',owner:'private-identity',secret:'never-share'});const result=readFragment(link);assert.equal(result.format,FORMAT);assert.equal(result.title,demo.title);assert.deepEqual(result.entries,demo.entries);assert.equal(result.owner,undefined);assert.equal(result.id,undefined);assert.equal(result.secret,undefined);
 assert.throws(()=>readFragment('#j=xxx!'));assert.throws(()=>readFragment('#j='+('a'.repeat(8193))));assert.throws(()=>readFragment('#j='+Buffer.from(JSON.stringify({...demo,format:'other'})).toString('base64url')));
});
test('somente escolha AnnA One autorizada habilita Interactive Games',()=>{
 const identity={userId:'u',organizationId:'anna',role:'teacher'};
 assert.ok(actorAllowed(identity,[{id:'anna',name:'AnnA One',role:'teacher'}]));
 assert.equal(actorAllowed(identity,[{id:'anna',name:'Other',role:'teacher'}]),false);
 assert.equal(actorAllowed({...identity,role:'student'},[{id:'anna',name:'AnnA One',role:'student'}]),false);
 assert.equal(actorAllowed(identity,[{id:'anna',name:'AnnA One',role:'teacher'},{id:'other',name:'AnnA One',role:'teacher'}]),false);
});
test('acervo único local preserva quizzes, separa contas e organizações, detecta edição concorrente',()=>{
 const storage=store(),vault=scope.open(storage,'u','anna'),other=scope.open(storage,'other','anna'),org=scope.open(storage,'u','other');const legacy={id:'quiz',title:'Quiz anterior'};vault.replace({quizzes:[legacy]},0);const makeId=ids();
 const a=saveGame(vault,demo,{makeId});assert.equal(a.version,1);assert.deepEqual(vault.read().quizzes,[legacy]);assert.equal(readGames(other).length,0);assert.equal(readGames(org).length,0);
 const b=saveGame(vault,{...demo,title:'Nova versão'},{id:a.id,expectedVersion:1});assert.equal(b.version,2);
 assert.throws(()=>saveGame(vault,demo,{id:a.id,expectedVersion:1}));assert.equal(readGames(vault)[0].title,'Nova versão');
 vault.replace({cloudRevision:2},vault.read().revision);assert.equal(readGames(vault)[0].version,2)
});
test('duplicação, arquivo e reativação não apagam registros',()=>{
 const v=base(),makeId=ids(),a=saveGame(v,demo,{makeId}),copy=copyActivity(v,a.id,makeId);assert.notEqual(copy.id,a.id);
 const archived=setArchived(v,a.id,true,{version:1});assert.ok(archived.archivedAt);assert.equal(readGames(v).length,2);assert.throws(()=>saveGame(v,demo,{id:a.id,expectedVersion:2}));
 const reactivated=setArchived(v,a.id,false,{version:2});assert.equal(reactivated.archivedAt,null);assert.equal(reactivated.version,3)
});
test('restauração aditiva, idempotente, sem substituição de quizzes ou jogos e rejeição integral de backup inválido',()=>{
 const a=base(),b=base(),makeId=ids();saveGame(a,demo,{makeId});saveGame(b,classification,{makeId});const source=a.read();
 assert.equal(importGames(b,source,{makeId}),1);assert.equal(importGames(b,source,{makeId}),0);assert.equal(readGames(b).length,2);
 const corrupt={interactiveGames:[source.interactiveGames[0],{id:'invalid'}]};const before=b.read();assert.throws(()=>importGames(b,corrupt,{makeId}));assert.deepEqual(b.read(),before)
});
