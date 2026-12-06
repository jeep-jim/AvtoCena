import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {TARGET_IDENTITY,TARGET_CONTROLLER,SOURCE_ROOT,MARKER,OPERATION,WORKFLOW,PROVIDER,MAX_LIST_GETS,MAX_TOTAL_GETS,MAX_ELAPSED_MS,
 createGeorgiaSourceProbeGetFence,inspectGeorgiaSourceProgress,projectGeorgiaLatestReceipt,verifyGeorgiaSourceProbeInvocation,georgiaSourceProbeMain}
 from '../scripts/catalog-next/inspect-georgia-source-47616667691.mjs';
import {AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,collectAutoPapaQueueProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {AUTOPAPA_HEADERS,autoPapaSourceUrl} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
const CANARY='PRIVATE-CANARY https://private.invalid/listing?token=do-not-print',BASE='https://s3.regru.cloud/avtocena-staging-8120751';
const PREFIX='migration-staging/full-20261011/',PHYSICAL='/avtocena-staging-8120751/'+PREFIX;
const firstAt=Date.parse('2026-12-06T06:12:00.000Z'),clock=()=>firstAt+3600000;
const iso=offset=>new Date(firstAt+offset).toISOString(),bytes=value=>Buffer.from(JSON.stringify(value)+'\n');
const hash=value=>createHash('sha256').update(value).digest('hex');
const receiptKey=sequence=>SOURCE_ROOT+'response-receipts/autopapa-list/'+sequence+'.json';
const rawKey=sequence=>SOURCE_ROOT+'raw/autopapa-list/'+sequence+'.bin';
const xml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const listUrl=cursor=>BASE+'?'+new URLSearchParams({'list-type':'2','max-keys':'1000','encoding-type':'url','prefix':PREFIX+SOURCE_ROOT,
 ...(cursor===undefined?{}:{'continuation-token':cursor})});

function receipt(sequence,{page=sequence,attempt=1,terminal=false}={}){
 return {version:2,kind:'georgia-provider-source-response-v2',market:'georgia',sourceId:PROVIDER.sourceId,
  identity:{...TARGET_IDENTITY},scopeSha256:PROVIDER.scopeSha256,sequence,sourcePageNumber:page,attemptNumber:attempt,
  invocationSha256:'a'.repeat(64),previousReceiptSha256:sequence===1?null:'b'.repeat(64),
  request:{method:'GET',url:autoPapaSourceUrl(page),headersSha256:hash(bytes(AUTOPAPA_HEADERS))},
  requestedAt:iso(sequence*10000),receivedAt:iso(sequence*10000+100),parsedAt:iso(sequence*10000+200),
  response:{httpStatus:200,contentType:'text/html',redirected:false},raw:{key:rawKey(sequence),bytes:123,sha256:'d'.repeat(64)},failure:null,
  analysis:{sourcePageNumber:page,pagination:{currentPage:page,nextPage:terminal?null:page+1,nextUrl:terminal?null:autoPapaSourceUrl(page+1),
   linkedPages:terminal?[page]:[page,1472],terminal},diagnostics:{secret:CANARY},rows:[{sourceOfferId:CANARY,rawRowSha256:'e'.repeat(64)}]},
  retry:{allowed:false,delayMs:null,reason:'page_complete'}};
}
function queueReceipt(attempt){
 const value=receipt(20+attempt,{page:20,attempt});value.analysis=null;value.failure='georgia_provider_capture_http_status';
 value.response.httpStatus=503;value.raw.bytes=189;value.raw.sha256='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
 value.retry={allowed:attempt<5,delayMs:attempt<5?[30000,90000,300000,600000][attempt-1]:null,
  reason:attempt<5?'bounded_exact_queue_full_retry':'attempts_exhausted'};return value;
}

function transport({empty=false,pageSize=9,badAcl=null,mutateReceipt,fail,collection=false,terminal=false,readEtag,readSize,extraKey}={}){
 const objects=new Map(),calls=[];
 const put=(key,data,offset=0)=>objects.set(key,{data:Buffer.from(data),etag:'"opaque-etag-canary-'+objects.size+'"',lastModified:iso(offset)});
 if(!empty){
  put(SOURCE_ROOT+'invocation.json',CANARY);
  if(collection)put(SOURCE_ROOT+'collection.json',CANARY,120000);
  for(let sequence=1;sequence<=10;sequence++){
   const value=receipt(sequence,{terminal:terminal&&sequence===10});mutateReceipt?.(value);
   put(rawKey(sequence),CANARY,sequence*10000);put(receiptKey(sequence),bytes(value),sequence*10000+1000);
  }
 }
 if(extraKey)put(extraKey,CANARY);
 const fetcher=async(input,init)=>{
  const url=new URL(input),key=url.pathname.startsWith(PHYSICAL)?url.pathname.slice(PHYSICAL.length):null;
  calls.push({method:init.method,key,query:[...url.searchParams],url:String(url)});
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(url.origin,'https://s3.regru.cloud');assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
  if(fail)throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET',message:CANARY}});
  if(url.searchParams.has('acl'))return new Response(badAcl==='bucket'?'<AccessControlPolicy/>':acl(key!==null&&badAcl===key?'foreign':'owner'));
  if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  if(url.searchParams.has('list-type')){
   assert.equal(url.searchParams.get('prefix'),PREFIX+SOURCE_ROOT);
   const cursor=url.searchParams.get('continuation-token'),offset=cursor===null?0:Number(cursor.slice(1));
   const all=[...objects].sort(([a],[b])=>a<b?-1:1),rows=all.slice(offset,offset+pageSize),more=offset+rows.length<all.length;
   const body='<ListBucketResult><Name>avtocena-staging-8120751</Name><Prefix>'+encodeURIComponent(PREFIX+SOURCE_ROOT)
    +'</Prefix><MaxKeys>1000</MaxKeys><EncodingType>url</EncodingType><KeyCount>'+rows.length+'</KeyCount><IsTruncated>'+more+'</IsTruncated>'
    +(cursor===null?'':'<ContinuationToken>'+cursor+'</ContinuationToken>')
    +rows.map(([key,row])=>'<Contents><Key>'+encodeURIComponent(PREFIX+key)+'</Key><ETag>'+xml(row.etag)+'</ETag><Size>'+row.data.length
     +'</Size><LastModified>'+row.lastModified+'</LastModified><Type>Normal</Type></Contents>').join('')
    +(more?'<NextContinuationToken>c'+(offset+rows.length)+'</NextContinuationToken>':'')+'</ListBucketResult>';
   return new Response(body);
  }
  const row=objects.get(key);assert.ok(row);return new Response(readSize?Buffer.concat([row.data,Buffer.from(' ')]):row.data,
   {headers:{etag:readEtag??row.etag}});
 };
 return {fetcher,calls,objects};
}

test('the sole target is the real marker owner and exact queue scope, never the approved controller parent',()=>{
 assert.deepEqual(TARGET_IDENTITY,{runId:'47616667691',attempt:'1',revision:'42fe569da49a0bee45ace9f80d66a1d5aeb47c30'});
 assert.equal(TARGET_CONTROLLER,'800996c4ebecd2c5a9676292a18a66ecdd580e48');assert.notEqual(TARGET_IDENTITY.revision,TARGET_CONTROLLER);
 assert.equal(PROVIDER.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
 assert.equal(SOURCE_ROOT,parserProviderSourceRoot('georgia',TARGET_IDENTITY,'autopapa_georgia_open'));
 assert.equal(MAX_TOTAL_GETS,MAX_LIST_GETS+4);
});

test('the actual queue-profile collector and parser generate a compatible terminal response receipt',async()=>{
 const objects=new Map();let time=firstAt;
 const storage={root:SOURCE_ROOT,assertPrivateBucket:async()=>({verified:true}),read:async key=>objects.get(key)??null,
  create:async(key,value)=>{assert.equal(objects.has(key),false);objects.set(key,Buffer.from(value));}};
 await collectAutoPapaQueueProviderSource({identity:TARGET_IDENTITY,storage,assertAuthority:async()=>true,
  now:()=>new Date(time++).toISOString(),pause:async ms=>{time+=ms;},
  request:async()=>new Response(autoPapaHtml({last:1}),{headers:{'content-type':'text/html'}})});
 const actual=projectGeorgiaLatestReceipt(objects.get(receiptKey(1)),{sequence:1});
 assert.equal(actual.identityVerified,true);assert.equal(actual.reportedCompletedPages,1);assert.equal(actual.page.terminal,true);
 assert.equal(actual.httpStatus,200);assert.equal(actual.page.rows,1);assert.equal(actual.receiptSha256,hash(objects.get(receiptKey(1))));
});

test('the real private adapter lists only this provider and reads numeric latest receipt, not raw or collection bodies',async()=>{
 const wire=transport(),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,true,JSON.stringify(report.failure));assert.equal(report.privateBucketVerified,true);assert.equal(report.listingComplete,true);
 assert.equal(report.atomicSnapshot,false);assert.equal(report.phaseEvidence,'response_receipts_observed');
 assert.equal(report.requests.bucketMetadataGets,2);assert.equal(report.requests.listGets,3);assert.equal(report.requests.receiptGets,1);assert.equal(report.requests.receiptAclGets,1);
 const row=report.provider;assert.equal(row.latestReceiptSequence,10);assert.equal(row.receiptObjects,10);assert.equal(row.rawObjects,10);
 assert.equal(row.latest.sourcePageNumber,10);assert.equal(row.latest.page.highestLinkedPage,1472);
 assert.equal(row.latestObjectStoredAt,iso(101000));assert.deepEqual(row.retainedResponseRate,{intervals:9,elapsedMs:90000,responsesPerMinute:6});
 assert.deepEqual(wire.calls.filter(row=>row.key!==null&&row.query.length===0).map(row=>row.key),[receiptKey(10)]);
 const serialized=JSON.stringify(report);
 for(const secret of [CANARY,'opaque-etag-canary','request.url','sourceOfferId','headersSha256','rawRowSha256',SOURCE_ROOT,environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY])
  assert.equal(serialized.includes(secret),false,secret);
 for(const key of ['writes','sourceRequests','hostRequests','controlReads','stateReads','rawSourceBodiesRead','collectionBodiesRead'])assert.equal(report.scope[key],0,key);
 for(const key of ['collectionHashVerified','receiptChainVerified','fullProviderReplayPerformed','captureCompletenessProven','marketCoverageComplete',
  'publicationAuthority','replayProgressEstablished','processLivenessEstablished'])assert.equal(report.scope[key],false,key);
});

for(const [label,options,evidence]of [['empty',{empty:true},'no_provider_objects_observed'],
 ['terminal-before-seal',{terminal:true},'terminal_receipt_observed_without_collection_marker'],
 ['seal-listing-only',{terminal:true,collection:true},'collection_marker_observed']]){
 test(label+' remains bounded phase evidence, never full replay or process-liveness proof',async()=>{
  const wire=transport(options),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
  assert.equal(report.completed,true,JSON.stringify(report.failure));assert.equal(report.phaseEvidence,evidence);
  assert.equal(report.scope.captureCompletenessProven,false);assert.equal(report.scope.replayProgressEstablished,false);
  assert.equal(report.scope.collectionHashVerified,false);assert.equal(report.scope.processLivenessEstablished,false);
  assert.equal(report.provider.collectionPresent,Boolean(options.collection));
  if(options.empty){assert.equal(report.requests.totalGets,3);assert.equal(report.provider.latest,null);assert.equal(report.provider.latestObjectStoredAt,null);}
  else assert.equal(report.provider.latest.page.terminal,true);
  assert.equal(wire.calls.some(row=>row.key?.endsWith('/collection.json')),false);
 });
}

test('the fence denies mutations, aggregate/MyAuto/sibling roots, source/raw bodies, controls, leases and arbitrary reads before transport',async()=>{
 let calls=0;const fence=createGeorgiaSourceProbeGetFence(async()=>{calls++;return new Response('');});
 const good={method:'GET',redirect:'error'},url=BASE+'/'+PREFIX+receiptKey(10);
 for(const method of ['PUT','POST','PATCH','DELETE','HEAD'])await assert.rejects(fence.fetch(listUrl(),{...good,method}),/readonly_request/);
 for(const [target,options]of [[listUrl(),{...good,body:'x'}],[listUrl(),{...good,redirect:'follow'}],
  [listUrl().replace('47616667691','47616667692'),good],[listUrl().replace('autopapa_georgia_open','myauto_georgia_list'),good],
  [listUrl()+'&delimiter=%2F',good],[listUrl()+'&max-keys=1',good],['https://autopapa.ge/en/usd/search',good],
  ['https://avtocena.com/api/health',good],[BASE+'?delete=',good],[url,good],[url+'#secret',good]])
  await assert.rejects(fence.fetch(target,options),/readonly_request/);
 assert.equal(calls,0);
 assert.throws(()=>fence.allowLatest([{sourceId:'myauto_georgia_list',sequence:10,key:receiptKey(10)}]),/receipt_selection/);
 assert.throws(()=>fence.allowLatest([{sourceId:PROVIDER.sourceId,sequence:10,key:receiptKey(10)},{sourceId:PROVIDER.sourceId,sequence:9,key:receiptKey(9)}]),/receipt_selection/);
 fence.allowLatest([{sourceId:PROVIDER.sourceId,sequence:10,key:receiptKey(10)}]);
 for(const target of [BASE+'/'+PREFIX+rawKey(10),BASE+'/'+PREFIX+SOURCE_ROOT+'collection.json',url.replace('/10.json','/9.json'),
  BASE+'/'+PREFIX+'catalog/operations/collection-controls-v1.json',BASE+'/'+PREFIX+'catalog/market-rebuild/v1/georgia/lease.json',listUrl()])
  await assert.rejects(fence.fetch(target,good),/readonly_request/);
 await fence.fetch(url+'?acl=',good);await fence.fetch(url,good);assert.equal(calls,2);
 await assert.rejects(fence.fetch(url,good),/read_budget/);assert.equal(calls,2);
});

test('24 list requests, 28 total GETs and 180 seconds remain hard independent budgets',async()=>{
 let calls=0,time=0;const fence=createGeorgiaSourceProbeGetFence(async()=>{calls++;return new Response('');},{clock:()=>time});
 const options={method:'GET',redirect:'error'};
 await fence.fetch(BASE+'?acl=',options);await fence.fetch(BASE+'?policy=',options);
 for(let index=0;index<MAX_LIST_GETS;index++)await fence.fetch(listUrl(index===0?undefined:'cursor'+index),options);
 await assert.rejects(fence.fetch(listUrl('one-too-many'),options),/list_budget/);
 fence.allowLatest([{sourceId:PROVIDER.sourceId,sequence:10,key:receiptKey(10)}]);
 await fence.fetch(BASE+'/'+PREFIX+receiptKey(10)+'?acl=',options);await fence.fetch(BASE+'/'+PREFIX+receiptKey(10),options);
 assert.equal(calls,28);assert.equal(fence.counts().totalGets,MAX_TOTAL_GETS);
 await assert.rejects(fence.fetch(BASE+'?acl=',options),/read_budget/);assert.equal(calls,28);
 const timed=createGeorgiaSourceProbeGetFence(async()=>{calls++;return new Response('');},{clock:()=>time});
 time=MAX_ELAPSED_MS;await assert.rejects(timed.fetch(BASE+'?acl=',options),/read_budget/);assert.equal(calls,28);
});

for(const [label,options,code]of [['bucket-privacy',{badAcl:'bucket'},'georgia_source_progress_unavailable'],
 ['object-privacy',{badAcl:receiptKey(10)},'parser_storage_object_acl'],['changed-etag',{readEtag:'"changed"'},'georgia_source_probe_receipt_etag_changed'],
 ['changed-length',{readSize:true},'georgia_source_probe_receipt_size_changed'],['unknown-own-object',{extraKey:SOURCE_ROOT+'unexpected.json'},'georgia_source_progress_unavailable']]){
 test(label+' fails closed without disclosing private response data',async()=>{
  const wire=transport(options),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
  assert.equal(report.completed,false);assert.equal(report.failure.errorCode,code);
  assert.equal(JSON.stringify(report).includes(CANARY),false);assert.equal(report.provider?.latest??null,null);
  if(label.includes('privacy')||label==='unknown-own-object')assert.equal(report.requests.receiptGets,0);
 });
}

test('transport and redirect failures cannot cause a repeated wire request or export arbitrary errors',async()=>{
 const wire=transport({fail:true}),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,false);assert.equal(wire.calls.length,1);assert.equal(report.requests.totalGets,1);
 assert.equal(report.requests.lastFailure.transportCode,'ECONNRESET');assert.equal(JSON.stringify(report).includes(CANARY),false);
 let calls=0;const fence=createGeorgiaSourceProbeGetFence(async()=>{calls++;return new Response(CANARY,{status:302,headers:{location:CANARY}});});
 await assert.rejects(fence.fetch(BASE+'?acl=',{method:'GET',redirect:'error'}),/transport/);
 await assert.rejects(fence.fetch(BASE+'?acl=',{method:'GET',redirect:'error'}),/read_budget/);assert.equal(calls,1);
 assert.equal(JSON.stringify(fence.counts()).includes(CANARY),false);
});

