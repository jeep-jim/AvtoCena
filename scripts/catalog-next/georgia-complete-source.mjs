import {createHash,randomUUID} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {openGeorgiaSavedSource,collectGeorgiaSavedSource,GEORGIA_REQUIRED_SOURCE_IDS} from './georgia-saved-source.mjs';
import {openGeorgiaNormalizedSource,georgiaStableOfferId} from './georgia-normalized-source-v2.mjs';
import {collectAutoPapaProviderSource,collectAutoPapaQueueProviderSource,openAutoPapaProviderSource} from './georgia-autopapa-provider-source.mjs';
import {createAndVerifyGeorgiaSourceImmutable} from './georgia-source-immutable-write.mjs';

const IDS=GEORGIA_REQUIRED_SOURCE_IDS,hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)+'\n'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_complete_source_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const SHA=/^[a-f0-9]{64}$/,positive=value=>Number.isSafeInteger(value)&&value>0,natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const frozen=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))frozen(child);}return value;};
const NO_AUTHORITY=Object.freeze({publicationAuthority:false,withdrawalAuthority:false});
const clone=value=>structuredClone(value);
function identityRoot(identity){need(exact(identity,['runId','attempt','revision'])&&identity.revision!=='0'.repeat(40),'identity');return parserSourceRoot('georgia',identity);}
export function validateGeorgiaProviderReference(reference,sourceId=reference?.sourceId){
  need(IDS.includes(sourceId)&&exact(reference,['sourceId','identity','sourceRoot','collectionSha256'])
    &&reference.sourceId===sourceId&&SHA.test(reference.collectionSha256??''),'provider_reference');
  const base=identityRoot(reference.identity),provider=parserProviderSourceRoot('georgia',reference.identity,sourceId);
  need(reference.sourceRoot===base||reference.sourceRoot===provider,'provider_root');return frozen(clone(reference));
}
function referencesAt(values,aggregateRoot){
  need(Array.isArray(values)&&values.length===2,'provider_references');
  const references=values.map((value,index)=>validateGeorgiaProviderReference(value,IDS[index]));
  need(new Set([aggregateRoot,...references.map(reference=>reference.sourceRoot)]).size===3,'provider_roots');return frozen(references);
}
const scope=references=>({version:1,kind:'georgia-complete-own-provider-bindings-v1',requiredSourceIds:[...IDS],providerReferences:references});
function context(identity,storage,signal){
  const root=identityRoot(identity);need(storage?.root===root&&typeof storage.read==='function'&&typeof storage.assertPrivateBucket==='function','storage');
  return {identity:frozen(clone(identity)),root,storage,signal};
}
async function read(ctx,key){need([ctx.root+'invocation.json',ctx.root+'collection.json'].includes(key),'aggregate_key');
  const value=await ctx.storage.read(key);need(value===null||value instanceof Uint8Array,'read_shape');return value===null?null:Buffer.from(value);}
