import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {koreaStateFixture,koreaTestReference} from './fixtures/catalog-next-korea-state-fixture.mjs';
import {koreaGenerationFixture} from './fixtures/catalog-next-korea-generation-fixture.mjs';
import {IDENTITY} from './fixtures/catalog-next-korea-source-fixture.mjs';
import {KOREA_STATE_ROOT,koreaGenerationRoot,koreaStateDigest} from '../scripts/catalog-next/korea-state.mjs';
import {protectedKoreaReferences,enqueueKoreaRetention,maintainKoreaRetention,KOREA_RETENTION_QUEUE} from '../scripts/catalog-next/korea-retention.mjs';
import {savePrivateKoreaGeneration} from '../scripts/catalog-next/korea-private-generation.mjs';
import {createPrivateKoreaGenerationStorage} from '../scripts/catalog-next/korea-private-storage.mjs';
import {collectKoreaGeneration} from '../scripts/catalog-next/korea-generation-gc.mjs';
import {koreaSourceRoot,koreaSourceBytes} from '../scripts/catalog-next/korea-contract.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const TASK_ROOT=KOREA_STATE_ROOT+'gc/tasks/';
const immutableReference=()=>koreaTestReference(101,{receiptSha256:'6'.repeat(64),sourceReceiptSha256:'7'.repeat(64),
  runtimeSha:'b'.repeat(40),owner:{runId:'101',attempt:'1',revision:'a'.repeat(40)}});

async function replacementFixture({f=koreaStateFixture(),predecessor=immutableReference()}={}){
  const first=await f.state.acquireLease({previous:await f.state.read('lease'),owner:predecessor.owner,
    nonce:'1'.repeat(32),expiresAt:new Date(Date.parse(f.now())+10*60000).toISOString()});
  const prior=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate:predecessor,nonce:'3'.repeat(32)});
  await f.state.releaseLease({lease:first});const lease=await f.lease(102);
  const candidate={...predecessor,generationId:'gen_korea_102_1',manifestSha256:'2'.repeat(64),
    receiptSha256:'8'.repeat(64),owner:lease.value.owner};
  const intent=await f.state.replacePreparedBootstrap({lease,intent:prior,candidate,nonce:'4'.repeat(32),expectedCandidate:predecessor});
  return {f,lease,predecessor,candidate,intent,
    commit:()=>f.state.commit({lease,intent,verification:{verified:true,generationId:candidate.generationId,manifestSha256:candidate.manifestSha256}})};
}

test('prepared replacement protects both dormant candidates and cannot enqueue deletion before acceptance',async()=>{
  const x=await replacementFixture(),accepted=await x.f.state.read('accepted'),writes=x.f.mutations().length;
  const protection=protectedKoreaReferences({accepted,intent:x.intent});
  assert.deepEqual(protection.generationIds,[x.candidate.generationId,x.predecessor.generationId]);
  assert.deepEqual(protection.sourceRoots,[x.predecessor.sourceRoot]);
  const queued=await enqueueKoreaRetention({state:x.f.state,storage:x.f.storage,lease:x.lease,intent:x.intent,accepted});
  assert.equal(queued.completed,false);assert.equal(queued.errorCode,'korea_retention_publication');
  assert.equal(x.f.mutations().length,writes);assert.equal(x.f.bytes(KOREA_RETENTION_QUEUE),undefined);x.f.assertForeign();
});

