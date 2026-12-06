import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserMarketScope,PARSER_GENERATION_FILES} from './parser-market-scope.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';

const model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia');
const SHA=/^[a-f0-9]{64}$/,ETAG=/^"[^"\x00-\x20\x7f]{1,250}"$/;
const PART=8*1024**2,SOURCE_BYTES=2*1024**2;
const IDS=['autopapa_georgia_open','myauto_georgia_list'];
const REQUIRED=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json',
 'RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>a!==undefined&&b!==undefined&&model.digest(a)===model.digest(b);
const need=(value,code)=>{if(!value)throw Error('parser_gc_'+code);};
const natural=value=>Number.isSafeInteger(value)&&value>=0,positive=value=>natural(value)&&value>0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
function identityRoot(identity){
 const root=parserSourceRoot('georgia',identity);scope.prefix(root);
 need(identity.revision!=='0'.repeat(40),'protected_source_owner');return root;
}
function checkedReference(value){
 const ref=model.validateReference(value);
 need(ref.owner&&ref.runtimeSha&&SHA.test(ref.receiptSha256??'')&&SHA.test(ref.sourceReceiptSha256??'')
  &&typeof ref.sourceRoot==='string','protected_reference_binding');
 return ref;
}
function json(bytes,limit,code){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=limit,code);
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('parser_gc_'+code);}
 need(Buffer.from(JSON.stringify(value)).equals(Buffer.from(bytes)),code);return value;
}

/** Validate only the declared source metadata. This does not replay vehicles,
 * acquire a provider, or turn an incomplete preserving source into full data. */
function providerRoots(source,reference){
 need(source?.market==='georgia'&&source.sourceRoot===reference.sourceRoot
  &&source.sourceCollectionSha===reference.sourceReceiptSha256&&source.sourceObservedAt===reference.sourceObservedAt,
  'protected_source_binding');
 const root=identityRoot(source.sourceIdentity);
 need(source.sourceRoot===root,'protected_source_owner');
 if(isGeorgiaProviderPreservingSource(source)){
  const descriptor=georgiaProviderPreservingDescriptor(source);
  need(same(descriptor,source),'protected_source_schema');
  for(const ref of descriptor.providerReferences){identityRoot(ref.identity);scope.prefix(ref.sourceRoot);}
  return Object.freeze(descriptor.providerReferences.map(ref=>ref.sourceRoot));
 }
 need(source.version===1&&source.kind==='georgia-generation-source-v1'&&source.captureComplete===true
  &&source.marketCoverageComplete===true&&source.publicationAuthority===false&&source.withdrawalAuthority===false
  &&same(source.requiredSourceIds,IDS)&&Array.isArray(source.providerReferences)&&source.providerReferences.length===2
  &&Array.isArray(source.providers)&&source.providers.length===2&&natural(source.sourceCount)
  &&source.collection&&[root+'collection.json','collection.json'].includes(source.collection.key)
  &&positive(source.collection.bytes)&&source.collection.sha256===source.sourceCollectionSha,'protected_source_schema');
 const roots=[],starts=[],observations=[],finishes=[];let count=0,rawRows=0,pages=0;
 for(const [index,id]of IDS.entries()){
  const ref=source.providerReferences[index],provider=source.providers[index],proof=provider?.paginationProof;
  need(exact(ref,['sourceId','identity','sourceRoot','collectionSha256'])&&ref.sourceId===id
   &&SHA.test(ref.collectionSha256??''),'protected_provider_reference');
  const base=identityRoot(ref.identity),child=parserProviderSourceRoot('georgia',ref.identity,id);
  need((ref.sourceRoot===base||ref.sourceRoot===child)&&ref.sourceRoot!==root&&!roots.includes(ref.sourceRoot),
   'protected_provider_root');scope.prefix(ref.sourceRoot);roots.push(ref.sourceRoot);
  need(provider?.sourceId===id&&provider.status==='captured_complete'&&same(provider.providerReference,ref)
   &&natural(provider.sourceCount)&&natural(provider.rawRows)&&positive(provider.pageCount)
   &&proof?.version===1&&typeof proof.kind==='string'&&SHA.test(proof.scopeSha256??'')
   &&proof.pageCount===provider.pageCount&&proof.rawRows===provider.rawRows&&proof.uniqueSourceIds===provider.sourceCount
   &&natural(proof.duplicateRows)&&proof.rawRows===proof.uniqueSourceIds+proof.duplicateRows
   &&proof.allCanonicalRowsAccountedFor===true&&proof.upstreamAtomicSnapshot===false,'protected_provider_proof');
  need([provider.sourceStartedAt,provider.sourceObservedAt,provider.sourceFinishedAt].every(iso)
   &&provider.sourceStartedAt<=provider.sourceObservedAt&&provider.sourceObservedAt<=provider.sourceFinishedAt,
   'protected_provider_chronology');
  starts.push(provider.sourceStartedAt);observations.push(provider.sourceObservedAt);finishes.push(provider.sourceFinishedAt);
  count+=provider.sourceCount;rawRows+=provider.rawRows;pages+=provider.pageCount;
 }
 const proof=source.paginationProof;
 need([count,rawRows,pages].every(natural)&&source.sourceCount===count&&source.totalPageCount===pages
  &&source.sourceStartedAt===starts.sort()[0]&&source.sourceObservedAt===observations.sort().at(-1)
  &&source.sourceFinishedAt===finishes.sort().at(-1)&&proof?.version===1
  &&proof.kind==='georgia-provider-pagination-proof-v1'&&SHA.test(proof.scopeSha256??'')
  &&proof.rawRows===rawRows&&proof.uniqueSourceIds===count&&same(proof.providers,source.providers),
  'protected_source_reconciliation');
 return Object.freeze(roots);
}

