import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createKoreaSourceDiskCapture,openKoreaSourceDisk} from '../scripts/catalog-next/korea-source-disk.mjs';
import {collectKoreaSource,openKoreaSavedSource,verifyKoreaSavedSource} from '../scripts/catalog-next/korea-intake.mjs';
import {saveKoreaSourceArchive,restoreKoreaSourceArchive,readKoreaSourceArchiveReceipt,
  checkedKoreaSourceArchiveReceipt,koreaSourceArchiveKey,KOREA_SOURCE_ARCHIVE_PART_BYTES} from '../scripts/catalog-next/korea-source-archive.mjs';
import {koreaObjectKey,koreaImmutableKey,koreaObjectPrefix} from '../scripts/catalog-next/korea-reg-keys.mjs';
import {koreaFixture,IDENTITY,START,SYNTHETIC_PAGES} from './fixtures/catalog-next-korea-source-fixture.mjs';
import {koreaSourceRoot,koreaSourceKey} from '../scripts/catalog-next/korea-contract.mjs';
import {koreaGenerationFixture} from './fixtures/catalog-next-korea-generation-fixture.mjs';
import {savePrivateKoreaGeneration} from '../scripts/catalog-next/korea-private-generation.mjs';
import {createPrivateKoreaGenerationStorage} from '../scripts/catalog-next/korea-private-storage.mjs';
import {collectKoreaGeneration} from '../scripts/catalog-next/korea-generation-gc.mjs';
import {koreaGenerationRoot,KOREA_STATE_ROOT} from '../scripts/catalog-next/korea-state.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const bytes = value => Buffer.from(JSON.stringify(value) + '\n');
const clock = () => START;
const authority = async () => true;

function remoteStore() {
  const objects = new Map(),events = [],hooks = {beforeCreate:null,afterCreate:null,read:null};
  let active = 0,peak = 0;
  const read = async (key,options) => {
    koreaObjectKey(key);events.push({op:'read',key});
    const value = hooks.read ? await hooks.read(key,options) : undefined;
    if (value !== undefined) return value;
    const row = objects.get(key);return row ? {found:true,etag:row.etag,data:Buffer.from(row.data)} : {found:false,etag:null,data:null};
  };
  const write = async (key,value,condition,options) => {
    koreaObjectKey(key);assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(value instanceof Uint8Array);
    events.push({op:'create',key}); active++;peak = Math.max(peak,active);
    try {
      await hooks.beforeCreate?.(key,value,options);
      if (objects.has(key)) throw Object.assign(Error('synthetic_conflict'),{storageDiagnostic:{method:'PUT',area:'source',attempts:1,httpStatus:412}});
      objects.set(key,{data:Buffer.from(value),etag:'"' + digest(value) + '"'});
      await hooks.afterCreate?.(key,value);
    } finally {active--;}
  };
  const list = async prefix => {
    koreaObjectPrefix(prefix);events.push({op:'list',key:prefix});
    return [...objects].filter(([key]) => key.startsWith(prefix)).map(([key,row]) => ({key,size:row.data.length,etag:row.etag}));
  };
  const storage = {
    async read(key,options) {return (await read(key,options)).data;},
    async create(key,value,condition,options) {koreaImmutableKey(key);return write(key,value,condition,options);},
    async list(prefix) {return (await list(prefix)).map(row => row.key);},
  };
  return {objects,events,hooks,storage,peak:() => peak,active:() => active,
    full:{read,write,list,assertPrivateBucket:async () => ({verified:true}),
      async remove(key,condition) {
        koreaImmutableKey(key);events.push({op:'remove',key});const row = objects.get(key);
        if (!row) return {removed:false,absent:true};assert.equal(condition.ifMatch,row.etag);objects.delete(key);return {removed:true,absent:true};
      }}};
}
async function captured(t,{pages = SYNTHETIC_PAGES} = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'korea-archive-test-'));t.after(() => fs.rm(directory,{recursive:true,force:true}));
  const f = koreaFixture({pages}),capture = await createKoreaSourceDiskCapture({identity:IDENTITY,directory:path.join(directory,'source')});
  const summary = await collectKoreaSource({...f.options(),storage:capture.storage});
  const local = await capture.seal(summary);
  return {f,capture,summary,local,directory};
}
const save = (x,r,extra = {}) => saveKoreaSourceArchive({identity:IDENTITY,local:x.local,storage:r.storage,assertAuthority:authority,clock,...extra});

