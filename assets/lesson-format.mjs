// Shared Interactive Lessons validation; included verbatim in the Live Worker.
export const LESSON_FORMAT='anna-eduplay-lesson-v1',LESSON_LIMIT=40,LESSON_TYPES=['reading','reflection','quiz','game'];
const lessonText=(x,max,optional=false)=>{if(optional&&(x==null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.trim().length>max)throw Error('Campo vazio ou acima do limite.');return x.trim()};
export function sanitizeLesson(x,gameSanitizer,quizSanitizer){
 if(!x||x.format!==LESSON_FORMAT||!Array.isArray(x.steps)||x.steps.length<1||x.steps.length>12)throw Error('Informe de uma a doze páginas.');
 const title=lessonText(x.title,100),objective=lessonText(x.objective,300),subject=lessonText(x.subject,80,true),grade=lessonText(x.grade,60,true);
 const steps=x.steps.map(s=>{
  if(!s||!LESSON_TYPES.includes(s.type))throw Error('Tipo de página inválido.');
  const base={type:s.type,title:lessonText(s.title,80),instructions:lessonText(s.instructions,1200)};
  if(s.type==='quiz')return {...base,quiz:quizSanitizer(s.quiz)};
  if(s.type==='game')return {...base,game:gameSanitizer(s.game)};
  if(s.type==='reflection')return {...base,prompt:lessonText(s.prompt,300)};
  let resource='';
  if(s.resource){try{const u=new URL(s.resource);if(u.protocol==='https:'&&u.hostname==='labpc.annaone.com.br'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href.length<=240)resource=u.href}catch{}if(!resource)throw Error('Use um endereço HTTPS de atividade do LabPC (sem parâmetros).')}
  return {...base,example:lessonText(s.example,600,true),resource};
 });
 const result={format:LESSON_FORMAT,title,objective,subject,grade,steps};
 if(new TextEncoder().encode(JSON.stringify(result)).length>48000)throw Error('Aula acima do limite de conteúdo.');return result;
}
