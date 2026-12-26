import {offlinePackage,readOfflinePackage} from '../assets/offline-content.mjs?v=14';
import {DEMO} from '../assets/interactive-games.mjs?v=8';
import {mountGame} from '../assets/interactive-player.mjs?v=8';
import {DEMO_MISSION} from '../assets/mission-engine.mjs?v=10';
import {mountMission} from '../assets/mission-player.mjs?v=14';
import {DEMO_LESSON} from '../assets/lesson-engine.mjs?v=11';
import {mountLesson} from '../assets/lesson-player.mjs?v=14';
import {DEMO_STUDY} from '../assets/study-engine.mjs?v=12';
import {mountStudy} from '../assets/study-player.mjs?v=14';
import {CACHE_NAME,CACHE_PREFIX,urls} from './cache-plan.mjs';
const $=id=>document.getElementById(id),scope=new URL('./',location.href).href,player=$('offlinePlayer');
const quizDemo={title:'Comandos e algoritmos',subject:'Educação Tecnológica',grade:'2º ano',questions:[{prompt:'Qual comando muda a direção?',options:['Avançar','Virar','Parar','Apagar'],correct:1},{prompt:'Precisamos testar os comandos?',options:['Sim','Não'],correct:0}]};
const demos={quiz:quizDemo,game:DEMO,mission:DEMO_MISSION,lesson:DEMO_LESSON,study:DEMO_STUDY},names={quiz:'Quiz individual',game:'Interactive Games',mission:'Mission Lab',lesson:'Interactive Lessons',study:'Study Lab'};
let active=null,current=null,generation=0,key=null,busy=false;
const say=(id,msg,error=false)=>{const element=$(id);element.textContent=msg;element.classList.toggle('ig-error',error)};
function connection(){$('offlineConnection').textContent=navigator.onLine?'Conectado':'Sem conexão';}
window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
const supported='serviceWorker'in navigator&&'caches'in window&&window.isSecureContext;
async function status(){
 if(!supported){$('offlineInstall').disabled=true;say('offlineReady','Este navegador não oferece armazenamento offline seguro. Você pode praticar enquanto esta página permanecer aberta com seus recursos carregados.',true);return false}
 try{const registration=await navigator.serviceWorker.getRegistration(scope),keys=await caches.keys(),exists=keys.some(k=>k.startsWith(CACHE_PREFIX));$('offlineRemove').disabled=!exists&&!registration;
 const owns=registration?.scope===scope&&registration?.active?.scriptURL===new URL('./sw.js',scope).href;
 const all=owns&&keys.includes(CACHE_NAME)&&(await Promise.all(urls(scope).map(u=>caches.match(u,{cacheName:CACHE_NAME})))).every(Boolean);
 const controlled=navigator.serviceWorker.controller?.scriptURL===new URL('./sw.js',scope).href;
 if(all&&controlled){say('offlineReady','Pronto para uso offline · '+urls(scope).length+' arquivos públicos conferidos.');$('offlineInstall').textContent='Conferir pacote offline';return true}
 say('offlineReady',all?'Pacote preparado. Reabra esta página uma vez para ativar o acesso offline.':'Prepare o pacote enquanto estiver conectado.');$('offlineInstall').textContent='Preparar uso offline';return false;
 }catch{say('offlineReady','Não foi possível conferir o pacote local.',true);return false}
}
$('offlineInstall').onclick=async()=>{
 if(busy||!supported)return;busy=true;$('offlineInstall').disabled=true;
 try{
  say('offlineReady','Preparando somente arquivos públicos…');
  const r=await navigator.serviceWorker.register(new URL('./sw.js',scope),{scope,type:'module'});
  await r.update().catch(()=>{});if(r.waiting){say('offlineReady','Atualização aguardando. Feche outras abas de prática e reabra esta página.');return}
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Preparação demorou. Confira a conexão.')),15000))]);
  if(!navigator.serviceWorker.controller)await Promise.race([new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true})),new Promise(resolve=>setTimeout(resolve,2500))]);
  await status();
 }catch(e){say('offlineReady',e.message||'Não foi possível preparar o pacote offline.',true)}finally{busy=false;$('offlineInstall').disabled=false}
};
$('offlineRemove').onclick=async()=>{
 if(busy||!supported||!confirm('Remover somente os arquivos públicos do pacote offline? Seus conteúdos e acervos não serão apagados.'))return;busy=true;
 try{const r=await navigator.serviceWorker.getRegistration(scope);if(r?.scope===scope)await r.unregister();for(const name of await caches.keys())if(name.startsWith(CACHE_PREFIX))await caches.delete(name);say('offlineReady','Pacote removido. Abra esta página novamente com internet para prepará-lo.');$('offlineRemove').disabled=true;$('offlineInstall').textContent='Preparar uso offline'}catch(e){say('offlineReady',e.message,true)}finally{busy=false}
};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const button=(label,fn,cls='ig-button')=>{const b=node('button',label,cls);b.type='button';b.onclick=fn;return b};
function mountQuiz(root,data){
 let index=0,correct=0,selected=null;function render(){root.replaceChildren();const wrap=node('section',undefined,'offline-quiz');wrap.append(node('h2',data.title),node('p',index+' / '+data.questions.length+' questões respondidas','ig-progress'));
 if(index===data.questions.length){wrap.append(node('h3','Prática concluída!'),node('p','Você acertou '+correct+' de '+data.questions.length+' questões. Resultado de prática, não nota oficial.'),button('Refazer quiz',()=>{index=0;correct=0;selected=null;render()}));root.append(wrap);return}
 const q=data.questions[index],h=node('h3',q.prompt),answers=node('div',undefined,'sl-choice-grid'),feedback=node('p','','ig-status');h.tabIndex=-1;feedback.setAttribute('role','status');
 q.options.forEach((v,i)=>answers.append(button('ABCD'[i]+'. '+v,()=>{if(selected!==null)return;selected=i;correct+=Number(i===q.correct);for(const b of answers.querySelectorAll('button'))b.disabled=true;feedback.textContent=i===q.correct?'Resposta correta!':'Resposta correta: '+q.options[q.correct];const n=button('Próxima questão',()=>{selected=null;index++;render();root.querySelector('h3')?.focus()});wrap.append(n);n.focus()},'ig-choice')));
 wrap.append(h,answers,feedback);root.append(wrap)}render();return {dispose(){root.replaceChildren()}};
}
async function progressKey(data){if(!crypto.subtle)return null;const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));return 'anna-eduplay-offline-progress-v1:'+Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
function close(){generation++;active?.dispose?.();active?.clear?.();active=null;current=null;key=null;player.replaceChildren();$('offlinePlayerCard').hidden=true;$('offlineClear').disabled=true;}
async function open(data){
 close();const seq=generation;current=data;
 const persistent=['mission','lesson','study'].includes(data.type);key=persistent?await progressKey(data).catch(()=>null):null;if(seq!==generation)return;
 let saved=null,baseline=null,invalid=false;const remember=$('offlineRemember').checked;
 if(key&&remember)try{baseline=localStorage.getItem(key);saved=JSON.parse(baseline||'null')}catch{invalid=true}
 function persist(state){if(!key||!remember||!$('offlineRemember').checked||generation!==seq)return;try{if(invalid)throw Error('Progresso anterior inválido. Limpe-o expressamente antes de salvar.');if(localStorage.getItem(key)!==baseline)throw Error('O progresso mudou em outra aba. Reabra esta atividade.');const value=JSON.stringify(state);localStorage.setItem(key,value);baseline=value}catch(e){say('offlineMessage',e.message||'Progresso local indisponível.',true)}}
 $('offlinePlayerTitle').textContent=names[data.type]+' · '+data.content.title;$('offlinePlayerCard').hidden=false;$('offlineClear').disabled=!key||!remember;
 if(data.type==='quiz')active=mountQuiz(player,data.content);
 else if(data.type==='game')active=mountGame(player,data.content);
 else if(data.type==='mission')active=mountMission(player,data.content,{saved,onProgress:persist});
 else if(data.type==='lesson')active=mountLesson(player,data.content,{saved,onProgress:persist});
 else active=mountStudy(player,data.content,{saved,onProgress:persist});
 say('offlineMessage','Atividade aberta localmente. '+(persistent&&remember?'Progresso opt-in neste navegador.':'Nenhum progresso persistido.'));player.querySelector('h2')?.setAttribute('tabindex','-1');player.querySelector('h2')?.focus();
}
$('offlineStart').onclick=()=>{try{const type=$('offlineDemo').value;void open(offlinePackage(type,demos[type]))}catch(e){say('offlineMessage',e.message,true)}};
$('offlineFile').onchange=async e=>{const f=e.target.files?.[0],seq=generation;try{if(!f)return;if(f.size>64000)throw Error('Arquivo acima de 64 KB.');const data=readOfflinePackage(JSON.parse(await f.text()));if(generation!==seq)return;await open(data)}catch(err){say('offlineMessage',err.message||'Arquivo inválido.',true)}finally{e.target.value=''}};
$('offlineClose').onclick=close;
$('offlineRemember').onchange=()=>{if(current){say('offlineMessage','A opção de progresso será aplicada ao reabrir a atividade.');$('offlineClear').disabled=!key||!$('offlineRemember').checked}};
$('offlineClear').onclick=()=>{if(!current||!key||!$('offlineRemember').checked||!confirm('Limpar apenas o progresso desta atividade neste navegador?'))return;try{localStorage.removeItem(key);const data=current;void open(data)}catch(e){say('offlineMessage',e.message,true)}};
document.querySelector('.ig-skip').onclick=e=>{e.preventDefault();$('conteudo').focus();$('conteudo').scrollIntoView({block:'start'})};void status();
