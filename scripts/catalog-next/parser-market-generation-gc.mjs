import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserMarketScope,PARSER_GENERATION_FILES} from './parser-market-scope.mjs';
import {PARSER_GC_WORKERS,runParserGcWorkPool} from './parser-market-gc-pool.mjs';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {createGeorgiaProviderReferenceGuard} from './georgia-protected-source-references.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const need = (v,c) => { if (!v) throw Error('parser_gc_' + c); };
export function parserMarketGenerationCollector(market) {
const {root:STATE_ROOT,bytes:stateBytes,digest:stateDigest,generationRoot,validateReference}=parserMarketStateModel(market);
const {immutable:immutableKey}=parserMarketScope(market);
const same = (a,b) => stateDigest(a) === stateDigest(b);
const pair = reference => ({generationId:reference.generationId,manifestSha256:reference.manifestSha256});
const SHA = /^[a-f0-9]{64}$/;
const ETAG = /^"[^"\x00-\x20\x7f]{1,250}"$/;
const exact = (value,keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));

async function packedSmallFile(storage,file) {
  need(file && file.bytes > 0 && file.bytes <= 2 * 1024 ** 2 && Array.isArray(file.parts),'source_descriptor');
  const parts = [];
  for (const part of file.parts) {
    const saved = await storage.read(part.key);
    need(saved.found && saved.data.length === part.bytes && hash(saved.data) === part.sha256,'source_part');
    const bytes = part.encoding === 'gzip' ? gunzipSync(saved.data,{maxOutputLength:2*1024**2}) : saved.data;
    need(bytes.length === part.rawBytes && hash(bytes) === part.rawSha256,'source_part_decoded'); parts.push(bytes);
  }
  const raw = Buffer.concat(parts); need(raw.length === file.bytes && hash(raw) === file.sha256,'source_descriptor_hash');
  return JSON.parse(raw);
}

function checkedSourceInventory(value,{source,reference}) {
  need(exact(value,['version','kind','market','sourceRoot','sourceCollectionSha','sourceDescriptorSha256','objects'])
    &&value.version===1&&value.kind===market+'-verified-source-inventory-v1'&&value.market===market
    &&typeof value.sourceRoot==='string'&&value.sourceRoot===reference.sourceRoot
    &&SHA.test(value.sourceCollectionSha??'')&&value.sourceCollectionSha===reference.sourceReceiptSha256
    &&value.sourceDescriptorSha256===stateDigest(source)&&Array.isArray(value.objects)&&value.objects.length>0,'source_inventory_cache');
  let previous='';const keys=new Set();
  for(const row of value.objects) {
    need(exact(row,['key','etag','bytes']),'source_inventory_cache_object');
    immutableKey(row.key);
    need(row.key.startsWith(reference.sourceRoot)&&row.key>previous&&ETAG.test(row.etag??'')
      &&Number.isSafeInteger(row.bytes)&&(row.bytes>0||row.bytes===0&&/\/raw\/[^/]+\/[1-9]\d*\.bin$/.test(row.key)),
      'source_inventory_cache_object');
    previous=row.key;keys.add(row.key);
  }
  need(keys.has(reference.sourceRoot+'invocation.json')&&keys.has(reference.sourceRoot+'collection.json'),'source_inventory_cache_complete');
  return value;
}

function matchingSourceListing(listed,objects,{complete=false}={}) {
  const expected=new Map(objects.map(row=>[row.key,row]));
  need(Array.isArray(listed)&&new Set(listed.map(row=>row.key)).size===listed.length
    &&(complete?listed.length===expected.size:listed.length<=expected.size)
    &&listed.every(row=>expected.has(row.key)&&expected.get(row.key).etag===row.etag
      &&expected.get(row.key).bytes===row.size),'source_inventory_listing');
}

/** A shared source can outlive one generation and be retired by another. Keep
 * its full verified inventory outside both deletable run subtrees before any
 * deletion. Later generations may observe only a matching subset (including
 * confirmed empty); an uncached 404 never supplies an inventory or authority.
 */
