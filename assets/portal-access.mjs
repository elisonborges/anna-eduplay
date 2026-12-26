export const CONTEXT='https://anna-one-auditoria.elisonborg.workers.dev/v1/eduplay/context';
const AUTH='https://ep-spring-snow-b6mci3yx.neonauth.c-2.sa-east-1.aws.neon.tech/neondb/auth';
const SDK='https://esm.sh/@neondatabase/auth@0.5.0-beta?bundle';
const roles=['institution_admin','teacher','manager'];
export function tokenSubject(token,now=Date.now()){
 try{if(typeof token!=='string'||token.split('.').length!==3||!token.split('.').every(Boolean))return null;
 const p=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'),d=JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'=')));
 return typeof d.sub==='string'&&d.sub&&Number.isFinite(d.exp)&&d.exp>now/1000+5?d.sub:null}catch{return null}
}
export function actor(session){const u=session?.data?.user||session?.data?.session?.user;return !session?.error&&typeof u?.id==='string'&&typeof u?.email==='string'?{id:u.id,email:u.email.trim().toLowerCase()}:null}
export function scopedContext(data,id){
 if(data?.authenticated!==true||data.scope!=='eduplay-context-v1'||data.user_id!==id||typeof data.master!=='boolean'||!Array.isArray(data.institutions))throw Error('Contexto institucional inválido.');
 const seen=new Set();
 for(const i of data.institutions){if(!i||typeof i.id!=='string'||!i.id||typeof i.name!=='string'||!i.name||seen.has(i.id)||(data.master?i.role!=='master':!roles.includes(i.role)))throw Error('Escopo inválido.');seen.add(i.id)}
 return data.institutions.map(i=>({id:i.id,name:i.name,role:i.role}));
}
export function canUse(context,organizationId){return context.some(i=>i.id===organizationId)}
const timed=(p)=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Tempo excedido')),12000);Promise.resolve(p).then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)})});
const jwtFrom=d=>typeof d==='string'?d:d?.token||d?.data?.token||d?.access_token||d?.data?.session?.access_token;
export function createPortalAccess({loadSDK=()=>import(SDK),fetcher=fetch,onChange=()=>{}}={}){
 let auth=null,expected=null,selected='',lastSelected='',choices=[],generation=0;
 const clear=()=>{generation++;choices=[];selected='';onChange([],null,null)};
 async function refresh(){
  const seq=++generation,previous=selected||lastSelected;choices=[];onChange([],null,null);
  try{
   if(!auth)auth=(await timed(loadSDK())).createAuthClient(AUTH);
   const session=await timed(auth.getSession()),current=actor(session);
   if(!current)throw Error('Entre pelo Portal AnnA One.');
   if(expected&&(expected.id!==current.id||expected.email!==current.email))throw Error('A sessão mudou. Reabra pelo Portal.');
   expected=current;
   let token=session?.data?.session?.access_token||session?.data?.session?.token;
   if(tokenSubject(token)!==current.id){
    for(const k of ['getJWTToken','getJwtToken','token'])if(typeof auth[k]==='function'){try{token=jwtFrom(await timed(auth[k]()));if(tokenSubject(token)===current.id)break}catch{}}
   }
   if(tokenSubject(token)!==current.id){
    const res=await fetcher(AUTH+'/token',{credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('Credencial indisponível.');token=jwtFrom(await res.json())
   }
   if(tokenSubject(token)!==current.id)throw Error('Credencial de outra conta.');
   const res=await fetcher(CONTEXT,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
   if(!res.ok)throw Error('Autorização central indisponível ou negada.');
   const next=scopedContext(await res.json(),current.id),after=actor(await timed(auth.getSession()));
   if(!after||after.id!==current.id||after.email!==current.email||generation!==seq)throw Error('Sessão alterada.');
   choices=next;selected=canUse(next,previous)?previous:next.length===1?next[0].id:'';lastSelected=selected;
   onChange(choices,selected,selected?{userId:expected.id,organizationId:selected,role:choices.find(i=>i.id===selected).role}:null);return {token,choices,selected};
  }catch(e){if(generation===seq)clear();throw e}
 }
 function select(id){selected=canUse(choices,id)?id:'';lastSelected=selected;onChange(choices,selected,selected?{userId:expected.id,organizationId:selected,role:choices.find(i=>i.id===selected).role}:null)}
 async function authorize(id){const result=await refresh();if(!canUse(result.choices,id)||result.selected!==id)throw Error('Organização não autorizada.');return {token:result.token,organizationId:id}}
 return {refresh,clear,select,authorize,selected:()=>selected};
}
export function bindScope({access,select,status,apply}){
 const label=document.createElement('label');label.textContent='Organização';label.htmlFor=select.id;
 const picker=document.createElement('div');picker.className='eduplay-scope-picker';picker.hidden=true;picker.append(label,select);
 status.after(picker);
 const text=document.createElement('span');text.setAttribute('role','status');picker.append(text);
 return {render(choices,id){select.replaceChildren(new Option('Selecione a organização',''),...choices.map(i=>new Option(i.name+' · '+({master:'Master',institution_admin:'Administrador',teacher:'Professor',manager:'Coordenador'}[i.role]),i.id)));select.value=id||'';picker.hidden=!choices.length;
 text.textContent=id?'Acesso autorizado pelo Portal. Acervo atual permanece local.':choices.length?'Selecione a organização autorizada.':'';
 apply(Boolean(id));
 },picker}
}
export function observeSession(access){
 window.addEventListener('pageshow',e=>{if(e.persisted)void access.refresh().catch(()=>{})});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)access.clear();else void access.refresh().catch(()=>{})});
 window.addEventListener('focus',()=>{if(!document.hidden)void access.refresh().catch(()=>{})});
 // BroadcastChannel covers same-origin tabs only; revalidation covers Portal account changes.
 try{const ch=new BroadcastChannel('anna-portal-session-v1');ch.onmessage=e=>{if(e.data==='signed-out')access.clear()}}catch{}
}
