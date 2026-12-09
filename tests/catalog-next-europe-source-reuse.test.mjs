import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createEuropeSourceDiskCapture,openEuropeSourceDisk} from '../scripts/catalog-next/europe-source-disk.mjs';
import {collectEuropeSource,openEuropeSavedSource} from '../scripts/catalog-next/europe-intake.mjs';
import {saveEuropeSourceArchive,europeSourceArchiveKey} from '../scripts/catalog-next/europe-source-archive.mjs';
import {restoreEuropeCompleteSource,validateEuropeCompleteSourceReference} from '../scripts/catalog-next/europe-source-reuse.mjs';
import {europeSourceKey,europeSourceRoot,createEuropeSourceIdentity} from '../scripts/catalog-next/europe-contract.mjs';
import {europeImmutableKey} from '../scripts/catalog-next/europe-reg-keys.mjs';
import {buildEuropeGeneration} from '../scripts/catalog-next/europe-generation.mjs';
import {validateEuropeGenerationReference} from '../scripts/catalog-next/europe-state.mjs';
import {europeFixture,IDENTITY,START} from './fixtures/catalog-next-europe-source-fixture.mjs';
import {europeSyntheticRow,europeSyntheticPrepared,europeSyntheticSemantics,europeSyntheticDelivery,
  europeFixtureDigest} from './fixtures/catalog-next-europe-generation-fixture.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const hour = 3600000;
async function fixture(t,{completeDelay = 0} = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'europe-source-reuse-'));t.after(() => fs.rm(root,{recursive:true,force:true}));
  const pages = {1:{result:[europeSyntheticRow('1001'),europeSyntheticRow('1002',{history:{claims:[{amount:0}]}})],meta:{page:1,next_page:2}},
    2:{result:[europeSyntheticRow('1003',{history:null}),europeSyntheticRow('1004',{inspection:{mileage:0}})],meta:{page:2,next_page:null}}};
  const f = europeFixture({pages}),capture = await createEuropeSourceDiskCapture({identity:IDENTITY,directory:path.join(root,'producer'),now:f.now});
  const localStorage = {...capture.storage,async create(key,value,condition) {
    await capture.storage.create(key,value,condition);
    if (key === europeSourceKey(IDENTITY,'receipt',2)) f.advance(completeDelay);
  }};
  const summary = await collectEuropeSource(f.options({storage:localStorage,deadlineAt:new Date(Date.parse(START) + 5 * hour).toISOString()}));
  const local = await capture.seal(summary),objects = new Map();let creates = 0;
  const storage = {
    async read(key) {return objects.has(key) ? Buffer.from(objects.get(key)) : null;},
    async create(key,value,condition) {
      europeImmutableKey(key);assert.deepEqual(condition,{ifNoneMatch:'*'});creates++;
      if (objects.has(key)) throw Error('synthetic_exists');objects.set(key,Buffer.from(value));
    },
    async list(prefix) {assert.equal(prefix,europeSourceRoot(IDENTITY));return [...objects.keys()].filter(key => key.startsWith(prefix));},
  };
  const saved = await saveEuropeSourceArchive({identity:IDENTITY,local,storage,assertAuthority:async () => true,clock:f.now});
  const reference = {version:1,kind:'europe-complete-source-reuse-v1',identity:IDENTITY,
    archiveReceiptSha256:saved.receiptSha256,pages:summary.pages,count:summary.count};
  const events = [],reads = [],hooks = {read:null,authority:null},deadlineAt = () => new Date(Date.parse(f.now()) + 5 * hour).toISOString();
  const reader = {async read(key,options) {
    assert.equal(events.at(-1)?.kind,'authority','each actual source GET needs a fresh authority check');
    assert.ok(Number.isSafeInteger(options.deadlineAt));reads.push(key);events.push({kind:'read',key});
    if (hooks.read) await hooks.read(key,options);
    return storage.read(key);
  },get create() {assert.fail('source create must not be accessed');},get list() {assert.fail('source discovery must not be accessed');}};
  const authority = async () => {events.push({kind:'authority'});return hooks.authority ? hooks.authority() : true;};
  return {root,f,pages,summary,local,saved,reference,objects,reads,events,hooks,creates:() => creates,
    options:() => ({reference,storage:reader,outputDirectory:path.join(root,'restored'),assertAuthority:authority,
      deadlineAt:deadlineAt(),clock:f.now})};
}
const snapshot = objects => [...objects].map(([key,value]) => [key,hash(value)]).sort();

