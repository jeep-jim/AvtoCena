import test from 'node:test';
import assert from 'node:assert/strict';
import {collectKnownFailedKoreaSource,REVIEWED_FAILED_KOREA_SOURCE,KOREA_FAILED_SOURCE_PLAN_KEY,
  REVIEWED_FAILED_KOREA_SOURCES,KOREA_FAILED_SOURCE_PLAN_KEYS} from '../scripts/catalog-next/korea-failed-source-gc.mjs';
import {koreaSourceRoot,koreaSourceKey,koreaSourceBytes} from '../scripts/catalog-next/korea-contract.mjs';
import {KOREA_STATE_KEYS,koreaGenerationRoot,koreaStateDigest} from '../scripts/catalog-next/korea-state.mjs';
import {KOREA_RETENTION_QUEUE} from '../scripts/catalog-next/korea-retention.mjs';
import {koreaStateFixture,koreaTestReference,KOREA_TEST_TIME} from './fixtures/catalog-next-korea-state-fixture.mjs';

const identity = REVIEWED_FAILED_KOREA_SOURCE.identity, root = koreaSourceRoot(identity);
const generationId = 'gen_korea_' + identity.runId + '_' + identity.attempt;
const generationRoot = koreaGenerationRoot(generationId), runtimeSha = 'c'.repeat(40);
const startKey = koreaSourceKey(identity,'start'), completeKey = koreaSourceKey(identity,'complete');
const sourceRoots = REVIEWED_FAILED_KOREA_SOURCES.map(target => koreaSourceRoot(target.identity));
const generationRoots = REVIEWED_FAILED_KOREA_SOURCES.map(target => koreaGenerationRoot('gen_korea_'+target.identity.runId+'_'+target.identity.attempt));

async function fixture() {
  const f = koreaStateFixture(),lease = await f.lease(500);
  await f.publish(lease,koreaTestReference(101)); await f.publish(lease,koreaTestReference(102));
  f.put(startKey,{...identity,kind:'korea-source-start-v2',startedAt:KOREA_TEST_TIME,observedAt:KOREA_TEST_TIME});
  // Producer serialization has a final newline, unlike mutable state JSON.
  f.objects.get(startKey).data = koreaSourceBytes({...identity,kind:'korea-source-start-v2',startedAt:KOREA_TEST_TIME,observedAt:KOREA_TEST_TIME});
  for (const [key,value] of [[koreaSourceKey(identity,'page',1),{result:[{id:'synthetic-paid-row',history:{own_damage_amount:0}}]}],
    [koreaSourceKey(identity,'receipt',1),{syntheticReceipt:true}],
    [koreaSourceKey(identity,'page',2),{result:[{id:'synthetic-unacknowledged-page'}]}]]) f.put(key,value);
  const sourceKeys = [...f.objects.keys()].filter(key => key.startsWith(root));
  const hooks = {beforeList:null,beforeRemove:null,afterRemove:null,beforePins:null,verification:null,pins:[]};
  const storage = {...f.storage,
    async list(prefix) {
      assert.ok([...sourceRoots,...generationRoots].includes(prefix),'only the two reviewed failed owners can be listed');
      f.events.push({op:'list',key:prefix}); await hooks.beforeList?.(prefix);
      return [...f.objects.entries()].filter(([key]) => key.startsWith(prefix)).map(([key,value]) => ({key,etag:value.etag,size:value.data.length}));
    },
    async remove(key,condition) {
      assert.ok(sourceKeys.includes(key),'only sealed failed-source objects can be removed');
      const target = sourceRoots.findIndex(prefix => key.startsWith(prefix));
      assert.ok(target >= 0 && f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEYS[target]),'matching durable plan precedes every deletion');
      f.events.push({op:'remove',key,condition}); await hooks.beforeRemove?.(key,condition);
      const row = f.objects.get(key); assert.equal(condition.ifMatch,row?.etag);
      f.objects.delete(key); await hooks.afterRemove?.(key);
      return {removed:true,absent:true};
    },
  };
  const verifyAcceptedPublication = async ({reference,nonce,runtimeSha:expectedRuntime}) => {
    f.events.push({op:'verify'}); assert.equal(expectedRuntime,runtimeSha);
    const result = {version:1,kind:'korea-data-verification-v1',market:'korea',runtimeSha,
      generationId:reference.generationId,manifestSha256:reference.manifestSha256,nonce,pointerSha256:'d'.repeat(64),total:40,verified:true};
    return hooks.verification ? hooks.verification(result) : result;
  };
  const run = () => collectKnownFailedKoreaSource({storage,state:f.state,lease,runtimeSha,verifyAcceptedPublication,
    readPinnedGenerations:async () => {await hooks.beforePins?.();return hooks.pins;}});
  const cleanupWrites = () => f.events.filter(row => row.op === 'remove' || row.op === 'write' && KOREA_FAILED_SOURCE_PLAN_KEYS.includes(row.key));
  const before = {accepted:f.bytes('accepted'),intent:f.bytes('intent'),lease:f.bytes('lease')};
  return {f,lease,hooks,storage,run,sourceKeys,cleanupWrites,
    assertRetained() {for (const [key,bytes] of Object.entries(before)) assert.deepEqual(f.bytes(key),bytes);f.assertForeign();}};
}

