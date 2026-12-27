// Deterministic classroom preparation; not an assessment, publication or reservation.
import {actorAllowed} from './interactive-games.mjs?v=8';
import {filterRecords} from './workspace-catalog.mjs?v=16';
export const GOALS={review:'Revisar conteúdos',explain:'Apresentar um conteúdo',assess:'Verificar aprendizagem',practice:'Praticar / criar',collaborate:'Trabalhar em equipe'};
export const RESOURCES={online:'Internet e dispositivos',offline:'Dispositivos preparados para uso offline',projection:'Um computador e projetor',cards:'Professor com cartões impressos',lan:'Rede local com servidor Stop preparado'};
export const MODES={individual:'Individual',team:'Duplas / equipes',collective:'Turma reunida'};
export const DURATIONS=[15,20,30,40,50,60];
const roles=['master','teacher','institution_admin','manager'];
const CATALOG={
 quiz:{label:'Quiz Arena',kind:'quiz',section:'gamelab'},
 live:{label:'EduPlay Live',kind:'quiz',section:'gamelab',path:'../../live/'},
 card:{label:'CardScan',kind:'quiz',section:'gamelab',path:'#cardScan'},
 game:{label:'Interactive Games',kind:'game',section:'interactiveGames'},
 mission:{label:'Mission Lab',kind:'mission',section:'missionLab'},
 lesson:{label:'Interactive Lessons',kind:'lesson',section:'interactiveLessons'},
 study:{label:'Study Lab',kind:'study',section:'studyLab'},
 stop:{label:'Stop Arena online',path:'../../stop-arena/online/'},
 lan:{label:'Stop Arena LAN',path:'../../stop-arena/lan/'}
};
const ranks={
 review:['study','quiz','live','game','card','lesson','stop','lan','mission'],
 explain:['lesson','mission','game','quiz','card','study','live','stop','lan'],
 assess:['card','live','quiz','study','game','lesson','mission','stop','lan'],
 practice:['mission','game','quiz','study','lesson','card','live','stop','lan'],
 collaborate:['stop','lan','mission','live','game','lesson','quiz','card','study']
};
function permitted(identity,choices){return !!(identity&&roles.includes(identity.role)&&typeof identity.userId==='string'&&identity.userId&&choices?.some(c=>c.id===identity.organizationId&&c.role===identity.role))}
export function recommendations({goal,resource,mode,minutes,units},identity,choices){
 if(!permitted(identity,choices))return [];
 if(!Object.hasOwn(GOALS,goal)||!Object.hasOwn(RESOURCES,resource)||!Object.hasOwn(MODES,mode)||!DURATIONS.includes(minutes)||!Number.isInteger(units)||units<1||units>200)throw Error('Confira os parâmetros da aula.');
 const pilot=actorAllowed(identity,choices),ids=new Set();
 if(resource==='cards'){if(pilot&&units<=100)ids.add('card')}
 else if(resource==='lan'){if(pilot&&units<=6&&mode!=='collective')ids.add('lan');ids.add('quiz');if(pilot)for(const k of ['game','mission','lesson','study'])ids.add(k)}
 else if(resource==='projection'){ids.add('quiz');if(pilot)for(const k of ['lesson','game','mission','study'])ids.add(k)}
 else if(resource==='offline'){ids.add('quiz');if(pilot)for(const k of ['game','mission','lesson','study'])ids.add(k)}
 else if(resource==='online'){
  ids.add('quiz');if(pilot){for(const k of ['game','mission','lesson','study'])ids.add(k);
   if(identity.role==='master'&&units<=100&&mode!=='collective')ids.add('live');
   if(units<=50&&mode!=='collective')ids.add('stop');
  }
 }
 return ranks[goal].filter(id=>ids.has(id)).map(id=>{
  const info=CATALOG[id],portable=['offline','lan'].includes(resource)||(id==='quiz'&&resource==='online');
  let route=info.path,prepare,deliver,review,why;
  if(id==='live'){
   why='Partida sincronizada, com placar por participação.';prepare='Confira um quiz salvo e teste a internet de todos os dispositivos. Defina o tempo e o modo de participação.';
   deliver='Abra EduPlay Live, escolha o mesmo quiz, crie a sala manualmente e informe o PIN de seis dígitos. '+(mode==='team'?'Monte equipes de 2 a 8 integrantes. ':'')+'Limite técnico: 100 participações.';
   review='Encerre a sala, confira o placar e, se desejar, guarde um resumo anônimo no dispositivo.';
  }else if(id==='card'){
   why='Respostas por cartões, sem exigir dispositivo de cada aluno.';prepare='Escolha um quiz ativo com 1 a 50 questões. Imprima e confira até 100 cartões A4; teste a câmera ou a entrada manual do professor.';
   deliver='Entre em CardScan, selecione o quiz e crie a sessão. Confirme as respostas antes de avançar.';
   review='Encerre a sessão e confira acertos, cobertura e respostas ausentes. Não confunda ausência com erro.';
  }else if(id==='stop'||id==='lan'){
   why=id==='stop'?'Rodadas de palavras com conferência coletiva.':'Partida em rede local, sem internet durante a rodada.';
   prepare=id==='lan'?'Valide previamente o servidor local Windows e conecte todos à mesma rede. Limite técnico: 6 participantes; laboratório físico ainda a homologar.':'Confira categorias, regras e conexão. Limite técnico: 50 participantes online.';
   deliver=id==='lan'?'Use o endereço do computador anfitrião, não o site público como servidor. Crie sala e compartilhe o PIN local.':'Abra Stop Arena online, crie sala privada manualmente e informe o PIN de sete caracteres aos participantes.';
   review='Faça a conferência e votação das respostas, encerre e consulte o placar. Não é nota formal.';
  }else{
   const label=info.label;
   why={quiz:'Questões com gabarito e prática individual ou mediada.',game:'Prática por associação, memória ou classificação.',mission:'Atividade em etapas, incluindo tarefas práticas e desafios.',lesson:'Explicação e reflexão em sequência, com atividades incorporadas.',study:'Revisão com cartões e prática individual.'}[id];
   prepare='Selecione uma atividade ativa do acervo ou crie em '+label+'. Revise conteúdo, instruções e gabaritos.';
   if(resource==='projection'){deliver='Use a prévia ou jogador no computador do professor e conduza a turma pelo projetor. Não haverá placar por aluno.';}
   else if(portable){route='../../offline/';prepare+=' Exporte “Pacote offline” e prepare cada dispositivo enquanto houver internet.';deliver='Abra o Modo offline em cada dispositivo preparado e importe o arquivo de prática. Teste antes de desconectar. O arquivo não é revogável e contém gabarito.';}
   else{deliver='No acervo, publique um link revogável, escolha a validade e confira a prévia. Compartilhe somente com a turma autorizada.';}
   review=id==='study'?'Confira o progresso de revisão no dispositivo; discuta dúvidas.': 'Converse sobre respostas e evidências da prática. A atividade não lança nota oficial automaticamente.';
  }
  const classroom=pilot&&resource==='online'&&['quiz','game','lesson','mission','study'].includes(id);
  return {id,...info,route,why,prepare,deliver,review,classroom}
 });
}
export function segments(minutes){if(!DURATIONS.includes(minutes))throw Error('Duração inválida.');const start=Math.max(3,Math.round(minutes*.2)),end=Math.max(3,Math.round(minutes*.15));return [{label:'Orientação',minutes:start},{label:'Atividade',minutes:minutes-start-end},{label:'Fechamento',minutes:end}]}
export function matchingActivities(rows,option,query=''){if(!option?.kind)return [];return filterRecords(rows,{query,kind:option.kind,state:'active',sort:'updated'})}