for(let attempt=1;attempt<=5;attempt++)test('the exact declared queue profile projects saved attempt '+attempt+' without reading or retrying a source body',()=>{
 const value=queueReceipt(attempt),projected=projectGeorgiaLatestReceipt(bytes(value),{sequence:value.sequence});
 assert.equal(projected.attemptNumber,attempt);assert.equal(projected.retryAllowed,attempt<5);
 assert.equal(projected.retryDelayMs,attempt<5?[30000,90000,300000,600000][attempt-1]:null);
 assert.equal(projected.reportedCompletedPages,19);assert.equal(projected.httpStatus,503);assert.equal(projected.page,null);
});

test('a generic body on the fourth attempt remains terminal and the inspector never resets page attempts',()=>{
 const value=queueReceipt(4);value.raw.sha256='d'.repeat(64);value.retry={allowed:false,delayMs:null,reason:'attempts_exhausted'};
 assert.equal(projectGeorgiaLatestReceipt(bytes(value),{sequence:value.sequence}).retryAllowed,false);
 value.retry={allowed:true,delayMs:600000,reason:'bounded_transient_retry'};
 assert.throws(()=>projectGeorgiaLatestReceipt(bytes(value),{sequence:value.sequence}),/receipt_retry/);
});

test('the declared queue body cannot be relabelled as generic retry even before its longer waits',()=>{
 for(const attempt of [1,2]){
  const value=queueReceipt(attempt);value.retry.reason='bounded_transient_retry';
  assert.throws(()=>projectGeorgiaLatestReceipt(bytes(value),{sequence:value.sequence}),/receipt_retry/);
 }
});

