import {createHash} from 'node:crypto';
import {koreaRetentionFailure} from './korea-retention-diagnostics.mjs';
import {gunzipSync} from 'node:zlib';
import {KOREA_STATE_ROOT,koreaGenerationRoot,koreaStateBytes,koreaStateDigest,validateKoreaGenerationReference} from './korea-state.mjs';
import {protectedKoreaReferences} from './korea-retention.mjs';
import {koreaImmutableKey} from './korea-reg-keys.mjs';
import {runKoreaGcWorkPool} from './korea-gc-work-pool.mjs';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot,validateKoreaSourceIdentity} from './korea-contract.mjs';

const need = (value,code) => {if (!value) throw Error('korea_abandoned_generation_gc_' + code);};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const same = (a,b) => koreaStateDigest(a) === koreaStateDigest(b);
const SHA = /^[a-f0-9]{64}$/,REV = /^[a-f0-9]{40}$/,ETAG = /^"[^"\r\n]{1,250}"$/;
const exact = (value,names) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === names.length && Object.keys(value).every(name => names.includes(name));

async function drainedObservations(observers,fail) {
  let failure;
  const observed = await Promise.allSettled(observers.map(async observe => {
    try {return await observe();} catch (error) {failure ??= {error};fail(error);throw error;}
  }));
  if (failure) throw failure.error;
  return observed.map(row => row.value);
}

// This native run archived its complete paid source, then failed while saving
// details.sqlite. Only its unfinished private generation is abandoned. The
// source remains usable by a new generation and is never a cleanup capability.
export const REVIEWED_ABANDONED_KOREA_GENERATION = Object.freeze({version:1,kind:'korea-known-abandoned-generation-v1',market:'korea',
  owner:Object.freeze({runId:'47272826473',attempt:'1',revision:'889dc15f294f1cfa438892f1a012339bd9a7f4d5'}),
  generationId:'gen_korea_47272826473_1',manifestSha256:'b24e917435f2ac278322d30160d92ccbb7766d49df07cdb2fe6fb46ec728103c',
  runtimeSha:'a2305966a5144be2aa3410a3826520bc63b785d4',workflowStatus:'completed',workflowConclusion:'failure',published:false,leaseReleased:true});
const SOURCE4_IDENTITY = createKoreaSourceIdentity({runId:'47272826473',attempt:'1',
  producerSha:'889dc15f294f1cfa438892f1a012339bd9a7f4d5',scope:KOREA_SOURCE_SCOPE});
export const REVIEWED_ABANDONED_KOREA_GENERATIONS = Object.freeze([
  REVIEWED_ABANDONED_KOREA_GENERATION,
  // Cycle6 reused source4 and failed after acknowledged query-part PUTs when
  // three GET readbacks timed out. No complete receipt, intent or host install
  // was reached; its lease was released in the terminal native report.
  Object.freeze({version:1,kind:'korea-known-abandoned-generation-v1',market:'korea',
    owner:Object.freeze({runId:'47317488081',attempt:'1',revision:'fad6e47610f6d227a12fb1e31dfd1ed3f38cd9a8'}),
    generationId:'gen_korea_47317488081_1',manifestSha256:'f68bdbf232691d653a987ede40014230294556be6557053060661c951814756a',
    runtimeSha:'a2305966a5144be2aa3410a3826520bc63b785d4',sourceIdentity:SOURCE4_IDENTITY,
    workflowStatus:'completed',workflowConclusion:'failure',published:false,leaseReleased:true}),
]);
export const KOREA_ABANDONED_GENERATION_PLAN_KEYS = Object.freeze(REVIEWED_ABANDONED_KOREA_GENERATIONS.map(target =>
  KOREA_STATE_ROOT + 'gc/plans/' + koreaStateDigest(target) + '.json'));
// Preserve the first target's bytes and its original durable-plan address.
export const KOREA_ABANDONED_GENERATION_PLAN_KEY = KOREA_ABANDONED_GENERATION_PLAN_KEYS[0];
// Exact reached files from each terminal native chronology. Part progress is
// a count, not an index: the four concurrent cycle6 workers may have saved any
// query.sqlite index 0..178 before a readback failed. Only listed, verified
// objects enter the durable plan; reports.sqlite was never started.
const FILE_PART_LIMITS = Object.freeze([
  Object.freeze({'DISPOSITIONS.ndjson':5,'FILTER_SEMANTICS.json':1,'FX_RECEIPT.json':1,'GENERATION.json':1,
    'RECONCILIATION.json':1,'RUNTIME_CONTEXT.json':1,'SOURCE.json':1,'details.sqlite':349}),
  Object.freeze({'DISPOSITIONS.ndjson':5,'FILTER_SEMANTICS.json':1,'FX_RECEIPT.json':1,'GENERATION.json':1,
    'RECONCILIATION.json':1,'RUNTIME_CONTEXT.json':1,'SOURCE.json':1,'details.sqlite':450,
    'editorial.json':1,'encyclopedia.json':15,'exchange-rates.json':1,'korea-market.json':1,'query.sqlite':179}),
]);

