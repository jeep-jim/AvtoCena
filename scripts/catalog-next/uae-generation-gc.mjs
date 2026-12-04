import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {UAE_STATE_ROOT,uaeGenerationRoot,uaeStateBytes,uaeStateDigest} from './uae-state.mjs';
import {uaeImmutableKey} from './uae-reg-keys.mjs';
import {uaeSourceRoot,uaeSourceKey,validateUaeSourceIdentity,validateUaeSourceRecord,uaeSourceBytes} from './uae-contract.mjs';
import {uaeSourceArchiveKey,readUaeSourceArchiveReceipt} from './uae-source-archive.mjs';
import {UAE_GC_WORKERS,runUaeGcWorkPool} from './uae-gc-work-pool.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const need = (v,c) => { if (!v) throw Error('uae_gc_' + c); };
const same = (a,b) => uaeStateDigest(a) === uaeStateDigest(b);
const pair = reference => ({generationId:reference.generationId,manifestSha256:reference.manifestSha256});
const SHA = /^[a-f0-9]{64}$/;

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

function checkedPlan(value,{reference,witness}) {
  need(value?.version === 1 && value.kind === 'uae-immutable-retirement-plan-v1' && value.market === 'uae'
    && same(value.reference,reference) && value.witnessSha256 === uaeStateDigest(witness)
    && Array.isArray(value.objects) && new Set(value.objects.map(row => row.key)).size === value.objects.length,'plan');
  const root = uaeGenerationRoot(reference),sourceRoot = reference.sourceRoot;
  for (const row of value.objects) {
    uaeImmutableKey(row.key);
    need((row.key.startsWith(root) || typeof sourceRoot === 'string' && row.key.startsWith(sourceRoot))
      && typeof row.etag === 'string' && /^"[^"\r\n]{1,250}"$/.test(row.etag)
      && Number.isSafeInteger(row.bytes) && row.bytes > 0,'object');
  }
  return value;
}

