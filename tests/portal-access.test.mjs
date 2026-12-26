import test from 'node:test';
import assert from 'node:assert/strict';
import {actor,tokenSubject,scopedContext,canUse,createPortalAccess} from '../assets/portal-access.mjs';
import {eduplayContext} from '../integration/central-eduplay-route.mjs';
const uid='user1',token=(sub=uid,exp=Math.floor(Date.now()/1000)+600)=>'header.'+Buffer.from(JSON.stringify({sub,exp})).toString('base64url')+'.sig';
const org=(id='a',role='teacher')=>({id,name:id,role});
const ctx=(institutions=[org()],master=false)=>({authenticated:true,user_id:uid,scope:'eduplay-context-v1',master,institutions});
const ses=(id=uid)=>({data:{user:{id,email:id+'@example.test'},session:{access_token:token(id)}}});
test('vínculo do JWT e expiração',()=>{assert.equal(tokenSubject(token()),uid);assert.equal(tokenSubject(token(uid,1)),null);assert.equal(actor(ses()).id,uid);assert.equal(actor({error:'bad'}),null)});
test('contexto exige identidade e escopo exatos',()=>{for(const c of [{...ctx(),user_id:'other'},{...ctx(),scope:'wrong'},ctx([org(),org()]),ctx([org('a','student')])])assert.throws(()=>scopedContext(c,uid));assert.equal(canUse(scopedContext(ctx(),uid),'b'),false)});
test('Master e professor só escolhem organizações retornadas',()=>{assert.deepEqual(scopedContext(ctx([org('a','master')],true),uid).map(i=>i.id),['a']);assert.throws(()=>scopedContext(ctx([org('a','teacher')],true),uid))});
test('sessão multi-organização exige seleção e revogação bloqueia autorização',async()=>{let current=ctx([org('a'),org('b')]);const a=createPortalAccess({loadSDK:async()=>({createAuthClient:()=>({getSession:async()=>ses()})}),fetcher:async()=>Response.json(current)});assert.equal((await a.refresh()).selected,'');a.select('b');assert.equal((await a.authorize('b')).organizationId,'b');current=ctx([org('a')]);await assert.rejects(a.authorize('b'));});
test('troca de usuário bloqueia projeção antiga',async()=>{let id=uid;const a=createPortalAccess({loadSDK:async()=>({createAuthClient:()=>({getSession:async()=>ses(id)})}),fetcher:async()=>Response.json(ctx())});await a.refresh();id='other';await assert.rejects(a.refresh());assert.equal(a.selected(),'')});
test('central nega origem, método e JWT antes de consultar banco',async()=>{const env={DATABASE_URL:'fixture'};let called=0;const dep={verifyBearer:async()=>{throw Error()},sqlFactory:()=>{called++;throw Error()}};const request=(origin,method='GET')=>new Request('https://central/v1/eduplay/context',{method,headers:origin?{Origin:origin}:{}});assert.equal((await eduplayContext(request('https://other.invalid'),env,dep)).status,403);assert.equal((await eduplayContext(request('https://eduplay.annaone.com.br','OPTIONS'),env,dep)).status,204);assert.equal((await eduplayContext(request(null,'POST'),env,dep)).status,405);assert.equal((await eduplayContext(request(null),env,dep)).status,401);assert.equal(called,0)});
function dbFixture(master,verified=true,banned=false){let n=0;return {verifyBearer:async()=>({userId:uid}),sqlFactory:()=>async(strings)=>{const sql=strings.join('?');n++;if(n===1)return [{id:uid,verified,banned}];if(n===2)return [{ok:master}];if(!master){assert.match(sql,/mo.code='anna-eduplay'/);assert.match(sql,/up.enabled=true/);assert.match(sql,/pim.enabled=true/);assert.match(sql,/mb.role IN/)}return [org('a',master?'master':'teacher')]} }}
test('rota central retorna escopo Master e professor e não expõe email',async()=>{for(const m of [true,false]){const r=await eduplayContext(new Request('https://central/v1/eduplay/context',{headers:{Origin:'https://eduplay.annaone.com.br'}}),{DATABASE_URL:'fixture'},dbFixture(m));assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://eduplay.annaone.com.br');assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).master,m)}});
test('conta não verificada ou banida bloqueada',async()=>{for(const f of [dbFixture(false,false),dbFixture(true,true,true)])assert.equal((await eduplayContext(new Request('https://central/v1/eduplay/context'),{DATABASE_URL:'fixture'},f)).status,403)});
test('Live valida organização no servidor sem depender do seletor',async()=>{
 const {default:worker}=await import('../live/worker.js');
 let called=0;const env={SESSIONS:{idFromName:p=>p,get:()=>({fetch:async()=>{called++;return Response.json({pin:'111111'},{status:201})}})}};
 const original=globalThis.fetch;
 const req=(id,auth=true)=>new Request('https://eduplay-live.annaone.com.br/sessions',{method:'POST',headers:auth?{'Authorization':'Bearer fixture','Content-Type':'application/json'}:{'Content-Type':'application/json'},body:JSON.stringify({organizationId:id,requestId:'fixture-request-id-123456789',participation:'individual'})});
 try{
  globalThis.fetch=async()=>Response.json(ctx([{id:'a',name:'AnnA One',role:'master'}],true));
  assert.equal((await worker.fetch(req('a',false),env)).status,401);
  assert.equal((await worker.fetch(req('b'),env)).status,403);assert.equal(called,0);
  assert.equal((await worker.fetch(req('a'),env)).status,201);assert.equal(called,1);
 }finally{globalThis.fetch=original}
});
