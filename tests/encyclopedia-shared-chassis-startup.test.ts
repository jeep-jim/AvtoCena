import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const sample = {version: 1, kind: 'shared-chassis-drive', rows: [{status: 'unknown'}]};
const sha256 = createHash('sha256').update(JSON.stringify(sample)).digest('hex');
const pin = {version: 1, sha256};
const failed = {message: 'shared_chassis_startup_failed'};
async function fixture(t: TestContext) {
  await import('./helpers/server-only-hook.mjs');
  const {ensureSharedChassis} = await import('../apps/web/lib/encyclopedia/shared-chassis-startup');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'chassis-startup-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const dir = path.join(root, 'knowledge', 'encyclopedia');
  const index = path.join(dir, 'calculation-v1.json');
  const file = path.join(dir, 'shared-chassis-' + sha256 + '.json');
  await fs.mkdir(dir, {recursive: true});
  await fs.writeFile(index, 'retained', {mode: 0o400});
  const reads: string[] = [];
  const reader = {driver: 'object' as const, async readJson<T>(key: string, fallback: T) {
    reads.push(key);
    assert.equal(fallback, null);
    return sample as T;
  }};
  return {ensureSharedChassis, root, dir, index, file, reads, reader};
}

test('cold startup restores one pinned private revision and warm startup stays local', async t => {
  const {ensureSharedChassis, root, dir, index, file, reads, reader} = await fixture(t);
  await ensureSharedChassis(root, pin, reader);
  await ensureSharedChassis(root, pin, reader);
  assert.deepEqual(reads, ['knowledge/encyclopedia/v1/shared-chassis-drive/revisions/' + sha256 + '.json']);
  assert.equal(await fs.readFile(file, 'utf8'), JSON.stringify(sample));
  assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
  assert.equal(await fs.readFile(index, 'utf8'), 'retained');
  assert.deepEqual((await fs.readdir(dir)).sort(), ['calculation-v1.json', path.basename(file)]);
});

test('startup fails closed on missing, altered or unreadable private data without leaking details', async t => {
  const {ensureSharedChassis, root, dir, reader} = await fixture(t);
  for (const value of [null, {...sample, rows: []}, {version: 1}]) {
    await assert.rejects(ensureSharedChassis(root, pin, {...reader, readJson: async <T>() => value as T}), failed);
  }
  await assert.rejects(ensureSharedChassis(root, pin, {...reader, readJson: async () => {throw Error('private');}}), failed);
  await assert.rejects(ensureSharedChassis(root, pin, {...reader, driver: 'local'}), failed);
  assert.deepEqual(await fs.readdir(dir), ['calculation-v1.json']);
});

test('bad pins, corrupt local copies and absent host index fail before any object request', async t => {
  const {ensureSharedChassis, root, index, file, reads, reader} = await fixture(t);
  await assert.rejects(ensureSharedChassis(root, {...pin, sha256: '../bad'}, reader), failed);
  await fs.writeFile(file, '{broken', {mode: 0o600});
  await assert.rejects(ensureSharedChassis(root, pin, reader), failed);
  await fs.unlink(file);
  await fs.unlink(index);
  await assert.rejects(ensureSharedChassis(root, pin, reader), failed);
  assert.deepEqual(reads, []);
});
