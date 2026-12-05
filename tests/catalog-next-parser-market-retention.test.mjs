import test from 'node:test';
import assert from 'node:assert/strict';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketRetentionModel} from '../scripts/catalog-next/parser-market-retention.mjs';

const START='2026-12-31T23:30:00.000Z';
const result=reference=>({completed:true,generationId:reference.generationId,manifestSha256:reference.manifestSha256,
  deletedObjects:7,deletedBytes:1234,alreadyAbsentObjects:2});
const noCollector=async()=>assert.fail('a protected or completed generation must not be collected');

/** Real market state, canonical documents and conditional writes. Only the
 * physical collector is injected; deletion itself belongs to the GC tests. */
function fixture(market,objects=new Map()) {
  const model=parserMarketStateModel(market),retention=parserMarketRetentionModel(market),events=[];
  const hooks={beforeRead:null,beforeWrite:null,afterWrite:null};let sequence=0,clock=START;
  const storage={market,async read(key){
    assert.ok(key.startsWith(model.root),'read must remain in its market');events.push({op:'read',key});
    await hooks.beforeRead?.(key);const row=objects.get(key);
    return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};
  },async write(key,bytes,condition){
    assert.ok(key.startsWith(model.root),'write must remain in its market');events.push({op:'write',key,condition});
    await hooks.beforeWrite?.(key,bytes,condition);const previous=objects.get(key);
    assert.ok(condition.ifNoneMatch==='*'&&!previous||typeof condition.ifMatch==='string'&&condition.ifMatch===previous?.etag);
    objects.set(key,{data:Buffer.from(bytes),etag:'"'+market+(++sequence)+'"'});
    await hooks.afterWrite?.(key,bytes,condition);
  }};
  const state=model.createState({storage,now:()=>clock});
  const reference=(run=101,extra={})=>({generationId:`gen_${market}_${run}_1`,manifestSha256:String(run%10).repeat(64),
    sourceObservedAt:START,sourceRoot:model.root+`runs/${run}/1/source/`,...extra});
  return {market,model,retention,state,storage,objects,events,hooks,reference,
    bytes:key=>objects.get(model.keys[key]??key)?.data,
    put(key,value){objects.set(model.keys[key]??key,{data:model.bytes(value),etag:'"seed'+(++sequence)+'"'});},
    writes:key=>events.filter(event=>event.op==='write'&&(!key||event.key===key)),
    advance:ms=>{clock=new Date(Date.parse(clock)+ms).toISOString();},
    async lease(){return state.acquireLease({previous:await state.read('lease'),
      owner:{runId:'101',attempt:'1',revision:'a'.repeat(40)},nonce:'a'.repeat(32),
      expiresAt:new Date(Date.parse(clock)+10*60000).toISOString()});},
    async publish(lease,candidate){const intent=await state.reserve({lease,previousAccepted:await state.read('accepted'),
      candidate,nonce:candidate.manifestSha256.slice(0,32)});return state.commit({lease,intent,verification:{verified:true,...candidate}});}};
}

async function ordinary(market,objects) {
  const f=fixture(market,objects),lease=await f.lease();
  await f.publish(lease,f.reference(101));await f.publish(lease,f.reference(102));
  const published=await f.publish(lease,f.reference(103));return {f,lease,published};
}
const args=x=>({state:x.f.state,storage:x.f.storage,lease:x.lease,...x.published});
const enqueue=x=>x.f.retention.enqueue(args(x));
const maintain=(x,extra={})=>x.f.retention.maintain({...args(x),readPinnedGenerations:async()=>[],
  collectGeneration:async({reference,assertUnreferenced})=>{await assertUnreferenced();return result(reference);},...extra});
async function queued(market,objects) {
  const x=await ordinary(market,objects);assert.equal((await enqueue(x)).enqueued,1);
  const item=JSON.parse(x.f.bytes(x.f.retention.queueKey)).items[0];
  return {...x,item,taskKey:x.f.model.root+'gc/tasks/'+item.id+'.json',
    completionKey:x.f.model.root+'gc/completions/'+item.id+'.json'};
}
async function completedButQueued(market) {
  const x=await queued(market);
  x.f.hooks.beforeWrite=key=>{if(key===x.f.retention.queueKey)throw Error('synthetic queue not committed');};
  const report=await maintain(x);assert.equal(report.completed,false);assert.equal(report.completionReceiptsWritten,1);
  assert.equal(report.pending,1);assert.ok(x.f.bytes(x.completionKey));x.f.hooks.beforeWrite=null;return x;
}