function pinFor(key,bytes){return {key,bytes:bytes.length,sha256:hash(bytes)};}
async function record(ctx,pin,key){
  need(exact(pin,['key','bytes','sha256'])&&pin.key===key&&positive(pin.bytes)&&pin.bytes<=64*1024*1024&&SHA.test(pin.sha256??''),'record_pin');
  const bytes=await read(ctx,key);need(bytes!==null&&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'record_changed');
  let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_complete_source_record_json');}
  need(object(value)&&json(value).equals(bytes),'record_encoding');return value;
}
async function authority(assertAuthority){need(typeof assertAuthority==='function','authority_capability');for(const id of IDS)need(await assertAuthority(id)!==false,'authority');}
async function immutable(ctx,key,bytes,assertAuthority){
  const verified=await createAndVerifyGeorgiaSourceImmutable({identity:ctx.identity,storage:ctx.storage,key,bytes:Buffer.from(bytes),
    assertAuthority:()=>authority(assertAuthority),signal:ctx.signal});
  need(verified?.data instanceof Uint8Array&&Buffer.from(verified.data).equals(bytes),'immutable_readback');return pinFor(key,bytes);
}
async function defaultProviderOpen({sourceId,...args}){
  if(sourceId==='autopapa_georgia_open')return args.storage.root===parserProviderSourceRoot('georgia',args.identity,sourceId)?openAutoPapaProviderSource(args):openGeorgiaSavedSource(args);
  need(sourceId==='myauto_georgia_list','provider_dispatch');
  const {openMyAutoSavedSource}=await import('./georgia-myauto-saved-source.mjs');return openMyAutoSavedSource(args);
}
async function defaultProviderCollect({sourceId,...args}){
  if(sourceId==='autopapa_georgia_open')return args.storage.root===parserProviderSourceRoot('georgia',args.identity,sourceId)?collectAutoPapaProviderSource(args):collectGeorgiaSavedSource(args);
  need(sourceId==='myauto_georgia_list','provider_dispatch');
  const {collectMyAutoSavedSource}=await import('./georgia-myauto-saved-source.mjs');return collectMyAutoSavedSource(args);
}
async function queueProviderCollect({sourceId,...args}){
  if(sourceId==='autopapa_georgia_open'){
    need(args.storage?.root===parserProviderSourceRoot('georgia',args.identity,sourceId),'provider_queue_root');
    return collectAutoPapaQueueProviderSource(args);
  }
  return defaultProviderCollect({sourceId,...args});
}
function providerKey(reference,key){
  need(typeof key==='string'&&key.startsWith(reference.sourceRoot),'provider_key');const tail=key.slice(reference.sourceRoot.length);
  if(['invocation.json','collection.json'].includes(tail))return key;
  const row=/^(raw|response-receipts)\/(autopapa|myauto)-(list|detail)\/([1-9]\d*)\.(bin|json)$/.exec(tail);
  need(row&&row[2]===(reference.sourceId==='autopapa_georgia_open'?'autopapa':'myauto')&&positive(Number(row[4]))
    &&String(Number(row[4]))===row[4]&&(row[1]==='raw'?row[5]==='bin':row[5]==='json'),'provider_key');return key;
}
function validateProvider(saved,reference){
  need(object(saved)&&saved.market==='georgia'&&same(saved.identity,reference.identity)&&saved.sourceRoot===reference.sourceRoot
    &&saved.captureComplete===true&&saved.collection?.key===reference.sourceRoot+'collection.json'
    &&saved.collection.sha256===reference.collectionSha256&&positive(saved.collection.bytes)
    &&iso(saved.sourceStartedAt)&&iso(saved.sourceObservedAt)&&iso(saved.sourceFinishedAt)
    &&saved.sourceStartedAt<=saved.sourceObservedAt&&saved.sourceObservedAt<=saved.sourceFinishedAt
    &&saved.marketCoverageComplete===false&&same(saved.requiredSourceIds,IDS)&&Array.isArray(saved.providers)&&saved.providers.length===2
    &&saved.providers.every((row,index)=>row.sourceId===IDS[index])&&saved.pages&&typeof saved.pages[Symbol.asyncIterator]==='function','provider_capture');
  const matches=saved.providers.filter(row=>row.sourceId===reference.sourceId),selected=matches[0],p=selected?.paginationProof;
  need(matches.length===1&&selected.status==='captured_complete'&&natural(selected.sourceCount)&&natural(selected.rawRows)
    &&positive(selected.pageCount)&&natural(saved.sourceCount)&&saved.sourceCount===selected.sourceCount
    &&p?.version===1&&SHA.test(p.scopeSha256??'')&&p.pageCount===selected.pageCount&&p.rawRows===selected.rawRows
    &&p.uniqueSourceIds===selected.sourceCount&&natural(p.duplicateRows)&&selected.rawRows===selected.sourceCount+p.duplicateRows
    &&p.allCanonicalRowsAccountedFor===true&&p.upstreamAtomicSnapshot===false,'provider_complete');
  // A referenced archive must describe exactly its one captured provider.
  need(saved.providers.every(row=>row.sourceId===reference.sourceId||IDS.includes(row.sourceId)&&row.status==='not_collected'
    &&row.sourceCount===null&&row.pageCount===null&&row.rawRows===null&&row.paginationProof===null),'provider_scope');
  return {...clone(selected),sourceStartedAt:saved.sourceStartedAt,sourceObservedAt:saved.sourceObservedAt,
    sourceFinishedAt:saved.sourceFinishedAt,providerReference:clone(reference)};
}
async function openProviders(references,openProviderStorage,openProviderSource){
  need(typeof openProviderStorage==='function'&&typeof openProviderSource==='function','provider_capabilities');
  const captures=[],providers=[],inventories=[];
  for(const reference of references){
    const original=await openProviderStorage(clone(reference));need(original?.root===reference.sourceRoot
      &&typeof original.read==='function'&&typeof original.assertPrivateBucket==='function','provider_storage');
    const observed=new Map();let sealed=false;
    const storage={root:reference.sourceRoot,assertPrivateBucket:(...args)=>original.assertPrivateBucket(...args),read:async(key,...args)=>{
      providerKey(reference,key);const value=await original.read(key,...args);need(value instanceof Uint8Array,'provider_object');
      const bytes=Buffer.from(value),pin=pinFor(key,bytes),prior=observed.get(key);
      need(prior?same(prior,pin):!sealed,'provider_object_changed');observed.set(key,pin);return bytes;}};
    await storage.assertPrivateBucket();const saved=await openProviderSource({sourceId:reference.sourceId,identity:reference.identity,storage,
      expectedCollectionSha256:reference.collectionSha256});const selected=validateProvider(saved,reference);
    const collection=observed.get(reference.sourceRoot+'collection.json');
    need(collection&&same(collection,saved.collection)&&observed.has(reference.sourceRoot+'invocation.json'),'provider_object_inventory');
    const objects=[...observed.values()].sort((a,b)=>a.key.localeCompare(b.key));
    need(objects.filter(pin=>pin.key.includes('/raw/')).length>=selected.pageCount
      &&objects.filter(pin=>pin.key.includes('/response-receipts/')).length>=selected.pageCount,'provider_object_inventory');
    sealed=true;inventories.push({providerReference:clone(reference),objectCount:objects.length,totalBytes:objects.reduce((sum,pin)=>sum+pin.bytes,0),
      inventorySha256:hash(json(objects)),objects});providers.push(selected);captures.push({reference,storage,saved});
  }
  return {captures,providers,inventories};
}
function totals(providers,references){
  const sourceCount=providers.reduce((sum,row)=>sum+row.sourceCount,0),rawRows=providers.reduce((sum,row)=>sum+row.rawRows,0),totalPageCount=providers.reduce((sum,row)=>sum+row.pageCount,0);
  need(natural(sourceCount)&&natural(rawRows)&&positive(totalPageCount),'source_counts');
  return {sourceStartedAt:providers.map(row=>row.sourceStartedAt).sort()[0],sourceObservedAt:providers.map(row=>row.sourceObservedAt).sort().at(-1),
    sourceFinishedAt:providers.map(row=>row.sourceFinishedAt).sort().at(-1),sourceCount,totalPageCount,
    captureComplete:true,marketCoverageComplete:true,sourceCompleteness:true,requiredSourceIds:[...IDS],providerReferences:references,providers,
    paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:hash(json(scope(references))),rawRows,uniqueSourceIds:sourceCount,providers}};
}
function summary(ctx,collection,pin){
  const {sourceStartedAt,sourceObservedAt,sourceFinishedAt,sourceCount,totalPageCount,captureComplete,marketCoverageComplete,sourceCompleteness,
    requiredSourceIds,providerReferences,providers,paginationProof}=collection;
  return frozen({version:1,kind:'georgia-complete-saved-source-v1',market:'georgia',identity:clone(ctx.identity),sourceRoot:ctx.root,
    sourceStartedAt,sourceObservedAt,sourceFinishedAt,sourceCount,totalPageCount,captureComplete,marketCoverageComplete,sourceCompleteness,
    requiredSourceIds,providerReferences,providers,paginationProof,collection:pin,...NO_AUTHORITY});
}
function metadata(ctx,kind,references){return {version:1,kind,market:'georgia',identity:ctx.identity,scopeSha256:hash(json(scope(references)))};}

