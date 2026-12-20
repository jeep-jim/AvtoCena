import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {verifyEuropeInvocation} from '../scripts/catalog-next/europe-cycle-entry.mjs';
import {verifyKoreaInvocation} from '../scripts/catalog-next/korea-cycle-entry.mjs';
import {verifyUaeInvocation} from '../scripts/catalog-next/uae-cycle-entry.mjs';
import {verifyEuropeRetentionInvocation} from '../scripts/catalog-next/europe-retention-entry.mjs';
import {readEuropePlans} from '../scripts/catalog-next/europe-prepare.mjs';
import {createEuropeSourceIdentity,EUROPE_SOURCE_SCOPE} from '../scripts/catalog-next/europe-contract.mjs';
import {validateEuropeRecoverySourceArchive,selectEuropeRecoverySource} from '../scripts/catalog-next/europe-source-recovery-plan.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const workflowDirectory=new URL('../.github/workflows/',import.meta.url);
async function workflow(name){
  const source=await fs.readFile(new URL(name,workflowDirectory),'utf8');
  const declared=source.match(/^name: ([^\r\n]+)$/m)?.[1];
  assert.ok(declared,'the actual workflow must declare one name');
  return {source,name:declared};
}
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-invocation-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q','--initial-branch=main');git('config','user.name','Europe invocation fixture');
  git('config','user.email','europe-invocation@example.invalid');
  await fs.writeFile(path.join(root,'controller.mjs'),'export const reviewed=true;\n');
  git('add','.');git('commit','-qm','Reviewed controller');
  const sha=git('rev-parse','HEAD'),eventPath=path.join(root,'event.json');
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,GITHUB_EVENT_PATH:eventPath};
  const writeRun=run=>fs.writeFile(eventPath,JSON.stringify({workflow_run:run}));
  const profile=(job,event)=>({...environment,GITHUB_JOB:job==='cycle'?'cycle':'cleanup',GITHUB_EVENT_NAME:event,
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-'+job+'.yml@refs/heads/main'});
  const check=(job,env)=>job==='cycle'?verifyEuropeInvocation({root,environment:env,finalize:env.GITHUB_EVENT_NAME==='workflow_run'})
    :verifyEuropeRetentionInvocation({root,environment:env});
  return {root,sha,writeRun,profile,check};
}

test('actual workflow names authorize release finalization and its exact Europe retention follower',async t=>{
  const f=await fixture(t),release=await workflow('catalog-next-china-photo-release.yml'),cycle=await workflow('catalog-next-europe-cycle.yml'),
    retention=await workflow('catalog-next-europe-retention.yml');
  assert(cycle.source.includes("workflows: ['"+release.name+"']"));
  assert(retention.source.includes("workflows: ['"+cycle.name+"']"));
  for(const [job,name,file] of [['cycle',release.name,'catalog-next-china-photo-release.yml'],
    ['retention',cycle.name,'catalog-next-europe-cycle.yml']]){
    await f.writeRun({name,path:'.github/workflows/'+file,conclusion:'success',head_branch:'main',run_attempt:1,
      head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}});
    assert.equal(f.check(job,f.profile(job,'workflow_run')).sourceSha,f.sha);
  }
});

test('follower names remain case sensitive and foreign paths, repositories and failed outcomes stay rejected',async t=>{
  const f=await fixture(t),release=await workflow('catalog-next-china-photo-release.yml'),cycle=await workflow('catalog-next-europe-cycle.yml');
  for(const [job,name,file] of [['cycle',release.name,'catalog-next-china-photo-release.yml'],
    ['retention',cycle.name,'catalog-next-europe-cycle.yml']]){
    const run={name,path:'.github/workflows/'+file,conclusion:'success',head_branch:'main',run_attempt:1,
      head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}};
    for(const changed of [{name:name.toLowerCase()},{path:'.github/workflows/foreign.yml'},
      {conclusion:'failure'},{head_branch:'other'},{head_repository:{id:1,full_name:'jeep-jim/AvtoCena'}},
      {head_repository:{id:1289722938,full_name:'other/AvtoCena'}},...(job==='cycle'?[{run_attempt:2}]:[])]){
      await f.writeRun({...run,...changed});
      assert.throws(()=>f.check(job,f.profile(job,'workflow_run')),/release_event|follower/);
    }
  }
});