// Hold sibling object reads across the injected first-removal event. This
// proves guards run after the event rather than asserting serial scheduling.
function holdSiblingReadsUntilFirstRemoval(x) {
  const read = x.storage.read,afterRemove = x.hooks.afterRemove;
  let first,release;const gate = new Promise(resolve => {release = resolve;});
  x.storage.read = async key => {
    if (x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY) && key !== startKey && x.sourceKeys.includes(key)) {
      first ??= key;
      if (key !== first) await gate;
    }
    return read(key);
  };
  x.hooks.afterRemove = async key => {
    try {await afterRemove?.(key);} finally {setImmediate(release);}
  };
}

test('only exact failed partial source is deleted after current HTTP verification; durable plan is read back and start is last',async () => {
  const x = await fixture(); x.hooks.pins = ['gen_korea_102_1','gen_korea_101_1'];
  x.f.hooks.afterWrite = key => {if (key === KOREA_FAILED_SOURCE_PLAN_KEY) throw Error('synthetic_plan_ack_lost');};
  const result = await x.run();
  assert.equal(result.completed,true); assert.equal(result.status,'complete'); assert.equal(result.deletedObjects,4);
  assert.equal(result.remainingObjects,0); assert.equal(result.providerRequests,0); assert.equal(result.hostWrites,0);
  const writes = x.cleanupWrites(); assert.equal(writes.filter(row => row.op === 'write').length,1);
  assert.equal(writes.at(-1).key,startKey); assert.equal(writes.filter(row => row.op === 'remove').length,4);
  const events = x.f.events,firstRemove = events.findIndex(row => row.op === 'remove');
  assert.ok(events.findIndex(row => row.op === 'verify') < firstRemove);
  assert.ok(events.slice(0,firstRemove).some(row => row.op === 'read' && row.key === KOREA_FAILED_SOURCE_PLAN_KEY));
  const plan = JSON.parse(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY));
  assert.deepEqual(plan.target,REVIEWED_FAILED_KOREA_SOURCE); assert.equal(plan.objects.length,4);
  assert.equal(plan.publication.acceptedSha256,koreaStateDigest(x.f.bytes('accepted')));
  assert.equal([...x.f.objects.keys()].filter(key => key.startsWith(root)).length,0); x.assertRetained();
});