test('an explicitly pinned old complete source restores into a new generation without rebinding source identities or requesting the supplier',async t => {
  const x = await fixture(t),before = snapshot(x.objects),creates = x.creates();
  const restored = await restoreEuropeCompleteSource(x.options());
  assert.deepEqual(restored.identity,IDENTITY);assert.equal(restored.sourceRoot,europeSourceRoot(IDENTITY));
  assert.equal(restored.sourceReceiptSha256,x.summary.completeSha256);assert.equal(restored.archiveReceiptSha256,x.saved.receiptSha256);
  assert.equal(restored.sourceObservedAt,x.summary.completedAt);assert.deepEqual(await fs.readFile(restored.local.filename),await fs.readFile(x.local.filename));
  const opened = await openEuropeSourceDisk({filename:restored.local.filename,expectedSha256:restored.local.sha256});
  const source = await openEuropeSavedSource({identity:restored.identity,storage:opened.storage,now:x.f.now});
  const rows = [];for await (const row of source.rows()) rows.push(row);assert.deepEqual(rows,[...x.pages[1].result,...x.pages[2].result]);
  const owner = {runId:'47000000002',attempt:'1',revision:'b'.repeat(40)},generationId = `gen_europe_${owner.runId}_${owner.attempt}`;
  const receipt = {market:'europe',capturedAt:x.f.now(),runtimeSha:'c'.repeat(40),calculationVersion:'d'.repeat(64),
    encyclopedia:{indexSha256:'e'.repeat(64)},files:[{file:'data/catalog-editorial/current.json',sha256:'f'.repeat(64)}]};
  const fx = {market:'europe',pricingAsOf:x.f.now(),rates:{AED:25}};
  const generation = await buildEuropeGeneration({source,context:{receipt,receiptSha256:europeFixtureDigest(receipt)},
    fxBatch:{receipt:fx,receiptSha256:europeFixtureDigest(fx)},semanticModels:[],generationId,outputDirectory:path.join(x.root,'new-generation'),
    prepareOffer:europeSyntheticPrepared,createSemantics:europeSyntheticSemantics,deliveryTariff:europeSyntheticDelivery});
  assert.equal(generation.manifest.generationId,generationId);assert.deepEqual(generation.manifest.source.identity,IDENTITY);
  assert.equal(generation.manifest.source.sourceRoot,europeSourceRoot(IDENTITY));assert.equal(generation.manifest.rows,4);
  assert.equal(generation.queryIndex.binding.sourceRunId,IDENTITY.runId);assert.equal(generation.queryIndex.binding.generationId,generationId);
  const details = new DatabaseSync(generation.paths.details,{readOnly:true});
  try {
    const full = JSON.parse(details.prepare('SELECT full_json FROM offers LIMIT 1').get().full_json);
    assert.equal(full.market,'europe');assert.equal(full.operational.provider,'auto_api_mobilede');
    assert.equal(generation.manifest.source.receiptSha256,restored.sourceReceiptSha256);
  } finally {details.close();}
  const reference = validateEuropeGenerationReference({generationId,manifestSha256:generation.manifestSha256,
    sourceObservedAt:restored.sourceObservedAt,sourceRoot:restored.sourceRoot,sourceReceiptSha256:restored.sourceReceiptSha256,owner});
  assert.equal(reference.owner.runId,owner.runId);assert.notEqual(reference.owner.runId,IDENTITY.runId);
  assert.deepEqual(x.f.requestedPages(),[1,2]);assert.equal(x.creates(),creates);assert.deepEqual(snapshot(x.objects),before);
  assert.ok(x.reads.every(key => key === europeSourceArchiveKey(IDENTITY) || x.saved.receipt.parts.some(part => part.key === key)));
});

test('a completed local restore is reused only with its original pinned descriptor and without downloading parts again',async t => {
  const x = await fixture(t),options = x.options(),first = await restoreEuropeCompleteSource(options);
  const raw = await fs.readFile(first.local.filename),stat = await fs.stat(first.local.filename);x.reads.length = 0;x.f.advance(1000);
  const second = await restoreEuropeCompleteSource({...options,clock:x.f.now});
  assert.deepEqual(second,first);assert.deepEqual(await fs.readFile(first.local.filename),raw);
  const after = await fs.stat(first.local.filename);assert.equal(after.ino,stat.ino);assert.equal(after.mtimeMs,stat.mtimeMs);
  assert.ok(x.reads.length > 0 && x.reads.every(key => key === europeSourceArchiveKey(IDENTITY)));
  await fs.chmod(first.local.filename,0o600);const changed = JSON.parse(raw);changed.summary.checkedAt=x.f.now();
  await fs.writeFile(first.local.filename,JSON.stringify(changed));await fs.chmod(first.local.filename,0o400);
  await assert.rejects(() => restoreEuropeCompleteSource(options),/input_hash/);assert.deepEqual(x.f.requestedPages(),[1,2]);
});

