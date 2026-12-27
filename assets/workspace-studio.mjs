import {FORMATS,readCatalog,filterRecords,dateBR} from './workspace-catalog.mjs?v=16';
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const panels=['studioCatalog','studioReports','studioAI','studioBackup','studioPrep','gamelab','interactiveGames','cardScan','missionLab','interactiveLessons','studyLab'];
const PAGE_SIZE=12;
export function initWorkspace({onPanel=()=>{}}={}){
 let identity=null,choices=[],selected='all',page=0,scopeKey='',queued=false;
 const nav=$('studioNavigator'),list=$('catalogRows'),catalog=$('studioCatalog'),controls=[...nav.querySelectorAll('[data-workspace-target]')];
 function authorized(panel){return panel==='all'||panel==='studioCatalog'||panel==='gamelab'||!$(panel)?.hidden}
 function apply(){
  for(const id of panels)$(id).classList.toggle('studio-focus-hidden',['studioCatalog','studioReports','studioAI','studioBackup','studioPrep'].includes(id)?(!identity||selected!==id):selected!=='all'&&selected!==id);
  for(const b of controls){b.hidden=!authorized(b.dataset.workspaceTarget);b.setAttribute('aria-pressed',String(selected===b.dataset.workspaceTarget))}
  for(const option of $('catalogKind').options){const f=FORMATS[option.value];option.hidden=!!f&&!authorized(f.section);option.disabled=option.hidden}
  if($('catalogKind').selectedOptions[0]?.disabled)$('catalogKind').value='all';
 }
 function show(target,{scroll=true}={}){
  if(!identity||!['all',...panels].includes(target)||!authorized(target))return false;
  selected=target;apply();onPanel(target);
  if(target==='studioCatalog'){page=0;render()}
  if(scroll)$(target==='all'?'studioDashboard':target).scrollIntoView({block:'start',behavior:'instant'});
  return true;
 }
 function event(el,type){el.dispatchEvent(new Event(type,{bubbles:true}))}
 function openRecord(row){
  if(!identity)return false;
  // Re-read the currently authorized catalog so stale selections cannot open another scope.
  try{row=readCatalog({identity,choices,open:(user,org)=>window.AnnaScopedLibrary.open(localStorage,user,org)}).records.find(x=>x.id===row.id&&x.kind===row.kind&&Boolean(x.archivedAt)===Boolean(row.archivedAt));}catch{return false}
  if(!row)return false;const f=FORMATS[row.kind];if(!f||!show(f.section,{scroll:false}))return false;
  const state=$(f.state),search=$(f.search);
  if(row.kind==='quiz'){$('quizSubjectFilter').value='';event($('quizSubjectFilter'),'change')}
  state.value=row.archivedAt?'archived':'active';event(state,'change');
  search.value=row.title;event(search,'input');
  const found=[...$(f.list).children].find(e=>e.dataset.studioRecord===row.id);
  const target=found||$(f.section);target.scrollIntoView({block:'start',behavior:'instant'});
  if(found){found.tabIndex=-1;found.focus({preventScroll:true})}return Boolean(found);
 }
 function render(){
  list.replaceChildren();$('catalogMessage').textContent='';
  if(!identity||selected!=='studioCatalog')return;
  let data;
  try{data=readCatalog({identity,choices,open:(user,org)=>window.AnnaScopedLibrary.open(localStorage,user,org)})}
  catch{$('catalogMessage').textContent='Acervo indisponível; nenhum dado foi alterado.';return}
  if(data.unavailable.length)$('catalogMessage').textContent='Não foi possível consultar: '+data.unavailable.join(', ')+'. Preserve o backup original.';
  const visible=filterRecords(data.records,{query:$('catalogQuery').value,kind:$('catalogKind').value,state:$('catalogState').value,sort:$('catalogSort').value});
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/PAGE_SIZE)-1));
  $('catalogCount').textContent=visible.length+' de '+data.records.length+' atividade(s) · '+data.records.filter(x=>!x.archivedAt).length+' ativa(s)';
  $('catalogPage').textContent=visible.length?'Página '+(page+1)+' de '+Math.ceil(visible.length/PAGE_SIZE):'Sem resultados';
  $('catalogPrev').disabled=page===0;$('catalogNext').disabled=(page+1)*PAGE_SIZE>=visible.length;
  if(!visible.length){list.append(make('p','Nenhuma atividade corresponde aos filtros. Use os atalhos acima para criar ou recuperar conteúdos.','muted'));return}
  for(const row of visible.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)){
   const item=make('article',undefined,'studio-catalog-row'),info=make('div'),title=make('strong',row.title),meta=make('p',[FORMATS[row.kind].label,row.subject||'Sem disciplina',row.grade||'Sem turma',row.archivedAt?'Arquivada':'Ativa','v'+row.version,dateBR(row.updatedAt)].join(' · '),'muted');
   info.append(title,meta);if(row.tags.length)info.append(make('p',row.tags.join(' · '),'muted'));
   const open=make('button','Abrir no acervo','btn secondary');open.type='button';open.setAttribute('aria-label','Abrir '+row.title+' no acervo');open.onclick=()=>openRecord(row);item.append(info,open);list.append(item);
  }
 }
 function schedule(){
  if(queued||!identity||selected!=='studioCatalog')return;queued=true;queueMicrotask(()=>{queued=false;render()})
 }
 for(const b of controls)b.onclick=()=>show(b.dataset.workspaceTarget);
 for(const id of ['catalogQuery','catalogKind','catalogState','catalogSort'])$(id).addEventListener(id==='catalogQuery'?'input':'change',()=>{page=0;render()});
 $('catalogPrev').onclick=()=>{page--;render()};$('catalogNext').onclick=()=>{page++;render()};$('catalogRefresh').onclick=render;
 // Every existing management panel stays mounted. Focus mode hides only via CSS.
 // Observers update the metadata projection after local changes, not from other accounts.
 const observer=new MutationObserver(schedule);
 for(const f of Object.values(FORMATS))observer.observe($(f.list),{childList:true});
 window.addEventListener('storage',e=>{if(identity&&e.key===scopeKey)schedule()});
 document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#"]');if(!link||!identity)return;
  const target=link.getAttribute('href').slice(1),panel=target==='studioLibrary'?'gamelab':target;
  if(panels.includes(panel)&&authorized(panel)){e.preventDefault();show(panel)}
  else if(target==='studioDashboard'){e.preventDefault();$('studioDashboard').scrollIntoView({block:'start',behavior:'instant'})}
 });
 // Browser history and existing deep links must continue to work.
 window.addEventListener('hashchange',()=>{if(identity&&panels.includes(location.hash.slice(1)))show(location.hash.slice(1),{scroll:true})});
 function setScope(id,newChoices){
  const key=id?window.AnnaScopedLibrary.scopeKey(id.userId,id.organizationId):'';
  if(!id){identity=null;choices=[];list.replaceChildren();$('catalogMessage').textContent='';$('catalogCount').textContent='';$('catalogPage').textContent='';nav.hidden=true;apply();onPanel(null);return}
  identity=id;choices=newChoices;
  if(key!==scopeKey){
   list.replaceChildren();$('catalogMessage').textContent='';$('catalogCount').textContent='';$('catalogPage').textContent='';
   page=0;selected='all';$('catalogQuery').value='';$('catalogKind').value='all';$('catalogState').value='active';$('catalogSort').value='updated';
   for(const f of Object.values(FORMATS))if(f.search!=='searchQuizzes'){const search=$(f.search),sort=$(f.search.replace('Search','Sort'));search.value='';if(sort)sort.value='updated';if(!$(f.section).hidden)event(search,'input')}
  }
  scopeKey=key;nav.hidden=false;apply();if(!authorized(selected))show('all',{scroll:false});if(selected==='studioCatalog')render();onPanel(selected);
 }
 return {setScope,show,openRecord};
}
