import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareSharedCounts} from '../scripts/catalog-next/japan-shared-links-live.mjs';
const ready={ok:true,total:147,countIncomplete:false},waiting={ok:true,total:null,countIncomplete:true};
const run=async (values,phase='count')=>{
 const seen=[];
 const result=await compareSharedCounts(async url=>{seen.push(url);return values.shift()},'https://avtocena.com/?a=1','https://avtocena.com/?a=2',24,phase,async()=>{});
 assert.equal(values.length,0);assert.ok(seen.every(x=>x.includes('countOnly=1')));return result;
};
test('equivalent responses retain existing semantics',async()=>{
 assert.equal(await run([waiting,waiting]),waiting);
 assert.equal(await run([ready,ready]),ready);
});
test('count completion between two requests requires a fresh equivalent pair',async()=>{
 for(const phase of ['count','multi_count']){
  assert.equal(await run([waiting,ready,ready,ready],phase),ready);
  assert.equal(await run([ready,waiting,waiting,ready,ready,ready],phase),ready);
 }
});
test('no downgrade, conflicting totals, malformed responses or unbounded retries',async()=>{
 for(const pair of [[waiting,ready,waiting,waiting,waiting,waiting],[ready,{...ready,total:148}],[ready,{...ready,total:1}],[null,waiting],[waiting,ready,waiting,ready,waiting,ready],[waiting,ready,{...ready,total:148},{...ready,total:148}]])
  await assert.rejects(run(pair),/japan_shared_links_live_count/);
});
