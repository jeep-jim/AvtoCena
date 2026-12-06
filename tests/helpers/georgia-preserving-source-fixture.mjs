import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {parserMarketScope} from '../../scripts/catalog-next/parser-market-scope.mjs';
import {collectAutoPapaQueueProviderSource} from '../../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {captureGeorgiaRetainedMyAuto} from '../../scripts/catalog-next/georgia-retained-provider.mjs';
import {autoPapaHtml} from './georgia-saved-source-fixtures.mjs';
const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)+'\n'),at='2026-12-06T06:00:00.000Z',old='2026-10-15T00:00:00.000Z';
export function preservingMemory(root){const objects=new Map();return {objects,root,assertPrivateBucket:async()=>({verified:true}),read:async key=>objects.get(key)??null,
 create:async(key,bytes,condition)=>{parserMarketScope('georgia').key(key);assert.ok(key.startsWith(root));assert.deepEqual(condition,{ifNoneMatch:'*'});
  assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};}
export async function preservingFixture({retained=true,unknownDate=false,publicManifest=true,observedAt=at,
 autoOwner={runId:'101',attempt:'1',revision:'a'.repeat(40)},owner={runId:'102',attempt:'1',revision:'b'.repeat(40)}}={}){
 const provider=preservingMemory(parserProviderSourceRoot('georgia',autoOwner,AUTO));let requests=0;
 const saved=await collectAutoPapaQueueProviderSource({identity:autoOwner,storage:provider,assertAuthority:async()=>true,now:()=>observedAt,
  request:async()=>{requests++;return new Response(autoPapaHtml({last:1}),{headers:{'content-type':'text/html'}});},pause:async()=>{}});
 const original={id:hash(MY+':123456').slice(0,24),sourceId:MY,sourceOfferId:'123456',market:'georgia',offerType:'fixed',
  make:'Toyota',model:'RAV4',year:2018,sourcePrice:19000,sourceCurrency:'USD',totalRub:2198000,status:'active',firstSeenAt:old,updatedAt:old,
  images:[{id:'retained',url:'https://myauto.ge/old-image.jpg'}],operational:unknownDate?{}:{savedSourceObservedAt:old}};
 const legacy=new Map([['catalog/internal/manifest.json',{updatedAt:old,sources:{[MY]:{count:retained?1:0,
  chunks:retained?['catalog/internal/offers/'+MY+'/old.json']:[],updatedAt:old}}}],
  ['catalog/internal/offers/'+MY+'/old.json',[original]],
  ['catalog/generations/gen_old/offers/georgia/chunk-0001.json',retained?[original]:[]]]);
 if(publicManifest)legacy.set('catalog/manifest.json',{version:2,generationId:'gen_old',updatedAt:old,
  markets:{georgia:{count:retained?1:0,chunks:['chunk-0001'],updatedAt:old}}});
 const baseline=await captureGeorgiaRetainedMyAuto({now:()=>observedAt,storage:{assertPrivateBucket:async()=>({verified:true}),read:async key=>{
  if(!legacy.has(key))return null;const bytes=json(legacy.get(key));return {bytes,etag:'"'+hash(bytes)+'"'};}}});
 const storage=preservingMemory(parserSourceRoot('georgia',owner)),reference={sourceId:AUTO,identity:autoOwner,sourceRoot:provider.root,collectionSha256:saved.collection.sha256};
 const args={identity:owner,storage,autoPapaReference:reference,openProviderStorage:async ref=>{assert.deepEqual(ref,reference);return provider;},
  retainedCapture:baseline,assertAuthority:async()=>true,now:()=>observedAt};
 return {args,owner,provider,saved,storage,reference,baseline,original,requests:()=>requests};
}
export const preservingFixtureDate=at,retainedFixtureDate=old;
export const preservingOpenArgs=(f,source)=>({identity:f.owner,storage:f.storage,expectedCollectionSha256:source.collection.sha256,openProviderStorage:f.args.openProviderStorage});
