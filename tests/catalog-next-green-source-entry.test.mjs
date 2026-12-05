import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {GREEN_SOURCE_MARKER, GREEN_SOURCE_OPERATION, GREEN_SOURCE_WORKFLOW,
  runGreenNativeSourceCapture} from '../scripts/catalog-next/green-source-entry.mjs';
import {greenSavedSourceRoot} from '../scripts/catalog-next/green-saved-source.mjs';

const execute = promisify(execFile);
const git = async (root, ...args) => (await execute('git', ['-c', 'user.name=Offline test',
  '-c', 'user.email=offline@example.invalid', ...args], {cwd:root})).stdout.trim();
async function fixture(run, extra = false) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'green-source-invocation-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive:true});
    await git(root, 'init', '-q', '--initial-branch=main');
    await fs.writeFile(path.join(root, 'reviewed.txt'), 'synthetic controller\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic source');
    const accepted = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(path.join(root, GREEN_SOURCE_MARKER), JSON.stringify({
      version:1, operation:GREEN_SOURCE_OPERATION, approvedSourceSha:accepted}));
    if (extra) await fs.appendFile(path.join(root, 'reviewed.txt'), 'unreviewed\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic marker');
    const source = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(eventPath, JSON.stringify({before:accepted, after:source,
      ref:'refs/heads/main', created:false, deleted:false, forced:false}));
    const environment = {GITHUB_REPOSITORY:'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID:'1289722938',
      GITHUB_REF:'refs/heads/main', GITHUB_RUN_ATTEMPT:'1', GITHUB_EVENT_NAME:'push',
      GITHUB_SHA:source, GITHUB_EVENT_PATH:eventPath, GITHUB_RUN_ID:'1',
      GITHUB_WORKFLOW_REF:GREEN_SOURCE_WORKFLOW, GITHUB_JOB:'capture',
      YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-not-a-real-secret'};
    await run({root, environment, accepted, source});
  } finally { await fs.rm(directory, {recursive:true, force:true}); }
}


const sourceSummary = (identity,root) => ({identity,captureComplete:true,sourceCount:51,pageCount:2,
  sourceStartedAt:'2026-12-05T13:00:00.000Z',sourceObservedAt:'2026-12-05T13:00:01.000Z',
  sourceFinishedAt:'2026-12-05T13:00:02.000Z',collection:{key:root+'collection.json',sha256:'a'.repeat(64)},
  privateRows:['must never reach public report']});
function dependencies() {
  const calls=[];
  let summary;
  return {calls,clock:()=> '2026-12-05T13:00:03.000Z',
    assertEnabled:async id=>{assert.equal(id,'akebono_green');calls.push('owner');},
    createStorage:({market,identity})=>{
      assert.equal(market,'green');calls.push('storage');
      const root='catalog/market-rebuild/v1/green/runs/'+identity.runId+'/'+identity.attempt+'/source/';
      return {root,assertPrivateBucket:async()=>{calls.push('privacy');},read:async()=>null,
        create:async()=>{calls.push('create');}};
    },
    request:async(url,options)=>{calls.push('source');assert.equal(options.redirect,'error');
      assert.equal(options.credentials,'omit');return new Response('{}',{headers:{'content-type':'application/json'}});},
    capture:async({identity,storage,assertAuthority,request})=>{
      await assertAuthority();
      await storage.create(storage.root+'invocation.json',Buffer.from('{}'),{ifNoneMatch:'*'});
      await request('https://akebono.world/graphql/catalog/open',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
      summary=sourceSummary(identity,storage.root);return summary;
    },
    open:async({expectedCollectionSha256})=>{calls.push('readback');assert.equal(expectedCollectionSha256,summary.collection.sha256);return summary;},
  };
}

test('native source capture binds exact reviewed invocation, verifies saved data and exposes only aggregate facts',async()=>fixture(async args=>{
  const deps=dependencies(),report=await runGreenNativeSourceCapture({...args,...deps});
  assert.equal(report.passed,true);assert.equal(report.sourceCaptureComplete,true);assert.equal(report.sourceCount,51);
  assert.equal(report.pageCount,2);assert.equal(report.providerRequests,1);assert.equal(report.storageCreateAttempts,1);
  assert.equal(report.identity.revision,args.source);assert.equal(report.invocation.approvedSourceSha,args.accepted);
  assert.equal(report.collectionReceiptSha256,'a'.repeat(64));
  assert.ok(deps.calls.indexOf('privacy')<deps.calls.indexOf('source'));
  assert.ok(deps.calls.indexOf('create')<deps.calls.indexOf('source'));
  assert.ok(deps.calls.indexOf('readback')>deps.calls.indexOf('source'));
  assert.equal(report.publicationStarted,false);assert.equal(report.marketStateWrites,0);assert.equal(report.hostRequests,0);
  assert.equal(report.runtimeChanged,false);assert.equal(report.activated,false);
  assert.doesNotMatch(JSON.stringify(report),/synthetic-not-a-real-secret|must never reach public report/);
}));

test('native entry composes the real collector and verifier with a private immutable store',async()=>fixture(async args=>{
  const values = new Map(),calls = [];let tick = Date.parse('2026-12-05T13:00:00.000Z');
  const report = await runGreenNativeSourceCapture({...args,
    clock:()=>new Date(tick++).toISOString(),
    assertEnabled:async source=>{assert.equal(source,'akebono_green');calls.push('owner');},
    createStorage:({market,identity})=>{
      assert.equal(market,'green');
      return {root:greenSavedSourceRoot(identity),
        assertPrivateBucket:async()=>{calls.push('privacy');},
        read:async key=>values.has(key)?Buffer.from(values.get(key)):null,
        create:async(key,bytes,condition)=>{
          assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(values.has(key),false);
          values.set(key,Buffer.from(bytes));calls.push('create');
        }};
    },
    request:async(url,options)=>{
      calls.push('source');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
      let body;
      if(url==='https://akebono.world/auto/calculator')
        body={data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}};
      else if(url==='https://akebono.world/graphql/directory/exchange-rate/open')
        body={data:{exchangeRate:{sell:'56.7',nominal:'100'}}};
      else if(url==='https://akebono.world/graphql/catalog/open')
        body={data:{lotsPaginatedList:{items:[],totalCount:0}}};
      else assert.fail('unexpected source');
      return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
    }});
  assert.equal(report.passed,true,report.errorCode);assert.equal(report.sourceCaptureComplete,true);
  assert.equal(report.sourceCount,0);assert.equal(report.pageCount,1);assert.equal(report.providerRequests,3);
  assert.equal(report.storageCreateAttempts,8);assert.match(report.collectionReceiptSha256,/^[a-f0-9]{64}$/);
  assert.ok(calls.indexOf('privacy')<calls.indexOf('source'));
  assert.ok(calls.indexOf('create')<calls.indexOf('source'));
  assert.equal(calls.filter(value=>value==='privacy').length,3);
  assert.equal(values.size,8);assert.equal(report.publicationStarted,false);assert.equal(report.activated,false);
  assert.doesNotMatch(JSON.stringify(report),/74000|56\.7|exchangeRate|automobile_freight/);
}));