async function readProviderRoots(storage,reference){
 const root=model.generationRoot(reference),key=root+'complete.json';scope.immutable(key);
 const raw=await storage.read(key);
 need(raw?.found===true&&raw.data instanceof Uint8Array&&ETAG.test(raw.etag??'')
  &&hash(raw.data)===reference.receiptSha256,'protected_receipt');
 // The native private-generation writer already limits this record to one part.
 const receipt=json(raw.data,PART,'protected_receipt_json');
 need(receipt.version===1&&receipt.kind==='georgia-private-generation-v1'&&receipt.market==='georgia'
  &&receipt.root+'/'===root&&same(receipt.owner,reference.owner)&&receipt.published===false
  &&receipt.liveCatalogWrites===0&&receipt.deletions===0
  &&receipt.binding?.market==='georgia'&&receipt.binding.generationId===reference.generationId
  &&receipt.binding.generationManifestSha256===reference.manifestSha256&&receipt.binding.runtimeSha===reference.runtimeSha
  &&SHA.test(receipt.binding.sourceDescriptorSha256??'')&&Array.isArray(receipt.files)
  &&receipt.files.length<=PARSER_GENERATION_FILES.length&&new Set(receipt.files.map(file=>file.name)).size===receipt.files.length
  &&REQUIRED.every(name=>receipt.files.some(file=>file.name===name)),'protected_receipt_binding');
 let totalBytes=0,storedBytes=0;
 for(const file of receipt.files){
  need(PARSER_GENERATION_FILES.includes(file.name)&&natural(file.bytes)&&(file.bytes>0||file.name==='DISPOSITIONS.ndjson')
   &&SHA.test(file.sha256??'')&&Array.isArray(file.parts)&&file.parts.length===Math.ceil(file.bytes/PART),'protected_file');
  for(const [index,part]of file.parts.entries()){
   need(SHA.test(part.sha256??'')&&SHA.test(part.rawSha256??'')&&positive(part.bytes)&&part.bytes<=PART
    &&part.rawBytes===Math.min(PART,file.bytes-index*PART)&&['identity','gzip'].includes(part.encoding)
    &&part.key===root+'files/'+file.name+'/'+index+'-'+part.sha256,'protected_part');
   scope.immutable(part.key);storedBytes+=part.bytes;
  }
  totalBytes+=file.bytes;
 }
 const sourceFile=receipt.files.find(file=>file.name==='SOURCE.json');
 need(natural(totalBytes)&&natural(storedBytes)&&receipt.totalBytes===totalBytes&&receipt.storedBytes===storedBytes
  &&sourceFile.sha256===receipt.binding.sourceDescriptorSha256
  &&receipt.files.find(file=>file.name==='GENERATION.json').sha256===reference.manifestSha256
  &&sourceFile.bytes<=SOURCE_BYTES,'protected_receipt_totals');
 const parts=[];
 for(const part of sourceFile.parts){
  const saved=await storage.read(part.key);
  need(saved?.found===true&&saved.data instanceof Uint8Array&&ETAG.test(saved.etag??'')
   &&saved.data.length===part.bytes&&hash(saved.data)===part.sha256,'protected_source_part');
  let decoded;try{decoded=part.encoding==='gzip'?gunzipSync(saved.data,{maxOutputLength:SOURCE_BYTES}):Buffer.from(saved.data);}
  catch{throw Error('parser_gc_protected_source_decode');}
  need(decoded.length===part.rawBytes&&hash(decoded)===part.rawSha256,'protected_source_decoded');parts.push(decoded);
 }
 const bytes=Buffer.concat(parts);
 need(bytes.length===sourceFile.bytes&&hash(bytes)===sourceFile.sha256,'protected_source_hash');
 return providerRoots(json(bytes,SOURCE_BYTES,'protected_source_json'),reference);
}

