import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';

// Exercise the actual isolated adapter, not a second implementation. The only
// TypeScript syntax inside this body is one known non-null assertion.
const source=fs.readFileSync(new URL('../native/japan-drive-atomic-count/apps/web/lib/catalog/ajes-atomic-diagnostic-runtime.ts',import.meta.url),'utf8');
const begin='fetcher:(async(value:any,options:any)=>{',end='}) as typeof fetch,';
assert.equal(source.split(begin).length,2);
const body=source.split(begin)[1].split(end)[0].replace("get('sql')!","get('sql')");
const bind=new Function('checkClean','need','hash','expectedQueryHash','counters','routed','peer','originalFetch','PROVIDER_BODY_LIMIT','providerObservation','ENDPOINT_IDS',
  'return async function(value,options){'+body+'}');
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=ok=>{if(!ok)throw Error('scope_refused');};
const sql="select count(*) s from stats where model_name='A+B & C/%25' and grade='日本'";
function fixture(options={}){
 const peer='8.8.8.8',routed=options.endpoint||'http://78.46.90.228/api/';
 const url=new URL(routed);url.search=new URLSearchParams({ip:peer,json:'',code:'SYNTHETIC_SECRET',sql}).toString();
 const controller=new AbortController(),calls=[],counters={providerRequests:0,providerPostRequests:0,providerRequestBodyBytes:0,
  requestLineBytes:null,providerHttpStatus:null,providerBodyBytesRead:0,providerBodyBytesExact:true};
 const providerObservation={endpointId:null,objectError:null,errorEnvelope:null};
 const fetcher=async(value,request)=>{calls.push({url:new URL(value),request});
  return options.respond?options.respond(value,request):new Response('[{"s":7}]');};
 return {url,controller,calls,counters,providerObservation,input:{signal:controller.signal,redirect:'error',cache:'no-store'},
  run:bind(()=>{},need,hash,hash(sql),counters,routed,peer,fetcher,2*1024*1024,providerObservation,
   new Map([['http://87.242.72.57/api/','aj_endpoint_1'],['http://78.46.90.228/api/','aj_endpoint_2']]))};
}
test('one POST keeps endpoint, authentication, visitor and exact decoded SQL, without a GET',async()=>{
 const f=fixture(),original=f.url.href,response=await f.run(f.url,f.input);
 assert.equal(await response.text(),'[{"s":7}]');assert.equal(f.calls.length,1);
 const {url,request}=f.calls[0];assert.equal(url.origin+url.pathname,f.url.origin+f.url.pathname);
 assert.deepEqual([...url.searchParams.keys()],['ip','json','code']);
 for(const key of ['ip','json','code'])assert.equal(url.searchParams.get(key),f.url.searchParams.get(key));
 assert.equal(url.searchParams.has('sql'),false);assert.equal(request.method,'POST');
 assert.equal(new Headers(request.headers).get('content-type'),'application/x-www-form-urlencoded;charset=UTF-8');
 assert.deepEqual([...new URLSearchParams(request.body)],[['sql',sql]]);
 assert.equal(request.signal,f.controller.signal);assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');
 assert.equal(f.url.href,original);assert.equal(f.counters.providerRequests,1);assert.equal(f.counters.providerPostRequests,1);
 assert.equal(f.counters.providerRequestBodyBytes,Buffer.byteLength(request.body));
 assert.deepEqual(f.providerObservation,{endpointId:'aj_endpoint_2',objectError:null,errorEnvelope:null});
 assert.equal(f.counters.requestLineBytes,Buffer.byteLength('POST '+url.pathname+url.search+' HTTP/1.1\r\n'));
 assert(f.counters.requestLineBytes<Buffer.byteLength('GET '+f.url.pathname+f.url.search+' HTTP/1.1\r\n'));
});
test('endpoint metadata is taken from the exact request endpoint and remains null before admission',async()=>{
 for(const [endpoint,endpointId]of [['http://87.242.72.57/api/','aj_endpoint_1'],['http://78.46.90.228/api/','aj_endpoint_2']]){
  const f=fixture({endpoint});assert.equal(f.providerObservation.endpointId,null);
  const response=await f.run(f.url,f.input);await response.text();assert.equal(f.providerObservation.endpointId,endpointId);
 }
 const f=fixture();f.url.searchParams.set('sql',sql+' ');
 await assert.rejects(f.run(f.url,f.input));assert.deepEqual(f.providerObservation,{endpointId:null,objectError:null,errorEnvelope:null});
 assert.equal(f.calls.length,0);
});
test('the original exact GET descriptor remains mandatory before transformation',async()=>{
 for(const change of [u=>u.searchParams.append('sql',sql),u=>u.searchParams.set('sql',sql+' '),
  u=>u.searchParams.set('ip','1.1.1.1'),u=>u.searchParams.set('json','1'),u=>u.searchParams.delete('code'),
  u=>{u.pathname='/elsewhere/';},u=>{u.hash='#extra';},u=>{u.username='extra';},u=>u.searchParams.set('extra','x')]){
  const f=fixture();change(f.url);await assert.rejects(f.run(f.url,f.input),/scope_refused/);
  assert.equal(f.calls.length,0);assert.equal(f.counters.providerRequests,0);
 }
});
test('caller headers, bodies, alternate methods and redirect/cache changes cannot pass',async()=>{
 for(const extra of [{method:'POST'},{body:'sql=anything'},{headers:{Authorization:'SYNTHETIC'}},
  {headers:{Cookie:'SYNTHETIC'}},{headers:{'Content-Type':'application/json'}},{redirect:'follow'},{cache:'default'},{signal:null}]){
  const f=fixture();await assert.rejects(f.run(f.url,{...f.input,...extra}),/scope_refused/);assert.equal(f.calls.length,0);
 }
});
test('the explicit original GET method is accepted, and a second call cannot send again',async()=>{
 const f=fixture();await f.run(f.url,{...f.input,method:'GET'});
 await assert.rejects(f.run(f.url,f.input),/scope_refused/);assert.equal(f.calls.length,1);
});
test('HTTP refusal is returned once, without endpoint fallback or redirect following',async()=>{
 for(const status of [301,403,405,414,500]){
  const f=fixture({respond:()=>new Response('synthetic failure',{status})});
  const response=await f.run(f.url,f.input);assert.equal(response.status,status);
  assert.equal(f.counters.providerHttpStatus,status);assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].request.redirect,'error');
 }
});
test('transport rejection and abortion are not retried',async()=>{
 for(const reason of [new Error('synthetic network failure'),new DOMException('synthetic timeout','AbortError')]){
  const f=fixture({respond:()=>{throw reason;}});await assert.rejects(f.run(f.url,f.input),error=>error===reason);
  assert.equal(f.calls.length,1);assert.equal(f.counters.providerRequests,1);assert.equal(f.counters.providerPostRequests,1);
 }
});
