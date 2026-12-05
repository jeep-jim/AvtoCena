import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {checkedGc} from '../docs/operations/2026-12-05-korea-post-retention-observer.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OBSERVER = path.join(ROOT, 'docs/operations/2026-12-05-korea-post-retention-observer.mjs');
const ZERO = {acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0};
function group(kind, children, reviewed, extra) {
  const row = () => ({version:1,kind,market:'korea',completed:true,status:'already_empty',remainingObjects:0,
    deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,...ZERO,...extra});
  return {...row(),[reviewed]:2,[children]:[row(),row()]};
}
// Synthetic contract fixtures only; these are not native completion evidence.
function completedBeforeThisRun() {
  return {version:1,kind:'korea-retention-report-v1',market:'korea',completed:true,status:'nothing_to_retire',
    published:false,pending:0,collected:0,deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,
    completionReceiptsWritten:0,completionReceiptsReused:0,leaseReleased:true,...ZERO,
    enqueue:{completed:true,enqueued:0,pending:0,completedReceiptsSkipped:2},
    failedSourceCleanup:group('korea-failed-source-retention-report-v1','sources','reviewedSources',{hostWrites:0}),
    abandonedGenerationCleanup:group('korea-abandoned-generation-retention-report-v1','generations','reviewedGenerations',
      {sourceWrites:0,hostWrites:0}),finishedAt:new Date(Date.now()-1000).toISOString()};
}
test('keeps the original completed-generation contract and admits exact empty-queue outcomes', () => {
  const old = completedBeforeThisRun();
  Object.assign(old,{status:'complete',stage:'complete',collected:2});
  delete old.enqueue;
  assert.equal(checkedGc(old).stage,'complete');
  const empty = checkedGc(completedBeforeThisRun());
  assert.equal(empty.status,'nothing_to_retire');
  assert.equal(Object.hasOwn(empty,'stage'),false);
  const deleted = completedBeforeThisRun();
  Object.assign(deleted,{status:'complete',deletedObjects:1,deletedBytes:17});
  for (const row of [deleted.failedSourceCleanup,deleted.failedSourceCleanup.sources[0]])
    Object.assign(row,{status:'complete',deletedObjects:1,deletedBytes:17});
  const result = checkedGc(deleted);
  assert.equal(result.status,'complete');
  assert.equal(Object.hasOwn(result,'stage'),false);
});
const invalid = [
  ['incomplete',v=>{v.completed=false;}],
  ['error',v=>{v.errorCode='korea_storage_transport';}],
  ['lease_unreleased',v=>{v.leaseReleased=false;}],
  ['host_unclosed',v=>{v.hostSessionClosed=false;}],
  ['pending',v=>{v.pending=1;}],
  ['wrong_stage',v=>{v.stage='generation_collection';}],
  ['own_undefined_stage',v=>{v.stage=undefined;}],
  ['empty_collected',v=>{v.collected=1;}],
  ['receipt_written',v=>{v.completionReceiptsWritten=1;}],
  ['receipt_reused',v=>{v.completionReceiptsReused=1;}],
  ['enqueue_missing',v=>{delete v.enqueue;}],
  ['enqueue_incomplete',v=>{v.enqueue.completed=false;}],
  ['enqueue_wrong_boolean',v=>{v.enqueue.enqueued=false;}],
  ['enqueue_pending',v=>{v.enqueue.pending=1;}],
  ['receipts_not_two',v=>{v.enqueue.completedReceiptsSkipped=1;}],
  ['complete_without_delete',v=>{v.status='complete';}],
  ['noop_with_deleted',v=>{v.deletedObjects=1;}],
  ['noop_with_deleted_bytes',v=>{v.deletedBytes=1;}],
  ['failed_source_incomplete',v=>{v.failedSourceCleanup.completed=false;}],
  ['abandoned_remaining',v=>{v.abandonedGenerationCleanup.remainingObjects=1;}],
  ['child_error',v=>{v.failedSourceCleanup.sources[0].errorCode='korea_storage_transport';}],
  ['forbidden_counter',v=>{v.providerRequests=1;}],
];
test('refuses incomplete authority, forged empty-queue shape and failed auxiliary cleanup', () => {
  for (const [name,mutate] of invalid) {
    const value=completedBeforeThisRun();mutate(value);
    assert.throws(()=>checkedGc(value),/^Error: korea_post_retention_gc_/,name);
  }
});
test('actual CLI refuses incomplete, error, lease and auxiliary failures before any GET', () => {
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'korea-post-retention-offline-'));
  try {
    for (const name of ['incomplete','error','lease_unreleased','failed_source_incomplete']) {
      const value=completedBeforeThisRun();invalid.find(row=>row[0]===name)[1](value);
      const raw=JSON.stringify(value)+'\n',filename=path.join(temporary,name+'.json'),output=path.join(temporary,name+'-output');
      fs.writeFileSync(filename,raw,{flag:'wx',mode:0o600});
      const sha=createHash('sha256').update(raw).digest('hex');
      const child=spawnSync(process.execPath,['--import',
        'data:text/javascript,globalThis.fetch=async()=>{throw Error("offline_public_fetch_forbidden")};',
        OBSERVER,'--gc-report',filename,'--gc-report-sha256',sha,'--output-dir',output],
      {cwd:ROOT,encoding:'utf8',timeout:10000,maxBuffer:65536,env:{PATH:process.env.PATH,NODE_OPTIONS:''}});
      assert.equal(child.error,undefined,name);
      assert.equal(child.signal,null,name);
      assert.equal(child.status,1,name);
      const report=JSON.parse(child.stdout);
      assert.equal(report.passed,false,name);
      assert.match(report.failure,/^korea_post_retention_gc_(not_complete|known_cleanup)$/);
      assert.equal(report.actualGetRequests,0,name);
      assert.deepEqual(report.requests,[],name);
      assert.deepEqual(report.checks,[],name);
      assert.equal(fs.existsSync(output),false,name);
    }
  } finally { fs.rmSync(temporary,{recursive:true,force:true}); }
});

