import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {europeStateFixture,europeTestReference} from './fixtures/catalog-next-europe-state-fixture.mjs';
import {EUROPE_STATE_ROOT,europeGenerationRoot,europeStateDigest} from '../scripts/catalog-next/europe-state.mjs';
import {enqueueEuropeRetention,maintainEuropeRetention,protectedEuropeReferences,EUROPE_RETENTION_QUEUE} from '../scripts/catalog-next/europe-retention.mjs';
import {collectEuropeGeneration} from '../scripts/catalog-next/europe-generation-gc.mjs';

const hash = raw => createHash('sha256').update(raw).digest('hex');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return {promise,resolve}; };
const turn = () => new Promise(resolve => setImmediate(resolve));

/** Real state/lease/publication witnesses and a canonical saved plan, with only
 * its object transport and host outcomes replaced by controlled local doubles. */
async function fixture({ordinary = 8,sourceRows = 2,shared = false} = {}) {
  const f = europeStateFixture(),lease = await f.lease(),reference = europeTestReference(101);
  await f.publish(lease,reference); await f.publish(lease,europeTestReference(102));
  const current = europeTestReference(103,shared ? {sourceRoot:reference.sourceRoot} : {});
  const published = await f.publish(lease,current);
  const admitted = await enqueueEuropeRetention({state:f.state,storage:f.storage,lease,...published});
  assert.equal(admitted.enqueued,1);
  const item = JSON.parse(f.bytes(EUROPE_RETENTION_QUEUE)).items[0];
  const witness = JSON.parse(f.bytes(EUROPE_STATE_ROOT+'gc/tasks/'+item.id+'.json'));
  const root = europeGenerationRoot(reference),sourceRoot = reference.sourceRoot,rows = [],markers = [];
  function add(key) {
    const data = Buffer.from('fixture:'+key),etag = '"'+hash(data)+'"';
    f.objects.set(key,{data,etag}); rows.push({key,etag,bytes:data.length}); return key;
  }
  for (let i = 0; i < ordinary; i++) add(root+'files/query.sqlite/'+i+'-'+hash(String(i)));
  for (let i = 0; i < sourceRows; i++) add(sourceRoot+'packed/'+i+'.bin');
  markers.push(add(root+'complete.json'));
  if (sourceRows) markers.push(add(sourceRoot+'PACKED_COMPLETE.json'));
  const planKey = EUROPE_STATE_ROOT+'gc/plans/'+europeStateDigest(witness)+'.json';
  f.put(planKey,{version:1,kind:'europe-immutable-retirement-plan-v1',market:'europe',reference,
    witnessSha256:europeStateDigest(witness),objects:rows});
  const dataKeys = new Set(rows.map(row => row.key)),events = [],progress = [],hooks = {};
  let pins = [],removeActive = 0,maximumRemoveActive = 0;
  const storage = {...f.storage,
    async read(key) {
      if (dataKeys.has(key)) { events.push({op:'read_started',key}); await hooks.beforeRead?.(key); }
      const value = await f.storage.read(key);
      if (dataKeys.has(key)) { await hooks.afterRead?.(key,value); events.push({op:'read_finished',key}); }
      return value;
    },
    async remove(key,condition) {
      assert.ok(dataKeys.has(key)); removeActive++; maximumRemoveActive = Math.max(maximumRemoveActive,removeActive);
      events.push({op:'remove_started',key});
      try {
        await hooks.beforeRemove?.(key);
        const saved = f.objects.get(key);
        if (!saved) return {removed:false,absent:true};
        assert.equal(condition.ifMatch,saved.etag); f.objects.delete(key); events.push({op:'removed',key});
        await hooks.afterRemove?.(key); return {removed:true,absent:true};
      } finally { removeActive--; events.push({op:'remove_finished',key}); }
    },
  };
  const host = {runtimeSha:'a'.repeat(40),async call(operation,input) {
    events.push({op:'host',operation});
    if (operation === 'observe') return {pointer:{current,rollback:europeTestReference(102)},pointerSha256:'f'.repeat(64)};
    assert.equal(operation,'retire'); assert.equal(input.generation.generationId,reference.generationId);
    await hooks.afterRetire?.(); return {removed:true,generation:input.generation};
  }};
  const assertUnreferenced = async () => {
    await f.state.assertLease(lease);
    const accepted = await f.state.read('accepted'),intent = await f.state.read('intent');
    const protection = protectedEuropeReferences({accepted,intent,pinned:pins});
    if (protection.generationIds.includes(reference.generationId)) throw Error('europe_retention_protected');
    return protection;
  };
  const options = {storage,reference,witness,host,assertUnreferenced,onProgress:value => progress.push(value)};
  return {f,lease,reference,published,rows,markers,root,sourceRoot,events,hooks,progress,options,
    concurrency:() => ({active:removeActive,maximum:maximumRemoveActive}),setPins:value => { pins = value; },
    maintain:() => maintainEuropeRetention({state:f.state,storage,lease,readPinnedGenerations:async () => pins,
      collectGeneration:args => collectEuropeGeneration({...args,storage,host,onProgress:options.onProgress})})};
}

