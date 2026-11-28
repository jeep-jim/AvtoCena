import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {statSync,readFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {createChinaState} from '../scripts/catalog-next/china-state.mjs';
import {EXACT,LIMITS,SOURCE_HASHES,REPORT,verifyInvocation,readPinnedSources,checkedHostResult,
  collectCleanupInspection,runCleanupInspection,runPinnedHostProbe} from '../scripts/catalog-next/inspect-japan-cleanup51.mjs';

const ROOT=path.resolve(import.meta.dirname,'..');
const hash=value=>createHash('sha256').update(value).digest('hex');
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const digest=value=>hash(JSON.stringify(ordered(value)));
const empty=()=>({found:false,etag:null,sha256:null,value:null});
const now='2026-11-28T23:50:00.000Z',seedAt='2026-11-28T22:00:00.000Z';
const definition={errorCodes:[null,'china_host_app_image_bulk_cleanup','china_host_operation_failed'],
  errorClasses:[null,'ReleaseError','OSError'],errorSites:[null,'select_target','unknown'],resultStatuses:[null,'already_absent','protected','not_applicable']};
const sources={host:Buffer.from('PRIVATE_HOST_SOURCE_CANARY'),policy:Buffer.from('PRIVATE_POLICY_SOURCE_CANARY'),definition};
function acceptance(ref,nonce){
  const speed=Buffer.from(JSON.stringify({release:ref.runtimeSha,passed:true,browserPassed:true,speedGuard:{passed:true}}));
  const details=Buffer.from(JSON.stringify({kind:'china-browser-details-v1',release:ref.runtimeSha,nonce,passed:true,
    generationManifestSha256:ref.generationManifestSha256,precedingSpeedReportSha256:hash(speed)}));
  const raw=Buffer.from(JSON.stringify({version:1,kind:'china-host-acceptance-v1',release:ref.runtimeSha,pricingRuntimeSha:ref.pricingRuntimeSha,
    generationId:ref.generationId,generationManifestSha256:ref.generationManifestSha256,privateGenerationReceiptSha256:ref.receiptSha256,
    sourceDescriptorSha256:ref.sourceDescriptorSha256,sourceCursor:ref.sourceCursor,sourceObservedAt:ref.sourceObservedAt,imageId:ref.imageId,
    nonce,acceptedAt:seedAt,retainedContainerId:'5'.repeat(64),browser:{release:ref.runtimeSha,nonce,passed:true,functionalPassed:true,speedPassed:true,
      speedReportSha256:hash(speed),detailsReportSha256:hash(details),reportSha256:hash(Buffer.concat([speed,details]))}}));
  return {hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw),browserSpeedBytes:speed,browserDetailsBytes:details};
}
async function fixture(){
  const values=new Map(),reads=[];let sequence=0,hook;
  const storage={async assertPrivateBucket(){reads.push('privacy');return {verified:true};},
    async read(name){reads.push(name);await hook?.(name);return structuredClone(values.get(name)??empty());},
    async compareAndSwap(name,previous,value){assert.equal(previous.etag,(values.get(name)??empty()).etag);
      values.set(name,{found:true,etag:'"PRIVATE_ETAG_'+ ++sequence+'"',sha256:digest(value),value:structuredClone(value)});}};
  const state=createChinaState({storage,now:()=>seedAt});
  const owner={runId:'1001',attempt:'1',revision:'1'.repeat(40)},seedNonce='1'.repeat(32);
  const ref={market:'china',generationId:'gen_china_1001_1',owner,receiptSha256:hash('receipt'),sourceDescriptorSha256:hash('source'),
    generationManifestSha256:hash('generation'),sourceCursor:10,sourceObservedAt:'2026-11-27T10:00:00.000Z',runtimeSha:EXACT.retainedRuntimeSha,
    pricingRuntimeSha:'64c6338e0db23c8999096bceefbf113c0136fe15',imageId:'sha256:'+'4'.repeat(64)};
  let lease=await state.acquireLease({previous:empty(),owner,nonce:seedNonce,expiresAt:'2026-11-29T00:30:00.000Z'});
  const first=await state.commit({lease,...await state.reserve({lease,previous:empty(),previousIntent:empty(),candidate:ref}),evidence:acceptance(ref,seedNonce)});
  await state.releaseLease({lease});
  lease=await state.acquireLease({previous:await state.read('lease'),owner:{runId:EXACT.runId,attempt:EXACT.attempt,revision:EXACT.revision},
    nonce:EXACT.nonce,expiresAt:'2026-11-29T00:30:00.000Z'});
  const candidate={...ref,runtimeSha:EXACT.runtimeSha,imageId:EXACT.imageId};
  const reserved=await state.reserve({lease,previous:first.accepted,previousIntent:first.intent,candidate,transition:'code-update'});
  const raw=Buffer.from(JSON.stringify({version:1,kind:'china-host-rollback-v1',release:candidate.runtimeSha,pricingRuntimeSha:candidate.pricingRuntimeSha,
    generationId:candidate.generationId,generationManifestSha256:candidate.generationManifestSha256,privateGenerationReceiptSha256:candidate.receiptSha256,
    sourceDescriptorSha256:candidate.sourceDescriptorSha256,imageId:candidate.imageId,nonce:EXACT.nonce,previousAcceptedETag:first.accepted.etag,
    previousAcceptedStateSha256:first.accepted.sha256,rolledBackAt:seedAt,retainedContainerId:'5'.repeat(64),retainedRuntimeSha:ref.runtimeSha,
    retainedImageId:ref.imageId,retainedRunning:true,ingressRestored:true,candidateRemoved:true}));
  const publication=await state.abortReserved({lease,...reserved,evidence:{hostRollbackBase64:raw.toString('base64'),hostRollbackSha256:hash(raw)}});
  await state.releaseLease({lease});reads.length=0;
  const binding={...EXACT,witnessSha256:digest(publication)};
  const response=(changes={})=>({version:1,kind:'japan-cleanup51-host-inspection-v1',readOnly:true,prepared:true,resultStatus:'already_absent',status:'terminal',
    errorCode:null,errorClass:null,errorSite:null,targetRuntimeSha:binding.runtimeSha,targetImageId:binding.imageId,witnessSha256:binding.witnessSha256,
    locksReleased:true,hostMutations:0,sourceRequests:0,...changes});
  let hostCalls=0;
  const runHost=async input=>{hostCalls++;assert.deepEqual(input.publication,publication);assert.deepEqual(input.currentState,publication);
    return {value:response(),stdoutBytes:512,stderrBytes:0};};
  storage.compareAndSwap=()=>assert.fail('read-only observer cannot write');
  return {reader:storage,values,reads,binding,publication,response,runHost,hostCalls:()=>hostCalls,hook:value=>{hook=value;},
    args:{reader:storage,runHost,sources,binding,now:()=>now}};
}

