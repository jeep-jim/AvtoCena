import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, statfs, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {CHINA_CUTOVER_52121925920, CHINA_CUTOVER_52333824895} from './china-cutover-evidence.mjs';
import {createPrivateChinaGenerationStorage} from './generation-storage.mjs';
import {restorePrivateChinaGeneration} from './private-generation.mjs';

const mode = process.argv[2];
assert.ok(process.argv.length === 2 || (process.argv.length === 3 && mode === '52333824895'),
  'unsupported China archive verification profile');
const expected = mode ? CHINA_CUTOVER_52333824895 : CHINA_CUTOVER_52121925920;
const names = ['GENERATION.json', 'SOURCE.json', 'details.sqlite', 'query.sqlite',
  'FILTER_SEMANTICS.json', 'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'];
const temp = process.env.RUNNER_TEMP;
let directory;
let phase = 'runner_space';
let storageReads = 0;
const report = {kind: 'china-rollback-storage-verification-v1', generationId: expected.previousId, completed: false,
  storageWrites: 0};
try {
  const disk = await statfs(temp);
  assert.ok(disk.bsize * disk.bavail > 12_000_000_000);
  directory = await mkdtemp(path.join(temp, 'china-rollback-'));
  phase = 'storage_restore';
  const transport = createPrivateChinaGenerationStorage({
    owner: expected.previousOwner,
    fetcher: async (url, options) => {
      assert.equal(options?.method, 'GET');
      assert.equal(new URL(url).origin, 'https://s3.regru.cloud');
      storageReads++;
      return fetch(url, {...options, redirect: 'error'});
    },
  });
  const {receipt, paths} = await restorePrivateChinaGeneration({
    storage: {assertPrivateBucket: transport.assertPrivateBucket, getBinary: transport.getBinary},
    owner: expected.previousOwner,
    expectedReceiptSha256: expected.previousReceipt,
    outputDirectory: path.join(directory, 'generation'),
    names,
  });
  phase = 'identity';
  assert.equal(receipt.binding.sourceDescriptorSha256, expected.previousDescriptor);
  assert.equal(receipt.binding.generationManifestSha256, expected.previousManifest);
  const manifest = JSON.parse(await readFile(paths['GENERATION.json'], 'utf8'));
  assert.equal(manifest.market, 'china');
  assert.equal(manifest.prepared, true);
  assert.equal(manifest.generationId, expected.previousId);
  assert.equal(manifest.runtimeSha, expected.previousRuntime);
  assert.equal(manifest.source.sourceObservedAt, expected.previousObservedAt);
  assert.equal(manifest.rows, expected.previousRows);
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
    rows: manifest.rows, sourceObservedAt: expected.previousObservedAt,
    manifestSha256: expected.previousManifest, receiptSha256: expected.previousReceipt});
} catch (error) {
  const allowed = /^(?:china_generation_storage_|china_private_generation_)[a-z_]+$/;
  report.failure = allowed.test(error?.message) ? error.message : phase;
  process.exitCode = 1;
} finally {
  if (directory) await rm(directory, {recursive: true, force: true});
  report.storageReads = storageReads;
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(temp, 'china-rollback-storage-report.json'), JSON.stringify(report) + '\n',
    {flag: 'wx', mode: 0o600});
  console.log(JSON.stringify(report));
}