test('generation cleanup uses at most four workers and drains ordinary objects before any final marker',{timeout:20_000},async t => {
  const x = await fixture({ordinary:9,sourceRows:4}),gate = deferred(),ready = deferred();
  const ordinary = x.rows.filter(row => !x.markers.includes(row.key)); let ordinaryStarted = 0;
  t.after(() => gate.resolve());
  const accepted = Buffer.from(x.f.bytes('accepted')),intent = Buffer.from(x.f.bytes('intent'));
  x.hooks.beforeRemove = async key => {
    if (x.markers.includes(key)) {
      assert.ok(ordinary.every(row => !x.f.objects.has(row.key)));
      assert.equal(x.events.filter(event => event.op === 'remove_finished' && !x.markers.includes(event.key)).length,ordinary.length);
    } else { if (++ordinaryStarted === 4) ready.resolve(); await gate.promise; await turn(); }
  };
  const running = collectEuropeGeneration(x.options);
  await ready.promise;
  assert.equal(x.concurrency().active,4); assert.equal(x.events.filter(event => event.op === 'remove_started').length,4);
  assert.ok(x.markers.every(key => x.f.objects.has(key)));
  gate.resolve(); const result = await running;
  assert.equal(result.completed,true); assert.equal(result.deletedObjects,x.rows.length);
  assert.equal(result.processedObjects,x.rows.length); assert.equal(x.concurrency().maximum,4); assert.equal(x.concurrency().active,0);
  assert.deepEqual(x.events.filter(event => event.op === 'host').map(event => event.operation),['observe','retire']);
  assert.deepEqual(x.f.bytes('accepted'),accepted); assert.deepEqual(x.f.bytes('intent'),intent); x.f.assertForeign();
});

test('an unknown delete acknowledgement drains in-flight reads and leaves final markers, queue and completion untouched',{timeout:20_000},async t => {
  const x = await fixture(),ready = deferred(),lost = deferred(),gates = Array.from({length:4},deferred);
  const first = x.rows.slice(0,4).map(row => row.key); let reads = 0,settled = false;
  const queue = Buffer.from(x.f.bytes(EUROPE_RETENTION_QUEUE));
  t.after(() => gates.forEach(gate => gate.resolve()));
  x.hooks.beforeRead = async key => {
    const index = first.indexOf(key);
    if (index >= 0) { if (++reads === 4) ready.resolve(); await gates[index].promise; }
  };
  x.hooks.afterRemove = async key => { if (key === first[0]) { lost.resolve(); throw Error('synthetic_unknown_delete_ack'); } };
  const running = x.maintain().then(result => { settled = true; return result; });
  await ready.promise; gates[0].resolve(); await lost.promise; await turn();
  assert.equal(settled,false); assert.deepEqual(x.events.filter(event => event.op === 'read_started').map(event => event.key),first);
  assert.ok(x.markers.every(key => x.f.objects.has(key)));
  gates.slice(1).forEach(gate => gate.resolve()); const result = await running;
  assert.equal(result.completed,false); assert.equal(result.pending,1); assert.equal(x.concurrency().active,0);
  assert.deepEqual(x.events.filter(event => event.op === 'remove_started').map(event => event.key),[first[0]]);
  assert.equal(x.events.filter(event => event.op === 'read_finished').length,4);
  assert.ok(x.markers.every(key => x.f.objects.has(key))); assert.deepEqual(x.f.bytes(EUROPE_RETENTION_QUEUE),queue);
  assert.equal([...x.f.objects.keys()].some(key => key.startsWith(EUROPE_STATE_ROOT+'gc/completions/')),false);
});

