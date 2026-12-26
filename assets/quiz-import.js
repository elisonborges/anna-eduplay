/* Shared, additive import for local EduPlay quizzes. No mutation before validation. */
(function(root){
  'use strict';
  const KEY='anna-eduplay-quizzes-v1';
  const TIMES=[10,15,20,30,45,60,90,120], POINTS=[1,2,3];
  function normalize(q){
    if(!q||typeof q.title!=='string'||!q.title.trim()||
       !Array.isArray(q.questions)||!q.questions.length||
       !q.questions.every(p=>p&&typeof p.prompt==='string'&&p.prompt.trim()&&
         Array.isArray(p.options)&&p.options.length===(p.type==='boolean'?2:4)&&
         p.options.every(x=>typeof x==='string'&&x.trim())&&Number.isInteger(p.correct)&&
         p.correct>=0&&p.correct<p.options.length)) throw Error('Arquivo sem quizzes válidos');
    return {title:q.title.slice(0,180),subject:typeof q.subject==='string'?q.subject.slice(0,180):'',
      questions:q.questions.map(p=>({prompt:p.prompt,type:p.type==='boolean'?'boolean':'multiple',
        difficulty:['easy','medium','hard'].includes(p.difficulty)?p.difficulty:'medium',
        options:p.options.slice(),correct:p.correct,
        timeLimit:TIMES.includes(Number(p.timeLimit))?Number(p.timeLimit):30,
        pointsMultiplier:POINTS.includes(Number(p.pointsMultiplier))?Number(p.pointsMultiplier):1}))};
  }
  function importQuizzes(storage,data,makeId){
    const incoming=Array.isArray(data)?data:data?.quizzes;
    if(!Array.isArray(incoming)||!incoming.length||incoming.length>500)throw Error('Arquivo sem quizzes válidos (limite de 500)');
    const items=incoming.map(normalize);
    const existing=JSON.parse(storage.getItem(KEY)??'[]');
    if(!Array.isArray(existing))throw Error('Acervo local inválido; exporte uma cópia antes de tentar novamente');
    const signatures=new Set(),ids=new Set();
    for(const item of existing){
      if(item&&typeof item.id==='string')ids.add(item.id);
      try{signatures.add(JSON.stringify(normalize(item)))}catch{/* Keep legacy entries unchanged. */}
    }
    const current=existing.slice();let added=0;
    for(const item of items){
      const signature=JSON.stringify(item);
      if(signatures.has(signature))continue;
      const id=makeId();
      if(typeof id!=='string'||!id||ids.has(id))throw Error('Não foi possível gerar um identificador único');
      current.push({id,...item});ids.add(id);signatures.add(signature);added++;
    }
    if(added)storage.setItem(KEY,JSON.stringify(current));
    return {quizzes:current,added,skipped:items.length-added};
  }
  const api={importQuizzes};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AnnaQuizImport=Object.freeze(api);
})(globalThis);
