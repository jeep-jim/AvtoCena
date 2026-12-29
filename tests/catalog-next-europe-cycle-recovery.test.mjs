import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {openEuropeDataSsh,safeEuropeSshStartupDiagnostic} from '../scripts/catalog-next/europe-data-ssh.mjs';
import {canResumeEuropeSourceRead,runEuropeCycleWithReadRecovery} from '../scripts/catalog-next/europe-cycle-recovery.mjs';
import {createEuropeRegStorage} from '../scripts/catalog-next/europe-reg-storage.mjs';
import {createEuropeCollectionGuard} from '../scripts/catalog-next/europe-collection-guard.mjs';
import {prepareEuropeGeneration} from '../scripts/catalog-next/europe-prepare.mjs';

test('startup failures expose only a fixed SSH category, attempt count and exit code',async()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const directory=await fs.mkdtemp(path.join(tmpdir(),'europe-ssh-startup-'));
  let spawns=0, writes=0;
  try {
    const connect=openEuropeDataSsh({root,directory,privateKey:'offline fixture only',spawnImpl:()=>{
      spawns++;
      const child=new EventEmitter();
      child.stderr=new PassThrough();
      child.stdout=new PassThrough();
      child.kill=()=>{};
      child.stdin=new Writable({write(bytes,encoding,callback){
        writes++;
        callback();
        queueMicrotask(()=>{
          child.stderr.write('Permission denied (private stderr detail)\n');
          child.emit('close',255,null);
        });
      }});
      return child;
    }});
    await assert.rejects(connect,error=>{
      assert.equal(error.message,'europe_ssh_closed');
      assert.deepEqual(error.startupDiagnostic,{attempts:1,issue:'access_denied',exitCode:255});
      assert.doesNotMatch(JSON.stringify(error),/private|stderr|detail/);
      return true;
    });
    assert.equal(spawns,1);
    assert.equal(writes,1);
    assert.deepEqual(await fs.readdir(directory),[]);
  } finally {
    await fs.rm(directory,{recursive:true,force:true});
  }
});

test('SSH report refuses out-of-contract categories, counters and added fields',()=>{
  assert.deepEqual(safeEuropeSshStartupDiagnostic({attempts:3,issue:'connect_timeout',exitCode:null}),
    {attempts:3,issue:'connect_timeout',exitCode:null});
  for(const diagnostic of [
    {attempts:4,issue:'connect_timeout',exitCode:255},
    {attempts:1,issue:'untrusted message',exitCode:255},
    {attempts:1,issue:'peer_closed',exitCode:256},
    {attempts:1,issue:'peer_closed',exitCode:255,stderr:'restricted'},
  ]) assert.equal(safeEuropeSshStartupDiagnostic(diagnostic),undefined);
});

function lostRead(overrides = {}) {
  const error = Error('europe_source_request_failed');
  error.report = {version:1,kind:'europe-cycle-report-v1',market:'europe',minimumYear:null,
    status:'failed',completed:false,published:false,leaseReleased:true,errorCode:'europe_source_request_failed',
    preparation:{phase:'source_controls',recoveryScope:'source',stage:'lease',errorCode:'europe_state_read_failed',
      providerPages:4535,providerRows:90700,
      storageDiagnostic:{method:'GET',area:'lease',attempts:6,transportCode:'TIMEOUT'}},...overrides};
  return error;
}

test('a released transient reader gets a fresh pass under the original source deadline',async () => {
  let time = Date.parse('2026-12-04T00:00:00.000Z');
  const options = [],events = [],result = {completed:true,status:'prepared_for_code_release'};
  const actual = await runEuropeCycleWithReadRecovery({clock:() => time,pause:async ms => {time += ms;},
    onProgress:event => events.push(event),runCycle:async value => {
      options.push(value);if(options.length === 1){time += 2 * 3600000;throw lostRead();}return result;
    }});
  assert.equal(actual,result);assert.equal(options.length,2);
  assert.deepEqual(options,[{sourceDeadlineAt:'2026-12-04T05:00:00.000Z'},{sourceDeadlineAt:'2026-12-04T05:00:00.000Z'}]);
  assert.equal(events.length,1);assert.equal(events[0].leaseReleased,true);
  assert.equal(events[0].nextPass,2);assert.equal(events[0].storageDiagnostic.attempts,6);
});

test('unknown release, ownership loss, permanent denial and non-source failures stop immediately',async () => {
  const examples = [
    lostRead({leaseReleased:false}),lostRead({published:true}),lostRead({completed:true}),
    lostRead({reconciliationRequired:true}),lostRead({rolledBack:true}),
    lostRead({errorCode:'europe_source_page_sequence'}),
    lostRead({preparation:{...lostRead().report.preparation,providerErrorCode:'auto_api_http_403'}}),
    lostRead({preparation:{...lostRead().report.preparation,recoveryScope:'post_source'}}),
    lostRead({preparation:{...lostRead().report.preparation,recoveryScope:undefined}}),
    lostRead({preparation:{phase:'source_controls',stage:'lease',errorCode:'europe_state_lease_expired'}}),
    lostRead({preparation:{phase:'source_controls',stage:'lease',errorCode:'europe_state_read_failed',
      storageDiagnostic:{method:'GET',area:'lease',attempts:1,httpStatus:403}}}),
    lostRead({preparation:{phase:'source_controls',stage:'controls',errorCode:'europe_state_read_failed',
      storageDiagnostic:{method:'GET',area:'controls',attempts:3,transportCode:'TIMEOUT'}}}),
    lostRead({preparation:{phase:'source_controls',stage:'owner_switch',errorCode:'europe_source_disabled',
      switches:{marketEnabled:false,sourceEnabled:true,policyPaused:false}}}),
    lostRead({preparation:{phase:'pricing',stage:'lease',errorCode:'europe_state_read_failed',
      storageDiagnostic:{method:'GET',area:'lease',attempts:6,transportCode:'TIMEOUT'}}}),
    Error('unclassified'),
  ];
  for(const error of examples){
    assert.equal(canResumeEuropeSourceRead(error),false);let calls = 0;
    await assert.rejects(runEuropeCycleWithReadRecovery({runCycle:async () => {calls++;throw error;},
      pause:async () => assert.fail('must not wait')}),value => value === error);
    assert.equal(calls,1);
  }
});