/** Read-only dependency fence. Retain the entire producing task, including its
 * generation and source, until no protected foreign aggregate needs a child.
 * Mutable state/pins are always fresh; only a fully hash-bound immutable
 * descriptor is cached, by ALL reference fields, for this one collector call. */
export function createGeorgiaProviderReferenceGuard({storage,reference,assertUnreferenced}){
 const candidate=checkedReference(reference);
 need(storage?.market==='georgia'&&typeof storage.read==='function'&&typeof assertUnreferenced==='function','protected_capabilities');
 const verified=new Map(),inflight=new Map();let failure;
 return async options=>{
  try{
   for(;;){
    if(failure)throw failure;
    const state=await assertUnreferenced(options);
    if(failure)throw failure;
    need(Array.isArray(state?.generationIds)&&Array.isArray(state.references)&&Array.isArray(state.sourceRoots),'protected_references');
    const references=new Map();
    for(const value of state.references){
     const ref=checkedReference(value),prior=references.get(ref.generationId);
     need(!prior||same(prior,ref),'protected_reference_changed');references.set(ref.generationId,ref);
    }
    need(new Set(state.generationIds).size===state.generationIds.length
     &&state.generationIds.every(id=>references.has(id))&&[...references.keys()].every(id=>state.generationIds.includes(id)),
     'protected_reference_unresolved');
    const sourceRoots=[...new Set([...references.values()].map(ref=>ref.sourceRoot))];
    need(state.sourceRoots.length===sourceRoots.length&&state.sourceRoots.every(root=>sourceRoots.includes(root)),
     'protected_source_roots');
    let loaded=false;
    for(const ref of references.values()){
     const binding=model.digest(ref);
     if(!verified.has(binding)){
      let pending=inflight.get(binding);
      if(!pending){pending=readProviderRoots(storage,ref).then(roots=>{verified.set(binding,roots);return roots;});inflight.set(binding,pending);}
      await pending;loaded=true;
      if(failure)throw failure;
     }
     // Exact aggregate sharing retains the existing whole-source protocol.
     // A nested cross-owner dependency must retain the PRODUCING task too.
     need(ref.sourceRoot===candidate.sourceRoot
      ||!verified.get(binding).some(root=>root.startsWith(candidate.sourceRoot)),'provider_source_referenced');
    }
    // Immutable reads may outlive a lease observation. Recheck real state,
    // reader pins and authority after them before permitting any operation.
    if(!loaded){if(failure)throw failure;return state;}
   }
  }catch(error){failure??=error;throw failure;}
 };
}
