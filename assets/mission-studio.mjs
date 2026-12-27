import {filterRecords,projectRecord} from "./workspace-catalog.mjs?v=16";
import {downloadOffline} from "./offline-content.mjs?v=14";
import {shareClassroomResource} from "./classroom-bridge.mjs?v=13";
import {actorAllowed,readGames,normalizeActivity} from './interactive-games.mjs?v=8';
import {MISSION_FORMAT,DEMO_MISSION,missionQuiz,normalizeMission,readMissions,saveMission,archiveMission,importMissions} from './mission-engine.mjs?v=10';
import {mountMission} from './mission-player.mjs?v=14';
import {missionsReady,missionRequest,syncMissions,freshMissionToken} from './mission-cloud.mjs?v=10';
const clone=x=>JSON.parse(JSON.stringify(x)),types={task:'Desafio prático / checklist',robot:'Programação do robô',quiz:'Quiz do acervo',game:'Jogo do acervo'};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(label,fn,cls='ig-button ig-secondary')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};
const defaultStep=type=>({type,title:'',instructions:'',...(type==='task'?{items:[''],resource:''}:type==='robot'?{board:{start:21,goal:13,direction:'N',maxCommands:10,obstacles:[17]}}:type==='quiz'?{quiz:null}:{game:null})});
const blank=()=>({format:MISSION_FORMAT,title:'',objective:'',subject:'',grade:'',steps:[defaultStep('task')]});
const date=x=>new Date(x).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'});
export function initMissionStudio(root,authorize){
 if(!root)return {setScope(){}};
 const $=id=>document.getElementById(id);let vault=null,identity=null,key='',lastKey='',draft=null,editing=null,version=0,open=false,preview=null,busy=false,ready=false,checking=false,pending=null,publications=[],cursor=null;
 const notify=(text,error=false)=>{$('mlStatus').textContent=text;$('mlStatus').classList.toggle('ig-error',error)};
 const current=()=>!!vault&&!!identity;const ensure=()=>{if(!current())throw Error('Acesso institucional não confirmado.')};
 const safe=fn=>()=>{try{ensure();fn()}catch(e){notify(e.message,true)}};
 function preserve(){if(!open||!key)return;try{sessionStorage.setItem(key+':mission-draft',JSON.stringify({draft,editing,version}))}catch{notify('Rascunho temporário indisponível; salve a missão.',true)}}
 function clearDraft(){try{sessionStorage.removeItem(key+':mission-draft')}catch{}}
 function hideOutputs(){preview?.dispose();preview=null;$('mlPreview').hidden=true;$('mlShare').hidden=true;$('mlShareLink').value='';$('mlOpen').removeAttribute('href')}
 function closeEditor(){open=false;draft=null;editing=null;version=0;$('mlEditor').hidden=true;$('mlRows').replaceChildren()}
 function field(label,value,onChange,{type='text',limit=140,min,max}={}){
  const l=el('label',label),n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;else n.rows=2;if(type==='number'){n.min=min;n.max=max;n.step=1}else n.maxLength=limit;n.value=value??'';n.oninput=()=>{onChange(type==='number'?Number(n.value):n.value);preserve()};l.append(n);return l;
 }
 function select(label,options,value,onChange){
  const l=el('label',label),s=el('select');s.append(...options.map(([v,t])=>new Option(t,v)));if(options.some(([v])=>v===value))s.value=value;s.onchange=()=>{onChange(s.value);preserve()};l.append(s);return l;
 }
 function renderRows(){
  const rows=$('mlRows');rows.replaceChildren();draft.steps.forEach((step,i)=>{
   const row=el('div',undefined,'ig-card ml-editor-step'),head=el('div',undefined,'ig-heading');head.append(el('strong','Etapa '+(i+1)),button('Subir',()=>{if(i>0){[draft.steps[i-1],draft.steps[i]]=[draft.steps[i],draft.steps[i-1]];renderRows();preserve()}}),button('Descer',()=>{if(i<draft.steps.length-1){[draft.steps[i+1],draft.steps[i]]=[draft.steps[i],draft.steps[i+1]];renderRows();preserve()}}),button('Retirar etapa',()=>{if(draft.steps.length>1){draft.steps.splice(i,1);renderRows();preserve()}else notify('Mantenha pelo menos uma etapa.',true)}));row.append(head);
   const grid=el('div',undefined,'ml-editor-grid');
   grid.append(select('Tipo de etapa',Object.entries(types),step.type,value=>{draft.steps[i]={...defaultStep(value),title:step.title,instructions:step.instructions};renderRows()}),field('Título da etapa',step.title,x=>step.title=x,{limit:80}));row.append(grid,field('Instruções da etapa',step.instructions,x=>step.instructions=x,{type:'textarea',limit:300}));
   if(step.type==='task'){
    row.append(field('Itens de verificação (uma linha por item)',step.items.join('\n'),x=>step.items=x.split('\n'),{type:'textarea',limit:850}),field('Link opcional de atividade LabPC',step.resource,x=>step.resource=x,{limit:240}));
   }else if(step.type==='robot'){
    const b=step.board,fields=el('div',undefined,'ml-board-fields');fields.append(field('Célula inicial (1–25)',b.start,x=>b.start=x,{type:'number',min:1,max:25}),field('Célula destino (1–25)',b.goal,x=>b.goal=x,{type:'number',min:1,max:25}),select('Direção inicial',[['N','Norte ↑'],['E','Leste →'],['S','Sul ↓'],['W','Oeste ←']],b.direction,x=>b.direction=x),field('Limite de comandos',b.maxCommands,x=>b.maxCommands=x,{type:'number',min:1,max:20}),field('Obstáculos (ex.: 7, 12)',b.obstacles.join(', '),x=>b.obstacles=x.trim()?x.split(',').map(v=>Number(v.trim())):[],{limit:100}));row.append(el('p','Tabuleiro 5×5 numerado por linhas: 1–5, 6–10, 11–15, 16–20 e 21–25.','ig-muted'),fields);
   }else{
    const isQuiz=step.type==='quiz',prop=isQuiz?'quiz':'game',all=isQuiz?vault.read().quizzes:readGames(vault),valid=[];
    for(const q of all){if(q.archivedAt)continue;try{valid.push({id:String(q.id),snapshot:isQuiz?missionQuiz(q):normalizeActivity(q),title:q.title})}catch{}}
    row.append(el('p',step[prop]?'Cópia da atividade: '+step[prop].title:'Escolha uma atividade salva.','ig-muted'),select(isQuiz?'Reutilizar quiz (1–10 perguntas)':'Reutilizar jogo', [['',step[prop]?'Manter cópia atual':'Selecione no acervo'],...valid.map(x=>[x.id,x.title])],'',value=>{const item=valid.find(x=>x.id===value);if(item){step[prop]=item.snapshot;renderRows()}}));
   }
   rows.append(row);
  });
 }
 function showEditor(data,id=null,v=0){ensure();hideOutputs();draft=clone(data);editing=id;version=v;open=true;$('mlEditor').hidden=false;
  $('mlTitle').value=draft.title;$('mlObjective').value=draft.objective;$('mlSubject').value=draft.subject;$('mlGrade').value=draft.grade;renderRows();preserve();$('mlEditor').scrollIntoView({block:'nearest'});
 }
 for(const [i,p] of [['mlTitle','title'],['mlObjective','objective'],['mlSubject','subject'],['mlGrade','grade']])$(i).oninput=()=>{if(draft){draft[p]=$(i).value;preserve()}};
 function cleanDraft(){const x=clone(draft);for(const s of x.steps)if(s.type==='task')s.items=s.items.map(a=>a.trim()).filter(Boolean);return normalizeMission(x)}
 function showPreview(data){hideOutputs();$('mlPreview').hidden=false;preview=mountMission($('mlPreviewBody'),normalizeMission(data),{preview:true});$('mlPreview').scrollIntoView({block:'nearest'});notify('Prévia sem guardar progresso de aluno.')}
 function setBusy(v){busy=v;for(const id of ['mlSync','mlResolve','mlListPublications','mlMore'])$(id).disabled=v||!ready;for(const b of $('mlLibrary').querySelectorAll('[data-ml-cloud]'))b.disabled=v||!ready}
 async function checkCloud(){if(checking)return;checking=true;$('mlCheck').disabled=true;try{ready=await missionsReady();if(current())$('mlCloudStatus').textContent=ready?'Nuvem disponível':'Nuvem indisponível. Autoria local e backup disponíveis.'}finally{checking=false;$('mlCheck').disabled=false;setBusy(busy)}}
 function context(){ensure();const k=key,org=identity.organizationId,store=vault;return {store,active:()=>current()&&key===k,request:(action,payload)=>missionRequest(action,{authorize,organizationId:org,payload})}}
 async function execute(fn){if(busy||!ready)return;let c;try{c=context();setBusy(true);await fn(c)}catch(e){if(c?.active())notify(e.message,true)}finally{setBusy(false)}}
 async function sync(c,options={}){try{const result=await syncMissions(c.store,c.request,c.active,options);if(c.active()){renderList();$('mlResolve').hidden=true;$('mlCloudStatus').textContent='Nuvem v'+result.revision+' · '+result.records.length+' missão(ões)'}return result}catch(e){if(c.active())$('mlResolve').hidden=!e.message.startsWith('Conflito na missão');throw e}}
 const studentURL=token=>new URL('../../mission-lab/#p='+token,location.href).href;
 function showLink(token,heading){hideOutputs();const url=studentURL(token);$('mlShareHeading').textContent=heading;$('mlShareLink').value=url;$('mlOpen').href=url;$('mlShare').hidden=false;$('mlShare').scrollIntoView({block:'nearest'})}
 async function publish(c,m,days){
  const result=await sync(c);if(!c.active())return;const saved=result.records.find(x=>x.id===m.id);
  if(!saved||saved.archivedAt||saved.version!==m.version)throw Error('Missão mudou. Confira antes de publicar.');
  if(!pending||pending.key!==key||pending.id!==m.id||pending.version!==m.version||pending.days!==days)pending={key,id:m.id,version:m.version,days,token:freshMissionToken()};
  const token=pending.token,p=await c.request('publish',{id:m.id,version:m.version,days,token});if(!c.active())return;pending=null;
  try{localStorage.setItem(key+':mission-link:'+p.id,token)}catch{}
  showLink(token,'Link revogável · válido até '+date(p.expiresAt));notify('Missão publicada. Compartilhe sem dados pessoais.');
 }
 function renderPublications(){const list=$('mlPublicationsList');list.replaceChildren();$('mlMore').hidden=!cursor;if(!publications.length)list.append(el('p','Nenhuma publicação nesta página.','ig-muted'));
  for(const p of publications){const row=el('div',undefined,'ig-list-row'),info=el('div',undefined,'ig-list-info');info.append(el('strong',p.title),el('p','v'+p.version+' · '+({active:'Ativo',revoked:'Revogado',expired:'Expirado'}[p.status]||'Indisponível')+' · até '+date(p.expiresAt),'ig-muted'));row.append(info);let token;try{token=localStorage.getItem(key+':mission-link:'+p.id)}catch{}
   if(p.status==='active'&&/^[a-f0-9]{64}$/.test(token||''))row.append(button('Recuperar link',()=>showLink(token,'Link revogável')));if(p.status==='active')row.append(button('Revogar missão',()=>{if(confirm('Revogar este link? O acesso futuro ficará bloqueado.'))void execute(async c=>{await c.request('revoke',{id:p.id});if(c.active()){hideOutputs();await listPublications(c);notify('Link de missão revogado.')}})}));list.append(row)}
 }
 async function listPublications(c,more=false){const response=await c.request('list',{cursor:more?cursor:null});if(!c.active())return;publications=more?[...publications,...response.publications]:response.publications;cursor=response.cursor;$('mlPublications').open=true;renderPublications()}
 function renderList(){const list=$('mlLibrary');list.replaceChildren();if(!current())return;
  const missions=readMissions(vault),filter=$('mlFilter').value;$('mlCount').textContent=missions.filter(m=>!m.archivedAt).length+' ativa(s) · '+missions.filter(m=>m.archivedAt).length+' arquivada(s)';
  const filtered=filterRecords(missions.map(g=>projectRecord('mission',g)),{state:filter,query:$('mlSearch').value,sort:$('mlSort').value}).map(x=>missions.find(g=>g.id===x.id));
  if(!filtered.length){list.append(el('p','Nenhuma missão nesta seleção.','ig-muted'));return}
  for(const m of filtered){const row=el('div',undefined,'ig-list-row'),info=el('div',undefined,'ig-list-info'),actions=el('div',undefined,'ig-actions');row.dataset.studioRecord=m.id;info.append(el('strong',m.title),el('p',(m.subject||'Sem disciplina')+' · '+m.steps.length+' etapa(s) · '+(m.grade||'Sem série')+' · v'+m.version+' · '+date(m.updatedAt),'ig-muted'));row.append(info,actions);
   if(!m.archivedAt){const p=button('Publicar missão',()=>{const days=Number($('mlDays').value);if(confirm('Publicar por '+days+' dia(s)? Não inclua dados pessoais.'))void execute(c=>publish(c,m,days))});p.dataset.mlCloud='';p.disabled=busy||!ready;actions.append(button('Editar missão',safe(()=>showEditor(normalizeMission(m),m.id,m.version))),button('Prévia da missão',safe(()=>showPreview(m))),button('Pacote offline',safe(()=>{if(downloadOffline('mission',m))notify('Pacote offline preparado.')})),p)}
   actions.append(button('Duplicar missão',safe(()=>{const copy=saveMission(vault,{...normalizeMission(m),title:m.title.slice(0,88)+' (cópia)'});renderList();notify('Cópia criada: '+copy.title)})),button(m.archivedAt?'Reativar missão':'Arquivar missão',safe(()=>{archiveMission(vault,m.id,m.version,!m.archivedAt);renderList();hideOutputs();notify(m.archivedAt?'Missão reativada.':'Missão arquivada. Revogue links ativos separadamente.')})));list.append(row)
  }
 }
 $('mlNew').onclick=safe(()=>showEditor(blank()));$('mlExample').onclick=safe(()=>showEditor(DEMO_MISSION));$('mlAdd').onclick=safe(()=>{if(!draft||draft.steps.length>=8)return notify('Limite de oito etapas.',true);draft.steps.push(defaultStep('task'));renderRows();preserve()});
 $('mlCancel').onclick=safe(()=>{clearDraft();closeEditor();hideOutputs();notify('Editor fechado.')});$('mlSave').onclick=safe(()=>{const m=saveMission(vault,cleanDraft(),{id:editing||undefined,version});clearDraft();closeEditor();hideOutputs();renderList();notify('Missão salva: '+m.title)});$('mlPreviewDraft').onclick=safe(()=>showPreview(cleanDraft()));$('mlClosePreview').onclick=safe(hideOutputs);$('mlFilter').onchange=safe(renderList);$('mlSearch').oninput=safe(renderList);$('mlSort').onchange=safe(renderList);
 $('mlCheck').onclick=()=>void checkCloud();$('mlSync').onclick=()=>void execute(async c=>{await sync(c);if(c.active())notify('Missões sincronizadas; outros acervos preservados.')});
 $('mlResolve').onclick=()=>{if(confirm('Preservar versões conflitantes como novas cópias locais?'))void execute(async c=>{await sync(c,{copyConflicts:true});if(c.active())notify('Versões preservadas em cópias.')})};
 $('mlListPublications').onclick=()=>void execute(c=>listPublications(c));$('mlMore').onclick=()=>void execute(c=>listPublications(c,true));
 $('mlClassroom').onclick=()=>{if(!current())return;const k=key;shareClassroomResource({url:$('mlShareLink').value,organizationId:identity.organizationId,current:()=>current()&&key===k,onStatus:notify})};
 $('mlCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('mlShareLink').value);notify('Link copiado.')}catch{$('mlShareLink').select();notify('Selecione e copie o link.')}};
 $('mlBackup').onclick=safe(()=>{const blob=new Blob([JSON.stringify({format:'anna-mission-backup-v1',missions:readMissions(vault)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='anna-missoes-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);notify('Backup preparado.')});
 $('mlRestore').onchange=async e=>{const k=key,file=e.target.files?.[0];try{ensure();if(!file)return;if(file.size>2*1024*1024)throw Error('Arquivo acima de 2 MB.');const data=JSON.parse(await file.text());if(k!==key||!current())throw Error('Organização mudou.');notify(importMissions(vault,data)+' missão(ões) acrescentada(s).');renderList()}catch(err){if(k===key)notify(err.message,true)}finally{e.target.value=''}};
 window.addEventListener('storage',e=>{if(current()&&e.key===key){try{renderList();notify('Acervo atualizado em outra aba.')}catch(err){notify(err.message,true)}}});
 function setScope(id,choices){
  preserve();closeEditor();hideOutputs();$('mlLibrary').replaceChildren();$('mlPublicationsList').replaceChildren();$('mlMore').hidden=true;notify('');vault=null;identity=null;key='';root.hidden=true;
  if(!actorAllowed(id,choices))return;try{vault=window.AnnaScopedLibrary.open(localStorage,id.userId,id.organizationId);identity=id;key=vault.key;if(lastKey!==key){publications=[];cursor=null;pending=null;lastKey=key;$('mlResolve').hidden=true}root.hidden=false;renderList();if(publications.length)renderPublications();setBusy(busy);$('mlCloudStatus').textContent=ready?(vault.read().missionsCloudRevision===undefined?'Nuvem disponível':'Última nuvem v'+vault.read().missionsCloudRevision):'Verificando disponibilidade…';if(!ready)void checkCloud();const saved=JSON.parse(sessionStorage.getItem(key+':mission-draft')||'null');if(saved?.draft?.format===MISSION_FORMAT&&Array.isArray(saved.draft.steps)&&saved.draft.steps.length<=8)showEditor(saved.draft,saved.editing,saved.version)}catch(e){notify(e.message,true)}
 }
 function receiveAIDraft(data,expected){ensure();if(expected?.userId!==identity?.userId||expected?.organizationId!==identity?.organizationId)throw Error('Organização alterada.');if(open||sessionStorage.getItem(key+':mission-draft'))throw Error('Há um rascunho deste formato. Conclua-o antes de receber outro.');showEditor(normalizeMission(data));}
 return {setScope,receiveAIDraft};
}
