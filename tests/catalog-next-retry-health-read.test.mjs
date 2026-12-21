import {retryHealthRead} from '../scripts/catalog-next/retry-health-read.mjs';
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
