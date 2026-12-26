// AnnA Interactive Games: typed reusable activities, no network or player tracking.
export const FORMAT='anna-eduplay-interactive-v1';
export const TYPES={association:'Associação',memory:'Memória',classification:'Classificação'};
const clone=x=>JSON.parse(JSON.stringify(x));
const text=(x,max)=>{if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo vazio ou acima do limite.');return x.trim()};
const optional=(x,max)=>x==null||x===''?'':text(x,max);
const norm=x=>x.normalize('NFKC').trim().toLocaleLowerCase('pt-BR');
const distinct=x=>new Set(x.map(norm)).size===x.length;
export const DEMO=Object.freeze({format:FORMAT,type:'association',title:'Comandos do robô',subject:'Educação Tecnológica',grade:'2º ano',instructions:'Associe cada comando à seta correspondente. Escolha um comando e depois uma seta.',entries:[{left:'Avançar',right:'↑'},{left:'Virar à esquerda',right:'←'},{left:'Virar à direita',right:'→'}]});
export function normalizeActivity(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(TYPES,input.type))throw Error('Tipo de atividade não reconhecido.');
 const type=input.type,title=text(input.title,80),instructions=text(input.instructions,240),subject=optional(input.subject,60),grade=optional(input.grade,40);
 if(!Array.isArray(input.entries)||input.entries.length<2||input.entries.length>(type==='classification'?20:12))throw Error(type==='classification'?'Informe de 2 a 20 itens.':'Informe de 2 a 12 pares.');
 const entries=input.entries.map(x=>({left:text(x?.left,80),right:text(x?.right,80)}));
 if(!distinct(entries.map(x=>x.left)))throw Error('Os itens da primeira coluna não podem se repetir.');
 if(type!=='classification'&&!distinct(entries.map(x=>x.right)))throw Error('Cada par precisa de uma correspondência exclusiva.');
 if(type==='classification'){
  const groups=[...new Set(entries.map(x=>x.right))];
  if(groups.length<2||groups.length>8||!distinct(groups))throw Error('Informe de 2 a 8 grupos distintos, usando sempre o mesmo nome para cada grupo.');
 }
 // No author identifiers, private metadata, layout HTML or arbitrary fields.
 return {format:FORMAT,type,title,instructions,subject,grade,entries};
}
export function shuffle(values,random=Math.random){
 const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;
}
export function newGame(input,random=Math.random){
 const activity=normalizeActivity(input),pairs=activity.entries.map((e,i)=>({...e,id:String(i)}));
 const cards=shuffle(pairs.flatMap(p=>[{id:p.id+'-l',pair:p.id,side:'left',label:p.left},{id:p.id+'-r',pair:p.id,side:'right',label:p.right}]),random);
 const groups=[...new Set(pairs.map(e=>e.right))].map((label,i)=>({id:String(i),label}));
 return {activity,pairs,cards,groups,leftOrder:shuffle(pairs.map(p=>p.id),random),rightOrder:shuffle(pairs.map(p=>p.id),random),matched:[],selected:null,mismatch:null,attempts:0,message:'',finished:false};
}
function grade(state,id,valid){
 const matched=valid?[...state.matched,id]:state.matched;
 return {...state,matched,attempts:state.attempts+1,selected:null,mismatch:null,finished:matched.length===state.pairs.length,message:valid?'Muito bem! Correspondência correta.':'Ainda não. Tente novamente.'};
}
export function choose(state,{kind,id}){
 if(state.finished)return state;
 if(kind==='clear')return {...state,selected:null,mismatch:null,message:''};
 if(state.activity.type==='memory'){
  if(kind!=='card')return state;
  const card=state.cards.find(x=>x.id===id);if(!card||state.matched.includes(card.pair))return state;
  if(state.mismatch)return {...state,selected:card.id,mismatch:null,message:''};
  if(!state.selected)return {...state,selected:card.id,message:'Escolha a carta correspondente.'};
  if(state.selected===card.id)return state;
  const first=state.cards.find(x=>x.id===state.selected),correct=first.pair===card.pair&&first.side!==card.side;
  if(correct)return grade(state,card.pair,true);
  return {...state,selected:null,mismatch:[first.id,card.id],attempts:state.attempts+1,message:'As cartas não formam um par. Escolha outra carta para continuar.'};
 }
 if(kind==='left'&&state.pairs.some(p=>p.id===id)&&!state.matched.includes(id))return {...state,selected:id,message:'Agora escolha a correspondência.'};
 if(!state.selected)return state;
 const pair=state.pairs.find(p=>p.id===state.selected);if(!pair)return state;
 if(state.activity.type==='association'&&kind==='right'&&state.pairs.some(p=>p.id===id)&&!state.matched.includes(id))return grade(state,pair.id,pair.id===id);
 if(state.activity.type==='classification'&&kind==='group'&&state.groups.some(g=>g.id===id))return grade(state,pair.id,state.groups.find(g=>g.id===id).label===pair.right);
 return state;
}
function encode(bytes){let str='';for(const b of bytes)str+=String.fromCharCode(b);return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
export function shareFragment(game){
 const snapshot=normalizeActivity(game);const encoded=encode(new TextEncoder().encode(JSON.stringify(snapshot)));
 if(encoded.length>8192)throw Error('O conteúdo excede o tamanho de um link; reduza os textos.');
 return '#j='+encoded;
}
export function readFragment(fragment){
 if(typeof fragment!=='string'||!/^#j=[A-Za-z0-9_-]{1,8192}$/.test(fragment))throw Error('Link de atividade inválido.');
 try{const x=fragment.slice(3).replace(/-/g,'+').replace(/_/g,'/');const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(x.padEnd(Math.ceil(x.length/4)*4,'=')),c=>c.charCodeAt(0))));
 if(data.format!==FORMAT)throw Error('Formato incompatível.');return normalizeActivity(data)}catch{throw Error('Não foi possível abrir esta atividade. Solicite outro link ao professor.')}
}
export function actorAllowed(identity,choices){
 return Boolean(identity&&['master','teacher','institution_admin','manager'].includes(identity.role)&&Array.isArray(choices)&&choices.filter(x=>x.name==='AnnA One').length===1&&choices.some(x=>x.id===identity.organizationId&&x.name==='AnnA One'&&x.role===identity.role));
}
function validateRecord(x){
 if(!x||typeof x.id!=='string'||!x.id||!Number.isInteger(x.version)||x.version<1||x.version>100000||!Number.isFinite(Date.parse(x.createdAt))||!Number.isFinite(Date.parse(x.updatedAt)))throw Error('Registro de jogo inválido; nenhuma alteração realizada.');
 normalizeActivity(x);return x;
}
export function readGames(vault){
 const raw=vault.read().interactiveGames;
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>200||new Set(raw.map(x=>x?.id)).size!==raw.length)throw Error('Acervo de jogos inválido; preserve a cópia.');
 return raw.map(validateRecord);
}
export function saveGame(vault,input,{id,expectedVersion=0,makeId=()=>crypto.randomUUID(),now=new Date().toISOString()}={}){
 const data=normalizeActivity(input),base=vault.read(),games=readGames(vault),previous=id?games.find(x=>x.id===id):undefined;
 if(id&&(!previous||previous.version!==expectedVersion||previous.archivedAt))throw Error('Atividade alterada ou arquivada. Reabra antes de salvar.');
 if(!id&&games.length>=200)throw Error('Limite local de 200 registros atingido.');
 if(!id)id=makeId();
 if(!id||!previous&&games.some(x=>x.id===id))throw Error('Identificador já utilizado.');
 const record={...data,id,version:previous?previous.version+1:1,createdAt:previous?.createdAt||now,updatedAt:now,archivedAt:null};
 const next=previous?games.map(x=>x.id===id?record:x):[...games,record];
 vault.replace({interactiveGames:next},base.revision);
 return record;
}
export function setArchived(vault,id,archived,{version,now=new Date().toISOString()}={}){
 const base=vault.read(),games=readGames(vault),prior=games.find(x=>x.id===id);
 if(!prior||prior.version!==version)throw Error('Atividade foi alterada em outra aba.');
 const next={...prior,archivedAt:archived?now:null,updatedAt:now,version:prior.version+1};
 vault.replace({interactiveGames:games.map(x=>x.id===id?next:x)},base.revision);return next;
}
export function copyActivity(vault,id,makeId){
 const record=readGames(vault).find(x=>x.id===id);if(!record)throw Error('Atividade indisponível.');
 return saveGame(vault,{...record,title:(record.title.slice(0,70)+' (cópia)')},{makeId});
}
export function importGames(vault,data,{makeId=()=>crypto.randomUUID()}={}){
 const incoming=Array.isArray(data?.interactiveGames)?data.interactiveGames:Array.isArray(data?.games)?data.games:null;
 if(!incoming||incoming.length>200)throw Error('Backup de jogos inválido.');
 // Validate all before one atomic vault update. No replacement or identity transfer.
 const entries=incoming.map(validateRecord),old=vault.read(),existing=readGames(vault),seen=new Set(existing.map(x=>JSON.stringify(normalizeActivity(x)))),next=[...existing];let added=0;
 for(const x of entries){const game=normalizeActivity(x),key=JSON.stringify(game);if(seen.has(key))continue;const id=makeId();if(!id||next.some(y=>y.id===id))throw Error('Identificador duplicado.');
  next.push({...game,id,version:1,createdAt:x.createdAt,updatedAt:new Date().toISOString(),archivedAt:x.archivedAt||null});seen.add(key);added++}
 if(next.length>200)throw Error('Limite local de registros. Nenhum item importado.');
 if(added)vault.replace({interactiveGames:next},old.revision);return added;
}
