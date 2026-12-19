import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedKey,readFence,sample,inspect} from '../scripts/catalog-next/inspect-georgia-43-replay.mjs';
const source='catalog/market-rebuild/v1/georgia/runs/50369168866/1/source/';
const auto=source+'providers/autopapa_georgia_open/';
const bucket='https://s3.regru.cloud/avtocena-staging-8120751';
const prefix=bucket+'/migration-staging/full-20261011/';
test('exact run, immutable objects, page bounds and receipt pairing',()=>{
 for(const root of [auto,source])for(const key of ['invocation.json','collection.json'])assert.ok(allowedKey(root+key));
 for(const n of [1,1464]){
  assert.ok(allowedKey(auto+'raw/autopapa-list/'+n+'.bin'));
  assert.ok(allowedKey(auto+'response-receipts/autopapa-list/'+n+'.json'));
 }
 for(const key of ['../collection.json','raw/autopapa-list/1465.bin','raw/autopapa-list/0.bin',
  'raw/autopapa-list/2.json','raw/retained-myauto/1.bin','collection.json\n','collection.json?policy='])
  assert.equal(allowedKey(auto+key),false);
 assert.equal(allowedKey(source.replace('50369168866','50384321263')+'collection.json'),false);
});
test('only bounded private GETs, no redirected or alternate access',async()=>{
 let now=0,calls=0;
 const fence=readFence(async()=>{calls++;},()=>now),url=prefix+auto+'collection.json',init={method:'GET',redirect:'error'};
 for(const u of [bucket+'?acl=',bucket+'?policy=',url+'?acl=',url])await fence.fetch(u,init);
 for(const u of [url+'?list=',url.replace('s3.regru.cloud','example.org'),prefix+'catalog/state'])await assert.rejects(fence.fetch(u,init));
 for(const patch of [{method:'PUT'},{method:'POST'},{body:'x'},{redirect:'follow'}])await assert.rejects(fence.fetch(url,{...init,...patch}));
 now=fence.deadlineAt;await assert.rejects(fence.fetch(url,init));assert.equal(calls,4);
});
test('sample preserves unknown power, omits arbitrary text and image URLs',()=>{
 const row=sample({sourceCurrency:'USD',sourcePrice:16500,images:['private'],fuel:'private',year:2022});
 assert.equal(row.sourcePrice,16500);assert.equal(row.powerHp,null);assert.equal(row.fuel,null);
 assert.equal(row.listingImages,1);assert.equal(JSON.stringify(row).includes('private'),false);
});
test('missing storage authority gives no proof',async()=>{
 const report=await inspect({environment:{},fetcher:()=>assert.fail()});
 assert.equal(report.completed,false);assert.equal(report.rawReplayVerified,false);assert.equal(report.gets,0);
});
