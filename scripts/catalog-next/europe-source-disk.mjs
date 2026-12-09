import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {europeSourceRoot,validateEuropeSourceIdentity} from './europe-contract.mjs';
import {inspectEuropeSourceProgress,verifyEuropeSavedSource} from './europe-intake.mjs';
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (v,c) => { if (!v) throw Error('europe_source_disk_' + c); };
const sameFile = (a,b) => a.ino === b.ino && a.dev === b.dev && a.size === b.size
  && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;

const summaryBinding = value => {
  need(value && typeof value === 'object' && !Array.isArray(value),'summary');
  const {checkedAt,status,...binding} = value;
  need(typeof status === 'string' && typeof checkedAt === 'string' && Number.isFinite(Date.parse(checkedAt)),'summary');
  return binding;
};

/** Open or create the private local capture for the same logical K1 identity.
 * Existing pairs are fully verified before reuse. No remote storage, cross-run
 * rebinding, orphan repair or replacement of sealed bytes is supported. */
export async function createEuropeSourceDiskCapture({identity,directory,now = () => new Date().toISOString()}) {
  identity = validateEuropeSourceIdentity(identity); const root = europeSourceRoot(identity);
  need(path.isAbsolute(directory) && path.resolve(directory) === directory,'directory');
  let created = false;
  try {await fs.mkdir(directory,{mode:0o700});created = true;}
  catch (error) {if (error?.code !== 'EEXIST') throw error;}
  const directories = new Map(),uid = process.getuid?.();
  const checkDirectory = async name => {
    const target = path.join(directory,name),stat = await fs.lstat(target),prior = directories.get(name);
    need(stat.isDirectory() && !stat.isSymbolicLink() && (stat.mode & 0o077) === 0
      && (uid === undefined || stat.uid === uid) && await fs.realpath(target) === target
      && (!prior || stat.ino === prior.ino && stat.dev === prior.dev),'directory');
    directories.set(name,{ino:stat.ino,dev:stat.dev});
  };
  await checkDirectory('');
  if (created) {
    await fs.mkdir(path.join(directory,'pages'),{mode:0o700});
    await fs.mkdir(path.join(directory,'page-receipts'),{mode:0o700});
  }
  await checkDirectory('pages');await checkDirectory('page-receipts');
  const readLocal = async name => {
    await checkDirectory('');if (name.includes('/')) await checkDirectory(path.dirname(name));
    const target = path.join(directory,name);let handle;
    try {handle = await fs.open(target,constants.O_RDONLY | constants.O_NOFOLLOW);}
    catch (error) {if (error?.code === 'ENOENT') return null;throw error;}
    try {
      const before = await handle.stat();
      need(before.isFile() && before.nlink === 1 && before.size > 0 && (before.mode & 0o277) === 0
        && (uid === undefined || before.uid === uid),'source_file');
      const bytes = await handle.readFile(),after = await handle.stat(),named = await fs.lstat(target);
      need(bytes.length === before.size && sameFile(before,after) && sameFile(before,named) && !named.isSymbolicLink(),'source_changed');
      return bytes;
    } finally {await handle.close();}
  };
  let sealedBytes = await readLocal('SOURCE_INPUT.json'),sealed = sealedBytes !== null;
  const entries = new Map();
  const relative = key => {
    need(typeof key === 'string' && key.startsWith(root),'key');
    const suffix = key.slice(root.length);
    need(/^(?:start\.json|complete\.json|(?:pages|page-receipts)\/[1-9]\d*\.json)$/.test(suffix),'key');
    return suffix;
  };
  const storage = Object.freeze({
    async read(key) {
      const name = relative(key),bytes = await readLocal(name);if (bytes === null) return null;
      const sha256 = hash(bytes),previous = entries.get(key);
      need(!previous || previous.sha256 === sha256 && previous.bytes === bytes.length,'immutable_changed');
      entries.set(key,{key,name,bytes:bytes.length,sha256}); return bytes;
    },
    async list(prefix) {
      need(prefix === root,'prefix');await checkDirectory('');const names = [];
      for (const item of await fs.readdir(directory,{withFileTypes:true})) {
        if (item.name === 'SOURCE_INPUT.json' && sealed && item.isFile() && !item.isSymbolicLink()) continue;
        if (['pages','page-receipts'].includes(item.name)) {
          need(item.isDirectory() && !item.isSymbolicLink(),'source_directory');
          await checkDirectory(item.name);
          for (const child of await fs.readdir(path.join(directory,item.name),{withFileTypes:true})) {
            need(child.isFile() && !child.isSymbolicLink(),'source_file');
            const key = root + item.name + '/' + child.name; relative(key); names.push(key);
          }
        } else {
          need(item.isFile() && !item.isSymbolicLink(),'source_file');
          const key = root + item.name; relative(key); names.push(key);
        }
      }
      return names.sort();
    },
    async create(key,bytes,condition) {
      const name = relative(key);
      need(!sealed && bytes instanceof Uint8Array && bytes.length > 0 && condition?.ifNoneMatch === '*'
        && Object.keys(condition).length === 1,'create');
      await checkDirectory('');if (name.includes('/')) await checkDirectory(path.dirname(name));
      const handle = await fs.open(path.join(directory,name),constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,0o400);
      try {await handle.writeFile(bytes);} finally {await handle.close();}
      need((await storage.read(key)).equals(Buffer.from(bytes)),'readback');
    },
  });
  const files = () => [...entries.values()].sort((a,b) => a.key.localeCompare(b.key));
  const checkedSeal = async verified => {
    need(sealedBytes !== null && (await readLocal('SOURCE_INPUT.json'))?.equals(sealedBytes),'input_changed');
    let value;try {value = JSON.parse(sealedBytes);} catch {throw Error('europe_source_disk_input_json');}
    need(Buffer.from(JSON.stringify(value)).equals(sealedBytes)
      && isDeepStrictEqual(Object.keys(value).sort(),['files','identity','kind','sourceRoot','summary','version'])
      && value.version === 1 && value.kind === 'europe-local-source-input-v1'
      && isDeepStrictEqual(validateEuropeSourceIdentity(value.identity),identity) && value.sourceRoot === root
      && verified.sourceComplete === true && isDeepStrictEqual(summaryBinding(value.summary),summaryBinding(verified))
      && isDeepStrictEqual(value.files,files()),'input_binding');
    return {filename:path.join(directory,'SOURCE_INPUT.json'),sha256:hash(sealedBytes),directory,summary:value.summary};
  };
  const progress = await inspectEuropeSourceProgress({identity,storage,now});
  if (sealed) await checkedSeal(progress);
  return {storage,progress,async seal(summary) {
    need(summary?.sourceComplete === true && summary.sourceRoot === root,'complete');
    const verified = await verifyEuropeSavedSource({identity,storage,now});
    need(isDeepStrictEqual(summaryBinding(summary),summaryBinding(verified)),'summary_binding');
    const inventory = await storage.list(root);
    for (const key of inventory) need(await storage.read(key),'inventory_missing');
    need(inventory.length === entries.size && inventory.every(key => entries.has(key)),'inventory');
    if (sealed) return checkedSeal(verified);
    const value = {version:1,kind:'europe-local-source-input-v1',identity,sourceRoot:root,summary,
      files:files()};
    const bytes = Buffer.from(JSON.stringify(value)),filename = path.join(directory,'SOURCE_INPUT.json');
    await fs.writeFile(filename,bytes,{mode:0o400,flag:'wx'}); need((await fs.readFile(filename)).equals(bytes),'readback');
    sealedBytes = bytes;sealed = true; return {filename,sha256:hash(bytes),directory,summary};
  }};
}

