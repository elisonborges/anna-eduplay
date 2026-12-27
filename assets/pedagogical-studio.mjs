import {actorAllowed} from './interactive-games.mjs?v=8';
import {readReports,filterReports,summarizeReports,sessionsCSV,questionsCSV,dateBR,percent,statusName,sourceName} from './pedagogical-reports.mjs?v=17';
const $=id=>document.getElementById(id),make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const pct=n=>n==null?'Sem base':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const num=n=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
export function initPedagogicalReports(){
 let identity=null,choices=[],scopeKey='',rows=[],page=0,active=false;
 const panel=$('studioReports'),list=$('reportRows'),metrics=$('reportMetrics'),size=8;
 function clear(){rows=[];metrics.replaceChildren();list.replaceChildren();$('reportCount').textContent='';$('reportPage').textContent='';$('reportNotice').textContent='';$('reportSessionCSV').disabled=true;$('reportQuestionCSV').disabled=true}
 function filters(){return {simulation:$('reportSimulation').value==='simulation',source:$('reportSource').value,status:$('reportStatus').value,query:$('reportSearch').value,from:$('reportFrom').value,to:$('reportTo').value}}
 function metric(label,value,description){const n=make('article',undefined,'report-metric');n.append(make('span',label),make('strong',value),make('small',description));metrics.append(n)}
 function renderSummary(data){
  const sum=summarizeReports(data),r=sum.responseTotals;
  metric('Sessões encontradas',num(sum.sessions),sum.open+' em andamento · '+sum.cancelled+' cancelada(s)');
  metric('CardScan · sessões encerradas',num(sum.cardSessions),num(r.answered)+' de '+num(r.expected)+' respostas previstas');
  metric('Cobertura CardScan',pct(r.coverage),num(r.missing)+' sem resposta nas sessões encerradas');
  metric('Acerto entre respondidas',pct(r.accuracy),num(r.correct)+' acertos · '+num(r.wrong)+' erros');
  metric('Live · participações individuais',num(sum.liveIndividuals),'Registros por sessão; não alunos únicos');
  metric('Live · equipes',num(sum.liveTeams),'Em '+num(sum.liveSessions)+' sessão(ões) Live encerradas');
 }
 function questionDetail(r){
  const details=make('details',undefined,'report-questions');details.append(make('summary','Detalhamento por questão · sem identificar cartões'));
  const scroller=make('div',undefined,'report-scroll'),table=make('table');table.setAttribute('aria-label','Resultados agregados por questão');
  const head=make('thead'),tr=make('tr');for(const h of ['Questão','Previstos','Acertos','Erros','Sem resposta','Cobertura','Acerto']){const th=make('th',h);th.scope='col';tr.append(th)}head.append(tr);table.append(head);const body=make('tbody');
  for(const q of r.questions){const line=make('tr');for(const v of [q.number,q.expected,q.correct,q.wrong,q.missing,pct(percent(q.correct+q.wrong,q.expected)),pct(percent(q.correct,q.correct+q.wrong))])line.append(make('td',String(v)));body.append(line)}table.append(body);scroller.append(table);details.append(scroller);return details;
 }
 function renderedRow(r){
  const row=make('article',undefined,'report-row');const info=make('div',undefined,'report-row-head');info.append(make('strong',r.title),make('p',[sourceName(r.source),statusName(r.status),r.subject||'Sem disciplina',r.grade||'Sem turma',r.dateBasis+' '+dateBR(r.date)].join(' · '),'muted'));
  const metrics=make('div',undefined,'report-row-metrics');
  const parts=r.responses?[num(r.units)+' cartões',num(r.responses.answered)+' / '+num(r.responses.expected)+' respostas',pct(r.responses.coverage)+' cobertura',pct(r.responses.accuracy)+' acerto']:r.source==='live'?[num(r.units)+' '+r.unit,num(r.reached)+' / '+num(r.planned)+' questões alcançadas',num(r.points.average)+' pontos médios',num(r.points.min)+'–'+num(r.points.max)+' pontos mín./máx.']:[num(r.units)+' cartões previstos','Em andamento · indicadores somente após finalizar'];
  for(const value of parts)metrics.append(make('span',value));row.append(info,metrics);if(r.questions.length)row.append(questionDetail(r));return row;
 }
 function render(){
  clear();if(!active||!actorAllowed(identity,choices))return;
  let data;try{
   data=readReports({identity,choices,open:(u,o)=>window.AnnaScopedLibrary.open(localStorage,u,o)});rows=filterReports(data.records,filters())
  }catch(e){$('reportNotice').textContent=e.message;return}
  if(data.unavailable.length)$('reportNotice').textContent='Fonte indisponível: '+data.unavailable.join(', ')+'. Preserve os registros originais.';
  const sim=filters().simulation;$('reportModeLabel').textContent=sim?'SIMULAÇÃO · não utilizar na avaliação':'Sessões operacionais · exclui simulações';$('reportModeLabel').classList.toggle('report-simulation',sim);
  renderSummary(rows);page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));$('reportCount').textContent=rows.length+' sessão(ões) no filtro';
  $('reportPage').textContent=rows.length?'Página '+(page+1)+' de '+Math.ceil(rows.length/size):'Sem resultados';
  $('reportPrev').disabled=page===0;$('reportNext').disabled=(page+1)*size>=rows.length;$('reportSessionCSV').disabled=!rows.length;$('reportQuestionCSV').disabled=!rows.some(r=>r.questions.length);
  if(!rows.length){list.append(make('p','Nenhuma sessão nesta seleção. Finalize uma sessão CardScan ou guarde um resumo anônimo no EduPlay Live.','muted'));return}
  for(const row of rows.slice(page*size,(page+1)*size))list.append(renderedRow(row));
 }
 function download(kind){
  if(!active||!actorAllowed(identity,choices)||!rows.length)return;
  const content=kind==='questions'?questionsCSV(rows):sessionsCSV(rows);
  const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'})),a=make('a');a.href=url;a.download='eduplay-'+(filters().simulation?'simulacao-':'operacional-')+kind+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 for(const id of ['reportSimulation','reportSource','reportStatus','reportSearch','reportFrom','reportTo'])$(id).addEventListener(id==='reportSearch'?'input':'change',()=>{page=0;render()});
 $('reportRefresh').onclick=render;$('reportPrev').onclick=()=>{page--;render()};$('reportNext').onclick=()=>{page++;render()};
 $('reportSessionCSV').onclick=()=>download('sessions');$('reportQuestionCSV').onclick=()=>download('questions');
 window.addEventListener('storage',e=>{if(active&&identity&&e.key===scopeKey)render()});
 function setScope(i,c){
  if(!actorAllowed(i,c)){identity=null;choices=[];active=false;panel.hidden=true;clear();return}
  const key=window.AnnaScopedLibrary.scopeKey(i.userId,i.organizationId);if(key!==scopeKey){clear();page=0;$('reportSimulation').value='operational';$('reportSource').value='all';$('reportStatus').value='closed';$('reportSearch').value='';$('reportFrom').value='';$('reportTo').value=''}
  scopeKey=key;identity=i;choices=c;panel.hidden=false;if(active)render();
 }
 return {setScope,show(value){active=value===true;if(active){page=0;render()}else clear()}};
}