test('accepted replacement queues exactly its superseded candidate and keeps the shared source protected',async()=>{
  const x=await replacementFixture(),published=await x.commit(),acceptedBefore=x.f.bytes('accepted'),intentBefore=x.f.bytes('intent');
  const args={state:x.f.state,storage:x.f.storage,lease:x.lease,...published};
  const queued=await enqueueKoreaRetention(args);assert.equal(queued.completed,true);assert.equal(queued.enqueued,1);
  const repeated=await enqueueKoreaRetention(args);assert.equal(repeated.enqueued,0);assert.equal(repeated.pending,1);
  const queue=JSON.parse(x.f.bytes(KOREA_RETENTION_QUEUE)),item=queue.items[0],task=JSON.parse(x.f.bytes(TASK_ROOT+item.id+'.json'));
  assert.deepEqual(item.reference,x.predecessor);assert.equal(task.retirementReason,'superseded_bootstrap');
  assert.equal(task.previousAccepted.found,false);assert.deepEqual(task.publication,{accepted:published.accepted,intent:published.intent});
  let calls=0;
  const result=await maintainKoreaRetention({state:x.f.state,storage:x.f.storage,lease:x.lease,readPinnedGenerations:async()=>[],
    collectGeneration:async({reference,witness,assertUnreferenced})=>{
      calls++;assert.deepEqual(reference,x.predecessor);assert.equal(witness.retirementReason,'superseded_bootstrap');
      const protection=await assertUnreferenced();assert.deepEqual(protection.generationIds,[x.candidate.generationId]);
      assert.deepEqual(protection.sourceRoots,[x.predecessor.sourceRoot]);
      return {completed:true,...reference,deletedObjects:2,deletedBytes:100,alreadyAbsentObjects:0};
    }});
  assert.equal(calls,1);assert.equal(result.completed,true);assert.equal(result.pending,0);
  assert.deepEqual(x.f.bytes('accepted'),acceptedBefore);assert.deepEqual(x.f.bytes('intent'),intentBefore);x.f.assertForeign();
});

test('a pinned superseded candidate blocks cleanup and a lost queue acknowledgement resumes one durable witness',async()=>{
  const x=await replacementFixture(),published=await x.commit();
  x.f.hooks.afterWrite=key=>{if(key===KOREA_RETENTION_QUEUE)throw Error('synthetic_ack_lost');};
  const queued=await enqueueKoreaRetention({state:x.f.state,storage:x.f.storage,lease:x.lease,...published});
  assert.equal(queued.completed,true);assert.equal(queued.enqueued,1);x.f.hooks.afterWrite=null;
  let calls=0;
  const result=await maintainKoreaRetention({state:x.f.state,storage:x.f.storage,lease:x.lease,
    readPinnedGenerations:async()=>[x.predecessor.generationId],collectGeneration:async()=>{calls++;}});
  assert.equal(result.errorCode,'korea_retention_protected');assert.equal(calls,0);
  assert.equal(JSON.parse(x.f.bytes(KOREA_RETENTION_QUEUE)).items.length,1);
  assert.equal([...x.f.objects.keys()].filter(key=>key.startsWith(TASK_ROOT)).length,1);
});

test('superseded retirement refuses a forged reason, predecessor, accepted candidate or bootstrap history',async t=>{
  for(const [name,mutate] of [
    ['unknown reason',task=>{task.retirementReason='discard_any_generation';}],
    ['normal witness with reason removed',task=>{delete task.retirementReason;}],
    ['current chosen as obsolete',task=>{task.reference=task.publication.accepted.value.current;}],
    ['accepted generation differs',task=>{task.publication.accepted.value.current.manifestSha256='f'.repeat(64);}],
    ['previous publication invented',task=>{task.previousAccepted={...task.publication.accepted};task.publication.intent.value.previous=task.previousAccepted;}],
  ]) await t.test(name,async()=>{
    const x=await replacementFixture(),published=await x.commit();
    await enqueueKoreaRetention({state:x.f.state,storage:x.f.storage,lease:x.lease,...published});
    const queue=JSON.parse(x.f.bytes(KOREA_RETENTION_QUEUE)),task=JSON.parse(x.f.bytes(TASK_ROOT+queue.items[0].id+'.json'));
    mutate(task);const id=koreaStateDigest(task);x.f.put(TASK_ROOT+id+'.json',task);
    x.f.put(KOREA_RETENTION_QUEUE,{...queue,items:[{id,taskSha256:id,reference:task.reference}]});let calls=0;
    const result=await maintainKoreaRetention({state:x.f.state,storage:x.f.storage,lease:x.lease,
      readPinnedGenerations:async()=>[],collectGeneration:async()=>{calls++;}});
    assert.equal(result.completed,false);assert.match(result.errorCode,/witness/);assert.equal(calls,0);
  });
});

