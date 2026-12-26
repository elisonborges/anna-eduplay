import {normalizeLesson,progressFor,visitPage,completePage} from './lesson-engine.mjs?v=11';
import {mountGame} from './interactive-player.mjs?v=8';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const btn=(label,fn,secondary=false)=>{const b=el('button',label,'ig-button'+(secondary?' ig-secondary':''));b.type='button';b.onclick=fn;return b};
export function mountLesson(root,input,{saved,onProgress=()=>{},verify=async()=>true,preview=false,presentation=false}={}){
 const lesson=normalizeLesson(input),count=lesson.steps.length;
 // Presentation can visit every slide without recording student achievements.
 let progress=progressFor(lesson,saved),cursor=presentation?0:progress.cursor,epoch=0,disposed=false,busy=false;
 const heading=el('h2',lesson.title),meta=el('p',[lesson.subject,lesson.grade,count+' páginas'].filter(Boolean).join(' · '),'ig-muted'),objective=el('p',lesson.objective,'ig-instructions'),nav=el('nav',undefined,'il-nav'),body=el('div',undefined,'il-page'),message=el('p','','ig-status'),bar=el('progress'),coverage=el('p','','ig-progress'),tools=el('div',undefined,'ig-actions');
 nav.setAttribute('aria-label','Páginas da aula');message.setAttribute('role','status');bar.max=count;bar.setAttribute('aria-label','Progresso da aula');
 function store(){if(!preview&&!presentation)try{onProgress({...progress})}catch{}}
 async function change(fn){if(busy||disposed)return;busy=true;const generation=epoch;message.textContent='Conferindo acesso…';message.classList.remove('ig-error');
  try{await verify();if(disposed||epoch!==generation)return;fn();store();render();body.querySelector('h3')?.focus()}catch(e){if(!disposed){message.textContent=e.message;message.classList.add('ig-error')}}finally{busy=false}}
 function visit(i){void change(()=>{if(presentation)cursor=i;else{progress=visitPage(lesson,progress,i);cursor=progress.cursor}})}
 if(presentation){tools.append(el('strong','Modo apresentação · sem registro','ig-note'),btn('Tela cheia',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}catch{message.textContent='Tela cheia indisponível neste navegador.'}},true))}
 else tools.append(btn('Reiniciar aula',()=>{if(confirm('Reiniciar o progresso neste dispositivo?'))void change(()=>{progress=progressFor(lesson,null);cursor=0})},true));
 root.replaceChildren(heading,meta,objective,tools,coverage,bar,nav,message,body);
 function render(){
  const generation=++epoch;body.replaceChildren();nav.replaceChildren();message.textContent='';message.classList.remove('ig-error');bar.value=presentation?Math.min(cursor+1,count):progress.completed;coverage.textContent=presentation?'Apresentação · página '+Math.min(cursor+1,count)+' de '+count:progress.completed+' / '+count+' páginas estudadas';
  lesson.steps.forEach((s,i)=>{const b=btn((i+1)+'. '+s.title,()=>visit(i),true);b.disabled=!presentation&&i>progress.completed;b.classList.toggle('il-reviewed',!presentation&&i<progress.completed);if(i===cursor)b.setAttribute('aria-current','step');nav.append(b)});
  if(cursor===count){const done=el('div',undefined,'ig-complete');done.append(el('h3',presentation?'Apresentação finalizada':'Aula concluída!'),el('p',presentation||preview?'Nenhum resultado de aluno registrado.':'Você pode revisar as páginas anteriores. O progresso é local, sem envio de dados pessoais.'),btn('Revisar aula',()=>visit(0),true));body.append(done);return}
  const slide=lesson.steps[cursor],review=!presentation&&cursor<progress.completed,title=el('h3',slide.title);title.tabIndex=-1;body.append(el('span',({reading:'EXPLICAÇÃO',reflection:'REFLEXÃO',quiz:'VERIFICAÇÃO',game:'PRÁTICA'})[slide.type],'il-kind'),title,el('p',slide.instructions,'il-text'));
  let qualified=presentation||review||slide.type==='reading';
  const next=btn(cursor===count-1?(presentation?'Finalizar apresentação':'Concluir aula'):'Próxima página',()=>{if(!qualified||generation!==epoch)return;void change(()=>{if(presentation)cursor++;else{progress=completePage(lesson,progress);cursor=progress.cursor}})});
  const enable=()=>{qualified=true;next.disabled=false};next.disabled=!qualified;
  if(slide.type==='reading'){
   if(slide.example){const example=el('aside',undefined,'il-example');example.append(el('strong','Exemplo'),el('p',slide.example,'il-text'));body.append(example)}
   if(slide.resource){const a=el('a','Abrir atividade LabPC','ig-button ig-secondary');a.href=slide.resource;a.rel='noopener noreferrer';a.target='_blank';body.append(a)}
  }else if(slide.type==='reflection'){
   const box=el('div',undefined,'il-example');box.append(el('strong','Questão para reflexão'),el('p',slide.prompt,'il-text'),el('p','Converse ou escreva no caderno. Não envie dados pessoais.','ig-muted'));
   const check=el('input');check.type='checkbox';check.checked=review;const label=el('label','Refleti sobre a questão');label.prepend(check);check.onchange=()=>{qualified=check.checked||presentation||review;next.disabled=!qualified};box.append(label);body.append(box);
  }else if(slide.type==='quiz'){
   let qIndex=0,attempts=0;const wrap=el('div',undefined,'ig-card'),hint=el('p','','ig-status');hint.setAttribute('role','status');
   function question(){wrap.replaceChildren();if(qIndex===slide.quiz.questions.length){wrap.append(el('p','Verificação concluída · '+attempts+' tentativa(s).','ig-feedback'));enable();return}
    const q=slide.quiz.questions[qIndex];wrap.append(el('strong','Pergunta '+(qIndex+1)+' de '+slide.quiz.questions.length),el('h3',q.prompt));const choices=el('div',undefined,'ml-quiz-choices');q.options.forEach((a,i)=>choices.append(btn('ABCD'[i]+'. '+a,()=>{attempts++;if(i===q.correct){hint.textContent='Correto!';qIndex++;question();if(qIndex===slide.quiz.questions.length)next.focus();else wrap.querySelector('button')?.focus()}else hint.textContent='Ainda não. Reflita e tente novamente.'},true)));wrap.append(choices,hint);
   }question();body.append(wrap);
  }else{
   const gameRoot=el('div');body.append(gameRoot);const game=mountGame(gameRoot,slide.game,{preview});gameRoot.addEventListener('click',()=>{if(generation===epoch&&game.getState().finished)enable()});
  }
  const bottom=el('div',undefined,'ig-actions il-navigation');const prev=btn('Página anterior',()=>visit(cursor-1),true);prev.disabled=cursor===0;bottom.append(prev,next);body.append(bottom);
 }
 render();return {getProgress:()=>({...progress}),dispose(){disposed=true;epoch++;if(document.fullscreenElement===root)void document.exitFullscreen().catch(()=>{});root.replaceChildren()}};
}