test('scheduled and exact manual Europe entries preserve main, first attempt and clean controller boundaries',async t=>{
  const f=await fixture(t);
  for(const job of ['cycle','retention']){
    const scheduled=f.profile(job,'schedule');
    assert.equal(f.check(job,scheduled).sourceSha,f.sha);
    assert.equal(f.check(job,{...f.profile(job,'workflow_dispatch'),EXPECTED_CONTROLLER_SHA:f.sha}).sourceSha,f.sha);
    assert.throws(()=>f.check(job,{...f.profile(job,'workflow_dispatch'),EXPECTED_CONTROLLER_SHA:'f'.repeat(40)}));
    for(const changed of [{GITHUB_REPOSITORY:'other/AvtoCena'},{GITHUB_REPOSITORY_ID:'1'},
      {GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'other'},
      {GITHUB_WORKFLOW_REF:scheduled.GITHUB_WORKFLOW_REF.replace('@refs/heads/main','@refs/heads/other')},
      {GITHUB_SHA:'f'.repeat(40)},{GITHUB_EVENT_NAME:'pull_request'}]){
      assert.throws(()=>f.check(job,{...scheduled,...changed}));
    }
  }
  await fs.writeFile(path.join(f.root,'controller.mjs'),'export const reviewed=false;\n');
  for(const job of ['cycle','retention'])assert.throws(()=>f.check(job,f.profile(job,'schedule')));
});

test('all three release followers admit ordinary cycles only from the exact successful producer',async t=>{
  const f=await fixture(t),release=await workflow('catalog-next-china-photo-release.yml');
  const parent={name:release.name,path:'.github/workflows/catalog-next-china-photo-release.yml',
    conclusion:'success',head_branch:'main',run_attempt:1,
    head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}};
  for(const [market,verify] of [['europe',verifyEuropeInvocation],['korea',verifyKoreaInvocation],['uae',verifyUaeInvocation]]){
    const environment={...f.profile('cycle','workflow_run'),
      GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-'+market+'-cycle.yml@refs/heads/main'};
    await f.writeRun(parent);
    const invocation=verify({root:f.root,environment});
    assert.equal(invocation.event,'workflow_run');assert.equal(invocation.sourceSha,f.sha);
    const source=(await workflow('catalog-next-'+market+'-cycle.yml')).source;
    assert.match(source,new RegExp('node --import tsx scripts/catalog-next/'+market+'-cycle-entry\\.mjs --cycle'));
    assert.doesNotMatch(source,/node --import tsx scripts\/catalog-next\/\w+-cycle-entry\.mjs --finalize/);
    for(const changed of [{name:parent.name.toLowerCase()},{path:'.github/workflows/other.yml'},
      {conclusion:'failure'},{head_branch:'other'},{run_attempt:2},
      {head_repository:{id:1,full_name:'jeep-jim/AvtoCena'}},
      {head_repository:{id:1289722938,full_name:'other/AvtoCena'}}]){
      await f.writeRun({...parent,...changed});
      assert.throws(()=>verify({root:f.root,environment}),/release_event/);
    }
  }
});

function expectedBootstrapSource(){
  return {version:1,kind:'europe-complete-source-reuse-v1',
    identity:createEuropeSourceIdentity({runId:'48237367830',attempt:'1',
      producerSha:'f2ddb2624001554a96ee15605cdfc8d5863961e9',scope:EUROPE_SOURCE_SCOPE}),
    archiveReceiptSha256:'897320d02861a5c5d8ff534dc093250e1bd74edd1da1e3aa02a359cf5dc56fbd',
    pages:5357,count:107121};
}
function expectedRecoverySource(){
  return {version:1,kind:'europe-recovery-source-v1',predecessor:{
    generationId:'gen_europe_50481470819_1',
    manifestSha256:'ecfa5ffb50ac1e37305ee81661b6a9b9b54b2a463e3e2c5bddaf2feb3bdfb3b2'},source:{
    version:1,kind:'europe-complete-source-reuse-v1',
    identity:createEuropeSourceIdentity({runId:'50665731838',attempt:'1',
      producerSha:'ccf2fe0fd74706e3bb3e4dda6465d8213239c0d5',scope:EUROPE_SOURCE_SCOPE}),
    archiveReceiptSha256:'f1c9c557f6e9f6bf353507d18a4dc2b9ae1ffa48195da941ec7004568793a1d2',
    pages:8311,count:166219}};
}

