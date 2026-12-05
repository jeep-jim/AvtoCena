import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createEuropeSourceStorage} from '../scripts/catalog-next/europe-source-storage.mjs';
import {retainEuropeSourceResponse,iterateEuropeSavedSourceRows} from '../scripts/catalog-next/europe-saved-source.mjs';
import {buildEuropeSearchRequest} from '../scripts/catalog-next/europe-source-request.mjs';

const environment = {YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-access-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const identity = {runId:'801',attempt:'1'},ROOT = 'catalog/market-rebuild/v1/europe/runs/801/1/source/';
const PHYSICAL = '/avtocena-staging-8120751/migration-staging/full-20261011/';
const RAW = ROOT + 'raw/first-registration-2015-plus/1.bin';
const RECEIPT = ROOT + 'response-receipts/srp/first-registration-2015-plus/1.json';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const policy = JSON.parse(fs.readFileSync(new URL('../.github/operations/catalog-next/europe-source-policy.json',import.meta.url)));
const noPolicy = '<Error><Code>NoSuchBucketPolicy</Code></Error>';
const acl = (owner = 'owner') => '<AccessControlPolicy><Owner><ID>' + owner + '</ID></Owner><AccessControlList><Grant>'
  + '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>' + owner + '</ID></Grantee>'
  + '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const transport = () => Object.assign(Error('SECRET transport URL'),{cause:{code:'ECONNRESET'}});
function fixture() {
  const objects = new Map(),requests = [],pauses = [],hooks = {before:null,afterPut:null};
  let now = Date.parse('2026-12-05T01:00:00.000Z');
  const put = (key,data) => objects.set(key,Buffer.from(data));
  const fetcher = async (input,options) => {
    const url = new URL(input),key = url.pathname.startsWith(PHYSICAL) ? url.pathname.slice(PHYSICAL.length) : null;
    const row = {url,key,method:options.method,headers:options.headers,body:options.body,signal:options.signal};
    requests.push(row);
    assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');
    assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=synthetic-access-key\//);
    assert.match(options.headers['x-amz-date'],/^\d{8}T\d{6}Z$/);
    assert.equal(options.headers['x-amz-content-sha256'],hash(options.body ?? ''));
    assert.equal(options.signal.aborted,false);
    const injected = await hooks.before?.(row);
    if (injected) return injected;
    if (url.searchParams.has('acl')) return new Response(key === null || objects.has(key) ? acl() : '',
      {status:key === null || objects.has(key) ? 200 : 404});
    if (url.searchParams.has('policy')) return new Response(noPolicy,{status:404});
    assert.ok(key?.startsWith(ROOT));
    if (options.method === 'PUT') {
      assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
      assert.equal(options.headers['content-type'],'application/octet-stream');
      assert.equal(Object.hasOwn(options.headers,'if-match'),false);
      assert.match(options.headers.authorization,/SignedHeaders=[^,]*if-none-match[^,]*x-amz-acl/);
      if (objects.has(key)) return new Response('',{status:412});
      put(key,options.body);await hooks.afterPut?.(row);return new Response('',{status:200});
    }
    assert.equal(options.method,'GET');
    const bytes = objects.get(key);
    return new Response(bytes ?? '',{status:bytes ? 200 : 404,headers:bytes ? {etag:'"source-etag"'} : {}});
  };
  const storage = createEuropeSourceStorage({identity,environment,fetcher,clock:()=>now,
    pause:async milliseconds => {pauses.push(milliseconds);now+=milliseconds;}});
  return {storage,objects,requests,pauses,hooks,put,fetcher,now:()=>now,advance:ms=>{now+=ms;},
    puts:()=>requests.filter(row=>row.method==='PUT')};
}
async function ready(f) {assert.deepEqual(await f.storage.assertPrivateBucket(),{verified:true});f.requests.length=0;return f;}
const diagnosticPublic = error => {
  assert.doesNotMatch(error.message + JSON.stringify(error),/SECRET|synthetic-secret|synthetic-access-key|s3\.regru|catalog\/|migration-staging/);
  return true;
};

test('private bucket verification precedes source access and exports only a single-run read/create capability',async () => {
  const f=fixture();
  assert.deepEqual(Object.keys(f.storage).sort(),['assertPrivateBucket','create','read','root']);
  assert.equal(f.storage.root,ROOT);
  await assert.rejects(f.storage.read(RAW),/privacy_not_checked/);
  await assert.rejects(f.storage.create(RAW,Buffer.from('x'),{ifNoneMatch:'*'}),/privacy_not_checked/);
  assert.equal(f.requests.length,0);
  await f.storage.assertPrivateBucket();
  assert.deepEqual(f.requests.map(row=>[row.method,row.key,row.url.search]),[['GET',null,'?acl='],['GET',null,'?policy=']]);
});

test('actual signing and conditional source PUT preserve private ACL, exact bytes and empty error responses',async () => {
  const f=await ready(fixture());
  await f.storage.create(RAW,Buffer.from('{"raw":true}'),{ifNoneMatch:'*'});
  assert.deepEqual(await f.storage.read(RAW),Buffer.from('{"raw":true}'));
  assert.deepEqual(f.requests.map(row=>[row.method,row.url.search]),[['PUT',''],['GET','?acl='],['GET','']]);
  const detail=ROOT+'details/462337527.bin';
  await f.storage.create(detail,Buffer.alloc(0),{ifNoneMatch:'*'});
  assert.deepEqual(await f.storage.read(detail),Buffer.alloc(0));
  assert.equal(f.puts().length,2);
  await assert.rejects(f.storage.create(RECEIPT,Buffer.alloc(0),{ifNoneMatch:'*'}),/create_bytes/);
  assert.equal(f.puts().length,2);
});

test('foreign markets/runs, pointers, traversals, malformed page keys and arbitrary conditions fail before I/O',async () => {
  const f=await ready(fixture());
  const badKeys=[
    RAW.replace('/europe/','/uae/'),RAW.replace('/801/','/802/'),RAW.replace('/801/1/','/801/2/'),
    'catalog/market-rebuild/v1/europe/accepted.json','catalog/operations/collection-controls-v1.json',
    ROOT+'../accepted.json',ROOT+'raw/../1.bin',ROOT+'raw/%2e%2e/1.bin',
    ROOT+'raw/a/01.bin',ROOT+'raw/a/9007199254740992.bin',ROOT+'raw/a/1.json',
    ROOT+'response-receipts/srp/a/1.bin',ROOT+'response-receipts/vip/../1.json',
    ROOT+'details/0.bin',ROOT+'details/462337527.bin/extra',ROOT+'generation/complete.json',
    ROOT+'raw/a/1.bin?acl',ROOT+'raw/a/1.bin\n',ROOT+'complete.json',
  ];
  for(const key of badKeys) {
    await assert.rejects(f.storage.read(key),/key/);
    await assert.rejects(f.storage.create(key,Buffer.from('x'),{ifNoneMatch:'*'}),/key/);
  }
  for(const condition of [{},{ifMatch:'"old"'},{ifNoneMatch:'*',ifMatch:'"old"'},{ifNoneMatch:'no'},null]) {
    await assert.rejects(f.storage.create(RAW,Buffer.from('x'),condition),/create_only/);
  }
  assert.equal(f.requests.length,0);
});

test('endpoint, region, bucket, prefix and credentials cannot redirect the configured transport',() => {
  for(const key of ['YC_OBJECT_STORAGE_ENDPOINT','YC_OBJECT_STORAGE_REGION','YC_OBJECT_STORAGE_BUCKET','YC_OBJECT_STORAGE_PREFIX']) {
    assert.throws(()=>createEuropeSourceStorage({identity,environment:{...environment,[key]:'https://SECRET.invalid'},
      fetcher:()=>{throw Error('must not fetch');}}),/configuration/);
  }
  for(const [key,value] of [['YC_OBJECT_STORAGE_ACCESS_KEY_ID','x\nInjected: SECRET'],
    ['YC_OBJECT_STORAGE_SECRET_ACCESS_KEY',''],['YC_OBJECT_STORAGE_SECRET_ACCESS_KEY','SECRET\n']]) {
    assert.throws(()=>createEuropeSourceStorage({identity,environment:{...environment,[key]:value}}),/credentials/);
  }
  assert.throws(()=>createEuropeSourceStorage({identity:{runId:'../uae',attempt:'1'},environment}),/identity/);
});

test('public/foreign object ACLs stop before body reads and private bucket failures revoke access',async () => {
  for(const bad of ['public','foreign']) {
    const f=await ready(fixture());f.put(RAW,'private body');
    f.hooks.before=row=>row.key===RAW&&row.url.searchParams.has('acl')
      ?new Response(bad==='foreign'?acl('foreign'):acl().replace('</AccessControlList>','<Grant>SECRET</Grant></AccessControlList>')):null;
    await assert.rejects(f.storage.read(RAW),error=>{assert.match(error.message,/object_acl/);return diagnosticPublic(error);});
    assert.equal(f.requests.length,1);assert.equal(f.requests[0].url.search,'?acl=');
  }
  const f=await ready(fixture());
  f.hooks.before=row=>row.key===null&&row.url.searchParams.has('policy')
    ?new Response(JSON.stringify({Version:'2012-10-17',Statement:{Effect:'Allow',Principal:'*',Action:'*',Resource:'*'}})):null;
  await assert.rejects(f.storage.assertPrivateBucket(),/bucket_policy/);
  const count=f.requests.length;
  await assert.rejects(f.storage.read(RAW),/privacy_not_checked/);
  await assert.rejects(f.storage.create(RAW,Buffer.from('x'),{ifNoneMatch:'*'}),/privacy_not_checked/);
  assert.equal(f.requests.length,count);
});

test('bucket ACL and absent-policy proof are mandatory; changed verified privacy cannot silently rebind',async () => {
  for(const phase of ['acl','policy']) {
    const f=fixture();
    f.hooks.before=row=>row.key===null&&row.url.searchParams.has(phase)
      ?new Response(phase==='acl'?'SECRET public ACL':'<Error><Code>AccessDenied</Code>SECRET</Error>',{status:phase==='acl'?200:404}):null;
    await assert.rejects(f.storage.assertPrivateBucket(),error=>{assert.match(error.message,/bucket_(acl|policy)/);return diagnosticPublic(error);});
  }
  const f=await ready(fixture());
  f.hooks.before=row=>row.key===null&&row.url.searchParams.has('policy')
    ?new Response(JSON.stringify({Version:'2012-10-17',Statement:{Effect:'Deny'}})):null;
  await assert.rejects(f.storage.assertPrivateBucket(),/privacy_changed/);
  await assert.rejects(f.storage.read(RAW),/privacy_not_checked/);
});

test('failed concurrent bucket verification prevents an in-flight read from returning source bytes',async () => {
  const f=await ready(fixture());f.put(RAW,'bytes must stay private');let changed=false;
  f.hooks.before=async row=>{
    if(row.key===null&&row.url.searchParams.has('policy')) {
      return new Response('<Error><Code>AccessDenied</Code></Error>',{status:403});
    }
    if(row.key===RAW&&!row.url.search&&!changed) {
      changed=true;await assert.rejects(f.storage.assertPrivateBucket(),/bucket_policy/);
    }
  };
  await assert.rejects(f.storage.read(RAW),/privacy_not_checked/);
  assert.equal(f.puts().length,0);
});

test('overlapping bucket verifications cannot retain or resurrect authority after any observed failure',async t => {
  function deferred() {
    let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};
  }
  for(const order of ['new-success-old-failure','new-failure-old-success','old-success-new-failure',
    'new-success-old-success'])await t.test(order,async () => {
    const f=await ready(fixture());f.put(RAW,'private source');
    const first={entered:deferred(),response:deferred()},second={entered:deferred(),response:deferred()};
    let calls=0;
    f.hooks.before=row=>{
      if(row.key!==null||!row.url.searchParams.has('policy'))return null;
      const gate=++calls===1?first:second;gate.entered.resolve();return gate.response.promise;
    };
    const settle=promise=>promise.then(value=>({value}),error=>({error}));
    const firstResult=settle(f.storage.assertPrivateBucket());await first.entered.promise;
    const secondResult=settle(f.storage.assertPrivateBucket());await second.entered.promise;
    const pass=()=>new Response(noPolicy,{status:404});
    const fail=()=>new Response('<Error><Code>AccessDenied</Code></Error>',{status:403});
    if(order==='new-success-old-failure'||order==='new-success-old-success') {
      second.response.resolve(pass());assert.deepEqual((await secondResult).value,{verified:true});
      assert.deepEqual(await f.storage.read(RAW),Buffer.from('private source'));
      first.response.resolve(order==='new-success-old-failure'?fail():pass());
      assert.match((await firstResult).error.message,order==='new-success-old-failure'?/bucket_policy/:/verification_superseded/);
    } else if(order==='new-failure-old-success') {
      second.response.resolve(fail());assert.match((await secondResult).error.message,/bucket_policy/);
      first.response.resolve(pass());assert.match((await firstResult).error.message,/verification_superseded/);
    } else {
      first.response.resolve(pass());assert.match((await firstResult).error.message,/verification_superseded/);
      await assert.rejects(f.storage.read(RAW),/privacy_not_checked/);
      second.response.resolve(fail());assert.match((await secondResult).error.message,/bucket_policy/);
    }
    if(order==='new-success-old-success')assert.deepEqual(await f.storage.read(RAW),Buffer.from('private source'));
    else {
      await assert.rejects(f.storage.read(RAW),/privacy_not_checked/);
      await assert.rejects(f.storage.create(ROOT+'details/462337527.bin',Buffer.from('x'),{ifNoneMatch:'*'}),/privacy_not_checked/);
      // A genuinely new verification can restore the unchanged private anchor.
      f.hooks.before=null;assert.deepEqual(await f.storage.assertPrivateBucket(),{verified:true});
      assert.deepEqual(await f.storage.read(RAW),Buffer.from('private source'));
    }
    assert.equal(f.puts().length,0);
  });
});