test('a parsed successful AutoPapa page requires the actual HTML or XHTML content type',()=>{
 const value=receipt(10);
 for(const contentType of ['application/json','text/plain','other','missing',null]){
  value.response.contentType=contentType;
  assert.throws(()=>projectGeorgiaLatestReceipt(bytes(value),{sequence:10}),/receipt_page/);
 }
 value.response.contentType='application/xhtml+xml';
 assert.equal(projectGeorgiaLatestReceipt(bytes(value),{sequence:10}).reportedCompletedPages,10);
});

test('owner, schema, sequence, declared raw/request bindings, queue pin and retry timing are exact',()=>{
 const value=queueReceipt(4),row={sequence:value.sequence};
 for(const [change,code]of [[v=>v.identity.revision=TARGET_CONTROLLER,'identity'],[v=>v.identity.attempt='2','identity'],
  [v=>v.sourceId='myauto_georgia_list','schema'],[v=>v.scopeSha256='2ea27716a66062adf019c74a4e3d158c70fe59c77be033801d433c49a26195b9','scope'],
  [v=>v.sequence++,'sequence'],[v=>v.attemptNumber=6,'sequence'],[v=>v.invocationSha256=CANARY,'chain'],
  [v=>v.raw.key=rawKey(1),'raw'],[v=>v.raw.bytes=-1,'raw'],[v=>v.raw.sha256='d'.repeat(64),'retry'],
  [v=>v.request.url=CANARY,'request'],[v=>v.request.headersSha256='a'.repeat(64),'request'],[v=>v.retry.delayMs=300000,'retry'],
  [v=>v.response.redirected=true,'retry'],[v=>v.response.httpStatus=403,'retry'],[v=>v.response.contentType='text/plain','retry'],
  [v=>v.receivedAt=iso(1),'time']]){
  const changed=structuredClone(value);change(changed);
  assert.throws(()=>projectGeorgiaLatestReceipt(bytes(changed),row),{message:'georgia_source_probe_receipt_'+code});
 }
 assert.throws(()=>projectGeorgiaLatestReceipt(Buffer.from(JSON.stringify(value)),row),/receipt_encoding/);
 const failed=receipt(10);failed.analysis=null;failed.failure=CANARY;failed.retry={allowed:false,delayMs:null,reason:'unrecognized_success_body'};
 const projected=projectGeorgiaLatestReceipt(bytes(failed),{sequence:10});assert.equal(projected.failureCode,'source_parse_or_validation_failed');
 assert.equal(JSON.stringify(projected).includes(CANARY),false);
 const unverified=queueReceipt(4);unverified.receivedAt=null;unverified.raw=null;unverified.response={httpStatus:null,contentType:null,redirected:false};
 unverified.failure='georgia_provider_capture_request_failed';unverified.retry={allowed:false,delayMs:null,reason:'transport_unverified'};
 assert.equal(projectGeorgiaLatestReceipt(bytes(unverified),{sequence:unverified.sequence}).httpStatus,null);
});

