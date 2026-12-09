import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {europeStateFixture,europeTestReference} from './fixtures/catalog-next-europe-state-fixture.mjs';
import {europeGenerationFixture} from './fixtures/catalog-next-europe-generation-fixture.mjs';
import {IDENTITY} from './fixtures/catalog-next-europe-source-fixture.mjs';
import {EUROPE_STATE_ROOT,europeStateBytes,europeGenerationRoot} from '../scripts/catalog-next/europe-state.mjs';
import {enqueueEuropeRetention,maintainEuropeRetention,protectedEuropeReferences,EUROPE_RETENTION_QUEUE} from '../scripts/catalog-next/europe-retention.mjs';
import {savePrivateEuropeGeneration} from '../scripts/catalog-next/europe-private-generation.mjs';
import {createPrivateEuropeGenerationStorage} from '../scripts/catalog-next/europe-private-storage.mjs';
import {collectEuropeGeneration} from '../scripts/catalog-next/europe-generation-gc.mjs';
import {europeSourceRoot,europeSourceBytes} from '../scripts/catalog-next/europe-contract.mjs';

const TASK_ROOT=EUROPE_STATE_ROOT+'gc/tasks/';
const COMPLETION_ROOT=EUROPE_STATE_ROOT+'gc/completions/';
const collected=reference=>({completed:true,generationId:reference.generationId,manifestSha256:reference.manifestSha256,
  deletedObjects:7,deletedBytes:1234,alreadyAbsentObjects:2});

/** Real state/CAS transitions. The collector's completed outcome is injected
 * here; physical generation deletion is covered by the real-collector case. */
async function ordinaryFixture(){
  const f=europeStateFixture(),lease=await f.lease();
  await f.publish(lease,europeTestReference(101));await f.publish(lease,europeTestReference(102));
  const published=await f.publish(lease,europeTestReference(103));
  return {f,lease,published,references:[europeTestReference(101)]};
}

const args=x=>({state:x.f.state,storage:x.f.storage,lease:x.lease,...x.published});
const maintain=(x,extra={})=>maintainEuropeRetention({...args(x),readPinnedGenerations:async()=>[],
  collectGeneration:async({reference,assertUnreferenced})=>{await assertUnreferenced();return collected(reference);},...extra});

test('retention preserves bounded storage failure evidence without publishing private error details or advancing its task',async t=>{
  const diagnostic={method:'POST',area:'storage',transportCode:'ECONNRESET',attempts:1};
  for(const [name,value,expected] of [
    ['valid',diagnostic,diagnostic],
    ['private extra field',{...diagnostic,url:'PRIVATE_URL_NONCE'},undefined],
    ['unbounded attempts',{...diagnostic,attempts:100},undefined],
  ])await t.test(name,async()=>{
    const x=await queuedFixture(),before=x.f.bytes(EUROPE_RETENTION_QUEUE),writes=x.f.mutations().length;
    const error=Object.assign(Error('europe_storage_transport'),{storageDiagnostic:value,privateKey:'PRIVATE_URL_NONCE',cause:Error('PRIVATE_CAUSE')});
    const result=await maintain(x,{collectGeneration:async()=>{throw error;}});
    assert.equal(result.completed,false);assert.equal(result.errorCode,'europe_storage_transport');
    assert.deepEqual(result.storageDiagnostic,expected);assert.equal(result.pending,1);assert.equal(result.completionReceiptsWritten,0);
    assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);assert.equal(x.f.mutations().length,writes);
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|privateKey|url|cause/);
  });
  for(const code of ['europe_gc_object_changed','europe_ssh_timeout','europe_host_reader_pinned']){
    const x=await queuedFixture(),result=await maintain(x,{collectGeneration:async()=>{throw Error(code);}});
    assert.equal(result.errorCode,code);assert.equal(result.storageDiagnostic,undefined);
  }
});

