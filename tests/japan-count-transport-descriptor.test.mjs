import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const source=fs.readFileSync(new URL('../native/japan-count-transport/apps/web/lib/catalog/ajes-count-transport-runtime.ts',import.meta.url),'utf8');
const begin='fetcher:(async(value:any,options:any)=>{',end='}) as typeof fetch,';
assert.equal(source.split(begin).length,2);const body=source.split(begin)[1].split(end)[0];
const bind=new Function('checkClean','need','hash','counters','boundEndpoint','peer','query','passwordHash','index','step','steps','ENDPOINT_IDS','originalFetch','PROVIDER_BODY_LIMIT',
 'let endpointId=null;return {call:async function(value,options){'+body+'},endpoint:()=>endpointId};');
const hash=value=>createHash('sha256').update(value).digest('hex'),need=(ok)=>{if(!ok)throw Error('scope_refused');};
const sql="select count(*) from stats where model_name='A+B & C/%25 日本'";
function fixture(method='GET',options={}){
 const peer='8.8.8.8',endpoint=options.endpoint||'http://78.46.90.228/api/',index=method==='GET'?0:1;
 const url=new URL(endpoint);url.search=new URLSearchParams({ip:peer,json:'',code:'SYNTHETIC_SECRET',sql}).toString();
 const step={method,attempted:false,requestLineBytes:null,requestBodyBytes:0,httpStatus:null,bodyBytesRead:0,bodyBytesExact:true};
 const steps=index===0?[step,{method:'POST',valid:false}]:[{method:'GET',valid:options.getValid!==false,attempted:true},step];
 const counters={providerRequests:index,providerGetRequests:index,providerPostRequests:0},calls=[],controller=new AbortController();
 const fetcher=async(value,request)=>{calls.push({url:new URL(value),request});return options.respond?options.respond(value,request):new Response('[{"count(*)":7}]');};
 const bound=bind(()=>{},need,hash,counters,endpoint,peer,{sql},hash('SYNTHETIC_SECRET'),index,step,steps,
  new Map([['http://87.242.72.57/api/','aj_endpoint_1'],['http://78.46.90.228/api/','aj_endpoint_2']]),fetcher,2*1024*1024);
 return {url,step,counters,calls,controller,run:bound.call,endpoint:bound.endpoint,input:{signal:controller.signal,redirect:'error',cache:'no-store'}};
}
test('GET sends the exact native descriptor and POST moves only the same SQL to its form',async()=>{
 for(const method of ['GET','POST']){const f=fixture(method),original=f.url.href,response=await f.run(f.url,f.input);await response.text();
  assert.equal(f.calls.length,1);const {url,request}=f.calls[0];assert.equal(url.origin+url.pathname,f.url.origin+f.url.pathname);
  for(const key of ['ip','json','code'])assert.equal(url.searchParams.get(key),f.url.searchParams.get(key));
  assert.equal(f.url.href,original);assert.equal(request.signal,f.controller.signal);assert.equal(request.redirect,'error');
  assert.equal(f.endpoint(),'aj_endpoint_2');assert.equal(f.step.requestLineBytes,Buffer.byteLength(method+' '+url.pathname+url.search+' HTTP/1.1\r\n'));
  if(method==='GET'){assert.equal(url.href,original);assert.equal(request.method,undefined);assert.equal(request.body,undefined);}
  else{assert.equal(request.method,'POST');assert.equal(url.searchParams.has('sql'),false);assert.deepEqual([...new URLSearchParams(request.body)],[['sql',sql]]);
   assert.equal(new Headers(request.headers).get('content-type'),'application/x-www-form-urlencoded;charset=UTF-8');assert.equal(f.step.requestBodyBytes,Buffer.byteLength(request.body));}
 }
});
test('POST has no fetch path unless the preceding GET was valid',async()=>{
 const f=fixture('POST',{getValid:false});await assert.rejects(f.run(f.url,f.input));assert.equal(f.calls.length,0);
 assert.equal(f.step.attempted,false);assert.equal(f.endpoint(),null);
});
test('changed SQL, credentials, peer, endpoint, duplicate keys and arbitrary descriptor options are rejected before fetch',async()=>{
 for(const method of ['GET','POST']){
  for(const change of [u=>u.searchParams.set('sql',sql+' '),u=>u.searchParams.append('sql',sql),u=>u.searchParams.set('ip','1.1.1.1'),
   u=>u.searchParams.set('code','OTHER_SECRET'),u=>u.searchParams.append('extra','x'),u=>{u.hostname='87.242.72.57';},u=>{u.pathname='/other';},
   u=>{u.hash='x';},u=>{u.username='x';}]){const f=fixture(method);change(f.url);await assert.rejects(f.run(f.url,f.input));assert.equal(f.calls.length,0);}
  for(const change of [{method:'POST'},{body:'sql=PRIVATE'},{headers:{x:'PRIVATE'}},{redirect:'follow'},{cache:'default'}]){
   const f=fixture(method);await assert.rejects(f.run(f.url,{...f.input,...change}));assert.equal(f.calls.length,0);
  }
 }
});
test('the endpoint ID is the exact selected route without a fallback',async()=>{
 for(const [endpoint,id]of [['http://87.242.72.57/api/','aj_endpoint_1'],['http://78.46.90.228/api/','aj_endpoint_2']]){
  const f=fixture('POST',{endpoint});const response=await f.run(f.url,f.input);await response.text();assert.equal(f.endpoint(),id);assert.equal(f.calls.length,1);
 }
});
test('each descriptor permits one attempt and never retries HTTP, network or abort failures',async()=>{
 for(const method of ['GET','POST'])for(const respond of [()=>new Response('PRIVATE',{status:405}),()=>{throw Error('PRIVATE');},
  ()=>{throw new DOMException('PRIVATE','AbortError');}]){
  const f=fixture(method,{respond});try{const response=await f.run(f.url,f.input);await response.text();}catch{}
  assert.equal(f.calls.length,1);await assert.rejects(f.run(f.url,f.input));assert.equal(f.calls.length,1);
 }
});
