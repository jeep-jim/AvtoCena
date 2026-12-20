import test from 'node:test';
import assert from 'node:assert/strict';
import {MobileDeExactAdapter} from '../apps/web/lib/catalog/mobile-de-exact-source';
import {getJsonStorage} from '../apps/web/lib/data';
import {defaultCollectionControls,collectionEnabled} from '../apps/web/lib/catalog/collection-controls-schema';
import {clearCollectionControlsCache} from '../apps/web/lib/catalog/collection-controls';

test('disabled mobile.de refuses initial and continued pagination before any network request',async()=>{
 const original=globalThis.fetch;
 const storage=getJsonStorage(),originalRead=storage.readJsonWithMeta,controls=defaultCollectionControls();
 assert.equal(controls.sources.mobile_de_open,undefined);
  assert.equal(collectionEnabled(controls,'mobile_de_open'),false);
  assert.equal(collectionEnabled({...controls,sources:{...controls.sources,mobile_de_open:{enabled:true}}} as any,'mobile_de_open'),false);
 storage.readJsonWithMeta=async <T>()=>({found:true,value:controls as T,etag:'owner-off-fixture'});
 clearCollectionControlsCache();
 let requests=0;
 globalThis.fetch=async()=>{requests++;throw new Error('unexpected_mobile_de_request');};
 try{
  const adapter=new MobileDeExactAdapter();
  for(const cursor of [null,JSON.stringify({shard:0,page:25}),JSON.stringify({shard:0,page:100}),JSON.stringify({shard:1,page:1})]){
   await assert.rejects(adapter.fetchPage(cursor),{
    name:'CollectionDisabledError',message:'collection_disabled_by_owner:mobile_de_open',
   });
  }
  assert.equal(requests,0);
 }finally{globalThis.fetch=original;storage.readJsonWithMeta=originalRead;clearCollectionControlsCache();}
});