test('missing objects need two absence observations; creation races are reread with ACL before exposing bytes',async () => {
  const f=await ready(fixture());
  assert.equal(await f.storage.read(RAW),null);
  assert.deepEqual(f.requests.map(row=>row.url.search),['?acl=','']);
  f.requests.length=0;
  f.hooks.before=row=>{if(row.key===RAW&&!row.url.search){f.put(RAW,'appeared after ACL');}};
  assert.deepEqual(await f.storage.read(RAW),Buffer.from('appeared after ACL'));
  assert.deepEqual(f.requests.map(row=>row.url.search),['?acl=','','?acl=','']);
  assert.deepEqual(f.pauses,[250]);assert.equal(f.puts().length,0);
});

test('redirect responses and redirecting mock transports are refused without retries or body exposure',async () => {
  for(const mode of ['http','flag','url']) {
    const f=await ready(fixture());f.put(RAW,'secret');
    f.hooks.before=()=> {
      const response=new Response('SECRET body',{status:mode==='http'?302:200,headers:{location:'https://SECRET.invalid'}});
      if(mode==='flag')Object.defineProperty(response,'redirected',{value:true});
      if(mode==='url')Object.defineProperty(response,'url',{value:'https://SECRET.invalid'});
      return response;
    };
    await assert.rejects(f.storage.read(RAW),error=>{assert.match(error.message,/redirect/);return diagnosticPublic(error);});
    assert.equal(f.requests.length,1);assert.deepEqual(f.pauses,[]);
  }
});