/** Seal two already verified, independently captured providers. No request,
 * transport, raw copy, catalog write or accepted-pointer capability exists. */
export async function assembleCompleteGeorgiaSavedSource({identity,storage,references,openProviderStorage,assertAuthority,signal,
  openProviderSource=defaultProviderOpen,now=()=>new Date().toISOString()}={}){
  const ctx=context(identity,storage,signal),refs=referencesAt(references,ctx.root);need(typeof storage.create==='function','create_capability');
  await authority(assertAuthority);await storage.assertPrivateBucket();need(await read(ctx,ctx.root+'invocation.json')===null,'aggregate_exists');
  const startedAt=now();need(iso(startedAt),'clock');const invocation={...metadata(ctx,'georgia-complete-source-invocation-v1',refs),
    scope:scope(refs),startedAt,captureNonce:randomUUID()};const invocationPin=await immutable(ctx,ctx.root+'invocation.json',json(invocation),assertAuthority);
  const opened=await openProviders(refs,openProviderStorage,openProviderSource);await authority(assertAuthority);
  const values=totals(opened.providers,refs),assembledAt=now();need(iso(assembledAt)&&assembledAt>=startedAt&&assembledAt>=values.sourceFinishedAt,'clock');
  const collection={...metadata(ctx,'georgia-complete-source-collection-v1',refs),invocation:invocationPin,assembledAt,
    ...values,providerInventories:opened.inventories,...NO_AUTHORITY};
  const pin=await immutable(ctx,ctx.root+'collection.json',json(collection),assertAuthority);
  for(const capture of opened.captures)await capture.saved.pages.return?.();return summary(ctx,collection,pin);
}
async function openCompleteContext({identity,storage,expectedCollectionSha256,openProviderStorage,openProviderSource=defaultProviderOpen}={}){
  const ctx=context(identity,storage);need(SHA.test(expectedCollectionSha256??''),'collection_sha');await storage.assertPrivateBucket();
  const bytes=await read(ctx,ctx.root+'collection.json');need(bytes!==null&&hash(bytes)===expectedCollectionSha256,'collection_pin');
  const collectionPin=pinFor(ctx.root+'collection.json',bytes),collection=await record(ctx,collectionPin,collectionPin.key);
  const refs=referencesAt(collection.providerReferences,ctx.root),meta=metadata(ctx,'georgia-complete-source-collection-v1',refs);
  need(exact(collection,[...Object.keys(meta),'invocation','assembledAt','sourceStartedAt','sourceObservedAt','sourceFinishedAt','sourceCount','totalPageCount',
    'captureComplete','marketCoverageComplete','sourceCompleteness','requiredSourceIds','providerReferences','providers','paginationProof','providerInventories',...Object.keys(NO_AUTHORITY)])
    &&Object.keys(meta).every(key=>same(collection[key],meta[key]))&&Object.entries(NO_AUTHORITY).every(([key,value])=>collection[key]===value),'collection_binding');
  const invocation=await record(ctx,collection.invocation,ctx.root+'invocation.json'),invMeta=metadata(ctx,'georgia-complete-source-invocation-v1',refs);
  need(exact(invocation,[...Object.keys(invMeta),'scope','startedAt','captureNonce'])&&Object.keys(invMeta).every(key=>same(invocation[key],invMeta[key]))
    &&same(invocation.scope,scope(refs))&&iso(invocation.startedAt)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(invocation.captureNonce??'')
    &&iso(collection.assembledAt)&&collection.assembledAt>=invocation.startedAt,'invocation_binding');
  const opened=await openProviders(refs,openProviderStorage,openProviderSource),values=totals(opened.providers,refs);
  need(Object.keys(values).every(key=>same(collection[key],values[key]))&&same(collection.providerInventories,opened.inventories)
    &&collection.assembledAt>=values.sourceFinishedAt,'provider_reconciliation');
  return {ctx,header:summary(ctx,collection,collectionPin),captures:opened.captures,inventories:opened.inventories,
    aggregateObjects:[collection.invocation,collectionPin]};
}
/** Full provider replay precedes the first yielded raw row. The second lazy
 * pass is still bound to the exact immutable objects inventoried in replay. */
