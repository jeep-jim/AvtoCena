import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createEuropeSourceDiskCapture} from '../scripts/catalog-next/europe-source-disk.mjs';
import {collectEuropeSource,inspectEuropeSourceProgress,verifyEuropeSavedSource} from '../scripts/catalog-next/europe-intake.mjs';
import {createEuropeSourceIdentity,europeSourceBytes,europeSourceKey,europeSourceRoot} from '../scripts/catalog-next/europe-contract.mjs';
import {europeFixture,IDENTITY} from './fixtures/catalog-next-europe-source-fixture.mjs';

const hash = raw => createHash('sha256').update(raw).digest('hex');
async function fixture(t,{partial = false} = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'europe-source-resume-'));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  const directory = path.join(root,'source'),f = europeFixture();
  const capture = await createEuropeSourceDiskCapture({identity:IDENTITY,directory,now:f.now});
  assert.equal(capture.progress.status,'verified_empty');assert.equal(capture.progress.publicationAuthority,false);
  let paired = false;
  const storage = {...capture.storage,async create(key,bytes,condition) {
    await capture.storage.create(key,bytes,condition);
    if (key === europeSourceKey(IDENTITY,'receipt',1)) paired = true;
  }};
  const run = () => collectEuropeSource(f.options({storage,assertEnabled:async () => {
    if (partial && paired) throw Object.assign(Error('synthetic lease GET failure'),{
      storageDiagnostic:{method:'GET',area:'lease',attempts:3,transportCode:'ETIMEDOUT'}});
    return true;
  }}));
  let summary;
  if (partial) await assert.rejects(run,error => {
    assert.equal(error.message,'europe_source_controls_failed');assert.equal(error.storageDiagnostic.area,'lease');return true;
  });
  else summary = await run();
  return {root,directory,f,capture,summary};
}
async function immutableSnapshot(directory) {
  const rows = [];
  for (const entry of await fs.readdir(directory,{recursive:true,withFileTypes:true})) {
    if (!entry.isFile()) continue;
    const filename = path.join(entry.parentPath ?? entry.path,entry.name),raw = await fs.readFile(filename),stat = await fs.stat(filename);
    rows.push({name:path.relative(directory,filename),sha256:hash(raw),ino:stat.ino,mtimeMs:stat.mtimeMs,mode:stat.mode});
  }
  return rows.sort((a,b) => a.name.localeCompare(b.name));
}
async function replacePrivate(filename,mutate) {
  const before = await fs.readFile(filename);await fs.chmod(filename,0o600);
  const value = mutate(JSON.parse(before));
  await fs.writeFile(filename,filename.endsWith('SOURCE_INPUT.json') ? Buffer.from(JSON.stringify(value)) : europeSourceBytes(value));
  await fs.chmod(filename,0o400);
}

test('a lease failure after a complete page pair resumes only the next page in the same native source identity',async t => {
  const x = await fixture(t,{partial:true}),before = await immutableSnapshot(x.directory),requests = x.f.requests.length;
  const progress = await inspectEuropeSourceProgress({identity:IDENTITY,storage:x.capture.storage,now:x.f.now});
  assert.equal(progress.status,'verified_partial');assert.equal(progress.pages,1);assert.equal(progress.count,3);
  assert.equal(progress.nextPage,2);assert.equal(progress.sourceComplete,false);assert.equal(progress.completeSha256,null);
  assert.equal(progress.publicationAuthority,false);assert.equal(progress.absenceBasedDeletions,false);
  assert.equal(x.f.requests.length,requests);assert.deepEqual(await immutableSnapshot(x.directory),before);
  await assert.rejects(() => verifyEuropeSavedSource({identity:IDENTITY,storage:x.capture.storage,now:x.f.now}),/complete_missing/);
  const resumed = await createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now});
  assert.deepEqual(resumed.progress,progress);assert.deepEqual(await immutableSnapshot(x.directory),before);
  const summary = await collectEuropeSource(x.f.options({storage:resumed.storage}));
  assert.deepEqual(x.f.requestedPages(),[1,2]);assert.equal(summary.count,6);assert.equal(summary.pages,2);assert.equal(summary.sourceComplete,true);
  const after = await immutableSnapshot(x.directory);
  for (const row of before) assert.deepEqual(after.find(value => value.name === row.name),row);
  const local = await resumed.seal(summary);assert.equal(local.summary.completeSha256,summary.completeSha256);
  assert.equal(x.f.writes().length,0);x.f.assertProtected();
});

test('a completed unsealed capture reopens without supplier I/O and preserves the original complete bytes',async t => {
  const x = await fixture(t),before = await immutableSnapshot(x.directory),requests = x.f.requests.length;
  x.f.advance(1000);
  const reopened = await createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now});
  assert.equal(reopened.progress.status,'verified_complete');assert.equal(reopened.progress.completeSha256,x.summary.completeSha256);
  const summary = await collectEuropeSource(x.f.options({storage:reopened.storage}));
  assert.equal(x.f.requests.length,requests);assert.deepEqual(await immutableSnapshot(x.directory),before);
  const local = await reopened.seal(summary);assert.equal(local.summary.checkedAt,x.f.now());
});

