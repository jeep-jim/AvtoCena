import {readChinaDailyPreparationRevision, retryHealthRead} from '../scripts/catalog-next/retry-health-read.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
for(const code of ['timeout','transport','identity','json','status','other']) test('health read '+code,async()=>{
 const err=Error('china_daily_release_health_'+code), calls=[], delays=[];
 await assert.rejects(retryHealthRead(async sha=>{calls.push(sha);throw err},'expected',async ms=>delays.push(ms)),e=>e===err);
 const transient=['timeout','transport'].includes(code);
 assert.deepEqual(calls,Array(transient?3:1).fill('expected'));
 assert.deepEqual(delays,transient?[1000,2000]:[]);
});
test('recovery requires successful validation for the same version',async()=>{
 let n=0;
 await retryHealthRead(async sha=>{assert.equal(sha,'expected');if(++n===1)throw Error('china_daily_release_health_timeout')},'expected',async()=>{});
 assert.equal(n,2);
});

test('a transport interruption followed by a revision mismatch never retries the mismatch',async()=>{
 const seen=[],waits=[];
 await assert.rejects(retryHealthRead(async sha=>{
   seen.push(sha);
   throw Error('china_daily_release_health_'+(seen.length===1?'transport':'identity'));
 },'retained',async ms=>waits.push(ms)),/health_identity/);
 assert.deepEqual(seen,['retained','retained']);
 assert.deepEqual(waits,[1000]);
});

test('preparation retries the first public read without exposing its exception', async () => {
  const revision = 'a'.repeat(40);
  const calls = [], delays = [];
  const fetcher = async (url, options) => {
    calls.push({url, options});
    if (calls.length === 1) throw TypeError('private-transport-canary');
    return new Response(JSON.stringify({releaseSha: revision}));
  };
  await assert.rejects(readChinaDailyPreparationRevision({fetcher: async () => {
    throw TypeError('private-transport-canary');
  }}), {message: 'china_daily_release_health_transport'});
  const found = await retryHealthRead(() => readChinaDailyPreparationRevision({fetcher}),
    revision, async delay => delays.push(delay));
  assert.equal(found, revision);
  assert.deepEqual(delays, [1000]);
  assert.equal(calls.length, 2);
  for (const {url, options} of calls) {
    assert.equal(url, 'https://avtocena.com/api/health');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('preparation rejects redirects, malformed JSON and an invalid identity without retries', async () => {
  const cases = [
    [() => new Response(null, {status: 302, headers: {location: 'https://example.invalid/'}}), 'status'],
    [() => new Response('{'), 'json'],
    [() => new Response(JSON.stringify({releaseSha: 'wrong'})), 'revision'],
  ];
  for (const [response, reason] of cases) {
    let calls = 0;
    const read = () => readChinaDailyPreparationRevision({fetcher: async () => {
      calls++;
      return response();
    }});
    await assert.rejects(retryHealthRead(read, 'retained', () => assert.fail('semantic errors do not retry')),
      {message: 'china_daily_entry_reader_' + reason});
    assert.equal(calls, 1);
  }
});