export async function openCompleteGeorgiaSavedSource(args={}){
  const opened=await openCompleteContext(args);
  const pages=async function*(){for(const capture of opened.captures)for await(const page of capture.saved.pages){
    need(page.sourceId===capture.reference.sourceId&&Array.isArray(page.items)&&page.items.every(row=>row.sourceId===capture.reference.sourceId),'page_provider');
    yield {...page,providerReference:capture.reference};}};
  return {...opened.header,pages:pages()};
}
/** Normalization uses the accepted per-provider normalizer and baseline policy.
 * Aggregate and underlying provider pins both survive in every ledger row. */
export async function openCompleteGeorgiaNormalizedSource({...args}={}){
  return normalizeOpened(await openCompleteContext(args),args.baseline);
}
async function normalizeOpened(opened,baseline,canonicalIds){
  const normalized=[],expectedIds=canonicalIds&&new Set(canonicalIds);
  for(const capture of opened.captures)normalized.push({reference:capture.reference,source:await openGeorgiaNormalizedSource({
    identity:capture.reference.identity,storage:capture.storage,expectedCollectionSha256:capture.reference.collectionSha256,
    baseline,openSource:async()=>capture.saved})});
  need(normalized.every(value=>same(value.source.baseline,normalized[0].source.baseline)),'baseline_binding');
  let completion=null;const rows=async function*(){const seen=new Set(),counts={rows:0,sourcePriceKnown:0,unpriced:0,needsSpecs:0,unknownYear:0,before2015:0,baselineMatched:0};
    const providers=Object.fromEntries(IDS.map(id=>[id,0]));
    for(const value of normalized){for await(const row of value.source.rows){
      need(row.sourceId===value.reference.sourceId&&row.rawRef.collectionSha256===value.reference.collectionSha256&&!seen.has(row.id)
        &&(!expectedIds||expectedIds.has(row.id)),'normalized_provider');seen.add(row.id);
      yield frozen({...row,rawRef:{...row.rawRef,collectionSha256:opened.header.collection.sha256,providerCollectionSha256:value.reference.collectionSha256,
        providerIdentity:clone(value.reference.identity),providerSourceRoot:value.reference.sourceRoot}});
    }
    const part=value.source.getCompletion();for(const key of Object.keys(counts))counts[key]+=part[key];providers[value.reference.sourceId]=part.providers[value.reference.sourceId];}
    need(counts.rows===opened.header.sourceCount&&counts.sourcePriceKnown+counts.unpriced===counts.rows&&seen.size===counts.rows,'normalization_reconciliation');
    for(const provider of opened.header.providers)need(providers[provider.sourceId]===provider.sourceCount,'normalization_provider_counts');
    completion=frozen({version:1,kind:'georgia-normalization-completion-v1',normalizationComplete:true,collectionSha256:opened.header.collection.sha256,
      providerReferences:clone(opened.header.providerReferences),baselineSha256:normalized[0].source.baseline?.sha256??null,...counts,providers,...NO_AUTHORITY});
  };
  return {...opened.header,kind:'georgia-complete-normalized-source-v1',baseline:normalized[0].source.baseline,rows:rows(),
    getCompletion(){need(completion!==null,'normalization_not_exhausted');return completion;}};
}
/** A preparation needs canonical IDs before it can capture the owner's saved
 * baseline. Reuse the fully verified provider replay for those IDs, then allow
 * exactly one lazy normalization replay through the same pinned read closures.
 * Both passes still read and verify every retained raw/receipt object. */
