import {createHash} from 'node:crypto';
import {enumerateCompleteGeorgiaSourceObjects} from './georgia-complete-source.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {GEORGIA_REQUIRED_SOURCE_IDS} from './georgia-saved-source.mjs';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {enumerateGeorgiaProviderPreservingObjects} from './georgia-provider-preserving-source.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_source_inventory_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

/** Accepted source archives have two real child roots of one native owner.
 * Inventory entries are actual verified reads, including failed retry bodies;
 * no inferred page key or storage listing supplies deletion authority. */
export async function georgiaSavedSourceInventory({storage,source,reference}){
 if(isGeorgiaProviderPreservingSource(source))return preservingInventory({storage,source,reference});
 need(source?.kind==='georgia-generation-source-v1'&&source.market==='georgia'
  &&source.captureComplete===true&&source.marketCoverageComplete===true
  &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
  &&parserSourceRoot('georgia',source.sourceIdentity)===source.sourceRoot
  &&same(source.requiredSourceIds,GEORGIA_REQUIRED_SOURCE_IDS)
  &&Array.isArray(source.providerReferences)&&source.providerReferences.length===2,'binding');
 const roots=new Map();
 for(const [index,id]of GEORGIA_REQUIRED_SOURCE_IDS.entries()){
  const ref=source.providerReferences[index];
  need(ref?.sourceId===id&&same(ref.identity,source.sourceIdentity)
   &&ref.sourceRoot===parserProviderSourceRoot('georgia',source.sourceIdentity,id),'provider_binding');
  roots.set(id,ref);
 }
 const objects=new Map();
 const reader=root=>({root,assertPrivateBucket:()=>storage.assertPrivateBucket(),async read(key){
  need(typeof key==='string'&&key.startsWith(root)&&key.startsWith(source.sourceRoot),'scope');
  const row=await storage.read(key);if(!row.found)return null;
  need(row.data instanceof Uint8Array&&typeof row.etag==='string'&&/^"[^"\x00-\x20\x7f]{1,250}"$/.test(row.etag),'etag');
  const observed={key,etag:row.etag,bytes:row.data.length,sha256:hash(row.data)},prior=objects.get(key);
  need(!prior||same(prior,observed),'changed');objects.set(key,observed);return row.data;
 }});
 const verified=await enumerateCompleteGeorgiaSourceObjects({identity:source.sourceIdentity,storage:reader(source.sourceRoot),
  expectedCollectionSha256:source.sourceCollectionSha,openProviderStorage:async ref=>{
   need(same(ref,roots.get(ref?.sourceId)),'provider_reference');return reader(ref.sourceRoot);
  }});
 need(verified.captureComplete===true&&verified.marketCoverageComplete===true
  &&verified.sourceCount===source.sourceCount&&verified.sourceObservedAt===reference.sourceObservedAt
  &&same(verified.providerReferences,source.providerReferences)&&same(verified.paginationProof,source.paginationProof),'proof');
 const pins=[...verified.aggregateObjects,...verified.providers.flatMap(row=>row.objects)];
 need(verified.objectCount===pins.length&&objects.size===pins.length&&new Set(pins.map(row=>row.key)).size===pins.length,'inventory');
 for(const pin of pins){const actual=objects.get(pin.key);need(actual?.bytes===pin.bytes&&actual.sha256===pin.sha256,'inventory_pin');}
 return {objects:[...objects.values()],captureComplete:true,marketCoverageComplete:true,sourceCount:verified.sourceCount};
}

/** Replay every referenced byte, but grant retirement only for this aggregate's
 * own immutable subtree. An independently collected AutoPapa archive may be
 * shared by another generation; its external root stays outside this GC lane.
 * Original legacy keys are provenance in copied receipts, never candidates. */
async function preservingInventory({storage,source,reference}){
 georgiaProviderPreservingDescriptor(source);
 need(source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
  &&source.sourceObservedAt===reference.sourceObservedAt,'binding');
 const provider=source.providerReferences[0],objects=new Map();
 const reader=root=>({root,assertPrivateBucket:()=>storage.assertPrivateBucket(),async read(key){
  need(typeof key==='string'&&key.startsWith(root),'scope');
  const row=await storage.read(key);if(!row.found)return null;
  need(row.data instanceof Uint8Array&&typeof row.etag==='string'&&/^"[^"\x00-\x20\x7f]{1,250}"$/.test(row.etag),'etag');
  const observed={key,etag:row.etag,bytes:row.data.length,sha256:hash(row.data)},prior=objects.get(key);
  need(!prior||same(prior,observed),'changed');objects.set(key,observed);return row.data;
 }});
 const verified=await enumerateGeorgiaProviderPreservingObjects({identity:source.sourceIdentity,storage:reader(source.sourceRoot),
  expectedCollectionSha256:source.sourceCollectionSha,openProviderStorage:async ref=>{
   need(same(ref,provider),'provider_reference');return reader(ref.sourceRoot);
  }});
 need(verified.assemblyComplete===true&&verified.captureComplete===false&&verified.marketCoverageComplete===false
  &&verified.sourceDescriptorSha256===hash(JSON.stringify(georgiaProviderPreservingDescriptor(source)))
  &&verified.sourceCount===source.sourceCount&&verified.sourceObservedAt===source.sourceObservedAt
  &&same(verified.providerReferences,source.providerReferences)&&verified.objectCount===verified.objects.length
  &&objects.size===verified.objects.length&&new Set(verified.objects.map(row=>row.key)).size===verified.objects.length,'proof');
 for(const pin of verified.objects){const actual=objects.get(pin.key);need(actual?.bytes===pin.bytes&&actual.sha256===pin.sha256,'inventory_pin');}
 const own=[...objects.values()].filter(row=>row.key.startsWith(source.sourceRoot));
 need(own.length>=4&&own.some(row=>row.key===source.sourceRoot+'invocation.json')
  &&own.some(row=>row.key===source.sourceRoot+'collection.json'),'inventory');
 return {objects:own,assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,sourceCount:verified.sourceCount,
  retainedExternalProviderRoots:provider.sourceRoot.startsWith(source.sourceRoot)?[]:[provider.sourceRoot]};
}