test('the real immutable collector removes the superseded generation while preserving every shared source object',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'korea-bootstrap-retention-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const generation=await koreaGenerationFixture({outputDirectory:path.join(directory,'generation')}),built=await generation.build();
  const f=koreaStateFixture(),sourceRoot=koreaSourceRoot(IDENTITY),sourceBefore=new Map();
  for(const [key,data] of generation.fixture.objects)if(key.startsWith(sourceRoot)){
    f.objects.set(key,{data:Buffer.from(data),etag:'"'+hash(data)+'"'});sourceBefore.set(key,Buffer.from(data));
  }
  const removed=[],storage={...f.storage,assertPrivateBucket:async()=>({verified:true}),
    async list(prefix){return [...f.objects].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>({key,size:row.data.length,etag:row.etag}));},
    async remove(key,condition){const row=f.objects.get(key);if(!row)return {removed:false,absent:true};
      assert.equal(condition.ifMatch,row.etag);removed.push(key);f.objects.delete(key);return {removed:true,absent:true};}};
  const files=Object.fromEntries([...Object.values(built.manifest.files).map(file=>file.name),'query.sqlite','GENERATION.json']
    .map(name=>[name,path.join(directory,'generation',name)]));
  const owner={runId:IDENTITY.runId,attempt:IDENTITY.attempt,revision:IDENTITY.producerSha},runtimeSha=generation.args.context.receipt.runtimeSha;
  const stored=await savePrivateKoreaGeneration({storage:createPrivateKoreaGenerationStorage({owner,storage}),owner,files,
    binding:{market:'korea',generationId:built.manifest.generationId,runtimeSha,
      sourceDescriptorSha256:hash(await fs.readFile(files['SOURCE.json'])),generationManifestSha256:built.manifestSha256}});
  const predecessor={generationId:built.manifest.generationId,manifestSha256:built.manifestSha256,
    sourceObservedAt:built.manifest.sourceObservedAt,pricingAsOf:built.manifest.pricingAsOf,sourceRoot,
    sourceReceiptSha256:hash(koreaSourceBytes(generation.source.complete)),receiptSha256:stored.receiptSha256,runtimeSha,owner};
  const x=await replacementFixture({f,predecessor}),published=await x.commit();
  await enqueueKoreaRetention({state:f.state,storage,lease:x.lease,...published});
  const hostEvents=[],host={runtimeSha,async call(operation,input){hostEvents.push(operation);
    if(operation==='observe')return {pointer:{current:x.candidate,rollback:null},pointerSha256:'f'.repeat(64)};
    assert.equal(operation,'retire');assert.equal(input.generation.generationId,predecessor.generationId);
    return {removed:true,generation:input.generation};}};
  const result=await maintainKoreaRetention({state:f.state,storage,lease:x.lease,readPinnedGenerations:async()=>[],
    collectGeneration:args=>collectKoreaGeneration({...args,storage,host})});
  assert.equal(result.completed,true);assert.equal(result.pending,0);assert.ok(result.deletedObjects>0);
  const generationRoot=koreaGenerationRoot(predecessor);
  assert.ok(removed.every(key=>key.startsWith(generationRoot)));
  assert.equal([...f.objects.keys()].some(key=>key.startsWith(generationRoot)),false);
  for(const [key,bytes] of sourceBefore)assert.deepEqual(f.objects.get(key)?.data,bytes);
  assert.deepEqual(hostEvents,['observe','retire']);assert.equal(result.acceptedStateWrites,0);assert.equal(result.intentStateWrites,0);f.assertForeign();
});
