import 'server-only';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {getDataRoot, getJsonStorage, type JsonStorage} from '../data';
import revision from './shared-chassis-revision.json';

type Reader = Pick<JsonStorage, 'driver' | 'readJson'>;

function verifiedBody(value: any, sha: string) {
  const body = JSON.stringify(value);
  if (value?.version !== 1 || value.kind !== 'shared-chassis-drive' || !Array.isArray(value.rows)
      || createHash('sha256').update(body).digest('hex') !== sha) throw Error('invalid_revision');
  return body;
}

async function verifyFile(file: string, sha: string) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || (stat.mode & 0o077)) throw Error('unsafe_revision');
  verifiedBody(JSON.parse(await fs.readFile(file, 'utf8')), sha);
}

// One private object per cold container, before Next starts serving. The
// calculation index is a separate, immutable bind managed by the release host.
export async function ensureSharedChassis(root = getDataRoot(), pin = revision, reader?: Reader) {
  try {
    const sha = pin.sha256;
    if (pin.version !== 1 || !/^[a-f0-9]{64}$/.test(sha)) throw Error('invalid_pin');
    const dir = path.join(root, 'knowledge', 'encyclopedia');
    if (!(await fs.lstat(path.join(dir, 'calculation-v1.json'))).isFile()) throw Error('missing_index');
    const file = path.join(dir, 'shared-chassis-' + sha + '.json');
    try {
      await verifyFile(file, sha);
      return;
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error;
    }
    const storage = reader ?? getJsonStorage();
    if (storage.driver !== 'object') throw Error('object_required');
    const key = 'knowledge/encyclopedia/v1/shared-chassis-drive/revisions/' + sha + '.json';
    const body = verifiedBody(await storage.readJson(key, null), sha);
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      await fs.writeFile(temp, body, {mode: 0o600, flag: 'wx'});
      await verifyFile(temp, sha);
      await fs.rename(temp, file);
    } finally {
      await fs.rm(temp, {force: true});
    }
  } catch {
    // Storage errors and parse diagnostics can include private object contents.
    throw Error('shared_chassis_startup_failed');
  }
}