test('an existing sealed SOURCE_INPUT is reused byte-for-byte when only observation status and checkedAt differ',async t => {
  const x = await fixture(t),local = await x.capture.seal(x.summary),raw = await fs.readFile(local.filename);
  const before = await immutableSnapshot(x.directory);x.f.advance(60000);
  const reopened = await createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now});
  const summary = await collectEuropeSource(x.f.options({storage:reopened.storage}));
  assert.notEqual(summary.checkedAt,x.summary.checkedAt);
  const reused = await reopened.seal({...summary,status:'complete_reverified'});
  assert.deepEqual(reused,local);assert.deepEqual(await fs.readFile(local.filename),raw);
  assert.deepEqual(await immutableSnapshot(x.directory),before);assert.deepEqual(x.f.requestedPages(),[1,2]);
  const again = await reopened.seal(summary);assert.deepEqual(again,local);
  await assert.rejects(() => reopened.seal({...summary,count:summary.count + 1}),/summary_binding/);
  await assert.rejects(() => reopened.storage.create(europeSourceKey(IDENTITY,'page',3),Buffer.from('{}'),{ifNoneMatch:'*'}),/source_disk_create/);
});

test('another run, attempt or producer cannot adopt the existing local prefix',async t => {
  for (const change of [{runId:'47000000002'},{attempt:'2'},{producerSha:'b'.repeat(40)}]) {
    await t.test(Object.keys(change)[0],async t => {
      const x = await fixture(t,{partial:true}),before = await immutableSnapshot(x.directory);
      const identity = createEuropeSourceIdentity({runId:IDENTITY.runId,attempt:IDENTITY.attempt,producerSha:IDENTITY.producerSha,scope:IDENTITY.scope,...change});
      await assert.rejects(() => createEuropeSourceDiskCapture({identity,directory:x.directory,now:x.f.now}),/saved_identity/);
      assert.deepEqual(await immutableSnapshot(x.directory),before);assert.deepEqual(x.f.requestedPages(),[1]);
    });
  }
});

test('orphans, modified page bytes, broken receipt chain and future records are rejected without repairing a prefix',async t => {
  const cases = [
    ['orphan',async x => fs.unlink(path.join(x.directory,'page-receipts/1.json')),/orphan_page/],
    ['page bytes',async x => replacePrivate(path.join(x.directory,'pages/1.json'),value => {
      value.result[0].data.price++;return value;
    }),/saved_page_binding/],
    ['receipt chain',async x => replacePrivate(path.join(x.directory,'page-receipts/1.json'),value => {
      value.previousReceiptSha256 = 'a'.repeat(64);return value;
    }),/saved_chain/],
    ['future record',async x => replacePrivate(path.join(x.directory,'page-receipts/1.json'),value => {
      value.recordedAt = '2027-01-01T00:00:00.000Z';return value;
    }),/saved_time_order/],
  ];
  for (const [name,mutate,code] of cases) await t.test(name,async t => {
    const x = await fixture(t,{partial:true});await mutate(x);const before = await immutableSnapshot(x.directory);
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),code);
    assert.deepEqual(await immutableSnapshot(x.directory),before);assert.deepEqual(x.f.requestedPages(),[1]);
  });
});

test('capture reuse rejects symlinks, hardlinks and nonprivate directory permissions',async t => {
  await t.test('root symlink',async t => {
    const x = await fixture(t,{partial:true}),link = path.join(x.root,'linked');await fs.symlink(x.directory,link);
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:link,now:x.f.now}),/source_disk_directory/);
  });
  await t.test('page directory symlink',async t => {
    const x = await fixture(t,{partial:true}),outside = path.join(x.root,'outside');
    await fs.rename(path.join(x.directory,'pages'),outside);await fs.symlink(outside,path.join(x.directory,'pages'));
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),/source_disk_directory/);
  });
  await t.test('page symlink',async t => {
    const x = await fixture(t,{partial:true}),outside = path.join(x.root,'outside.json'),page = path.join(x.directory,'pages/1.json');
    await fs.rename(page,outside);await fs.symlink(outside,page);
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),/source_list_failed/);
  });
  await t.test('hardlink',async t => {
    const x = await fixture(t,{partial:true});await fs.link(path.join(x.directory,'pages/1.json'),path.join(x.root,'linked.json'));
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),/source_read_failed/);
  });
  await t.test('shared directory',async t => {
    const x = await fixture(t,{partial:true});await fs.chmod(x.directory,0o755);
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),/source_disk_directory/);
  });
});

test('sealed descriptor structural binding is checked before reopening and never silently replaced',async t => {
  for (const [name,mutate] of [
    ['count',value => {value.summary.count++;return value;}],
    ['identity',value => {value.identity.attempt = '2';return value;}],
    ['file digest',value => {value.files[0].sha256 = '0'.repeat(64);return value;}],
    ['extra file',value => {value.files.push({...value.files[0]});return value;}],
  ]) await t.test(name,async t => {
    const x = await fixture(t),local = await x.capture.seal(x.summary);await replacePrivate(local.filename,mutate);
    const before = await immutableSnapshot(x.directory);
    await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),/input_binding/);
    assert.deepEqual(await immutableSnapshot(x.directory),before);assert.deepEqual(x.f.requestedPages(),[1,2]);
  });
});

test('a fake sealed descriptor cannot promote a valid partial source to completion',async t => {
  const x = await fixture(t,{partial:true}),summary = await inspectEuropeSourceProgress({identity:IDENTITY,storage:x.capture.storage,now:x.f.now});
  const filename = path.join(x.directory,'SOURCE_INPUT.json');
  const fake = {version:1,kind:'europe-local-source-input-v1',identity:IDENTITY,sourceRoot:europeSourceRoot(IDENTITY),
    summary:{...summary,sourceComplete:true},files:[]};
  await fs.writeFile(filename,JSON.stringify(fake),{mode:0o400,flag:'wx'});const before = await fs.readFile(filename);
  await assert.rejects(() => createEuropeSourceDiskCapture({identity:IDENTITY,directory:x.directory,now:x.f.now}),/input_binding/);
  assert.deepEqual(await fs.readFile(filename),before);assert.deepEqual(x.f.requestedPages(),[1]);
});