test('real resolved rollback state is observed twice; all three documents remain exact and private inputs stay out of report',async()=>{
  const f=await fixture(),report=await collectCleanupInspection(f.args);
  assert.equal(report.completed,true);assert.equal(report.stateStable,true);assert.equal(report.host.status,'terminal');
  assert.equal(report.host.resultStatus,'already_absent');assert.equal(f.hostCalls(),1);
  assert.deepEqual(f.reads,['privacy','accepted','intent','lease','accepted','intent','lease']);
  assert.equal(report.acceptanceVerified,false);assert.equal(report.cleanupAuthorized,false);
  assert.equal(report.storageWrites,0);assert.equal(report.hostMutations,0);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|hostReceiptBase64|hostRollbackBase64|retainedContainerId|hostSource|policySource/);
  assert.notEqual(f.publication.intent.value.candidate.owner.runId,EXACT.runId,'generation owner is not the release owner');
});

for(const field of ['runId','attempt','revision','nonce','runtimeSha','imageId','retainedRuntimeSha','witnessSha256'])
test('fresh target binding refuses a changed '+field+' without host contact',async()=>{
  const f=await fixture(),report=await collectCleanupInspection({...f.args,binding:{...f.binding,[field]:'mismatch'}});
  assert.equal(report.completed,false);assert.equal(report.errorCode,'cleanup51_target_mismatch');assert.equal(f.hostCalls(),0);
  assert.equal(report.host,undefined);assert.equal(report.after.complete,true);
});

test('active lease blocks the host; an expired held lease grants no mutation capability and remains unchanged',async()=>{
  const f=await fixture(),saved=f.values.get('lease');
  saved.value.status='held';saved.value.releasedAt=null;saved.sha256=digest(saved.value);
  const active=await collectCleanupInspection(f.args);assert.equal(active.errorCode,'cleanup51_active_lease');assert.equal(f.hostCalls(),0);
  saved.value.expiresAt='2026-11-28T22:30:00.000Z';saved.sha256=digest(saved.value);
  const expired=await collectCleanupInspection(f.args);assert.equal(expired.completed,true);assert.equal(expired.cleanupAuthorized,false);
});

for(const name of ['accepted','intent','lease'])test('after snapshot rejects '+name+' ETag drift even when canonical bytes did not change',async()=>{
  const f=await fixture();
  const report=await collectCleanupInspection({...f.args,runHost:async input=>{const result=await f.runHost(input);f.values.get(name).etag='"changed"';return result;}});
  assert.equal(report.completed,false);assert.equal(report.errorCode,'cleanup51_state_changed');assert.equal(report.stateStable,false);
  assert.equal(report.host.resultStatus,'already_absent');assert.equal(report.acceptanceVerified,false);
});

