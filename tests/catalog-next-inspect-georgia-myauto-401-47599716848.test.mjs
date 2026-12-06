import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {TARGET_IDENTITY,SOURCE_ID,PROVIDER_ROOT,RECEIPT_KEY,RAW_KEY,SCOPE_SHA256,REQUEST_URL,REQUEST_HEADERS_SHA256,
 MARKER,OPERATION,WORKFLOW,MAX_TOTAL_GETS,MAX_ELAPSED_MS,MAX_RECEIPT_BYTES,MAX_RAW_BYTES,
 checkedMyAuto401Receipt,createMyAuto401GetFence,projectSavedMyAuto401,inspectSavedMyAuto401,
 verifyMyAuto401InspectionInvocation,myAuto401InspectionMain}
 from '../scripts/catalog-next/inspect-georgia-myauto-401-47599716848.mjs';
import {collectMyAutoSavedSource,MYAUTO_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-myauto-saved-source.mjs';
import {MYAUTO_SOURCE_HEADERS,myAutoSourceUrl} from '../scripts/catalog-next/georgia-myauto-json.mjs';
import {myAutoJson} from './helpers/georgia-myauto-source-fixture.mjs';

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
const BASE='https://s3.regru.cloud/avtocena-staging-8120751',PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const CANARY='private-canary token=secret user@example.invalid 192.0.2.19 https://private.invalid/?session=hidden';
const json=value=>Buffer.from(JSON.stringify(value)+'\n'),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const firstAt=Date.parse('2026-12-06T02:45:00.000Z'),clock=()=>firstAt+600000,iso=offset=>new Date(firstAt+offset).toISOString();
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const publicAcl=acl('owner').replace('</AccessControlList>',
 '<Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="Group"><URI>http://acs.amazonaws.com/groups/global/AllUsers</URI></Grantee><Permission>READ</Permission></Grant></AccessControlList>');
const rawDefault=json({message:'Unauthenticated.'});
function receipt(raw=rawDefault){
 return {version:2,kind:'georgia-provider-source-response-v2',market:'georgia',sourceId:SOURCE_ID,
  identity:{...TARGET_IDENTITY},scopeSha256:SCOPE_SHA256,sequence:6,sourcePageNumber:6,attemptNumber:1,
  invocationSha256:'a'.repeat(64),previousReceiptSha256:'b'.repeat(64),
  request:{method:'GET',url:REQUEST_URL,headersSha256:REQUEST_HEADERS_SHA256},
  requestedAt:iso(0),receivedAt:iso(500),parsedAt:iso(700),response:{httpStatus:401,contentType:'application/json',redirected:false},
  raw:{key:RAW_KEY,bytes:raw.length,sha256:hash(raw)},failure:'georgia_provider_capture_http_status',analysis:null,
  retry:{allowed:false,delayMs:null,reason:'http_not_retryable'}};
}
function transport({raw=rawDefault,receiptBytes=json(receipt(raw)),before,objectAcl,policy,missing,wireBody}={}){
 const calls=[],objects=new Map([[RECEIPT_KEY,Buffer.from(receiptBytes)],[RAW_KEY,Buffer.from(raw)]]);
 const fetcher=async(input,init)=>{
  const url=new URL(input),key=url.pathname.startsWith(PHYSICAL)?url.pathname.slice(PHYSICAL.length):null;
  const part=url.searchParams.has('acl')?'acl':url.searchParams.has('policy')?'policy':'body';
  calls.push({method:init.method,key,part});
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(init.cache,'no-store');assert.equal(url.origin,'https://s3.regru.cloud');
  assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);assert.ok(init.signal instanceof AbortSignal);
  const supplied=await before?.({url,key,part,init,calls});if(supplied)return supplied;
  if(part==='acl')return new Response(objectAcl?.(key)??acl('owner'),{status:missing===key?404:200});
  if(part==='policy')return policy??new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  assert.ok(objects.has(key));
  return new Response(wireBody?.(key,objects.get(key))??objects.get(key),{status:missing===key?404:200,
   headers:{etag:'"opaque-etag-private"','www-authenticate':CANARY,'x-private-canary':CANARY}});
 };
 return {calls,objects,fetcher};
}
const observe=async options=>{const wire=transport(options);return {wire,report:await inspectSavedMyAuto401({environment,fetcher:wire.fetcher,clock})};};

