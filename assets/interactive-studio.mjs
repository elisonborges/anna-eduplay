import {filterRecords,projectRecord} from "./workspace-catalog.mjs?v=16";
import {downloadOffline} from "./offline-content.mjs?v=14";
import {shareClassroomResource} from "./classroom-bridge.mjs?v=13";
import {actorAllowed,DEMO,TYPES,normalizeActivity,readGames,saveGame,setArchived,copyActivity,importGames,shareFragment} from './interactive-games.mjs?v=8';
import {mountGame} from './interactive-player.mjs?v=8';
import {gamesRequest,synchronizeGames,freshPublication,gamesReady} from './interactive-cloud.mjs?v=8b';
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(label,action)=>{const b=make('button',label,'ig-button ig-secondary');b.type='button';b.onclick=action;return b};
const blank=()=>({type:'association',title:'',instructions:'',subject:'',grade:'',entries:[{left:'',right:''},{left:'',right:''}]});
export function initInteractiveStudio(root,authorize){
 if(!root)return {setScope(){}};
 const $=id=>document.getElementById(id);let vault=null,scopeIdentity=null,key='',lastKey='',editing=null,expectedVersion=0,draft=blank(),open=false,epoch=0,shownGames=[],busy=false,cursor=null,pubs=[],pending=null,cloudReady=false,checking=false;
 const form=$('igEditor'),list=$('igLibrary'),message=$('igStatus'),preview=$('igStudioPreview'),share=$('igShare'),rows=$('igRows');
 function notify(text,error=false){message.textContent=text||'';message.classList.toggle('ig-error',error)}
 function hideOutputs(){preview.hidden=true;preview.replaceChildren();share.hidden=true;$('igClassroom').hidden=true;$('igShareLink').value='';$('igOpenStudent').removeAttribute('href')}
 function current(){return !!(vault&&scopeIdentity)}
 function assertScope(){if(!current())throw Error('Acesso institucional não confirmado.');}
 function draftKey(){return key+':interactive-draft'}
 function collect(){draft={type:$('igType').value,title:$('igTitle').value,subject:$('igSubject').value,grade:$('igGrade').value,instructions:$('igInstructions').value,entries:[...rows.querySelectorAll('.ig-row')].map(row=>({left:row.querySelector('[data-ig-left]').value,right:row.querySelector('[data-ig-right]').value}))};return draft}
 function preserveDraft(){if(!current()||!open)return;try{collect();sessionStorage.setItem(draftKey(),JSON.stringify({editing,expectedVersion,draft}));}catch{notify('Rascunho temporário não salvo. Use Salvar atividade para manter o conteúdo.',true)}}
 function clearDraft(){try{if(key)sessionStorage.removeItem(draftKey())}catch{}}
 function renderRows(){
  rows.replaceChildren();
  const type=$('igType').value,category=type==='classification';
  draft.entries.forEach((entry,i)=>{
   const row=make('div',undefined,'ig-row');
   const left=make('label',(category?'Item ':'Item / comando ')+(i+1)),right=make('label',(category?'Grupo ':'Correspondência ')+(i+1));
   const a=document.createElement('input'),b=document.createElement('input');a.type=b.type='text';a.maxLength=b.maxLength=80;a.value=entry.left||'';b.value=entry.right||'';a.dataset.igLeft='';b.dataset.igRight='';
   left.append(a);right.append(b);
   const remove=button('Retirar',()=>{collect();if(draft.entries.length<=2)return notify('Mantenha pelo menos dois itens.',true);draft.entries.splice(i,1);renderRows();preserveDraft()});remove.disabled=draft.entries.length<=2;
   row.append(left,right,remove);rows.append(row);
  });
 }
 function showEditor(input,id=null,version=0){
  assertScope();draft=JSON.parse(JSON.stringify(input));editing=id;expectedVersion=version;open=true;
  form.hidden=false;$('igEditorHeading').textContent=id?'Editar atividade':'Nova atividade';
  $('igType').value=draft.type;$('igTitle').value=draft.title||'';$('igSubject').value=draft.subject||'';$('igGrade').value=draft.grade||'';$('igInstructions').value=draft.instructions||'';
  renderRows();hideOutputs();notify('Rascunho temporário nesta aba. Salve para manter a atividade no seu acervo.');preserveDraft();form.scrollIntoView({block:'nearest'});
 }
 function closeEditor(){open=false;editing=null;expectedVersion=0;draft=blank();form.hidden=true;rows.replaceChildren();for(const id of ['igTitle','igSubject','igGrade','igInstructions'])$(id).value=''}
 function safe(fn){return ()=>{try{assertScope();fn()}catch(e){notify(e.message,true)}}}
 function showPreview(game){hideOutputs();preview.hidden=false;mountGame(preview,game,{preview:true});preview.scrollIntoView({block:'nearest'});notify('Prévia de professor: nenhum resultado será registrado.')}
 function makeShare(game){
  assertScope();if(game.archivedAt)throw Error('Reative a atividade antes de disponibilizar uma cópia.');
  if(!confirm('Disponibilizar uma cópia desta atividade? O link contém apenas os textos e correspondências do jogo. Não inclua dados pessoais. Quem receber o link poderá encaminhá-lo; cópias já compartilhadas não podem ser revogadas.'))return;
  hideOutputs();$('igShareHeading').textContent='Cópia portátil de teste (não revogável)';const url=new URL('../../interactive-games/',location.href);url.hash=shareFragment(game).slice(1);
  $('igShareLink').value=url.href;$('igOpenStudent').href=url.href;share.hidden=false;notify('Cópia de teste pronta. Compartilhe somente com o público autorizado.');share.scrollIntoView({block:'nearest'});
 }
 function setBusy(active){busy=active;const disabled=active||!cloudReady;$('igSync').disabled=disabled;$('igResolve').disabled=disabled;$('igListPublications').disabled=disabled;$('igMorePublications').disabled=disabled;for(const b of list.querySelectorAll('[data-ig-cloud]'))b.disabled=disabled}
 async function checkCloud(){if(checking)return;checking=true;$('igCheckCloud').disabled=true;try{cloudReady=await gamesReady();if(current())$('igCloudStatus').textContent=cloudReady?'Nuvem disponível':'Nuvem indisponível. Acervo local e backup disponíveis.'}finally{checking=false;$('igCheckCloud').disabled=false;setBusy(busy)}}
 $('igCheckCloud').onclick=()=>void checkCloud();
 function context(){assertScope();const scope=key,org=scopeIdentity.organizationId,store=vault;return {store,active:()=>current()&&key===scope,request:(action,payload)=>gamesRequest(action,{authorize,organizationId:org,payload})}}
 async function execute(fn){if(busy||!cloudReady)return;let c;try{c=context();setBusy(true);await fn(c)}catch(e){if(c?.active())notify(e.message,true)}finally{setBusy(false)}}
 async function sync(c,options={}){$('igCloudStatus').textContent='Sincronizando…';try{const result=await synchronizeGames(c.store,c.request,c.active,options);if(c.active()){renderList();$('igResolve').hidden=true;$('igCloudStatus').textContent='Nuvem v'+result.revision+' · '+result.records.length+' jogo(s)';}return result}catch(e){if(c.active()){$('igCloudStatus').textContent='Não sincronizado';$('igResolve').hidden=!e.message.startsWith('Conflito no jogo');}throw e}}
 function publicationLink(token){const url=new URL('../../interactive-games/',location.href);url.hash='p='+token;return url.href}
 async function publish(c,game,days){
  if(game.archivedAt)throw Error('Reative o jogo antes de publicar.');
  const result=await sync(c);if(!c.active())return;
  const updated=result.records.find(x=>x.id===game.id);
  if(!updated||updated.archivedAt||updated.version!==game.version)throw Error('Jogo atualizado. Confira a versão antes de publicar.');
  if(!pending||pending.key!==c.store.key||pending.id!==game.id||pending.version!==game.version||pending.days!==days)pending={key:c.store.key,id:game.id,version:game.version,days,token:freshPublication()};
  const token=pending.token;const published=await c.request('publish',{id:game.id,version:game.version,days,token});
  if(!c.active())return;pending=null;try{localStorage.setItem(c.store.key+':games-publication:'+published.id,token)}catch{/* link still displayed; revocation works on all devices. */}
  hideOutputs();$('igShareHeading').textContent='Link revogável · válido até '+new Date(published.expiresAt).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'});const link=publicationLink(token);
  $('igShareLink').value=link;$('igOpenStudent').href=link;share.hidden=false;$('igClassroom').hidden=false;notify('Link publicado. Compartilhe somente com o público autorizado.');share.scrollIntoView({block:'nearest'});
 }
 async function listPublications(c,more=false){
  const result=await c.request('list',{cursor:more?cursor:null});if(!c.active())return;
  pubs=more?[...pubs,...result.publications]:result.publications;cursor=result.cursor;
  $('igPublications').open=true;renderPublications();
 }
 function renderPublications(){
  const box=$('igPublicationList');box.replaceChildren();$('igMorePublications').hidden=!cursor;
  if(!pubs.length)box.append(make('p','Nenhuma publicação nesta página.','ig-muted'));
  for(const p of pubs){const row=make('div',undefined,'ig-list-row'),info=make('div',undefined,'ig-list-info');
   info.append(make('strong',p.title),make('p','v'+p.version+' · '+({active:'Ativo',revoked:'Revogado',expired:'Expirado'}[p.status]||'Indisponível')+' · até '+new Date(p.expiresAt).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'}),'ig-muted'));
   row.append(info);let privateToken;try{privateToken=localStorage.getItem(key+':games-publication:'+p.id)}catch{}if(p.status==='active'&&/^[a-f0-9]{64}$/.test(privateToken||''))row.append(button('Recuperar link',()=>{hideOutputs();$('igShareHeading').textContent='Link revogável';$('igShareLink').value=publicationLink(privateToken);$('igOpenStudent').href=publicationLink(privateToken);share.hidden=false;$('igClassroom').hidden=false;share.scrollIntoView({block:'nearest'})}));if(p.status==='active')row.append(button('Revogar link',()=>{if(confirm('Revogar este link? Novos acessos serão bloqueados; cópias já carregadas não podem ser recolhidas.'))void execute(async c=>{await c.request('revoke',{id:p.id});if(c.active()){hideOutputs();await listPublications(c);notify('Link revogado. Histórico preservado.')}})}));
   box.append(row);
  }
 }
 $('igSync').onclick=()=>void execute(async c=>{await sync(c);if(c.active())notify('Jogos sincronizados sem alterar quizzes ou questões.')});
 $('igResolve').onclick=()=>{if(confirm('Manter as versões da nuvem e acrescentar as versões locais conflitantes como novos jogos? Nenhuma delas será apagada.'))void execute(async c=>{await sync(c,{copyConflicts:true});if(c.active())notify('Versões preservadas como cópias independentes.')})};
 $('igListPublications').onclick=()=>void execute(c=>listPublications(c));
 $('igMorePublications').onclick=()=>void execute(c=>listPublications(c,true));
 function renderList(){
  list.replaceChildren();if(!current())return;
  shownGames=readGames(vault);
  const filter=$('igFilter').value;
  const filtered=filterRecords(shownGames.map(g=>projectRecord('game',g)),{state:filter,query:$('igSearch').value,sort:$('igSort').value}).map(x=>shownGames.find(g=>g.id===x.id));
  $('igCount').textContent=shownGames.filter(g=>!g.archivedAt).length+' ativa(s) · '+shownGames.filter(g=>g.archivedAt).length+' arquivada(s)';
  if(!filtered.length){list.append(make('p','Nenhuma atividade nesta seleção. Crie um jogo ou experimente o exemplo.','ig-muted'));return}
  for(const game of filtered){
   const row=make('div',undefined,'ig-list-row'),info=make('div',undefined,'ig-list-info'),title=make('strong',game.title),stamp=new Date(game.updatedAt).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'});
   row.dataset.studioRecord=game.id;info.append(title,make('p',[TYPES[game.type],game.subject||'Sem disciplina',game.grade||'Sem série',game.entries.length+' item(ns)','v'+game.version,stamp].join(' · '),'ig-muted'));
   const actions=make('div',undefined,'ig-actions');
   if(!game.archivedAt){
    const publishButton=button('Publicar link',()=>{const days=Number($('igDays').value);if(confirm('Publicar o jogo por '+days+' dia(s)? O link pode ser encaminhado; não inclua informações pessoais.'))void execute(c=>publish(c,game,days))});publishButton.dataset.igCloud='';publishButton.disabled=busy||!cloudReady;actions.append(button('Editar',safe(()=>showEditor(game,game.id,game.version))),button('Prévia',safe(()=>showPreview(game))),publishButton,button('Gerar link de teste',safe(()=>makeShare(game))),button('Pacote offline',safe(()=>{if(downloadOffline('game',game))notify('Pacote offline preparado.')})));
   }
   actions.append(button('Duplicar',safe(()=>{const copy=copyActivity(vault,game.id);renderList();notify('Cópia criada: '+copy.title)})),button(game.archivedAt?'Reativar':'Arquivar',safe(()=>{setArchived(vault,game.id,!game.archivedAt,{version:game.version});renderList();hideOutputs();notify(game.archivedAt?'Atividade reativada.':'Atividade arquivada; histórico preservado. Cópias previamente compartilhadas permanecem válidas.')})));
   row.append(info,actions);list.append(row);
  }
 }
 $('igNew').onclick=safe(()=>showEditor(blank()));
 $('igExample').onclick=safe(()=>showEditor(DEMO));
 $('igFilter').onchange=safe(renderList);$('igSearch').oninput=safe(renderList);$('igSort').onchange=safe(renderList);
 $('igAddRow').onclick=safe(()=>{collect();if(draft.entries.length>=($('igType').value==='classification'?20:12))return notify('Limite de itens atingido.',true);draft.entries.push({left:'',right:''});renderRows();preserveDraft()});
 $('igType').onchange=safe(()=>{collect();renderRows();preserveDraft()});
 form.addEventListener('input',()=>preserveDraft());
 form.addEventListener('submit',e=>{e.preventDefault();safe(()=>{const record=saveGame(vault,collect(),{id:editing||undefined,expectedVersion});clearDraft();closeEditor();renderList();hideOutputs();notify('Atividade salva no acervo privado: '+record.title)})()});
 $('igCancel').onclick=safe(()=>{clearDraft();closeEditor();hideOutputs();notify('Editor fechado. Atividades salvas permanecem intactas.')});
 $('igPreview').onclick=safe(()=>showPreview(normalizeActivity(collect())));
 $('igClassroom').onclick=()=>{if(!current())return;const k=key;shareClassroomResource({url:$('igShareLink').value,organizationId:scopeIdentity.organizationId,current:()=>current()&&key===k,onStatus:notify})};
 $('igCopyLink').onclick=async()=>{if(!current()||!$('igShareLink').value)return;try{await navigator.clipboard.writeText($('igShareLink').value);notify('Link copiado.')}catch{$('igShareLink').focus();$('igShareLink').select();notify('Selecione e copie o link.')}};
 $('igBackup').onclick=safe(()=>{const snapshot={format:'anna-eduplay-games-backup-v1',interactiveGames:readGames(vault)};const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='anna-eduplay-jogos-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);notify('Backup de jogos preparado. Guarde em local institucional.')});
 $('igRestore').onchange=async e=>{const file=e.target.files?.[0],id=epoch;try{assertScope();if(!file)return;if(file.size>2*1024*1024)throw Error('Arquivo acima de 2 MB.');const data=JSON.parse(await file.text());if(id!==epoch||!current())throw Error('A organização mudou; nenhuma importação realizada.');const count=importGames(vault,data);renderList();notify(count+' atividade(s) acrescentada(s); registros existentes preservados.')}catch(err){notify(err.message,true)}finally{e.target.value=''}};
 window.addEventListener('storage',e=>{if(current()&&e.key===key){try{renderList();notify('Acervo atualizado em outra aba. A versão da atividade será conferida ao salvar.')}catch(err){notify(err.message,true)}}});
 function setScope(identity,choices){
  preserveDraft();epoch++;closeEditor();hideOutputs();list.replaceChildren();notify('');$('igCloudStatus').textContent='';$('igPublicationList').replaceChildren();$('igMorePublications').hidden=true;vault=null;key='';scopeIdentity=null;root.hidden=true;
  if(!actorAllowed(identity,choices))return;
  try{vault=window.AnnaScopedLibrary.open(localStorage,identity.userId,identity.organizationId);scopeIdentity=identity;key=vault.key;if(lastKey!==key){pubs=[];cursor=null;pending=null;lastKey=key;$('igResolve').hidden=true}root.hidden=false;renderList();if(pubs.length)renderPublications();$('igCloudStatus').textContent=cloudReady?(vault.read().gamesCloudRevision!==undefined?'Última nuvem v'+vault.read().gamesCloudRevision:'Nuvem disponível'):'Verificando disponibilidade…';setBusy(busy);if(!cloudReady)void checkCloud();
   const stored=JSON.parse(sessionStorage.getItem(draftKey())||'null');if(stored?.draft&&Object.hasOwn(TYPES,stored.draft.type)&&Array.isArray(stored.draft.entries)&&stored.draft.entries.length<=20){showEditor(stored.draft,stored.editing,stored.expectedVersion)}
  }catch(err){root.hidden=false;notify(err.message,true)}
 }
 function receiveAIDraft(data,expected){assertScope();if(expected?.userId!==scopeIdentity?.userId||expected?.organizationId!==scopeIdentity?.organizationId)throw Error('Organização alterada.');if(open||sessionStorage.getItem(key+':interactive-draft'))throw Error('Há um rascunho deste formato. Conclua-o antes de receber outro.');showEditor(normalizeActivity(data));}
 return {setScope,receiveAIDraft};
}