for(const market of ['green','georgia']) {
  const other=market==='green'?'georgia':'green';
  test(`${market}: only a retired rollback is collected; current, rollback and shared source roots stay protected`,async()=>{
    const x=await queued(market),accepted=Buffer.from(x.f.bytes('accepted')),intent=Buffer.from(x.f.bytes('intent'));
    let calls=0;
    const report=await maintain(x,{collectGeneration:async({reference,witness,assertUnreferenced})=>{
      calls++;assert.deepEqual(reference,x.f.reference(101));assert.deepEqual(witness.publication.accepted,x.published.accepted);
      const protectedState=await assertUnreferenced();
      assert.deepEqual(protectedState.generationIds,[`gen_${market}_103_1`,`gen_${market}_102_1`]);
      assert.deepEqual(protectedState.sourceRoots,[x.f.reference(103).sourceRoot,x.f.reference(102).sourceRoot]);
      return {...result(reference),privateUrl:'PRIVATE_COLLECTOR_PAYLOAD'};
    }});
    assert.equal(calls,1);assert.equal(report.completed,true);assert.equal(report.pending,0);assert.equal(report.collected,1);
    assert.equal(report.deletedObjects,7);assert.equal(report.deletedBytes,1234);assert.equal(report.alreadyAbsentObjects,2);
    assert.deepEqual(x.f.bytes('accepted'),accepted);assert.deepEqual(x.f.bytes('intent'),intent);
    assert.equal(report.acceptedStateWrites,0);assert.equal(report.intentStateWrites,0);assert.equal(report.providerRequests,0);
    const receipt=JSON.parse(x.f.bytes(x.completionKey));assert.deepEqual(receipt.result,result(x.item.reference));
    assert.doesNotMatch(x.f.bytes(x.completionKey).toString(),/PRIVATE_COLLECTOR/);
    const shared=x.f.reference(104,{sourceRoot:x.f.reference(103).sourceRoot});
    const protectedState=x.f.retention.protectedReferences({accepted:x.published.accepted,intent:x.published.intent,pinned:[shared]});
    assert.ok(protectedState.generationIds.includes(shared.generationId));assert.equal(protectedState.sourceRoots.length,2);
    assert.throws(()=>x.f.retention.protectedReferences({accepted:x.published.accepted,pinned:[`gen_${other}_104_1`]}),/generation_id/);
  });

  test(`${market}: an active reader or prepared publication stops collection before its first mutation`,async t=>{
    for(const mode of ['reader','prepared'])await t.test(mode,async()=>{
      const x=await queued(market),before=Buffer.from(x.f.bytes(x.f.retention.queueKey));
      if(mode==='prepared')await x.f.state.reserve({lease:x.lease,previousAccepted:await x.f.state.read('accepted'),
        candidate:x.item.reference,nonce:'d'.repeat(32)});
      const writes=x.f.writes().length;
      const report=await maintain(x,{collectGeneration:noCollector,
        readPinnedGenerations:async()=>mode==='reader'?[x.item.reference.generationId]:[]});
      assert.equal(report.completed,false);assert.equal(report.errorCode,'parser_retention_protected');
      assert.equal(report.pending,1);assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);assert.equal(x.f.writes().length,writes);
    });
  });

  test(`${market}: incomplete or foreign collector results never create a completion receipt or prune the task`,async t=>{
    for(const [name,change]of[
      ['incomplete',value=>({...value,completed:false})],
      ['other market',value=>({...value,generationId:`gen_${other}_101_1`})],
      ['wrong manifest',value=>({...value,manifestSha256:'f'.repeat(64)})],
      ['negative count',value=>({...value,deletedObjects:-1})],
      ['unsafe count',value=>({...value,deletedBytes:Number.MAX_SAFE_INTEGER+1})],
    ])await t.test(name,async()=>{
      const x=await queued(market),before=Buffer.from(x.f.bytes(x.f.retention.queueKey)),writes=x.f.writes().length;
      const report=await maintain(x,{collectGeneration:async({reference})=>change(result(reference))});
      assert.equal(report.completed,false);assert.equal(report.pending,1);assert.equal(x.f.bytes(x.completionKey),undefined);
      assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);assert.equal(x.f.writes().length,writes);
    });
  });

  test(`${market}: immutable completion readback precedes queue CAS, and lost acknowledgements never repeat the receipt PUT`,async()=>{
    const x=await queued(market);x.f.hooks.beforeWrite=(key,bytes,condition)=>{
      if(key===x.completionKey)assert.deepEqual(condition,{ifNoneMatch:'*'});
      if(key===x.f.retention.queueKey){
        const put=x.f.events.findIndex(event=>event.op==='write'&&event.key===x.completionKey);
        assert.ok(put>=0);assert.ok(x.f.events.slice(put+1,-1).some(event=>event.op==='read'&&event.key===x.completionKey));
      }
    };
    x.f.hooks.afterWrite=key=>{if(key===x.completionKey)throw Error('synthetic lost acknowledgement');};
    const report=await maintain(x);assert.equal(report.completed,true);assert.equal(report.pending,0);
    assert.equal(x.f.writes(x.completionKey).length,1);assert.equal(report.completionReceiptsWritten,1);
  });

  test(`${market}: task admission failure is recoverable and cannot undo accepted publication`,async()=>{
    const x=await ordinary(market),accepted=Buffer.from(x.f.bytes('accepted')),intent=Buffer.from(x.f.bytes('intent'));
    x.f.hooks.beforeWrite=key=>{if(key===x.f.retention.queueKey)throw Error('synthetic admission failure');};
    const failed=await enqueue(x);assert.equal(failed.completed,false);assert.equal(failed.cleanupPending,true);
    assert.equal([...x.f.objects.keys()].filter(key=>key.startsWith(x.f.model.root+'gc/tasks/')).length,1);
    assert.equal([...x.f.objects.keys()].filter(key=>key.startsWith(x.f.model.root+'gc/completions/')).length,0);
    assert.equal(x.f.bytes(x.f.retention.queueKey),undefined);x.f.hooks.beforeWrite=null;
    const resumed=await enqueue(x);assert.equal(resumed.enqueued,1);assert.equal(resumed.pending,1);
    assert.deepEqual(x.f.bytes('accepted'),accepted);assert.deepEqual(x.f.bytes('intent'),intent);
  });

  test(`${market}: completed receipt resumes queue pruning without collecting, recounting or readmitting the task`,async()=>{
    const x=await completedButQueued(market),receipt=Buffer.from(x.f.bytes(x.completionKey));
    const report=await maintain(x,{collectGeneration:noCollector});assert.equal(report.completed,true);assert.equal(report.pending,0);
    assert.equal(report.completionReceiptsReused,1);assert.equal(report.completionReceiptsWritten,0);
    for(const name of ['deletedObjects','deletedBytes','alreadyAbsentObjects'])assert.equal(report[name],0);
    const writes=x.f.writes().length;
    const repeated=await enqueue(x);assert.equal(repeated.completed,true);assert.equal(repeated.enqueued,0);
    assert.equal(repeated.pending,0);assert.equal(repeated.completedReceiptsSkipped,1);
    assert.equal(x.f.writes().length,writes);assert.deepEqual(x.f.bytes(x.completionKey),receipt);
  });

  test(`${market}: another market or altered reference cannot supply a reusable completion receipt`,async t=>{
    for(const mode of ['market','reference','extra','noncanonical'])await t.test(mode,async()=>{
      const x=await completedButQueued(market),value=JSON.parse(x.f.bytes(x.completionKey));
      if(mode==='market')value.market=other;
      if(mode==='reference')value.reference.sourceRoot=x.f.reference(999).sourceRoot;
      if(mode==='extra')value.privateData='PRIVATE_RECEIPT_PAYLOAD';
      x.f.put(x.completionKey,value);
      if(mode==='noncanonical')x.f.objects.get(x.completionKey).data=Buffer.from(JSON.stringify(value,null,2));
      const before=Buffer.from(x.f.bytes(x.f.retention.queueKey)),writes=x.f.writes().length;
      const report=await maintain(x,{collectGeneration:noCollector}),admission=await enqueue(x);
      assert.equal(report.completed,false);assert.equal(admission.completed,false);
      assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);assert.equal(x.f.writes().length,writes);
      assert.doesNotMatch(JSON.stringify([report,admission]),/PRIVATE_RECEIPT_PAYLOAD/);
    });
  });

  test(`${market}: fresh pins after collection or after receipt commit preserve the queue`,async t=>{
    for(const mode of ['after collection','after receipt'])await t.test(mode,async()=>{
      const x=await queued(market),before=Buffer.from(x.f.bytes(x.f.retention.queueKey));let pinned=mode==='after collection';
      x.f.hooks.afterWrite=key=>{if(key===x.completionKey)pinned=true;};
      const report=await maintain(x,{readCompletionPinnedGenerations:async()=>pinned?[x.item.reference]:[]});
      assert.equal(report.completed,false);assert.equal(report.errorCode,'parser_retention_protected');assert.equal(report.pending,1);
      assert.equal(Boolean(x.f.bytes(x.completionKey)),mode==='after receipt');assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);
    });
  });

  test(`${market}: lease expiry while reading completion pins prevents completion writes`,async()=>{
    const x=await queued(market),before=Buffer.from(x.f.bytes(x.f.retention.queueKey)),writes=x.f.writes().length;
    const report=await maintain(x,{readCompletionPinnedGenerations:async()=>{x.f.advance(11*60000);return [];}});
    assert.equal(report.completed,false);assert.equal(report.errorCode,'parser_state_lease_expired');
    assert.equal(x.f.bytes(x.completionKey),undefined);assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);
    assert.equal(x.f.writes().length,writes);
  });

  test(`${market}: lease expiry during final queue read prevents queue pruning`,async()=>{
    const x=await queued(market),before=Buffer.from(x.f.bytes(x.f.retention.queueKey)),writes=x.f.writes(x.f.retention.queueKey).length;
    let queueReads=0;x.f.hooks.beforeRead=key=>{if(key===x.f.retention.queueKey&&++queueReads===2)x.f.advance(11*60000);};
    const report=await maintain(x);assert.equal(report.completed,false);assert.equal(report.errorCode,'parser_state_lease_expired');
    assert.equal(report.pending,1);assert.ok(x.f.bytes(x.completionKey));assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);
    assert.equal(x.f.writes(x.f.retention.queueKey).length,writes);
  });

  test(`${market}: lease expiry during task and admission reads prevents the following mutation`,async t=>{
    for(const phase of ['task','queue'])await t.test(phase,async()=>{
      const x=await ordinary(market);let queueReads=0;
      x.f.hooks.beforeRead=key=>{
        if(phase==='task'&&key.startsWith(x.f.model.root+'gc/tasks/'))x.f.advance(11*60000);
        if(phase==='queue'&&key===x.f.retention.queueKey&&++queueReads===2)x.f.advance(11*60000);
      };
      const report=await enqueue(x);assert.equal(report.completed,false);assert.equal(report.errorCode,'parser_state_lease_expired');
      assert.equal(report.enqueued,0);assert.equal(x.f.bytes(x.f.retention.queueKey),undefined);
      if(phase==='task')assert.equal(x.f.writes().filter(event=>event.key.startsWith(x.f.model.root+'gc/')).length,0);
    });
  });

  test(`${market}: retirement failures publish bounded diagnostics without error bodies or getters`,async()=>{
    const x=await queued(market),before=Buffer.from(x.f.bytes(x.f.retention.queueKey)),writes=x.f.writes().length;
    const error=Object.assign(Error('parser_storage_transport'),{storageDiagnostic:{method:'POST',area:'storage',transportCode:'ECONNRESET',attempts:1},
      privateKey:'PRIVATE_SECRET',cause:Error('PRIVATE_RESPONSE')});
    const report=await maintain(x,{collectGeneration:async()=>{throw error;}});
    assert.equal(report.completed,false);assert.equal(report.errorCode,'parser_storage_transport');
    assert.deepEqual(report.storageDiagnostic,error.storageDiagnostic);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|privateKey|cause/);
    let reads=0;Object.defineProperty(error,'storageDiagnostic',{get(){reads++;throw Error('PRIVATE_GETTER');}});
    const denied=await maintain(x,{collectGeneration:async()=>{throw error;}});
    assert.equal(denied.storageDiagnostic,undefined);assert.equal(reads,0);
    assert.deepEqual(x.f.bytes(x.f.retention.queueKey),before);assert.equal(x.f.writes().length,writes);
  });
}

test('Green and Georgia retention advance independently and leave every neighbouring namespace byte intact',async()=>{
  const objects=new Map(),foreign=['china','japan','korea','uae'].flatMap(market=>['accepted.json','gc/queue.json'].map(tail=>
    ['catalog/market-rebuild/v1/'+market+'/'+tail,{data:Buffer.from('protected '+market+' '+tail),etag:'"foreign"'}]));
  for(const [key,value]of foreign)objects.set(key,value);
  const before=new Map(foreign.map(([key,row])=>[key,Buffer.from(row.data)]));
  const green=await queued('green',objects),georgia=await queued('georgia',objects),georgiaQueue=Buffer.from(georgia.f.bytes(georgia.f.retention.queueKey));
  assert.equal((await maintain(green)).completed,true);assert.deepEqual(georgia.f.bytes(georgia.f.retention.queueKey),georgiaQueue);
  assert.equal((await maintain(georgia)).completed,true);
  assert.equal(JSON.parse(green.f.bytes(green.f.retention.queueKey)).items.length,0);
  assert.equal(JSON.parse(georgia.f.bytes(georgia.f.retention.queueKey)).items.length,0);
  for(const [key,bytes]of before)assert.deepEqual(objects.get(key).data,bytes);
});