test('unverified cutover, pending intent, referenced source, generation data and unresolved reader pins block all cleanup writes',async t => {
  const cases = [
    ['no accepted publication',x => x.f.objects.delete(KOREA_STATE_KEYS.accepted),/publication_required/],
    ['pending publication',async x => {await x.f.state.reserve({lease:x.lease,previousAccepted:await x.f.state.read('accepted'),candidate:koreaTestReference(103),nonce:'e'.repeat(32)});},/publication_required/],
    ['failed live verification',x => {x.hooks.verification = value => ({...value,verified:false});},/served_publication_required/],
    ['wrong served generation',x => {x.hooks.verification = value => ({...value,generationId:'gen_korea_999_1'});},/served_publication_required/],
    ['source reused by current',async x => {await x.f.publish(x.lease,koreaTestReference(103,{sourceRoot:root}));},/protected/],
    ['source retained by rollback',async x => {await x.f.publish(x.lease,koreaTestReference(103,{sourceRoot:root}));await x.f.publish(x.lease,koreaTestReference(104));},/protected/],
    ['old owner generation exists',x => x.f.put(generationRoot+'complete.json',{synthetic:true}),/generation_present/],
    ['failed owner pinned',x => {x.hooks.pins = [generationId];},/protected/],
    ['unknown historical pin',x => {x.hooks.pins = ['gen_korea_999_1'];},/unresolved_pin/],
    ['complete source exists',x => x.f.put(completeKey,{synthetic:true}),/complete_source/],
    ['lease expired',x => x.f.advance(11*60000),/lease_expired/],
  ];
  for (const [name,change,expected] of cases) await t.test(name,async () => {
    const x = await fixture(); await change(x); const result = await x.run();
    assert.equal(result.completed,false); assert.match(result.errorCode,expected); assert.equal(x.cleanupWrites().length,0);
    assert.ok(x.sourceKeys.every(key => x.f.objects.has(key))); x.f.assertForeign();
  });
});

test('wrong start identity and foreign inventory cannot authorize a retirement plan',async t => {
  await t.test('another producer at the same owner prefix',async () => {
    const x = await fixture(),start = JSON.parse(x.f.objects.get(startKey).data);
    x.f.objects.get(startKey).data = koreaSourceBytes({...start,producerSha:'b'.repeat(40)});
    const result = await x.run(); assert.equal(result.completed,false); assert.match(result.errorCode,/saved_identity/);
    assert.equal(x.cleanupWrites().length,0); x.assertRetained();
  });
  await t.test('listing unexpectedly includes another market',async () => {
    const x = await fixture(),list = x.storage.list;
    x.storage.list = async prefix => [...await list(prefix),...(prefix === root ? [{key:'catalog/market-rebuild/v1/china/runs/1/1/source/start.json',etag:'"foreign"',size:10}] : [])];
    const result = await x.run(); assert.equal(result.completed,false); assert.match(result.errorCode,/storage_key/);
    assert.equal(x.cleanupWrites().length,0); x.assertRetained();
  });
});

test('lost delete acknowledgement is never replayed; a fresh lease-held invocation resumes fixed plan and absent objects',async () => {
  const x = await fixture(); let lost = false;
  x.hooks.afterRemove = () => {if (!lost) {lost = true;throw Error('synthetic_delete_ack_lost');}};
  holdSiblingReadsUntilFirstRemoval(x);
  const first = await x.run(); assert.equal(first.completed,false); assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,1);
  const deleted = x.cleanupWrites().find(row => row.op === 'remove').key,planBefore = Buffer.from(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY));
  assert.ok(!x.f.objects.has(deleted)); assert.ok(x.f.objects.has(startKey));
  x.hooks.afterRemove = null; const second = await x.run();
  assert.equal(second.completed,true); assert.equal(second.alreadyAbsentObjects,1); assert.equal(second.deletedObjects,3);
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove' && row.key === deleted).length,1);
  assert.equal(x.cleanupWrites().filter(row => row.op === 'write').length,1); assert.deepEqual(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY),planBefore);
  const eventsBefore = x.f.events.length,writesBefore = x.cleanupWrites().length;
  const third = await x.run(); assert.equal(third.completed,true); assert.equal(third.status,'already_empty');
  assert.equal(third.deletedObjects,0); assert.equal(third.alreadyAbsentObjects,0); assert.equal(third.remainingObjects,0);
  const resumedEvents = x.f.events.slice(eventsBefore);
  assert.equal(resumedEvents.filter(row => row.op === 'read' && row.key === startKey).length,1);
  assert.equal(resumedEvents.filter(row => row.op === 'read' && /\/(?:pages|page-receipts)\//.test(row.key)).length,0);
  assert.equal(x.cleanupWrites().length,writesBefore);
  x.assertRetained();
});