test('bounded GET retries recover known transient errors and permanently fail after three attempts',async () => {
  const f=await ready(fixture());f.put(RAW,'exact');
  let reads=0;
  f.hooks.before=row=>{if(row.key===RAW&&row.url.searchParams.has('acl')&&++reads<=2)throw transport();};
  assert.deepEqual(await f.storage.read(RAW),Buffer.from('exact'));
  assert.equal(reads,3);assert.deepEqual(f.pauses,[250,250]);assert.equal(f.puts().length,0);
  for(const mode of ['http','transport']) {
    const g=await ready(fixture());g.put(RAW,'exact');
    g.hooks.before=()=>{if(mode==='http')return new Response('SECRET',{status:503});throw transport();};
    await assert.rejects(g.storage.read(RAW),error=>{
      assert.equal(error.storageDiagnostic.attempts,3);return diagnosticPublic(error);
    });
    assert.equal(g.requests.length,3);assert.deepEqual(g.pauses,[250,250]);assert.equal(g.puts().length,0);
  }
});

test('access denial and unknown transport exceptions are not retried and do not leak private error text',async () => {
  for(const mode of ['http','unknown']) {
    const f=await ready(fixture());
    f.hooks.before=()=>{if(mode==='http')return new Response('SECRET response',{status:403});throw Error('SECRET unknown');};
    await assert.rejects(f.storage.read(RAW),diagnosticPublic);
    assert.equal(f.requests.length,1);assert.deepEqual(f.pauses,[]);
  }
});

