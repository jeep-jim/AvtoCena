import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createKoreaState} from '../scripts/catalog-next/korea-state.mjs';
import {createPrivateKoreaGenerationStorage} from '../scripts/catalog-next/korea-private-storage.mjs';
import {savePrivateKoreaGeneration, restorePrivateKoreaGeneration} from '../scripts/catalog-next/korea-private-generation.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');

test('Korea restores an immutable prepared generation after canonical state serialization', async t => {
  const directory = await fs.realpath(await fs.mkdtemp(path.join(tmpdir(), 'korea-owner-')));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const objects = new Map();
  const storage = {
    async assertPrivateBucket() { return {verified: true}; },
    async write(key, bytes, condition) {
      assert.deepEqual(condition, {ifNoneMatch: '*'});
      assert.equal(objects.has(key), false);
      objects.set(key, Buffer.from(bytes));
    },
    async read(key) {
      const data = objects.get(key);
      return data ? {found: true, etag: '"' + hash(data) + '"', data} : {found: false, etag: null, data: null};
    },
  };
  const owner = {runId: '101', attempt: '1', revision: 'a'.repeat(40)};
  const generationId = 'gen_korea_101_1', runtimeSha = 'b'.repeat(40);
  const sourceObservedAt = '2026-12-11T17:00:00.000Z';
  const files = {};
  for (const name of ['DISPOSITIONS.ndjson', 'FILTER_SEMANTICS.json', 'FX_RECEIPT.json', 'GENERATION.json',
    'RECONCILIATION.json', 'RUNTIME_CONTEXT.json', 'SOURCE.json', 'details.sqlite', 'query.sqlite', 'reports.sqlite']) {
    files[name] = path.join(directory, name);
    await fs.writeFile(files[name], name === 'details.sqlite' ? 'fixture'.repeat(1000) : name);
  }
  const archive = createPrivateKoreaGenerationStorage({owner, storage});
  const manifestSha256 = hash('GENERATION.json');
  const {receiptSha256, receipt} = await savePrivateKoreaGeneration({storage: archive, owner, files,
    binding: {market: 'korea', generationId, runtimeSha,
      sourceDescriptorSha256: hash('SOURCE.json'), generationManifestSha256: manifestSha256}});
  const state = createKoreaState({storage, now: () => sourceObservedAt});
  const lease = await state.acquireLease({owner, previous: await state.read('lease'), nonce: 'e'.repeat(32),
    expiresAt: '2026-12-11T17:10:00.000Z'});
  await state.reserve({lease, previousAccepted: await state.read('accepted'), nonce: 'd'.repeat(32),
    candidate: {owner, generationId, runtimeSha, sourceObservedAt, manifestSha256, receiptSha256}});
  const {candidate} = (await state.read('intent')).value;
  assert.deepEqual(candidate.owner, receipt.owner);
  assert.notDeepEqual(Object.keys(candidate.owner), Object.keys(receipt.owner));
  const outputDirectory = path.join(directory, 'restored');
  const args = {storage: archive, owner: candidate.owner, expectedReceiptSha256: candidate.receiptSha256,
    outputDirectory, names: ['details.sqlite', 'reports.sqlite', 'GENERATION.json']};
  for (const invalid of [{...owner, revision: 'f'.repeat(40)}, {...owner, extra: true}, {...owner, attempt: 1}])
    await assert.rejects(restorePrivateKoreaGeneration({...args, owner: invalid}), /korea_generation_receipt_identity/);
  await assert.rejects(restorePrivateKoreaGeneration({...args, expectedReceiptSha256: '0'.repeat(64)}),
    /korea_generation_receipt_checksum/);
  await assert.rejects(fs.stat(outputDirectory), {code: 'ENOENT'});
  const before = structuredClone(objects);
  const restored = await restorePrivateKoreaGeneration(args);
  assert.equal(restored.receiptSha256, receiptSha256);
  assert.deepEqual(restored.receipt, receipt);
  for (const name of args.names) assert.deepEqual(await fs.readFile(restored.paths[name]), await fs.readFile(files[name]));
  assert.deepEqual(structuredClone(objects), before);
});
