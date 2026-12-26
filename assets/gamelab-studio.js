/* Activity metadata, non-destructive archive and controlled copies for the local Arena. */
(function(root){
 'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x)),stamp=()=>new Date().toISOString();
 const active=q=>q?.archivedAt==null;
 const status=q=>active(q)?'active':'archived';
 const normalizeTags=value=>[...new Set(String(value??'').split(',').map(x=>x.trim().slice(0,30)).filter(Boolean))].slice(0,8);
 function updateQuiz(previous,input,makeId,now=stamp()){
  if(!input||typeof input.title!=='string'||!input.title.trim()||!Array.isArray(input.questions)||!input.questions.length)throw Error('Quiz incompleto');
  const id=previous?.id??makeId();
  return {...(previous??{}),id,title:input.title.trim(),subject:String(input.subject??'').trim(),grade:String(input.grade??'').trim().slice(0,60),tags:normalizeTags(input.tags),questions:clone(input.questions),createdAt:previous?.createdAt??now,updatedAt:now,version:(previous?(Number.isSafeInteger(previous.version)&&previous.version>0?previous.version:1):0)+1};
 }
 function archive(item,archived,now=stamp()){if(active(item)===!archived)return item;return {...item,archivedAt:archived?now:null,updatedAt:now}}
 function copyQuiz(item,makeId,now=stamp()){const q=clone(item);delete q.publicCopyId;delete q.archivedAt;return {...q,id:makeId(),title:q.title+' (cópia)',createdAt:now,updatedAt:now,version:1}}
 function formatDate(value){if(!value)return 'Sem data registrada';const d=new Date(value);return Number.isNaN(d.getTime())?'Sem data registrada':new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Fortaleza'}).format(d)}
 function search(activities,{query='',state='active',subject='',sort='updated'}={}){
  const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const term=norm(query.trim());return activities.filter(q=>q&&(!state||state==='all'||status(q)===state)&&(!subject||q.subject===subject)&&(!term||norm([q.title,q.subject,q.grade,...(Array.isArray(q.tags)?q.tags:[])].join(' ')).includes(term))).sort((a,b)=>sort==='title'?String(a.title).localeCompare(String(b.title),'pt-BR'):(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)||String(a.title).localeCompare(String(b.title),'pt-BR'));
 }
 function readPublic(storage,key){const rows=JSON.parse(storage.getItem(key)??'[]');if(!Array.isArray(rows))throw Error('Acervo público inválido');return rows}
 function published(storage,key,id){if(!id)return null;return readPublic(storage,key).find(q=>q?.publicationId===id&&q.publicActive===true)??null}
 function publish(storage,key,quiz,publicationId,makeId,normalize,now=stamp()){
  if(!publicationId||!active(quiz))throw Error('Somente atividade ativa pode ser disponibilizada');
  const snapshot=normalize(quiz),rows=readPublic(storage,key),existing=published(storage,key,publicationId);
  if(existing&&JSON.stringify(normalize(existing))===JSON.stringify(snapshot))return {changed:false,record:existing};
  const id=makeId();if(!id||rows.some(q=>q?.id===id))throw Error('Identificador duplicado');
  const record={...snapshot,id,publicationId,publicActive:true,publishedAt:now};
  const next=rows.map(q=>q?.publicationId===publicationId&&q.publicActive===true?{...q,publicActive:false,withdrawnAt:now}:q);
  next.push(record);storage.setItem(key,JSON.stringify(next));return {changed:true,record};
 }
 function withdraw(storage,key,publicationId,now=stamp()){
  if(!publicationId)return false;const rows=readPublic(storage,key);let changed=false;
  const next=rows.map(q=>{if(q?.publicationId!==publicationId||q.publicActive!==true)return q;changed=true;return {...q,publicActive:false,withdrawnAt:now}});
  if(changed)storage.setItem(key,JSON.stringify(next));return changed;
 }
 const api={active,archive,copyQuiz,updateQuiz,search,formatDate,normalizeTags,published,publish,withdraw};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AnnaGameLabStudio=Object.freeze(api);
})(globalThis);
