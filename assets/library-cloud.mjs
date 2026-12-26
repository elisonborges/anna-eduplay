export const LIBRARY_URL='https://anna-one-auditoria.elisonborg.workers.dev/v1/eduplay/library';
export async function cloudLibrary({authorize,organizationId,method='GET',payload,fetcher=fetch}){
 const result=await authorize(organizationId);
 if(result.organizationId!==organizationId||typeof result.token!=='string')throw Error('Organização alterada');
 const url=new URL(LIBRARY_URL);url.searchParams.set('organization',organizationId);
 const response=await fetcher(url,{method,headers:{Authorization:'Bearer '+result.token,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:JSON.stringify(payload)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(response.status===409)throw Error('Há uma versão mais recente na nuvem. Recupere-a antes de enviar outra cópia.');
 if(!response.ok)throw Error('Acervo em nuvem indisponível ou não autorizado (HTTP '+response.status+').');
 const data=await response.json();if(!Number.isSafeInteger(data.revision)||data.revision<0)throw Error('Resposta inválida');
 return data;
}