async function sourceInventoryObjects({storage,source,reference,assertUnreferenced,readSourceInventory}) {
  const binding={market,sourceRoot:reference.sourceRoot,sourceCollectionSha:reference.sourceReceiptSha256};
  const key=STATE_ROOT+'gc/source-inventories/'+stateDigest(binding)+'.json',prior=await storage.read(key);
  let value;
  if(prior.found) {
    value=JSON.parse(prior.data);need(stateBytes(value).equals(prior.data),'source_inventory_cache_bytes');
    checkedSourceInventory(value,{source,reference});
  }else{
    await assertUnreferenced();
    const verified=await readSourceInventory({storage,source,reference});
    const preserving=market==='georgia'&&isGeorgiaProviderPreservingSource(source);
    need((preserving?verified?.assemblyComplete===true&&verified.captureComplete===false&&verified.marketCoverageComplete===false
      &&verified.sourceCount===source.sourceCount:verified?.captureComplete===true)&&Array.isArray(verified.objects),'source_inventory');
    const objects=verified.objects.map(row=>({key:row.key,etag:row.etag,bytes:row.bytes}))
      .sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
    value=checkedSourceInventory({version:1,kind:market+'-verified-source-inventory-v1',...binding,
      sourceDescriptorSha256:stateDigest(source),objects},{source,reference});
    // Each listed ETag must be the same observation whose raw bytes the saved
    // source verifier just checked; equal lengths alone are not sufficient.
    matchingSourceListing(await storage.list(reference.sourceRoot),value.objects,{complete:true});
    const bytes=stateBytes(value);await assertUnreferenced();
    try{await storage.write(key,bytes,{ifNoneMatch:'*'});}catch{}
    const saved=await storage.read(key);need(saved.found&&saved.data.equals(bytes),'source_inventory_cache_readback');
  }
  matchingSourceListing(await storage.list(reference.sourceRoot),value.objects);
  return value.objects;
}

function checkedPlan(value,{reference,witness}) {
  need(value?.version === 1 && value.kind === market+'-immutable-retirement-plan-v1' && value.market === market
    && same(value.reference,reference) && value.witnessSha256 === stateDigest(witness)
    && Array.isArray(value.objects) && new Set(value.objects.map(row => row.key)).size === value.objects.length,'plan');
  const root = generationRoot(reference),sourceRoot = reference.sourceRoot;
  for (const row of value.objects) {
    immutableKey(row.key);
    need((row.key.startsWith(root) || typeof sourceRoot === 'string' && row.key.startsWith(sourceRoot))
      && typeof row.etag === 'string' && /^"[^"\r\n]{1,250}"$/.test(row.etag)
      && Number.isSafeInteger(row.bytes) && (row.bytes > 0 || row.bytes === 0 && /\/raw\/[^/]+\/[1-9]\d*\.bin$/.test(row.key)),'object');
  }
  return value;
}

async function retirementPlan({storage,reference,witness,assertUnreferenced,readSourceInventory}) {
  validateReference(reference);need(storage.market===market && typeof readSourceInventory==='function','capabilities');
  const key = STATE_ROOT + 'gc/plans/' + stateDigest(witness) + '.json';
  const prior = await storage.read(key);
  if (prior.found) {
    const value = JSON.parse(prior.data);
    need(stateBytes(value).equals(prior.data),'plan_bytes');
    return checkedPlan(value,{reference,witness});
  }
  await assertUnreferenced();
  const root = generationRoot(reference),completeKey = root + 'complete.json';
  const raw = await storage.read(completeKey);
  need(raw.found && SHA.test(reference.receiptSha256 ?? '') && hash(raw.data) === reference.receiptSha256,'private_receipt');
  const receipt = JSON.parse(raw.data);
  need(receipt.kind === market+'-private-generation-v1' && receipt.market === market && receipt.root + '/' === root
    && receipt.binding?.generationId === reference.generationId && receipt.binding.generationManifestSha256 === reference.manifestSha256
    && receipt.binding.market === market && receipt.binding.runtimeSha === reference.runtimeSha
    && same(receipt.owner,reference.owner) && Array.isArray(receipt.files)
    && new Set(receipt.files.map(file=>file.name)).size===receipt.files.length,'private_binding');
  const expected = new Map([[completeKey,raw.data.length]]);
  for (const file of receipt.files) {
    need(PARSER_GENERATION_FILES.includes(file.name)&&Array.isArray(file.parts)&&SHA.test(file.sha256??'')
      &&Number.isSafeInteger(file.bytes)&&(file.bytes>0||file.bytes===0&&file.name==='DISPOSITIONS.ndjson')
      &&file.parts.length===Math.ceil(file.bytes/(8*1024**2)),'file');
    for (const [index,part] of file.parts.entries()) {
      need(part.key === root + 'files/' + file.name + '/' + index + '-' + part.sha256 && SHA.test(part.sha256 ?? '')
        && Number.isSafeInteger(part.bytes) && part.bytes > 0,'part');
      immutableKey(part.key); need(!expected.has(part.key),'duplicate_part'); expected.set(part.key,part.bytes);
    }
  }
  const source = await packedSmallFile(storage,receipt.files.find(file => file.name === 'SOURCE.json'));
  const preserving=market==='georgia'&&isGeorgiaProviderPreservingSource(source);
  if(preserving)georgiaProviderPreservingDescriptor(source);
  need((preserving||source?.version===1&&source.kind===market+'-generation-source-v1'&&source.captureComplete===true)&&source.market===market
    &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
    &&source.sourceObservedAt===reference.sourceObservedAt,'source_binding');
  const sourceObjects=await sourceInventoryObjects({storage,source,reference,assertUnreferenced,readSourceInventory});
  const generationObjects=await storage.list(root);
  need(generationObjects.length === expected.size && generationObjects.every(row => expected.get(row.key) === row.size),'generation_inventory');
  const objects = [...generationObjects.map(row => ({key:row.key,etag:row.etag,bytes:row.size})),...sourceObjects];
  // Durable before any delete: retries no longer depend on already-retired
  // source pages, compressed parts or the private complete descriptor.
  const value = checkedPlan({version:1,kind:market+'-immutable-retirement-plan-v1',market,reference,
    witnessSha256:stateDigest(witness),objects},{reference,witness});
  const bytes = stateBytes(value); await assertUnreferenced();
  try { await storage.write(key,bytes,{ifNoneMatch:'*'}); } catch {}
  const saved = await storage.read(key); need(saved.found && saved.data.equals(bytes),'plan_readback');
  return value;
}