test('freshness uses immutable complete.completedAt, accepts under 48 hours and rejects future or expired complete before part downloads',async t => {
  const x = await fixture(t,{completeDelay:2 * hour}),completed = Date.parse(x.summary.completedAt);
  x.f.setTime(new Date(completed + 48 * hour - 1).toISOString());
  assert.ok(Date.parse(x.f.now()) - Date.parse(x.summary.observedAt) > 48 * hour);
  const restored = await restoreEuropeCompleteSource(x.options());assert.equal(restored.sourceObservedAt,x.summary.completedAt);
  for (const age of [-1,48 * hour,49 * hour]) {
    x.f.setTime(new Date(completed + age).toISOString());x.reads.length = 0;
    await assert.rejects(() => restoreEuropeCompleteSource({...x.options(),outputDirectory:path.join(x.root,'age-' + age)}),/source_age/);
    assert.deepEqual(x.reads,[europeSourceArchiveKey(IDENTITY)]);
  }
});

test('missing, differently pinned or corrupt archives never fall back to intake or leave a restored partial directory',async t => {
  for (const name of ['missing','receipt hash','producer','totals','part']) await t.test(name,async t => {
    const x = await fixture(t),options = x.options();
    if (name === 'missing') x.objects.delete(europeSourceArchiveKey(IDENTITY));
    if (name === 'receipt hash') options.reference = {...x.reference,archiveReceiptSha256:'0'.repeat(64)};
    if (name === 'producer') options.reference = {...x.reference,identity:createEuropeSourceIdentity({runId:IDENTITY.runId,
      attempt:IDENTITY.attempt,producerSha:'b'.repeat(40),scope:IDENTITY.scope})};
    if (name === 'totals') options.reference = {...x.reference,count:x.reference.count + 1};
    if (name === 'part') x.objects.get(x.saved.receipt.parts[0].key)[0] ^= 1;
    const before = snapshot(x.objects),creates=x.creates();
    await assert.rejects(() => restoreEuropeCompleteSource(options),/^Error: europe_/);
    await assert.rejects(() => fs.stat(options.outputDirectory),/ENOENT/);
    assert.deepEqual(snapshot(x.objects),before);assert.equal(x.creates(),creates);assert.deepEqual(x.f.requestedPages(),[1,2]);
  });
});

test('a malformed reference or absent/expired deadline cannot read storage; authority denial stops immediately before GET',async t => {
  const x = await fixture(t);
  for (const reference of [{...x.reference,unexpected:true},{...x.reference,pages:0},{...x.reference,count:1.5},
    {...x.reference,kind:'china-source'},{...x.reference,identity:{...IDENTITY,market:'china'}}]) {
    assert.throws(() => validateEuropeCompleteSourceReference(reference),/^Error: europe_/);
    await assert.rejects(() => restoreEuropeCompleteSource({...x.options(),reference}),/^Error: europe_/);
  }
  await assert.rejects(() => restoreEuropeCompleteSource({...x.options(),deadlineAt:undefined}),/reuse_deadline/);
  await assert.rejects(() => restoreEuropeCompleteSource({...x.options(),deadlineAt:x.f.now()}),/reuse_deadline/);
  assert.equal(x.reads.length,0);
  x.hooks.authority=()=>false;await assert.rejects(() => restoreEuropeCompleteSource(x.options()),/reuse_authority/);assert.equal(x.reads.length,0);
  const denied=Error('europe_state_lease_lost');x.hooks.authority=()=>{throw denied;};
  await assert.rejects(() => restoreEuropeCompleteSource(x.options()),error=>error===denied);assert.equal(x.reads.length,0);
});

test('an in-flight GET cannot extend the overall deadline and an existing partial folder is never repaired',async t => {
  const x = await fixture(t),options=x.options();x.hooks.read=()=>x.f.setTime(options.deadlineAt);
  await assert.rejects(() => restoreEuropeCompleteSource(options),/reuse_deadline/);
  assert.equal(x.reads.length,1);await assert.rejects(()=>fs.stat(options.outputDirectory),/ENOENT/);
  x.hooks.read=null;x.f.setTime(x.summary.completedAt);await fs.mkdir(options.outputDirectory,{mode:0o700});
  await fs.writeFile(path.join(options.outputDirectory,'unverified'),Buffer.from('synthetic partial'),{mode:0o400});
  await assert.rejects(() => restoreEuropeCompleteSource(x.options()),/ENOENT/);
  assert.deepEqual(await fs.readdir(options.outputDirectory),['unverified']);assert.deepEqual(x.f.requestedPages(),[1,2]);
});
