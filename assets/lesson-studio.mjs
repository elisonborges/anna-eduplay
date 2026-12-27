import {filterRecords,projectRecord} from "./workspace-catalog.mjs?v=16";
import {downloadOffline} from "./offline-content.mjs?v=14";
import {shareClassroomResource} from "./classroom-bridge.mjs?v=13";
import {actorAllowed,readGames,normalizeActivity} from './interactive-games.mjs?v=8';
import {LESSON_FORMAT,DEMO_LESSON,missionQuiz,normalizeLesson,readLessons,saveLesson,archiveLesson,importLessons} from './lesson-engine.mjs?v=11';
import {mountLesson} from './lesson-player.mjs?v=14';
import {lessonsReady,lessonRequest,syncLessons,freshLessonToken} from './lesson-cloud.mjs?v=11';
const clone=x=>JSON.parse(JSON.stringify(x)),types={reading:'Explicação / exemplo',reflection:'Reflexão',quiz:'Quiz do acervo',game:'Jogo do acervo'};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(label,fn,cls='ig-button ig-secondary')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};
const defaultStep=type=>({type,title:'',instructions:'',...(type==='reading'?{example:'',resource:''}:type==='reflection'?{prompt:''}:type==='quiz'?{quiz:null}:{game:null})});
const blank=()=>({format:LESSON_FORMAT,title:'',objective:'',subject:'',grade:'',steps:[defaultStep('reading')]});
const date=x=>new Date(x).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'});
export function initLessonStudio(root,authorize){
 if(!root)return {setScope(){}};
 const $=id=>document.getElementById(id);let vault=null,identity=null,key='',lastKey='',draft=null,editing=null,version=0,open=false,preview=null,busy=false,ready=false,checking=false,pending=null,publications=[],cursor=null;
 const notify=(text,error=false)=>{$('ilStatus').textContent=text;$('ilStatus').classList.toggle('ig-error',error)};
 const current=()=>!!vault&&!!identity;const ensure=()=>{if(!current())throw Error('Acesso institucional não confirmado.')};
 const safe=fn=>()=>{try{ensure();fn()}catch(e){notify(e.message,true)}};
 function preserve(){if(!open||!key)return;try{sessionStorage.setItem(key+':lesson-draft',JSON.stringify({draft,editing,version}))}catch{notify('Rascunho temporário indisponível; salve a aula.',true)}}
 function clearDraft(){try{sessionStorage.removeItem(key+':lesson-draft')}catch{}}
 function hideOutputs(){preview?.dispose();preview=null;$('ilPreview').hidden=true;$('ilShare').hidden=true;$('ilShareLink').value='';$('ilOpen').removeAttribute('href')}
 function closeEditor(){open=false;draft=null;editing=null;version=0;$('ilEditor').hidden=true;$('ilRows').replaceChildren()}
 function field(label,value,onChange,{type='text',limit=140,min,max}={}){
  const l=el('label',label),n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;else n.rows=2;if(type==='number'){n.min=min;n.max=max;n.step=1}else n.maxLength=limit;n.value=value??'';n.oninput=()=>{onChange(type==='number'?Number(n.value):n.value);preserve()};l.append(n);return l;
 }
 function select(label,options,value,onChange){
  const l=el('label',label),s=el('select');s.append(...options.map(([v,t])=>new Option(t,v)));if(options.some(([v])=>v===value))s.value=value;s.onchange=()=>{onChange(s.value);preserve()};l.append(s);return l;
 }
 function renderRows(){
  const rows=$('ilRows');rows.replaceChildren();draft.steps.forEach((step,i)=>{
   const row=el('div',undefined,'ig-card ml-editor-step'),head=el('div',undefined,'ig-heading');head.append(el('strong','Página '+(i+1)),button('Subir',()=>{if(i>0){[draft.steps[i-1],draft.steps[i]]=[draft.steps[i],draft.steps[i-1]];renderRows();preserve()}}),button('Descer',()=>{if(i<draft.steps.length-1){[draft.steps[i+1],draft.steps[i]]=[draft.steps[i],draft.steps[i+1]];renderRows();preserve()}}),button('Retirar página',()=>{if(draft.steps.length>1){draft.steps.splice(i,1);renderRows();preserve()}else notify('Mantenha pelo menos uma página.',true)}));row.append(head);
   const grid=el('div',undefined,'ml-editor-grid');
   grid.append(select('Tipo de página',Object.entries(types),step.type,value=>{draft.steps[i]={...defaultStep(value),title:step.title,instructions:step.instructions};renderRows()}),field('Título da página',step.title,x=>step.title=x,{limit:80}));row.append(grid,field('Conteúdo / instruções',step.instructions,x=>step.instructions=x,{type:'textarea',limit:1200}));
   if(step.type==='reading'){
    row.append(field('Exemplo / destaque (opcional)',step.example,x=>step.example=x,{type:'textarea',limit:600}),field('Link opcional de atividade LabPC',step.resource,x=>step.resource=x,{limit:240}));
   }else if(step.type==='reflection'){
    row.append(field('Questão para reflexão',step.prompt,x=>step.prompt=x,{type:'textarea',limit:300}));
   }else{
    const isQuiz=step.type==='quiz',prop=isQuiz?'quiz':'game',all=isQuiz?vault.read().quizzes:readGames(vault),valid=[];
    for(const q of all){if(q.archivedAt)continue;try{valid.push({id:String(q.id),snapshot:isQuiz?missionQuiz(q):normalizeActivity(q),title:q.title})}catch{}}
    row.append(el('p',step[prop]?'Cópia da atividade: '+step[prop].title:'Escolha uma atividade salva.','ig-muted'),select(isQuiz?'Reutilizar quiz (1–10 perguntas)':'Reutilizar jogo', [['',step[prop]?'Manter cópia atual':'Selecione no acervo'],...valid.map(x=>[x.id,x.title])],'',value=>{const item=valid.find(x=>x.id===value);if(item){step[prop]=item.snapshot;renderRows()}}));
   }
   rows.append(row);
  });
 }
 function showEditor(data,id=null,v=0){ensure();hideOutputs();draft=clone(data);editing=id;version=v;open=true;$('ilEditor').hidden=false;
  $('ilTitle').value=draft.title;$('ilObjective').value=draft.objective;$('ilSubject').value=draft.subject;$('ilGrade').value=draft.grade;renderRows();preserve();$('ilEditor').scrollIntoView({block:'nearest'});
 }
 for(const [i,p] of [['ilTitle','title'],['ilObjective','objective'],['ilSubject','subject'],['ilGrade','grade']])$(i).oninput=()=>{if(draft){draft[p]=$(i).value;preserve()}};
 function cleanDraft(){const x=clone(draft);return normalizeLesson(x)}
 function showPreview(data,presentation=false){hideOutputs();$('ilPreview').hidden=false;preview=mountLesson($('ilPreviewBody'),normalizeLesson(data),{preview:true,presentation});$('ilPreview').scrollIntoView({block:'nearest'});notify(presentation?'Apresentação livre, sem registrar resultado.':'Prévia sem guardar progresso de aluno.')}
 function setBusy(v){busy=v;for(const id of ['ilSync','ilResolve','ilListPublications','ilMore'])$(id).disabled=v||!ready;for(const b of $('ilLibrary').querySelectorAll('[data-il-cloud]'))b.disabled=v||!ready}
 async function checkCloud(){if(checking)return;checking=true;$('ilCheck').disabled=true;try{ready=await lessonsReady();if(current())$('ilCloudStatus').textContent=ready?'Nuvem disponível':'Nuvem indisponível. Autoria local e backup disponíveis.'}finally{checking=false;$('ilCheck').disabled=false;setBusy(busy)}}
 function context(){ensure();const k=key,org=identity.organizationId,store=vault;return {store,active:()=>current()&&key===k,request:(action,payload)=>lessonRequest(action,{authorize,organizationId:org,payload})}}
 async function execute(fn){if(busy||!ready)return;let c;try{c=context();setBusy(true);await fn(c)}catch(e){if(c?.active())notify(e.message,true)}finally{setBusy(false)}}
 async function sync(c,options={}){try{const result=await syncLessons(c.store,c.request,c.active,options);if(c.active()){renderList();$('ilResolve').hidden=true;$('ilCloudStatus').textContent='Nuvem v'+result.revision+' · '+result.records.length+' aula(s)'}return result}catch(e){if(c.active())$('ilResolve').hidden=!e.message.startsWith('Conflito na aula');throw e}}
 const studentURL=token=>new URL('../../interactive-lessons/#p='+token,location.href).href;
 function showLink(token,heading){hideOutputs();const url=studentURL(token);$('ilShareHeading').textContent=heading;$('ilShareLink').value=url;$('ilOpen').href=url;$('ilShare').hidden=false;$('ilShare').scrollIntoView({block:'nearest'})}
 async function publish(c,m,days){
  const result=await sync(c);if(!c.active())return;const saved=result.records.find(x=>x.id===m.id);
  if(!saved||saved.archivedAt||saved.version!==m.version)throw Error('Aula mudou. Confira antes de publicar.');
  if(!pending||pending.key!==key||pending.id!==m.id||pending.version!==m.version||pending.days!==days)pending={key,id:m.id,version:m.version,days,token:freshLessonToken()};
  const token=pending.token,p=await c.request('publish',{id:m.id,version:m.version,days,token});if(!c.active())return;pending=null;
  try{localStorage.setItem(key+':lesson-link:'+p.id,token)}catch{}
  showLink(token,'Link revogável · válido até '+date(p.expiresAt));notify('Aula publicada. Compartilhe sem dados pessoais.');
 }
 function renderPublications(){const list=$('ilPublicationsList');list.replaceChildren();$('ilMore').hidden=!cursor;if(!publications.length)list.append(el('p','Nenhuma publicação nesta página.','ig-muted'));
  for(const p of publications){const row=el('div',undefined,'ig-list-row'),info=el('div',undefined,'ig-list-info');info.append(el('strong',p.title),el('p','v'+p.version+' · '+({active:'Ativo',revoked:'Revogado',expired:'Expirado'}[p.status]||'Indisponível')+' · até '+date(p.expiresAt),'ig-muted'));row.append(info);let token;try{token=localStorage.getItem(key+':lesson-link:'+p.id)}catch{}
   if(p.status==='active'&&/^[a-f0-9]{64}$/.test(token||''))row.append(button('Recuperar link',()=>showLink(token,'Link revogável')));if(p.status==='active')row.append(button('Revogar aula',()=>{if(confirm('Revogar este link? O acesso futuro ficará bloqueado.'))void execute(async c=>{await c.request('revoke',{id:p.id});if(c.active()){hideOutputs();await listPublications(c);notify('Link de aula revogado.')}})}));list.append(row)}
 }
 async function listPublications(c,more=false){const response=await c.request('list',{cursor:more?cursor:null});if(!c.active())return;publications=more?[...publications,...response.publications]:response.publications;cursor=response.cursor;$('ilPublications').open=true;renderPublications()}
 function renderList(){const list=$('ilLibrary');list.replaceChildren();if(!current())return;
  const lessons=readLessons(vault),filter=$('ilFilter').value;$('ilCount').textContent=lessons.filter(m=>!m.archivedAt).length+' ativa(s) · '+lessons.filter(m=>m.archivedAt).length+' arquivada(s)';
  const filtered=filterRecords(lessons.map(g=>projectRecord('lesson',g)),{state:filter,query:$('ilSearch').value,sort:$('ilSort').value}).map(x=>lessons.find(g=>g.id===x.id));
  if(!filtered.length){list.append(el('p','Nenhuma aula nesta seleção.','ig-muted'));return}
  for(const m of filtered){const row=el('div',undefined,'ig-list-row'),info=el('div',undefined,'ig-list-info'),actions=el('div',undefined,'ig-actions');row.dataset.studioRecord=m.id;info.append(el('strong',m.title),el('p',(m.subject||'Sem disciplina')+' · '+m.steps.length+' página(s) · '+(m.grade||'Sem série')+' · v'+m.version+' · '+date(m.updatedAt),'ig-muted'));row.append(info,actions);
   if(!m.archivedAt){const p=button('Publicar aula',()=>{const days=Number($('ilDays').value);if(confirm('Publicar por '+days+' dia(s)? Não inclua dados pessoais.'))void execute(c=>publish(c,m,days))});p.dataset.ilCloud='';p.disabled=busy||!ready;actions.append(button('Editar aula',safe(()=>showEditor(normalizeLesson(m),m.id,m.version))),button('Prévia da aula',safe(()=>showPreview(m))),button('Pacote offline',safe(()=>{if(downloadOffline('lesson',m))notify('Pacote offline preparado.')})),button('Apresentar',safe(()=>showPreview(m,true))),p)}
   actions.append(button('Duplicar aula',safe(()=>{const copy=saveLesson(vault,{...normalizeLesson(m),title:m.title.slice(0,88)+' (cópia)'});renderList();notify('Cópia criada: '+copy.title)})),button(m.archivedAt?'Reativar aula':'Arquivar aula',safe(()=>{archiveLesson(vault,m.id,m.version,!m.archivedAt);renderList();hideOutputs();notify(m.archivedAt?'Aula reativada.':'Aula arquivada. Revogue links ativos separadamente.')})));list.append(row)
  }
 }
 $('ilNew').onclick=safe(()=>showEditor(blank()));$('ilExample').onclick=safe(()=>showEditor(DEMO_LESSON));$('ilAdd').onclick=safe(()=>{if(!draft||draft.steps.length>=12)return notify('Limite de doze páginas.',true);draft.steps.push(defaultStep('reading'));renderRows();preserve()});
 $('ilCancel').onclick=safe(()=>{clearDraft();closeEditor();hideOutputs();notify('Editor fechado.')});$('ilSave').onclick=safe(()=>{const m=saveLesson(vault,cleanDraft(),{id:editing||undefined,version});clearDraft();closeEditor();hideOutputs();renderList();notify('Aula salva: '+m.title)});$('ilPreviewDraft').onclick=safe(()=>showPreview(cleanDraft()));$('ilClosePreview').onclick=safe(hideOutputs);$('ilFilter').onchange=safe(renderList);$('ilSearch').oninput=safe(renderList);$('ilSort').onchange=safe(renderList);
 $('ilCheck').onclick=()=>void checkCloud();$('ilSync').onclick=()=>void execute(async c=>{await sync(c);if(c.active())notify('Aulas sincronizadas; outros acervos preservados.')});
 $('ilResolve').onclick=()=>{if(confirm('Preservar versões conflitantes como novas cópias locais?'))void execute(async c=>{await sync(c,{copyConflicts:true});if(c.active())notify('Versões preservadas em cópias.')})};
 $('ilListPublications').onclick=()=>void execute(c=>listPublications(c));$('ilMore').onclick=()=>void execute(c=>listPublications(c,true));
 $('ilClassroom').onclick=()=>{if(!current())return;const k=key;shareClassroomResource({url:$('ilShareLink').value,organizationId:identity.organizationId,current:()=>current()&&key===k,onStatus:notify})};
 $('ilCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('ilShareLink').value);notify('Link copiado.')}catch{$('ilShareLink').select();notify('Selecione e copie o link.')}};
 $('ilBackup').onclick=safe(()=>{const blob=new Blob([JSON.stringify({format:'anna-lesson-backup-v1',lessons:readLessons(vault)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='anna-aulas-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);notify('Backup preparado.')});
 $('ilRestore').onchange=async e=>{const k=key,file=e.target.files?.[0];try{ensure();if(!file)return;if(file.size>2*1024*1024)throw Error('Arquivo acima de 2 MB.');const data=JSON.parse(await file.text());if(k!==key||!current())throw Error('Organização mudou.');notify(importLessons(vault,data)+' aula(s) acrescentada(s).');renderList()}catch(err){if(k===key)notify(err.message,true)}finally{e.target.value=''}};
 window.addEventListener('storage',e=>{if(current()&&e.key===key){try{renderList();notify('Acervo atualizado em outra aba.')}catch(err){notify(err.message,true)}}});
 function setScope(id,choices){
  preserve();closeEditor();hideOutputs();$('ilLibrary').replaceChildren();$('ilPublicationsList').replaceChildren();$('ilMore').hidden=true;notify('');vault=null;identity=null;key='';root.hidden=true;
  if(!actorAllowed(id,choices))return;try{vault=window.AnnaScopedLibrary.open(localStorage,id.userId,id.organizationId);identity=id;key=vault.key;if(lastKey!==key){publications=[];cursor=null;pending=null;lastKey=key;$('ilResolve').hidden=true}root.hidden=false;renderList();if(publications.length)renderPublications();setBusy(busy);$('ilCloudStatus').textContent=ready?(vault.read().lessonsCloudRevision===undefined?'Nuvem disponível':'Última nuvem v'+vault.read().lessonsCloudRevision):'Verificando disponibilidade…';if(!ready)void checkCloud();const saved=JSON.parse(sessionStorage.getItem(key+':lesson-draft')||'null');if(saved?.draft?.format===LESSON_FORMAT&&Array.isArray(saved.draft.steps)&&saved.draft.steps.length<=12)showEditor(saved.draft,saved.editing,saved.version)}catch(e){notify(e.message,true)}
 }
 function receiveAIDraft(data,expected){ensure();if(expected?.userId!==identity?.userId||expected?.organizationId!==identity?.organizationId)throw Error('Organização alterada.');if(open||sessionStorage.getItem(key+':lesson-draft'))throw Error('Há um rascunho deste formato. Conclua-o antes de receber outro.');showEditor(normalizeLesson(data));}
 return {setScope,receiveAIDraft};
}