function fixedCollector(TARGET,FILE_PARTS) {
const ROOT = koreaGenerationRoot(TARGET.generationId),COMPLETE_KEY = ROOT + 'complete.json';
const IDENTITY = validateKoreaSourceIdentity(TARGET.sourceIdentity ?? SOURCE4_IDENTITY);
const PLAN_KEY = KOREA_STATE_ROOT + 'gc/plans/' + koreaStateDigest(TARGET) + '.json';

function checkedPartKey(key) {
  koreaImmutableKey(key);need(key.startsWith(ROOT + 'files/'),'foreign_generation');
  const match = /^([^/]+)\/(0|[1-9]\d*)-([a-f0-9]{64})$/.exec(key.slice((ROOT + 'files/').length));
  need(match && Object.hasOwn(FILE_PARTS,match[1]) && Number.isSafeInteger(Number(match[2]))
    && Number(match[2]) < FILE_PARTS[match[1]],'part_key');
  return {file:match[1],index:Number(match[2]),sha256:match[3]};
}
function checkedInventory(rows) {
  need(Array.isArray(rows) && new Set(rows.map(row => row.key)).size === rows.length,'inventory');
  const slots = new Set();
  for (const row of rows) {
    const part = checkedPartKey(row.key),slot = part.file + '/' + part.index;
    need(!slots.has(slot),'duplicate_part');slots.add(slot);
    need(ETAG.test(row.etag ?? '') && Number.isSafeInteger(row.size) && row.size > 0 && row.size <= 8*1024**2,'inventory_object');
  }
  return rows;
}
function checkedManifest(raw) {
  need(raw instanceof Uint8Array && raw.length > 0 && raw.length <= 2*1024**2 && hash(raw) === TARGET.manifestSha256,'manifest_checksum');
  const value = JSON.parse(Buffer.from(raw));
  need(value?.version === 1 && value.schemaVersion === 1 && value.kind === 'korea-local-generation-v1'
    && value.market === 'korea' && value.minimumYear === 2015 && value.generationId === TARGET.generationId
    && value.pricingRuntimeSha === TARGET.runtimeSha && value.prepared === true && value.published === false
    && value.activationAuthorized === false && same(validateKoreaSourceIdentity(value.source?.identity),IDENTITY)
    && value.source.sourceRoot === koreaSourceRoot(IDENTITY) && SHA.test(value.source.receiptSha256 ?? ''),'manifest_binding');
  return Buffer.from(raw).toString('utf8');
}
function checkedPublication(accepted,intent) {
  need(accepted?.found && intent?.found && SHA.test(accepted.sha256 ?? '') && SHA.test(intent.sha256 ?? '')
    && koreaStateDigest(accepted.value) === accepted.sha256 && koreaStateDigest(intent.value) === intent.sha256
    && accepted.value.kind === 'korea-accepted-v1' && accepted.value.market === 'korea'
    && intent.value.kind === 'korea-intent-v1' && intent.value.market === 'korea' && intent.value.status === 'committed'
    && intent.value.acceptedSha256 === accepted.sha256 && accepted.value.publicationNonce === intent.value.nonce
    && same(accepted.value.current,intent.value.candidate),'publication_required');
  validateKoreaGenerationReference(accepted.value.current);
  return {acceptedSha256:accepted.sha256,intentSha256:intent.sha256,
    generationId:accepted.value.current.generationId,manifestSha256:accepted.value.current.manifestSha256};
}
function checkedVerification(value,{accepted,runtimeSha}) {
  need(value?.version === 1 && value.kind === 'korea-data-verification-v1' && value.market === 'korea' && value.verified === true
    && value.generationId === accepted.value.current.generationId && value.manifestSha256 === accepted.value.current.manifestSha256
    && value.nonce === accepted.value.publicationNonce && value.runtimeSha === runtimeSha
    && SHA.test(value.pointerSha256 ?? '') && Number.isSafeInteger(value.total) && value.total > 0,'served_publication_required');
  return {runtimeSha:value.runtimeSha,pointerSha256:value.pointerSha256,total:value.total};
}
function checkedPlan(value) {
  need(exact(value,['version','kind','market','target','manifestJson','publication','objects']) && value.version === 1
    && value.kind === 'korea-abandoned-generation-plan-v1' && value.market === 'korea' && same(value.target,TARGET),'plan');
  need(typeof value.manifestJson === 'string','plan_manifest');checkedManifest(Buffer.from(value.manifestJson));
  const witness = value.publication;
  need(exact(witness,['acceptedSha256','intentSha256','generationId','manifestSha256','runtimeSha','pointerSha256','total'])
    && ['acceptedSha256','intentSha256','manifestSha256','pointerSha256'].every(key => SHA.test(witness[key] ?? ''))
    && REV.test(witness.runtimeSha ?? '') && Number.isSafeInteger(witness.total) && witness.total > 0,'plan_publication');
  koreaGenerationRoot(witness.generationId);need(witness.generationId !== TARGET.generationId,'plan_protected');
  need(Array.isArray(value.objects) && value.objects.length > 0,'plan_objects');
  checkedInventory(value.objects.map(row => ({...row,size:row.bytes})));
  for (const row of value.objects) need(exact(row,['key','etag','bytes','sha256'])
    && row.sha256 === checkedPartKey(row.key).sha256,'plan_object');
  need(value.objects.filter(row => checkedPartKey(row.key).file === 'GENERATION.json').length === 1,'plan_manifest_object');
  return value;
}

/** Post-acceptance fixed-target housekeeping. No provider, source archive, host
 * write, accepted/intent mutation, caller-selected owner or prefix discovery. */
return async function collect({storage,state,lease,runtimeSha,verifyAcceptedPublication,
  readPinnedGenerations,onProgress = async () => {}} = {}) {
  const report = {version:1,kind:'korea-abandoned-generation-retention-report-v1',market:'korea',generationId:TARGET.generationId,
    manifestSha256:TARGET.manifestSha256,completed:false,status:'starting',deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,
    remainingObjects:null,sourceWrites:0,acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0,hostWrites:0};
  try {
    need(storage && ['read','write','list','remove'].every(name => typeof storage[name] === 'function')
      && state && ['read','assertLease'].every(name => typeof state[name] === 'function')
      && typeof verifyAcceptedPublication === 'function' && typeof readPinnedGenerations === 'function' && REV.test(runtimeSha ?? ''),'capabilities');
    need(lease?.value?.owner?.runId !== TARGET.owner.runId,'cleanup_owner');
    let invocationPublication;
    const assertUnreferenced = async ({assertActive = () => {},fail = () => {}} = {}) => {
      assertActive();
      await state.assertLease(lease);
      assertActive();
      const [accepted,intent,pinned] = await drainedObservations([
        () => state.read('accepted'),() => state.read('intent'),() => readPinnedGenerations(),
      ],fail);
      assertActive();
      const publication = checkedPublication(accepted,intent);
      if (invocationPublication) need(same(publication,invocationPublication),'publication_changed');
      need(!protectedKoreaReferences({accepted,intent,pinned}).generationIds.includes(TARGET.generationId),'protected');
      need((await storage.read(COMPLETE_KEY)).found === false,'generation_complete');
      await state.assertLease(lease);
      assertActive();
      return {accepted,publication};
    };
    const initial = await assertUnreferenced();invocationPublication = initial.publication;
    const verification = checkedVerification(await verifyAcceptedPublication({reference:initial.accepted.value.current,
      nonce:initial.accepted.value.publicationNonce,runtimeSha}),{accepted:initial.accepted,runtimeSha});
    await assertUnreferenced();
    const prior = await storage.read(PLAN_KEY);let plan;
    if (prior.found) {
      plan = checkedPlan(JSON.parse(prior.data));need(koreaStateBytes(plan).equals(Buffer.from(prior.data)),'plan_bytes');
    } else {
      const inventory = checkedInventory(await storage.list(ROOT));
      if (!inventory.length) {await assertUnreferenced();return {...report,completed:true,status:'already_empty',remainingObjects:0};}
      const objects = new Array(inventory.length);let manifestJson;
      await runKoreaGcWorkPool(inventory.map((row,index) => ({row,index})),async ({row,index},{assertActive,fail}) => {
        assertActive();
        await assertUnreferenced({assertActive,fail});
        assertActive();
        const saved = await storage.read(row.key),part = checkedPartKey(row.key);
        need(saved.found && saved.etag === row.etag && saved.data.length === row.size && hash(saved.data) === part.sha256,'inventory_changed');
        if (part.file === 'GENERATION.json') {
          const raw = saved.data[0] === 0x1f && saved.data[1] === 0x8b ? gunzipSync(saved.data,{maxOutputLength:2*1024**2}) : saved.data;
          manifestJson = checkedManifest(raw);
        }
        objects[index] = {key:row.key,etag:row.etag,bytes:row.size,sha256:part.sha256};
      });
      plan = checkedPlan({version:1,kind:'korea-abandoned-generation-plan-v1',market:'korea',target:TARGET,manifestJson,
        publication:{...initial.publication,...verification},objects});
      const bytes = koreaStateBytes(plan);await assertUnreferenced();
      try {await storage.write(PLAN_KEY,bytes,{ifNoneMatch:'*'});} catch {}
      const saved = await storage.read(PLAN_KEY);
      need(saved.found && Buffer.from(saved.data).equals(bytes),'plan_readback');
    }
    const fixed = new Map(plan.objects.map(row => [row.key,row])),remaining = checkedInventory(await storage.list(ROOT));
    need(remaining.every(row => fixed.get(row.key)?.etag === row.etag && fixed.get(row.key)?.bytes === row.size),'plan_inventory_changed');
    report.remainingObjects = remaining.length;
    if (!remaining.length) {await assertUnreferenced();return {...report,completed:true,status:'already_empty',remainingObjects:0};}
    // Retain the original manifest part until other captured parts are gone.
    // Resume still validates its exact bytes from the durable plan, even after
    // an unacknowledged final removal or an already-empty listing.
    // Skip absent planned parts without granting any new deletion authority;
    // a reappearing part remains untouched and fails the final full listing.
    report.alreadyAbsentObjects = plan.objects.length - remaining.length;
    const isManifest = row => checkedPartKey(row.key).file === 'GENERATION.json';
    const ordered = remaining.map(row => fixed.get(row.key))
      .sort((a,b) => Number(isManifest(a))-Number(isManifest(b)) || a.key.localeCompare(b.key));
    const collectObject = async (row,{assertActive,fail}) => {
      assertActive();
      await assertUnreferenced({assertActive,fail});assertActive();const found = await storage.read(row.key);
      if (!found.found) {report.alreadyAbsentObjects++;return;}
      need(found.etag === row.etag && found.data.length === row.bytes && hash(found.data) === row.sha256,'object_changed');
      if (isManifest(row)) need((await storage.list(ROOT)).every(item => item.key === row.key),'manifest_not_last');
      await assertUnreferenced({assertActive,fail});assertActive();const removed = await storage.remove(row.key,{ifMatch:row.etag});
      need(removed?.absent === true && (await storage.read(row.key)).found === false,'delete_unconfirmed');
      if (removed.removed) {report.deletedObjects++;report.deletedBytes += row.bytes;} else report.alreadyAbsentObjects++;
      report.remainingObjects--;
      if ((report.deletedObjects+report.alreadyAbsentObjects)%25 === 0) await onProgress({...report});
    };
    await runKoreaGcWorkPool(ordered.filter(row => !isManifest(row)),collectObject);
    await runKoreaGcWorkPool(ordered.filter(isManifest),collectObject);
    await assertUnreferenced();report.remainingObjects = (await storage.list(ROOT)).length;
    need(report.remainingObjects === 0,'generation_not_empty');report.completed = true;report.status = 'complete';
  } catch (error) {
    report.status = 'needs_reconciliation';
    Object.assign(report,koreaRetentionFailure(error,'korea_abandoned_generation_gc_operation_failed'));
  }
  return report;
};
}

