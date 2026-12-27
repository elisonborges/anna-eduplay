import {actorAllowed} from './interactive-games.mjs?v=8';
import {AI_DRAFT_VERSION,draftRequest,buildDraftPrompt,parseAIDraft,normalizeAIDraft} from './ai-draft-format.mjs?v=18';
const API='https://anna-virtual-teste.elisonborg.workers.dev/gamelab/ai';
const $=id=>document.getElementById(id),make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const fields=['aiKind','aiTopic','aiSubject','aiGrade','aiObjective','aiLevel','aiCount','aiGameType'];
export function initAIStudio({authorize,transfer,fetcher=fetch}){
 let identity=null,choices=[],key='',epoch=0,busy=false,draft=null,active=false,reviewedSpec=null;
 const panel=$('studioAI');
 const spec=()=>draftRequest({kind:$('aiKind').value,topic:$('aiTopic').value,subject:$('aiSubject').value,grade:$('aiGrade').value,objective:$('aiObjective').value,level:$('aiLevel').value,count:Number($('aiCount').value),gameType:$('aiGameType').value});
 const allowed=()=>actorAllowed(identity,choices);
 const msg=text=>$('aiNotice').textContent=text;
 function buttons(){
  for(const id of fields)$(id).disabled=busy;
  $('aiConsent').disabled=busy;$('aiGenerate').disabled=busy||!allowed()||!$('aiConsent').checked;$('aiCopyPrompt').disabled=busy||!allowed();$('aiValidate').disabled=busy||!allowed();$('aiJSON').disabled=busy;
  $('aiReviewed').disabled=busy||!draft||!allowed();$('aiToEditor').disabled=busy||!draft||!$('aiReviewed').checked||!allowed();
  $('aiGameType').closest('label').hidden=$('aiKind').value!=='game';
 }
 function invalidate({clear=false}={}){
  draft=null;reviewedSpec=null;$('aiReviewed').checked=false;$('aiPreview').replaceChildren();$('aiPreview').hidden=true;
  if(clear){$('aiJSON').value='';$('aiPrompt').value='';$('aiSource').textContent='';}
  buttons();
 }
 function renderReview(data,request,source){
  draft=data;reviewedSpec=JSON.stringify(request);$('aiJSON').value=JSON.stringify(data,null,2);$('aiReviewed').checked=false;$('aiSource').textContent=source;
  const box=$('aiPreview');box.replaceChildren();box.hidden=false;box.append(make('h3',data.title),make('p',[data.subject,data.grade,data.objective||data.instructions].filter(Boolean).join(' · '),'muted'));
  if(data.questions)for(const [i,q] of data.questions.entries()){const item=make('article',undefined,'ai-review-item');item.append(make('strong',(i+1)+'. '+q.prompt));const ol=make('ol');q.options.forEach((x,j)=>ol.append(make('li',x+(j===q.correct?' — resposta sugerida':''))));item.append(ol);box.append(item)}
  else if(data.entries)for(const [i,q] of data.entries.entries())box.append(make('p',(i+1)+'. '+q.left+' → '+q.right,'ai-review-item'));
  else if(data.steps)for(const [i,q] of data.steps.entries()){const item=make('article',undefined,'ai-review-item');item.append(make('strong',(i+1)+'. '+q.title),make('p',q.instructions));if(q.example)item.append(make('p','Exemplo: '+q.example));if(q.items){const ul=make('ul');q.items.forEach(x=>ul.append(make('li',x)));item.append(ul)}box.append(item)}
  else if(data.cards)for(const [i,q] of data.cards.entries()){const item=make('article',undefined,'ai-review-item');item.append(make('strong',(i+1)+'. '+q.prompt),make('p','Resposta sugerida: '+q.answer));if(q.explanation)item.append(make('p',q.explanation));box.append(item)}
  buttons();
 }
 for(const id of fields)$(id).addEventListener('input',()=>{invalidate();msg('Dados da atividade alterados. Gere ou valide novamente antes de revisar.')});
 $('aiJSON').addEventListener('input',()=>{invalidate();msg('JSON editado. Valide novamente antes de enviar ao editor.')});
 $('aiConsent').onchange=buttons;$('aiReviewed').onchange=buttons;
 $('aiCopyPrompt').onclick=async()=>{
  if(!allowed())return;
  try{const request=spec(),prompt=buildDraftPrompt(request);$('aiPrompt').value=prompt;$('aiPromptSection').open=true;
   try{await navigator.clipboard.writeText(prompt);msg('Instrução copiada. Use uma IA autorizada e cole somente o JSON de resposta.')}catch{msg('Instrução preparada. Selecione e copie o texto manualmente.')}
  }catch(e){msg(e.message)}
 };
 $('aiValidate').onclick=()=>{
  if(!allowed()||busy)return;
  try{const request=spec(),data=parseAIDraft($('aiJSON').value,request);renderReview(data,request,'JSON fornecido pelo professor · autoria/IA externa não verificada');msg('Formato válido. Confira todo o material e o gabarito antes de aprovar.')}
  catch(e){invalidate();msg(e.message)}
 };
 $('aiGenerate').onclick=async()=>{
  if(!allowed()||busy||!$('aiConsent').checked)return;
  let request;try{request=spec()}catch(e){msg(e.message);return}
  const scope=key,fence=epoch,org=identity.organizationId;
  invalidate({clear:true});busy=true;buttons();msg('Consultando a cota de IA existente. Não feche a página.');
  try{
   const auth=await authorize(org);
   if(!allowed()||key!==scope||epoch!==fence||auth.organizationId!==org)throw Error('Organização ou sessão alterada.');
   const response=await fetcher(API+'/draft',{method:'POST',headers:{Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},body:JSON.stringify({organizationId:org,draft:request,consent:true}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(23000)});
   const result=await response.json();
   if(!allowed()||scope!==key||fence!==epoch)return;
   if(!response.ok)throw Error(result.error||'IA indisponível.');
   if(result.format!==AI_DRAFT_VERSION||result.kind!==request.kind||result.reviewRequired!==true)throw Error('Resposta incompatível.');
   const data=normalizeAIDraft(result.draft,request);
   renderReview(data,request,'AnnA Virtual · rascunho gerado por IA, revisão obrigatória');
   msg('Rascunho gerado. Revise todo o conteúdo e marque a confirmação. Nada publicado.');
  }catch(e){if(allowed()&&scope===key&&fence===epoch){invalidate();msg((e.message||'IA indisponível')+' A instrução manual continua disponível.');}}
  finally{if(fence===epoch)busy=false;buttons()}
 };
 $('aiToEditor').onclick=()=>{
  if(!allowed()||busy||!draft||!$('aiReviewed').checked)return;
  try{const request=spec();if(reviewedSpec!==JSON.stringify(request))throw Error('Dados alterados. Valide outra vez.');
   // Recheck current text, source metadata and review; only the existing editor may save.
   const validated=parseAIDraft($('aiJSON').value,request);
   if(JSON.stringify(validated)!==JSON.stringify(draft))throw Error('JSON alterado: valide e revise novamente.');
   transfer(request.kind,validated,identity);invalidate({clear:true});msg('Rascunho enviado ao editor. Revise e use Salvar apenas quando estiver pronto.');
  }catch(e){msg(e.message)}
 };
 function setScope(i,c){
  if(!actorAllowed(i,c)){identity=null;choices=[];panel.hidden=true;invalidate({clear:true});$('aiConsent').checked=false;buttons();return}
  const next=window.AnnaScopedLibrary.scopeKey(i.userId,i.organizationId);
  if(next!==key){epoch++;key=next;busy=false;invalidate({clear:true});for(const id of ['aiTopic','aiSubject','aiGrade','aiObjective'])$(id).value='';$('aiKind').value='quiz';$('aiCount').value='3';$('aiLevel').value='medium';$('aiGameType').value='association';$('aiConsent').checked=false;msg('Use somente tema e objetivos genéricos, sem dados de estudantes.')}
  identity=i;choices=c;panel.hidden=false;buttons();
 }
 return {setScope,show(value){active=!!value;buttons()}};
}