test('a mismatched latest receipt does not turn a listing into a successful observation',async()=>{
 const wire=transport({mutateReceipt:value=>{value.identity.revision=TARGET_CONTROLLER;}}),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,false);assert.equal(report.failure.errorCode,'georgia_source_probe_receipt_identity');
 assert.equal(report.provider.latest,null);assert.equal(report.phaseEvidence,null);assert.equal(JSON.stringify(report).includes(CANARY),false);
});

async function invocationFixture(run){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-source3-observer-')),root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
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
   GITHUB_RUN_ID:'60000000000',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath,RUNNER_TEMP:directory}});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}

test('native marker-only first push is verified before credentials or any transport call',async()=>invocationFixture(async profile=>{
 assert.equal(verifyGeorgiaSourceProbeInvocation(profile).sourceSha,profile.environment.GITHUB_SHA);
 assert.notEqual(profile.environment.GITHUB_SHA,TARGET_IDENTITY.revision);
 for(const [key,value]of [['GITHUB_EVENT_NAME','workflow_dispatch'],['GITHUB_EVENT_NAME','schedule'],['GITHUB_WORKFLOW_REF','foreign'],
  ['GITHUB_RUN_ATTEMPT','2'],['GITHUB_JOB','collect'],['GITHUB_REF','refs/heads/other']])
  assert.throws(()=>verifyGeorgiaSourceProbeInvocation({...profile,environment:{...profile.environment,[key]:value}}));
 let calls=0;const output=[],fetcher=async()=>{calls++;throw Error(CANARY);};
 const noCredentials={...profile.environment};delete noCredentials.YC_OBJECT_STORAGE_ACCESS_KEY_ID;delete noCredentials.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 assert.equal(await georgiaSourceProbeMain({...profile,environment:noCredentials,argv:['--verify'],fetcher,output:value=>output.push(value)}),0);assert.equal(calls,0);
 assert.equal(await georgiaSourceProbeMain({...profile,environment:{...noCredentials,GITHUB_EVENT_NAME:'schedule'},argv:['--inspect'],fetcher,output:value=>output.push(value)}),1);assert.equal(calls,0);
 assert.equal(await georgiaSourceProbeMain({...profile,argv:['--inspect'],fetcher,output:value=>output.push(value)}),1);assert.equal(calls,1);
 assert.equal(JSON.stringify(output).includes(CANARY),false);
}));

test('operational workflow has only marker push, offline checks before synthetic-free credential injection, and fixed sanitized artifact',async()=>{
 const workflow=await fs.readFile(new URL('../.github/workflows/inspect-georgia-source-47616667691.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes("paths: ['"+MARKER+"']"));assert.ok(workflow.includes('contents: read'));
 assert.ok(workflow.includes("github.run_attempt == '1'"));assert.ok(workflow.includes('fetch-depth: 2'));
 assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.ok(workflow.indexOf('tests/catalog-next-inspect-georgia-source-47616667691.test.mjs')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
 for(const forbidden of ['workflow_dispatch:','schedule:','SSH_PRIVATE','SOURCE_URL','--collect','--resume','--finalize'])assert.equal(workflow.includes(forbidden),false,forbidden);
 assert.ok(workflow.includes('path: georgia-source-47616667691-readonly.json'));assert.equal(workflow.includes('path: .'),false);
});
