// Aggregate, local pedagogy reports. No student identifier, answers or official grade.
import {actorAllowed} from './interactive-games.mjs?v=8';
import {sessions,summarize} from './cardscan-engine.mjs?v=9';

const MAX_LIVE=200, goodInt=(n,min=0,max=100000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const safeText=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
const validId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const dateValid=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
export const percent=(n,d)=>d>0?Math.round(1000*n/d)/10:null;
const br=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'America/Fortaleza'});
const isoDay=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Fortaleza'});
export const dateBR=x=>dateValid(x)?br.format(new Date(x)):'Data indisponível';
export function civilDay(x){if(!dateValid(x))return '';const parts=Object.fromEntries(isoDay.formatToParts(new Date(x)).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day}
function pilot(identity,choices){return actorAllowed(identity,choices)}
export function cardReport(run){
 const closed=Boolean(run.finishedAt),summary=closed?summarize(run):null;
 const questions=summary?summary.questions.map(q=>({number:q.number,correct:q.correct,wrong:q.wrong,missing:q.missing,expected:run.count})):[];
 const totals=questions.reduce((a,q)=>({correct:a.correct+q.correct,wrong:a.wrong+q.wrong,missing:a.missing+q.missing,expected:a.expected+q.expected}),{correct:0,wrong:0,missing:0,expected:0});
 const answered=totals.correct+totals.wrong;
 return {source:'cardscan',id:run.id,title:run.quiz.title,subject:run.quiz.subject,grade:run.quiz.grade,simulation:run.simulation,status:closed?'closed':'open',date:run.finishedAt||run.createdAt,dateBasis:closed?'Finalização':'Criação',units:run.count,unit:'cartões',planned:run.quiz.questions.length,reached:closed?run.quiz.questions.length:Math.min(run.index+1,run.quiz.questions.length),
  responses:closed?{...totals,answered,accuracy:percent(totals.correct,answered),coverage:percent(answered,totals.expected)}:null,questions,points:null};
}
function validateLive(input){
 if(!input||input.format!=='anna-eduplay-live-summary-v1'||!validId(input.id)||typeof input.simulation!=='boolean'||!['closed','cancelled','early'].includes(input.status)||!['individual','team'].includes(input.participation)||!goodInt(input.units,0,100)||!goodInt(input.planned,0,100)||!goodInt(input.reached,0,input.planned)||!dateValid(input.recordedAt)||typeof input.title!=='string'||!input.title||input.title.length>100||typeof input.subject!=='string'||input.subject.length>80||typeof input.grade!=='string'||input.grade.length>60)throw Error('Resumo Live inválido. Preserve o histórico.');
 if(!goodInt(input.totalPoints,0,input.units*input.reached*3000)||!goodInt(input.minPoints,0,input.reached*3000)||!goodInt(input.maxPoints,input.minPoints,input.reached*3000)||input.units===0&&(input.totalPoints||input.minPoints||input.maxPoints)||input.units>0&&(input.totalPoints<input.minPoints*input.units||input.totalPoints>input.maxPoints*input.units)||input.status==='cancelled'&&input.reached!==0||input.status==='early'&&(input.reached===0||input.reached>=input.planned)||input.status==='closed'&&(!input.planned||input.reached!==input.planned))throw Error('Pontuação ou encerramento Live inválidos.');
 // Whitelist: reads never expose tokens, PINs, player IDs, names or per-player scores.
 return {format:input.format,id:input.id,title:input.title,subject:input.subject,grade:input.grade,simulation:input.simulation,status:input.status,participation:input.participation,units:input.units,planned:input.planned,reached:input.reached,totalPoints:input.totalPoints,minPoints:input.minPoints,maxPoints:input.maxPoints,recordedAt:input.recordedAt};
}
export function liveRecords(vault){
 const rows=vault.read().pedagogicalLive??[];
 if(!Array.isArray(rows)||rows.length>MAX_LIVE||new Set(rows.map(r=>r?.id)).size!==rows.length)throw Error('Histórico Live inválido. Preserve o backup.');
 return rows.map(validateLive);
}
export function createLiveSummary({room,snapshot,identity,choices,now=new Date().toISOString()}){
 if(!pilot(identity,choices)||identity.role!=='master'||!room||room.userId!==identity.userId||room.organizationId!==identity.organizationId||!validId(room.requestId)||room.pin!==snapshot?.pin||snapshot.host!==true||!['finished','cancelled'].includes(snapshot.phase)||typeof snapshot.simulation!=='boolean'||snapshot.simulation!==room.simulation||snapshot.participation!==room.participation||!Array.isArray(snapshot.roster)||snapshot.roster.length!==snapshot.playerCount||!goodInt(snapshot.count,0,100)||!Number.isInteger(snapshot.index)||snapshot.index< -1||snapshot.index>=snapshot.count||!goodInt(snapshot.playerCount,0,100))throw Error('Sala encerrada e escopo Master confirmados são necessários.');
 const reached=snapshot.index+1, scores=snapshot.roster.map(x=>x?.score);
 if(!scores.every(x=>goodInt(x,0,reached*3000)))throw Error('Placar agregado inválido.');
 return validateLive({format:'anna-eduplay-live-summary-v1',id:room.requestId,title:safeText(room.quizTitle,100)||(snapshot.simulation?'SIMULAÇÃO EduPlay Live':'Sessão EduPlay Live'),subject:safeText(room.quizSubject,80),grade:safeText(room.quizGrade,60),simulation:snapshot.simulation,status:snapshot.phase==='cancelled'?'cancelled':reached<snapshot.count?'early':'closed',participation:snapshot.participation,units:scores.length,planned:snapshot.count,reached,totalPoints:scores.reduce((a,b)=>a+b,0),minPoints:scores.length?Math.min(...scores):0,maxPoints:scores.length?Math.max(...scores):0,recordedAt:now});
}
export function saveLiveSummary(vault,input){
 const record=validateLive(input),previous=vault.read(),rows=liveRecords(vault),prior=rows.find(r=>r.id===record.id);
 if(prior){
  if(JSON.stringify({...record,recordedAt:prior.recordedAt})!==JSON.stringify(prior))throw Error('O resumo existente diverge; nenhum registro foi substituído.');
  return {added:false,record:prior};
 }
 if(rows.length>=MAX_LIVE)throw Error('Limite de 200 resumos locais; exporte os relatórios. Nenhum registro apagado.');
 vault.replace({pedagogicalLive:[...rows,record]},previous.revision);return {added:true,record};
}
function liveReport(row){
 return {source:'live',id:row.id,title:row.title,subject:row.subject,grade:row.grade,simulation:row.simulation,status:row.status,date:row.recordedAt,dateBasis:'Registro do resumo',units:row.units,unit:row.participation==='team'?'equipes':'participações individuais',planned:row.planned,reached:row.reached,responses:null,questions:[],points:{total:row.totalPoints,min:row.units?row.minPoints:null,max:row.units?row.maxPoints:null,average:row.units?Math.round(10*row.totalPoints/row.units)/10:null}};
}
export function readReports({identity,choices,open}){
 if(!pilot(identity,choices))return {records:[],unavailable:[]};
 const v=open(identity.userId,identity.organizationId),records=[],unavailable=[];
 for(const [label,get] of [['CardScan',()=>sessions(v).map(cardReport)],['EduPlay Live',()=>liveRecords(v).map(liveReport)]]){
  try{records.push(...get())}catch{unavailable.push(label)}
 }
 return {records,unavailable};
}
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export function filterReports(rows,{simulation=false,source='all',status='closed',query='',from='',to=''}={}){
 if(from&&to&&from>to)throw Error('Informe um período válido.');
 const words=norm(query).trim().split(/\s+/).filter(Boolean);
 return rows.filter(r=>r.simulation===simulation&&(source==='all'||r.source===source)&&(status==='all'||status==='closed'&&['closed','early'].includes(r.status)||r.status===status)&&(!from||civilDay(r.date)>=from)&&(!to||civilDay(r.date)<=to)&&words.every(w=>norm([r.title,r.subject,r.grade].join(' ')).includes(w))).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.title.localeCompare(b.title,'pt-BR'));
}
export function summarizeReports(rows){
 const eligible=rows.filter(r=>r.source==='cardscan'&&r.status==='closed'&&r.responses),finalLive=rows.filter(r=>r.source==='live'&&['closed','early'].includes(r.status));
 const totals=eligible.reduce((a,r)=>{for(const k of ['correct','wrong','missing','expected','answered'])a[k]+=r.responses[k];return a},{correct:0,wrong:0,missing:0,expected:0,answered:0});
 return {sessions:rows.length,cardSessions:eligible.length,liveSessions:finalLive.length,open:rows.filter(r=>r.status==='open').length,cancelled:rows.filter(r=>r.status==='cancelled').length,responseTotals:{...totals,accuracy:percent(totals.correct,totals.answered),coverage:percent(totals.answered,totals.expected)},liveIndividuals:finalLive.filter(r=>r.unit==='participações individuais').reduce((n,r)=>n+r.units,0),liveTeams:finalLive.filter(r=>r.unit==='equipes').reduce((n,r)=>n+r.units,0)};
}
export const sourceName=x=>x==='cardscan'?'CardScan':'EduPlay Live';
export const statusName=x=>({closed:'Encerrada',early:'Encerrada antes da última questão',open:'Em andamento',cancelled:'Cancelada'}[x]||'Indisponível');
const csvCell=x=>{let s=String(x??'');if(/^[\s\uFEFF]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
const csv=rows=>'\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n');
const decimal=x=>x==null?'':String(x).replace('.',',');
function assertUnmixed(rows){if(new Set(rows.map(r=>r.simulation)).size>1)throw Error('Não misture simulações com sessões operacionais.')}
export function sessionsCSV(rows){
 assertUnmixed(rows);
 return csv([['Tipo','Ambiente','Atividade','Disciplina','Turma/série','Data (Brasília)','Referência da data','Situação','Unidade','Unidades na sessão','Questões previstas','Questões alcançadas','Respostas','Acertos','Erros','Sem resposta','Cobertura (%)','Acerto entre respondidas (%)','Pontos médios Live','Pontos mínimos Live','Pontos máximos Live'],
 ...rows.map(r=>[r.simulation?'SIMULAÇÃO':'Operacional',sourceName(r.source),r.title,r.subject,r.grade,dateBR(r.date),r.dateBasis,statusName(r.status),r.unit,r.units,r.planned,r.status==='open'?'':r.reached,r.responses?.answered,r.responses?.correct,r.responses?.wrong,r.responses?.missing,decimal(r.responses?.coverage),decimal(r.responses?.accuracy),decimal(r.points?.average),r.points?.min,r.points?.max])]);
}
export function questionsCSV(rows){
 assertUnmixed(rows);
 return csv([['Tipo','Atividade','Data (Brasília)','Questão','Cartões previstos','Acertos','Erros','Sem resposta','Cobertura (%)','Acerto entre respondidas (%)'],
 ...rows.filter(r=>r.source==='cardscan'&&r.status==='closed').flatMap(r=>r.questions.map(q=>[r.simulation?'SIMULAÇÃO':'Operacional',r.title,dateBR(r.date),q.number,q.expected,q.correct,q.wrong,q.missing,decimal(percent(q.correct+q.wrong,q.expected)),decimal(percent(q.correct,q.correct+q.wrong))]))]);
}