test('local K1 capture has no remote object dependency and keeps exact source, history, receipts and SOURCE_INPUT bytes',async t => {
  const x = await captured(t),r = remoteStore();
  assert.equal(x.f.writes().length,0);assert.deepEqual(x.f.requestedPages(),[1,2]);assert.equal(r.events.length,0);
  const input = JSON.parse(await fs.readFile(x.local.filename));assert.equal(input.kind,'korea-local-source-input-v1');assert.equal(input.version,1);
  assert.equal(input.files.length,6);assert.equal(input.summary.completeSha256,x.summary.completeSha256);
  await assert.rejects(() => x.capture.storage.create(koreaSourceKey(IDENTITY,'page',3),Buffer.from('{}'),{ifNoneMatch:'*'}),/source_disk_create/);
  const saved = await save(x,r),root = koreaSourceRoot(IDENTITY);
  assert.equal(saved.sourceReceiptSha256,x.summary.completeSha256);assert.equal(saved.receipt.parts.length,1);
  assert.ok([...r.objects.keys()].every(key => key === koreaSourceArchiveKey(IDENTITY) || key.startsWith(root + 'packed/')));
  assert.equal(r.events.filter(event => event.op === 'create').at(-1).key,koreaSourceArchiveKey(IDENTITY));
  const restored = await restoreKoreaSourceArchive({identity:IDENTITY,storage:r.storage,outputDirectory:path.join(x.directory,'restored'),
    expectedSourceReceiptSha256:x.summary.completeSha256,expectedReceiptSha256:saved.receiptSha256,clock});
  assert.deepEqual(await fs.readFile(restored.local.filename),await fs.readFile(x.local.filename));
  for (const file of input.files) assert.deepEqual(await fs.readFile(path.join(restored.local.directory,file.name)),await fs.readFile(path.join(x.local.directory,file.name)));
  const opened = await openKoreaSourceDisk({filename:restored.local.filename,expectedSha256:restored.local.sha256});
  const source = await openKoreaSavedSource({identity:IDENTITY,storage:opened.storage,now:clock}),rows = [];
  for await (const row of source.rows()) rows.push(row);
  assert.deepEqual(rows,[...SYNTHETIC_PAGES[1].result,...SYNTHETIC_PAGES[2].result]);
  assert.equal(source.complete.observedAt,START);assert.deepEqual(x.f.requestedPages(),[1,2]);x.f.assertProtected();
});

test('local corruption, incomplete collection and foreign keys cannot become a durable source archive',async t => {
  const x = await captured(t),r = remoteStore();
  assert.throws(() => koreaObjectKey('catalog/market-rebuild/v1/china/runs/1/1/source/packed/0.gz'),/storage_key/);
  assert.throws(() => koreaObjectKey(koreaSourceRoot(IDENTITY) + 'packed/../accepted.json'),/storage_key/);
  await fs.chmod(path.join(x.local.directory,'pages/1.json'),0o600);
  const raw = await fs.readFile(path.join(x.local.directory,'pages/1.json'));raw[raw.length - 2] = 120;
  await fs.writeFile(path.join(x.local.directory,'pages/1.json'),raw);
  await assert.rejects(() => save(x,r),/korea_source_read_failed/);assert.equal(r.objects.size,0);
  await assert.rejects(() => x.capture.storage.read('catalog/market-rebuild/v1/china/runs/1/1/source/start.json'),/source_disk_key/);
  const f = koreaFixture(),capture = await createKoreaSourceDiskCapture({identity:IDENTITY,directory:path.join(x.directory,'partial')});
  await assert.rejects(() => capture.seal({sourceComplete:false,sourceRoot:koreaSourceRoot(IDENTITY)}),/source_disk_complete/);
  assert.equal(f.requests.length,0);
});

test('packed readback failure retains safe diagnostics and cannot write PACKED_COMPLETE',async t => {
  const x = await captured(t),r = remoteStore();
  r.hooks.read = key => {
    if (key.includes('/packed/')) throw Object.assign(Error('private URL token and body'),{storageDiagnostic:{method:'GET',area:'source',attempts:3,transportCode:'ECONNRESET'}});
  };
  await assert.rejects(() => save(x,r),error => {
    assert.equal(error.message,'korea_immutable_readback_failed');assert.equal(error.storageDiagnostic.transportCode,'ECONNRESET');
    assert.equal(error.immutableDiagnostic.readback,'failed');assert.equal(error.archiveDiagnostic.phase,'parts');
    assert.doesNotMatch(JSON.stringify(error),/private|token|body/);return true;
  });
  assert.equal(r.events.filter(event => event.op === 'create').length,1);assert.ok(!r.objects.has(koreaSourceArchiveKey(IDENTITY)));
  assert.equal(r.active(),0);
});