test('state read failure is recorded by closed code, with no fallback to older proof and no SSH call',async()=>{
  const f=await fixture();f.hook(name=>{if(name==='intent')throw Error('private url credential=PRIVATE_CANARY');});
  const report=await collectCleanupInspection(f.args);
  assert.equal(report.completed,false);assert.equal(report.errorCode,'cleanup51_state_read_incomplete');assert.equal(f.hostCalls(),0);
  assert.equal(report.before.observations.intent.errorCode,'cleanup51_failed');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CANARY|credential/);
});

test('a valid failed host preparation is diagnostic evidence only, with the exact reason retained',async()=>{
  const f=await fixture();const result=f.response({status:'failed',prepared:false,resultStatus:null,errorCode:'china_host_app_image_bulk_cleanup',errorClass:'ReleaseError',errorSite:'select_target'});
  const report=await collectCleanupInspection({...f.args,runHost:async()=>({value:result,stdoutBytes:512,stderrBytes:0})});
  assert.equal(report.completed,true);assert.equal(report.host.status,'failed');assert.equal(report.host.errorCode,'china_host_app_image_bulk_cleanup');
  assert.equal(report.acceptanceVerified,false);assert.equal(report.cleanupAuthorized,false);assert.equal(report.stateStable,true);
});

test('host evidence is exact and closed; failed release of locks remains visible without becoming complete',async()=>{
  const f=await fixture();
  for(const changes of [{extra:'PRIVATE_CANARY'},{errorCode:'private message'},{targetRuntimeSha:'a'.repeat(40)},
    {witnessSha256:'a'.repeat(64)},{hostMutations:1},{sourceRequests:1},{prepared:false}]){
    const report=await collectCleanupInspection({...f.args,runHost:async()=>({value:f.response(changes),stdoutBytes:512,stderrBytes:0})});
    assert.equal(report.completed,false);assert.equal(report.host,undefined);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CANARY|private message/);
  }
  const report=await collectCleanupInspection({...f.args,runHost:async()=>({value:f.response({locksReleased:false}),stdoutBytes:512,stderrBytes:0})});
  assert.equal(report.errorCode,'cleanup51_host_lock_release');assert.equal(report.host.locksReleased,false);assert.equal(report.completed,false);
});

test('network entry keeps the fixed historical witness even when injected state is valid for a synthetic publication',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'cleanup51-entry-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const f=await fixture();
  const environment={SSH_PRIVATE_KEY:'PRIVATE_KEY_CANARY',RUNNER_TEMP:directory};
  await assert.rejects(runCleanupInspection({root:directory,environment,now:()=>now,
    capabilities:{verifyInvocation:()=>({sourceSha:'1'.repeat(40),approvedSourceSha:'2'.repeat(40)}),readPinnedSources:async()=>sources,
      createReader:({environment:value})=>{assert.equal(Object.hasOwn(value,'SSH_PRIVATE_KEY'),false);return f.reader;},
      runHost:()=>assert.fail('fixed real witness must refuse fixture before host')} }),error=>{
    assert.equal(error.message,'cleanup51_target_mismatch');assert.equal(error.report.selector.witnessSha256,EXACT.witnessSha256);return true;
  });
  const report=JSON.parse(await fs.readFile(path.join(directory,REPORT),'utf8'));assert.equal(report.completed,false);
  assert.equal(Object.hasOwn(environment,'SSH_PRIVATE_KEY'),false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_KEY_CANARY/);
  assert.equal(report.selector.witnessSha256,'bb3db083698ede4e298334bec5111f4d94d3ae993e5aca6de894a4ae52b0c4a9');
});

