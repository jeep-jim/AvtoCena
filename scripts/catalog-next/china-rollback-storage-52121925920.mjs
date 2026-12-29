import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, statfs, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {CHINA_CUTOVER_52121925920, CHINA_CUTOVER_52333824895, CHINA_CUTOVER_52474414565} from './china-cutover-evidence.mjs';
import {createPrivateChinaGenerationStorage} from './generation-storage.mjs';
import {restorePrivateChinaGeneration} from './private-generation.mjs';

const mode = process.argv[2];
const active = mode === '52333824895-active' || mode === '52474414565-active';
assert.ok(process.argv.length === 2 || (process.argv.length === 3 && (mode === '52333824895' || active)),
  'unsupported China archive verification profile');
const profile = mode === '52474414565-active' ? CHINA_CUTOVER_52474414565
  : mode ? CHINA_CUTOVER_52333824895 : CHINA_CUTOVER_52121925920;
const expected = active
  ? {id: profile.activeId, manifest: profile.activeManifest, receipt: profile.activeReceipt,
    descriptor: profile.activeDescriptor, runtime: profile.activeRuntime, observedAt: profile.activeObservedAt,
    rows: profile.activeRows, owner: profile.activeOwner}
  : {id: profile.previousId, manifest: profile.previousManifest, receipt: profile.previousReceipt,
    descriptor: profile.previousDescriptor, runtime: profile.previousRuntime, observedAt: profile.previousObservedAt,
    rows: profile.previousRows, owner: profile.previousOwner};
const names = ['GENERATION.json', 'SOURCE.json', 'details.sqlite', 'query.sqlite',
  'FILTER_SEMANTICS.json', 'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'];
const temp = process.env.RUNNER_TEMP;
let directory;
let phase = 'runner_space';
let storageReads = 0;
const reportName = active ? 'china-active-storage-report.json' : 'china-rollback-storage-report.json';
const report = {kind: active ? 'china-active-storage-verification-v1' : 'china-rollback-storage-verification-v1',
  generationId: expected.id, completed: false, storageWrites: 0};
if (active) Object.assign(report, {cutoverAuthorized: false, deletionPermitted: false});
try {
  const disk = await statfs(temp);
  assert.ok(disk.bsize * disk.bavail > 12_000_000_000);
  directory = await mkdtemp(path.join(temp, 'china-rollback-'));
  phase = 'storage_restore';
  const transport = createPrivateChinaGenerationStorage({
    owner: expected.owner,
    fetcher: async (url, options) => {
      assert.equal(options?.method, 'GET');
      assert.equal(new URL(url).origin, 'https://s3.regru.cloud');
      storageReads++;
      return fetch(url, {...options, redirect: 'error'});
    },
  });
  const {receipt, paths} = await restorePrivateChinaGeneration({
    storage: {assertPrivateBucket: transport.assertPrivateBucket, getBinary: transport.getBinary},
    owner: expected.owner,
    expectedReceiptSha256: expected.receipt,
    outputDirectory: path.join(directory, 'generation'),
    names,
  });
  phase = 'identity';
  assert.equal(receipt.binding.sourceDescriptorSha256, expected.descriptor);
  assert.equal(receipt.binding.generationManifestSha256, expected.manifest);
  const manifest = JSON.parse(await readFile(paths['GENERATION.json'], 'utf8'));
  assert.equal(manifest.market, 'china');
  assert.equal(manifest.prepared, true);
  assert.equal(manifest.generationId, expected.id);
  assert.equal(manifest.runtimeSha, expected.runtime);
  assert.equal(manifest.source.sourceObservedAt, expected.observedAt);
  assert.equal(manifest.rows, expected.rows);
  if (active) {
    assert.equal(manifest.source.cursor, profile.activeCursor);
    assert.equal(receipt.binding.runtimeSha, expected.runtime);
    assert.equal(receipt.binding.generationId, expected.id);
  }
  phase = 'sqlite';
  for (const name of ['details.sqlite', 'query.sqlite']) {
    const db = new DatabaseSync(paths[name], {readOnly: true});
    try {
      assert.equal(db.prepare('PRAGMA quick_check(1)').get()?.quick_check, 'ok');
    } finally {
      db.close();
    }
  }
  Object.assign(report, {completed: true, filesVerified: names.length, sqliteVerified: 2,
    rows: manifest.rows, sourceObservedAt: expected.observedAt,
    manifestSha256: expected.manifest, receiptSha256: expected.receipt});
} catch (error) {
  const allowed = /^(?:china_generation_storage_|china_private_generation_)[a-z_]+$/;
  report.failure = allowed.test(error?.message) ? error.message : phase;
  process.exitCode = 1;
} finally {
  if (directory) await rm(directory, {recursive: true, force: true});
  report.storageReads = storageReads;
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(temp, reportName), JSON.stringify(report) + '\n',
    {flag: 'wx', mode: 0o600});
  console.log(JSON.stringify(report));
}