async function retirementPlan({storage,reference,witness,assertUnreferenced}) {
  const key = UAE_STATE_ROOT + 'gc/plans/' + uaeStateDigest(witness) + '.json';
  const prior = await storage.read(key);
  if (prior.found) {
    const value = JSON.parse(prior.data);
    need(uaeStateBytes(value).equals(prior.data),'plan_bytes');
    return checkedPlan(value,{reference,witness});
  }
  await assertUnreferenced();
  const root = uaeGenerationRoot(reference),completeKey = root + 'complete.json';
  const raw = await storage.read(completeKey);
  need(raw.found && SHA.test(reference.receiptSha256 ?? '') && hash(raw.data) === reference.receiptSha256,'private_receipt');
  const receipt = JSON.parse(raw.data);
  need(receipt.kind === 'uae-private-generation-v1' && receipt.market === 'uae' && receipt.root + '/' === root
    && receipt.binding?.generationId === reference.generationId && receipt.binding.generationManifestSha256 === reference.manifestSha256
    && same(receipt.owner,reference.owner) && Array.isArray(receipt.files),'private_binding');
  const expected = new Map([[completeKey,raw.data.length]]);
  for (const file of receipt.files) {
    need(Array.isArray(file.parts) && SHA.test(file.sha256 ?? ''),'file');
    for (const [index,part] of file.parts.entries()) {
      need(part.key === root + 'files/' + file.name + '/' + index + '-' + part.sha256 && SHA.test(part.sha256 ?? '')
        && Number.isSafeInteger(part.bytes) && part.bytes > 0,'part');
      uaeImmutableKey(part.key); need(!expected.has(part.key),'duplicate_part'); expected.set(part.key,part.bytes);
    }
  }
  const source = await packedSmallFile(storage,receipt.files.find(file => file.name === 'SOURCE.json'));
  const identity = validateUaeSourceIdentity(source.identity),complete = validateUaeSourceRecord(source.complete,identity,'complete');
  need(uaeSourceRoot(identity) === reference.sourceRoot && source.sourceRoot === reference.sourceRoot
    && hash(uaeSourceBytes(complete)) === reference.sourceReceiptSha256,'source_binding');
  const sourceExpected = new Map();
  const packed = await storage.read(uaeSourceArchiveKey(identity));
  if (packed.found) {
    // Physical packing changes no logical source authority. SOURCE.json still
    // binds the original complete SHA; this receipt proves its exact inventory.
    const archive = await readUaeSourceArchiveReceipt({identity,expectedSourceReceiptSha256:reference.sourceReceiptSha256,
      storage:{async read(key,options) {const row = await storage.read(key,options);return row.found ? row.data : null;}}});
    for (const row of archive.physicalObjects) sourceExpected.set(row.key,row.bytes);
  } else {
    sourceExpected.set(uaeSourceKey(identity,'start'),null); sourceExpected.set(uaeSourceKey(identity,'complete'),null);
    for (let page = 1; page <= complete.pages; page++) {
      sourceExpected.set(uaeSourceKey(identity,'page',page),null); sourceExpected.set(uaeSourceKey(identity,'receipt',page),null);
    }
  }
  const inventories = await Promise.allSettled([storage.list(root),storage.list(reference.sourceRoot)]);
  const failedInventory = inventories.find(result => result.status === 'rejected');
  if (failedInventory) throw failedInventory.reason;
  const [generationObjects,sourceObjects] = inventories.map(result => result.value);
  need(generationObjects.length === expected.size && generationObjects.every(row => expected.get(row.key) === row.size),'generation_inventory');
  need(sourceObjects.length === sourceExpected.size && sourceObjects.every(row => sourceExpected.has(row.key)
    && (sourceExpected.get(row.key) === null || sourceExpected.get(row.key) === row.size)),'source_inventory');
  const objects = [...generationObjects,...sourceObjects].map(row => ({key:row.key,etag:row.etag,bytes:row.size}));
  // Durable before any delete: retries no longer depend on already-retired
  // source pages, compressed parts or the private complete descriptor.
  const value = checkedPlan({version:1,kind:'uae-immutable-retirement-plan-v1',market:'uae',reference,
    witnessSha256:uaeStateDigest(witness),objects},{reference,witness});
  const bytes = uaeStateBytes(value); await assertUnreferenced();
  try { await storage.write(key,bytes,{ifNoneMatch:'*'}); } catch {}
  const saved = await storage.read(key); need(saved.found && saved.data.equals(bytes),'plan_readback');
  return value;
}

/** The state follower supplies an accepted-publication witness. The host mirror
 * is retired first and checks live SQLite file descriptors itself. Every REG
 * deletion is then fenced by fresh current/rollback/intent source references. */
export async function collectUaeGeneration({storage,reference,witness,assertUnreferenced,host,onProgress = () => {}}) {
  const plan = await retirementPlan({storage,reference,witness,assertUnreferenced});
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
  const retired = await host.call('retire',{generation:pair(reference),pointerSha256:observed.pointerSha256});
  need((retired.removed === true || retired.alreadyAbsent === true) && same(retired.generation,pair(reference)),'host_retirement');
  const report = {completed:false,generationId:reference.generationId,manifestSha256:reference.manifestSha256,
    deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,concurrency:UAE_GC_WORKERS,
    plannedObjects:plan.objects.length,scheduledObjects:objects.length,processedObjects:0,
    protectedSourceObjectsSkipped:plan.objects.length - objects.length};
  const completeObject = key => /\/(?:complete|PACKED_COMPLETE)\.json$/.test(key);
  const sourceProtected = (row,state) => {
    need(Array.isArray(state?.sourceRoots),'protection');
    return sourceObject(row) && state.sourceRoots.includes(reference.sourceRoot);
  };
  const progress = async () => {
    report.processedObjects++;
    if (report.processedObjects % 100 === 0) await onProgress({phase:'uae_retention_progress',...report});
  };
  await onProgress({phase:'uae_retention_plan',...report});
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
  await runUaeGcWorkPool(objects.filter(row => !completeObject(row.key)),collect);
  // Final descriptors are never admitted while ordinary work is in flight,
  // nor after any ordinary failure (including an unknown delete outcome).
  await runUaeGcWorkPool(objects.filter(row => completeObject(row.key)),collect);
  report.completed = true;
  await onProgress({phase:'uae_retention_generation_complete',...report});
  return report;
}
