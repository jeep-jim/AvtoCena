import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {koreaSourceRoot,validateKoreaSourceIdentity} from './korea-contract.mjs';
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (v,c) => { if (!v) throw Error('korea_source_disk_' + c); };

/** Preserve each verified private-source object locally during intake. This is
 * a mirror of the exact immutable bytes, not a second provider request. */
export async function createKoreaSourceDiskMirror({identity,directory,storage}) {
  identity = validateKoreaSourceIdentity(identity); const root = koreaSourceRoot(identity);
  need(path.isAbsolute(directory) && path.resolve(directory) === directory,'directory');
  await fs.mkdir(directory,{mode:0o700});
  const relative = key => {
    need(typeof key === 'string' && key.startsWith(root),'key');
    const suffix = key.slice(root.length);
    need(/^(?:start\.json|complete\.json|(?:pages|page-receipts)\/[1-9]\d*\.json)$/.test(suffix),'key');
    return suffix;
  };
  const entries = new Map(); let inventory;
  const remember = async (key,bytes) => {
    const name = relative(key), target = path.join(directory,name), sha256 = hash(bytes);
    await fs.mkdir(path.dirname(target),{mode:0o700,recursive:true});
    if (entries.has(key)) {
      need(entries.get(key).sha256 === sha256 && (await fs.readFile(target)).equals(bytes),'immutable_changed');
    } else {
      await fs.writeFile(target,bytes,{mode:0o400,flag:'wx'});
      need((await fs.readFile(target)).equals(bytes),'readback');
      entries.set(key,{key,name,bytes:bytes.length,sha256});
    }
  };
  const mirrored = Object.freeze({
    async read(key) { relative(key); const bytes = await storage.read(key); if (bytes !== null) await remember(key,bytes); return bytes; },
    async list(prefix) { need(prefix === root,'prefix'); const names = await storage.list(prefix); names.forEach(relative); inventory = names; return names; },
    async create(key,bytes,condition) { relative(key); return storage.create(key,bytes,condition); },
  });
  return {storage:mirrored,async seal(summary) {
    need(summary?.sourceComplete === true && summary.sourceRoot === root && Array.isArray(inventory),'complete');
    need(inventory.length === entries.size && inventory.every(key => entries.has(key)),'inventory');
    const value = {version:1,kind:'korea-local-source-input-v1',identity,sourceRoot:root,summary,
      files:[...entries.values()].sort((a,b) => a.key.localeCompare(b.key))};
    const bytes = Buffer.from(JSON.stringify(value));
    const filename = path.join(directory,'SOURCE_INPUT.json');
    await fs.writeFile(filename,bytes,{mode:0o400,flag:'wx'});
    return {filename,sha256:hash(bytes),directory,summary};
  }};
}

export async function openKoreaSourceDisk({filename,expectedSha256}) {
  need(path.isAbsolute(filename) && path.basename(filename) === 'SOURCE_INPUT.json','input');
  const stat = await fs.lstat(filename); need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1,'input_file');
  const raw = await fs.readFile(filename); need(hash(raw) === expectedSha256,'input_hash');
  const manifest = JSON.parse(raw), identity = validateKoreaSourceIdentity(manifest.identity), root = koreaSourceRoot(identity);
  need(manifest.version === 1 && manifest.kind === 'korea-local-source-input-v1' && manifest.sourceRoot === root
    && manifest.summary?.sourceComplete === true && Array.isArray(manifest.files),'input_manifest');
  const entries = new Map(manifest.files.map(row => [row.key,row]));
  need(entries.size === manifest.files.length,'duplicate_file');
  for (const row of entries.values()) need(row.key === root + row.name &&
    /^(?:start\.json|complete\.json|(?:pages|page-receipts)\/[1-9]\d*\.json)$/.test(row.name)
    && Number.isSafeInteger(row.bytes) && row.bytes > 0 && /^[a-f0-9]{64}$/.test(row.sha256),'file_descriptor');
  const directory = path.dirname(filename);
  return {identity,manifest,storage:Object.freeze({
    async read(key) {
      need(typeof key === 'string' && key.startsWith(root),'read_scope');
      const row = entries.get(key); if (!row) return null;
      const target = path.join(directory,row.name), before = await fs.lstat(target);
      need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1 && before.size === row.bytes,'source_file');
      const bytes = await fs.readFile(target);
      need(bytes.length === row.bytes && hash(bytes) === row.sha256,'source_checksum'); return bytes;
    },
    async list(prefix) { need(prefix === root,'list_scope'); return [...entries.keys()]; },
  })};
}
