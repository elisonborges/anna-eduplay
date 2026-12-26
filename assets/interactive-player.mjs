import {newGame,choose,TYPES} from './interactive-games.mjs';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
export function mountGame(root,activity,{preview=false}={}){
 let state=newGame(activity);
 const shell=el('section','ig-play'),h=el('h2','ig-play-title',state.activity.title),meta=el('p','ig-muted',[TYPES[state.activity.type],state.activity.subject,state.activity.grade].filter(Boolean).join(' · ')),instructions=el('p','ig-instructions',state.activity.instructions),progress=el('p','ig-progress'),bar=el('progress','ig-bar'),message=el('p','ig-feedback'),board=el('div','ig-board'),controls=el('div','ig-actions'),again=el('button','ig-button ig-secondary','Refazer atividade');
 bar.max=state.pairs.length;bar.setAttribute('aria-label','Progresso da atividade');message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.setAttribute('aria-atomic','true');again.type='button';again.onclick=()=>{state=newGame(activity);render();h.focus()};h.tabIndex=-1;
 controls.append(again);shell.append(h,meta,instructions,progress,bar,message,board,controls);root.replaceChildren(shell);
 function actionButton(label,kind,id,{disabled=false,selected=false,cls='',a11y}={}){
  const b=el('button','ig-choice '+cls,label);b.type='button';b.disabled=disabled;b.dataset.igAction=kind+':'+id;b.setAttribute('aria-pressed',String(selected));if(a11y)b.setAttribute('aria-label',a11y);
  b.onclick=()=>{const old=b.dataset.igAction;state=choose(state,{kind,id});render();const next=[...board.querySelectorAll('button')].find(x=>x.dataset.igAction===old&&!x.disabled)||board.querySelector('button:not(:disabled)')||again;next.focus()};return b;
 }
 function column(title,items,kind){
  const c=el('div','ig-column');c.append(el('h3','',title));
  for(const item of items)c.append(actionButton(item.label,kind,item.id,{disabled:item.done,selected:state.selected===item.id&&kind==='left',cls:item.done?'ig-matched':''}));
  return c;
 }
 function render(){
  progress.textContent=state.matched.length+' / '+state.pairs.length+' concluídos · '+state.attempts+' tentativa(s)';bar.value=state.matched.length;message.textContent=state.finished?'Atividade concluída! Você pode refazer quando quiser.':state.message||'Escolha uma opção para começar.';board.replaceChildren();
  if(state.finished){const result=el('div','ig-complete');result.append(el('h3','','Parabéns!'),el('p','','Você encontrou todas as correspondências. Nenhum resultado pessoal foi enviado.'));board.append(result);return}
  if(state.activity.type==='memory'){
   const grid=el('div','ig-memory-grid');
   state.cards.forEach((card,i)=>{const done=state.matched.includes(card.pair),face=done||state.selected===card.id||state.mismatch?.includes(card.id);grid.append(actionButton(face?card.label:'?', 'card',card.id,{disabled:done,selected:face&&!done,cls:done?'ig-matched':face?'ig-face':'ig-back',a11y:face?card.label+(done?' · par encontrado':''):'Carta '+(i+1)+' virada'}));});
   board.append(grid);return;
  }
  const left=state.leftOrder.map(id=>{const p=state.pairs.find(p=>p.id===id);return {id,label:p.left,done:state.matched.includes(id)}});
  const right=state.activity.type==='association'?state.rightOrder.map(id=>{const p=state.pairs.find(p=>p.id===id);return {id,label:p.right,done:state.matched.includes(id)}}):state.groups.map(g=>({...g,done:false}));
  const columns=el('div','ig-columns');columns.append(column(state.activity.type==='classification'?'Itens':'Comandos / itens',left,'left'),column(state.activity.type==='classification'?'Grupos':'Correspondências',right,state.activity.type==='classification'?'group':'right'));board.append(columns);
 }
 render();return {getState:()=>state,clear:()=>root.replaceChildren()};
}