test('owner off stops before private source creation or provider request',async()=>fixture(async args=>{
  const deps=dependencies();deps.assertEnabled=async()=>{throw Error('collection_disabled_by_owner:akebono_green');};
  const report=await runGreenNativeSourceCapture({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.phase,'owner_controls');assert.equal(report.providerRequests,0);
  assert.deepEqual(deps.calls,[]);assert.equal(report.storageCreateAttempts,0);
}));

test('a failed privacy check never starts source acquisition',async()=>fixture(async args=>{
  const deps=dependencies();deps.createStorage=()=>({assertPrivateBucket:async()=>{throw Error('parser_source_storage_bucket_acl');}});
  const report=await runGreenNativeSourceCapture({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.phase,'private_storage');assert.equal(report.providerRequests,0);
  assert.equal(report.sourceCaptureComplete,false);assert.equal(report.storageCreateAttempts,0);
}));

test('source refusal is terminal and does not become successful empty stock',async()=>fixture(async args=>{
  const deps=dependencies();deps.request=async()=>{throw Error('green_saved_source_http_refused');};
  const report=await runGreenNativeSourceCapture({...args,...deps});
  assert.equal(report.providerRequests,1);assert.equal(report.status,'failed');assert.equal(report.completed,false);
  assert.equal(report.sourceCaptureComplete,false);assert.equal(Object.hasOwn(report,'sourceCount'),false);
  assert.equal(report.errorCode,'green_saved_source_http_refused');assert.equal(deps.calls.includes('readback'),false);
}));

test('closed public source scope rejects foreign URLs and credentials before network',async()=>fixture(async args=>{
  for(const [url,headers] of [['https://example.invalid/',{}],['https://akebono.world/graphql/catalog/open',{cookie:'secret'}]]) {
    const deps=dependencies();deps.capture=async({request})=>request(url,{method:'POST',headers,body:'{}'});
    const report=await runGreenNativeSourceCapture({...args,...deps});
    assert.equal(report.passed,false);assert.equal(report.providerRequests,0);assert.equal(deps.calls.includes('source'),false);
  }
}));

test('saved-source reconciliation failure cannot claim a completed collection',async()=>fixture(async args=>{
  const deps=dependencies(),original=deps.open;deps.open=async input=>({...await original(input),sourceCount:50});
  const report=await runGreenNativeSourceCapture({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.sourceCaptureComplete,false);
  assert.equal(report.errorCode,'green_source_native_saved_source_result');
}));

test('foreign workflow, repository, job, event and rerun fail before capabilities are obtained',async()=>fixture(async args=>{
  const deps=dependencies();
  for(const changed of [{GITHUB_WORKFLOW_REF:GREEN_SOURCE_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')},
    {GITHUB_JOB:'publish'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_EVENT_NAME:'schedule'},
    {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'0'}])
    await assert.rejects(runGreenNativeSourceCapture({...args,...deps,environment:{...args.environment,...changed}}),
      /(?:green_source_native|readonly_invocation)_/);
  assert.deepEqual(deps.calls,[]);
}));

test('marker plus unreviewed code cannot authorize source or storage access',async()=>fixture(async args=>{
  const deps=dependencies();await assert.rejects(runGreenNativeSourceCapture({...args,...deps}),/marker_only_diff/);
  assert.deepEqual(deps.calls,[]);
},true));

test('tracked source mutations are rejected before capture and before issuing success',async()=>fixture(async args=>{
  const file=path.join(args.root,'reviewed.txt'),original=await fs.readFile(file),deps=dependencies();
  await fs.appendFile(file,'changed\n');
  await assert.rejects(runGreenNativeSourceCapture({...args,...deps}),/git_unverified/);assert.deepEqual(deps.calls,[]);
  await fs.writeFile(file,original);const capture=deps.capture;
  deps.capture=async input=>{const result=await capture(input);await fs.appendFile(file,'changed during capture\n');return result;};
  const report=await runGreenNativeSourceCapture({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.sourceCaptureComplete,false);assert.match(report.errorCode,/git_unverified/);
}));
