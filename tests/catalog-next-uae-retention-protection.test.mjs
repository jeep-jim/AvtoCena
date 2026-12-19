import test from 'node:test';
import assert from 'node:assert/strict';
import {uaeStateFixture,uaeTestReference} from './fixtures/catalog-next-uae-state-fixture.mjs';
import {enqueueUaeRetention,maintainUaeRetention,UAE_RETENTION_QUEUE} from '../scripts/catalog-next/uae-retention.mjs';

for(const reason of ['current','rollback','prepared','reader','completionReader']){
 test('UAE retention identifies '+reason+' without retiring or acknowledging the protected task',async()=>{
  const f=uaeStateFixture(),lease=await f.lease(),old=uaeTestReference(101);
  await f.publish(lease,old);
  await f.publish(lease,uaeTestReference(102));
  const published=await f.publish(lease,uaeTestReference(103));
  const args={state:f.state,storage:f.storage,lease};
  assert.equal((await enqueueUaeRetention({...args,...published})).pending,1);
  if(['current','rollback'].includes(reason))f.put('accepted',{...published.accepted.value,
   revision:published.accepted.value.revision+1,[reason]:old});
  if(reason==='prepared')await f.state.reserve({lease,previousAccepted:published.accepted,candidate:old,nonce:'8'.repeat(32)});
  const before=f.bytes(UAE_RETENTION_QUEUE),writes=f.mutations().length;
  let calls=0;
  const report=await maintainUaeRetention({...args,
   readPinnedGenerations:async()=>reason==='reader'?[old.generationId]:[],
   readCompletionPinnedGenerations:async()=>reason==='completionReader'?[old]:[],
   collectGeneration:async()=>{calls++;return {completed:true,generationId:old.generationId,manifestSha256:old.manifestSha256,
     deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0};}});
  assert.equal(calls,reason==='completionReader'?1:0);
  assert.equal(report.completed,false);assert.equal(report.pending,1);
  assert.equal(report.errorCode,'uae_retention_protected');
  assert.deepEqual(report.protection,{generationId:old.generationId,completionPins:reason==='completionReader',
    current:reason==='current',rollback:reason==='rollback',prepared:reason==='prepared',
    reader:reason==='reader'||reason==='completionReader'});
  assert.equal(report.deletedObjects,0);assert.equal(report.completionReceiptsWritten,0);
  assert.deepEqual(f.bytes(UAE_RETENTION_QUEUE),before);assert.equal(f.mutations().length,writes);
 });
}
