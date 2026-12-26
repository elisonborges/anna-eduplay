// Shared Mission Lab format, also included verbatim in the Worker release.
export const MISSION_FORMAT='anna-eduplay-mission-v1',MISSION_TYPES=['task','quiz','game','robot'];
export const MISSION_LIMIT=40;
const missionText=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo vazio ou acima do limite.');return x.trim()};
const missionInt=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
export function robotMove(board,state,command){
 if(!['F','L','R'].includes(command))return {error:'Comando inválido.'};
 const directions=['N','E','S','W'],dir=directions.indexOf(state.direction);
 if(command==='L'||command==='R')return {...state,direction:directions[(dir+(command==='L'?3:1))%4]};
 const row=Math.floor((state.cell-1)/5),col=(state.cell-1)%5,delta=[[-1,0],[0,1],[1,0],[0,-1]][dir],r=row+delta[0],c=col+delta[1];
 if(r<0||r>=5||c<0||c>=5)return {error:'O robô saiu do tabuleiro.'};
 const cell=r*5+c+1;if(board.obstacles.includes(cell))return {error:'O robô encontrou um obstáculo.'};return {cell,direction:state.direction};
}
export function robotProgram(board,commands){
 if(!Array.isArray(commands)||!commands.length||commands.length>board.maxCommands)return {ok:false,error:'Informe de 1 a '+board.maxCommands+' comandos.',trail:[]};
 let state={cell:board.start,direction:board.direction};const trail=[state];
 for(const cmd of commands){const next=robotMove(board,state,cmd);if(next.error)return {ok:false,error:next.error,trail};state=next;trail.push(state)}
 return {ok:state.cell===board.goal,error:state.cell===board.goal?'':'O robô ainda não chegou ao destino.',trail};
}
export function robotReachable(board){
 const queue=[{cell:board.start,direction:board.direction,depth:0}],seen=new Set();
 for(let i=0;i<queue.length;i++){const a=queue[i],key=a.cell+':'+a.direction;if(seen.has(key))continue;seen.add(key);if(a.cell===board.goal)return true;if(a.depth>=board.maxCommands)continue;
  for(const cmd of ['F','L','R']){const b=robotMove(board,a,cmd);if(!b.error)queue.push({...b,depth:a.depth+1})}}
 return false;
}
export function normalizeBoard(x){
 if(!x||!missionInt(x.start,1,25)||!missionInt(x.goal,1,25)||x.start===x.goal||!['N','E','S','W'].includes(x.direction)||!missionInt(x.maxCommands,1,20)||!Array.isArray(x.obstacles)||x.obstacles.length>12||x.obstacles.some(o=>!missionInt(o,1,25)||o===x.start||o===x.goal)||new Set(x.obstacles).size!==x.obstacles.length)throw Error('Tabuleiro inválido: use células 1 a 25 e até 12 obstáculos distintos.');
 const board={start:x.start,goal:x.goal,direction:x.direction,maxCommands:x.maxCommands,obstacles:[...x.obstacles].sort((a,b)=>a-b)};
 if(!robotReachable(board))throw Error('Não há caminho até o destino com esse limite de comandos.');return board;
}
function missionResource(value){
 if(value==null||value==='')return '';
 try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.hostname==='labpc.annaone.com.br'&&!u.port&&u.href.length<=240)return u.href}catch{}
 throw Error('Use apenas um endereço HTTPS de atividade do LabPC (sem parâmetros).');
}
export function missionQuiz(x){
 if(!x||!Array.isArray(x.questions)||x.questions.length<1||x.questions.length>10)throw Error('Escolha um quiz com 1 a 10 perguntas.');
 return {title:missionText(x.title,100),questions:x.questions.map(q=>{if(!q||!Array.isArray(q.options)||![2,4].includes(q.options.length)||!missionInt(q.correct,0,q.options.length-1))throw Error('Pergunta sem gabarito válido.');return {prompt:missionText(q.prompt,300),options:q.options.map(a=>missionText(a,180)),correct:q.correct}})};
}
export function sanitizeMission(x,gameSanitizer){
 if(!x||x.format!==MISSION_FORMAT||!Array.isArray(x.steps)||x.steps.length<1||x.steps.length>8)throw Error('Informe de uma a oito etapas.');
 const title=missionText(x.title,100),objective=missionText(x.objective,300),subject=missionText(x.subject,80,true),grade=missionText(x.grade,60,true);
 const steps=x.steps.map(s=>{
  if(!s||!MISSION_TYPES.includes(s.type))throw Error('Tipo de etapa inválido.');
  const base={type:s.type,title:missionText(s.title,80),instructions:missionText(s.instructions,300)};
  if(s.type==='task'){if(!Array.isArray(s.items)||s.items.length<1||s.items.length>6)throw Error('Informe de um a seis itens de verificação.');const items=s.items.map(i=>missionText(i,140));if(new Set(items.map(i=>i.toLocaleLowerCase('pt-BR'))).size!==items.length)throw Error('Itens repetidos.');return {...base,items,resource:missionResource(s.resource)}}
  if(s.type==='quiz')return {...base,quiz:missionQuiz(s.quiz)};
  if(s.type==='game')return {...base,game:gameSanitizer(s.game)};
  return {...base,board:normalizeBoard(s.board)};
 });
 const result={format:MISSION_FORMAT,title,objective,subject,grade,steps};
 if(new TextEncoder().encode(JSON.stringify(result)).length>48000)throw Error('Missão acima do limite de conteúdo.');return result;
}
