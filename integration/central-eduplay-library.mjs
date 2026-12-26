// Additive private endpoint; the existing context resolver validates JWT and institutional release.
export async function eduplayLibrary(request,env,deps){
 const url=new URL(request.url);if(url.pathname!=='/v1/eduplay/library')return null;
 const origin=request.headers.get('Origin'),headers={'Cache-Control':'no-store','Vary':'Origin'};
 if(origin==='https://eduplay.annaone.com.br'||origin==='https://annaone.com.br'){
  Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'})
 }
 const reply=(data,status=200)=>Response.json(data,{status,headers});
 if(origin&&!headers['Access-Control-Allow-Origin'])return reply({error:'origin'},403);
 if(request.method==='OPTIONS')return origin?new Response(null,{status:204,headers}):reply({error:'origin'},403);
 if(!['GET','POST'].includes(request.method))return reply({error:'method'},405);
 const contextUrl=new URL(request.url);contextUrl.pathname='/v1/eduplay/context';contextUrl.search='';
 const access=await deps.eduplayContext(new Request(contextUrl,{headers:request.headers}),env,deps);
 if(!access?.ok)return reply({error:'authorization'},access?.status||503);
 const ctx=await access.json(),org=url.searchParams.get('organization');
 if(!ctx.authenticated||!ctx.institutions.some(i=>i.id===org)||!ctx.user_id)return reply({error:'scope'},403);
 try{
  const sql=deps.sqlFactory(env.DATABASE_URL);
  if(request.method==='GET'){
   const rows=await sql`SELECT revision,snapshot,created_at FROM eduplay.read_library(${org}::uuid,${ctx.user_id}::uuid)`;
   const row=rows[0];return reply(row?{revision:Number(row.revision),snapshot:row.snapshot,created_at:row.created_at}:{revision:0,snapshot:null});
  }
  const limit=2*1024*1024;
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'content-type'},415);
  if(Number(request.headers.get('Content-Length'))>limit)return reply({error:'size'},413);
  const reader=request.body?.getReader();if(!reader)return reply({error:'body'},400);
  const decoder=new TextDecoder('utf-8',{fatal:true});let raw='',size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();return reply({error:'size'},413)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}catch{return reply({error:'invalid body'},400)}
  let data;try{data=JSON.parse(raw)}catch{return reply({error:'invalid json'},400)}
  const qok=q=>q&&typeof q.prompt==='string'&&q.prompt.trim()&&Array.isArray(q.options)&&q.options.length===(q.type==='boolean'?2:4)&&q.options.every(v=>typeof v==='string'&&v.trim())&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length;
  const s=data?.snapshot;
  if(!Number.isSafeInteger(data?.expectedRevision)||data.expectedRevision<0||!s||!Array.isArray(s.quizzes)||s.quizzes.length>500||!Array.isArray(s.questions)||s.questions.length>2000||!s.quizzes.every(x=>x&&typeof x.title==='string'&&x.title.trim()&&Array.isArray(x.questions)&&x.questions.length&&x.questions.length<=200&&x.questions.every(qok))||!s.questions.every(qok)||!(s.draft===null||s.draft&&typeof s.draft==='object'&&!Array.isArray(s.draft)))return reply({error:'invalid snapshot'},400);
  // Whitelist the three authoring collections; identity is never supplied by client.
  const snapshot=JSON.stringify({quizzes:s.quizzes,questions:s.questions,draft:s.draft});
  const rows=await sql`SELECT result,revision,created_at FROM eduplay.append_library(${org}::uuid,${ctx.user_id}::uuid,${data.expectedRevision}::bigint,${snapshot}::jsonb)`;
  const row=rows[0];return reply({result:row.result,revision:Number(row.revision),created_at:row.created_at},row.result==='conflict'?409:200);
 }catch{return reply({error:'library unavailable'},503)}
}