const BASELINE_RUNTIME = 'a2305966a5144be2aa3410a3826520bc63b785d4';
const SERVING_RUNTIME = '1d5bb7455c162a65bf06e1b20f392122badfad66';
const PUBLIC_SHA = '350b407567c6a4986b0b15ecffb6d65bedc2485e4b0bea4d808fca011f09ef49';
const GENERATION = 'gen_korea_47367462427_1';
const MANIFEST = 'a1f06bbb7222d333a67d185a7e3824f028a215356fcacaf0b6bd29834176bc6d';
const CITY = 'Новокузнецк';
function runServingRuntimeFixture(t, runtimeSha) {
  const priorBytes=fs.readFileSync(path.join(ROOT,'docs/operations/2026-12-05-korea-public-verification.json'));
  assert.equal(createHash('sha256').update(priorBytes).digest('hex'),PUBLIC_SHA);
  assert.equal(JSON.parse(priorBytes).target.runtimeSha,BASELINE_RUNTIME);
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'korea-post-retention-serving-'));
  t.after(()=>fs.rmSync(temporary,{recursive:true,force:true}));
  const output=path.join(temporary,'output'),gcFile=path.join(temporary,'gc.json');
  const gcRaw=JSON.stringify(completedBeforeThisRun())+'\n';
  fs.writeFileSync(gcFile,gcRaw,{mode:0o600,flag:'wx'});
  const searchPath='/api/catalog/search?'+new URLSearchParams({market:'korea',city:CITY,pageSize:'24',page:'1'});
  const health={ok:true,service:'avtocena-web',releaseSha:runtimeSha,
    calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'};
  // Only these search rows are synthetic; the CLI reads the unchanged real prior public proof.
  const search={ok:true,generationId:GENERATION,total:120876,page:1,pageSize:24,
    preparedKorea:{generationId:GENERATION,manifestSha256:MANIFEST,
      sourceObservedAt:'2026-12-04T06:30:04.800Z',pricingAsOf:'2026-12-04T15:53:07.516Z'},
    items:Array.from({length:24},(_,index)=>{
      const sourceOfferId=String(99000000+index),price=index===23?null:2000000+index*1000;
      return {id:createHash('sha256').update('encar_direct:'+sourceOfferId).digest('hex').slice(0,24),
        sourceOfferId,market:'korea',paidEncar:true,year:2015+index%10,deliveryCity:CITY,totalRub:price,
        preparedKoreaSelection:{version:1,generationId:GENERATION,city:CITY},
        preparedKoreaCityPrices:{version:1,generationId:GENERATION,values:{[CITY]:price,'Москва':price===null?null:price+100000}}};
    })};
  const fixture=path.join(temporary,'responses.json'),journal=path.join(temporary,'fetches.ndjson'),preload=path.join(temporary,'stub.mjs');
  fs.writeFileSync(fixture,JSON.stringify({journal,searchPath,health,search,manifest:MANIFEST,generation:GENERATION}),{mode:0o600,flag:'wx'});
  fs.writeFileSync(preload,String.raw`import fs from 'node:fs';
import assert from 'node:assert/strict';
const fixture=JSON.parse(fs.readFileSync(process.env.KOREA_POST_RETENTION_FIXTURE,'utf8'));let calls=0;
globalThis.fetch=async(input,options)=>{
  const url=new URL(input),expected=['/api/health',fixture.searchPath];
  assert.ok(calls<2,'maximum two stub GETs');assert.equal(url.origin,'https://avtocena.com');
  assert.equal(url.pathname+url.search,expected[calls]);assert.equal(url.searchParams.has('preparedCut'),false);
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  assert.equal(options.cache,'no-store');assert.deepEqual(options.headers,{Accept:'application/json'});
  assert.equal(options.body,undefined);assert.ok(options.signal instanceof AbortSignal);
  const index=calls++;fs.appendFileSync(fixture.journal,JSON.stringify({method:options.method,path:url.pathname+url.search})+'\n',{mode:0o600});
  const response=new Response(JSON.stringify(index===0?fixture.health:fixture.search),{status:200,
    headers:{'content-type':'application/json',...(index===1?{'x-avtocena-korea-generation':fixture.generation,
      'x-avtocena-korea-manifest':fixture.manifest}:{})}});
  Object.defineProperty(response,'url',{value:url.href});return response;
};
`,{mode:0o600,flag:'wx'});
  const child=spawnSync(process.execPath,['--import',preload,OBSERVER,'--gc-report',gcFile,'--gc-report-sha256',
    createHash('sha256').update(gcRaw).digest('hex'),'--output-dir',output],
    {cwd:ROOT,encoding:'utf8',timeout:10000,maxBuffer:65536,
      env:{PATH:process.env.PATH,NODE_OPTIONS:'',KOREA_POST_RETENTION_FIXTURE:fixture}});
  assert.equal(child.error,undefined);assert.equal(child.signal,null);assert.equal(child.stderr,'');
  const report=JSON.parse(child.stdout),calls=fs.existsSync(journal)?fs.readFileSync(journal,'utf8').trim().split('\n').map(JSON.parse):[];
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output,'aggregate.json'))),report);
  return {child,report,calls,output,search,searchPath};
}
test('actual CLI accepts the real a230 baseline with serving 1d and exactly two offline GETs',t=>{
  const {child,report,calls,output,search,searchPath}=runServingRuntimeFixture(t,SERVING_RUNTIME);
  assert.equal(child.status,0);assert.equal(report.passed,true);assert.equal(report.actualGetRequests,2);
  assert.deepEqual(calls,[{method:'GET',path:'/api/health'},{method:'GET',path:searchPath}]);
  assert.equal(report.expected.baselineRuntimeSha,BASELINE_RUNTIME);assert.equal(report.expected.servingRuntimeSha,SERVING_RUNTIME);
  assert.equal(report.prerequisites.preGcPublicProof.sha256,PUBLIC_SHA);
  assert.equal(report.checks.length,2);assert.equal(report.checks[0].runtimeSha,SERVING_RUNTIME);
  assert.equal(report.checks[1].total,120876);assert.equal(report.checks[1].rows,24);
  assert.equal(report.checks[1].uniqueRows,24);assert.equal(report.checks[1].savedCityValuesMatched,24);
  assert.equal(report.checks[1].pricedRows,23);assert.equal(report.checks[1].unknownPriceRows,1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output,'current-korea-search.json'))),search);
});
test('actual CLI refuses stale serving a230 after one offline health GET',t=>{
  const {child,report,calls,output}=runServingRuntimeFixture(t,BASELINE_RUNTIME);
  assert.equal(child.status,1);assert.equal(report.passed,false);assert.equal(report.failure,'korea_post_retention_health_identity');
  assert.equal(report.actualGetRequests,1);assert.deepEqual(calls,[{method:'GET',path:'/api/health'}]);
  assert.deepEqual(report.checks,[]);assert.equal(fs.existsSync(path.join(output,'current-korea-search.json')),false);
});

