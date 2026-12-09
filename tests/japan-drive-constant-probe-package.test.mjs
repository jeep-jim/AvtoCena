import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {prepareFixedProbeFactory,PROFILE} from '../scripts/catalog-next/japan-drive-constant-probe-package.mjs';
const runtime=process.env.JAPAN_CONSTANT_PROBE_TEST_RUNTIME;
assert(runtime,'JAPAN_CONSTANT_PROBE_TEST_RUNTIME must name the exact native checkout');
const prepared=await prepareFixedProbeFactory(runtime),api=prepared.exports;
const IP='192.0.2.19',SECRET='SYNTHETIC_PRIVATE_PASSWORD';
const answer=()=>[{s:3,m:1,u:1,h:'cbbe95a9e18d2f995a0289d76caea0f1125a91c75ebfe2e8ebd7214c41e5b668',b:'FBFF',q:'7',l:13,c:'4142',lm:5,lz:0,ps:'GE9',pk:'LONG-GE9',di:2}];
function fixture(changes={}){
 const calls=[],transport=[];
 const deps={password:()=>{calls.push('password');return SECRET;},assertEnabled:async()=>{calls.push('enabled');},
  reserve:async(table,kind)=>{calls.push('reserve:'+table+':'+kind);},endpoint:ip=>{calls.push('route:'+ip);return 'http://87.242.72.57/api/';},
  fetcher:async(url,options)=>{transport.push({url:new URL(url),options});return Response.json(answer());},...changes};
 return {client:api.createAjesClient(deps),calls,transport};
}
const reason=want=>error=>error?.reason===want&&!String(error).includes(SECRET);