test('retention enqueue retains safe storage diagnostics and rejects diagnostic accessors',async()=>{
  const x=await ordinaryFixture(),diagnostic={method:'GET',area:'storage',httpStatus:503,attempts:3};
  x.f.hooks.beforeRead=key=>{if(key===EUROPE_RETENTION_QUEUE)throw Object.assign(Error('europe_storage_http'),{storageDiagnostic:diagnostic});};
  const result=await enqueueEuropeRetention(args(x));assert.equal(result.completed,false);
  assert.equal(result.errorCode,'europe_storage_http');assert.deepEqual(result.storageDiagnostic,diagnostic);
  let reads=0;const error=Error('europe_storage_transport');
  Object.defineProperty(error,'storageDiagnostic',{get(){reads++;throw Error('PRIVATE_GETTER');}});
  x.f.hooks.beforeRead=key=>{if(key===EUROPE_RETENTION_QUEUE)throw error;};
  const denied=await enqueueEuropeRetention(args(x));assert.equal(denied.errorCode,'europe_storage_transport');
  assert.equal(denied.storageDiagnostic,undefined);assert.equal(reads,0);
});

test('completed cleanup is never re-admitted by the same committed ordinary intent',async t=>{
  for(const [name,fixture] of [['ordinary rollback retirement',ordinaryFixture]])await t.test(name,async()=>{
    const x=await fixture(),beforeAccepted=x.f.bytes('accepted'),beforeIntent=x.f.bytes('intent');
    const admitted=await enqueueEuropeRetention(args(x));assert.equal(admitted.enqueued,x.references.length);
    let calls=0;
    const result=await maintain(x,{collectGeneration:async({reference,assertUnreferenced})=>{
      calls++;await assertUnreferenced();return collected(reference);
    }});
    assert.equal(result.completed,true);assert.equal(result.pending,0);assert.equal(calls,x.references.length);
    const writes=x.f.mutations().length;
    for(let pass=0;pass<3;pass++){
      const repeated=await enqueueEuropeRetention(args(x));
      assert.equal(repeated.completed,true);assert.equal(repeated.pending,0);assert.equal(repeated.enqueued,0);
      assert.equal(repeated.cleanupPending,false);assert.equal(repeated.completedReceiptsSkipped,x.references.length);
    }
    assert.equal(x.f.mutations().length,writes);assert.deepEqual(x.f.bytes('accepted'),beforeAccepted);
    assert.deepEqual(x.f.bytes('intent'),beforeIntent);x.f.assertForeign();
  });
});

async function queuedFixture(){
  const x=await ordinaryFixture();await enqueueEuropeRetention(args(x));
  const queue=JSON.parse(x.f.bytes(EUROPE_RETENTION_QUEUE));
  return {...x,item:queue.items[0],completionKey:COMPLETION_ROOT+queue.items[0].id+'.json'};
}
async function completedButQueued(){
  const x=await queuedFixture();
  x.f.hooks.beforeWrite=key=>{if(key===EUROPE_RETENTION_QUEUE)throw Error('synthetic_queue_not_committed');};
  const result=await maintain(x);assert.equal(result.completed,false);assert.equal(result.pending,1);
  assert.equal(result.completionReceiptsWritten,1);assert.ok(x.f.bytes(x.completionKey));
  x.f.hooks.beforeWrite=null;return x;
}
const noCollector=async()=>{assert.fail('a completed receipt must not invoke the collector again');};
const mutationCount=(x,key)=>x.f.mutations().filter(event=>event.key===key).length;

test('an immutable task without queue admission is not mistaken for completion',async()=>{
  const x=await ordinaryFixture();
  x.f.hooks.beforeWrite=key=>{if(key===EUROPE_RETENTION_QUEUE)throw Error('synthetic_admission_failure');};
  const first=await enqueueEuropeRetention(args(x));assert.equal(first.completed,false);
  assert.equal([...x.f.objects.keys()].filter(key=>key.startsWith(TASK_ROOT)).length,1);
  assert.equal([...x.f.objects.keys()].filter(key=>key.startsWith(COMPLETION_ROOT)).length,0);
  assert.equal(x.f.bytes(EUROPE_RETENTION_QUEUE),undefined);
  x.f.hooks.beforeWrite=null;
  const admitted=await enqueueEuropeRetention(args(x));
  assert.equal(admitted.enqueued,1);assert.equal(admitted.pending,1);assert.equal(admitted.completedReceiptsSkipped,0);
  const result=await maintain(x);assert.equal(result.completed,true);assert.equal(result.completionReceiptsWritten,1);
});

