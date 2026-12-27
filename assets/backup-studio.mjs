import {createBackup,verifyBackup,planRecovery,applyRecovery,MAX_BYTES,LABELS} from './unified-backup.mjs?v=19';
const $=id=>document.getElementById(id);
const date=x=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Fortaleza'}).format(new Date(x));
const editorsOpen=()=>!$('editor').classList.contains('hidden')||['igEditor','mlEditor','ilEditor','slEditor'].some(id=>!$(id).hidden);
export function initBackupStudio(){
 let identity=null,choices=[],generation=0,pending=null,active=false;
 const panel=$('studioBackup'),status=$('backupStatus'),rows=$('backupRows');
 function clear(){pending=null;rows.replaceChildren();$('backupApply').disabled=true;$('backupPreview').hidden=true;$('backupFile').value=''}
 function scope(){if(!identity||!active)throw Error('Selecione a organização autorizada.');return {identity:{...identity},choices:[...choices],generation,vault:window.AnnaScopedLibrary.open(localStorage,identity.userId,identity.organizationId)}}
 function current(c){return active&&identity&&c.generation===generation&&identity.userId===c.identity.userId&&identity.organizationId===c.identity.organizationId}
 function ready(){if(editorsOpen())throw Error('Salve ou feche os editores antes de continuar. Os rascunhos atuais serão preservados.')}
 function preview(plan,verified){
  rows.replaceChildren();for(const item of plan.summary){const row=document.createElement('div');row.className='backup-row';for(const value of [LABELS[item.key],item.added+' a acrescentar',item.existing+' já existentes',item.conflicts+' divergentes']){const cell=document.createElement('span');cell.textContent=value;row.append(cell)}rows.append(row)}
  $('backupDate').textContent='Cópia de '+date(verified.createdAt)+'. Os registros divergentes não serão substituídos.';
  $('backupPreview').hidden=false;$('backupApply').disabled=!plan.summary.some(x=>x.added);
 }
 $('backupDownload').onclick=async()=>{let c;try{c=scope();ready();const data=await createBackup(c.vault,c.identity,c.choices);if(!current(c))return;const blob=new Blob([JSON.stringify(data)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='anna-eduplay-recuperacao-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='Cópia preparada. Guarde-a em HD externo ou computador institucional protegido.'}catch(e){if(!c||current(c))status.textContent=e.message}};
 $('backupFile').onchange=async e=>{const file=e.target.files?.[0];clear();if(!file)return;let c;try{c=scope();ready();if(file.size>MAX_BYTES)throw Error('Arquivo acima de 10 MB.');const verified=await verifyBackup(JSON.parse(await file.text()),c.identity,c.choices);if(!current(c))return;const plan=planRecovery(c.vault,verified,c.identity,c.choices);pending={c,verified,revision:plan.revision};preview(plan,verified);status.textContent='Prévia concluída. Nenhuma alteração realizada.'}catch(err){if(!c||current(c))status.textContent=err.message}};
 $('backupApply').onclick=()=>{const p=pending;if(!p||!current(p.c))return;try{ready();const summary=applyRecovery(p.c.vault,p.verified,p.c.identity,p.c.choices,p.revision),added=summary.reduce((n,x)=>n+x.added,0),conflicts=summary.reduce((n,x)=>n+x.conflicts,0);clear();window.dispatchEvent(new StorageEvent('storage',{key:p.c.vault.key}));status.textContent=added+' registro(s) acrescentado(s). '+conflicts+' divergência(s) preservada(s). Nenhuma publicação ou sincronização realizada.'}catch(e){clear();status.textContent='Restauração interrompida: '+e.message}};
 $('backupCancel').onclick=()=>{clear();status.textContent='Prévia descartada. Nenhum dado alterado.'};
 return {setScope(id,list){generation++;identity=id;choices=list;clear();status.textContent='';panel.hidden=!id;$('backupScope').textContent=id?'Conta e organização selecionadas: '+(list.find(x=>x.id===id.organizationId)?.name??'Organização autorizada')+'.':''},show(value){active=value;if(!value)clear()}};
}
