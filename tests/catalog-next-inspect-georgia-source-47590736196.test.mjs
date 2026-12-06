import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {TARGET_IDENTITY,SOURCE_ROOT,MARKER,OPERATION,WORKFLOW,PROVIDERS,MAX_LIST_GETS,MAX_TOTAL_GETS,MAX_ELAPSED_MS,
 createGeorgiaSourceProbeGetFence,inspectGeorgiaSourceProgress,projectGeorgiaLatestReceipt,verifyGeorgiaSourceProbeInvocation,georgiaSourceProbeMain}
 from '../scripts/catalog-next/inspect-georgia-source-47590736196.mjs';
import {AUTOPAPA_PROVIDER_SCOPE_SHA256,collectAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {MYAUTO_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-myauto-saved-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {runGeorgiaCompleteSource,GEORGIA_COMPLETE_SOURCE_MARKER,GEORGIA_COMPLETE_SOURCE_OPERATION,GEORGIA_COMPLETE_SOURCE_WORKFLOW}
 from '../scripts/catalog-next/georgia-complete-source-entry.mjs';
import {parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
const CANARY='PRIVATE-CANARY https://private.invalid/listing?token=do-not-print',BASE='https://s3.regru.cloud/avtocena-staging-8120751';
const PREFIX='migration-staging/full-20261011/',PHYSICAL='/avtocena-staging-8120751/'+PREFIX;
const firstAt=Date.parse('2026-12-06T01:00:00.000Z'),clock=()=>firstAt+3600000;
const iso=offset=>new Date(firstAt+offset).toISOString(),bytes=value=>Buffer.from(JSON.stringify(value)+'\n');
const providerRoot=provider=>SOURCE_ROOT+'providers/'+provider.sourceId+'/';
const receiptKey=(provider,sequence)=>providerRoot(provider)+'response-receipts/'+provider.route+'/'+sequence+'.json';
const xml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const listUrl=cursor=>BASE+'?'+new URLSearchParams({'list-type':'2','max-keys':'1000','encoding-type':'url','prefix':PREFIX+SOURCE_ROOT,
 ...(cursor===undefined?{}:{'continuation-token':cursor})});

function receipt(provider,sequence){
 return {version:2,kind:'georgia-provider-source-response-v2',market:'georgia',sourceId:provider.sourceId,
  identity:{...TARGET_IDENTITY},scopeSha256:provider.scopeSha256,sequence,sourcePageNumber:sequence,attemptNumber:1,
  invocationSha256:'a'.repeat(64),previousReceiptSha256:sequence===1?null:'b'.repeat(64),
  request:{method:'GET',url:CANARY,headersSha256:'c'.repeat(64)},requestedAt:iso(sequence*10000),receivedAt:iso(sequence*10000+100),parsedAt:iso(sequence*10000+200),
  response:{httpStatus:200,contentType:provider.route==='myauto-list'?'application/json':'text/html',redirected:false},
  raw:{key:providerRoot(provider)+'raw/'+provider.route+'/'+sequence+'.bin',bytes:123,sha256:'d'.repeat(64)},failure:null,
  analysis:{sourcePageNumber:sequence,pagination:{currentPage:sequence,nextPage:sequence+1,nextUrl:CANARY,linkedPages:[sequence,4600],
   terminal:false,declaredTotal:92000,lastPage:4600},diagnostics:{secret:CANARY},rows:[{sourceOfferId:CANARY,rawRowSha256:'e'.repeat(64)}]},
  retry:{allowed:false,delayMs:null,reason:'page_complete'}};
}

function transport({empty=false,pageSize=9,badAcl=null,mutateReceipt,fail}={}){
 const objects=new Map(),calls=[];
 const put=(key,data,offset=0)=>objects.set(key,{data:Buffer.from(data),etag:'"opaque-etag-canary-'+objects.size+'"',lastModified:iso(offset)});
 if(!empty){
  put(SOURCE_ROOT+'invocation.json',CANARY);
  for(const [index,provider]of PROVIDERS.entries()){
   put(providerRoot(provider)+'invocation.json',CANARY);
   if(index===1)put(providerRoot(provider)+'collection.json',CANARY,25000);
   for(let sequence=1;sequence<=(index===0?10:2);sequence++){
    const value=receipt(provider,sequence);mutateReceipt?.(value,provider);
    put(providerRoot(provider)+'raw/'+provider.route+'/'+sequence+'.bin',CANARY,sequence*10000);
    put(receiptKey(provider,sequence),bytes(value),sequence*10000+1000);
   }
  }
 }
 const fetcher=async(input,init)=>{
  const url=new URL(input),key=url.pathname.startsWith(PHYSICAL)?url.pathname.slice(PHYSICAL.length):null;
  calls.push({method:init.method,key,query:[...url.searchParams],url:String(url)});
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(url.origin,'https://s3.regru.cloud');assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
  if(fail)throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET',message:CANARY}});
  if(url.searchParams.has('acl'))return new Response(acl(badAcl===(key??'bucket')?'foreign':'owner'));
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
  const row=objects.get(key);assert.ok(row);return new Response(row.data,{headers:{etag:row.etag}});
 };
 return {fetcher,calls,objects};
}

test('exact target scopes match the physical provider controllers',()=>{
 assert.deepEqual(PROVIDERS.map(row=>row.scopeSha256),[AUTOPAPA_PROVIDER_SCOPE_SHA256,MYAUTO_PROVIDER_SCOPE_SHA256]);
 assert.equal(SOURCE_ROOT,'catalog/market-rebuild/v1/georgia/runs/'+TARGET_IDENTITY.runId+'/'+TARGET_IDENTITY.attempt+'/source/');
});

test('the real provider collector and parser produce a compatible bounded progress receipt',async()=>{
 const provider=PROVIDERS[0],root=providerRoot(provider),objects=new Map();let time=firstAt;
 const storage={root,assertPrivateBucket:async()=>({verified:true}),read:async key=>objects.get(key)??null,
  create:async(key,value)=>{assert.equal(objects.has(key),false);objects.set(key,Buffer.from(value));}};
 await collectAutoPapaProviderSource({identity:TARGET_IDENTITY,storage,assertAuthority:async()=>true,
  now:()=>new Date(time++).toISOString(),pause:async ms=>{time+=ms;},
  request:async()=>new Response(autoPapaHtml({last:1}),{headers:{'content-type':'text/html'}})});
 const actual=projectGeorgiaLatestReceipt(objects.get(receiptKey(provider,1)),{sequence:1},provider);
 assert.equal(actual.identityVerified,true);assert.equal(actual.reportedCompletedPages,1);
 assert.equal(actual.httpStatus,200);assert.equal(actual.page.terminal,true);assert.equal(actual.page.rows,1);
});

test('real private adapter lists only the fixed run and reads only the numeric latest receipt per provider',async()=>{
 const wire=transport(),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,true,JSON.stringify(report.failure));assert.equal(report.privateBucketVerified,true);assert.equal(report.listingComplete,true);
 assert.equal(report.atomicSnapshot,false);assert.equal(report.scope.captureCompletenessProven,false);assert.equal(report.scope.fullProviderReplayPerformed,false);
 assert.equal(report.requests.bucketMetadataGets,2);assert.equal(report.requests.listGets,4);assert.equal(report.requests.receiptGets,2);assert.equal(report.requests.receiptAclGets,2);
 const [autopapa,myauto]=report.providers;
 assert.equal(autopapa.latestReceiptSequence,10);assert.equal(autopapa.receiptObjects,10);assert.equal(autopapa.rawObjects,10);
 assert.equal(autopapa.latest.sourcePageNumber,10);assert.equal(autopapa.latest.page.declaredLastPage,4600);assert.equal(autopapa.latest.page.declaredTotalRows,92000);
 assert.deepEqual(autopapa.retainedResponseRate,{intervals:9,elapsedMs:90000,responsesPerMinute:6});
 assert.equal(myauto.collectionPresent,true);assert.equal(myauto.latest.sequence,2);
 const documents=wire.calls.filter(row=>row.key!==null&&row.query.length===0).map(row=>row.key);
 assert.deepEqual(documents,[receiptKey(PROVIDERS[0],10),receiptKey(PROVIDERS[1],2)]);
 const serialized=JSON.stringify(report);
 for(const secret of [CANARY,'opaque-etag-canary','request.url','sourceOfferId','headersSha256','rawRowSha256',SOURCE_ROOT,environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY])
  assert.equal(serialized.includes(secret),false,secret);
 assert.ok(wire.calls.every(row=>row.method==='GET'));assert.equal(report.scope.rawSourceBodiesRead,0);
});

test('an empty observed prefix proves no completion and causes no object-body reads',async()=>{
 const wire=transport({empty:true}),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,true);assert.equal(report.aggregate.collectionPresent,false);assert.equal(report.requests.totalGets,3);
 assert.ok(report.providers.every(row=>row.receiptObjects===0&&row.latest===null&&row.retainedResponseRate===null));
 assert.equal(report.scope.captureCompletenessProven,false);
});

test('GET fence rejects mutations, foreign prefixes, source bodies, unselected receipts and redirects before transport',async()=>{
 let calls=0;const fence=createGeorgiaSourceProbeGetFence(async()=>{calls++;return new Response('');});
 const good={method:'GET',redirect:'error'},key=receiptKey(PROVIDERS[0],10),url=BASE+'/'+PREFIX+key;
 for(const [target,options]of [[listUrl(),{...good,method:'PUT'}],[listUrl(),{...good,method:'HEAD'}],[listUrl(),{...good,body:'x'}],
  [listUrl(),{...good,redirect:'follow'}],[listUrl().replace('47590736196','47590736197'),good],[listUrl()+'&delimiter=%2F',good],
  ['https://avtocena.com/api/health',good],[BASE+'?delete=',good],[url,good],[url+'#secret',good]])
  await assert.rejects(fence.fetch(target,options),/readonly_request/);
 assert.equal(calls,0);fence.allowLatest([{sourceId:PROVIDERS[0].sourceId,sequence:10,key}]);
 for(const target of [url.replace('/10.json','/9.json'),url.replace('/response-receipts/','/raw/').replace('.json','.bin'),BASE+'/'+PREFIX+'catalog/operations/collection-controls-v1.json'])
  await assert.rejects(fence.fetch(target,good),/readonly_request/);
 await fence.fetch(url+'?acl=',good);await fence.fetch(url,good);assert.equal(calls,2);
 await assert.rejects(fence.fetch(url,good),/read_budget/);assert.equal(calls,2);
 const duplicate=createGeorgiaSourceProbeGetFence(async()=>new Response(''));
 assert.throws(()=>duplicate.allowLatest([{sourceId:PROVIDERS[0].sourceId,sequence:10,key},
  {sourceId:PROVIDERS[0].sourceId,sequence:9,key:receiptKey(PROVIDERS[0],9)}]),/receipt_selection/);
});

test('listing and elapsed budgets are hard transport limits',async()=>{
 let calls=0,time=0;const fence=createGeorgiaSourceProbeGetFence(async()=>{calls++;return new Response('');},{clock:()=>time});
 for(let index=0;index<MAX_LIST_GETS;index++)await fence.fetch(listUrl(index===0?undefined:'cursor'+index),{method:'GET',redirect:'error'});
 await assert.rejects(fence.fetch(listUrl('one-too-many'),{method:'GET',redirect:'error'}),/list_budget/);assert.equal(calls,MAX_LIST_GETS);
 assert.equal(MAX_TOTAL_GETS,MAX_LIST_GETS+6);
 time=MAX_ELAPSED_MS;await assert.rejects(fence.fetch(BASE+'?acl=',{method:'GET',redirect:'error'}),/read_budget/);assert.equal(calls,MAX_LIST_GETS);
});

test('object ACL refusal and transport failure cannot reveal receipt contents or retry a wire request',async()=>{
 const denied=transport({badAcl:receiptKey(PROVIDERS[0],10)}),report=await inspectGeorgiaSourceProgress({environment,fetcher:denied.fetcher,clock});
 assert.equal(report.completed,false);assert.equal(report.failure.phase,'latest_autopapa_receipt');
 assert.equal(report.failure.errorCode,'parser_storage_object_acl');assert.equal(report.requests.receiptGets,0);
 const failed=transport({fail:true}),failure=await inspectGeorgiaSourceProgress({environment,fetcher:failed.fetcher,clock});
 assert.equal(failure.completed,false);assert.equal(failed.calls.length,1);assert.equal(failure.requests.totalGets,1);
 assert.equal(failure.requests.lastFailure.transportCode,'ECONNRESET');assert.equal(JSON.stringify(failure).includes(CANARY),false);
});

test('latest receipt identity is exact and failed responses expose only whitelisted metadata',async()=>{
 const provider=PROVIDERS[0],value=receipt(provider,3),row={sequence:3};
 for(const [patch,code]of [[{identity:{...TARGET_IDENTITY,revision:'a'.repeat(40)}},'identity'],[{sourceId:PROVIDERS[1].sourceId},'schema'],
  [{sequence:4},'sequence'],[{scopeSha256:'a'.repeat(64)},'scope']])
  assert.throws(()=>projectGeorgiaLatestReceipt(bytes({...value,...patch}),row,provider),{message:'georgia_source_probe_receipt_'+code});
 const failed={...value,analysis:null,failure:CANARY,response:{httpStatus:503,contentType:'text/plain',redirected:false},
  retry:{allowed:true,delayMs:30000,reason:'bounded_transient_retry'}};
 const projected=projectGeorgiaLatestReceipt(bytes(failed),row,provider);
 assert.equal(projected.failureCode,'source_parse_or_validation_failed');assert.equal(projected.reportedCompletedPages,2);
 assert.equal(projected.httpStatus,503);assert.equal(projected.retryAllowed,true);assert.equal(projected.page,null);
 assert.equal(JSON.stringify(projected).includes(CANARY),false);
 const wire=transport({mutateReceipt:value=>{value.identity.revision='a'.repeat(40);}}),report=await inspectGeorgiaSourceProgress({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,false);assert.equal(report.failure.errorCode,'georgia_source_probe_receipt_identity');
 assert.equal(report.providers[0].latest,null);assert.equal(JSON.stringify(report).includes(CANARY),false);
});

async function invocationFixture(run,{marker=MARKER,operation=OPERATION,workflow=WORKFLOW,job='inspect'}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-source-observer-')),root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
 const git=args=>execFileSync('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
  await fs.writeFile(path.join(root,'controller.txt'),'reviewed\n');git(['add','--all']);git(['commit','-qm','fixture controller']);const parent=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,marker),JSON.stringify({version:1,operation,approvedSourceSha:parent}));
  git(['add','--all']);git(['commit','-qm','marker only']);const head=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  await run({root,approvedSourceSha:parent,environment:{...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:workflow,GITHUB_JOB:job,
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:TARGET_IDENTITY.runId,GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath,RUNNER_TEMP:directory}});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}

test('the real native capture owns the marker HEAD and never substitutes its approved controller parent',async()=>invocationFixture(async profile=>{
 let captured;
 const result=await runGeorgiaCompleteSource({...profile,assertEnabled:async()=>true,
  createStorage:({identity})=>({root:parserSourceRoot('georgia',identity),assertPrivateBucket:async()=>({verified:true}),
   read:async()=>assert.fail('no source read in this identity check'),create:async()=>assert.fail('no source write in this identity check')}),
  collect:async({identity})=>{captured=identity;throw Error('georgia_complete_native_offline_identity_boundary');}});
 assert.ok(captured);assert.equal(result.completed,false);assert.equal(result.phase,'source_collection');
 assert.deepEqual(result.identity,captured);assert.equal(captured.revision,profile.environment.GITHUB_SHA);
 assert.notEqual(captured.revision,profile.approvedSourceSha);assert.equal(result.invocation.approvedSourceSha,profile.approvedSourceSha);
 assert.equal(TARGET_IDENTITY.revision,'0afd4a4153e6cf2870db19d909e15f5848da2435');
 assert.equal(result.storageCreateAttempts,0);assert.equal(result.sourceRequests,0);assert.equal(result.hostSessions,0);
},{marker:GEORGIA_COMPLETE_SOURCE_MARKER,operation:GEORGIA_COMPLETE_SOURCE_OPERATION,workflow:GEORGIA_COMPLETE_SOURCE_WORKFLOW,job:'collect'}));

test('marker-only first push is mandatory and verification runs without network or credentials',async()=>invocationFixture(async profile=>{
 assert.equal(verifyGeorgiaSourceProbeInvocation(profile).sourceSha,profile.environment.GITHUB_SHA);
 for(const [key,value]of [['GITHUB_EVENT_NAME','workflow_dispatch'],['GITHUB_EVENT_NAME','schedule'],['GITHUB_WORKFLOW_REF','foreign'],['GITHUB_RUN_ATTEMPT','2']])
  assert.throws(()=>verifyGeorgiaSourceProbeInvocation({...profile,environment:{...profile.environment,[key]:value}}));
 let calls=0;const output=[],fetcher=async()=>{calls++;throw Error(CANARY);};
 const noCredentials={...profile.environment};delete noCredentials.YC_OBJECT_STORAGE_ACCESS_KEY_ID;delete noCredentials.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 assert.equal(await georgiaSourceProbeMain({...profile,environment:noCredentials,argv:['--verify'],fetcher,output:value=>output.push(value)}),0);assert.equal(calls,0);
 assert.equal(await georgiaSourceProbeMain({...profile,argv:['--inspect'],fetcher,output:value=>output.push(value)}),1);assert.equal(calls,1);
 assert.equal(JSON.stringify(output).includes(CANARY),false);
}));