test('completion is create-only and read back before queue CAS; extra collector fields never enter the receipt',async()=>{
  const x=await queuedFixture();let collectorReturned=false;
  x.f.hooks.beforeWrite=(key,bytes,condition)=>{
    if(key===x.completionKey){assert.equal(collectorReturned,true);assert.deepEqual(condition,{ifNoneMatch:'*'});}
    if(key===EUROPE_RETENTION_QUEUE){
      const put=x.f.events.findIndex(event=>event.op==='write'&&event.key===x.completionKey);
      assert.ok(put>=0);assert.ok(x.f.events.slice(put+1,-1).some(event=>event.op==='read'&&event.key===x.completionKey));
      assert.ok(x.f.bytes(x.completionKey));
    }
  };
  const result=await maintain(x,{collectGeneration:async({reference,assertUnreferenced})=>{
    await assertUnreferenced();collectorReturned=true;
    return {...collected(reference),privateUrl:'PRIVATE_COLLECTOR_URL',nonce:'PRIVATE_COLLECTOR_NONCE'};
  }});
  assert.equal(result.completed,true);assert.equal(result.completionReceiptsWritten,1);assert.equal(result.completionReceiptsReused,0);
  const receipt=JSON.parse(x.f.bytes(x.completionKey));
  assert.equal(receipt.taskId,x.item.id);assert.equal(receipt.taskSha256,x.item.taskSha256);
  assert.deepEqual(receipt.reference,x.item.reference);assert.deepEqual(receipt.result,collected(x.item.reference));
  assert.doesNotMatch(x.f.bytes(x.completionKey).toString(),/PRIVATE_COLLECTOR/);
  assert.equal(mutationCount(x,x.completionKey),1);x.f.assertForeign();
});

test('incomplete, substituted or invalid-count collection cannot create completion or prune its task',async t=>{
  for(const [name,change] of [
    ['incomplete',value=>({...value,completed:false})],
    ['wrong generation',value=>({...value,generationId:'gen_europe_999_1'})],
    ['wrong manifest',value=>({...value,manifestSha256:'f'.repeat(64)})],
    ['negative count',value=>({...value,deletedObjects:-1})],
    ['unsafe count',value=>({...value,alreadyAbsentObjects:Number.MAX_SAFE_INTEGER+1})],
  ])await t.test(name,async()=>{
    const x=await queuedFixture(),before=x.f.bytes(EUROPE_RETENTION_QUEUE),writes=x.f.mutations().length;
    const result=await maintain(x,{collectGeneration:async({reference})=>change(collected(reference))});
    assert.equal(result.completed,false);assert.equal(result.pending,1);assert.equal(x.f.bytes(x.completionKey),undefined);
    assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);assert.equal(x.f.mutations().length,writes);
  });
});

test('receipt PUT uncertainty is settled by exact readback, and an uncommitted receipt never prunes the queue',async t=>{
  await t.test('lost acknowledgement with exact readback',async()=>{
    const x=await queuedFixture();x.f.hooks.afterWrite=key=>{if(key===x.completionKey)throw Error('synthetic_ack_lost');};
    const result=await maintain(x);assert.equal(result.completed,true);assert.equal(result.pending,0);
    assert.equal(result.completionReceiptsWritten,1);assert.equal(mutationCount(x,x.completionKey),1);
  });
  await t.test('write did not commit',async()=>{
    const x=await queuedFixture(),before=x.f.bytes(EUROPE_RETENTION_QUEUE);
    x.f.hooks.beforeWrite=key=>{if(key===x.completionKey)throw Error('synthetic_not_committed');};
    const first=await maintain(x);assert.equal(first.completed,false);assert.equal(first.completionReceiptsWritten,0);
    assert.equal(x.f.bytes(x.completionKey),undefined);assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);
    x.f.hooks.beforeWrite=null;let calls=0;
    const resumed=await maintain(x,{collectGeneration:async({reference})=>{
      calls++;return {...collected(reference),deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:9};
    }});
    assert.equal(resumed.completed,true);assert.equal(calls,1);assert.equal(resumed.deletedObjects,0);
    assert.equal(resumed.alreadyAbsentObjects,9);assert.equal(resumed.completionReceiptsWritten,1);
  });
  await t.test('write committed but readback was unavailable',async()=>{
    const x=await queuedFixture(),before=x.f.bytes(EUROPE_RETENTION_QUEUE);
    x.f.hooks.afterWrite=key=>{if(key===x.completionKey)x.f.hooks.beforeRead=name=>{
      if(name===x.completionKey)throw Error('PRIVATE_RECEIPT_READBACK_FAILURE');
    };};
    const first=await maintain(x);assert.equal(first.completed,false);assert.equal(first.deletedObjects,7);
    assert.ok(x.f.bytes(x.completionKey));assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);
    assert.doesNotMatch(JSON.stringify(first),/PRIVATE_RECEIPT/);
    x.f.hooks.afterWrite=null;x.f.hooks.beforeRead=null;
    const resumed=await maintain(x,{collectGeneration:noCollector});
    assert.equal(resumed.completed,true);assert.equal(resumed.pending,0);assert.equal(resumed.completionReceiptsReused,1);
    for(const key of ['deletedObjects','deletedBytes','alreadyAbsentObjects','completionReceiptsWritten'])assert.equal(resumed[key],0);
    assert.equal(mutationCount(x,x.completionKey),1);
  });
});