test('conditional conflicts, HTTP errors and lost acknowledgements never retry PUT',async () => {
  for(const mode of ['conflict','http','transport']) {
    const f=await ready(fixture());
    if(mode==='conflict')f.put(RAW,'prior');
    if(mode==='http')f.hooks.before=row=>row.method==='PUT'?new Response('SECRET',{status:503}):null;
    if(mode==='transport')f.hooks.afterPut=()=>{throw transport();};
    await assert.rejects(f.storage.create(RAW,Buffer.from('new'),{ifNoneMatch:'*'}),diagnosticPublic);
    assert.equal(f.puts().length,1);assert.deepEqual(f.pauses,[]);
    assert.deepEqual(f.objects.get(RAW),mode==='conflict'?Buffer.from('prior'):mode==='transport'?Buffer.from('new'):undefined);
  }
});

test('one caller deadline spans object ACL and body; exhausted or malformed deadlines cannot start another request',async t => {
  const f=await ready(fixture());f.put(RAW,'exact');const signals=[];
  t.mock.method(AbortSignal,'timeout',ms=>{const controller=new AbortController();signals.push({ms,controller});return controller.signal;});
  const start=f.now();
  f.hooks.before=row=>{
    if(row.url.searchParams.has('acl'))f.advance(100);
    else {const attempt=signals.at(-1);f.advance(attempt.ms);attempt.controller.abort();throw transport();}
  };
  await assert.rejects(f.storage.read(RAW,{deadlineAt:start+750}),error=>{
    assert.equal(error.storageDiagnostic.transportCode,'TIMEOUT');assert.equal(error.storageDiagnostic.attempts,1);
    return diagnosticPublic(error);
  });
  assert.deepEqual(signals.map(row=>row.ms),[750,650]);
  assert.equal(f.now()-start,750);assert.deepEqual(f.pauses,[]);
  const count=f.requests.length;
  await assert.rejects(f.storage.read(RAW,{deadlineAt:f.now()}),/deadline/);
  await assert.rejects(f.storage.create(RAW,Buffer.from('x'),{ifNoneMatch:'*'},{deadlineAt:NaN}),/deadline_input/);
  assert.equal(f.requests.length,count);
});

