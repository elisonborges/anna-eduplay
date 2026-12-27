import {recommendations,segments,matchingActivities,GOALS,RESOURCES,MODES,DURATIONS} from './lesson-prep.mjs?v=20';
import {readCatalog} from './workspace-catalog.mjs?v=16';
const $=id=>document.getElementById(id);
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node}
export function initLessonPrep({showPanel,openRecord}){
 let identity=null,choices=[],active=false,options=[],selected='',currentRows=[];
 const panel=$('studioPrep'),notice=$('prepNotice'),steps=$('prepSteps'),activity=$('prepActivity');
 const fields=['prepGoal','prepResource','prepMode','prepMinutes','prepUnits'];
 function fill(id,values){$(id).replaceChildren(...Object.entries(values).map(([k,v])=>new Option(v,k)))}
 fill('prepGoal',GOALS);fill('prepResource',RESOURCES);fill('prepMode',MODES);fill('prepMinutes',Object.fromEntries(DURATIONS.map(x=>[x,x+' min'])));
 function params(){return {goal:$('prepGoal').value,resource:$('prepResource').value,mode:$('prepMode').value,minutes:Number($('prepMinutes').value),units:Number($('prepUnits').value)}}
 function currentOption(){return options.find(x=>x.id===selected)}
 function clear(){options=[];selected='';currentRows=[];$('prepResults').hidden=true;$('prepOption').replaceChildren();$('prepTimeline').replaceChildren();steps.replaceChildren();activity.replaceChildren();$('prepAction').hidden=true;$('prepLink').hidden=true;$('prepClassroom').hidden=true;notice.textContent=''}
 function listRecords(preserve=false){
  const opt=currentOption();currentRows=[];const previous=preserve?activity.value:'';activity.replaceChildren(new Option('Escolha uma atividade salva',''));
  if(!opt?.kind){$('prepLibrary').hidden=true;return}
  $('prepLibrary').hidden=false;
  try{const catalog=readCatalog({identity,choices,open:(u,o)=>window.AnnaScopedLibrary.open(localStorage,u,o)});currentRows=matchingActivities(catalog.records,opt,$('prepSearch').value);
    for(const row of currentRows)activity.append(new Option([row.title,row.subject,row.grade].filter(Boolean).join(' · '),row.id));
    if(currentRows.some(x=>x.id===previous))activity.value=previous;
    $('prepActivityCount').textContent=catalog.unavailable.length?'Alguns acervos estão indisponíveis. Confira no ambiente original.':currentRows.length+' atividade(s) ativa(s) neste formato.';
  }catch{$('prepActivityCount').textContent='Acervo indisponível. Abra o ambiente para conferir.'}
  $('prepAction').textContent=activity.value?'Localizar no acervo':'Abrir ambiente de autoria';
  $('prepAction').hidden=false;
 }
 function drawOption(){
  const opt=currentOption();if(!opt)return;
  $('prepWhy').textContent=opt.why;
  $('prepTimeline').replaceChildren(...segments(params().minutes).map(x=>el('span',x.label+' · '+x.minutes+' min','prep-time')));
  steps.replaceChildren();[[ 'Antes da aula',opt.prepare],['Durante a aula',opt.deliver],['Depois da aula',opt.review]].forEach(([title,detail],i)=>{
   const item=el('label',undefined,'prep-step'),check=el('input'),content=el('span');check.type='checkbox';check.setAttribute('aria-label','Marcar '+title+' conferido');content.append(el('strong',title),el('span',detail));item.append(check,content);steps.append(item)
  });
  $('prepProgress').textContent='0 de 3 etapas conferidas';
  $('prepLink').hidden=!opt.route;if(opt.route){$('prepLink').href=opt.route;$('prepLink').textContent=opt.id==='card'?'Abrir CardScan':opt.id==='live'?'Abrir EduPlay Live':opt.id==='stop'?'Abrir Stop online':opt.id==='lan'?'Instruções de Stop LAN':'Abrir Modo offline'}
  $('prepClassroom').hidden=!opt.classroom;
  $('prepSearch').value='';$('prepAction').hidden=!opt.kind;listRecords();
 }
 function generate(){
  if(!identity||!active)return;clear();
  try{options=recommendations(params(),identity,choices);
   if(!options.length){notice.textContent='Não há modalidade liberada para esta configuração. Confira a organização, os dispositivos e os limites, ou escolha outro recurso. Nenhuma permissão será ampliada.';return}
   selected=options[0].id;$('prepResults').hidden=false;
   $('prepOption').replaceChildren(...options.map((o,i)=>new Option(o.label+(i===0?' · sugerido':''),o.id)));
   $('prepOption').value=selected;
   notice.textContent=options.length+' opção(ões) compatível(is) com o cenário. Sugestões de planejamento, não garantia de capacidade física.';
   drawOption();
  }catch(e){notice.textContent=e.message}
 }
 for(const id of fields)$(id).addEventListener('change',generate);
 $('prepGenerate').onclick=generate;
 $('prepOption').onchange=()=>{selected=$('prepOption').value;drawOption()};
 $('prepSearch').oninput=()=>listRecords(true);
 activity.onchange=()=>{$('prepAction').textContent=activity.value?'Localizar no acervo':'Abrir ambiente de autoria'};
 $('prepAction').onclick=()=>{if(!identity||!active)return;const o=currentOption();if(!o?.section)return;
  const id=activity.value;if(id){const prior=currentRows.find(x=>x.id===id);if(!prior||!openRecord(prior)){listRecords();notice.textContent='A atividade não está mais disponível. Confira as opções.'}}else showPanel(o.section)
 };
 steps.addEventListener('change',()=>{$('prepProgress').textContent=steps.querySelectorAll('input:checked').length+' de 3 etapas conferidas'});
 window.addEventListener('storage',e=>{if(identity&&active&&e.key===window.AnnaScopedLibrary.scopeKey(identity.userId,identity.organizationId))listRecords(true)});
 return {setScope(id,list){identity=id;choices=list;clear();panel.hidden=!id;for(const [field,value] of Object.entries({prepGoal:'review',prepResource:'online',prepMode:'individual',prepMinutes:'40',prepUnits:'30',prepSearch:''}))$(field).value=value;$('prepScope').textContent=id?'Organização: '+(list.find(x=>x.id===id.organizationId)?.name??'Organização autorizada')+'.':'';if(id&&active)generate()},show(value){active=value;if(value&&identity){if(options.length)listRecords(true);else generate()}}};
}