/** Preserve each verified private-source object locally during intake. This is
 * a mirror of the exact immutable bytes, not a second provider request. */
export async function createEuropeSourceDiskMirror({identity,directory,storage}) {
  identity = validateEuropeSourceIdentity(identity); const root = europeSourceRoot(identity);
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
    const value = {version:1,kind:'europe-local-source-input-v1',identity,sourceRoot:root,summary,
      files:[...entries.values()].sort((a,b) => a.key.localeCompare(b.key))};
    const bytes = Buffer.from(JSON.stringify(value));
    const filename = path.join(directory,'SOURCE_INPUT.json');
    await fs.writeFile(filename,bytes,{mode:0o400,flag:'wx'});
    return {filename,sha256:hash(bytes),directory,summary};
  }};
}

export async function openEuropeSourceDisk({filename,expectedSha256}) {
  need(path.isAbsolute(filename) && path.basename(filename) === 'SOURCE_INPUT.json','input');
  const stat = await fs.lstat(filename); need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1,'input_file');
  const raw = await fs.readFile(filename); need(hash(raw) === expectedSha256,'input_hash');
  const manifest = JSON.parse(raw), identity = validateEuropeSourceIdentity(manifest.identity), root = europeSourceRoot(identity);
  need(manifest.version === 1 && manifest.kind === 'europe-local-source-input-v1' && manifest.sourceRoot === root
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