test('a persisted receipt resumes an uncommitted queue CAS without collecting or recounting prior deletions',async()=>{
  const x=await completedButQueued(),receipt=Buffer.from(x.f.bytes(x.completionKey));
  const admitted=await enqueueEuropeRetention(args(x));
  assert.equal(admitted.enqueued,0);assert.equal(admitted.pending,1);assert.equal(admitted.completedReceiptsSkipped,1);
  const result=await maintain(x,{collectGeneration:noCollector});
  assert.equal(result.completed,true);assert.equal(result.pending,0);assert.equal(result.collected,1);
  assert.equal(result.completionReceiptsReused,1);assert.equal(result.completionReceiptsWritten,0);
  for(const key of ['deletedObjects','deletedBytes','alreadyAbsentObjects'])assert.equal(result[key],0);
  assert.deepEqual(x.f.bytes(x.completionKey),receipt);assert.equal(mutationCount(x,x.completionKey),1);
  assert.equal(JSON.parse(receipt).result.deletedObjects,7);
});

test('a committed queue CAS with lost readback cannot re-admit the completed task',async()=>{
  const x=await queuedFixture();
  x.f.hooks.afterWrite=(key,bytes)=>{if(key===EUROPE_RETENTION_QUEUE&&JSON.parse(bytes).items.length===0){
    x.f.hooks.beforeRead=name=>{if(name===EUROPE_RETENTION_QUEUE)throw Error('synthetic_queue_readback_lost');};
    throw Error('synthetic_queue_ack_lost');
  }};
  const first=await maintain(x);assert.equal(first.completed,false);assert.equal(first.pending,1);
  assert.equal(JSON.parse(x.f.bytes(EUROPE_RETENTION_QUEUE)).items.length,0);assert.ok(x.f.bytes(x.completionKey));
  x.f.hooks.afterWrite=null;x.f.hooks.beforeRead=null;const writes=x.f.mutations().length;
  const repeated=await enqueueEuropeRetention(args(x));
  assert.equal(repeated.completed,true);assert.equal(repeated.pending,0);assert.equal(repeated.enqueued,0);
  assert.equal(repeated.completedReceiptsSkipped,1);assert.equal(x.f.mutations().length,writes);
  const empty=await maintain(x,{collectGeneration:noCollector});
  assert.equal(empty.completed,true);assert.equal(empty.collected,0);assert.equal(empty.deletedObjects,0);
});

