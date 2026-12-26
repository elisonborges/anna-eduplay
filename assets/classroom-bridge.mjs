// An explicit transfer of a revocable capability to the Classroom review screen.
// The bearer/token never enters a query string. Classroom independently authorizes the publication.
export const CLASSROOM_ORIGIN='https://anna-classroom.elisonborg.workers.dev';
const paths=new Set(['/interactive-games/','/mission-lab/','/interactive-lessons/','/study-lab/']);
export function validClassroomResource(url){try{const u=new URL(url);return u.origin==='https://eduplay.annaone.com.br'&&paths.has(u.pathname)&&!u.username&&!u.password&&!u.search&&/^#p=[a-f0-9]{64}$/.test(u.hash)?u.href:null}catch{return null}}
export function shareClassroomResource({url,organizationId,current=()=>true,onStatus=()=>{}}){
 const target=validClassroomResource(url);
 if(!target||typeof organizationId!=='string'||!organizationId||!current()){onStatus('Selecione uma publicação revogável e uma organização autorizada.',true);return}
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('');
 const popup=window.open(CLASSROOM_ORIGIN+'/?share_nonce='+nonce+'#atividades','_blank');
 if(!popup){onStatus('Permita a abertura do Classroom ou copie o link manualmente.',true);return}
 let attempts=0,timer;
 const stop=()=>{clearInterval(timer);window.removeEventListener('message',received)};
 const received=event=>{if(event.origin!==CLASSROOM_ORIGIN||event.source!==popup||event.data?.type!=='anna-classroom-resource-received'||event.data?.nonce!==nonce)return;stop();onStatus('Link recebido pelo Classroom. Confirme a instituição e a aula de destino. Nenhuma atividade foi disponibilizada automaticamente.')};
 const send=()=>{if(!current()||popup.closed||attempts++>=300){stop();return}popup.postMessage({type:'anna-eduplay-resource',nonce,url:target,organizationId},CLASSROOM_ORIGIN)};
 window.addEventListener('message',received);timer=setInterval(send,600);send();
}
