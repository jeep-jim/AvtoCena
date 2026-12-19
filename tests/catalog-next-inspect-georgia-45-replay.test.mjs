import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGET,OPERATION} from '../scripts/catalog-next/inspect-georgia-source-checkpoint.mjs';
import {allowedKey,readFence,fresh,checkReceipt,inspect} from '../scripts/catalog-next/inspect-georgia-45-replay.mjs';
const root='catalog/market-rebuild/v1/georgia/runs/50406916203/1/source/',auto=root+'providers/autopapa_georgia_open/';
const bucket='https://s3.regru.cloud/avtocena-staging-8120751',prefix=bucket+'/migration-staging/full-20261011/';
test('only the captured provider in cycle 45 and the original retained MyAuto keys are readable',()=>{
 assert.deepEqual(TARGET,{runId:'50406916203',attempt:'1',revision:'9310d057f623bd12db2f6a171424ef32a384fffc'});
 assert.equal(OPERATION,'inspect-georgia-45-replay-50406916203');
 for(const base of [root,auto])for(const file of ['collection.json','invocation.json'])assert.ok(allowedKey(base+file));
 for(const n of [1,244,245,247,248,1465,1466]){
  assert.ok(allowedKey(auto+'raw/autopapa-list/'+n+'.bin'));
  assert.ok(allowedKey(auto+'response-receipts/autopapa-list/'+n+'.json'));
 }
 assert.ok(allowedKey(root+'raw/retained-myauto/1.bin'));
 for(const name of ['raw/autopapa-list/0.bin','raw/autopapa-list/1467.bin','response-receipts/autopapa-list/2.bin',
  'raw/retained-myauto/1.bin','collection.json?acl=','../collection.json','collection.json\n'])assert.equal(allowedKey(auto+name),false);
 assert.equal(allowedKey(root.replace('50406916203','50369168866')+'collection.json'),false);
});
test('the two stored queue retries do not advance pagination or discard the last two responses',()=>{
 let sequence=0;
 for(let page=1;page<=1464;page++){
  const retry=page===244||page===246;
  if(retry)checkReceipt(++sequence,{sequence,sourcePageNumber:page,attemptNumber:1,response:{httpStatus:503}});
  checkReceipt(++sequence,{sequence,sourcePageNumber:page,attemptNumber:retry?2:1,response:{httpStatus:200}});
 }
 assert.equal(sequence,1466);
 const r={sequence:245,sourcePageNumber:244,attemptNumber:2,response:{httpStatus:200}};
 for(const patch of [{sequence:244},{attemptNumber:1},{sourcePageNumber:245},{response:{httpStatus:503}}])
  assert.throws(()=>checkReceipt(245,{...r,...patch}),/sequence/);
});
test('the 48 hour window starts at the source, never at the replay',()=>{
 const s='2026-12-19T12:44:05.125Z',t=Date.parse(s);
 assert.ok(fresh(s,t+48*3600000-1));assert.equal(fresh(s,t+48*3600000),false);
 assert.equal(fresh(s,t-1),false);assert.equal(fresh('2026-12-19T06:03:54.634Z',t),false);
});
test('all requests share the same read-only fence and deadline, a failed checkpoint stops replay',async()=>{
 let calls=0,time=0;
 const fence=readFence(async(_url,init)=>{assert.equal(init.credentials,'omit');calls++;},()=>time);
 const url=prefix+auto+'collection.json',init={method:'GET',redirect:'error'};
 await fence.fetch(url,init);
 for(const other of [bucket+'?list-type=2',prefix+'accepted.json',url.replace('50406916203','50369168866'),url+'?policy='])
  await assert.rejects(fence.fetch(other,init));
 for(const changes of [{method:'PUT'},{redirect:'follow'},{body:'payload'}])await assert.rejects(fence.fetch(url,{...init,...changes}));
 time=fence.deadlineAt;await assert.rejects(fence.fetch(url,init));assert.equal(calls,1);
 const result=await inspect({environment:{},fetcher:async()=>{calls++;}});
 assert.equal(result.completed,false);assert.equal(result.rawReplayVerified,false);assert.equal(result.phase,'checkpoint');
 assert.equal(result.publicationAuthority,false);assert.equal(calls,1);
});
