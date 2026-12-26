// AnnA CardScan: local-only session engine; authoring continues in GameLab.
export const MAX_CARDS=100, MAX_QUESTIONS=50, MAX_SESSIONS=50;
export const DICTIONARY='ARUCO_MIP_36h12', LETTERS='ABCD';
export const DEMO_QUIZ={id:'cardscan-demo',title:'SIMULAÇÃO CardScan — comandos do robô',questions:[{prompt:'Qual seta indica avançar?',options:['↑','↓','←','→'],correct:0},{prompt:'Qual seta indica virar à esquerda?',options:['→','←','↑','↓'],correct:1}]};
const clone=x=>JSON.parse(JSON.stringify(x));
const nowISO=()=>new Date().toISOString();
const asInt=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const str=(v,max,optional=false)=>{if(optional&&(v==null||v===''))return '';if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error('Texto inválido na atividade.');return v.trim()};
export function quizSnapshot(q){
 if(!q||q.archivedAt||!Array.isArray(q.questions)||!asInt(q.questions.length,1,MAX_QUESTIONS))throw Error('Selecione um quiz ativo com 1 a 50 questões.');
 const questions=q.questions.map(x=>{if(!x||!Array.isArray(x.options)||![2,4].includes(x.options.length)||!asInt(x.correct,0,x.options.length-1))throw Error('Questão sem gabarito válido.');
  return {prompt:str(x.prompt,300),options:x.options.map(y=>str(y,180)),correct:x.correct};
 });
 return {id:str(q.id,100),title:str(q.title,100),subject:str(q.subject,80,true),grade:str(q.grade,60,true),questions};
}
export function newSession(quiz,count,{simulation=false,id=crypto.randomUUID(),now=nowISO()}={}){
 if(!asInt(count,1,MAX_CARDS))throw Error('Informe de 1 a 100 cartões.');
 const q=quizSnapshot(quiz);
 return {format:'anna-cardscan-session-v1',id,revision:1,quiz:q,count,simulation:!!simulation,createdAt:now,updatedAt:now,finishedAt:null,index:0,answers:q.questions.map(()=>({}))};
}
function validAnswer(v,count,simulation){return v&&typeof v==='object'&&(v.choice===null||asInt(v.choice,0,count-1))&&['manual','camera','image','simulation'].includes(v.source)&&(v.source!=='simulation'||simulation)&&Number.isFinite(Date.parse(v.at))}
export function validateSession(r){
 if(!r||r.format!=='anna-cardscan-session-v1'||typeof r.id!=='string'||!r.id||r.id.length>100||typeof r.simulation!=='boolean'||!asInt(r.count,1,MAX_CARDS)||!Number.isSafeInteger(r.revision)||r.revision<1||!Array.isArray(r.answers))throw Error('Sessão inválida. Preserve o backup.');
 const quiz=quizSnapshot(r.quiz);
 if(!asInt(r.index,0,quiz.questions.length)||r.answers.length!==quiz.questions.length||Boolean(r.finishedAt)!==(r.index===quiz.questions.length)||!Number.isFinite(Date.parse(r.createdAt))||!Number.isFinite(Date.parse(r.updatedAt))||!(r.finishedAt===null||Number.isFinite(Date.parse(r.finishedAt))))throw Error('Sessão inválida. Preserve o backup.');
 for(let i=0;i<r.answers.length;i++){
  const a=r.answers[i];if(!a||typeof a!=='object'||Array.isArray(a)||i>r.index&&Object.keys(a).length)throw Error('Respostas inválidas.');
  for(const [k,v] of Object.entries(a)){if(!/^[1-9]\d{0,2}$/.test(k)||!asInt(Number(k),1,r.count)||!v||!(v.choice===null||asInt(v.choice,0,quiz.questions[i].options.length-1))||!['manual','camera','image','simulation'].includes(v.source)||!Array.isArray(v.history)||v.history.length>20||!validAnswer(v,quiz.questions[i].options.length,r.simulation)||v.history.some(h=>!validAnswer(h,quiz.questions[i].options.length,r.simulation)))throw Error('Resposta inválida.')}
 }return r;
}
export function sessions(vault){const list=vault.read().cardscanRuns??[];if(!Array.isArray(list)||list.length>MAX_SESSIONS||new Set(list.map(x=>x?.id)).size!==list.length)throw Error('Histórico inválido. Preserve o backup.');return list.map(validateSession)}
export function cleanSession(input){
 const r=validateSession(input);
 const answer=v=>({choice:v.choice,source:v.source,at:v.at});
 return {format:r.format,id:r.id,revision:r.revision,quiz:quizSnapshot(r.quiz),count:r.count,simulation:r.simulation,createdAt:r.createdAt,updatedAt:r.updatedAt,finishedAt:r.finishedAt,index:r.index,answers:r.answers.map(a=>Object.fromEntries(Object.entries(a).map(([k,v])=>[k,{...answer(v),history:v.history.map(answer)}])))};
}
export function restoreSessions(vault,data){
 if(data?.format!=='anna-cardscan-backup-v1'||!Array.isArray(data.sessions)||data.sessions.length>MAX_SESSIONS)throw Error('Backup CardScan inválido.');
 const incoming=data.sessions.map(cleanSession);
 if(new Set(incoming.map(x=>x.id)).size!==incoming.length)throw Error('Backup contém IDs duplicados.');
 const old=vault.read(),existing=sessions(vault),byId=new Map(existing.map(x=>[x.id,x]));let added=0;
 for(const r of incoming){const prior=byId.get(r.id);if(prior){if(JSON.stringify(cleanSession(prior))!==JSON.stringify(r))throw Error('Versão diferente da sessão existente. Nenhum dado foi substituído.');continue}byId.set(r.id,r);added++}
 if(byId.size>MAX_SESSIONS)throw Error('Limite de sessões atingido. Nenhum dado foi importado.');
 if(added)vault.replace({cardscanRuns:[...byId.values()]},old.revision);
 return added;
}
export function createSession(vault,quiz,count,options={}){
 const old=vault.read(),list=sessions(vault);if(list.length>=MAX_SESSIONS)throw Error('Limite de sessões locais atingido. Exporte o histórico.');
 const run=newSession(quiz,count,options);if(list.some(x=>x.id===run.id))throw Error('Identificador reutilizado.');
 vault.replace({cardscanRuns:[...list,run]},old.revision);return run;
}
export function updateSession(vault,id,revision,mutate){
 const old=vault.read(),list=sessions(vault),run=list.find(x=>x.id===id);
 if(!run||run.revision!==revision)throw Error('Sessão alterada em outra aba. Atualize antes de continuar.');
 const next=mutate(run);if(next===run)return run;
 validateSession(next);vault.replace({cardscanRuns:list.map(x=>x.id===id?next:x)},old.revision);return next;
}
function requireOpen(r,question){if(r.finishedAt||r.index!==question||question>=r.quiz.questions.length)throw Error('Pergunta encerrada ou diferente da atual.')}
export function recordAnswers(r,rows,{question=r.index,source='manual',now=nowISO()}={}){
 requireOpen(r,question); if(!['manual','camera','image','simulation'].includes(source)||source==='simulation'&&!r.simulation)throw Error('Origem inválida.');
 if(!Array.isArray(rows)||rows.length>r.count||new Set(rows.map(x=>x.card)).size!==rows.length)throw Error('Leituras duplicadas ou inválidas.');
 const next=clone(r),target=next.answers[question];let applied=0,ignored=0;
 for(const row of rows){
  const {card,choice}=row;if(!asInt(card,1,r.count)||!(choice===null&&source==='manual'||asInt(choice,0,r.quiz.questions[question].options.length-1)))throw Error('Cartão ou alternativa inválida.');
  const old=target[card];if(old&&(source!=='manual'||old.choice===choice)){ignored++;continue}
  if(old?.history.length>=20)throw Error('Limite de correções atingido. Nenhuma leitura alterada.');
  target[card]={choice,source,at:now,history:old?[...old.history,{choice:old.choice,source:old.source,at:old.at}]:[]};applied++;
 }
 if(!applied)return {run:r,applied,ignored};
 return {run:{...next,revision:r.revision+1,updatedAt:now},applied,ignored};
}
export function nextQuestion(r,{now=nowISO()}={}){
 requireOpen(r,r.index);const index=r.index+1;
 return {...r,index,revision:r.revision+1,updatedAt:now,finishedAt:index===r.quiz.questions.length?now:null};
}
export function summarize(r){
 validateSession(r);
 const questions=r.quiz.questions.map((q,i)=>{const values=Object.values(r.answers[i]).filter(x=>x.choice!==null),correct=values.filter(x=>x.choice===q.correct).length;return {number:i+1,correct,wrong:values.length-correct,missing:r.count-values.length,counts:q.options.map((_,a)=>values.filter(x=>x.choice===a).length)}});
 const cards=Array.from({length:r.count},(_,i)=>{const card=i+1,rows=r.quiz.questions.map((q,j)=>r.answers[j][card]?.choice??null),correct=rows.filter((x,j)=>x===r.quiz.questions[j].correct).length,answered=rows.filter(x=>x!==null).length;return {card,correct,wrong:answered-correct,missing:r.quiz.questions.length-answered,answers:rows}});
 return {questions,cards};
}
const csvCell=x=>{let s=String(x??'');if(/^[\s\uFEFF]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
export function resultCSV(r){
 if(!r.finishedAt)throw Error('Finalize a sessão antes de exportar.');
 const {cards}=summarize(r);return '\ufeff'+[['Sessão','Simulação','Cartão','Acertos','Erros','Sem resposta',...r.quiz.questions.map((_,i)=>'Questão '+(i+1))],...cards.map(c=>[r.quiz.title,r.simulation?'Sim':'Não',c.card,c.correct,c.wrong,c.missing,...c.answers.map(x=>x===null?'Sem resposta':LETTERS[x])])].map(x=>x.map(csvCell).join(';')).join('\r\n');
}
// The detector orders corners in the marker's canonical orientation. A at top,
// B at right, C at bottom, D at left; clockwise rotation maps to D.
export function markerChoice(m,count,optionCount=4){
 if(!m||!asInt(m.id,1,count)||!asInt(m.hammingDistance,0,1)||!Array.isArray(m.corners)||m.corners.length!==4||m.corners.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)))return null;
 const p=m.corners,edges=p.map((v,i)=>Math.hypot(p[(i+1)%4].x-v.x,p[(i+1)%4].y-v.y));
 if(Math.min(...edges)<32||Math.max(...edges)/Math.min(...edges)>2.0)return null;
 // Average marker top and bottom edge vectors to reduce perspective sensitivity.
 const dx=p[1].x-p[0].x+p[2].x-p[3].x,dy=p[1].y-p[0].y+p[2].y-p[3].y;
 const degrees=Math.atan2(dy,dx)*180/Math.PI,quadrant=Math.round(degrees/90);
 if(Math.abs(degrees-quadrant*90)>22)return null;const choice=(((-quadrant)%4)+4)%4;
 return choice<optionCount?{card:m.id,choice}:null;
}
export function frameAnswers(markers,count,optionCount){
 const seen=new Set(),duplicate=new Set(),rows=[];
 for(const m of markers){if(!asInt(m?.id,1,count))continue;if(seen.has(m.id))duplicate.add(m.id);seen.add(m.id);const row=markerChoice(m,count,optionCount);if(row)rows.push(row)}
 return rows.filter(x=>!duplicate.has(x.card)).sort((a,b)=>a.card-b.card);
}
export function stableFrames(required=3){
 let previous=new Map();return {push(rows){const next=new Map(),stable=[];for(const r of rows){const old=previous.get(r.card);const n=old?.choice===r.choice?old.n+1:1;next.set(r.card,{choice:r.choice,n});if(n>=required)stable.push(r)}previous=next;return stable},clear(){previous=new Map()}};
}