test('actual CLI preserves bounded transport causes without exporting nested private data',t=>{
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'korea-post-retention-transport-'));
  t.after(()=>fs.rmSync(temporary,{recursive:true,force:true}));
  const gcFile=path.join(temporary,'gc.json'),gcRaw=JSON.stringify(completedBeforeThisRun())+'\n';
  fs.writeFileSync(gcFile,gcRaw,{mode:0o600,flag:'wx'});
  const preload=path.join(temporary,'stub.mjs'),secret='synthetic_private_transport_nonce_481990';
  fs.writeFileSync(preload,String.raw`import fs from 'node:fs';
import assert from 'node:assert/strict';
const secret='synthetic_private_transport_nonce_481990',privateUrl='https://private.invalid/source?nonce='+secret;
function leaf(code,name='Error') {
  const value=new Error(privateUrl);value.name=name;value.code=code;value.stack=secret;
  value.url=privateUrl;value.nonce=secret;value.headers={authorization:secret};return value;
}
globalThis.fetch=async(input,options)=>{
  assert.equal(String(input),'https://avtocena.com/api/health');
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  fs.appendFileSync(process.env.FETCH_JOURNAL,JSON.stringify({path:'/api/health',method:'GET'})+'\n');
  let cause;
  if(process.env.FAILURE_MODE==='direct')cause=leaf('UND_ERR_CONNECT_TIMEOUT');
  else if(process.env.FAILURE_MODE==='aggregate')cause=new AggregateError([
    leaf('ENOTFOUND'),leaf('CERT_HAS_EXPIRED'),leaf(secret,secret),leaf('ECONNREFUSED'),leaf('EPIPE'),leaf('ETIMEDOUT')],privateUrl);
  else {let reads=0;cause=new Proxy(leaf('ENOTFOUND'),{getOwnPropertyDescriptor(target,key){
    fs.appendFileSync(process.env.FETCH_JOURNAL+'.traps',String(key)+'\n');
    if(key==='code')return {value:++reads===1?'ENOTFOUND':secret,configurable:true};
    return Object.getOwnPropertyDescriptor(target,key);
  }});}
  const error=new TypeError(privateUrl,{cause});error.stack=secret;error.nonce=secret;throw error;
};
`,{mode:0o600,flag:'wx'});
  for(const mode of ['direct','aggregate','proxy']) {
    const output=path.join(temporary,mode),journal=path.join(temporary,mode+'.ndjson');
    const child=spawnSync(process.execPath,['--import',preload,OBSERVER,'--gc-report',gcFile,'--gc-report-sha256',
      createHash('sha256').update(gcRaw).digest('hex'),'--output-dir',output],
      {cwd:ROOT,encoding:'utf8',timeout:10000,maxBuffer:65536,
        env:{PATH:process.env.PATH,NODE_OPTIONS:'',FAILURE_MODE:mode,FETCH_JOURNAL:journal}});
    assert.equal(child.error,undefined);assert.equal(child.signal,null);assert.equal(child.status,1);assert.equal(child.stderr,'');
    const report=JSON.parse(child.stdout),saved=fs.readFileSync(path.join(output,'aggregate.json'),'utf8');
    assert.deepEqual(JSON.parse(saved),report);assert.equal(report.failure,'korea_post_retention_observation_failed');
    assert.equal(report.passed,false);assert.equal(report.actualGetRequests,1);assert.deepEqual(report.checks,[]);
    assert.deepEqual(fs.readFileSync(journal,'utf8').trim().split('\n').map(JSON.parse),[{path:'/api/health',method:'GET'}]);
    assert.equal(fs.existsSync(journal+'.traps'),false,'diagnostics must not execute a Proxy descriptor trap');
    assert.equal(report.requests[0].status,null);assert.equal(report.requests[0].bytes,0);
    assert.equal(fs.existsSync(path.join(output,'health.json')),false);
    assert.equal(fs.existsSync(path.join(output,'current-korea-search.json')),false);
    const diagnostic=report.requests[0].failureDiagnostic;
    assert.ok(diagnostic,'the actual fetch cause must survive the outer failure envelope');
    assert.deepEqual(Object.keys(diagnostic).sort(),['causes','errorName','phase','transportCode','truncated']);
    assert.equal(diagnostic.phase,'response_headers');assert.equal(diagnostic.errorName,'TypeError');
    assert.equal(diagnostic.transportCode,mode==='direct'?'UND_ERR_CONNECT_TIMEOUT':mode==='aggregate'?'ENOTFOUND':'UNCLASSIFIED');
    assert.equal(diagnostic.truncated,mode!=='direct');
    assert.deepEqual(diagnostic.causes,mode==='direct'?[{errorName:'Error',transportCode:'UND_ERR_CONNECT_TIMEOUT'}]:[
      {errorName:'Error',transportCode:'ENOTFOUND'},{errorName:'Error',transportCode:'CERT_HAS_EXPIRED'},
      {errorName:'UnknownError',transportCode:'UNCLASSIFIED'},{errorName:'Error',transportCode:'ECONNREFUSED'}].slice(0,mode==='aggregate'?4:0));
    for(const raw of [child.stdout,saved])for(const forbidden of [secret,'private.invalid','authorization','"stack"','"message"','EPIPE'])
      assert.equal(raw.includes(forbidden),false,'private data and out-of-bound causes must not be exported');
  }
});
