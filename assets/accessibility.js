/* Non-identifying display preferences. Never reads or writes any user/organization library. */
(function(){
 'use strict';
 const key='anna-eduplay-display-v1',root=document.documentElement;
 const normal={mode:'auto',size:'normal',contrast:false,motion:false};
 function read(){try{const p=JSON.parse(localStorage.getItem(key)||'null');return {mode:['auto','full','lite'].includes(p?.mode)?p.mode:'auto',size:['normal','large','larger'].includes(p?.size)?p.size:'normal',contrast:p?.contrast===true,motion:p?.motion===true}}catch{return {...normal}}}
 let p=read(),prefers=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 function apply(){const lite=p.mode==='lite'||p.mode==='auto'&&prefers?.matches;root.dataset.eduplayMode=lite?'lite':'full';root.dataset.eduplaySize=p.size;root.dataset.eduplayContrast=p.contrast?'high':'normal';root.dataset.eduplayMotion=lite||p.motion||prefers?.matches?'reduce':'normal'}
 apply();function save(){apply();try{localStorage.setItem(key,JSON.stringify(p))}catch{}}
 prefers?.addEventListener?.('change',apply);
 function setup(){
  if(document.getElementById('eduplay-display-settings'))return;
  const target=document.querySelector('main');if(!target)return;
  const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
  const details=node('details');details.id='eduplay-display-settings';details.className='eduplay-a11y';details.append(node('summary','Acessibilidade e modo leve'));
  const row=node('div');row.className='eduplay-a11y-row';
  function select(label,values,field){const l=node('label',label),s=node('select');s.setAttribute('aria-label',label);s.append(...values.map(([v,t])=>new Option(t,v)));s.value=p[field];s.onchange=()=>{p[field]=s.value;save()};l.append(s);row.append(l);return s}
  const mode=select('Modo de exibição',[['auto','Automático'],['full','Full — completo'],['lite','Lite — leve']],'mode'),size=select('Tamanho do texto',[['normal','Normal'],['large','Maior'],['larger','Extra grande']],'size');
  function check(label,field){const l=node('label'),c=node('input');c.type='checkbox';c.checked=p[field];c.onchange=()=>{p[field]=c.checked;save()};l.append(c,node('span',label));row.append(l);return c}
  const contrast=check('Alto contraste','contrast'),motion=check('Reduzir animações','motion'),reset=node('button','Restaurar padrão');reset.type='button';reset.onclick=()=>{p={...normal};mode.value=p.mode;size.value=p.size;contrast.checked=false;motion.checked=false;save()};row.append(reset);
  details.append(row,node('p','Preferências deste navegador. O modo Lite reduz efeitos visuais sem desativar atividades.'));target.prepend(details);
  window.addEventListener('storage',e=>{if(e.key===key){p=read();mode.value=p.mode;size.value=p.size;contrast.checked=p.contrast;motion.checked=p.motion;apply()}});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})();
