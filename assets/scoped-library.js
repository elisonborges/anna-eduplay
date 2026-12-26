/* Local authoring vault. A scope is enabled only by the verified Portal context.
 * Neither legacy keys nor the public Arena are read by the private adapter. */
(function(root){
 'use strict';
 const QUIZZES='anna-eduplay-quizzes-v1', BANK='anna-eduplay-question-bank-v1', DRAFT='anna-eduplay-gamelab-draft-v1';
 const PUBLIC='anna-eduplay-public-quizzes-v2', FIELDS={[QUIZZES]:'quizzes',[BANK]:'questions',[DRAFT]:'draft'};
 const empty=()=>({format:'anna-eduplay-library-v2',quizzes:[],questions:[],draft:null,revision:0,cloudRevision:0});
 const clone=x=>JSON.parse(JSON.stringify(x));
 function scopeKey(user,org){if(typeof user!=='string'||!user||typeof org!=='string'||!org)throw Error('Escopo obrigatório');return 'anna-eduplay-library-v2:'+encodeURIComponent(user)+':'+encodeURIComponent(org)}
 function read(storage,key){
  const raw=storage.getItem(key);if(raw===null)return empty();
  const data=JSON.parse(raw);if(data?.format!=='anna-eduplay-library-v2'||!Array.isArray(data.quizzes)||!Array.isArray(data.questions)||!(data.draft===null||typeof data.draft==='object')||!Number.isSafeInteger(data.revision)||!Number.isSafeInteger(data.cloudRevision))throw Error('Acervo inválido; não sobrescreva os dados');
  return data;
 }
 function open(storage,user,org){
  const key=scopeKey(user,org),baseline=()=>read(storage,key);
  function write(field,value){
   if(!Object.values(FIELDS).includes(field))throw Error('Campo inválido');
   const previous=baseline(),next={...previous,[field]:clone(value),revision:previous.revision+1};
   storage.setItem(key,JSON.stringify(next));return next;
  }
  function replace(next,expected){
   const old=baseline();if(old.revision!==expected)throw Error('Acervo mudou em outra aba; atualize antes de continuar');
   const result={...old,...clone(next),format:old.format,revision:old.revision+1};
   storage.setItem(key,JSON.stringify(result));return result;
  }
  return {key,read:baseline,replace,getItem(k){if(!FIELDS[k])throw Error('Chave indisponível');return JSON.stringify(baseline()[FIELDS[k]])},setItem(k,v){if(!FIELDS[k])throw Error('Chave indisponível');write(FIELDS[k],JSON.parse(v))},removeItem(k){if(k!==DRAFT)throw Error('Remoção não permitida');write('draft',null)}};
 }
 function publicStorage(storage){return {getItem(k){if(k!==QUIZZES)throw Error('Chave indisponível');return storage.getItem(PUBLIC)},setItem(k,v){if(k!==QUIZZES)throw Error('Chave indisponível');storage.setItem(PUBLIC,v)}}}
 function legacy(storage){return {quizzes:JSON.parse(storage.getItem(QUIZZES)??'[]'),questions:JSON.parse(storage.getItem(BANK)??'[]'),draft:JSON.parse(storage.getItem(DRAFT)??'null'),results:JSON.parse(storage.getItem('anna-eduplay-results-v1')??'[]')}}
 function validateQuestion(q){return q&&typeof q.prompt==='string'&&q.prompt.trim()&&Array.isArray(q.options)&&q.options.length===(q.type==='boolean'?2:4)&&q.options.every(v=>typeof v==='string'&&v.trim())&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length}
 function validateSnapshot(data){if(!data||!Array.isArray(data.quizzes)||!Array.isArray(data.questions)||data.quizzes.length>500||data.questions.length>2000||!data.quizzes.every(q=>q&&typeof q.title==='string'&&q.title.trim()&&Array.isArray(q.questions)&&q.questions.length&&q.questions.length<=200&&q.questions.every(validateQuestion))||!data.questions.every(validateQuestion)||!(data.draft==null||typeof data.draft==='object'&&!Array.isArray(data.draft))||new TextEncoder().encode(JSON.stringify(data)).length>2*1024*1024)throw Error('Cópia inválida ou acima dos limites de segurança');return data}
 function merge(vault,source,makeId,importQuizzes){
  validateSnapshot(source);const current=vault.read(),next=clone(current);const temp={getItem:()=>JSON.stringify(next.quizzes),setItem:(_k,v)=>{next.quizzes=JSON.parse(v)}};
  const q=source.quizzes.length?importQuizzes(temp,source.quizzes,makeId,{preserveMetadata:true}):{added:0};
  const fingerprint=x=>JSON.stringify([x.prompt,x.type||'multiple',x.options,x.correct,x.difficulty||'medium',x.timeLimit||30,x.pointsMultiplier||1]);
  const signatures=new Set(next.questions.map(fingerprint));let added=0;
  for(const item of source.questions){const f=fingerprint(item);if(signatures.has(f))continue;next.questions.push({...clone(item),id:makeId()});signatures.add(f);added++}
  const draftCopied=next.draft===null&&source.draft!=null;if(draftCopied){next.draft={...clone(source.draft),editing:null}}
  validateSnapshot(next);
  if(q.added||added||draftCopied)vault.replace({quizzes:next.quizzes,questions:next.questions,draft:next.draft},current.revision);
  return {quizzes:q.added,questions:added,draftCopied,draftConflict:current.draft!==null&&source.draft!=null};
 }
 const api={open,scopeKey,publicStorage,legacy,merge,validateSnapshot,PUBLIC,QUIZZES,BANK,DRAFT};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AnnaScopedLibrary=Object.freeze(api);
})(globalThis);
