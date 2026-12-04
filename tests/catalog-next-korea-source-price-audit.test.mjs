import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {collectKoreaSource,openKoreaSavedSource} from '../scripts/catalog-next/korea-intake.mjs';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot} from '../scripts/catalog-next/korea-contract.mjs';
import {auditKoreaSavedSourcePrices,validateKoreaPriceAuditReference,KOREA_PRICE_AUDIT_MARKER,
  KOREA_PRICE_AUDIT_OPERATION,KOREA_PRICE_AUDIT_WORKFLOW} from '../scripts/catalog-next/korea-source-price-audit.mjs';
import {verifyKoreaPriceAuditInvocation,readKoreaPriceAuditPlan,createKoreaPriceAuditReadOnlyStorage,
  runKoreaSourcePriceAudit} from '../scripts/catalog-next/korea-source-price-audit-entry.mjs';
import {koreaFixture,IDENTITY,START} from './fixtures/catalog-next-korea-source-fixture.mjs';

const fixedReference=()=>({version:1,kind:'korea-complete-source-reuse-v1',identity:createKoreaSourceIdentity({runId:'47272826473',attempt:'1',
  producerSha:'889dc15f294f1cfa438892f1a012339bd9a7f4d5',scope:KOREA_SOURCE_SCOPE}),
  archiveReceiptSha256:'7de2d568ae777f4300b007eb49203ff786fb1a239303e69ab4ea980a84792d01',pages:6044,count:120880});
const credentials={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const enabled={markets:{korea:{enabled:true}},sources:{encar_feed:{enabled:true}}};
const bucket='/avtocena-staging-8120751',physical=bucket+'/migration-staging/full-20261011/';
const sourceRoot=koreaSourceRoot(fixedReference().identity),controlsKey='catalog/operations/collection-controls-v1.json';
const acl='<AccessControlPolicy><Owner><ID>synthetic-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>synthetic-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';

function storageFixture(controls=enabled){
  const requests=[],objects=new Map([[sourceRoot+'packed/0.bin',Buffer.from('synthetic-part')]]);
  const fetcher=async(input,options)=>{
    const url=new URL(input),key=url.pathname.slice(physical.length);requests.push({url,method:options.method,key});
    assert.equal(options.method,'GET');assert.equal(url.origin,'https://s3.regru.cloud');
    if(url.searchParams.has('acl'))return new Response(url.pathname===bucket||objects.has(key)?acl:'',
      {status:url.pathname===bucket||objects.has(key)?200:404});
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(key===controlsKey)return new Response(JSON.stringify(controls));
    const data=objects.get(key);return new Response(data??'',{status:data?200:404,headers:data?{etag:'"synthetic-etag"'}:undefined});
  };
  return {fetcher,requests,objects};
}

async function nativeFixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'korea-price-audit-native-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
  await fs.mkdir(path.join(root,'.github/operations/catalog-next'),{recursive:true});
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
  await fs.mkdir(path.join(root,'data/catalog'),{recursive:true});
  await fs.writeFile(path.join(root,'.github/operations/catalog-next/korea-serving-plan.json'),JSON.stringify({version:1,market:'korea',minimumYear:2015,
    bootstrapSourceArchive:fixedReference()}));
  await fs.writeFile(path.join(root,'data/catalog/refresh-policy-v1.json'),JSON.stringify({pausedMarkets:{}}));
  const git=args=>execFileSync('git',['-c','user.name=Price audit test','-c','user.email=audit@example.invalid',...args],
    {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git(['init','-q','--initial-branch=main']);git(['add','--all']);git(['commit','-qm','synthetic reviewed controller']);
  const before=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,KOREA_PRICE_AUDIT_MARKER),JSON.stringify({version:1,operation:KOREA_PRICE_AUDIT_OPERATION,approvedSourceSha:before}));
  git(['add','--all']);git(['commit','-qm','synthetic marker only']);const after=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before,after,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={...credentials,GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ID:'49000000001',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:after,
    GITHUB_WORKFLOW_REF:KOREA_PRICE_AUDIT_WORKFLOW,GITHUB_JOB:'audit',GITHUB_EVENT_PATH:eventPath,RUNNER_TEMP:directory};
  return {root,environment,git,directory};
}