test('a transient controls read gets fresh checks, while an observed disabled switch ends that continuation',async () => {
  const unread = lostRead({preparation:{phase:'source_controls',recoveryScope:'source',stage:'controls_read',errorCode:'europe_storage_transport',
    storageDiagnostic:{method:'GET',area:'controls',attempts:3,transportCode:'TIMEOUT'}}});
  const disabled = lostRead({preparation:{phase:'source_controls',stage:'owner_switch',errorCode:'europe_source_disabled',
    switches:{marketEnabled:false,sourceEnabled:true,policyPaused:false}}});
  assert.equal(canResumeEuropeSourceRead(unread),true);assert.equal(canResumeEuropeSourceRead(disabled),false);
  let calls = 0;
  await assert.rejects(runEuropeCycleWithReadRecovery({runCycle:async () => {calls++;throw calls === 1 ? unread : disabled;},
    pause:async () => {}}),error => error === disabled);
  assert.equal(calls,2);
  assert.equal(canResumeEuropeSourceRead(lostRead({preparation:{...lostRead().report.preparation,
    storageDiagnostic:{method:'GET',area:'lease',attempts:6,transportCode:'DEADLINE'}}})),true);
});

test('read recovery is capped at three passes and preserves the last actual failure',async () => {
  let calls = 0,waits = 0,last;
  await assert.rejects(runEuropeCycleWithReadRecovery({runCycle:async () => {calls++;last = lostRead();throw last;},
    pause:async () => {waits++;}}),error => error === last);
  assert.equal(calls,3);assert.equal(waits,2);
});

test('source deadline is not extended by repeated reads or a delayed retry wait',async () => {
  const origin = Date.parse('2026-12-04T00:00:00.000Z');let time = origin,calls = 0;
  const error = lostRead();
  await assert.rejects(runEuropeCycleWithReadRecovery({clock:() => time,runCycle:async () => {
    calls++;time = origin + 5 * 3600000 - 10001;throw error;
  },pause:async () => {time = origin + 5 * 3600000;}}),value => value === error);
  assert.equal(calls,1);
});

test('actual REG error and fresh owner guard reach recovery, then disabled controls prevent every provider call',async () => {
  let time = Date.parse('2026-12-04T00:00:00.000Z'),controlsReads = 0,passes = 0,providerCalls = 0;
  const environment = {YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
    YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
    YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
  const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant>'
    + '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee>'
    + '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const storage = createEuropeRegStorage({environment,clock:() => time,pause:async ms => {time += ms;},
    fetcher:async (input,options) => {
      assert.equal(options.method,'GET');const url = new URL(input);
      if (url.searchParams.has('acl')) return new Response(acl);
      if (url.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
      assert.ok(url.pathname.endsWith('/catalog/operations/collection-controls-v1.json'));
      if (++controlsReads <= 3) return new Response('',{status:503});
      return new Response(JSON.stringify({markets:{europe:{enabled:false}},sources:{mobilede_feed:{enabled:true}}}));
    }});
  await storage.assertPrivateBucket();
  await assert.rejects(runEuropeCycleWithReadRecovery({clock:() => time,pause:async ms => {time += ms;},runCycle:async () => {
    passes++;
    const guard = createEuropeCollectionGuard({assertAuthority:async () => true,readControls:() => storage.readControls(),policy:{},clock:() => time});
    try { await guard.assertEnabled(true);providerCalls++;assert.fail('disabled provider request'); }
    catch (error) {error.report = lostRead({errorCode:error.message,preparation:{...error.europePreparation,recoveryScope:'source'}}).report;throw error;}
  }}),error => error.report.preparation.stage === 'owner_switch');
  assert.equal(passes,2);assert.equal(controlsReads,4);assert.equal(providerCalls,0);
});

test('the actual preparation boundary marks an early failed fresh read as source-only recovery',async () => {
  const directory = await fs.mkdtemp(path.join(tmpdir(),'europe-recovery-scope-'));
  const error = Object.assign(Error('europe_state_read_failed'),{
    storageDiagnostic:{method:'GET',area:'lease',attempts:6,transportCode:'TIMEOUT'}});
  try {
    await assert.rejects(prepareEuropeGeneration({root:fileURLToPath(new URL('../',import.meta.url)),
      runtimeRoot:path.join(directory,'unused-runtime'),runnerTemp:directory,plan:{market:'europe',minimumYear:null},
      owner:{runId:'123',attempt:'1',revision:'a'.repeat(40)},storage:{readControls:async () => assert.fail('must not read after lease failure')},
      assertAuthority:async () => {throw error;},deadlineAt:new Date(Date.now() + 3600000).toISOString()}),value => value === error);
    assert.equal(error.europePreparation.recoveryScope,'source');
    assert.equal(error.europePreparation.stage,'lease');
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
