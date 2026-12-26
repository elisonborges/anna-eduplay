import {normalizeMission,progressFor,completeStep,robotProgram} from './mission-engine.mjs?v=10';
import {mountGame} from './interactive-player.mjs?v=8';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const btn=(label,fn,secondary=false)=>{const b=el('button',label,'ig-button'+(secondary?' ig-secondary':''));b.type='button';b.onclick=fn;return b};
const directions={N:'↑',E:'→',S:'↓',W:'←'};
export function mountMission(root,input,{saved,onProgress=()=>{},verify=async()=>true,preview=false}={}){
 const mission=normalizeMission(input);let progress=progressFor(mission,saved),generation=0,busy=false,disposed=false;
 function store(){try{onProgress({...progress})}catch{/* local quota never blocks learning */}}
 const heading=el('h2',mission.title),meta=el('p',[mission.subject,mission.grade,mission.steps.length+' etapa(s)'].filter(Boolean).join(' · '),'ig-muted'),objective=el('p',mission.objective,'ig-instructions'),nav=el('ol',undefined,'ml-steps'),body=el('div',undefined,'ml-step-body'),message=el('p','','ig-status'),bar=el('progress'),coverage=el('p','','ig-progress'),actions=el('div',undefined,'ig-actions');
 bar.max=mission.steps.length;bar.setAttribute('aria-label','Progresso da missão');message.setAttribute('role','status');heading.tabIndex=-1;
 const mode=el('select');mode.setAttribute('aria-label','Modo de participação');mode.append(new Option('Individual','individual'),new Option('Equipe no mesmo dispositivo','team'));mode.value=progress.mode;mode.onchange=()=>{progress={...progress,mode:mode.value};store()};
 const label=el('label','Participação');label.append(mode);
 const reset=btn('Reiniciar missão',async()=>{if(busy||!confirm('Reiniciar o progresso desta missão neste dispositivo?'))return;try{busy=true;reset.disabled=true;await verify();if(disposed)return;progress=progressFor(mission,null);mode.value=progress.mode;store();render()}catch(e){message.textContent=e.message;message.classList.add('ig-error')}finally{busy=false;reset.disabled=false}},true);
 actions.append(label,reset);root.replaceChildren(heading,meta,objective,actions,coverage,bar,nav,message,body);
 function render(){
  const epoch=++generation;nav.replaceChildren();body.replaceChildren();message.textContent='';message.classList.remove('ig-error');bar.value=progress.completed;coverage.textContent=progress.completed+' / '+mission.steps.length+' etapas concluídas';
  mission.steps.forEach((s,i)=>{const li=el('li',(i+1)+'. '+s.title+' · '+(i<progress.completed?'Concluída':i===progress.completed?'Atual':'Bloqueada'),i<progress.completed?'ml-done':i===progress.completed?'ml-current':'ml-locked');if(i===progress.completed)li.setAttribute('aria-current','step');nav.append(li)});
  if(progress.completed===mission.steps.length){const done=el('div',undefined,'ig-complete');done.append(el('h3','Missão concluída!'),el('p',preview?'Prévia completa. Nenhum resultado foi armazenado.':'Todas as etapas foram concluídas. Progresso local; nenhum resultado pessoal enviado.'));body.append(done);return}
  const index=progress.completed,step=mission.steps[index];const title=el('h3',step.title);title.tabIndex=-1;body.append(title,el('p',step.instructions,'ig-instructions'));
  const next=btn(index===mission.steps.length-1?'Concluir missão':'Concluir etapa e avançar',async()=>{
   if(busy||next.disabled||epoch!==generation||disposed)return;busy=true;next.disabled=true;message.textContent='Conferindo acesso…';
   try{await verify();if(disposed||epoch!==generation)return;progress=completeStep(mission,progress,index);store();render();body.querySelector('h3')?.focus()}catch(e){message.textContent=e.message;message.classList.add('ig-error');next.disabled=false}finally{busy=false}
  });next.disabled=true;
  if(step.type==='task'){
   if(step.resource){const a=el('a','Abrir atividade LabPC','ig-button ig-secondary');a.href=step.resource;a.target='_blank';a.rel='noopener noreferrer';body.append(a)}
   body.append(el('p','Verificação de execução pelo participante; não equivale à aprovação do professor.','ig-muted'));
   const group=el('fieldset',undefined,'ml-task'),legend=el('legend','Marque os itens concluídos');group.append(legend);const checks=[];
   for(const item of step.items){const label=el('label'),box=el('input');box.type='checkbox';checks.push(box);box.onchange=()=>{next.disabled=!checks.every(x=>x.checked)};label.append(box,document.createTextNode(' '+item));group.append(label)}body.append(group)
  }else if(step.type==='quiz'){
   let qIndex=0,attempts=0;const wrap=el('div',undefined,'ig-card'),hint=el('p','','ig-status');hint.setAttribute('role','status');
   function question(){wrap.replaceChildren();if(qIndex===step.quiz.questions.length){wrap.append(el('p','Verificação concluída · '+attempts+' tentativa(s).','ig-feedback'));next.disabled=false;return}
    const q=step.quiz.questions[qIndex];wrap.append(el('strong','Pergunta '+(qIndex+1)+' de '+step.quiz.questions.length),el('h3',q.prompt));const choices=el('div',undefined,'ml-quiz-choices');q.options.forEach((a,i)=>choices.append(btn('ABCD'[i]+'. '+a,()=>{attempts++;if(i===q.correct){hint.textContent='Correto!';qIndex++;question();if(qIndex===step.quiz.questions.length)next.focus();else wrap.querySelector('button')?.focus()}else{hint.textContent='Ainda não. Reflita e tente novamente.';hint.classList.remove('ig-error')}},true)));wrap.append(choices,hint);
   }question();body.append(wrap)
  }else if(step.type==='game'){
   const gameRoot=el('div');body.append(gameRoot);const game=mountGame(gameRoot,step.game,{preview});
   gameRoot.addEventListener('click',()=>{if(epoch===generation)next.disabled=!game.getState().finished});
  }else{
   let commands=[],program=null;const board=el('div',undefined,'ml-robot-grid'),list=el('p','','ig-progress'),feedback=el('p','','ig-status');feedback.setAttribute('role','status');
   const controls=el('div',undefined,'ig-actions');const update=()=>{list.textContent=(commands.length?commands.map(c=>({F:'Avançar',L:'Esquerda',R:'Direita'}[c])).join(' · '):'Sem comandos')+' ('+commands.length+'/'+step.board.maxCommands+')';next.disabled=!program?.ok;draw(program?.trail?.at(-1)||{cell:step.board.start,direction:step.board.direction});};
   function draw(state){board.replaceChildren();for(let n=1;n<=25;n++){const cell=el('div',state.cell===n?directions[state.direction]:step.board.obstacles.includes(n)?'×':n===step.board.goal?'DESTINO':String(n),'ml-cell'+(step.board.obstacles.includes(n)?' ml-obstacle':n===step.board.goal?' ml-goal':'')+(state.cell===n?' ml-robot':''));cell.setAttribute('aria-label','Célula '+n+(state.cell===n?' robô '+state.direction:'')+(n===step.board.goal?' destino':'')+(step.board.obstacles.includes(n)?' obstáculo':''));board.append(cell)}}
   for(const [c,l] of [['F','Avançar'],['L','Virar à esquerda'],['R','Virar à direita']])controls.append(btn(l,()=>{if(commands.length>=step.board.maxCommands){feedback.textContent='Limite de comandos atingido.';return}commands.push(c);program=null;feedback.textContent='';update()},true));
   controls.append(btn('Desfazer',()=>{commands.pop();program=null;feedback.textContent='';update()},true),btn('Limpar comandos',()=>{commands=[];program=null;feedback.textContent='';update()},true),btn('Executar programa',()=>{program=robotProgram(step.board,commands);feedback.textContent=program.ok?'Destino alcançado!':program.error;update()}));update();body.append(board,list,controls,feedback);
  }
  const bottom=el('div',undefined,'ig-actions');bottom.append(next);body.append(bottom);
 }
 render();return {getProgress:()=>({...progress}),dispose(){disposed=true;generation++;root.replaceChildren()}};
}