test('reviewed Europe plans pin the complete original source and reject malformed explicit bootstrap references',async t=>{
  const actual=await readEuropePlans(ROOT),expected=expectedBootstrapSource(),recovery=expectedRecoverySource();
  assert.deepEqual(actual.plan.bootstrapSourceArchive,expected);
  assert.deepEqual(actual.plan.recoverySourceArchive,recovery);
  assert.deepEqual(selectEuropeRecoverySource({recovery,accepted:{found:true,value:{current:recovery.predecessor}}}),recovery.source);
  assert.equal(selectEuropeRecoverySource({recovery,accepted:{found:true,value:{current:{...recovery.predecessor,
    manifestSha256:'a'.repeat(64)}}}}),undefined);
  assert.equal(selectEuropeRecoverySource({recovery,accepted:{found:false,value:null}}),undefined);
  assert.notEqual(expected.identity.producerSha,actual.plan.runtimeSha);
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-bootstrap-plan-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const plans=path.join(root,'.github/operations/catalog-next');
  await fs.mkdir(plans,{recursive:true});
  await fs.copyFile(path.join(ROOT,'.github/operations/catalog-next/data-serving/europe.json'),
    path.join(plans,'china-code-serving-plan.json'));
  const write=plan=>fs.writeFile(path.join(plans,'europe-serving-plan.json'),JSON.stringify(plan));
  const unpinned=structuredClone(actual.plan);delete unpinned.bootstrapSourceArchive;
  await write(unpinned);assert.equal(Object.hasOwn((await readEuropePlans(root)).plan,'bootstrapSourceArchive'),false);
  for(const changed of [null,{...expected,providerFallback:true},{...expected,pages:0},
    {...expected,count:0},{...expected,count:1.5},{...expected,archiveReceiptSha256:'invalid'},
    {...expected,identity:{...expected.identity,version:1}},
    {...expected,identity:{...expected.identity,scope:{...expected.identity.scope,yearFrom:2022}}}]){
    await write({...actual.plan,bootstrapSourceArchive:changed});
    await assert.rejects(()=>readEuropePlans(root),/^Error: europe_source_/);
  }
  await write(actual.plan);
  assert.deepEqual((await readEuropePlans(root)).plan.bootstrapSourceArchive,expected);
  for(const changed of [{...recovery,providerFallback:true},{...recovery,predecessor:{...recovery.predecessor,generationId:'other'}},
    {...recovery,source:{...recovery.source,count:0}}]){
    await write({...actual.plan,recoverySourceArchive:changed});
    await assert.rejects(()=>readEuropePlans(root),/^Error: europe_source_(recovery|reuse)_/);
  }
  assert.deepEqual(validateEuropeRecoverySourceArchive(recovery),recovery);
});

