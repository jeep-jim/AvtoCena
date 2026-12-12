import test from 'node:test';
import assert from 'node:assert/strict';
import {EUROPE_GC_WORKERS,runEuropeGcWorkPool} from '../scripts/catalog-next/europe-gc-work-pool.mjs';

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return {promise,resolve}; };
const turn = () => new Promise(resolve => setImmediate(resolve));

test('GC work pool admits at most four concurrent tasks and runs each admitted item once',{timeout:20_000},async t => {
  const gate = deferred(),started = [],finished = []; let active = 0,maximum = 0;
  t.after(() => gate.resolve());
  const running = runEuropeGcWorkPool(Array.from({length:13},(_,i) => i),async (item,{assertActive}) => {
    active++; maximum = Math.max(maximum,active); started.push(item);
    try { await gate.promise; await turn(); assertActive(); finished.push(item); }
    finally { active--; }
  });
  await turn();
  assert.equal(EUROPE_GC_WORKERS,4); assert.equal(active,4); assert.deepEqual(started,[0,1,2,3]);
  gate.resolve(); await running;
  assert.equal(maximum,4); assert.equal(active,0);
  assert.deepEqual([...finished].sort((a,b) => a-b),Array.from({length:13},(_,i) => i));
  assert.equal(new Set(started).size,13);
});

test('first failure stops admission and guarded deletes, drains every started task, then preserves that failure',{timeout:20_000},async t => {
  const first = deferred(),others = deferred(),ready = deferred(),started = [],drained = [],destructive = [];
  const failure = Error('first_delete_outcome_unknown'); let settled = false,error,active = 0;
  t.after(() => { first.resolve(); others.resolve(); });
  const running = runEuropeGcWorkPool(Array.from({length:12},(_,i) => i),async (item,{assertActive}) => {
    active++; started.push(item); if (started.length === 4) ready.resolve();
    try {
      if (item === 0) { await first.promise; throw failure; }
      await others.promise;
      if (item === 2) throw Error('later_failure_must_not_replace_first');
      assertActive(); destructive.push(item);
    } finally { active--; drained.push(item); }
  }).then(() => { settled = true; },caught => { settled = true; error = caught; });
  await ready.promise; first.resolve(); await turn();
  assert.equal(settled,false); assert.equal(active,3); assert.deepEqual(started,[0,1,2,3]);
  others.resolve(); await running;
  assert.equal(error,failure); assert.equal(active,0); assert.deepEqual(destructive,[]);
  assert.deepEqual([...drained].sort(),[0,1,2,3]); assert.deepEqual(started,[0,1,2,3]);
});

test('a known nested-read failure latches immediately while the failing worker still drains its other read',{timeout:20_000},async t => {
  const ready = deferred(),trigger = deferred(),observed = deferred(),others = deferred(),drain = deferred();
  const started = [],destructive = [],failure = Error('nested_observation_failed'); let settled = false,error,active = 0;
  t.after(() => { trigger.resolve(); others.resolve(); drain.resolve(); });
  const running = runEuropeGcWorkPool(Array.from({length:9},(_,i) => i),async (item,{assertActive,fail}) => {
    active++; started.push(item); if (started.length === 4) ready.resolve();
    try {
      if (item === 0) { await trigger.promise; fail(failure); observed.resolve(); await drain.promise; return; }
      await others.promise; assertActive(); destructive.push(item);
    } finally { active--; }
  }).then(() => { settled = true; },caught => { settled = true; error = caught; });
  await ready.promise; trigger.resolve(); await observed.promise; others.resolve(); await turn();
  assert.equal(settled,false); assert.equal(active,1); assert.deepEqual(started,[0,1,2,3]); assert.deepEqual(destructive,[]);
  drain.resolve(); await running; assert.equal(error,failure); assert.equal(active,0); assert.deepEqual(started,[0,1,2,3]);
});