test('failed-source report and aggregate preserve only validated storage diagnostics',async()=>{
  const x=await fixture(),diagnostic={method:'GET',area:'source',transportCode:'UND_ERR_SOCKET',attempts:3};
  x.hooks.beforeList=()=>{throw Object.assign(Error('korea_storage_transport'),{storageDiagnostic:diagnostic,privateUrl:'PRIVATE_NONCE'});};
  const result=await x.run();assert.equal(result.completed,false);assert.equal(result.errorCode,'korea_storage_transport');
  assert.deepEqual(result.storageDiagnostic,diagnostic);assert.deepEqual(result.sources[0].storageDiagnostic,diagnostic);
  assert.equal(x.cleanupWrites().length,0);assert.doesNotMatch(JSON.stringify(result),/PRIVATE_NONCE|privateUrl/);x.assertRetained();
});

test('fresh protection and immutable byte guards stop before the next object after progress',async t => {
  await t.test('lease expires after one confirmed removal',async () => {
    const x = await fixture(); x.hooks.afterRemove = () => x.f.advance(11*60000);
    holdSiblingReadsUntilFirstRemoval(x);
    const result = await x.run(); assert.equal(result.completed,false); assert.match(result.errorCode,/lease_expired/);
    assert.equal(result.deletedObjects,1); assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,1);
    assert.ok(x.f.objects.has(startKey)); x.assertRetained();
  });
  await t.test('raw bytes change under the same reported ETag and size',async () => {
    const x = await fixture(); let changed = false;
    x.f.hooks.afterWrite = key => {
      if (key !== KOREA_FAILED_SOURCE_PLAN_KEY || changed) return; changed = true;
      const row = x.f.objects.get(koreaSourceKey(identity,'page',1)); row.data = Buffer.alloc(row.data.length,120);
    };
    const result = await x.run(); assert.equal(result.completed,false); assert.match(result.errorCode,/object_changed/);
    assert.equal(x.cleanupWrites().filter(row => row.op === 'remove' && row.key.includes('/pages/')).length,0);
    assert.ok(x.f.objects.has(startKey)); x.assertRetained();
  });
});

test('empty failed source is an honest no-op after the same accepted publication guard',async () => {
  const x = await fixture(); for (const key of x.sourceKeys) x.f.objects.delete(key);
  const result = await x.run(); assert.equal(result.completed,true); assert.equal(result.status,'already_empty');
  assert.equal(result.deletedObjects,0); assert.equal(result.remainingObjects,0); assert.equal(x.cleanupWrites().length,0);
  assert.equal(x.f.events.filter(row => row.op === 'verify').length,2); x.assertRetained();
});