// Run the actual entry in an isolated process, replacing only remote/producer
// capabilities. The real plan reader, branch selection, cadence and lease
// manager remain active. No extra production injection seam is introduced.
async function bootstrapCycleFixture(){
  const {default:test}=await import('node:test'),{default:assert}=await import('node:assert/strict');
  const fs=await import('node:fs/promises'),path=await import('node:path');
  const {pathToFileURL}=await import('node:url'),{execFileSync}=await import('node:child_process');
  const input=JSON.parse(process.env.EUROPE_BOOTSTRAP_FIXTURE);
  const url=name=>pathToFileURL(path.join(input.root,'scripts/catalog-next',name)).href;
  const {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN:bootstrapServingPlan}=
    await import(url('japan-drive-page-fill-europe-binding.mjs'));
  const modes=['bootstrap_pinned','bootstrap_unpinned','accepted_refresh','prepared_bootstrap','finalize_accepted',
    'invalid_pin','missing_archive','active_confirm','active_timeout','active_changed'];
  for(const mode of modes)await test(mode,async t=>{
    const root=path.join(input.temporary,mode),directory=path.join(root,'.github/operations/catalog-next');
    await fs.mkdir(directory,{recursive:true});
    const plan=JSON.parse(await fs.readFile(path.join(input.root,'.github/operations/catalog-next/europe-serving-plan.json')));
    const pin=structuredClone(plan.bootstrapSourceArchive);
    if(mode==='bootstrap_unpinned')delete plan.bootstrapSourceArchive;
    if(mode==='invalid_pin')plan.bootstrapSourceArchive.count=0;
    await fs.writeFile(path.join(directory,'europe-serving-plan.json'),JSON.stringify(plan));
    await fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(bootstrapServingPlan));
    await fs.mkdir(path.join(root,'data/catalog'),{recursive:true});
    await fs.writeFile(path.join(root,'data/catalog/refresh-policy-v1.json'),'{}');
    const old=mode==='accepted_refresh'?{...plan.recoverySourceArchive.predecessor,
      sourceObservedAt:new Date(Date.now()-49*3600000).toISOString()}:{generationId:'gen_europe_100_1',manifestSha256:'a'.repeat(64),
      sourceObservedAt:new Date(Date.now()-49*3600000).toISOString()};
    const candidate={generationId:'gen_europe_101_1',manifestSha256:'b'.repeat(64)};
    const active=mode.startsWith('active_');
    const hasAccepted=active||['accepted_refresh','finalize_accepted'].includes(mode);
    const accepted={found:hasAccepted,value:hasAccepted?{current:old,publicationNonce:'e'.repeat(32)}:null};
    const prepared=active||mode==='prepared_bootstrap';
    const intent={found:prepared,value:prepared?{status:'prepared',candidate,
      previous:active?accepted:{found:false,value:null},nonce:'d'.repeat(32)}:null};
    const calls={storage:0,acquire:0,release:0,authority:0,prepare:0,host:0,archive:0};
    const state={read:async name=>name==='accepted'?accepted:name==='intent'?intent:{value:null},
      acquireLease:async()=>{calls.acquire++;return {value:{expiresAt:new Date(Date.now()+3600000).toISOString()}};},
      assertLease:async()=>{calls.authority++;return true;},
      releaseLease:async()=>{calls.release++;return {value:{status:'released'}};},
      reconcile:async({readPublished,verifyPublished})=>{
        assert.equal(mode,'active_confirm');
        assert.deepEqual((await readPublished()).current,candidate);
        assert.equal((await verifyPublished({reference:candidate})).verified,true);
        return {completed:true,published:true,accepted:{value:{current:candidate}},intent};
      },
      reserve:async()=>assert.fail('the preparation boundary must not reserve a publication'),
      commit:async()=>assert.fail('the preparation boundary must not commit a publication')};
    const mock=async(name,exports)=>t.mock.module(url(name),{namedExports:{...await import(url(name)),...exports}});
    const marker=pathToFileURL(path.join(input.root,'scripts/lib/readonly-marker-invocation.mjs')).href;
    t.mock.module(marker,{namedExports:{...await import(marker),
      verifyReadonlyInvocation:()=>({version:1,sourceSha:'c'.repeat(40),event:'push'})}});
    const storage={assertPrivateBucket:async()=>({verified:true}),
      readControls:async()=>({markets:{europe:{enabled:true}},sources:{mobilede_feed:{enabled:true}}}),
      source:{read:async()=>{calls.archive++;return null;}}};
    await mock('europe-reg-storage.mjs',{createEuropeRegStorage:()=>{calls.storage++;return storage;}});
    await mock('europe-state.mjs',{createEuropeState:()=>state});
    await mock('europe-retention.mjs',{enqueueEuropeRetention:async()=>({completed:true})});
    const originalPrepare=await import(url('europe-prepare.mjs'));
    const deadlineAt=new Date(Date.now()+5*3600000).toISOString();
    const stop=Error('europe_fixture_preparation_boundary');
    await mock('europe-prepare.mjs',{prepareEuropeGeneration:async options=>{
      calls.prepare++;await options.assertAuthority();
      assert.equal(options.deadlineAt,deadlineAt);
      assert.equal(options.owner.runId,'90000000001');
      assert.notEqual(options.owner.runId,pin.identity.runId);
      if(mode==='bootstrap_pinned'||mode==='missing_archive'||mode==='accepted_refresh'){
        const expected=mode==='accepted_refresh'?plan.recoverySourceArchive.source:pin;
        assert.deepEqual(options.sourceReference,expected);
        assert.equal(options.sourceReference.identity.producerSha,mode==='accepted_refresh'
          ?'ccf2fe0fd74706e3bb3e4dda6465d8213239c0d5':'f2ddb2624001554a96ee15605cdfc8d5863961e9');
      }else assert.equal(options.sourceReference,undefined);
      if(mode==='missing_archive')return originalPrepare.prepareEuropeGeneration(options);
      throw stop;
    }});
    await mock('europe-data-ssh.mjs',{openEuropeDataSsh:async()=>({close:async()=>{},
      call:async(method,params)=>{
        calls.host++;
        if(method==='observe'){
          assert.equal(params.runtimeSha,hasAccepted?plan.runtimeSha:plan.retainedRuntime);
          return {pointer:active?{current:candidate,rollback:old}:prepared?{current:candidate}:hasAccepted?{current:old}:null,pointerSha256:'f'.repeat(64)};
        }
        if(active){
          assert.equal(method,'verify_reference');assert.deepEqual(params.generation,candidate);
          if(mode==='active_timeout')throw Object.assign(Error('europe_host_search_timeout'),{hostMethod:method});
          return {...candidate,verified:true,nonce:params.nonce,runtimeSha:params.runtimeSha,
            pointerSha256:(mode==='active_changed'?'b':'f').repeat(64)};
        }
        assert.equal(mode,'finalize_accepted');assert.equal(method,'verify_reference');
        assert.equal(params.runtimeSha,plan.runtimeSha);return {verified:true};
      }})});
    const environment={RUNNER_TEMP:root,
      GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-cycle.yml@refs/heads/main',
      GITHUB_JOB:'cycle',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ID:'90000000001',GITHUB_RUN_ATTEMPT:'1'};
    if(mode==='finalize_accepted'){
      const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
      git(['init','-q','--initial-branch=main']);git(['add','.']);
      git(['-c','user.name=Europe bootstrap fixture','-c','user.email=europe-bootstrap@example.invalid',
        '-c','commit.gpgsign=false','commit','-qm','Reviewed fixture']);
      const eventPath=path.join(root,'event.json');
      await fs.writeFile(eventPath,JSON.stringify({workflow_run:{name:'Publish reviewed catalog code with accepted China data',
        path:'.github/workflows/catalog-next-china-photo-release.yml',head_branch:'main',conclusion:'success',run_attempt:1,
        head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}}}));
      Object.assign(environment,{GITHUB_EVENT_NAME:'workflow_run',GITHUB_EVENT_PATH:eventPath,
        GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
        GITHUB_REF:'refs/heads/main',GITHUB_SHA:git(['rev-parse','HEAD'])});
    }
    const {runEuropeCycle}=await import(url('europe-cycle-entry.mjs')+'?bootstrap-fixture-'+mode);
    const operation=()=>runEuropeCycle({root,environment,sourceDeadlineAt:deadlineAt,finalize:mode==='finalize_accepted'});
    if(mode==='invalid_pin'){
      await assert.rejects(operation,/europe_source_reuse_reference/);
      assert.deepEqual(calls,{storage:0,acquire:0,release:0,authority:0,prepare:0,host:0,archive:0});
    }else if(active){
      if(mode==='active_confirm'){
        const result=await operation();
        assert.ok(result.reconciled&&result.completed&&result.published&&result.leaseReleased);
      }else{
        await assert.rejects(operation,error=>error.report.reconciliationRequired===true
          && error.report.leaseReleased===true && !error.report.published
          && (mode==='active_timeout'?error.report.hostMethod==='verify_reference'
             && error.report.errorCode==='europe_host_search_timeout':error.report.errorCode==='europe_cycle_verification_binding'));
      }
      assert.deepEqual([calls.prepare,calls.archive,calls.host],[0,0,2]);
    }else if(prepared||mode==='finalize_accepted'){
      const report=await operation();
      assert.equal(report.completed,true);assert.equal(report.leaseReleased,true);
      assert.equal(report.status,prepared?'prepared_for_code_release':'already_accepted');
      assert.equal(calls.prepare,0);assert.equal(calls.archive,0);
    }else{
      if(mode==='missing_archive')await assert.rejects(operation,error=>/^europe_source_archive_/.test(error.message)
        &&error.report.leaseReleased===true&&error.report.published===false);
      else await assert.rejects(operation,error=>error===stop&&error.report.leaseReleased===true&&error.report.published===false);
      assert.equal(calls.prepare,1);
      assert.equal(calls.archive,mode==='missing_archive'?1:0);
      assert.ok(calls.authority>0);
    }
    if(mode!=='invalid_pin')assert.deepEqual([calls.acquire,calls.release],[1,1]);
    assert.deepEqual(pin,input.expectedPin,'the old source identity, receipt hash and totals are never rebound');
  });
}