test('malformed or foreign completion bindings fail closed for both enqueue and receipt replay',async t=>{
  for(const [name,mutate] of [
    ['wrong task id',value=>{value.taskId='a'.repeat(64);}],
    ['wrong task SHA',value=>{value.taskSha256='b'.repeat(64);}],
    ['wrong reference',value=>{value.reference.pricingAsOf='2026-12-31T23:29:00.000Z';}],
    ['wrong market',value=>{value.market='china';}],
    ['not completed',value=>{value.result.completed=false;}],
    ['wrong result manifest',value=>{value.result.manifestSha256='f'.repeat(64);}],
    ['invalid result count',value=>{value.result.deletedBytes=-1;}],
    ['unrecognized receipt field',value=>{value.privateUrl='PRIVATE_RECEIPT_DATA';}],
    ['unrecognized result field',value=>{value.result.privateRecord='PRIVATE_RECEIPT_DATA';}],
  ])await t.test(name,async()=>{
    const x=await completedButQueued(),value=JSON.parse(x.f.bytes(x.completionKey));mutate(value);x.f.put(x.completionKey,value);
    const before=x.f.bytes(EUROPE_RETENTION_QUEUE),writes=x.f.mutations().length;
    const result=await maintain(x,{collectGeneration:noCollector});assert.equal(result.completed,false);assert.equal(result.pending,1);
    const admitted=await enqueueEuropeRetention(args(x));assert.equal(admitted.completed,false);assert.equal(admitted.enqueued,0);
    assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);assert.equal(x.f.mutations().length,writes);
    assert.doesNotMatch(JSON.stringify([result,admitted]),/PRIVATE_RECEIPT_DATA/);
  });
  await t.test('noncanonical receipt bytes',async()=>{
    const x=await completedButQueued(),value=JSON.parse(x.f.bytes(x.completionKey));
    x.f.objects.get(x.completionKey).data=Buffer.from(JSON.stringify(value,null,2));
    const result=await maintain(x,{collectGeneration:noCollector});assert.equal(result.completed,false);assert.match(result.errorCode,/canonical/);
  });
  await t.test('receipt without its immutable task',async()=>{
    const x=await completedButQueued();x.f.objects.delete(TASK_ROOT+x.item.id+'.json');const writes=x.f.mutations().length;
    const admitted=await enqueueEuropeRetention(args(x));assert.equal(admitted.completed,false);assert.match(admitted.errorCode,/completion_task/);
    const result=await maintain(x,{collectGeneration:noCollector});assert.equal(result.completed,false);assert.match(result.errorCode,/_task$/);
    assert.equal(x.f.mutations().length,writes);
  });
});

test('fresh completion pins protect receipt creation and receipt-only queue pruning without per-object host polling',async t=>{
  await t.test('pin appears after the collector completes',async()=>{
    const x=await queuedFixture();let cached=0,fresh=0;
    const result=await maintain(x,{readPinnedGenerations:async()=>{cached++;return [];},
      readCompletionPinnedGenerations:async()=>{fresh++;return [x.item.reference.generationId];},
      collectGeneration:async({reference,assertUnreferenced})=>{for(let i=0;i<20;i++)await assertUnreferenced();return collected(reference);}});
    assert.equal(result.completed,false);assert.match(result.errorCode,/protected/);assert.equal(result.pending,1);
    assert.equal(cached,21);assert.equal(fresh,1);assert.equal(x.f.bytes(x.completionKey),undefined);
  });
  await t.test('fresh pin stops replay even when the cached snapshot is empty',async()=>{
    const x=await completedButQueued(),before=x.f.bytes(EUROPE_RETENTION_QUEUE),writes=x.f.mutations().length;let fresh=0;
    const result=await maintain(x,{collectGeneration:noCollector,readPinnedGenerations:async()=>[],
      readCompletionPinnedGenerations:async()=>{fresh++;return [x.item.reference.generationId];}});
    assert.equal(result.completed,false);assert.match(result.errorCode,/protected/);assert.equal(fresh,1);
    assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);assert.equal(x.f.mutations().length,writes);
  });
  await t.test('pin appears after receipt commit and before queue CAS',async()=>{
    const x=await queuedFixture();let pinned=false,fresh=0;
    x.f.hooks.afterWrite=key=>{if(key===x.completionKey)pinned=true;};
    const result=await maintain(x,{readCompletionPinnedGenerations:async()=>{fresh++;return pinned?[x.item.reference.generationId]:[];}});
    assert.equal(result.completed,false);assert.match(result.errorCode,/protected/);assert.equal(result.pending,1);
    assert.equal(fresh,2);assert.ok(x.f.bytes(x.completionKey));assert.equal(result.completionReceiptsWritten,1);
  });
  await t.test('fresh host calls remain bounded when many ordinary object guards run',async()=>{
    const x=await queuedFixture();let fresh=0;
    const result=await maintain(x,{readCompletionPinnedGenerations:async()=>{fresh++;return [];},
      collectGeneration:async({reference,assertUnreferenced})=>{for(let i=0;i<20;i++)await assertUnreferenced();return collected(reference);}});
    assert.equal(result.completed,true);assert.equal(fresh,2);
  });
});