export async function openCompleteGeorgiaPreparationSource(args={}){
  const opened=await openCompleteContext(args),ids=[];
  for(const capture of opened.captures){
    const canonical=capture.saved.canonicalSourceIds;
    need(Array.isArray(canonical)&&canonical.length===capture.saved.sourceCount
      &&new Set(canonical).size===canonical.length,'canonical_ids');
    for(const sourceOfferId of canonical)ids.push(georgiaStableOfferId(capture.reference.sourceId,sourceOfferId));
  }
  need(ids.length===opened.header.sourceCount&&new Set(ids).size===ids.length,'canonical_ids');
  let consumed=false;
  return Object.freeze({source:opened.header,sourceOfferIds:Object.freeze(ids),
    async normalize(baseline){need(!consumed,'normalization_consumed');consumed=true;return normalizeOpened(opened,baseline,ids);}});
}
/** Inventory comes from verified actual object reads, not inferred page counts
 * or a provider-supplied delete list. It grants no deletion authority. */
export async function enumerateCompleteGeorgiaSourceObjects(args={}){
  const opened=await openCompleteContext(args);for(const capture of opened.captures)await capture.saved.pages.return?.();
  return frozen({version:1,kind:'georgia-complete-source-object-inventory-v1',identity:clone(opened.header.identity),sourceRoot:opened.header.sourceRoot,
    collectionSha256:opened.header.collection.sha256,providerReferences:clone(opened.header.providerReferences),aggregateObjects:opened.aggregateObjects,
    sourceCount:opened.header.sourceCount,sourceObservedAt:opened.header.sourceObservedAt,captureComplete:opened.header.captureComplete,
    marketCoverageComplete:opened.header.marketCoverageComplete,paginationProof:clone(opened.header.paginationProof),totalPageCount:opened.header.totalPageCount,
    providers:opened.inventories,objectCount:opened.aggregateObjects.length+opened.inventories.reduce((sum,row)=>sum+row.objectCount,0),deletionAuthority:false});
}
/** Unified due-cycle captures use two child roots under one real native owner.
 * Each source remains an independent fixed transport capability. No fake run
 * identities or provider-selected storage roots are accepted. */