test('actual Europe cycle reuses only an explicit initial pin and never recollects after a bad pinned archive',async t=>{
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'europe-bootstrap-cycle-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  const filename=path.join(temporary,'cycle.test.mjs');
  await fs.writeFile(filename,'await ('+bootstrapCycleFixture.toString()+')();\n');
  const env={...process.env,EUROPE_BOOTSTRAP_FIXTURE:JSON.stringify({root:ROOT,temporary,expectedPin:expectedBootstrapSource()})};
  delete env.NODE_TEST_CONTEXT;
  const result=spawnSync(process.execPath,['--experimental-test-module-mocks','--import',
    path.join(ROOT,'tests/helpers/offline-fetch.mjs'),'--test','--test-reporter=tap',filename],
  {env,encoding:'utf8',timeout:30000,maxBuffer:1024**2});
  assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
  for(const line of ['# tests 10','# pass 10','# fail 0','# skipped 0'])assert.ok(result.stdout.split('\n').includes(line),line);
});

// Exercise the existing workflow-selected mode and real entry, cadence, lease
// and CAS state machine. Only storage, source preparation and host I/O are fake.
async function runtimeFollowerCycleFixture(){
  const {default:test}=await import('node:test'),{default:assert}=await import('node:assert/strict');
  const fs=await import('node:fs/promises'),path=await import('node:path');
  const {pathToFileURL}=await import('node:url'),{execFileSync}=await import('node:child_process');
  const input=JSON.parse(process.env.RUNTIME_FOLLOWER_FIXTURE);
  const url=name=>pathToFileURL(path.join(input.root,'scripts/catalog-next',name)).href;
  const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
  for(const market of ['europe','korea','uae']){
    const cap=market[0].toUpperCase()+market.slice(1),upper=market.toUpperCase();
    const prepare=await import(url(market+'-prepare.mjs'));
    const actualPlans=await prepare['read'+cap+'Plans'](input.root);
    const stateModule=await import(url(market+'-state.mjs'));
    const keys=stateModule[upper+'_STATE_KEYS'],bytes=stateModule[market+'StateBytes'];
    const workflow=await fs.readFile(path.join(input.root,'.github/workflows/catalog-next-'+market+'-cycle.yml'),'utf8');
    const finalize=/node --import tsx scripts\/catalog-next\/\w+-cycle-entry\.mjs --finalize/.test(workflow);
    for(const mode of ['prepared_predecessor','fresh','due','bootstrap_active','empty'])await test(market+' '+mode,async t=>{
      const root=path.join(input.temporary,market+'-'+mode);await fs.mkdir(root,{recursive:true});
      const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
      git(['init','-q','--initial-branch=main']);await fs.writeFile(path.join(root,'controller.mjs'),'export const reviewed=true;\n');
      git(['add','.']);git(['-c','user.name=Follower fixture','-c','user.email=follower@example.invalid',
        '-c','commit.gpgsign=false','commit','-qm','Reviewed controller']);
      const revision=git(['rev-parse','HEAD']),eventPath=path.join(root,'event.json');
      await fs.writeFile(eventPath,JSON.stringify({workflow_run:{name:'Publish reviewed catalog code with accepted China data',
        path:'.github/workflows/catalog-next-china-photo-release.yml',head_branch:'main',conclusion:'success',run_attempt:1,
        head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}}}));
      const environment={RUNNER_TEMP:root,GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
        GITHUB_REF:'refs/heads/main',GITHUB_RUN_ID:'90000000001',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:revision,
        GITHUB_EVENT_PATH:eventPath,GITHUB_EVENT_NAME:'workflow_run',GITHUB_JOB:'cycle',
        GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-'+market+'-cycle.yml@refs/heads/main'};
      const initial=mode==='bootstrap_active'||mode==='empty',prepared=mode==='prepared_predecessor'||mode==='bootstrap_active';
      const plans=structuredClone(actualPlans);
      if(initial)plans.servingRuntimeShas=[plans.plan.runtimeSha];
      const runtime=plans.servingRuntimeShas.at(-1),now=Date.now();
      const reference=(run,observed,runtimeSha,hash)=>({generationId:'gen_'+market+'_'+run+'_1',manifestSha256:hash.repeat(64),
        sourceObservedAt:new Date(observed).toISOString(),pricingAsOf:new Date(observed).toISOString(),runtimeSha,
        sourceRoot:'catalog/market-rebuild/v1/'+market+'/runs/'+run+'/1/source/',
        sourceReceiptSha256:'1'.repeat(64),receiptSha256:'2'.repeat(64),
        owner:{runId:run,attempt:'1',revision:run==='90000000001'?revision:'c'.repeat(40)}});
      const old=reference('100',now-(mode==='fresh'?1:49)*3600000,runtime,'a');
      const candidate=reference('101',now-2*3600000,plans.plan.runtimeSha,'b');
      const documents=new Map(),writes=[];let sequence=0,executing=false;
      const put=(key,data)=>documents.set(key,{found:true,etag:'"fixture-'+(++sequence)+'"',data:Buffer.from(data)});
      const storage={assertPrivateBucket:async()=>({verified:true}),
        read:async key=>{
          assert.ok(Object.values(keys).includes(key),'unexpected state path');
          if(executing&&key===keys.accepted)assert.equal(JSON.parse(documents.get(keys.lease).data).status,'held',
            'freshness and predecessor state are read after acquiring the current lease');
          const found=documents.get(key);return found?{...found,data:Buffer.from(found.data)}:{found:false,etag:null,data:null};
        },
        write:async(key,data,options)=>{
          const found=documents.get(key);
          assert.deepEqual(options,found?{ifMatch:found.etag}:{ifNoneMatch:'*'});
          writes.push(key);put(key,data);
        }};
      if(!initial)put(keys.accepted,bytes({version:1,kind:market+'-accepted-v1',market,revision:1,
        current:old,rollback:null,publicationNonce:'a'.repeat(32),acceptedAt:new Date(now-3600000).toISOString()}));
      const state=stateModule['create'+cap+'State']({storage});let savedIntent;
      if(prepared){
        const lease=await state.acquireLease({previous:await state.read('lease'),owner:candidate.owner,nonce:'c'.repeat(32),
          expiresAt:new Date(Date.now()+stateModule[upper+'_LEASE_MS']).toISOString()});
        savedIntent=await state.reserve({lease,previousAccepted:await state.read('accepted'),candidate,nonce:'d'.repeat(32)});
        await state.releaseLease({lease});
      }
      writes.length=0;
      const calls={source:0,restore:0,install:0,verify:0,retention:0};
      const files=['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json',
        'RECONCILIATION.json','DISPOSITIONS.ndjson',...(market==='korea'?['reports.sqlite']:[])];
      const paths=Object.fromEntries(files.map(name=>[name,path.join(root,name)]));
      const mock=async(name,exports)=>t.mock.module(url(name),{namedExports:{...await import(url(name)),...exports}});
      await mock(market+'-reg-storage.mjs',{['create'+cap+'RegStorage']:()=>storage});
      await mock(market+'-retention.mjs',{['enqueue'+cap+'Retention']:async()=>{calls.retention++;return {completed:true};}});
      await mock(market+'-prepare.mjs',{['read'+cap+'Plans']:async()=>plans,
        ['seal'+cap+'File']:async filename=>({name:path.basename(filename),bytes:1,sha256:'f'.repeat(64)}),
        ['prepare'+cap+'Generation']:async options=>{
          calls.source++;assert.equal(mode,'due');await options.assertAuthority();
          assert.equal(options.owner.runId,'90000000001');assert.equal(options.owner.revision,revision);
          assert.equal(options.sourceReference,undefined);
          return {reference:reference(options.owner.runId,Date.now(),options.plan.runtimeSha,'e'),paths,sourceRows:1,rows:1};
        }});
      await mock(market+'-private-storage.mjs',{['createPrivate'+cap+'GenerationStorage']:options=>{
        assert.deepEqual(options.owner,candidate.owner);return {};
      }});
      await mock(market+'-private-generation.mjs',{['restorePrivate'+cap+'Generation']:async options=>{
        calls.restore++;assert.equal(mode,'prepared_predecessor');assert.deepEqual(options.owner,candidate.owner);
        assert.equal(options.expectedReceiptSha256,candidate.receiptSha256);
        return {receipt:{binding:{generationId:candidate.generationId,generationManifestSha256:candidate.manifestSha256,
          runtimeSha:candidate.runtimeSha}},paths};
      }});
      if(market==='uae')await mock('uae-local-live.mjs',{verifyUaePublishedLogistics:async()=>({status:'verified'})});
      let pointer=mode==='bootstrap_active'?{current:candidate,rollback:null}:initial?null:{current:old,rollback:null};
      let stage,published=false;
      const pointerHash=()=>published?'e'.repeat(64):'f'.repeat(64);
      await mock(market+'-data-ssh.mjs',{['open'+cap+'DataSsh']:async()=>({close:async()=>{},
        call:async(method,parameters)=>{
          if(method==='observe'){
            if(parameters.runtimeShas)assert.deepEqual(parameters.runtimeShas,plans.servingRuntimeShas);
            else assert.equal(parameters.runtimeSha,runtime);
            return {version:1,kind:market+'-host-observation-v1',runtimeSha:runtime,pointer,pointerSha256:pointerHash()};
          }
          if(method==='init'||method==='resume'){
            calls.install++;stage=method==='resume'?parameters.plan:parameters;
            assert.equal(stage.runtimeSha,runtime);assert.equal(stage.bootstrap,false);
            if(prepared){assert.deepEqual(stage.generation,pair(candidate));assert.equal(stage.nonce,savedIntent.value.nonce);}
            return {kind:market+'-data-stage-ready-v1',ready:true,generation:stage.generation};
          }
          if(method==='publish'){
            pointer={current:stage.generation,rollback:pointer.current};published=true;return {generation:stage.generation};
          }
          if(method==='verify'||method==='verify_reference'){
            calls.verify++;const proof=method==='verify'?stage:parameters;
            assert.equal(proof.runtimeSha,runtime);assert.deepEqual(proof.generation,pair(pointer.current));
            return {...pair(pointer.current),verified:true,nonce:proof.nonce,runtimeSha:runtime,pointerSha256:pointerHash()};
          }
          assert.fail('unexpected host call '+method);
        }})});
      const entry=await import(url(market+'-cycle-entry.mjs')+'?follower-'+mode);
      executing=true;const result=await entry['run'+cap+'Cycle']({root,environment,finalize});executing=false;
      assert.equal(result.completed,true);assert.equal(result.leaseReleased,true);
      assert.equal(result.status,mode==='fresh'?'not_due':mode==='empty'?'awaiting_initial_publication':'accepted');
      assert.equal(calls.source,mode==='due'?1:0);assert.equal(calls.restore,mode==='prepared_predecessor'?1:0);
      assert.equal(calls.install,['due','prepared_predecessor'].includes(mode)?1:0);
      assert.equal(writes[0],keys.lease);assert.equal(writes.at(-1),keys.lease);
      if(['fresh','empty'].includes(mode)){
        assert.deepEqual(writes,[keys.lease,keys.lease]);assert.equal(calls.verify,0);
      }else{
        assert.equal(result.published,true);assert.equal(calls.verify,1);
        const accepted=await state.read('accepted'),intent=await state.read('intent');
        assert.equal(intent.value.status,'committed');
        assert.equal(accepted.value.current.generationId,mode==='due'?'gen_'+market+'_90000000001_1':candidate.generationId);
        if(prepared)assert.deepEqual(accepted.value.current,candidate,'original source owner, date and receipt remain bound');
        assert.ok(writes.includes(keys.accepted)&&writes.includes(keys.intent));
      }
    });
  }
}

test('actual release followers resume saved generations, skip fresh sources and run a due cycle once',async t=>{
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'runtime-follower-cycle-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  const filename=path.join(temporary,'cycle.test.mjs');
  await fs.writeFile(filename,'await ('+runtimeFollowerCycleFixture.toString()+')();\n');
  const env={...process.env,RUNTIME_FOLLOWER_FIXTURE:JSON.stringify({root:ROOT,temporary})};delete env.NODE_TEST_CONTEXT;
  const result=spawnSync(process.execPath,['--experimental-test-module-mocks','--import',
    path.join(ROOT,'tests/helpers/offline-fetch.mjs'),'--test','--test-reporter=tap',filename],
  {env,encoding:'utf8',timeout:60000,maxBuffer:4*1024**2});
  assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
  for(const line of ['# tests 15','# pass 15','# fail 0','# skipped 0'])assert.ok(result.stdout.split('\n').includes(line),line);
});