test('expiry during completion pin observation prevents receipt or queue writes',async t=>{
  for(const [name,fixture] of [['new receipt',queuedFixture],['receipt replay',completedButQueued]])await t.test(name,async()=>{
    const x=await fixture(),before=x.f.bytes(EUROPE_RETENTION_QUEUE),writes=x.f.mutations().length;
    const result=await maintain(x,{readCompletionPinnedGenerations:async()=>{x.f.advance(11*60000);return [];},
      ...(name==='receipt replay'?{collectGeneration:noCollector}:{})});
    assert.equal(result.completed,false);assert.match(result.errorCode,/lease_expired/);
    assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);assert.equal(x.f.mutations().length,writes);
  });
});

test('expiry during an ordinary generation state observation blocks the guarded deletion',async()=>{
  const x=await queuedFixture(),before=x.f.bytes(EUROPE_RETENTION_QUEUE),writes=x.f.mutations().length;
  let inDeleteGuard=false,deletions=0;
  x.f.hooks.beforeRead=key=>{if(inDeleteGuard&&key===EUROPE_STATE_ROOT+'accepted.json'){
    inDeleteGuard=false;x.f.advance(11*60000);
  }};
  const result=await maintain(x,{collectGeneration:async({reference,assertUnreferenced})=>{
    inDeleteGuard=true;await assertUnreferenced();deletions++;return collected(reference);
  }});
  assert.equal(result.completed,false);assert.equal(result.errorCode,'europe_state_lease_expired');
  assert.equal(deletions,0);assert.equal(result.pending,1);assert.equal(result.completionReceiptsWritten,0);
  assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);assert.equal(x.f.mutations().length,writes);
});

test('completed receipt does not bypass fresh current, rollback, prepared intent, accepted revision or lease protections',async t=>{
  for(const mode of ['current','rollback','prepared','older','expired'])await t.test(mode,async()=>{
    const x=await completedButQueued(),before=x.f.bytes(EUROPE_RETENTION_QUEUE);
    if(mode==='current')x.f.put('accepted',{...x.published.accepted.value,revision:x.published.accepted.value.revision+1,current:x.item.reference});
    if(mode==='rollback')x.f.put('accepted',{...x.published.accepted.value,revision:x.published.accepted.value.revision+1,rollback:x.item.reference});
    if(mode==='prepared')await x.f.state.reserve({lease:x.lease,previousAccepted:await x.f.state.read('accepted'),candidate:x.item.reference,nonce:'8'.repeat(32)});
    if(mode==='older')x.f.put('accepted',{...x.published.accepted.value,revision:x.published.accepted.value.revision-1});
    if(mode==='expired')x.f.advance(11*60000);
    const writes=x.f.mutations().length;
    const result=await maintain(x,{collectGeneration:noCollector});assert.equal(result.completed,false);
    assert.match(result.errorCode,/protected|state_older|lease_expired/);assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),before);
    assert.equal(x.f.mutations().length,writes);
  });
});

test('enqueue rechecks publication after reading a valid completed receipt',async()=>{
  const x=await queuedFixture();assert.equal((await maintain(x)).completed,true);const writes=x.f.mutations().length;
  x.f.hooks.beforeRead=key=>{if(key===x.completionKey)x.f.put('accepted',{
    ...x.published.accepted.value,revision:x.published.accepted.value.revision+1,current:europeTestReference(104)});};
  const result=await enqueueEuropeRetention(args(x));assert.equal(result.completed,false);assert.match(result.errorCode,/accepted_changed/);
  assert.equal(result.enqueued,0);assert.equal(JSON.parse(x.f.bytes(EUROPE_RETENTION_QUEUE)).items.length,0);
  assert.equal(x.f.mutations().length,writes);
});