test('source protected at the initial observation is omitted for the whole pass even when that protection disappears',async () => {
  const x = await fixture({ordinary:3,sourceRows:12,shared:true});
  const retained = new Map(x.rows.filter(row => row.key.startsWith(x.sourceRoot)).map(row => [row.key,Buffer.from(x.f.objects.get(row.key).data)]));
  x.hooks.afterRetire = () => x.f.put('accepted',{...x.published.accepted.value,revision:x.published.accepted.value.revision+1,
    current:europeTestReference(103)});
  const result = await collectEuropeGeneration(x.options);
  assert.equal(result.completed,true); assert.equal(result.deletedObjects,4); assert.equal(result.scheduledObjects,4);
  assert.equal(result.protectedSourceObjectsSkipped,retained.size);
  assert.equal(x.events.some(event => event.key?.startsWith(x.sourceRoot)),false);
  for (const [key,bytes] of retained) assert.deepEqual(x.f.objects.get(key)?.data,bytes);
  assert.equal(x.progress[0].phase,'europe_retention_plan'); assert.equal(x.progress[0].protectedSourceObjectsSkipped,retained.size);
  assert.doesNotMatch(JSON.stringify(x.progress),/etag|publicationNonce|packed\//); x.f.assertForeign();
});

test('new source protection is respected before a row read and again immediately before removal',async t => {
  for (const timing of ['before_row','after_read']) await t.test(timing,async () => {
    const x = await fixture({ordinary:1,sourceRows:1});
    const protect = () => x.f.put('accepted',{...x.published.accepted.value,revision:x.published.accepted.value.revision+1,
      current:{...x.published.accepted.value.current,sourceRoot:x.sourceRoot}});
    if (timing === 'before_row') x.hooks.afterRetire = protect;
    else x.hooks.afterRead = key => { if (key.startsWith(x.sourceRoot)) protect(); };
    const result = await collectEuropeGeneration(x.options);
    assert.equal(result.completed,true); assert.equal(result.deletedObjects,2); assert.equal(result.protectedSourceObjectsSkipped,2);
    assert.equal(x.events.some(event => event.op === 'remove_started' && event.key.startsWith(x.sourceRoot)),false);
    if (timing === 'before_row') assert.equal(x.events.some(event => event.key?.startsWith(x.sourceRoot)),false);
    assert.ok(x.rows.filter(row => row.key.startsWith(x.sourceRoot)).every(row => x.f.objects.has(row.key)));
  });
});

test('fresh current, rollback, prepared intent, reader pin or expired lease prevents a DELETE after object reads',async t => {
  for (const mode of ['current','rollback','prepared','pin','lease']) await t.test(mode,async () => {
    const x = await fixture({ordinary:4,sourceRows:0}); let changed;
    x.hooks.afterRead = async () => {
      changed ??= (async () => {
        if (mode === 'current' || mode === 'rollback') x.f.put('accepted',{...x.published.accepted.value,
          revision:x.published.accepted.value.revision+1,[mode]:x.reference});
        else if (mode === 'prepared') await x.f.state.reserve({lease:x.lease,previousAccepted:await x.f.state.read('accepted'),
          candidate:x.reference,nonce:'8'.repeat(32)});
        else if (mode === 'pin') x.setPins([x.reference.generationId]);
        else x.f.advance(11*60000);
      })();
      await changed;
    };
    const result = await x.maintain();
    assert.equal(result.completed,false); assert.match(result.errorCode,/protected|lease_expired/);
    assert.deepEqual(result.protection,mode==='lease' ? undefined : {completionPins:false,
      current:mode==='current',rollback:mode==='rollback',prepared:mode==='prepared',reader:mode==='pin'});
    assert.equal(x.events.filter(event => event.op === 'remove_started').length,0);
    assert.ok(x.markers.every(key => x.f.objects.has(key))); assert.equal(result.pending,1); x.f.assertForeign();
  });
});

test('changed object ETag or length refuses removal and leaves the final descriptor',async t => {
  for (const mode of ['etag','length']) await t.test(mode,async () => {
    const x = await fixture({ordinary:1,sourceRows:0}),key = x.rows[0].key,saved = x.f.objects.get(key);
    if (mode === 'etag') saved.etag = '"changed"'; else saved.data = Buffer.concat([saved.data,Buffer.from('changed')]);
    await assert.rejects(() => collectEuropeGeneration(x.options),/europe_gc_object_changed/);
    assert.equal(x.events.filter(event => event.op === 'remove_started').length,0);
    assert.ok(x.markers.every(marker => x.f.objects.has(marker)));
  });
});