test('the invocation gate rejects wrong workflow/job before reading Git or credentials',()=>{
  assert.throws(()=>verifyInvocation({root:ROOT,environment:{}}),/^Error: cleanup51_workflow$/);
  assert.throws(()=>verifyInvocation({root:ROOT,environment:{GITHUB_EVENT_NAME:'push',GITHUB_JOB:'release',
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/japan-cleanup51-readonly.yml@refs/heads/main'}}),/^Error: cleanup51_workflow$/);
});

function childFixture(onInput){
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kills=[];const chunks=[];
  child.stdin=new Writable({write(chunk,_encoding,done){chunks.push(Buffer.from(chunk));done();},final(done){done();queueMicrotask(()=>onInput(child,Buffer.concat(chunks)));}});
  child.kill=signal=>{child.kills.push(signal);queueMicrotask(()=>child.emit('close',null));return true;};return child;
}
async function transportFixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'cleanup51-ssh-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const actual=await readPinnedSources(ROOT);return {directory,probeBytes:actual.probe,input:{private:'PRIVATE_STDIN_CANARY'},privateKey:'PRIVATE_KEY_CANARY',root:ROOT};
}

test('the one-shot SSH transport pins bytes and known host, has no agent/forwarding/config environment, and removes the 0600 key',async t=>{
  const args=await transportFixture(t);let observed;
  const result=await runPinnedHostProbe({...args,spawnImpl:(executable,argv,options)=>{
    const key=path.join(args.directory,'ssh-key');assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),args.privateKey+'\n');
    observed={executable,argv,options};return childFixture((child,raw)=>{
      assert.deepEqual(raw.subarray(0,args.probeBytes.length),args.probeBytes);
      assert.deepEqual(JSON.parse(raw.subarray(args.probeBytes.length).toString()),args.input);
      child.stdout.end(JSON.stringify({safe:true}));child.emit('close',0);
    });
  }});
  assert.equal(observed.executable,'/usr/bin/ssh');assert.deepEqual(observed.options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
  for(const option of ['BatchMode=yes','IdentitiesOnly=yes','ForwardAgent=no','StrictHostKeyChecking=yes','GlobalKnownHostsFile=/dev/null','UpdateHostKeys=no','ClearAllForwardings=yes'])assert(observed.argv.includes(option));
  assert(observed.argv.includes('root@151.248.113.177'));assert(observed.argv.at(-1).includes(SOURCE_HASHES.probe));
  assert(!observed.argv.at(-1).includes('release-host.py'));assert.equal(result.value.safe,true);
  await assert.rejects(fs.stat(path.join(args.directory,'ssh-key')),error=>error.code==='ENOENT');
});

for(const kind of ['stdout','stderr','exit','json'])test('one-shot SSH rejects '+kind+' failure without copying private output',async t=>{
  const args=await transportFixture(t);let child;
  const expected={stdout:'host_output_bound',stderr:'host_stderr_bound',exit:'host_exit',json:'host_protocol'}[kind];
  await assert.rejects(runPinnedHostProbe({...args,spawnImpl:()=>child=childFixture(instance=>{
    if(kind==='stdout')instance.stdout.write(Buffer.alloc(LIMITS.stdout+1,65));
    else if(kind==='stderr')instance.stderr.write(Buffer.alloc(LIMITS.stderr+1,65));
    else if(kind==='json')instance.stdout.end('PRIVATE_RAW_BODY_CANARY');
    if(kind==='exit'||kind==='json')instance.emit('close',kind==='exit'?1:0);
  })}),error=>error.message==='cleanup51_'+expected);
  if(kind==='stdout'||kind==='stderr')assert.deepEqual(child.kills,['SIGTERM']);
  await assert.rejects(fs.stat(path.join(args.directory,'ssh-key')),error=>error.code==='ENOENT');
});

test('source byte mismatches refuse execution before spawning SSH',async t=>{
  const args=await transportFixture(t);
  await assert.rejects(runPinnedHostProbe({...args,probeBytes:Buffer.from('unreviewed Python'),spawnImpl:()=>assert.fail('must not execute')}),/^Error: cleanup51_source_hash$/);
});

test('changed known-host pin and oversized stdin refuse SSH without creating a key',async t=>{
  const args=await transportFixture(t),root=path.join(args.directory,'wrong-root');
  await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});
  await fs.writeFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'unreviewed host key');
  await assert.rejects(runPinnedHostProbe({...args,root,spawnImpl:()=>assert.fail('wrong host pin must not connect')}),/^Error: cleanup51_host_pin$/);
  await assert.rejects(runPinnedHostProbe({...args,input:{private:'x'.repeat(LIMITS.input)},spawnImpl:()=>assert.fail('oversized input must not connect')}),/^Error: cleanup51_host_input$/);
  await assert.rejects(fs.stat(path.join(args.directory,'ssh-key')),error=>error.code==='ENOENT');
});

test('SSH has one fixed deadline followed by bounded termination, with no retry or alternate endpoint',async t=>{
  const args=await transportFixture(t);t.mock.timers.enable({apis:['setTimeout']});
  let entered;const started=new Promise(resolve=>{entered=resolve;});let child,spawns=0;
  const work=runPinnedHostProbe({...args,spawnImpl:()=>{
    spawns++;child=childFixture(()=>{});child.kill=signal=>{child.kills.push(signal);return true;};entered();return child;
  }});work.catch(()=>{});
  await started;t.mock.timers.tick(LIMITS.hostMs);assert.deepEqual(child.kills,['SIGTERM']);
  t.mock.timers.tick(LIMITS.killMs);await assert.rejects(work,/^Error: cleanup51_host_timeout$/);
  assert.deepEqual(child.kills,['SIGTERM','SIGKILL']);assert.equal(spawns,1);
  await assert.rejects(fs.stat(path.join(args.directory,'ssh-key')),error=>error.code==='ENOENT');
});
