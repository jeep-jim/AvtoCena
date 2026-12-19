import {createHash,randomUUID} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {openAutoPapaProviderSource} from './georgia-autopapa-provider-source.mjs';
import {openGeorgiaNormalizedSource,georgiaStableOfferId} from './georgia-normalized-source-v2.mjs';
import {createAndVerifyGeorgiaSourceImmutable} from './georgia-source-immutable-write.mjs';
import {captureGeorgiaRetainedMyAuto} from './georgia-retained-provider.mjs';
import {GEORGIA_PRESERVING_KIND,GEORGIA_PRESERVING_IDS,georgiaProviderPreservingDescriptor,preservingBaselineFromSummary}
 from './georgia-provider-preserving-schema.mjs';

const [AUTO,MY]=GEORGIA_PRESERVING_IDS,SHA=/^[a-f0-9]{64}$/;
const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const digest=value=>hash(JSON.stringify(value)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_preserving_'+code);};
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const pin=(key,bytes)=>({key,bytes:bytes.length,sha256:hash(bytes)});
const providerRef=(value)=>{
 need(exact(value,['sourceId','identity','sourceRoot','collectionSha256'])&&value.sourceId===AUTO&&SHA.test(value.collectionSha256??'')
  &&value.sourceRoot===parserProviderSourceRoot('georgia',value.identity,AUTO),'provider_reference');return structuredClone(value);
};
function context(identity,storage){const root=parserSourceRoot('georgia',identity);need(storage?.root===root
 &&typeof storage.read==='function'&&typeof storage.assertPrivateBucket==='function','storage');return {identity,root,storage};}
async function stored(ctx,p){need(exact(p,['key','bytes','sha256'])&&typeof p.key==='string'&&p.key.startsWith(ctx.root)
 &&natural(p.bytes)&&p.bytes>0&&p.bytes<=64*1024**2&&SHA.test(p.sha256??''),'object_pin');
 const bytes=await ctx.storage.read(p.key);need(bytes instanceof Uint8Array&&bytes.length===p.bytes&&hash(bytes)===p.sha256,'object_changed');return Buffer.from(bytes);}
function decode(bytes){let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_preserving_json');}
 need(json(value).equals(Buffer.from(bytes)),'canonical_json');return value;}
async function put(ctx,key,bytes,assertAuthority){const result=await createAndVerifyGeorgiaSourceImmutable({identity:ctx.identity,storage:ctx.storage,key,
 bytes:Buffer.from(bytes),assertAuthority});need(result?.data instanceof Uint8Array&&Buffer.from(result.data).equals(bytes),'readback');return pin(key,bytes);}
async function freshProvider(reference,openProviderStorage,openProvider=openAutoPapaProviderSource){
 const ref=providerRef(reference),storage=await openProviderStorage(ref);need(storage?.root===ref.sourceRoot,'provider_storage');
 const observed=new Map(),saved=await openProvider({identity:ref.identity,expectedCollectionSha256:ref.collectionSha256,storage:{root:storage.root,
  assertPrivateBucket:(...args)=>storage.assertPrivateBucket(...args),read:async(key,...args)=>{
   need(typeof key==='string'&&key.startsWith(ref.sourceRoot),'provider_key');const bytes=await storage.read(key,...args);
   need(bytes instanceof Uint8Array,'provider_object');const value=pin(key,bytes),old=observed.get(key);
   need(!old||same(old,value),'provider_changed');observed.set(key,value);return bytes;}}});
 need(saved?.market==='georgia'&&same(saved.identity,ref.identity)&&saved.sourceRoot===ref.sourceRoot
  &&saved.collection?.sha256===ref.collectionSha256&&saved.captureComplete===true&&saved.marketCoverageComplete===false
  &&saved.providers?.[0]?.sourceId===AUTO&&saved.providers[0].status==='captured_complete'
  &&saved.providers?.[1]?.status==='not_collected'&&Array.isArray(saved.canonicalSourceIds)
  &&saved.canonicalSourceIds.length===saved.sourceCount&&new Set(saved.canonicalSourceIds).size===saved.sourceCount,'fresh_capture');
 const provider={...structuredClone(saved.providers[0]),sourceStartedAt:saved.sourceStartedAt,sourceObservedAt:saved.sourceObservedAt,
  sourceFinishedAt:saved.sourceFinishedAt,providerReference:ref};
 const inventory=[...observed.values()].sort((a,b)=>a.key.localeCompare(b.key));
 need(observed.has(ref.sourceRoot+'invocation.json')&&observed.has(ref.sourceRoot+'collection.json')
  &&inventory.length===2+2*provider.paginationProof.requestCount,'provider_inventory');
 return {ref,storage,saved,provider,inventory};
}
function header(identity,root,collection,collectionPin){
 const fresh=collection.freshProvider,baseline=collection.retainedBaseline,baselineSha=digest(baseline);
 const retained={sourceId:MY,status:'retained_previous',sourceCount:baseline.rowCount,rawRows:null,pageCount:null,paginationProof:null,
  sourceObservedAt:baseline.sourceObservedAt,snapshotUpdatedAt:baseline.snapshotUpdatedAt,baselineSha256:baselineSha};
 const source={version:2,kind:GEORGIA_PRESERVING_KIND,market:'georgia',sourceRoot:root,sourceIdentity:structuredClone(identity),
  collection:collectionPin,sourceCollectionSha:collectionPin.sha256,sourceStartedAt:fresh.sourceStartedAt,
  sourceObservedAt:fresh.sourceObservedAt,sourceFinishedAt:fresh.sourceFinishedAt,
  sourceCount:fresh.sourceCount+baseline.rowCount,totalPageCount:fresh.pageCount,assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,
  requiredSourceIds:[...GEORGIA_PRESERVING_IDS],freshSourceIds:[AUTO],providerReferences:[structuredClone(collection.autoPapaReference)],
  providers:[structuredClone(fresh),retained],retainedBaseline:structuredClone(baseline),paginationProof:{version:2,
   kind:'georgia-provider-preserving-proof-v2',freshProviderProofSha256:digest(fresh.paginationProof),retainedBaselineSha256:baselineSha,
   sourceCount:fresh.sourceCount+baseline.rowCount},publicationAuthority:false,withdrawalAuthority:false};
 return georgiaProviderPreservingDescriptor(source);
}

/** Fresh AutoPapa is complete in its own scope. The unavailable provider is an
 * exact copy of its verified published baseline, never fabricated raw traffic,
 * a newly complete MyAuto source, or a deletion/withdrawal claim. */
export async function assembleGeorgiaProviderPreservingSource({identity,storage,autoPapaReference,openProviderStorage,
 retainedCapture,assertAuthority,openProvider=openAutoPapaProviderSource,now=()=>new Date().toISOString()}={}){
 const ctx=context(identity,storage),reference=providerRef(autoPapaReference);
 need(typeof assertAuthority==='function'&&typeof openProviderStorage==='function'&&typeof storage.create==='function','capability');
 const guard=async()=>need(await assertAuthority()!==false,'authority');
 await guard();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');need(await storage.read(ctx.root+'invocation.json')===null,'aggregate_exists');
 const baseline=preservingBaselineFromSummary(retainedCapture?.summary);
 need(Array.isArray(retainedCapture.retainedRows)&&digest(retainedCapture.retainedRows)===baseline.retainedRowsSha256
  &&retainedCapture.retainedRows.length===baseline.rowCount&&Array.isArray(retainedCapture.objects)
  &&retainedCapture.objects.length===baseline.objectCount,'retained_capture');
 const startedAt=now();need(iso(startedAt)&&startedAt>=baseline.verifiedAt,'clock');
 const invocation={version:2,kind:'georgia-provider-preserving-invocation-v2',identity:structuredClone(identity),
  autoPapaReference:reference,retainedBaselineSha256:digest(baseline),startedAt,captureNonce:randomUUID()};
 const invocationPin=await put(ctx,ctx.root+'invocation.json',json(invocation),guard);
 const objects=[];
 for(const [index,original]of retainedCapture.objects.entries()){
  need(typeof original.key==='string'&&original.bytes instanceof Uint8Array&&original.bytes.length>0
   &&hash(original.bytes)===original.sha256&&typeof original.etag==='string','retained_object');
  const raw=await put(ctx,ctx.root+'raw/retained-myauto/'+(index+1)+'.bin',original.bytes,guard);
  const receipt={version:1,kind:'georgia-retained-baseline-object-v1',sourceId:MY,originalKey:original.key,
   originalEtag:original.etag,originalObservedAt:baseline.verifiedAt,raw};
  const receiptPin=await put(ctx,ctx.root+'response-receipts/retained-myauto/'+(index+1)+'.json',json(receipt),guard);
  objects.push({originalKey:original.key,raw,receipt:receiptPin});
 }
 const fresh=await freshProvider(reference,openProviderStorage,openProvider);await fresh.saved.pages.return?.();await guard();
 const assembledAt=now();need(iso(assembledAt)&&assembledAt>=startedAt&&assembledAt>=fresh.provider.sourceFinishedAt,'clock');
 const collection={version:2,kind:'georgia-provider-preserving-collection-v2',market:'georgia',identity:structuredClone(identity),
  invocation:invocationPin,autoPapaReference:reference,freshProvider:fresh.provider,providerInventory:fresh.inventory,
  retainedBaseline:baseline,baselineSummary:structuredClone(retainedCapture.summary),retainedObjects:objects,assembledAt,
  assemblyComplete:true,marketCoverageComplete:false,publicationAuthority:false,withdrawalAuthority:false};
 const collectionPin=await put(ctx,ctx.root+'collection.json',json(collection),guard);
 const reopened=await openGeorgiaProviderPreservingContext({identity,storage,expectedCollectionSha256:collectionPin.sha256,openProviderStorage,openProvider});
 need(same(reopened.source,header(identity,ctx.root,collection,collectionPin)),'complete_replay');
 await reopened.fresh.saved.pages.return?.();await guard();return reopened.source;
}

async function openGeorgiaProviderPreservingContext({identity,storage,expectedCollectionSha256,openProviderStorage,openProvider=openAutoPapaProviderSource,baselineOnly=false}={}){
 const ctx=context(identity,storage);need(SHA.test(expectedCollectionSha256??'')&&(baselineOnly||typeof openProviderStorage==='function'),'source_reference');
 need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');const bytes=await storage.read(ctx.root+'collection.json');
 need(bytes instanceof Uint8Array&&hash(bytes)===expectedCollectionSha256,'collection_hash');const collectionPin=pin(ctx.root+'collection.json',bytes),c=decode(bytes);
 need(exact(c,['version','kind','market','identity','invocation','autoPapaReference','freshProvider','providerInventory','retainedBaseline',
  'baselineSummary','retainedObjects','assembledAt','assemblyComplete','marketCoverageComplete','publicationAuthority','withdrawalAuthority'])
  &&c.version===2&&c.kind==='georgia-provider-preserving-collection-v2'&&c.market==='georgia'&&same(c.identity,identity)
  &&c.assemblyComplete===true&&c.marketCoverageComplete===false&&c.publicationAuthority===false&&c.withdrawalAuthority===false
  &&iso(c.assembledAt)&&Array.isArray(c.retainedObjects),'collection');
 need(c.invocation.key===ctx.root+'invocation.json','invocation_pin');const invocation=decode(await stored(ctx,c.invocation));
 need(exact(invocation,['version','kind','identity','autoPapaReference','retainedBaselineSha256','startedAt','captureNonce'])
  &&invocation.version===2&&invocation.kind==='georgia-provider-preserving-invocation-v2'&&same(invocation.identity,identity)
  &&same(invocation.autoPapaReference,c.autoPapaReference)&&invocation.retainedBaselineSha256===digest(c.retainedBaseline)
  &&iso(invocation.startedAt)&&invocation.startedAt<=c.assembledAt&&/^[a-f0-9-]{36}$/.test(invocation.captureNonce??''),'invocation');
 const original=new Map(),sourceObjects=[c.invocation,collectionPin];
 for(const [index,spec]of c.retainedObjects.entries()){
  need(exact(spec,['originalKey','raw','receipt'])&&typeof spec.originalKey==='string'&&!original.has(spec.originalKey)
   &&spec.raw.key===ctx.root+'raw/retained-myauto/'+(index+1)+'.bin'
   &&spec.receipt.key===ctx.root+'response-receipts/retained-myauto/'+(index+1)+'.json','retained_pin');
  const receipt=decode(await stored(ctx,spec.receipt));
  need(exact(receipt,['version','kind','sourceId','originalKey','originalEtag','originalObservedAt','raw'])&&receipt.version===1
   &&receipt.kind==='georgia-retained-baseline-object-v1'&&receipt.sourceId===MY&&receipt.originalKey===spec.originalKey
   &&typeof receipt.originalEtag==='string'&&receipt.originalObservedAt===c.retainedBaseline.verifiedAt&&same(receipt.raw,spec.raw),'retained_receipt');
  const raw=await stored(ctx,spec.raw);original.set(spec.originalKey,{key:spec.originalKey,bytes:raw,etag:receipt.originalEtag,sha256:hash(raw),spec});
  sourceObjects.push(spec.raw,spec.receipt);
 }
 const baseline=await captureGeorgiaRetainedMyAuto({now:()=>c.retainedBaseline.verifiedAt,storage:{
  assertPrivateBucket:()=>storage.assertPrivateBucket(),read:async key=>{
   const row=original.get(key);if(!row){need(['catalog/internal/manifest.json','catalog/manifest.json'].includes(key),'retained_unrecorded');return null;}
   return {bytes:await stored(ctx,row.spec.raw),etag:row.etag};}}});
 need(same(baseline.summary,c.baselineSummary)&&same(preservingBaselineFromSummary(baseline.summary),c.retainedBaseline)
  &&baseline.objects.length===original.size&&baseline.objects.every(row=>original.has(row.key)),'retained_replay');
 // An accepted collection hash binds this already published baseline. A later
 // source update copies only those archived baseline objects; it does not need
 // to reopen old fresh-provider traffic to prove the retained row bytes again.
 if(baselineOnly)return {source:header(identity,ctx.root,c,collectionPin),retained:baseline,sourceObjects,providerInventory:c.providerInventory};
 const fresh=await freshProvider(c.autoPapaReference,openProviderStorage,openProvider);
 need(same(fresh.provider,c.freshProvider)&&same(fresh.inventory,c.providerInventory)&&c.assembledAt>=fresh.provider.sourceFinishedAt,'fresh_replay');
 return {source:header(identity,ctx.root,c,collectionPin),fresh,retained:baseline,sourceObjects};
}
export async function openGeorgiaProviderPreservingSource(args){const opened=await openGeorgiaProviderPreservingContext(args);
 await opened.fresh.saved.pages.return?.();return opened.source;}
export async function openGeorgiaProviderPreservingBaseline(args){const opened=await openGeorgiaProviderPreservingContext({...args,baselineOnly:true});
 return opened.retained;}
export async function enumerateGeorgiaProviderPreservingObjects(args){const opened=await openGeorgiaProviderPreservingContext(args);
 await opened.fresh.saved.pages.return?.();
 // Only expose the validated AutoPapa IDs locally, never in the inventory report.
 args.onVerifiedAutoPapaIds?.(Object.freeze([...opened.fresh.saved.canonicalSourceIds]));
 return {version:2,kind:'georgia-provider-preserving-inventory-v2',
  identity:structuredClone(args.identity),sourceRoot:opened.source.sourceRoot,collectionSha256:opened.source.collection.sha256,
  sourceDescriptorSha256:digest(opened.source),
  sourceCount:opened.source.sourceCount,sourceObservedAt:opened.source.sourceObservedAt,assemblyComplete:true,captureComplete:false,
  marketCoverageComplete:false,providerReferences:opened.source.providerReferences,objects:[...opened.sourceObjects,...opened.fresh.inventory],
  objectCount:opened.sourceObjects.length+opened.fresh.inventory.length,deletionAuthority:false};}

/** Retirement alone verifies the accepted aggregate's OWN immutable bytes.
 * The caller binds both the collection and exact generation SOURCE descriptor.
 * External provider data is not deletion inventory and may already be retired;
 * this projection never supplies a complete source/preparation verification. */
export async function enumerateGeorgiaProviderPreservingOwnedRetirementObjects({identity,storage,expectedCollectionSha256,
 expectedSourceDescriptorSha256}={}){
 need(SHA.test(expectedSourceDescriptorSha256??''),'retirement_descriptor_pin');
 const opened=await openGeorgiaProviderPreservingContext({identity,storage,expectedCollectionSha256,baselineOnly:true});
 need(digest(opened.source)===expectedSourceDescriptorSha256
  &&opened.sourceObjects.every(row=>row.key.startsWith(opened.source.sourceRoot)),'retirement_descriptor');
 const reference=opened.source.providerReferences[0],owned=reference.sourceRoot.startsWith(opened.source.sourceRoot);
 let objects=opened.sourceObjects;
 if(owned){
  need(same(reference.identity,identity)&&reference.sourceRoot===parserProviderSourceRoot('georgia',identity,AUTO),'retirement_owned_provider');
  // Ordinary preserving cycles capture their fresh provider below this own
  // source root. Replay that subtree fully and include every genuine object;
  // only a proven EXTERNAL archive may be absent during this retirement.
  const fresh=await freshProvider(reference,async ref=>({root:ref.sourceRoot,
   assertPrivateBucket:(...args)=>storage.assertPrivateBucket(...args),read:async(key,...args)=>{
    need(typeof key==='string'&&key.startsWith(ref.sourceRoot),'retirement_owned_provider_key');return storage.read(key,...args);
   }}));
  try{
   need(same(fresh.provider,opened.source.providers[0])&&same(fresh.inventory,opened.providerInventory),'retirement_owned_provider_replay');
   objects=[...objects,...fresh.inventory];
  }finally{await fresh.saved.pages.return?.();}
 }
 return {version:1,kind:'georgia-provider-preserving-owned-retirement-inventory-v1',
  identity:structuredClone(identity),sourceRoot:opened.source.sourceRoot,collectionSha256:opened.source.collection.sha256,
  sourceDescriptorSha256:expectedSourceDescriptorSha256,sourceCount:opened.source.sourceCount,sourceObservedAt:opened.source.sourceObservedAt,
  assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,providerReferences:opened.source.providerReferences,
  objects,objectCount:objects.length,ownedObjectsOnly:true,ownedProviderReplay:owned,externalProviderReplay:false,deletionAuthority:false};
}

export async function openGeorgiaProviderPreservingPreparationSource(args){
 const opened=await openGeorgiaProviderPreservingContext(args),ids=[...opened.fresh.saved.canonicalSourceIds.map(id=>georgiaStableOfferId(AUTO,id)),
  ...opened.retained.retainedRows.map(row=>row.id)];need(ids.length===opened.source.sourceCount&&new Set(ids).size===ids.length,'source_ids');
 let consumed=false;
 return {source:opened.source,sourceOfferIds:ids,async normalize(baseline){
  need(!consumed,'normalization_consumed');consumed=true;
  const fresh=await openGeorgiaNormalizedSource({identity:opened.fresh.ref.identity,storage:opened.fresh.storage,
   expectedCollectionSha256:opened.fresh.ref.collectionSha256,baseline,openSource:async()=>opened.fresh.saved});
  let completion=null;
  const rows=async function*(){
   for await(const row of fresh.rows)yield {...row,rawRef:{...row.rawRef,collectionSha256:opened.source.collection.sha256,
    providerCollectionSha256:opened.fresh.ref.collectionSha256,providerIdentity:structuredClone(opened.fresh.ref.identity),providerSourceRoot:opened.fresh.ref.sourceRoot}};
   const counts=fresh.getCompletion(),providers={...counts.providers};let priceKnown=0,unpriced=0,unknownYear=0,before2015=0,needsSpecs=0;
   for(const [index,offer]of opened.retained.retainedRows.entries()){
    const known=typeof offer.sourcePrice==='number'&&Number.isFinite(offer.sourcePrice)&&offer.sourcePrice>0&&typeof offer.sourceCurrency==='string';
    const unknown=!Number.isSafeInteger(offer.year),old=!unknown&&offer.year<2015,needs=unknown||!offer.make||!offer.model;
    priceKnown+=Number(known);unpriced+=Number(!known);unknownYear+=Number(unknown);before2015+=Number(old);needsSpecs+=Number(Boolean(needs));providers[MY]++;
    yield {id:offer.id,sourceId:MY,sourceOfferId:offer.sourceOfferId,offer:structuredClone(offer),disposition:known?'source_price_known':'unpriced',
     sourcePriceKnown:known,needsSpecs:Boolean(needs),reasons:['retained_previous_provider'],preservation:{baselineMatched:true,fields:['entire_published_row'],identityConflicts:[]},
     rawRef:{kind:'georgia-retained-published-row-v1',collectionSha256:opened.source.collection.sha256,sourceId:MY,rowIndex:index,
      retainedRowsSha256:opened.source.retainedBaseline.retainedRowsSha256,baselineSha256:opened.source.providers[1].baselineSha256,
      observedAt:opened.source.retainedBaseline.sourceObservedAt,snapshotUpdatedAt:opened.source.retainedBaseline.snapshotUpdatedAt}};
   }
   completion={version:2,kind:'georgia-provider-preserving-normalization-v2',normalizationComplete:true,
    collectionSha256:opened.source.collection.sha256,baselineSha256:counts.baselineSha256,rows:counts.rows+opened.retained.retainedRows.length,
    sourcePriceKnown:counts.sourcePriceKnown+priceKnown,unpriced:counts.unpriced+unpriced,needsSpecs:counts.needsSpecs+needsSpecs,
    unknownYear:counts.unknownYear+unknownYear,before2015:counts.before2015+before2015,baselineMatched:counts.baselineMatched+opened.retained.retainedRows.length,
    providers,retainedRows:opened.retained.retainedRows.length,marketCoverageComplete:false,publicationAuthority:false,withdrawalAuthority:false};
   need(completion.rows===opened.source.sourceCount&&completion.providers[MY]===opened.source.retainedBaseline.rowCount,'normalization_reconciliation');
  };
  return {...opened.source,baseline:fresh.baseline,rows:rows(),getCompletion(){need(completion!==null,'normalization_not_exhausted');return completion;}};
 }};
}