test('the immutable target matches the real provider request contract and marker owner',()=>{
 assert.equal(TARGET_IDENTITY.revision,'8169e234e1639c3895b1dbaf8c436a3ebdf0a3b4');
 assert.notEqual(TARGET_IDENTITY.revision,'b5b484e0d29325f70d4f555d02051e2495125b1f');
 assert.equal(TARGET_IDENTITY.runId,'47599716848');assert.equal(TARGET_IDENTITY.attempt,'1');
 assert.equal(SCOPE_SHA256,MYAUTO_PROVIDER_SCOPE_SHA256);assert.equal(REQUEST_URL,myAutoSourceUrl(6));
 assert.equal(REQUEST_HEADERS_SHA256,hash(json(MYAUTO_SOURCE_HEADERS)));
 assert.deepEqual(Object.keys(MYAUTO_SOURCE_HEADERS),['accept','accept-language','user-agent']);
 assert.equal(RECEIPT_KEY,PROVIDER_ROOT+'response-receipts/myauto-list/6.json');
 assert.equal(RAW_KEY,PROVIDER_ROOT+'raw/myauto-list/6.bin');
 assert.equal(MAX_TOTAL_GETS,6);assert.equal(MAX_ELAPSED_MS,180000);assert.equal(MAX_RAW_BYTES,65536);
});

test('six actual adapter GETs verify bucket and both objects before exposing finite saved-body evidence',async()=>{
 const {wire,report}=await observe();assert.equal(report.completed,true);
 assert.deepEqual(wire.calls.map(row=>[row.key,row.part]),[[null,'acl'],[null,'policy'],[RECEIPT_KEY,'acl'],
  [RECEIPT_KEY,'body'],[RAW_KEY,'acl'],[RAW_KEY,'body']]);
 assert.equal(report.requests.totalGets,6);assert.equal(report.privateBucketVerified,true);
 assert.equal(report.privateReceiptVerified,true);assert.equal(report.privateRawVerified,true);
 assert.equal(report.result.raw.sha256,hash(rawDefault));assert.equal(report.result.raw.bytes,rawDefault.length);
 assert.deepEqual(report.result.body.recognizedMessages,[{field:'message',code:'unauthenticated',message:'Unauthenticated'}]);
 assert.deepEqual(report.result.responseAuthHeaders,{names:null,evidence:'not_retained_by_source_transport'});
 assert.deepEqual(report.result.receipt.configuredRequestHeaderNames,['accept','accept-language','user-agent']);
 for(const key of ['listGets','storageWrites','sourceRequests','hostRequests','controlReads','officialFxRequests','marketStateReads','marketStateWrites','hostCatalogWrites','deleteRequests'])assert.equal(report.scope[key],0);
 assert.equal(report.scope.fullReceiptChainVerified,false);assert.equal(report.scope.captureCompletenessProven,false);
 assert.equal(report.scope.publicationAuthority,false);assert.equal(report.scope.withdrawalAuthority,false);
 for(const secret of [CANARY,'opaque-etag-private',environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,REQUEST_URL])assert.equal(JSON.stringify(report).includes(secret),false);
});

