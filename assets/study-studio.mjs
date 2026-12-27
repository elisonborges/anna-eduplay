import {filterRecords,projectRecord} from "./workspace-catalog.mjs?v=16";
import {downloadOffline} from "./offline-content.mjs?v=14";
import {shareClassroomResource} from "./classroom-bridge.mjs?v=13";
import {actorAllowed} from './interactive-games.mjs?v=8';
import {STUDY_FORMAT,DEMO_STUDY,cardsFromQuestions,normalizeStudy,readStudies,saveStudy,archiveStudy,importStudies} from './study-engine.mjs?v=12';
import {mountStudy} from './study-player.mjs?v=14';
import {studiesReady,studyRequest,syncStudies,freshStudyToken} from './study-cloud.mjs?v=12b';
const clone=x=>JSON.parse(JSON.stringify(x)),types={flash:'Cartão de memória',choice:'Múltipla escolha / verdadeiro ou falso'};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(label,fn,cls='ig-button ig-secondary')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};
const defaultCard=type=>({type,prompt:'',explanation:'',...(type==='flash'?{answer:''}:{options:['','','',''],correct:0})});
const blank=()=>({format:STUDY_FORMAT,title:'',objective:'',subject:'',grade:'',cards:[defaultCard('flash')]});
const date=x=>new Date(x).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'});
export function initStudyStudio(root,authorize){
 if(!root)return {setScope(){}};
 const $=id=>document.getElementById(id);let vault=null,identity=null,key='',lastKey='',draft=null,editing=null,version=0,open=false,preview=null,busy=false,ready=false,checking=false,pending=null,publications=[],cursor=null;
 const notify=(text,error=false)=>{$('slStatus').textContent=text;$('slStatus').classList.toggle('ig-error',error)};
 const current=()=>!!vault&&!!identity;const ensure=()=>{if(!current())throw Error('Acesso institucional não confirmado.')};
 const safe=fn=>()=>{try{ensure();fn()}catch(e){notify(e.message,true)}};
 function preserve(){if(!open||!key)return;try{sessionStorage.setItem(key+':study-draft',JSON.stringify({draft,editing,version}))}catch{notify('Rascunho temporário indisponível; salve a baralho.',true)}}
 function clearDraft(){try{sessionStorage.removeItem(key+':study-draft')}catch{}}
 function hideOutputs(){preview?.dispose();preview=null;$('slPreview').hidden=true;$('slShare').hidden=true;$('slShareLink').value='';$('slOpen').removeAttribute('href')}
 function closeEditor(){open=false;draft=null;editing=null;version=0;$('slEditor').hidden=true;$('slRows').replaceChildren()}
 function field(label,value,onChange,{type='text',limit=140,min,max}={}){
  const l=el('label',label),n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;else n.rows=2;if(type==='number'){n.min=min;n.max=max;n.step=1}else n.maxLength=limit;n.value=value??'';n.oninput=()=>{onChange(type==='number'?Number(n.value):n.value);preserve()};l.append(n);return l;
 }
 function select(label,options,value,onChange){
  const l=el('label',label),s=el('select');s.append(...options.map(([v,t])=>new Option(t,v)));if(options.some(([v])=>v===value))s.value=value;s.onchange=()=>{onChange(s.value);preserve()};l.append(s);return l;
 }
 function renderRows(){
  const rows=$('slRows');rows.replaceChildren();draft.cards.forEach((card,i)=>{
   const row=el('div',undefined,'ig-card ml-editor-step'),head=el('div',undefined,'ig-heading');
   head.append(el('strong','Cartão '+(i+1)),button('Subir',()=>{if(i>0){[draft.cards[i-1],draft.cards[i]]=[draft.cards[i],draft.cards[i-1]];renderRows();preserve()}}),button('Descer',()=>{if(i<draft.cards.length-1){[draft.cards[i+1],draft.cards[i]]=[draft.cards[i],draft.cards[i+1]];renderRows();preserve()}}),button('Retirar cartão',()=>{if(draft.cards.length>1){draft.cards.splice(i,1);renderRows();preserve()}else notify('Mantenha pelo menos um cartão.',true)}));
   row.append(head,select('Tipo de cartão',Object.entries(types),card.type,value=>{draft.cards[i]={...defaultCard(value),prompt:card.prompt,explanation:card.explanation};renderRows()}),field('Pergunta / frente',card.prompt,x=>card.prompt=x,{type:'textarea',limit:300}));
   if(card.type==='flash')row.append(field('Resposta / verso',card.answer,x=>card.answer=x,{type:'textarea',limit:500}));
   else{
    row.append(select('Quantidade de alternativas',[['2','2'],['4','4']],String(card.options.length),value=>{const n=Number(value);card.options=Array.from({length:n},(_,j)=>card.options[j]??'');if(card.correct>=n)card.correct=0;renderRows()}));
    const grid=el('div',undefined,'sl-choice-grid');card.options.forEach((option,j)=>grid.append(field('Alternativa '+('ABCD'[j]),option,x=>card.options[j]=x,{limit:180})));row.append(grid,select('Resposta correta',card.options.map((_,j)=>[String(j),'ABCD'[j]]),String(card.correct),x=>card.correct=Number(x)));
   }
   row.append(field('Explicação após resposta (opcional)',card.explanation,x=>card.explanation=x,{type:'textarea',limit:500}));rows.append(row);
  });
 }
 function renderSources(){
  const data=vault.read(),options=[['','Selecionar no acervo']],sources=new Map();
  for(const q of data.quizzes??[]){if(q.archivedAt)continue;try{const cards=cardsFromQuestions(q.questions),id='quiz:'+q.id;sources.set(id,cards);options.push([id,'Quiz · '+q.title])}catch{}}
  for(const lesson of data.lessons??[]){if(lesson.archivedAt)continue;try{const cards=cardsFromQuestions(lesson.steps.filter(x=>x.type==='quiz').flatMap(x=>x.quiz.questions)),id='lesson:'+lesson.id;sources.set(id,cards);options.push([id,'Aula · '+lesson.title])}catch{}}
  for(const question of data.questions??[]){if(question.archivedAt)continue;try{const cards=cardsFromQuestions([question]),id='question:'+question.id;sources.set(id,cards);options.push([id,'Questão · '+question.prompt.slice(0,90)])}catch{}}
  const target=$('slSources');target.replaceChildren(select('Reutilizar quiz, aula ou questão',options,'',id=>{const cards=sources.get(id);if(!cards)return;const initial=draft.cards.length===1&&JSON.stringify(draft.cards[0])===JSON.stringify(defaultCard('flash'));if((initial?0:draft.cards.length)+cards.length>30){notify('A importação ultrapassaria 30 cartões.',true);return}if(initial)draft.cards=[];draft.cards.push(...clone(cards));renderRows();renderSources();preserve();notify(cards.length+' cartão(ões) acrescentado(s) ao rascunho.')}));
 }
 function showEditor(data,id=null,v=0){ensure();hideOutputs();draft=clone(data);editing=id;version=v;open=true;$('slEditor').hidden=false;
  $('slTitle').value=draft.title;$('slObjective').value=draft.objective;$('slSubject').value=draft.subject;$('slGrade').value=draft.grade;renderRows();renderSources();preserve();$('slEditor').scrollIntoView({block:'nearest'});
 }
 for(const [i,p] of [['slTitle','title'],['slObjective','objective'],['slSubject','subject'],['slGrade','grade']])$(i).oninput=()=>{if(draft){draft[p]=$(i).value;preserve()}};
 function cleanDraft(){const x=clone(draft);return normalizeStudy(x)}
 function showPreview(data){hideOutputs();$('slPreview').hidden=false;preview=mountStudy($('slPreviewBody'),normalizeStudy(data),{preview:true});$('slPreview').scrollIntoView({block:'nearest'});notify('Prévia sem guardar progresso de aluno.')}
 function setBusy(v){busy=v;for(const id of ['slSync','slResolve','slListPublications','slMore'])$(id).disabled=v||!ready;for(const b of $('slLibrary').querySelectorAll('[data-sl-cloud]'))b.disabled=v||!ready}
 async function checkCloud(){if(checking)return;checking=true;$('slCheck').disabled=true;try{ready=await studiesReady();if(current())$('slCloudStatus').textContent=ready?'Nuvem disponível':'Nuvem indisponível. Autoria local e backup disponíveis.'}finally{checking=false;$('slCheck').disabled=false;setBusy(busy)}}
 function context(){ensure();const k=key,org=identity.organizationId,store=vault;return {store,active:()=>current()&&key===k,request:(action,payload)=>studyRequest(action,{authorize,organizationId:org,payload})}}
 async function execute(fn){if(busy||!ready)return;let c;try{c=context();setBusy(true);await fn(c)}catch(e){if(c?.active())notify(e.message,true)}finally{setBusy(false)}}
 async function sync(c,options={}){try{const result=await syncStudies(c.store,c.request,c.active,options);if(c.active()){renderList();$('slResolve').hidden=true;$('slCloudStatus').textContent='Nuvem v'+result.revision+' · '+result.records.length+' baralho(s)'}return result}catch(e){if(c.active())$('slResolve').hidden=!e.message.startsWith('Conflito no baralho');throw e}}
 const studentURL=token=>new URL('../../study-lab/#p='+token,location.href).href;
 function showLink(token,heading){hideOutputs();const url=studentURL(token);$('slShareHeading').textContent=heading;$('slShareLink').value=url;$('slOpen').href=url;$('slShare').hidden=false;$('slShare').scrollIntoView({block:'nearest'})}
 async function publish(c,m,days){
  const result=await sync(c);if(!c.active())return;const saved=result.records.find(x=>x.id===m.id);
  if(!saved||saved.archivedAt||saved.version!==m.version)throw Error('Baralho mudou. Confira antes de publicar.');
  if(!pending||pending.key!==key||pending.id!==m.id||pending.version!==m.version||pending.days!==days)pending={key,id:m.id,version:m.version,days,token:freshStudyToken()};
  const token=pending.token,p=await c.request('publish',{id:m.id,version:m.version,days,token});if(!c.active())return;pending=null;
  try{localStorage.setItem(key+':study-link:'+p.id,token)}catch{}
  showLink(token,'Link revogável · válido até '+date(p.expiresAt));notify('Baralho publicado. Compartilhe sem dados pessoais.');
 }
 function renderPublications(){const list=$('slPublicationsList');list.replaceChildren();$('slMore').hidden=!cursor;if(!publications.length)list.append(el('p','Nenhuma publicação nesta página.','ig-muted'));
  for(const p of publications){const row=el('div',undefined,'ig-list-row'),info=el('div',undefined,'ig-list-info');info.append(el('strong',p.title),el('p','v'+p.version+' · '+({active:'Ativo',revoked:'Revogado',expired:'Expirado'}[p.status]||'Indisponível')+' · até '+date(p.expiresAt),'ig-muted'));row.append(info);let token;try{token=localStorage.getItem(key+':study-link:'+p.id)}catch{}
   if(p.status==='active'&&/^[a-f0-9]{64}$/.test(token||''))row.append(button('Recuperar link',()=>showLink(token,'Link revogável')));if(p.status==='active')row.append(button('Revogar baralho',()=>{if(confirm('Revogar este link? O acesso futuro ficará bloqueado.'))void execute(async c=>{await c.request('revoke',{id:p.id});if(c.active()){hideOutputs();await listPublications(c);notify('Link de baralho revogado.')}})}));list.append(row)}
 }
 async function listPublications(c,more=false){const response=await c.request('list',{cursor:more?cursor:null});if(!c.active())return;publications=more?[...publications,...response.publications]:response.publications;cursor=response.cursor;$('slPublications').open=true;renderPublications()}
 function renderList(){const list=$('slLibrary');list.replaceChildren();if(!current())return;
  const studies=readStudies(vault),filter=$('slFilter').value;$('slCount').textContent=studies.filter(m=>!m.archivedAt).length+' ativo(s) · '+studies.filter(m=>m.archivedAt).length+' arquivado(s)';
  const filtered=filterRecords(studies.map(g=>projectRecord('study',g)),{state:filter,query:$('slSearch').value,sort:$('slSort').value}).map(x=>studies.find(g=>g.id===x.id));
  if(!filtered.length){list.append(el('p','Nenhum baralho nesta seleção.','ig-muted'));return}
  for(const m of filtered){const row=el('div',undefined,'ig-list-row'),info=el('div',undefined,'ig-list-info'),actions=el('div',undefined,'ig-actions');row.dataset.studioRecord=m.id;info.append(el('strong',m.title),el('p',(m.subject||'Sem disciplina')+' · '+m.cards.length+' cartão(ões) · '+(m.grade||'Sem série')+' · v'+m.version+' · '+date(m.updatedAt),'ig-muted'));row.append(info,actions);
   if(!m.archivedAt){const p=button('Publicar baralho',()=>{const days=Number($('slDays').value);if(confirm('Publicar por '+days+' dia(s)? Não inclua dados pessoais.'))void execute(c=>publish(c,m,days))});p.dataset.slCloud='';p.disabled=busy||!ready;actions.append(button('Editar baralho',safe(()=>showEditor(normalizeStudy(m),m.id,m.version))),button('Prévia do baralho',safe(()=>showPreview(m))),button('Pacote offline',safe(()=>{if(downloadOffline('study',m))notify('Pacote offline preparado.')})),p)}
   actions.append(button('Duplicar baralho',safe(()=>{const copy=saveStudy(vault,{...normalizeStudy(m),title:m.title.slice(0,88)+' (cópia)'});renderList();notify('Cópia criada: '+copy.title)})),button(m.archivedAt?'Reativar baralho':'Arquivar baralho',safe(()=>{archiveStudy(vault,m.id,m.version,!m.archivedAt);renderList();hideOutputs();notify(m.archivedAt?'Baralho reativado.':'Baralho arquivado. Revogue links ativos separadamente.')})));list.append(row)
  }
 }
 $('slNew').onclick=safe(()=>showEditor(blank()));$('slExample').onclick=safe(()=>showEditor(DEMO_STUDY));$('slAdd').onclick=safe(()=>{if(!draft||draft.cards.length>=30)return notify('Limite de 30 cartões.',true);draft.cards.push(defaultCard('flash'));renderRows();preserve()});
 $('slCancel').onclick=safe(()=>{clearDraft();closeEditor();hideOutputs();notify('Editor fechado.')});$('slSave').onclick=safe(()=>{const m=saveStudy(vault,cleanDraft(),{id:editing||undefined,version});clearDraft();closeEditor();hideOutputs();renderList();notify('Baralho salvo: '+m.title)});$('slPreviewDraft').onclick=safe(()=>showPreview(cleanDraft()));$('slClosePreview').onclick=safe(hideOutputs);$('slFilter').onchange=safe(renderList);$('slSearch').oninput=safe(renderList);$('slSort').onchange=safe(renderList);
 $('slCheck').onclick=()=>void checkCloud();$('slSync').onclick=()=>void execute(async c=>{await sync(c);if(c.active())notify('Baralhos sincronizados; outros acervos preservados.')});
 $('slResolve').onclick=()=>{if(confirm('Preservar versões conflitantes como novas cópias locais?'))void execute(async c=>{await sync(c,{copyConflicts:true});if(c.active())notify('Versões preservadas em cópias.')})};
 $('slListPublications').onclick=()=>void execute(c=>listPublications(c));$('slMore').onclick=()=>void execute(c=>listPublications(c,true));
 $('slClassroom').onclick=()=>{if(!current())return;const k=key;shareClassroomResource({url:$('slShareLink').value,organizationId:identity.organizationId,current:()=>current()&&key===k,onStatus:notify})};
 $('slCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('slShareLink').value);notify('Link copiado.')}catch{$('slShareLink').select();notify('Selecione e copie o link.')}};
 $('slBackup').onclick=safe(()=>{const blob=new Blob([JSON.stringify({format:'anna-study-backup-v1',studies:readStudies(vault)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='anna-baralhos-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);notify('Backup preparado.')});
 $('slRestore').onchange=async e=>{const k=key,file=e.target.files?.[0];try{ensure();if(!file)return;if(file.size>2*1024*1024)throw Error('Arquivo acima de 2 MB.');const data=JSON.parse(await file.text());if(k!==key||!current())throw Error('Organização mudou.');notify(importStudies(vault,data)+' baralho(s) acrescentado(s).');renderList()}catch(err){if(k===key)notify(err.message,true)}finally{e.target.value=''}};
 window.addEventListener('storage',e=>{if(current()&&e.key===key){try{renderList();notify('Acervo atualizado em outra aba.')}catch(err){notify(err.message,true)}}});
 function setScope(id,choices){
  preserve();closeEditor();hideOutputs();$('slLibrary').replaceChildren();$('slPublicationsList').replaceChildren();$('slMore').hidden=true;notify('');vault=null;identity=null;key='';root.hidden=true;
  if(!actorAllowed(id,choices))return;try{vault=window.AnnaScopedLibrary.open(localStorage,id.userId,id.organizationId);identity=id;key=vault.key;if(lastKey!==key){publications=[];cursor=null;pending=null;lastKey=key;$('slResolve').hidden=true}root.hidden=false;renderList();if(publications.length)renderPublications();setBusy(busy);$('slCloudStatus').textContent=ready?(vault.read().studiesCloudRevision===undefined?'Nuvem disponível':'Última nuvem v'+vault.read().studiesCloudRevision):'Verificando disponibilidade…';if(!ready)void checkCloud();const saved=JSON.parse(sessionStorage.getItem(key+':study-draft')||'null');if(saved?.draft?.format===STUDY_FORMAT&&Array.isArray(saved.draft.cards)&&saved.draft.cards.length<=30)showEditor(saved.draft,saved.editing,saved.version)}catch(e){notify(e.message,true)}
 }
 function receiveAIDraft(data,expected){ensure();if(expected?.userId!==identity?.userId||expected?.organizationId!==identity?.organizationId)throw Error('Organização alterada.');if(open||sessionStorage.getItem(key+':study-draft'))throw Error('Há um rascunho deste formato. Conclua-o antes de receber outro.');showEditor(normalizeStudy(data));}
 return {setScope,receiveAIDraft};
}
