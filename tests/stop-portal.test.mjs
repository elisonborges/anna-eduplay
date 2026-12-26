import test from 'node:test';
import assert from 'node:assert/strict';
import {stopPortalClient} from '../assets/stop-portal.mjs';
const now=Date.now(),token='h.'+Buffer.from(JSON.stringify({sub:'fixture',exp:Math.floor(now/1000)+3600})).toString('base64url')+'.s';
test('Stop host uses unique authorized AnnA One, central credential never persisted, cached poll only',async()=>{
 let requests=0,selected,cleared=0;const access={async refresh(){requests++;return {token,choices:[{id:'x',name:'Other',role:'master'},{id:'anna',name:'AnnA One',role:'master'}]}},select(id){selected=id},clear(){cleared++}};
 const portal=stopPortalClient({access,now:()=>now});
 assert.deepEqual(await portal.credential(),{token,organizationId:'anna'});assert.equal(selected,'anna');
 assert.equal((await portal.credential({readOnly:true})).organizationId,'anna');assert.equal(requests,1);
 await portal.credential();assert.equal(requests,2);
 portal.clear();assert.equal(cleared,1);await portal.credential({readOnly:true});assert.equal(requests,3);
});
test('Stop pilot rejects unauthorized or ambiguous organizations and invalid JWT',async()=>{
 for(const choices of [[{id:'other',name:'Other',role:'master'}],[{id:'a',name:'AnnA One',role:'master'},{id:'b',name:'AnnA One',role:'master'}],[{id:'anna',name:'AnnA One',role:'student'}]]){
  const portal=stopPortalClient({access:{refresh:async()=>({token,choices}),select(){},clear(){}},now:()=>now});
  await assert.rejects(portal.credential());
 }
 const invalid=stopPortalClient({access:{refresh:async()=>({token:'bad',choices:[{id:'a',name:'AnnA One',role:'teacher'}]}),select(){},clear(){}},now:()=>now});
 await assert.rejects(invalid.credential());
});