test('the actual provider collector produces the accepted seq6 refusal receipt and saves every original byte first',async()=>{
 const objects=new Map();let time=firstAt,requests=0;
 const storage={root:PROVIDER_ROOT,assertPrivateBucket:async()=>({verified:true}),read:async key=>objects.get(key)??null,
  create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
 await assert.rejects(collectMyAutoSavedSource({identity:TARGET_IDENTITY,storage,assertAuthority:async()=>true,
  now:()=>new Date(time++).toISOString(),pause:async ms=>{time+=ms;},request:async(url,options)=>{
   const page=++requests;assert.equal(url,myAutoSourceUrl(page));assert.deepEqual(options.headers,MYAUTO_SOURCE_HEADERS);
   return page<6?new Response(myAutoJson({page,total:9}),{headers:{'content-type':'application/json'}})
    :new Response(rawDefault,{status:401,headers:{'content-type':'application/json','www-authenticate':CANARY}});
  }}),{message:'georgia_provider_capture_http_status'});
 assert.equal(requests,6);assert.equal(objects.size,13);assert.equal(objects.has(PROVIDER_ROOT+'collection.json'),false);
 const {report}=await observe({raw:objects.get(RAW_KEY),receiptBytes:objects.get(RECEIPT_KEY)});
 assert.equal(report.completed,true);assert.equal(report.result.receipt.httpStatus,401);
 assert.equal(report.result.responseAuthHeaders.names,null);assert.equal(JSON.stringify(report).includes(CANARY),false);
});

test('wrong owner, source, sequence, request, status or raw pin stops before any raw GET',async t=>{
 const cases=[
  ['owner parent',v=>{v.identity.revision='b5b484e0d29325f70d4f555d02051e2495125b1f';}],
  ['owner run',v=>{v.identity.runId='47596158174';}],['owner attempt',v=>{v.identity.attempt='2';}],
  ['owner schema',v=>{v.identity.extra=CANARY;}],['source',v=>{v.sourceId='autopapa_georgia_open';}],
  ['scope',v=>{v.scopeSha256='0'.repeat(64);}],['sequence',v=>{v.sequence=5;}],['page',v=>{v.sourcePageNumber=5;}],
  ['attempt',v=>{v.attemptNumber=2;}],['invocation pin',v=>{v.invocationSha256=CANARY;}],['previous receipt',v=>{v.previousReceiptSha256=null;}],
  ['method',v=>{v.request.method='POST';}],['url',v=>{v.request.url=myAutoSourceUrl(7);}],['headers hash',v=>{v.request.headersSha256='0'.repeat(64);}],
  ['redirect',v=>{v.response.redirected=true;}],['status',v=>{v.response.httpStatus=200;}],['content type',v=>{v.response.contentType=CANARY;}],
  ['time order',v=>{v.receivedAt=iso(-1);}],['failure',v=>{v.failure=CANARY;}],['analysis',v=>{v.analysis={secret:CANARY};}],
  ['retry',v=>{v.retry.allowed=true;}],['retry delay',v=>{v.retry.delayMs=30000;}],['retry reason',v=>{v.retry.reason='bounded_transient_retry';}],
  ['raw key',v=>{v.raw.key=PROVIDER_ROOT+'raw/myauto-list/5.bin';}],['raw cap',v=>{v.raw.bytes=MAX_RAW_BYTES+1;}],
  ['raw hash',v=>{v.raw.sha256=CANARY;}],['extra field',v=>{v[CANARY]='private';}],
 ];
 for(const [name,mutate]of cases)await t.test(name,async()=>{
  const value=receipt();mutate(value);const {wire,report}=await observe({receiptBytes:json(value)});
  assert.equal(report.completed,false);assert.equal(wire.calls.length,4);assert.equal(report.result,null);
  assert.equal(wire.calls.some(row=>row.key===RAW_KEY),false);assert.equal(JSON.stringify(report).includes(CANARY),false);
 });
});

test('receipt JSON must be canonical UTF8 with no duplicate keys or missing newline',async()=>{
 const good=json(receipt());
 for(const bytes of [Buffer.from(JSON.stringify(receipt())),Buffer.from(JSON.stringify(receipt(),null,2)+'\n'),
  Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),good]),Buffer.from(good.toString().replace('"version":2','"version":1,"version":2')),
  Buffer.from([0xff,0xfe]),Buffer.from('{}\n')]){
  const {wire,report}=await observe({receiptBytes:bytes});assert.equal(report.completed,false);
  assert.equal(wire.calls.length,4);assert.equal(report.result,null);
 }
});

test('raw bytes must match both length and SHA before body decoding or classification',async()=>{
 const original=TextDecoder.prototype.decode;let rawDecodes=0;
 TextDecoder.prototype.decode=function(bytes,...rest){if(Buffer.from(bytes).equals(rawDefault))rawDecodes++;return original.call(this,bytes,...rest);};
 try{
  const value=receipt();value.raw.sha256='0'.repeat(64);
  const {report}=await observe({receiptBytes:json(value)});assert.equal(report.completed,false);
  assert.equal(report.failure.errorCode,'georgia_myauto_401_raw_sha256');assert.equal(report.result,null);assert.equal(rawDecodes,0);
 }finally{TextDecoder.prototype.decode=original;}
 for(const raw of [rawDefault.subarray(0,-1),Buffer.concat([rawDefault,Buffer.from('x')])]){
  const {report}=await observe({raw,receiptBytes:json(receipt())});assert.equal(report.completed,false);assert.equal(report.result,null);
 }
});

