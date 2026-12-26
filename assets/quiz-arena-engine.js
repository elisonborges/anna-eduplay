/* Individual Quiz Arena: deterministic scoring, deadline-based timing and append-only results. */
(function(root){
 'use strict';
 const TIMES=[10,15,20,30,45,60,90,120],MULTIPLIERS=[1,2,3],MODES=['challenge','practice'];
 const ACTIVE='anna-eduplay-arena-attempt-v3',RESULTS='anna-eduplay-arena-result-v3:',ARCHIVE='anna-eduplay-arena-archive-v3:',LEGACY='anna-eduplay-public-results-v2';
 const clone=x=>JSON.parse(JSON.stringify(x)),sec=q=>TIMES.includes(Number(q?.timeLimit))?Number(q.timeLimit):30,mult=q=>MULTIPLIERS.includes(Number(q?.pointsMultiplier))?Number(q.pointsMultiplier):1;
 const validQuestion=q=>q&&typeof q.prompt==='string'&&q.prompt.trim()&&Array.isArray(q.options)&&q.options.length===(q.type==='boolean'?2:4)&&q.options.every(x=>typeof x==='string')&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length;
 const validQuiz=q=>q&&q.publicActive!==false&&typeof q.title==='string'&&q.title.trim()&&Array.isArray(q.questions)&&q.questions.length>0&&q.questions.every(validQuestion);
 const norm=q=>({prompt:q.prompt,type:q.type==='boolean'?'boolean':'multiple',options:q.options.slice(),correct:q.correct,difficulty:['easy','medium','hard'].includes(q.difficulty)?q.difficulty:'medium',timeLimit:sec(q),pointsMultiplier:mult(q)});
 function create(q,{id,mode='challenge',shuffle=false,now=Date.now(),random=Math.random}={}){
  if(!validQuiz(q)||typeof id!=='string'||!id||!MODES.includes(mode)||!Number.isFinite(now))throw Error('Atividade inválida.');
  const questions=q.questions.map(norm);if(shuffle)for(let i=questions.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[questions[i],questions[j]]=[questions[j],questions[i]]}
  return {format:'arena-attempt-v3',id,quizId:typeof q.id==='string'?q.id:null,title:q.title.slice(0,180),subject:typeof q.subject==='string'?q.subject.slice(0,180):'',questions,mode,shuffle,index:0,answers:[],startedAt:now,questionStartedAt:now,deadline:mode==='challenge'?now+sec(questions[0])*1000:null,status:'in_progress',endedAt:null};
 }
 const pending=a=>a.status==='in_progress'&&a.answers.length===a.index;
 const remaining=(a,now)=>a.mode==='practice'?null:Math.max(0,Math.ceil((a.deadline-now)/1000));
 function answer(a,choice,now=Date.now()){
  if(!pending(a)||!Number.isFinite(now))return a;
  const q=a.questions[a.index];if(!q)return a;const expired=a.mode==='challenge'&&now>=a.deadline;
  if(!expired&&(!Number.isInteger(choice)||choice<0||choice>=q.options.length))return a;
  const selected=expired?null:choice,kind=expired?'timeout':selected===q.correct?'correct':'wrong';
  return {...a,answers:[...a.answers,{index:a.index,selected,kind,points:kind==='correct'?1000*mult(q):0,elapsedMs:Math.max(0,Math.min(now-a.questionStartedAt,a.mode==='challenge'?sec(q)*1000:Number.MAX_SAFE_INTEGER))}]};
 }
 function tick(a,now=Date.now()){return pending(a)&&a.mode==='challenge'&&now>=a.deadline?answer(a,null,now):a}
 function advance(a,now=Date.now()){
  if(a.status!=='in_progress'||pending(a)||a.answers.length!==a.index+1)return a;
  if(a.index===a.questions.length-1)return {...a,status:'completed',endedAt:now};
  const index=a.index+1;return {...a,index,questionStartedAt:now,deadline:a.mode==='challenge'?now+sec(a.questions[index])*1000:null};
 }
 function abandon(a,now=Date.now()){return a.status==='in_progress'?{...tick(a,now),status:'abandoned',endedAt:now}:a}
 function metrics(a){
  const stats={correct:0,wrong:0,timeout:0,unanswered:0,points:0,maxPoints:0,percent:0,total:a.questions.length,byDifficulty:{easy:{total:0,correct:0},medium:{total:0,correct:0},hard:{total:0,correct:0}}};
  a.questions.forEach((q,i)=>{const r=a.answers[i],bucket=stats.byDifficulty[q.difficulty]??stats.byDifficulty.medium;bucket.total++;stats.maxPoints+=1000*mult(q);if(!r){stats.unanswered++;return}if(r.kind==='correct'){stats.correct++;bucket.correct++;stats.points+=1000*mult(q)}else if(r.kind==='timeout')stats.timeout++;else stats.wrong++});
  stats.percent=stats.total?Math.round(100*stats.correct/stats.total):0;return stats;
 }
 function result(a){
  if(!['completed','abandoned'].includes(a.status))throw Error('Partida não encerrada.');
  const m=metrics(a);return {format:'arena-result-v3',id:a.id,title:a.title,subject:a.subject,quizId:a.quizId,mode:a.mode,status:a.status,date:new Date(a.endedAt).toISOString(),durationMs:Math.max(0,a.endedAt-a.startedAt),...m,score:m.correct};
 }
 function restored(raw){
  try{const a=typeof raw==='string'?JSON.parse(raw):raw;if(a?.format!=='arena-attempt-v3'||typeof a.id!=='string'||!a.id||!MODES.includes(a.mode)||!['in_progress','completed','abandoned'].includes(a.status)||!validQuiz({title:a.title,questions:a.questions})||!Array.isArray(a.answers)||!Number.isFinite(a.startedAt)||!Number.isFinite(a.questionStartedAt)||!Number.isSafeInteger(a.index)||a.index<0||a.index>=a.questions.length||a.answers.length<a.index||a.answers.length>a.index+1||!(a.mode==='practice'?a.deadline===null:Number.isFinite(a.deadline))||a.status!=='in_progress'&&!Number.isFinite(a.endedAt)||a.status==='completed'&&a.answers.length!==a.questions.length)return null;
   if(!a.answers.every((r,i)=>r&&r.index===i&&['correct','wrong','timeout'].includes(r.kind)&&Number.isFinite(r.elapsedMs)&&r.elapsedMs>=0&&(r.kind==='timeout'?r.selected===null:Number.isInteger(r.selected)&&r.selected>=0&&r.selected<a.questions[i].options.length&&(r.kind==='correct')===(r.selected===a.questions[i].correct))))return null;return a;
  }catch{return null}
 }
 function record(storage,a){
  const row=result(a),key=RESULTS+encodeURIComponent(row.id),existing=storage.getItem(key);
  if(existing!==null){const old=JSON.parse(existing);if(JSON.stringify(old)!==JSON.stringify(row))throw Error('Identificador em conflito; exporte o resultado antes de sair.');return {row,added:false}}
  storage.setItem(key,JSON.stringify(row));return {row,added:true};
 }
 function history(storage){
  const out=[];for(let i=0;i<storage.length;i++){const key=storage.key(i);if(!key?.startsWith(RESULTS))continue;try{const r=JSON.parse(storage.getItem(key));if(r?.format==='arena-result-v3'&&typeof r.id==='string'&&key===RESULTS+encodeURIComponent(r.id)&&['completed','abandoned'].includes(r.status))out.push({...r,archiveKey:ARCHIVE+encodeURIComponent(r.id)})}catch{}}
  // Older anonymous public history has no revision or difficulty information. Preserve raw array.
  try{const old=JSON.parse(storage.getItem(LEGACY)||'[]');const seen=new Map();if(Array.isArray(old))old.forEach((r,i)=>{if(r&&typeof r.title==='string'&&Number.isFinite(Number(r.score))&&Number.isFinite(Number(r.total))&&Number(r.total)>0){const fingerprint=JSON.stringify([r.date,r.title,r.score,r.total,r.points]);const occurrence=(seen.get(fingerprint)||0)+1;seen.set(fingerprint,occurrence);const id='legacy:'+occurrence+':'+encodeURIComponent(fingerprint);out.push({id,title:r.title,date:r.date,subject:'',mode:'legacy',status:'completed',score:Number(r.score),correct:Number(r.score),total:Number(r.total),points:Number.isFinite(Number(r.points))?Number(r.points):null,percent:Math.round(100*Number(r.score)/Number(r.total)),archiveKey:ARCHIVE+id})}})}catch{}
  return out.map(r=>({...r,archived:storage.getItem(r.archiveKey)==='1'})).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
 }
 function archiveResult(storage,row,archive=true){if(!row?.archiveKey?.startsWith(ARCHIVE))throw Error('Registro inválido');storage.setItem(row.archiveKey,archive?'1':'0')}
 function filterHistory(rows,{query='',status='all',visibility='active'}={}){
  const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR'),term=norm(query.trim());
  return rows.filter(r=>(visibility==='all'||r.archived===(visibility==='archived'))&&(status==='all'||r.status===status)&&(!term||norm(r.title+' '+(r.subject||'')).includes(term)));
 }
 function dateBR(value){if(!value)return 'Data não registrada';const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Fortaleza'}).format(d):'Data não registrada'}
 function csv(rows){
  const quote=value=>{let s=String(value??'');if(/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const labels=['Data (Brasília)','Atividade','Disciplina','Modo','Situação','Acertos','Erros','Tempo esgotado','Sem resposta','Total','Aproveitamento (%)','Pontos','Pontos possíveis','Duração (s)','Arquivado'];
  const data=rows.map(r=>[dateBR(r.date),r.title,r.subject,r.mode==='practice'?'Treino':r.mode==='challenge'?'Desafio':'Legado',r.status==='abandoned'?'Interrompida':'Concluída',r.correct,r.wrong,r.timeout,r.unanswered,r.total,r.percent,r.points,r.maxPoints,Number.isFinite(r.durationMs)?Math.round(r.durationMs/1000):'',r.archived?'Sim':'Não']);
  return '\uFEFF'+[labels,...data].map(row=>row.map(quote).join(';')).join('\r\n')
 }
 const api={ACTIVE,RESULTS,ARCHIVE,LEGACY,validQuiz,create,pending,remaining,answer,tick,advance,abandon,metrics,result,restored,record,history,archiveResult,filterHistory,dateBR,csv};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AnnaQuizArena=Object.freeze(api);
})(globalThis);