test('the exact second failed owner is collected with a separate witness and start-last order; any third owner is untouched',async()=>{
  const x=await fixture(),second=REVIEWED_FAILED_KOREA_SOURCES[1].identity,secondRoot=koreaSourceRoot(second);
  assert.equal(second.runId,'47247511352');assert.equal(second.attempt,'1');
  assert.equal(second.producerSha,'67b6261c8d68398c40936dbc943a332db72a96ae');
  const secondStart=koreaSourceKey(second,'start');
  x.f.put(secondStart,{...second,kind:'korea-source-start-v2',startedAt:KOREA_TEST_TIME,observedAt:KOREA_TEST_TIME});
  x.f.objects.get(secondStart).data=koreaSourceBytes({...second,kind:'korea-source-start-v2',startedAt:KOREA_TEST_TIME,observedAt:KOREA_TEST_TIME});
  for(const key of [koreaSourceKey(second,'page',1),koreaSourceKey(second,'receipt',1)])x.f.put(key,{syntheticSecond:true});
  x.sourceKeys.push(...[...x.f.objects.keys()].filter(key=>key.startsWith(secondRoot)));
  const third='catalog/market-rebuild/v1/korea/runs/777/1/source/start.json';x.f.put(third,{untouched:true});
  const thirdBytes=Buffer.from(x.f.bytes(third)),result=await x.run();
  assert.equal(result.completed,true);assert.equal(result.reviewedSources,2);assert.equal(result.deletedObjects,7);
  assert.deepEqual(result.sources.map(row=>row.sourceRunId),['47243798125','47247511352']);
  assert.equal(x.cleanupWrites().filter(row=>row.op==='write').length,2);
  for(const [index,prefix]of sourceRoots.entries()){
    const removals=x.cleanupWrites().filter(row=>row.op==='remove'&&row.key.startsWith(prefix));
    assert.equal(removals.at(-1).key,prefix+'start.json');
    assert.deepEqual(JSON.parse(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEYS[index])).target,REVIEWED_FAILED_KOREA_SOURCES[index]);
  }
  assert.deepEqual(x.f.bytes(third),thirdBytes);x.assertRetained();
});

test('the second fixed owner still refuses complete sources before any second-owner deletion',async()=>{
  const x=await fixture();for(const key of x.sourceKeys)x.f.objects.delete(key);
  const second=REVIEWED_FAILED_KOREA_SOURCES[1].identity;
  x.f.put(koreaSourceKey(second,'complete'),{syntheticComplete:true});
  const result=await x.run();assert.equal(result.completed,false);assert.match(result.errorCode,/complete_source/);
  assert.equal(result.sources[0].status,'already_empty');assert.equal(result.sources[1].sourceRunId,second.runId);
  assert.equal(x.cleanupWrites().length,0);assert.equal(x.f.objects.has(koreaSourceKey(second,'complete')),true);x.assertRetained();
});

const deferred = () => {let resolve;const promise = new Promise(done => {resolve = done;});return {promise,resolve};};
function addConcurrentSourcePages(x) {
  for (let page = 3; page <= 8; page++) {
    const key = koreaSourceKey(identity,'page',page);x.f.put(key,{syntheticConcurrentPage:page});x.sourceKeys.push(key);
  }
}

test('failed-source plan reads and removals overlap by exactly four while start stays last', {timeout:20_000}, async () => {
  const x = await fixture();addConcurrentSourcePages(x);
  const read = x.storage.read,remove = x.storage.remove,readGate = deferred(),removeGate = deferred();
  let activeReads = 0,peakReads = 0,activeDeletes = 0,peakDeletes = 0;
  x.storage.read = async key => {
    if (key === startKey || !x.sourceKeys.includes(key) || x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY)) return read(key);
    activeReads++;peakReads = Math.max(peakReads,activeReads);if (activeReads === 4) readGate.resolve();
    try {await readGate.promise;return await read(key);} finally {activeReads--;}
  };
  x.storage.remove = async (key,condition) => {
    if (key === startKey) {
      assert.equal(activeDeletes,0);assert.ok(x.sourceKeys.filter(name => name !== startKey).every(name => !x.f.objects.has(name)));
      return remove(key,condition);
    }
    activeDeletes++;peakDeletes = Math.max(peakDeletes,activeDeletes);if (activeDeletes === 4) removeGate.resolve();
    try {await removeGate.promise;return await remove(key,condition);} finally {activeDeletes--;}
  };
  const result = await x.run();
  assert.equal(result.completed,true);assert.equal(peakReads,4);assert.equal(peakDeletes,4);
  assert.equal(activeReads,0);assert.equal(activeDeletes,0);assert.equal(result.deletedObjects,x.sourceKeys.length);
  assert.deepEqual(JSON.parse(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY)).objects.map(row => row.key),x.sourceKeys);
  assert.equal(x.cleanupWrites().at(-1).key,startKey);x.assertRetained();
});