export async function collectCompleteGeorgiaSavedSource({identity,storage,createProviderStorage,request,requestAuthorized,assertAuthority,signal,onFatal=()=>{},now,pause,onProgress,
  collectProviderSource=defaultProviderCollect,openProviderSource=defaultProviderOpen}={}){
  const ctx=context(identity,storage);need(typeof createProviderStorage==='function'&&typeof request==='function'
    &&typeof onFatal==='function'&&(signal===undefined||signal instanceof AbortSignal),'collect_capabilities');
  const stop=new AbortController(),captureSignal=signal?AbortSignal.any([signal,stop.signal]):stop.signal,stores=new Map();
  let failure=null,notification=null;
  const latch=error=>{
    if(!failure){failure=error instanceof Error?error:Error('georgia_complete_source_provider_failed');stop.abort(failure);
      // The host's synchronous callback stops queued operation guards before
      // the sibling lane can start another GET or mutation. Drain any promise
      // it returns without replacing the first provider/storage failure.
      try{notification=Promise.resolve(onFatal(failure));}catch(cause){notification=Promise.reject(cause);}
      notification.catch(()=>{});
    }
    return failure;
  };
  const aborted=()=>latch(signal?.reason instanceof Error?signal.reason:Error('georgia_complete_source_cancelled'));
  const active=()=>{if(failure)throw failure;if(captureSignal.aborted)throw latch(captureSignal.reason);};
  const checked=fn=>async(...args)=>{active();const value=await fn(...args);active();return value;};
  const guardedAuthority=checked(async sourceId=>{need(await assertAuthority(sourceId)!==false,'authority');return true;});
  const options=value=>({...value,signal:value?.signal?AbortSignal.any([captureSignal,value.signal]):captureSignal});
  const scoped=original=>Object.freeze({root:original.root,
    assertPrivateBucket:checked(value=>original.assertPrivateBucket(options(value))),
    read:checked((key,value)=>original.read(key,options(value))),
    create:checked((key,bytes,condition,value)=>original.create(key,bytes,condition,options(value))),
    ...(typeof original.createAuthorized==='function'?{
      createAuthorized:checked((key,bytes,condition,value)=>original.createAuthorized(key,bytes,condition,options(value)))}:{})});
  signal?.addEventListener('abort',aborted,{once:true});if(signal?.aborted)aborted();
  try{
    active();
    // Each lane owns a fixed provider, a distinct physical root and strictly
    // sequential pagination. Only the two independent providers overlap.
    const lanes=IDS.map(sourceId=>(async()=>{
      await authority(guardedAuthority);active();const sourceRoot=parserProviderSourceRoot('georgia',identity,sourceId);
      const original=await createProviderStorage({sourceId,identity:clone(identity),sourceRoot});active();
      need(original?.root===sourceRoot&&typeof original.create==='function','provider_storage');
      const child=scoped(original);stores.set(sourceId,child);
      const saved=await collectProviderSource({sourceId,identity,storage:child,assertAuthority:guardedAuthority,signal:captureSignal,
        now,pause,onProgress:typeof onProgress==='function'?checked(onProgress):onProgress,
        request:checked((url,value)=>request(sourceId,url,options(value))),
        ...(typeof requestAuthorized==='function'?{requestAuthorized:checked((url,value)=>requestAuthorized(sourceId,url,options(value)))}:{})});
      active();need(saved?.collection?.key===sourceRoot+'collection.json'&&SHA.test(saved.collection.sha256??''),'collected_pin');
      return {sourceId,identity:clone(identity),sourceRoot,collectionSha256:saved.collection.sha256};
    })().catch(error=>{throw latch(error);}));
    const settled=await Promise.allSettled(lanes);if(notification)await notification.catch(()=>{});active();
    need(settled.every(value=>value.status==='fulfilled'),'providers_settled');
    // Promise settlement timing cannot change persisted source/ID order.
    const references=settled.map(value=>value.value);
    return await assembleCompleteGeorgiaSavedSource({identity,storage:scoped(ctx.storage),references,assertAuthority:guardedAuthority,
      signal:captureSignal,now,openProviderSource,openProviderStorage:async reference=>{
        active();const expected=references.find(row=>row.sourceId===reference.sourceId);need(same(reference,expected),'collected_reference');return stores.get(reference.sourceId);}});
  }catch(error){const first=latch(error);if(notification)await notification.catch(()=>{});throw first;}
  finally{signal?.removeEventListener('abort',aborted);}
}

/** Host complete/cycle captures use the same closed AutoPapa queue policy as
 * provider-only capture. The legacy collector/SSH pair above keeps its old
 * profile, and opening either stored scope still requires its original replay.
 * Callers cannot replace this fixed provider choice with a retry parameter. */
export function collectCompleteGeorgiaQueueSavedSource(args={}){
  return collectCompleteGeorgiaSavedSource({...args,collectProviderSource:queueProviderCollect});
}
