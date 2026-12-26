import {normalizeStudy,progressFor,brazilDay,dayLabel,dueCards,rateCard,studyStats} from './study-engine.mjs?v=12';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const btn=(label,fn,secondary=false)=>{const b=el('button',label,'ig-button'+(secondary?' ig-secondary':''));b.type='button';b.onclick=fn;return b};
export function mountStudy(root,input,{saved,onProgress=()=>{},verify=async()=>true,preview=false,today=brazilDay}={}){
 const study=normalizeStudy(input);let progress=progressFor(study,saved),queue=[],position=0,mode='home',busy=false,disposed=false,generation=0;
 const heading=el('h2',study.title),meta=el('p',[study.subject,study.grade,study.cards.length+' cartões'].filter(Boolean).join(' · '),'ig-muted'),objective=el('p',study.objective,'ig-instructions'),stats=el('div',undefined,'sl-stats'),actions=el('div',undefined,'ig-actions'),body=el('div',undefined,'sl-study-card'),message=el('p','','ig-status');
 message.setAttribute('role','status');root.replaceChildren(heading,meta,objective,stats,actions,message,body);
 function update(){
  const s=studyStats(study,progress,today());stats.replaceChildren();for(const [n,label] of [[s.due,'Para revisar hoje'],[s.studied+'/'+s.total,'Já estudados'],[s.mastered,'Em revisão consolidada'],[s.next?dayLabel(s.next):'—','Próxima data agendada']]){const card=el('div',undefined,'sl-stat');card.append(el('strong',String(n)),el('span',label));stats.append(card)}
  const status=el('p',s.attempts?s.recalled+' lembrança(s) / '+s.attempts+' revisão(ões) registradas neste navegador.':'Nenhuma revisão registrada.','ig-muted');stats.append(status);
 }
 async function attempt(fn){
  if(busy||disposed)return;busy=true;const epoch=generation;message.textContent='Conferindo acesso…';message.classList.remove('ig-error');
  try{await verify();if(disposed||epoch!==generation)return;fn();render();const h=body.querySelector("h3");if(h){h.tabIndex=-1;h.focus()}}catch(e){if(!disposed){message.textContent=e.message;message.classList.add('ig-error')}}finally{busy=false}
 }
 function commit(next){if(!preview)onProgress(next);progress=next}
 function start(newMode){void attempt(()=>{mode=newMode;queue=newMode==='review'?dueCards(study,progress,today()):study.cards.map((_,i)=>i);position=0})}
 function render(){
  const epoch=++generation;update();actions.replaceChildren();body.replaceChildren();message.textContent='';message.classList.remove('ig-error');body.hidden=false;
  const due=dueCards(study,progress,today()),review=btn('Revisar cartões de hoje',()=>start('review')),free=btn('Praticar todos (sem alterar agenda)',()=>start('practice'),true);review.disabled=due.length===0;
  if(mode==='home'||position>=queue.length){
   if(mode!=='home'){body.append(el('h3',mode==='review'?'Sessão de revisão concluída!':'Prática concluída!'),el('p',mode==='practice'?'A agenda de revisão foi preservada.':due.length?'Há cartões para revisar novamente hoje.':'Os cartões desta sessão estão agendados para datas futuras.','ig-muted'))}
   else body.append(el('h3',due.length?'Pronto para estudar?':'Revisão de hoje em dia'),el('p','Revisões bem-sucedidas aumentam o intervalo: 1, 3, 7, 14 e 30 dias. Dúvidas retornam para hoje.','ig-muted'));
   actions.append(review,free,btn('Reiniciar progresso local',()=>{if(confirm('Apagar somente o progresso deste baralho neste navegador?'))void attempt(()=>{commit(progressFor(study,null));mode='home';queue=[];position=0})},true));return;
  }
  actions.append(btn('Voltar ao resumo',()=>void attempt(()=>{mode='home';queue=[];position=0}),true));
  const index=queue[position],card=study.cards[index],item=el('h3',card.prompt),tag=el('p',(mode==='review'?'Revisão de hoje':'Prática livre')+' · '+(position+1)+' / '+queue.length,'ig-progress');item.tabIndex=-1;body.append(tag,item);
  function rated(recalled){
   if(epoch!==generation||busy)return;void attempt(()=>{if(mode==='review'){const day=today();commit(rateCard(study,progress,index,recalled,day))}position++})
  }
  const reveal=el('div',undefined,'sl-answer'),buttons=el('div',undefined,'ig-actions');
  function feedback(correct,answer){reveal.replaceChildren(el('strong',correct===null?'Resposta':correct?'Resposta correta!':'Vamos revisar.'),el('p',answer,'sl-answer-text'));if(card.explanation)reveal.append(el('p',card.explanation,'ig-muted'));body.append(reveal)}
  if(card.type==='flash'){
   body.append(el('p','Tente lembrar antes de revelar.','ig-muted'));
   const show=btn('Revelar resposta',()=>{if(epoch!==generation)return;show.disabled=true;feedback(null,card.answer);buttons.replaceChildren(btn('Preciso revisar',()=>rated(false),true),btn('Lembrei',()=>rated(true)));body.append(buttons);buttons.querySelector("button")?.focus()});
   body.append(show);
  }else{
   const options=el('div',undefined,'sl-choice-grid');let selected=null;
   card.options.forEach((option,i)=>options.append(btn('ABCD'[i]+'. '+option,()=>{if(selected!==null||epoch!==generation)return;selected=i;for(const b of options.querySelectorAll('button'))b.disabled=true;feedback(i===card.correct,card.options[card.correct]);buttons.append(btn('Registrar e avançar',()=>rated(selected===card.correct)));body.append(buttons);buttons.querySelector("button")?.focus()},true)));body.append(options);
  }
 }
 render();return {getProgress:()=>structuredClone(progress),dispose(){disposed=true;generation++;root.replaceChildren()}};
}