test('oversized ACL/objects and invalid ETags fail without retries or partial bytes',async () => {
  const f=await ready(fixture());f.put(RAW,'exact');
  f.hooks.before=row=>row.url.searchParams.has('acl')?new Response(Buffer.alloc(64*1024+1)):null;
  await assert.rejects(f.storage.read(RAW),/response_size/);
  assert.equal(f.requests.length,1);assert.deepEqual(f.pauses,[]);
  const g=await ready(fixture());g.put(RAW,'exact');
  g.hooks.before=row=>!row.url.search?new Response('SECRET body',{headers:{etag:'unquoted'}}):null;
  await assert.rejects(g.storage.read(RAW),/read/);
  assert.equal(g.requests.length,2);assert.deepEqual(g.pauses,[]);
  const before=g.requests.length;
  await assert.rejects(g.storage.create(RAW,Buffer.alloc(64*1024**2+1),{ifNoneMatch:'*'}),/create_bytes/);
  assert.equal(g.requests.length,before);
});

test('retain and iterate use actual signed mock REG reads with immutable byte/receipt verification and no provider calls',async () => {
  const f=await ready(fixture()),request=buildEuropeSearchRequest({policy,pageNumber:1});
  const items=[{id:'462337527',attr:{fr:'2015'},price:{grossAmount:23000}},
    {id:'462337528',attr:{},price:{grossAmount:0}},{id:'broken',attr:{fr:'2024'}}];
  const bytes=Buffer.from(JSON.stringify({searchResults:{numPages:1,numResultsTotal:3,items}}));
  // Both conditional writes are stored, then their acknowledgements are lost.
  // The saved-source layer must settle each through private exact readback.
  f.hooks.afterPut=()=>{throw transport();};
  const summary=await retainEuropeSourceResponse({identity,policy,request,
    response:{status:200,contentType:'application/json',bytes,receivedAt:'2026-12-05T01:00:00.000Z'},
    storage:f.storage,assertAuthority:async()=>true,now:()=>new Date(f.now()).toISOString()});
  assert.equal(summary.status,'ready');assert.equal(summary.rowCount,3);
  assert.equal(summary.sourceCompleteness,false);assert.equal(summary.withdrawalAuthority,false);
  assert.deepEqual(f.objects.get(RAW),bytes);assert.equal(f.puts().length,2);
  const rows=[];
  for await(const row of iterateEuropeSavedSourceRows({identity,policy,request,storage:f.storage,
    expectedReceiptSha256:summary.receiptSha256}))rows.push(row);
  assert.deepEqual(rows.map(row=>row.raw),items);
  assert.deepEqual(rows.map(row=>row.disposition),['retained_for_preparation','retained_unknown_year','retained_invalid_row']);
  assert.deepEqual([...f.objects.keys()].sort(),[RAW,RECEIPT].sort());
  assert.ok(f.requests.every(row=>row.url.origin==='https://s3.regru.cloud'));
  assert.equal(f.puts().length,2);assert.deepEqual(f.pauses,[]);
});
