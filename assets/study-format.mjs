// Shared Study Lab canonical content; embedded verbatim in Live Worker.
export const STUDY_FORMAT='anna-eduplay-study-v1',STUDY_LIMIT=40,STUDY_CARD_LIMIT=30;
const studyText=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo ausente ou acima do limite.');return x.trim()};
export function sanitizeStudy(x){
 if(!x||x.format!==STUDY_FORMAT||!Array.isArray(x.cards)||!x.cards.length||x.cards.length>STUDY_CARD_LIMIT)throw Error('Informe de 1 a 30 cartões.');
 const title=studyText(x.title,100),objective=studyText(x.objective,300),subject=studyText(x.subject,80,true),grade=studyText(x.grade,60,true);
 const cards=x.cards.map(c=>{
  if(!c||!['flash','choice'].includes(c.type))throw Error('Tipo de cartão inválido.');
  const base={type:c.type,prompt:studyText(c.prompt,300),explanation:studyText(c.explanation,500,true)};
  if(c.type==='flash')return {...base,answer:studyText(c.answer,500)};
  if(!Array.isArray(c.options)||![2,4].includes(c.options.length)||!Number.isInteger(c.correct)||c.correct<0||c.correct>=c.options.length)throw Error('Alternativas ou resposta correta inválidas.');
  const options=c.options.map(o=>studyText(o,180));if(new Set(options.map(o=>o.toLocaleLowerCase('pt-BR'))).size!==options.length)throw Error('Alternativas duplicadas.');
  return {...base,options,correct:c.correct};
 });
 const result={format:STUDY_FORMAT,title,objective,subject,grade,cards};
 if(new TextEncoder().encode(JSON.stringify(result)).length>48000)throw Error('Baralho acima do limite.');return result;
}