test('lost create acknowledgement settles exact parts and complete without repeating conditional writes',async t => {
  const x = await captured(t),r = remoteStore();
  r.hooks.afterCreate = () => {throw Object.assign(Error('synthetic_lost_ack'),{storageDiagnostic:{method:'PUT',area:'source',attempts:1,transportCode:'ETIMEDOUT'}});};
  const saved = await save(x,r);assert.equal(saved.receipt.parts.length,1);
  assert.equal(r.events.filter(event => event.op === 'create').length,2);
  assert.ok(r.objects.has(koreaSourceArchiveKey(IDENTITY)));
});

test('archive receipt refuses wrong identity, scope, source proof, part keys, sizes and logical file sets',async t => {
  const x = await captured(t),r = remoteStore(),saved = await save(x,r);
  const mutations = [
    value => {value.identity.producerSha = 'b'.repeat(40);},
    value => {value.identity.scope.year_from = 2014;},
    value => {value.sourceReceiptSha256 = '0'.repeat(64);},
    value => {value.parts[0].key = value.parts[0].key.replace('/korea/','/china/');},
    value => {value.parts[0].rawBytes++;},
    value => {value.files[1].name = '../accepted.json';},
    value => {value.files[1].offset++;},
    value => {value.files.pop();},
  ];
  for (const mutate of mutations) {
    const value = structuredClone(saved.receipt);mutate(value);
    assert.throws(() => checkedKoreaSourceArchiveReceipt(value,{identity:IDENTITY}),/^Error: korea_/);
  }
  await assert.rejects(() => readKoreaSourceArchiveReceipt({identity:IDENTITY,storage:r.storage,expectedSourceReceiptSha256:'0'.repeat(64)}),/expected_source/);
});

test('multiple 8MiB parts preserve byte boundaries with four uploads maximum and no remote raw pages',async t => {
  const text = 'x'.repeat(300000),pages = Object.fromEntries(Array.from({length:6},(_,i) => [i + 1,{result:Array.from({length:20},(_,j) => ({inner_id:String(10000 + i*20 + j),data:{year:2015,history:{amount:0},unknownText:text}})),meta:{page:i + 1,next_page:i === 5 ? null : i + 2}}]));
  const x = await captured(t,{pages}),r = remoteStore(),waiting = [];let released = false;
  r.hooks.beforeCreate = key => {
    if (!key.includes('/packed/') || released) return;
    return new Promise(resolve => {waiting.push(resolve);if (waiting.length === 4) {released = true;for (const done of waiting) done();}});
  };
  const saved = await save(x,r);
  assert.ok(saved.receipt.parts.length >= 5);assert.equal(r.peak(),4);
  for (const part of saved.receipt.parts.slice(0,-1)) assert.equal(part.rawBytes,KOREA_SOURCE_ARCHIVE_PART_BYTES);
  const restored = await restoreKoreaSourceArchive({identity:IDENTITY,storage:r.storage,outputDirectory:path.join(x.directory,'restored'),expectedReceiptSha256:saved.receiptSha256,clock});
  assert.equal(restored.local.summary.count,120);assert.equal(restored.local.summary.pages,6);
  assert.deepEqual(await fs.readFile(path.join(restored.local.directory,'pages/6.json')),await fs.readFile(path.join(x.local.directory,'pages/6.json')));
  assert.equal(r.events.filter(event => event.op === 'create' && /\/(?:pages|page-receipts)\//.test(event.key)).length,0);
});

test('corrupt remote part cannot produce a restored local complete source',async t => {
  const x = await captured(t),r = remoteStore(),saved = await save(x,r),part = saved.receipt.parts[0];
  r.objects.get(part.key).data[0] ^= 1;
  const directory = path.join(x.directory,'broken');
  await assert.rejects(() => restoreKoreaSourceArchive({identity:IDENTITY,storage:r.storage,outputDirectory:directory,expectedReceiptSha256:saved.receiptSha256,clock}),/part_hash/);
  await assert.rejects(() => fs.stat(directory),/ENOENT/);
});

async function preparedGeneration(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'korea-archive-gc-'));t.after(() => fs.rm(directory,{recursive:true,force:true}));
  const generation = await koreaGenerationFixture({outputDirectory:path.join(directory,'generation')}),r = remoteStore();
  const capture = await createKoreaSourceDiskCapture({identity:IDENTITY,directory:path.join(directory,'source')});
  for (const [key,value] of generation.fixture.objects)
    if (key.startsWith(koreaSourceRoot(IDENTITY))) await capture.storage.create(key,value,{ifNoneMatch:'*'});
  const summary = await verifyKoreaSavedSource({identity:IDENTITY,storage:capture.storage,now:clock});
  const local = await capture.seal(summary),archive = await save({local},r);
  const built = await generation.build(),owner = {runId:IDENTITY.runId,attempt:IDENTITY.attempt,revision:IDENTITY.producerSha};
  const files = Object.fromEntries([...Object.values(built.manifest.files).map(file => file.name),'query.sqlite','GENERATION.json']
    .map(name => [name,path.join(directory,'generation',name)]));
  const runtimeSha = generation.args.context.receipt.runtimeSha;
  const stored = await savePrivateKoreaGeneration({storage:createPrivateKoreaGenerationStorage({owner,storage:r.full}),owner,files,
    binding:{market:'korea',generationId:built.manifest.generationId,runtimeSha,
      sourceDescriptorSha256:digest(await fs.readFile(files['SOURCE.json'])),generationManifestSha256:built.manifestSha256},assertAuthority:authority});
  const reference = {generationId:built.manifest.generationId,manifestSha256:built.manifestSha256,
    sourceObservedAt:built.manifest.sourceObservedAt,pricingAsOf:built.manifest.pricingAsOf,
    sourceRoot:koreaSourceRoot(IDENTITY),sourceReceiptSha256:summary.completeSha256,receiptSha256:stored.receiptSha256,runtimeSha,owner};
  const hostEvents = [],host = {runtimeSha,async call(operation,input) {
    hostEvents.push({operation,input});
    if (operation === 'observe') return {pointer:{current:{generationId:'gen_korea_47000000002_1',manifestSha256:'f'.repeat(64)},rollback:null},pointerSha256:'f'.repeat(64)};
    assert.equal(operation,'retire');assert.deepEqual(input.generation,{generationId:reference.generationId,manifestSha256:reference.manifestSha256});
    return {removed:true,generation:input.generation};
  }};
  const options = {storage:r.full,reference,witness:{syntheticAcceptedPublication:'successor'},host,
    assertUnreferenced:async () => ({sourceRoots:[]})};
  return {r,archive,reference,hostEvents,options};
}