test('review package is bound to accepted cdd plus the narrow extension and an explicit execution policy',()=>{
 assert.equal(typeof PROFILE.executionEnabled,'boolean');assert.equal(PROFILE.acceptedServingRuntime,'cddbf8b56612f71b4a18f55417adde16704109ad');
 assert.equal(PROFILE.acceptedServingImage,'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693');
 assert.equal(prepared.audit.moduleCount,83);assert.equal(prepared.audit.providerRequests,0);assert.equal(prepared.audit.hostRequests,0);
 assert.equal(prepared.audit.deniedIo,0);assert.equal(prepared.manifest.filter(row=>row.origin==='reviewed-isolated-extension').length,2);
 assert.equal(PROFILE.sharedInstalledProcessCooldown,false);assert.equal(PROFILE.sharedPersistentUsage,true);
});
test('constant query identity and bytes cannot be supplied through public query grammar',async()=>{
 const q=api.ajesConstantProbeQuery();assert(Object.isFrozen(q));assert.equal(q,api.ajesConstantProbeQuery());
 assert.equal(createHash('sha256').update(q.sql).digest('hex'),PROFILE.querySha256);
 assert.equal(Buffer.byteLength(q.sql),1098);assert.equal(new URLSearchParams({sql:q.sql}).toString().length,1640);
 assert.doesNotMatch(q.sql,/\bfrom\s+(stats|main|korea|china|information_schema)\b/i);
 assert.equal(api.isAjesConstantProbeQuery({...q}),false);
 for(const input of [{sql:q.sql},{operation:'japan-drive-constant-capability-v1'},{aggregate:'capability'},q]){
  const f=fixture();await assert.rejects(f.client.read(input,IP));assert.equal(f.calls.length,0);assert.equal(f.transport.length,0);
 }
});
test('fixed capability uses actual supplied peer, existing URL order and one ordinary quota reservation',async()=>{
 const f=fixture(),result=await f.client.readConstantCapabilityProbe(IP);
 assert.equal(result.passed,true);assert.equal(result.syntheticRows,3);assert.equal(result.sourceRowsRead,0);
 assert.equal(f.transport.length,1);const {url,options}=f.transport[0];
 assert.deepEqual([...url.searchParams.keys()],['ip','json','code','sql']);assert.equal(url.searchParams.get('ip'),IP);
 assert.equal(url.searchParams.get('sql'),api.ajesConstantProbeQuery().sql);assert.equal(url.searchParams.get('code'),SECRET);
 assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert(options.signal instanceof AbortSignal);
 assert.equal(f.calls.filter(value=>value==='reserve:stats:count').length,1);assert.equal(f.calls.filter(value=>value==='password').length,1);
 assert(f.calls.filter(value=>value==='enabled').length>=2);
 assert.doesNotMatch(JSON.stringify(result),/SYNTHETIC|192\.0\.2|http:|select count|"total"/);
 await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('constant_probe_already_attempted'));assert.equal(f.transport.length,1);
});
test('a missing or malformed peer cannot read configuration, consume quota or call provider',async()=>{
 for(const ip of ['', 'visitor.example.invalid','1.2.3.4,5.6.7.8']){
  const f=fixture();await assert.rejects(f.client.readConstantCapabilityProbe(ip),reason('client_ip_missing'));
  assert.equal(f.calls.length,0);assert.equal(f.transport.length,0);
 }
});
test('disabled source, absent password and quota refusal remain authoritative',async()=>{
 for(const deps of [
  {assertEnabled:async()=>{throw Error('disabled');}},
  {password:()=>undefined},
  {reserve:async()=>{throw Error('quota_busy');}},
 ]){
  const f=fixture(deps);await assert.rejects(f.client.readConstantCapabilityProbe(IP));assert.equal(f.transport.length,0);
 }
});
test('any vehicle cache, evidence writer or calculation-index callback closes the capability scope',async()=>{
 for(const key of ['calculationIndex','readQuery','readLegacyQuery','saveQuery','readDetail','readSavedSearch',
  'readListedDetail','saveDetail','saveEvidence','saveAggregateEvidence','saveRequestFailure']){
  let touched=0;const f=fixture({[key]:()=>{touched++;throw Error('must not read');}});
  await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('constant_probe_scope'));
  assert.equal(touched,0);assert.equal(f.calls.length,0);assert.equal(f.transport.length,0);
 }
 const f=fixture({endpoint:undefined});await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('constant_probe_scope'));
});
test('supplier plaintext refusal terminates once and never exports echoed authorization',async()=>{
 let attempts=0;const f=fixture({fetcher:async()=>{attempts++;return new Response('bot2 '+SECRET);}});
 await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('visitor_restricted'));
 await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('constant_probe_already_attempted'));assert.equal(attempts,1);
});
test('an already known visitor refusal in this factory is preserved before a constant query',async()=>{
 let attempts=0;const f=fixture({fetcher:async()=>{attempts++;return new Response('bot2 '+SECRET);}});
 await assert.rejects(f.client.read({table:'stats',aggregate:'count'},IP),reason('visitor_restricted'));
 await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('visitor_restricted'));
 assert.equal(attempts,1);assert.equal(f.calls.filter(value=>value==='reserve:stats:count').length,1);
});
test('HTTP failure, redirect and connection refusal have no retry or alternate endpoint',async()=>{
 for(const status of [301,403,414,429,500]){
  let attempts=0;const f=fixture({fetcher:async()=>{attempts++;return new Response('PRIVATE_BODY '+SECRET,{status});}});
  await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason(status===414?'query_too_large':'http_'+status));
  assert.equal(attempts,1);assert.equal(f.calls.filter(value=>value.startsWith('route:')).length,1);
 }
 let attempts=0;const f=fixture({fetcher:async()=>{attempts++;throw Object.assign(Error(SECRET),{cause:{code:'UND_ERR_CONNECT_TIMEOUT'}});}});
 await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('connect_timeout'));assert.equal(attempts,1);
});
test('strict one-row response schema does not turn malformed output into capability support',async()=>{
 for(const body of [[],[...answer(),...answer()],{error:SECRET},[{...answer()[0],private:SECRET}],
  [{...answer()[0],S:3}],[{...answer()[0],h:{secret:SECRET}}]]){
  const f=fixture({fetcher:async()=>Response.json(body)});
  await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('invalid_response'));
 }
 const f=fixture({fetcher:async()=>Response.json([{...answer()[0],s:9,h:SECRET}])});
 const result=await f.client.readConstantCapabilityProbe(IP);assert.equal(result.passed,false);
 assert.equal(result.checks.s,false);assert.equal(result.checks.h,false);assert.doesNotMatch(JSON.stringify(result),/SYNTHETIC/);
});
test('the native JSON decoder accepts exact named or positional SQL2XML computed-column families',async()=>{
 const values=Object.values(answer()[0]);
 const positional=Object.fromEntries(values.map((value,index)=>['TAG'+index,typeof value==='number'?String(value):value]));
 for(const row of [answer()[0],{...answer()[0],q:7},positional,{...positional,TAG5:7},Object.fromEntries(Object.entries(positional).map(([key,value])=>[key.toLowerCase(),value]))]){
  const f=fixture({fetcher:async()=>Response.json([row])});const result=await f.client.readConstantCapabilityProbe(IP);
  assert.equal(result.passed,true);assert.equal(Object.keys(result.checks).length,13);
 }
 const mixed={...positional,s:positional.TAG0};delete mixed.TAG0;
 const duplicate={...positional,tag0:positional.TAG0};delete duplicate.TAG1;
 const leadingZero={...positional,TAG00:positional.TAG0};delete leadingZero.TAG0;
 const extra={...positional,TAG13:'PRIVATE'};
 for(const row of [mixed,duplicate,leadingZero,extra]){
  const f=fixture({fetcher:async()=>Response.json([row])});await assert.rejects(f.client.readConstantCapabilityProbe(IP),reason('invalid_response'));
 }
 for(const value of [null,0,8,'07','7.0','7 ',' 7','+7','7e0','PRIVATE']){
  const f=fixture({fetcher:async()=>Response.json([{...positional,TAG5:value}])});
  const result=await f.client.readConstantCapabilityProbe(IP);assert.equal(result.checks.q,false);assert.equal(result.passed,false);
 }
 let invoked=false;const accessor={...positional};Object.defineProperty(accessor,'TAG0',{get(){invoked=true;return '3';},enumerable:true});
 assert.throws(()=>api.parseAjesConstantProbeRows([accessor],new Date().toISOString()));assert.equal(invoked,false);
});
test('native wire and gzip limits still bound the one constant response',async()=>{
 const tooLarge='x'.repeat(2*1024*1024+1);
 for(const response of [()=>new Response('',{headers:{'content-length':String(tooLarge.length)}}),
  ()=>new Response(tooLarge),()=>new Response(gzipSync(tooLarge))]){
  let attempts=0;const f=fixture({fetcher:async()=>{attempts++;return response();}});
  await assert.rejects(f.client.readConstantCapabilityProbe(IP));assert.equal(attempts,1);
 }
});
