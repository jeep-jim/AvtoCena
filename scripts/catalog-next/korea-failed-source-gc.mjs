import {createHash} from 'node:crypto';
import {koreaRetentionFailure} from './korea-retention-diagnostics.mjs';
import {KOREA_STATE_ROOT,koreaGenerationRoot,koreaStateBytes,koreaStateDigest,validateKoreaGenerationReference} from './korea-state.mjs';
import {protectedKoreaReferences} from './korea-retention.mjs';
import {koreaImmutableKey} from './korea-reg-keys.mjs';
import {runKoreaGcWorkPool} from './korea-gc-work-pool.mjs';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot,koreaSourceKey,
  readKoreaSourceJson,validateKoreaSourceRecord} from './korea-contract.mjs';

const need = (value,code) => { if (!value) throw Error('korea_failed_source_gc_' + code); };
const hash = value => createHash('sha256').update(value).digest('hex');
const same = (a,b) => koreaStateDigest(a) === koreaStateDigest(b);
const SHA = /^[a-f0-9]{64}$/, REV = /^[a-f0-9]{40}$/, ETAG = /^"[^"\r\n]{1,250}"$/;
const keys = (value,names) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === names.length && Object.keys(value).every(name => names.includes(name));

async function drainedObservations(observers,fail) {
  let failure;
  const observed = await Promise.allSettled(observers.map(async observe => {
    try {return await observe();} catch (error) {failure ??= {error};fail(error);throw error;}
  }));
  if (failure) throw failure.error;
  return observed.map(row => row.value);
}

// Two reviewed native failures, source phase only, published=false and leases
// released. No caller-selected target or orphan-prefix discovery is available.
export const REVIEWED_FAILED_KOREA_SOURCES = Object.freeze([
  Object.freeze({version:1,kind:'korea-known-failed-source-v1',market:'korea',
  identity:createKoreaSourceIdentity({runId:'47243798125',attempt:'1',producerSha:'ad1bff627ccd05948750299d0a56b0ffbc81239b',scope:KOREA_SOURCE_SCOPE}),
  workflowStatus:'completed',workflowConclusion:'failure',published:false,leaseReleased:true}),
  Object.freeze({version:1,kind:'korea-known-failed-source-v1',market:'korea',
  identity:createKoreaSourceIdentity({runId:'47247511352',attempt:'1',producerSha:'67b6261c8d68398c40936dbc943a332db72a96ae',scope:KOREA_SOURCE_SCOPE}),
  workflowStatus:'completed',workflowConclusion:'failure',published:false,leaseReleased:true}),
]);
export const KOREA_FAILED_SOURCE_PLAN_KEYS = Object.freeze(REVIEWED_FAILED_KOREA_SOURCES.map(target =>
  KOREA_STATE_ROOT + 'gc/plans/' + koreaStateDigest(target) + '.json'));
// Preserve the first target and its exact original durable-plan address.
export const REVIEWED_FAILED_KOREA_SOURCE = REVIEWED_FAILED_KOREA_SOURCES[0];
export const KOREA_FAILED_SOURCE_PLAN_KEY = KOREA_FAILED_SOURCE_PLAN_KEYS[0];

