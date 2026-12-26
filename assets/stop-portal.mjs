import {createPortalAccess,tokenSubject} from './portal-access.mjs?v=6';
export const PORTAL_LOGIN='https://annaone.com.br/app/login-neon.html';
export function stopPortalClient({access=createPortalAccess(),now=()=>Date.now()}={}){
 let cached=null,pending=null;
 function clear(){cached=null;access.clear()}
 async function credential({readOnly=false}={}){
  if(readOnly&&cached&&cached.until>now()&&tokenSubject(cached.token,now()))return {...cached,until:undefined};
  // Concurrent UI refreshes coalesce; every management action requests fresh central context.
  if(!pending)pending=(async()=>{
   const r=await access.refresh(),pilots=r.choices.filter(x=>x.name==='AnnA One');
   if(pilots.length!==1||!['master','institution_admin','teacher','manager'].includes(pilots[0].role))throw Error('A organização AnnA One não está autorizada para esta conta.');
   const i=pilots[0];access.select(i.id);
   if(!tokenSubject(r.token,now()))throw Error('Sessão do Portal expirada.');
   cached={token:r.token,organizationId:i.id,until:now()+15000};
   return {token:r.token,organizationId:i.id};
  })().finally(()=>{pending=null});
  try{return await pending}catch(e){cached=null;throw e}
 }
 return {credential,clear};
}
let client;
export function centralStopPortal(){
 if(!client){
  client=stopPortalClient();
  if(typeof document!=='undefined'){
   document.addEventListener('visibilitychange',()=>{if(document.hidden)client.clear()});
   try{new BroadcastChannel('anna-portal-session-v1').onmessage=e=>{if(e.data==='signed-out')client.clear()}}catch{}
  }
 }
 return client;
}