test('private ACL and policy failures block later body reads, including the exact raw object',async t=>{
 for(const [name,options,max]of [
  ['public bucket',{objectAcl:key=>key===null?publicAcl:acl('owner')},1],
  ['granting policy',{policy:new Response(JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow'}]}))},2],
  ['foreign receipt',{objectAcl:key=>acl(key===RECEIPT_KEY?'foreign':'owner')},3],
  ['public raw',{objectAcl:key=>key===RAW_KEY?publicAcl:acl('owner')},5],
  ['foreign raw',{objectAcl:key=>acl(key===RAW_KEY?'foreign':'owner')},5],
  ['absent receipt',{missing:RECEIPT_KEY},3],['absent raw',{missing:RAW_KEY},5],
 ])await t.test(name,async()=>{
  const {wire,report}=await observe(options);assert.equal(report.completed,false);assert.equal(wire.calls.length,max);
  assert.equal(report.result,null);assert.equal(JSON.stringify(report).includes(CANARY),false);
 });
});

test('the enclosing fence denies every different method, key, query, endpoint and premature raw read',async()=>{
 for(const [url,init]of [
  [BASE+'?acl=',{method:'PUT',redirect:'error'}],[BASE+'?acl=',{method:'GET',body:'x',redirect:'error'}],
  [BASE+'?acl=',{method:'GET',redirect:'follow'}],[BASE+'?list-type=2&prefix=anything',{method:'GET',redirect:'error'}],
  [BASE+'?acl=&policy=',{method:'GET',redirect:'error'}],[BASE+'?acl=&acl=',{method:'GET',redirect:'error'}],
  [BASE+'?%61cl=',{method:'GET',redirect:'error'}],['https://api2.myauto.ge/en/products',{method:'GET',redirect:'error'}],
  ['https://foreign.invalid'+new URL(BASE).pathname+'?acl=',{method:'GET',redirect:'error'}],
  ['https://s3.regru.cloud'+PHYSICAL+RAW_KEY,{method:'GET',redirect:'error'}],
  ['https://s3.regru.cloud'+PHYSICAL+PROVIDER_ROOT+'invocation.json',{method:'GET',redirect:'error'}],
 ]){
  let calls=0;const fence=createMyAuto401GetFence(async()=>{calls++;return new Response('');});
  await assert.rejects(fence.fetch(url,init));await assert.rejects(fence.fetch(BASE+'?acl=',{method:'GET',redirect:'error'}));
  assert.equal(calls,0);assert.equal(fence.counts().totalGets,0);
 }
});

test('raw authorization requires the exact receipt downloaded in this fence and cannot be replayed',async()=>{
 const wire=transport(),fence=createMyAuto401GetFence(wire.fetcher,{clock});
 const init={method:'GET',redirect:'error',headers:{authorization:'AWS4-HMAC-SHA256 synthetic'}};
 for(const url of [BASE+'?acl=',BASE+'?policy=','https://s3.regru.cloud'+PHYSICAL+RECEIPT_KEY+'?acl=',
  'https://s3.regru.cloud'+PHYSICAL+RECEIPT_KEY])await fence.fetch(url,init);
 const other=receipt();other.parsedAt=iso(900);
 assert.throws(()=>fence.authorizeRaw(json(other)),/receipt_download_binding/);
 await assert.rejects(fence.fetch('https://s3.regru.cloud'+PHYSICAL+RAW_KEY+'?acl=',init));assert.equal(wire.calls.length,4);
 const next=transport(),ready=createMyAuto401GetFence(next.fetcher,{clock});
 for(const url of [BASE+'?acl=',BASE+'?policy=','https://s3.regru.cloud'+PHYSICAL+RECEIPT_KEY+'?acl=',
  'https://s3.regru.cloud'+PHYSICAL+RECEIPT_KEY])await ready.fetch(url,init);
 ready.authorizeRaw(json(receipt()));
 for(const url of ['https://s3.regru.cloud'+PHYSICAL+RAW_KEY+'?acl=','https://s3.regru.cloud'+PHYSICAL+RAW_KEY])await ready.fetch(url,init);
 await assert.rejects(ready.fetch(BASE+'?acl=',init));assert.equal(next.calls.length,6);
});

test('HTTP and transport failures remain one wire attempt with finite redacted diagnostics',async()=>{
 for(const before of [async()=>{throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET',message:CANARY}});},
  async()=>new Response(CANARY,{status:503}),async()=>new Response(CANARY,{status:302,headers:{location:CANARY}})]){
  const {wire,report}=await observe({before});assert.equal(report.completed,false);assert.equal(wire.calls.length,1);
  assert.equal(report.requests.totalGets,1);assert.equal(report.result,null);assert.equal(JSON.stringify(report).includes(CANARY),false);
 }
});

test('receipt and raw diagnostic size limits fail closed without retaining or printing oversized bodies',async()=>{
 const {wire,report}=await observe({receiptBytes:Buffer.alloc(MAX_RECEIPT_BYTES+1,65)});
 assert.equal(report.completed,false);assert.equal(wire.calls.length,4);assert.equal(report.result,null);
 const tooLarge=receipt();tooLarge.raw.bytes=MAX_RAW_BYTES+1;
 const limited=await observe({receiptBytes:json(tooLarge)});assert.equal(limited.report.completed,false);assert.equal(limited.wire.calls.length,4);
 const header=await observe({before:async({key,part})=>key===RAW_KEY&&part==='body'
  ?new Response('private',{headers:{etag:'"e"','content-length':String(MAX_RAW_BYTES+1)}}):null});
 assert.equal(header.report.completed,false);assert.equal(header.wire.calls.length,6);assert.equal(header.report.result,null);
});

test('the absolute deadline and aborted pending fetch or body stop without another request',async()=>{
 let time=0,calls=0;const fence=createMyAuto401GetFence(async()=>{calls++;return new Response('');},{clock:()=>time});
 time=MAX_ELAPSED_MS;await assert.rejects(fence.fetch(BASE+'?acl=',{method:'GET',redirect:'error'}));assert.equal(calls,0);
 for(const stalled of ['fetch','body']){
  const abort=new AbortController();let called=0,cancelled=false;
  const pending=createMyAuto401GetFence(async()=>{
   called++;if(stalled==='fetch')return new Promise(()=>{});
   return new Response(new ReadableStream({cancel(){cancelled=true;}}));
  });
  const result=pending.fetch(BASE+'?acl=',{method:'GET',redirect:'error',signal:abort.signal});
  await new Promise(resolve=>setImmediate(resolve));abort.abort();await assert.rejects(result);
  await assert.rejects(pending.fetch(BASE+'?acl=',{method:'GET',redirect:'error'}));assert.equal(called,1);
  if(stalled==='body')assert.equal(cancelled,true);
 }
});

test('only finite complete message phrases and static JSON paths survive tokens, arbitrary keys and private nested values',()=>{
 const values=[
  {message:CANARY,error:{message:'Unauthorized',code:CANARY,[CANARY]:CANARY},data:{message:CANARY},[CANARY]:CANARY,status:401,success:false},
  {message:'Unauthorized '+CANARY,error:CANARY,errors:[{message:CANARY}]},
  {data:{error:{message:'Authentication required'}}},[CANARY],CANARY,401,null,
 ];
 for(const value of values){
  const raw=json(value),result=projectSavedMyAuto401(json(receipt(raw)),raw),encoded=JSON.stringify(result);
  assert.equal(encoded.includes(CANARY),false);assert.equal(encoded.includes('user@example.invalid'),false);
  assert.equal(result.body.rawTextIncluded,false);assert.equal(result.responseAuthHeaders.names,null);
 }
 const raw=json(values[0]),body=projectSavedMyAuto401(json(receipt(raw)),raw).body;
 assert.equal(body.unknownKeyCount,1);assert.deepEqual(body.recognizedMessages,[{field:'error.message',code:'unauthorized',message:'Unauthorized'}]);
 assert.ok(body.knownFields.some(row=>row.field==='status'&&row.equals401===true));
 assert.ok(body.knownFields.some(row=>row.field==='success'&&row.type==='boolean'));
 for(const [raw,format,recognized]of [[Buffer.from('Unauthorized'),'text',1],
  [Buffer.from('<html>Unauthorized '+CANARY+'</html>'),'html_or_xml',0],[Buffer.from([0xff]),'non_utf8',0],[Buffer.alloc(0),'empty',0]]){
  const result=projectSavedMyAuto401(json(receipt(raw)),raw);assert.equal(result.body.format,format);
  assert.equal(result.body.recognizedMessages.length,recognized);assert.equal(JSON.stringify(result).includes(CANARY),false);
 }
});

async function invocationFixture(run){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-myauto-401-')),root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
 const git=args=>execFileSync('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
  await fs.writeFile(path.join(root,'controller.txt'),'reviewed\n');git(['add','--all']);git(['commit','-qm','fixture controller']);const parent=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
  git(['add','--all']);git(['commit','-qm','marker only']);const head=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  await run({root,environment:{...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:'99991',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath}});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}

test('native marker-only first push is required and verification needs no credential or network',async()=>invocationFixture(async profile=>{
 assert.equal(verifyMyAuto401InspectionInvocation(profile).sourceSha,profile.environment.GITHUB_SHA);
 for(const [key,value]of [['GITHUB_ACTIONS','false'],['GITHUB_EVENT_NAME','workflow_dispatch'],['GITHUB_EVENT_NAME','schedule'],
  ['GITHUB_WORKFLOW_REF','foreign'],['GITHUB_JOB','collect'],['GITHUB_RUN_ATTEMPT','2'],['GITHUB_RUN_ID','invalid']])
  assert.throws(()=>verifyMyAuto401InspectionInvocation({...profile,environment:{...profile.environment,[key]:value}}));
 const noCredentials={...profile.environment};delete noCredentials.YC_OBJECT_STORAGE_ACCESS_KEY_ID;delete noCredentials.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 let calls=0;const output=[],fetcher=async()=>{calls++;throw Error(CANARY);};
 assert.equal(await myAuto401InspectionMain({...profile,environment:noCredentials,argv:['--verify'],fetcher,output:v=>output.push(v)}),0);
 assert.equal(calls,0);assert.equal(await myAuto401InspectionMain({...profile,argv:['--inspect','--key=foreign'],fetcher,output:v=>output.push(v)}),1);
 assert.equal(calls,0);assert.equal(await myAuto401InspectionMain({...profile,argv:['--inspect'],fetcher,output:v=>output.push(v)}),1);
 assert.equal(calls,1);assert.equal(JSON.stringify(output).includes(CANARY),false);
}));

test('native code changes during inspection invalidate the result before it is emitted',async()=>invocationFixture(async profile=>{
 const wire=transport({before:async({key,part})=>{if(key===RAW_KEY&&part==='body')await fs.writeFile(path.join(profile.root,'controller.txt'),'changed\n');}}),output=[];
 assert.equal(await myAuto401InspectionMain({...profile,argv:['--inspect'],fetcher:wire.fetcher,output:value=>output.push(value)}),1);
 assert.equal(wire.calls.length,6);assert.equal(output.length,1);assert.equal(output[0].completed,false);assert.equal(output[0].result,undefined);
}));

test('the workflow verifies and tests the fixed target before injecting REG credentials and retains only sanitized JSON',async()=>{
 const workflow=await fs.readFile(new URL('../.github/workflows/inspect-georgia-myauto-401-47599716848.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes("paths: ['"+MARKER+"']"));assert.equal(workflow.includes('workflow_dispatch'),false);
 assert.ok(workflow.indexOf('node --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-inspect-georgia-myauto-401-47599716848.test.mjs')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.equal(/ssh|curl|wget|npm|upload.*raw/i.test(workflow),false);
 assert.ok(workflow.includes('path: georgia-myauto-401-47599716848-readonly.json'));
});