function fixedCollector(target) {
const IDENTITY = target.identity;
const SOURCE_ROOT = koreaSourceRoot(IDENTITY), START_KEY = koreaSourceKey(IDENTITY,'start');
const COMPLETE_KEY = koreaSourceKey(IDENTITY,'complete');
const GENERATION_ID = 'gen_korea_' + IDENTITY.runId + '_' + IDENTITY.attempt;
const GENERATION_ROOT = koreaGenerationRoot(GENERATION_ID);
const PLAN_KEY = KOREA_STATE_ROOT + 'gc/plans/' + koreaStateDigest(target) + '.json';

function checkedSourceKey(key) {
  koreaImmutableKey(key);
  need(key.startsWith(SOURCE_ROOT),'foreign_source');
  const tail = key.slice(SOURCE_ROOT.length);
  need(tail === 'start.json' || /^(?:pages|page-receipts)\/[1-9]\d*\.json$/.test(tail),'source_key');
  if (tail !== 'start.json') {
    const page = tail.split('/')[1].slice(0,-5);
    need(Number.isSafeInteger(Number(page)) && String(Number(page)) === page,'page_number');
  }
  return key;
}
function checkedInventory(rows) {
  need(Array.isArray(rows) && new Set(rows.map(row => row.key)).size === rows.length,'inventory');
  for (const row of rows) {
    checkedSourceKey(row.key);
    need(ETAG.test(row.etag ?? '') && Number.isSafeInteger(row.size) && row.size > 0,'inventory_object');
  }
  return rows;
}
function checkedPublication(accepted,intent) {
  need(accepted?.found && intent?.found && SHA.test(accepted.sha256 ?? '') && SHA.test(intent.sha256 ?? '')
    && koreaStateDigest(accepted.value) === accepted.sha256 && koreaStateDigest(intent.value) === intent.sha256
    && accepted.value.kind === 'korea-accepted-v1' && accepted.value.market === 'korea'
    && intent.value.kind === 'korea-intent-v1' && intent.value.market === 'korea'
    && intent.value.status === 'committed' && intent.value.acceptedSha256 === accepted.sha256
    && accepted.value.publicationNonce === intent.value.nonce && same(accepted.value.current,intent.value.candidate),'publication_required');
  validateKoreaGenerationReference(accepted.value.current);
  return {acceptedSha256:accepted.sha256,intentSha256:intent.sha256,
    generationId:accepted.value.current.generationId,manifestSha256:accepted.value.current.manifestSha256};
}
function checkedVerification(value,{accepted,runtimeSha}) {
  need(value?.version === 1 && value.kind === 'korea-data-verification-v1' && value.market === 'korea'
    && value.verified === true && value.generationId === accepted.value.current.generationId
    && value.manifestSha256 === accepted.value.current.manifestSha256 && value.nonce === accepted.value.publicationNonce
    && value.runtimeSha === runtimeSha && SHA.test(value.pointerSha256 ?? '')
    && Number.isSafeInteger(value.total) && value.total > 0,'served_publication_required');
  return {runtimeSha:value.runtimeSha,pointerSha256:value.pointerSha256,total:value.total};
}
function checkedPlan(value) {
  need(keys(value,['version','kind','market','target','sourceStartJson','sourceStartSha256','publication','objects'])
    && value.version === 1 && value.kind === 'korea-failed-source-retirement-plan-v1' && value.market === 'korea'
    && same(value.target,target),'plan');
  need(typeof value.sourceStartJson === 'string','plan_start');
  const startBytes = Buffer.from(value.sourceStartJson,'utf8');
  validateKoreaSourceRecord(readKoreaSourceJson(startBytes),IDENTITY,'start');
  need(value.sourceStartSha256 === hash(startBytes),'plan_start');
  const witness = value.publication;
  need(keys(witness,['acceptedSha256','intentSha256','generationId','manifestSha256','runtimeSha','pointerSha256','total'])
    && ['acceptedSha256','intentSha256','manifestSha256','pointerSha256'].every(key => SHA.test(witness[key] ?? ''))
    && REV.test(witness.runtimeSha ?? '') && Number.isSafeInteger(witness.total) && witness.total > 0,'plan_publication');
  koreaGenerationRoot(witness.generationId); need(witness.generationId !== GENERATION_ID,'plan_protected');
  need(Array.isArray(value.objects) && value.objects.length > 0
    && new Set(value.objects.map(row => row.key)).size === value.objects.length,'plan_objects');
  for (const row of value.objects) {
    need(keys(row,['key','etag','bytes','sha256']),'plan_object'); checkedSourceKey(row.key);
    need(ETAG.test(row.etag ?? '') && SHA.test(row.sha256 ?? '') && Number.isSafeInteger(row.bytes) && row.bytes > 0,'plan_object');
  }
  const start = value.objects.find(row => row.key === START_KEY);
  need(start?.sha256 === value.sourceStartSha256 && start.bytes === startBytes.length,'plan_start_object');
  return value;
}

/** Source-only housekeeping after actual cutover. The only mutations available
 * here are one create-only durable plan and single immutable-object removals.
 * The caller keeps the Korea lease and supplies the existing host HTTP verifier
 * and FD pins; there are no provider, build, publication or host-write calls. */
return async function collectOne({storage,state,lease,runtimeSha,verifyAcceptedPublication,
  readPinnedGenerations,onProgress = async () => {}} = {}) {
  const report = {version:1,kind:'korea-failed-source-retention-report-v1',market:'korea',sourceRunId:IDENTITY.runId,
    sourceAttempt:IDENTITY.attempt,completed:false,status:'starting',deletedObjects:0,deletedBytes:0,
    alreadyAbsentObjects:0,remainingObjects:null,acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,
    applicationBuilds:0,hostWrites:0};
  try {
    need(storage && ['read','write','list','remove'].every(name => typeof storage[name] === 'function')
      && state && ['read','assertLease'].every(name => typeof state[name] === 'function')
      && typeof verifyAcceptedPublication === 'function' && typeof readPinnedGenerations === 'function'
      && REV.test(runtimeSha ?? ''),'capabilities');
    need(lease?.value?.owner?.runId !== IDENTITY.runId,'cleanup_owner');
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
      const protectedState = protectedKoreaReferences({accepted,intent,pinned});
      need([accepted.value.current,accepted.value.rollback].filter(Boolean).every(reference => reference.sourceRoot),'source_reference_required');
      need(!protectedState.generationIds.includes(GENERATION_ID) && !protectedState.sourceRoots.includes(SOURCE_ROOT),'protected');
      // Host pins are IDs. An extra pin cannot be assumed to own its run's source:
      // a generation may reuse an older source. Only a known retained reference
      // with an explicit, different sourceRoot can discharge this condition.
      for (const pin of pinned) {
        const id = typeof pin === 'string' ? pin : pin?.generationId;
        const known = [accepted.value.current,accepted.value.rollback].filter(Boolean).find(ref => ref.generationId === id);
        need(known?.sourceRoot && known.sourceRoot !== SOURCE_ROOT,'unresolved_pin');
      }
      const [generationObjects,complete] = await drainedObservations([
        () => storage.list(GENERATION_ROOT),() => storage.read(COMPLETE_KEY),
      ],fail);
      assertActive();
      need(Array.isArray(generationObjects) && generationObjects.length === 0,'generation_present');
      need(complete?.found === false,'complete_source');
      await state.assertLease(lease);
      assertActive();
      return {accepted,intent,publication};
    };
    const initial = await assertUnreferenced(); invocationPublication = initial.publication;
    const verification = checkedVerification(await verifyAcceptedPublication({reference:initial.accepted.value.current,
      nonce:initial.accepted.value.publicationNonce,runtimeSha}),{accepted:initial.accepted,runtimeSha});
    await assertUnreferenced();
    const prior = await storage.read(PLAN_KEY);
    let plan;
    if (prior.found) {
      plan = checkedPlan(JSON.parse(prior.data));
      need(koreaStateBytes(plan).equals(Buffer.from(prior.data)),'plan_bytes');
    } else {
      const inventory = checkedInventory(await storage.list(SOURCE_ROOT));
      if (!inventory.length) return {...report,completed:true,status:'already_empty',remainingObjects:0};
      const start = await storage.read(START_KEY);
      need(start.found,'start_required');
      validateKoreaSourceRecord(readKoreaSourceJson(start.data),IDENTITY,'start');
      const objects = new Array(inventory.length);
      await runKoreaGcWorkPool(inventory.map((row,index) => ({row,index})),async ({row,index},{assertActive,fail}) => {
        assertActive();
        await assertUnreferenced({assertActive,fail});
        assertActive();
        const saved = await storage.read(row.key);
        need(saved.found && saved.etag === row.etag && saved.data.length === row.size,'inventory_changed');
        objects[index] = {key:row.key,etag:row.etag,bytes:row.size,sha256:hash(saved.data)};
      });
      plan = checkedPlan({version:1,kind:'korea-failed-source-retirement-plan-v1',market:'korea',target,
        sourceStartJson:Buffer.from(start.data).toString('utf8'),sourceStartSha256:hash(start.data),publication:{...initial.publication,...verification},objects});
      const bytes = koreaStateBytes(plan); await assertUnreferenced();
      try { await storage.write(PLAN_KEY,bytes,{ifNoneMatch:'*'}); } catch {}
      const saved = await storage.read(PLAN_KEY);
      need(saved.found && Buffer.from(saved.data).equals(bytes),'plan_readback');
    }
    const fixed = new Map(plan.objects.map(row => [row.key,row]));
    const remaining = checkedInventory(await storage.list(SOURCE_ROOT));
    need(remaining.every(row => fixed.get(row.key)?.etag === row.etag && fixed.get(row.key)?.bytes === row.size),'plan_inventory_changed');
    report.remainingObjects = remaining.length;
    if (!remaining.length) {
      await assertUnreferenced();
      need((await storage.read(START_KEY)).found === false,'empty_inventory_start_present');
      return {...report,completed:true,status:'already_empty',remainingObjects:0};
    }
    // Only listed survivors need fresh deletion authority; absent planned keys
    // grant no mutation capability. The final full listing still proves empty.
    report.alreadyAbsentObjects = plan.objects.length - remaining.length;
    // Keep the start identity until every paid raw page and receipt is absent.
    const objects = remaining.map(row => fixed.get(row.key))
      .sort((a,b) => Number(a.key === START_KEY) - Number(b.key === START_KEY) || a.key.localeCompare(b.key));
    const collectObject = async (row,{assertActive,fail}) => {
      assertActive();
      await assertUnreferenced({assertActive,fail});
      assertActive();
      const found = await storage.read(row.key);
      if (!found.found) { report.alreadyAbsentObjects++; return; }
      need(found.etag === row.etag && found.data.length === row.bytes && hash(found.data) === row.sha256,'object_changed');
      if (row.key === START_KEY) need((await storage.list(SOURCE_ROOT)).every(item => item.key === START_KEY),'start_not_last');
      await assertUnreferenced({assertActive,fail});
      assertActive();
      const removed = await storage.remove(row.key,{ifMatch:row.etag});
      need(removed?.absent === true && (await storage.read(row.key)).found === false,'delete_unconfirmed');
      if (removed.removed) { report.deletedObjects++; report.deletedBytes += row.bytes; }
      else report.alreadyAbsentObjects++;
      report.remainingObjects--;
      if ((report.deletedObjects + report.alreadyAbsentObjects) % 100 === 0) await onProgress({...report});
    };
    await runKoreaGcWorkPool(objects.filter(row => row.key !== START_KEY),collectObject);
    await runKoreaGcWorkPool(objects.filter(row => row.key === START_KEY),collectObject);
    await assertUnreferenced();
    report.remainingObjects = (await storage.list(SOURCE_ROOT)).length;
    need(report.remainingObjects === 0,'source_not_empty');
    report.completed = true; report.status = 'complete';
  } catch (error) {
    report.status = 'needs_reconciliation';
    Object.assign(report,koreaRetentionFailure(error,'korea_failed_source_gc_operation_failed'));
  }
  return report;
};
}

const collectors = Object.freeze(REVIEWED_FAILED_KOREA_SOURCES.map(fixedCollector));
export async function collectKnownFailedKoreaSource(options = {}) {
  const report = {version:1,kind:'korea-failed-source-retention-report-v1',market:'korea',reviewedSources:collectors.length,
    completed:false,status:'starting',deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,remainingObjects:0,
    acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0,hostWrites:0,sources:[]};
  for (const collect of collectors) {
    const result = await collect(options); report.sources.push(result);
    for (const name of ['deletedObjects','deletedBytes','alreadyAbsentObjects']) report[name] += result[name];
    report.remainingObjects = report.remainingObjects === null || result.remainingObjects === null ? null
      : report.remainingObjects + result.remainingObjects;
    if (!result.completed) {
      report.status = 'needs_reconciliation';
      Object.assign(report,koreaRetentionFailure({message:result.errorCode,storageDiagnostic:result.storageDiagnostic},
        'korea_failed_source_gc_operation_failed'));
      if (report.sources.length < collectors.length) report.remainingObjects = null;
      return report;
    }
  }
  report.completed = true;
  report.status = report.sources.every(source => source.status === 'already_empty') ? 'already_empty' : 'complete';
  return report;
}