const collectors = Object.freeze(REVIEWED_ABANDONED_KOREA_GENERATIONS.map((target,index) => fixedCollector(target,FILE_PART_LIMITS[index])));
export async function collectKnownAbandonedKoreaGeneration(options = {}) {
  const report = {version:1,kind:'korea-abandoned-generation-retention-report-v1',market:'korea',reviewedGenerations:collectors.length,
    completed:false,status:'starting',deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,remainingObjects:0,
    sourceWrites:0,acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0,hostWrites:0,generations:[]};
  for (const collect of collectors) {
    const result = await collect(options);report.generations.push(result);
    for (const name of ['deletedObjects','deletedBytes','alreadyAbsentObjects']) report[name] += result[name];
    report.remainingObjects = report.remainingObjects === null || result.remainingObjects === null ? null
      : report.remainingObjects + result.remainingObjects;
    if (!result.completed) {
      report.status = 'needs_reconciliation';
      Object.assign(report,koreaRetentionFailure({message:result.errorCode,storageDiagnostic:result.storageDiagnostic},
        'korea_abandoned_generation_gc_operation_failed'));
      if (report.generations.length < collectors.length) report.remainingObjects = null;
      return report;
    }
  }
  report.completed = true;
  report.status = report.generations.every(generation => generation.status === 'already_empty') ? 'already_empty' : 'complete';
  return report;
}
