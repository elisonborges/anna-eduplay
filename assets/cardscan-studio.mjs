import {actorAllowed} from './interactive-games.mjs?v=8';
import {MAX_CARDS,MAX_QUESTIONS,DEMO_QUIZ,LETTERS,quizSnapshot,sessions,cleanSession,restoreSessions,createSession,updateSession,recordAnswers,nextQuestion,summarize,resultCSV,frameAnswers,stableFrames} from './cardscan-engine.mjs?v=9';
import {loadDetector,createDetector,markerBits,drawMarker,sampleImage} from './cardscan-detector.mjs?v=9';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(label,fn,cls='ig-button ig-secondary')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};
const date=x=>new Date(x).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza'});
const number=v=>String(v).padStart(3,'0');
export function initCardScan(root){
 if(!root)return {setScope(){}};
 const $=id=>document.getElementById(id);let vault=null,identity=null,scopeKey='',run=null,lastRunByScope=new Map(),generation=0,mediaGeneration=0,stream=null,timer=null,detector=null,AR=null,observed=[],source='image',stable=stableFrames(3),pending=new Map(),conflicts=new Set(),busy=false;
 const msg=(text,error=false)=>{$('csStatus').textContent=text;$('csStatus').classList.toggle('ig-error',error)};
 const captureMsg=text=>$('csReadStatus').textContent=text;
 const ensure=()=>{if(!vault||!identity)throw Error('Acesso institucional não confirmado.')};
 const active=()=>run&&!run.finishedAt;
 const safe=fn=>()=>{try{ensure();fn()}catch(e){msg(e.message,true)}};
 const scoped=()=>({key:scopeKey,generation,runId:run?.id,index:run?.index,revision:run?.revision});
 const same=c=>!!vault&&c.key===scopeKey&&c.generation===generation&&c.runId===run?.id&&c.index===run?.index&&c.revision===run?.revision;
 const cards=()=>{let n=Number($('csCount').value);if(!Number.isInteger(n)||n<1||n>MAX_CARDS)throw Error('Informe de 1 a 100 cartões.');return n};
 function clearReads(){observed=[];pending.clear();conflicts.clear();stable.clear();$('csDetected').replaceChildren();$('csApply').disabled=true}
 function stopCamera(preserve=false){mediaGeneration++;if(timer)clearTimeout(timer);timer=null;if(stream){for(const t of stream.getTracks())t.stop();stream=null}$('csVideo').pause();$('csVideo').srcObject=null;$('csVideo').hidden=true;$('csCameraStart').disabled=!active();$('csCameraStop').disabled=true;if(preserve!==true)clearReads();captureMsg(active()?(preserve===true&&observed.length?'Câmera desligada. Confira e confirme as leituras.':'Câmera desligada. Use imagem ou registro manual.'):'')}
 function refreshQuizzes(){
  if(!vault)return;const prev=$('csQuiz').value,valid=[];
  for(const q of vault.read().quizzes){try{if(!q.archivedAt){quizSnapshot(q);valid.push(q)}}catch{}}
  $('csQuiz').replaceChildren(new Option('Selecione um quiz salvo',''),...valid.map(q=>new Option(q.title+' · '+q.questions.length+' questão(ões)',q.id)));
  if(valid.some(x=>String(x.id)===prev))$('csQuiz').value=prev;
  $('csStart').disabled=!valid.length;$('csQuizHint').textContent=valid.length?valid.length+' quiz(es) compatível(is).':'Crie e salve um quiz no GameLab (1–50 questões).';
 }
 function history(){const all=sessions(vault);$('csSessions').replaceChildren(new Option('Selecione uma sessão',''),...all.slice().reverse().map(x=>new Option((x.simulation?'[SIMULAÇÃO] ':'')+x.quiz.title+' · '+date(x.createdAt)+' · '+(x.finishedAt?'Concluída':'Questão '+(x.index+1)) ,x.id)));
  $('csSessions').value=run?.id||'';$('csHistoryCount').textContent=all.length+' sessão(ões) local(is)';
 }
 function selectRun(id){ensure();stopCamera();run=sessions(vault).find(x=>x.id===id)||null;if(run)lastRunByScope.set(scopeKey,run.id);else lastRunByScope.delete(scopeKey);history();renderRun();}
 function begin(quiz,simulation=false){ensure();stopCamera();run=createSession(vault,quiz,cards(),{simulation});lastRunByScope.set(scopeKey,run.id);history();renderRun();msg('Sessão criada com cópia do quiz; conteúdo original preservado.');$('csRun').scrollIntoView({block:'nearest'})}
 function persist(fn){ensure();if(!run)throw Error('Selecione uma sessão.');run=updateSession(vault,run.id,run.revision,fn);history();return run}
 function record(rows,src){if(!active())throw Error('Sessão encerrada.');let result;persist(r=>{result=recordAnswers(r,rows,{question:run.index,source:src});return result.run});renderQuestion();return result}
 function renderQuestion(){
  if(!active())return;const q=run.quiz.questions[run.index];$('csQuestionNumber').textContent='Questão '+(run.index+1)+' de '+run.quiz.questions.length;$('csQuestion').textContent=q.prompt;
  $('csOptions').replaceChildren(...q.options.map((x,i)=>el('li',LETTERS[i]+'. '+x)));
  const answers=run.answers[run.index],total=Object.values(answers).filter(x=>x.choice!==null).length;$('csCoverage').textContent=total+' / '+run.count+' respostas · '+(run.count-total)+' sem resposta';
  $('csManualCard').replaceChildren(...Array.from({length:run.count},(_,i)=>new Option('Cartão '+number(i+1),String(i+1))));
  $('csManualChoice').replaceChildren(...q.options.map((x,i)=>new Option(LETTERS[i]+' — '+x,String(i))),new Option('Sem resposta','none'));
  const tbody=$('csResponseRows');tbody.replaceChildren();
  for(let card=1;card<=run.count;card++){const a=answers[card],row=el('tr'),value=a?.choice==null?'—':LETTERS[a.choice];const c1=el('td',number(card)),c2=el('td',value),c3=el('td',a?({manual:'Manual',camera:'Câmera',image:'Imagem',simulation:'Simulação'}[a.source]):'Pendente');
   const c4=el('td');c4.append(button(a?'Corrigir':'Registrar',()=>{$('csManualCard').value=String(card);$('csManualChoice').value=a?.choice==null?'none':String(a.choice);$('csManualChoice').focus();captureMsg('Confirme a resposta do cartão '+number(card)+'.')}));row.append(c1,c2,c3,c4);tbody.append(row)}
  $('csAdvance').textContent=run.index===run.quiz.questions.length-1?'Finalizar sessão':'Fechar questão e avançar';
 }
 function renderResults(){
  const result=summarize(run),questions=$('csQuestionResults'),rows=$('csCardResults');questions.replaceChildren();rows.replaceChildren();
  for(const q of result.questions){const tr=el('tr');for(const x of [q.number,q.correct,q.wrong,q.missing,q.counts.map((v,i)=>LETTERS[i]+': '+v).join(' · ')])tr.append(el('td',x));questions.append(tr)}
  for(const c of result.cards){const tr=el('tr');for(const x of [number(c.card),c.correct,c.wrong,c.missing,c.answers.map(a=>a==null?'—':LETTERS[a]).join(' · ')])tr.append(el('td',x));rows.append(tr)}
  $('csReportSummary').textContent=run.count+' cartões · '+run.quiz.questions.length+' questões · '+(run.simulation?'SIMULAÇÃO (não usar como avaliação real)':'Sessão local');
 }
 function renderRun(){
  $('csRun').hidden=!run;$('csWorking').hidden=!active();$('csResults').hidden=!run?.finishedAt;
  if(!run)return;$('csRunTitle').textContent=run.quiz.title;$('csRunMeta').textContent=(run.simulation?'SIMULAÇÃO · ':'')+run.count+' cartões · '+date(run.createdAt)+' · '+(run.finishedAt?'Concluída':'Em andamento');
  $('csSample').hidden=!run.simulation;$('csCameraStart').disabled=!active();$('csCameraStop').disabled=true;
  if(active())renderQuestion();else if(run.finishedAt)renderResults();
 }
 async function prepareDetector(c){AR=await loadDetector();if(!same(c))throw Error('Sessão mudou.');detector??=createDetector(AR);return detector}
 function inspectImage(data,kind){
  if(!active()||!detector)return [];
  const raw=detector.detect(data),n=run.quiz.questions[run.index].options.length,seen=new Set();if(stream){for(const marker of raw){if(seen.has(marker.id)&&marker.id>=1&&marker.id<=run.count){pending.delete(marker.id);conflicts.add(marker.id)}seen.add(marker.id)}}return frameAnswers(raw,run.count,n);
 }
 function showReads(rows,kind){
  if(kind==='camera'){for(const row of rows){if(run.answers[run.index][row.card]!==undefined||conflicts.has(row.card))continue;const old=pending.get(row.card);if(old&&old.choice!==row.choice){pending.delete(row.card);conflicts.add(row.card)}else pending.set(row.card,row)}observed=[...pending.values()].filter(x=>run.answers[run.index][x.card]===undefined).sort((a,b)=>a.card-b.card)}
  else observed=rows.filter(x=>run.answers[run.index][x.card]===undefined);source=kind;$('csDetected').replaceChildren(...observed.map(x=>el('span',number(x.card)+' · '+LETTERS[x.choice],'cs-chip')));
  $('csApply').disabled=!observed.length;captureMsg((observed.length?observed.length+' leitura(s) nova(s). Confira e confirme.':'Nenhuma leitura nova confiável. Confira a posição, iluminação ou use registro manual.')+(conflicts.size?' '+conflicts.size+' cartão(ões) com orientação conflitante; corrija manualmente.':''));
 }
 async function startCamera(){
  ensure();if(!active()||busy)return;stopCamera();const c=scoped(),g=mediaGeneration;busy=true;$('csCameraStart').disabled=true;captureMsg('Solicitando câmera…');
  try{
   await prepareDetector(c);if(!navigator.mediaDevices?.getUserMedia)throw Error('Câmera não disponível neste navegador.');
   const got=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
   if(!same(c)||g!==mediaGeneration||document.hidden){got.getTracks().forEach(t=>t.stop());return}
   stream=got;const video=$('csVideo');video.srcObject=stream;video.hidden=false;await video.play();if(!same(c)||g!==mediaGeneration){got.getTracks().forEach(t=>t.stop());return}
   $('csCameraStop').disabled=false;captureMsg('Aponte a câmera para cartões; mantenha-os estáveis.');
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   const tick=()=>{
    if(!stream||g!==mediaGeneration||!active()||scopeKey!==c.key||document.hidden){stopCamera();return}
    try{if(video.videoWidth&&video.videoHeight){
     const factor=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.max(1,Math.round(video.videoWidth*factor));canvas.height=Math.max(1,Math.round(video.videoHeight*factor));ctx.drawImage(video,0,0,canvas.width,canvas.height);
     const stableRows=stable.push(inspectImage(ctx.getImageData(0,0,canvas.width,canvas.height),'camera'));showReads(stableRows,'camera');
    }timer=setTimeout(tick,250)}catch{stopCamera();captureMsg('Leitura interrompida. Tente novamente ou registre manualmente.')}
   };tick();
  }catch(e){if(same(c)&&g===mediaGeneration){stopCamera();captureMsg(e.name==='NotAllowedError'?'Permissão de câmera negada. Use uma imagem ou registro manual.':e.message)}}finally{busy=false;if(same(c))$('csCameraStart').disabled=!!stream}
 }
 async function fromImage(file){
  if(!file||!active()||busy)return;stopCamera();const c=scoped(),g=mediaGeneration;busy=true;captureMsg('Processando imagem somente neste dispositivo…');
  try{
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Use JPG, PNG ou WebP de até 12 MB.');
   await prepareDetector(c);const bitmap=await createImageBitmap(file);try{if(!same(c)||g!==mediaGeneration)return;
    const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);showReads(inspectImage(ctx.getImageData(0,0,canvas.width,canvas.height),'image'),'image');
   }finally{bitmap.close()}
  }catch(e){if(same(c)&&g===mediaGeneration)captureMsg(e.message||'Não foi possível ler a imagem.')}finally{busy=false;$('csImage').value=''}
 }
 async function simulatedImage(){if(!run?.simulation||!active()||busy)return;stopCamera();const c=scoped(),g=mediaGeneration;busy=true;try{await prepareDetector(c);if(!same(c)||g!==mediaGeneration)return;const canvas=document.createElement('canvas');showReads(inspectImage(sampleImage(AR,canvas,run.count,run.quiz.questions[run.index].options.length),'simulation'),'simulation')}catch(e){if(same(c))captureMsg(e.message)}finally{busy=false}}
 async function preparePrint(){
  ensure();let count;try{count=cards()}catch(e){return msg(e.message,true)}const c=scoped();
  try{const library=await loadDetector();if(!same(c))return;const printable=$('csPrintCards');printable.replaceChildren();
   for(let start=1;start<=count;start+=4){const page=el('div',undefined,'cs-print-page');for(let i=start;i<=Math.min(start+3,count);i++){
    const card=el('article',undefined,'cs-print-card'),numberLabel=el('strong','AnnA CardScan · '+number(i),'cs-print-number'),face=el('div',undefined,'cs-print-face');
    for(const l of LETTERS)face.append(el('span',l,'cs-letter cs-'+l.toLowerCase()));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=400;canvas.setAttribute('aria-label','Marcador do cartão '+number(i));drawMarker(canvas.getContext('2d'),markerBits(library,i),0,0,40,0);
    face.append(canvas);card.append(numberLabel,face,el('small','Gire a letra escolhida para cima.'));page.append(card);
   }printable.append(page)}
   $('csPrintPreview').hidden=false;$('csPrintCount').textContent=count+' cartões · '+Math.ceil(count/4)+' folha(s) A4';msg('Cartões preparados. Imprima em escala de 100%.');
  }catch(e){if(same(c))msg(e.message,true)}
 }
 function printCards(){ensure();if(!$('csPrintCards').children.length)throw Error('Prepare os cartões primeiro.');const copy=el('div',undefined,'cs-print-document');copy.id='csPrintDocument';for(const page of $('csPrintCards').children){
  const copyPage=page.cloneNode(true),a=page.querySelectorAll('canvas'),b=copyPage.querySelectorAll('canvas');a.forEach((x,i)=>b[i].getContext('2d').drawImage(x,0,0));copy.append(copyPage)}
  document.getElementById('csPrintDocument')?.remove();document.body.append(copy);document.body.classList.add('cs-printing');
  const cleanup=()=>{document.body.classList.remove('cs-printing');copy.remove()};window.addEventListener('afterprint',cleanup,{once:true});try{window.print()}finally{cleanup()}
 }
 $('csBackup').onclick=safe(()=>{const blob=new Blob([JSON.stringify({format:'anna-cardscan-backup-v1',sessions:sessions(vault).map(cleanSession)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='anna-cardscan-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);msg('Backup privado preparado. Guarde em local institucional.')});
 $('csRestore').onchange=async e=>{const file=e.target.files?.[0],c=scoped();try{ensure();if(!file)return;if(file.size>4*1024*1024)throw Error('Arquivo acima de 4 MB.');const data=JSON.parse(await file.text());if(!same(c))throw Error('Sessão ou organização mudou; nenhum dado importado.');const count=restoreSessions(vault,data);history();msg(count+' sessão(ões) acrescentada(s); dados existentes preservados.')}catch(err){if(same(c))msg(err.message,true)}finally{e.target.value=''}};
 $('csRefresh').onclick=safe(refreshQuizzes);$('csQuiz').addEventListener('pointerdown',safe(refreshQuizzes));
 $('csStart').onclick=safe(()=>{const q=vault.read().quizzes.find(x=>String(x.id)===$('csQuiz').value);if(!q)throw Error('Selecione um quiz salvo.');begin(q)});
 $('csDemo').onclick=safe(()=>begin(DEMO_QUIZ,true));$('csSessions').onchange=safe(()=>selectRun($('csSessions').value));
 $('csPreparePrint').onclick=()=>void preparePrint().catch(e=>msg(e.message,true));$('csPrint').onclick=safe(printCards);
 $('csClosePrint').onclick=safe(()=>{$('csPrintPreview').hidden=true;$('csPrintCards').replaceChildren()});
 $('csCameraStart').onclick=()=>void startCamera().catch(e=>captureMsg(e.message));$('csCameraStop').onclick=()=>stopCamera(true);$('csClear').onclick=safe(()=>{clearReads();captureMsg('Leituras descartadas; nenhuma resposta registrada foi alterada.')});
 $('csImage').onchange=e=>void fromImage(e.target.files?.[0]);$('csSample').onclick=()=>void simulatedImage();
 $('csApply').onclick=safe(()=>{const rows=observed.slice(),kind=source;if(!rows.length)return;const result=record(rows,kind);clearReads();captureMsg(result.applied+' resposta(s) registrada(s); '+result.ignored+' já registrada(s).')});
 $('csManualSubmit').onclick=safe(()=>{const card=Number($('csManualCard').value),raw=$('csManualChoice').value,choice=raw==='none'?null:Number(raw);const result=record([{card,choice}],'manual');clearReads();captureMsg(result.applied?'Resposta registrada ou corrigida.':'Resposta já registrada; nada alterado.')});
 $('csProject').onclick=safe(()=>{if(!active())return;stopCamera();const q=run.quiz.questions[run.index];$('csPresentationPosition').textContent='Questão '+(run.index+1)+' de '+run.quiz.questions.length;$('csPresentationQuestion').textContent=q.prompt;$('csPresentationOptions').replaceChildren(...q.options.map((x,i)=>el('li',LETTERS[i]+'. '+x)));$('csPresentation').showModal()});$('csPresentationClose').onclick=()=>$('csPresentation').close();
 $('csAdvance').onclick=safe(()=>{const summary=summarize(run).questions[run.index];if(!confirm('Fechar questão '+(run.index+1)+'? '+summary.missing+' cartão(ões) sem resposta. As respostas desta questão ficarão bloqueadas.'))return;stopCamera();persist(r=>nextQuestion(r));renderRun();msg(run.finishedAt?'Sessão concluída. Relatório disponível.':'Questão encerrada. Inicie nova leitura quando os alunos estiverem prontos.')});
 $('csExport').onclick=safe(()=>{const blob=new Blob([resultCSV(run)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='anna-cardscan-'+(run.simulation?'simulacao-':'')+run.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);msg('Relatório CSV preparado.')});
 window.addEventListener('storage',e=>{if(vault&&e.key===scopeKey){try{stopCamera();const id=run?.id;refreshQuizzes();selectRun(id);msg('Acervo atualizado em outra aba. Confira antes de prosseguir.')}catch(e){msg(e.message,true)}}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()});window.addEventListener('pagehide',stopCamera);
 function setScope(id,choices){
  stopCamera();if($('csPresentation').open)$('csPresentation').close();generation++;vault=null;identity=null;scopeKey='';run=null;root.hidden=true;$('csRun').hidden=true;$('csPrintPreview').hidden=true;$('csPrintCards').replaceChildren();$('csSessions').replaceChildren();$('csQuiz').replaceChildren();msg('');
  if(!actorAllowed(id,choices))return;try{identity=id;vault=window.AnnaScopedLibrary.open(localStorage,id.userId,id.organizationId);scopeKey=vault.key;root.hidden=false;refreshQuizzes();selectRun(lastRunByScope.get(scopeKey)||null)}catch(e){root.hidden=false;msg(e.message,true)}
 }
 return {setScope};
}