test('failed-source removal failure drains started requests, schedules no fifth object, and preserves start', {timeout:20_000}, async () => {
  const x = await fixture();addConcurrentSourcePages(x);
  const remove = x.storage.remove,entered = deferred(),failed = deferred(),drain = deferred(),started = [];
  x.storage.remove = async (key,condition) => {
    assert.notEqual(key,startKey);started.push(key);const index = started.length;
    if (index === 4) entered.resolve();
    if (index === 1) {
      await entered.promise;await remove(key,condition);failed.resolve();throw Error('synthetic_delete_ack_lost');
    }
    await drain.promise;return remove(key,condition);
  };
  let settled = false;const running = x.run().then(result => {settled = true;return result;});
  await failed.promise;await new Promise(resolve => setImmediate(resolve));
  assert.equal(started.length,4);assert.equal(settled,false);assert.ok(x.f.objects.has(startKey));
  drain.resolve();const result = await running;
  assert.equal(result.completed,false);assert.equal(result.deletedObjects,3);assert.equal(result.sources.length,1);
  assert.equal(started.length,4);assert.ok(x.f.objects.has(startKey));
  assert.ok(started.every(key => !x.f.objects.has(key)));
  const events = x.f.events.length;await new Promise(resolve => setImmediate(resolve));assert.equal(x.f.events.length,events);
  x.assertRetained();
});

test('failed-source state observation failure stops every deletion but drains its blocked pins request before returning', {timeout:20_000}, async () => {
  const x = await fixture(),entered = deferred(),drain = deferred();let failed = false,pinCalls = 0,settled = false;
  x.f.hooks.beforeRead = key => {
    if (x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY) && key === KOREA_STATE_KEYS.accepted && !failed) {
      failed = true;throw Error('korea_storage_observation_failed');
    }
  };
  x.hooks.beforePins = async () => {
    if (x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY) && ++pinCalls === 1) {entered.resolve();await drain.promise;}
  };
  const running = x.run().then(result => {settled = true;return result;});
  await entered.promise;await new Promise(resolve => setImmediate(resolve));
  assert.equal(failed,true);assert.equal(settled,false);assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  drain.resolve();const result = await running;
  assert.equal(result.completed,false);assert.equal(result.errorCode,'korea_state_read_failed');
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  assert.ok(x.sourceKeys.every(key => x.f.objects.has(key)));x.assertRetained();
});

test('failed-source lease expiry during pre-delete pins preserves every object and the queue',async () => {
  const x = await fixture(),read = x.storage.read;let objectRead = false,expired = false;
  x.f.put(KOREA_RETENTION_QUEUE,{version:1,kind:'korea-retention-queue-v1',market:'korea',revision:1,items:[]});
  const queueBefore = Buffer.from(x.f.bytes(KOREA_RETENTION_QUEUE));
  const before = new Map(x.sourceKeys.map(key => [key,Buffer.from(x.f.bytes(key))]));
  x.storage.read = async key => {
    const result = await read(key);
    if (x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY) && key !== startKey && x.sourceKeys.includes(key)) objectRead = true;
    return result;
  };
  x.hooks.beforePins = () => {
    if (objectRead && !expired) {expired = true;x.f.advance(11*60000);}
  };
  const result = await x.run();
  assert.equal(expired,true);assert.equal(result.completed,false);assert.match(result.errorCode,/lease_expired/);
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  for (const [key,bytes] of before) assert.deepEqual(x.f.bytes(key),bytes);
  assert.deepEqual(x.f.bytes(KOREA_RETENTION_QUEUE),queueBefore);x.assertRetained();
});