test('retirement of a real prepared generation follows its packed source inventory, persists a plan and resumes from absent objects',async t => {
  const x = await preparedGeneration(t),root = koreaGenerationRoot(x.reference),sourceRoot = x.reference.sourceRoot;
  const keys = [...x.r.objects.keys()],protectedKey = KOREA_STATE_ROOT + 'accepted.json',sentinel = Buffer.from('synthetic protected current');
  x.r.objects.set(protectedKey,{data:sentinel,etag:'"protected"'});
  const result = await collectKoreaGeneration(x.options);
  assert.equal(result.completed,true);assert.equal(result.deletedObjects,keys.length);assert.equal(result.alreadyAbsentObjects,0);
  assert.deepEqual(x.r.objects.get(protectedKey).data,sentinel);
  assert.equal([...x.r.objects.keys()].filter(key => key.startsWith(root) || key.startsWith(sourceRoot)).length,0);
  const deletes = x.r.events.filter(event => event.op === 'remove'),completeIndex = deletes.findIndex(event => event.key === koreaSourceArchiveKey(IDENTITY));
  for (const part of x.archive.receipt.parts) assert.ok(deletes.findIndex(event => event.key === part.key) < completeIndex);
  const firstDelete = x.r.events.findIndex(event => event.op === 'remove'),planWrite = x.r.events.findIndex(event => event.op === 'create' && event.key.includes('/gc/plans/'));
  assert.ok(planWrite >= 0 && planWrite < firstDelete);assert.equal(x.hostEvents[0].operation,'observe');assert.equal(x.hostEvents[1].operation,'retire');
  const again = await collectKoreaGeneration(x.options);assert.equal(again.completed,true);assert.equal(again.deletedObjects,0);
  assert.equal(again.alreadyAbsentObjects,keys.length);assert.equal(x.r.events.filter(event => event.op === 'remove').length,deletes.length);
});

test('retirement refuses an unbound packed receipt or mixed raw inventory before host retirement and deletes',async t => {
  const x = await preparedGeneration(t),key = koreaSourceArchiveKey(IDENTITY),original = Buffer.from(x.r.objects.get(key).data);
  const changed = JSON.parse(original);changed.sourceReceiptSha256 = '0'.repeat(64);x.r.objects.get(key).data = bytes(changed);
  await assert.rejects(() => collectKoreaGeneration(x.options),/source_binding/);
  assert.equal(x.hostEvents.length,0);assert.equal(x.r.events.filter(event => event.op === 'remove').length,0);
  x.r.objects.get(key).data = original;
  x.r.objects.set(koreaSourceKey(IDENTITY,'start'),{data:Buffer.from(x.archive.receipt.startJson),etag:'"unexpected"'});
  await assert.rejects(() => collectKoreaGeneration(x.options),/source_inventory/);
  assert.equal(x.hostEvents.length,0);assert.equal(x.r.events.filter(event => event.op === 'remove').length,0);
});