test('actual saved-source reader counts the exact Number price boundary, original duplicates and missing/nonfinite/currency categories without raw output',async()=>{
  const values=[1,99999,100000,'50000','100000',0,-2,null,undefined,'','Infinity','not-a-number',true];
  const rows=values.map((price,index)=>({inner_id:String(1001+index),data:{inner_id:String(1001+index),
    ...(price===undefined?{}:{price}),...(index===3?{}:{currency:index===1?'USD':'KRW'}),
    seller:'PRIVATE_SELLER_SENTINEL',url:'https://private.example/PRIVATE_URL_SENTINEL',history:{raw:'PRIVATE_HISTORY_SENTINEL'}}}));
  rows.push(structuredClone(rows[0]),{...structuredClone(rows[0]),data:{...rows[0].data,price:5}});
  const f=koreaFixture({pages:{1:{result:rows,meta:{page:1,next_page:null}}}});
  const saved=await collectKoreaSource(f.options()),source=await openKoreaSavedSource(f.verifyOptions());
  const reference={version:1,kind:'korea-complete-source-reuse-v1',identity:IDENTITY,archiveReceiptSha256:'a'.repeat(64),pages:saved.pages,count:saved.count};
  const requests=f.requestedPages(),writes=f.writes().length;let authorities=0;
  const result=await auditKoreaSavedSourcePrices({source,reference,assertAuthority:async()=>{authorities++;return true;},
    clock:()=>Date.parse(START),deadlineAt:Date.parse(START)+60000});
  assert.equal(result.sourceRows,15);assert.equal(result.uniqueIds,13);assert.equal(result.duplicateRows,2);
  assert.equal(result.identicalDuplicateRows,1);assert.equal(result.duplicateRowsDifferentFromFirst,1);
  assert.deepEqual(result.currency,{krwRows:13,missingRows:1,otherRows:1});
  assert.deepEqual(result.price,{missingRows:3,nonFinitePresentRows:2,zeroRows:1,negativeRows:1,positiveRows:8,
    nonNumberOrStringPresentRows:1,minFinite:-2,maxFinite:100000,minPositive:1,maxPositive:100000});
  assert.deepEqual(result.belowLegacyThreshold,{rows:6,uniqueIds:4,krwRows:4,missingCurrencyRows:1,otherCurrencyRows:1,min:1,max:99999});
  assert.ok(authorities>=2);assert.deepEqual(f.requestedPages(),requests);assert.equal(f.writes().length,writes);f.assertProtected();
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|private\.example|not-a-number/);
  await assert.rejects(()=>auditKoreaSavedSourcePrices({source,reference,assertAuthority:async()=>false,
    clock:()=>Date.parse(START),deadlineAt:Date.parse(START)+60000}),/authority/);
  await assert.rejects(()=>auditKoreaSavedSourcePrices({source,reference,assertAuthority:async()=>true,
    clock:()=>Date.parse(START),deadlineAt:Date.parse(START)}),/deadline/);
});

test('fixed complete Source4 pin rejects another producer, run, archive hash or counts',()=>{
  const ref=fixedReference();assert.deepEqual(validateKoreaPriceAuditReference(ref),ref);
  for(const changed of [{archiveReceiptSha256:'b'.repeat(64)},{pages:6043},{count:120879},
    {identity:{...ref.identity,runId:'47272826474'}},{identity:{...ref.identity,producerSha:'c'.repeat(40)}}])
    assert.throws(()=>validateKoreaPriceAuditReference({...ref,...changed}),/source4_pin/);
});