async function sealSourcePlanBeforeDeletion(x) {
  x.hooks.beforePins = () => {
    if (x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY)) throw Error('synthetic_pause_after_plan');
  };
  const result = await x.run();assert.equal(result.completed,false);assert.equal(result.deletedObjects,0);
  assert.ok(x.f.objects.has(KOREA_FAILED_SOURCE_PLAN_KEY));
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  x.hooks.beforePins = null;
  return Buffer.from(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY));
}

test('failed-source resume skips a large absent prefix without GETs or extra authority observations',async () => {
  const pinCounts = [];
  for (const absentCount of [0,48]) {
    const x = await fixture(),keep = koreaSourceKey(identity,'page',1000),absent = [];
    for (const key of x.sourceKeys) if (key !== startKey) x.f.objects.delete(key);
    x.f.put(keep,{syntheticRemainingPage:true});x.sourceKeys.push(keep);
    for (let page = 1; page <= absentCount; page++) {
      const key = koreaSourceKey(identity,'page',page);x.f.put(key,{syntheticPreviousPage:page});absent.push(key);
      if (!x.sourceKeys.includes(key)) x.sourceKeys.push(key);
    }
    const planBefore = await sealSourcePlanBeforeDeletion(x);
    for (const key of absent) x.f.objects.delete(key);
    const eventsBefore = x.f.events.length;let pins = 0;
    x.hooks.beforePins = () => {pins++;};
    x.f.hooks.beforeRead = key => assert.ok(!absent.includes(key),'listed-absent objects must not be read on resume');
    const result = await x.run(),events = x.f.events.slice(eventsBefore);
    assert.equal(result.completed,true);assert.equal(result.deletedObjects,2);
    assert.equal(result.alreadyAbsentObjects,absentCount);assert.equal(result.remainingObjects,0);
    assert.deepEqual(events.filter(row => row.op === 'remove').map(row => row.key),[keep,startKey]);
    assert.equal(events.filter(row => row.op === 'read' && absent.includes(row.key)).length,0);
    assert.deepEqual(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY),planBefore);x.assertRetained();pinCounts.push(pins);
  }
  assert.ok(pinCounts[0] > 0);assert.equal(pinCounts[1],pinCounts[0]);
});

test('a skipped failed-source object that reappears is never deleted and blocks marker or final completion',async t => {
  for (const phase of ['before_start','after_start']) await t.test(phase,async () => {
    const x = await fixture(),skipped = koreaSourceKey(identity,'page',1);
    const planBefore = await sealSourcePlanBeforeDeletion(x),saved = x.f.objects.get(skipped);
    x.f.objects.delete(skipped);const eventsBefore = x.f.events.length;let restored = false;
    x.hooks.afterRemove = key => {
      if (!restored && (phase === 'before_start' ? key !== startKey : key === startKey)) {
        x.f.objects.set(skipped,saved);restored = true;
      }
    };
    const result = await x.run(),events = x.f.events.slice(eventsBefore);
    assert.equal(restored,true);assert.equal(result.completed,false);
    assert.match(result.errorCode,phase === 'before_start' ? /start_not_last/ : /source_not_empty/);
    assert.equal(events.filter(row => row.op === 'remove' && row.key === skipped).length,0);
    assert.equal(events.filter(row => row.op === 'read' && row.key === skipped).length,0);
    assert.deepEqual(x.f.objects.get(skipped),saved);
    assert.equal(x.f.objects.has(startKey),phase === 'before_start');
    assert.deepEqual(x.f.bytes(KOREA_FAILED_SOURCE_PLAN_KEY),planBefore);x.assertRetained();
  });
});
