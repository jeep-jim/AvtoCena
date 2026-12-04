import test from 'node:test';
import assert from 'node:assert/strict';
import {createKoreaRetentionPinReader} from '../scripts/catalog-next/korea-retention-entry.mjs';

const deferred = () => {
  let resolve,reject;const promise = new Promise((yes,no) => {resolve = yes;reject = no;});
  return {promise,resolve,reject};
};
const turn = () => new Promise(resolve => setImmediate(resolve));

test('concurrent GC pin checks use separate fresh SSH observations with only one outstanding command',async () => {
  const pending = Array.from({length:4},deferred);let calls = 0,active = 0,peak = 0;
  const readPins = createKoreaRetentionPinReader({async call(method,...args) {
    assert.equal(method,'pins');assert.equal(args.length,0);assert.equal(active,0);
    const index = calls++;active++;peak = Math.max(peak,active);
    try {return await pending[index].promise;} finally {active--;}
  }});
  const all = Promise.all(Array.from({length:4},() => readPins()));
  for (let index = 0; index < 4; index++) {
    await turn();assert.equal(calls,index+1);assert.equal(active,1);
    pending[index].resolve({kind:'korea-reader-pins-v1',generations:['gen_korea_'+(101+index)+'_1']});
  }
  assert.deepEqual(await all,Array.from({length:4},(_,index) => ['gen_korea_'+(101+index)+'_1']));
  assert.equal(calls,4);assert.equal(peak,1);assert.equal(active,0);
});

test('a failed or malformed pin observation rejects queued checks without another SSH command',async t => {
  for (const mode of ['transport','shape']) await t.test(mode,async () => {
    const pending = deferred();let calls = 0;
    const readPins = createKoreaRetentionPinReader({call(method) {assert.equal(method,'pins');calls++;return pending.promise;}});
    const all = Promise.allSettled(Array.from({length:4},() => readPins()));
    await turn();assert.equal(calls,1);
    if (mode === 'transport') pending.reject(Error('korea_ssh_timeout'));
    else pending.resolve({kind:'another-kind',generations:[]});
    const results = await all;
    assert.ok(results.every(row => row.status === 'rejected'));
    assert.ok(results.every(row => row.reason === results[0].reason));
    await assert.rejects(readPins(),mode === 'transport' ? /korea_ssh_timeout/ : /reader_pins/);
    assert.equal(calls,1);
  });
});
