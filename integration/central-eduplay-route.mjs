// Additive branch for the production central Worker. Inject dependencies from its live source.
export async function eduplayContext(request,env,{verifyBearer,sqlFactory}){
 const url=new URL(request.url);
 if(url.pathname!=='/v1/eduplay/context')return null;
 const origin=request.headers.get('Origin');
 const headers={'Cache-Control':'no-store','Vary':'Origin'};
 if(origin==='https://eduplay.annaone.com.br'||origin==='https://annaone.com.br'){
  headers['Access-Control-Allow-Origin']=origin;
  headers['Access-Control-Allow-Methods']='GET, OPTIONS';
  headers['Access-Control-Allow-Headers']='Authorization';
 }
 const respond=(data,status=200)=>Response.json(data,{status,headers});
 if(origin&&!headers['Access-Control-Allow-Origin'])return respond({authenticated:false},403);
 if(request.method==='OPTIONS')return origin?new Response(null,{status:204,headers}):respond({authenticated:false},403);
 if(request.method!=='GET')return respond({authenticated:false},405);
 let identity;try{identity=await verifyBearer(request,env)}catch{return respond({authenticated:false},401)}
 if(!env.DATABASE_URL)return respond({authenticated:false},503);
 try{
  const sql=sqlFactory(env.DATABASE_URL);
  const users=await sql`SELECT id,"emailVerified" AS verified,COALESCE(banned,false) AS banned FROM neon_auth."user" WHERE id=${identity.userId}::uuid`;
  const u=users[0];if(!u||u.verified!==true||u.banned!==false)return respond({authenticated:false},403);
  const m=await sql`SELECT EXISTS(SELECT 1 FROM public.platform_admins WHERE user_id=${identity.userId}::uuid) AS ok`;
  const master=m[0]?.ok===true;
  const rows=master?await sql`SELECT i.id,i.name,'master'::text AS role FROM public.institutions i WHERE i.status='active' ORDER BY i.name`:
   await sql`SELECT DISTINCT i.id,i.name,mb.role
   FROM public.memberships mb JOIN public.institutions i ON i.id=mb.institution_id
   JOIN business.master_effective_institution_modules im ON im.institution_id=i.id
   JOIN public.modules mo ON mo.id=im.module_id AND mo.code='anna-eduplay' AND mo.status='available'
   LEFT JOIN public.user_module_permissions up ON up.institution_id=i.id AND up.user_id=mb.user_id AND up.module_id=mo.id
   WHERE mb.user_id=${identity.userId}::uuid AND mb.active=true AND i.status='active' AND im.enabled=true
   AND mb.role IN ('institution_admin','teacher','manager')
   AND (i.parent_institution_id IS NULL OR EXISTS(SELECT 1 FROM public.institutions parent JOIN business.master_effective_institution_modules pim ON pim.institution_id=parent.id AND pim.module_id=mo.id WHERE parent.id=i.parent_institution_id AND parent.status='active' AND pim.enabled=true))
   AND (up.enabled=true OR (mb.role='institution_admin' AND im.manual_enabled=true AND NOT EXISTS(SELECT 1 FROM public.user_module_permissions any_up WHERE any_up.institution_id=i.id AND any_up.user_id=mb.user_id)))
   ORDER BY i.name`;
  return respond({authenticated:true,user_id:String(u.id),master,scope:'eduplay-context-v1',institutions:rows.map(r=>({id:String(r.id),name:r.name,role:r.role}))});
 }catch{return respond({authenticated:false},503)}
}