/** The state follower supplies an accepted-publication witness. The host mirror
 * is retired first and checks live SQLite file descriptors itself. Every REG
 * deletion is then fenced by fresh current/rollback/intent source references. */
async function collect({storage,reference,witness,assertUnreferenced,readSourceInventory,host,onProgress = () => {}}) {
  if(market==='georgia')assertUnreferenced=createGeorgiaProviderReferenceGuard({storage,reference,assertUnreferenced});
  const plan = await retirementPlan({storage,reference,witness,assertUnreferenced,readSourceInventory});
  const initialProtection = await assertUnreferenced();
  need(Array.isArray(initialProtection?.sourceRoots),'protection');
  const sourceObject = row => typeof reference.sourceRoot === 'string' && row.key.startsWith(reference.sourceRoot);
  const initiallyProtected = initialProtection.sourceRoots.includes(reference.sourceRoot);
  // Omission is conservative for the whole pass: losing protection later is
  // never authority to begin deleting a source we initially retained.
  const objects = plan.objects.filter(row => !(initiallyProtected && sourceObject(row)));
  const observed = await host.call('observe',{runtimeSha:host.runtimeSha});
  need(observed.pointer && ![observed.pointer.current,observed.pointer.rollback].filter(Boolean)
    .some(value => value.generationId === reference.generationId),'host_protected');
  if(market==='georgia')await assertUnreferenced();
  const retired = await host.call('retire',{generation:pair(reference),pointerSha256:observed.pointerSha256});
  need((retired.removed === true || retired.alreadyAbsent === true) && same(retired.generation,pair(reference)),'host_retirement');
  const report = {completed:false,generationId:reference.generationId,manifestSha256:reference.manifestSha256,
    deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,concurrency:PARSER_GC_WORKERS,
    plannedObjects:plan.objects.length,scheduledObjects:objects.length,processedObjects:0,
    protectedSourceObjectsSkipped:plan.objects.length - objects.length};
  const completeObject = key => /\/(?:complete|collection)\.json$/.test(key);
  const sourceProtected = (row,state) => {
    need(Array.isArray(state?.sourceRoots),'protection');
    return sourceObject(row) && state.sourceRoots.includes(reference.sourceRoot);
  };
  const progress = async () => {
    report.processedObjects++;
    if (report.processedObjects % 100 === 0) await onProgress({phase:'parser_retention_progress',...report});
  };
  await onProgress({phase:'parser_retention_plan',...report});
  const collect = async (row,{assertActive}) => {
    assertActive();
    const protectedState = await assertUnreferenced();
    if (sourceProtected(row,protectedState)) { report.protectedSourceObjectsSkipped++; await progress(); return; }
    assertActive();
    const found = await storage.read(row.key);
    if (!found.found) { report.alreadyAbsentObjects++; await progress(); return; }
    need(found.etag === row.etag && found.data.length === row.bytes,'object_changed');
    const beforeDelete = await assertUnreferenced();
    if (sourceProtected(row,beforeDelete)) { report.protectedSourceObjectsSkipped++; await progress(); return; }
    assertActive();
    const removed = await storage.remove(row.key,{ifMatch:row.etag});
    need(removed.absent === true,'delete_unconfirmed');
    if (removed.removed) { report.deletedObjects++; report.deletedBytes += row.bytes; }
    else report.alreadyAbsentObjects++;
    await progress();
  };
  await runParserGcWorkPool(objects.filter(row => !completeObject(row.key)),collect);
  // Final descriptors are never admitted while ordinary work is in flight,
  // nor after any ordinary failure (including an unknown delete outcome).
  await runParserGcWorkPool(objects.filter(row => completeObject(row.key)),collect);
  report.completed = true;
  await onProgress({phase:'parser_retention_generation_complete',...report});
  return report;
}

return Object.freeze({collect});
}