test('read-only native transport can read part zero, controls and privacy; lease/state/foreign source/discovery cannot reach fetch',async()=>{
  const f=storageFixture(),storage=createKoreaPriceAuditReadOnlyStorage({reference:fixedReference(),environment:credentials,
    fetcher:f.fetcher,deadlineAt:Date.now()+60000});
  assert.deepEqual(Object.keys(storage).sort(),['assertPrivateBucket','readControls','reads','source']);
  assert.deepEqual(Object.keys(storage.source),['read']);
  await storage.assertPrivateBucket();assert.deepEqual(await storage.readControls(),enabled);
  assert.equal((await storage.source.read(sourceRoot+'packed/0.bin')).toString(),'synthetic-part');
  for(const key of ['catalog/market-rebuild/v1/korea/lease.json','catalog/market-rebuild/v1/korea/accepted.json',
    sourceRoot.replace('/47272826473/','/47272826474/')+'PACKED_COMPLETE.json',sourceRoot+'pages/1.json']){
    const before=f.requests.length;await assert.rejects(()=>storage.source.read(key),/^Error: korea_/);assert.equal(f.requests.length,before);
  }
  assert.ok(f.requests.every(row=>row.method==='GET'));assert.deepEqual(storage.reads(),{bucketPrivacyGets:2,ownerControlsGets:1,sourceGets:2});
});

test('exact marker invocation and fresh owner controls authorize reads without acquiring a writer lease',async t=>{
  const x=await nativeFixture(t);assert.equal(verifyKoreaPriceAuditInvocation(x).sourceSha,x.environment.GITHUB_SHA);
  const plan=await readKoreaPriceAuditPlan(x.root);assert.deepEqual(plan.reference,fixedReference());
  for(const changed of [{GITHUB_WORKFLOW_REF:KOREA_PRICE_AUDIT_WORKFLOW.replace('source-price-audit','cycle')},
    {GITHUB_JOB:'cycle'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'not-native'}])
    assert.throws(()=>verifyKoreaPriceAuditInvocation({...x,environment:{...x.environment,...changed}}),/korea_price_audit_|readonly_invocation_/);
  const denied=storageFixture({...enabled,sources:{encar_feed:{enabled:false}}});
  const result=await runKoreaSourcePriceAudit({...x,fetcher:denied.fetcher,onProgress:async()=>{}});
  assert.equal(result.completed,false);assert.equal(result.errorCode,'korea_source_disabled');assert.equal(result.failedPhase,'owner_controls');
  assert.equal(result.storageReads.sourceGets,0);assert.equal(result.storageReads.ownerControlsGets,1);
  assert.equal(result.leaseAcquired,false);assert.equal(result.storageWrites,0);assert.equal(result.providerRequests,0);assert.equal(result.hostRequests,0);
  assert.ok(denied.requests.every(row=>row.url.pathname===bucket||row.key===controlsKey));
  const allowed=storageFixture(),missing=await runKoreaSourcePriceAudit({...x,fetcher:allowed.fetcher,onProgress:async()=>{}});
  assert.equal(missing.completed,false);assert.equal(missing.failedPhase,'restore');
  assert.ok(missing.readAuthority.checks>=2);assert.ok(missing.storageReads.sourceGets>0);
  assert.ok(allowed.requests.every(row=>row.url.pathname===bucket||row.key===controlsKey||row.key===sourceRoot+'PACKED_COMPLETE.json'));
  assert.doesNotMatch(JSON.stringify(missing),/synthetic-secret|synthetic-key|Authorization|https?:\/\//);
  assert.deepEqual((await fs.readdir(x.directory)).sort(),['event.json','repo']);
});

test('workflow is marker-only or exact manual dispatch, separated from the writer lane, and uploads only safe report files',async()=>{
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-korea-source-price-audit.yml',import.meta.url),'utf8');
  assert.match(workflow,/paths: \[\.github\/market-runs\/catalog-next-korea-source-price-audit\.json\]/);
  assert.match(workflow,/group: catalog-next-korea-source-price-audit\n/);
  assert.doesNotMatch(workflow,/schedule:|workflow_run:|AUTO_API_|SSH_PRIVATE|ssh |npm ci|contents: write/);
  assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.match(workflow,/path: \|\n            catalog-next-korea-source-price-audit-report\.json\n            catalog-next-korea-source-price-audit-report\.json\.sha256/);
});
