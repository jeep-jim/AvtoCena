import {createHash} from 'node:crypto';
import {gzipSync, gunzipSync} from 'node:zlib';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const need = ok => { if (!ok) throw Error('china_change_checkpoint_invalid'); };
const MiB = 1024 * 1024, slots = 512, maxBytes = 4 * MiB;
const host = 's3.regru.cloud', bucket = 'avtocena-staging-8120751';
const prefix = 'migration-staging/full-20261011/';
const tag = value => /^"[a-f0-9]{32}"$/i.test(value ?? '');

// Bounded, replaceable cache only. No live state, generation, list or delete access.
export function privateChangeSlots({environment: env = process.env, fetcher = fetch} = {}) {
  need(env.YC_OBJECT_STORAGE_ENDPOINT === 'https://' + host && env.YC_OBJECT_STORAGE_BUCKET === bucket
    && env.YC_OBJECT_STORAGE_PREFIX === prefix && env.YC_OBJECT_STORAGE_REGION === 'us-east-1'
    && env.YC_OBJECT_STORAGE_ACCESS_KEY_ID && env.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY);
  let owner;
  async function request(index, query = {}, body, headers = {}) {
    need(index === null || (Number.isSafeInteger(index) && index >= 0 && index < slots));
    const method = body === undefined ? 'GET' : 'PUT';
    const path = '/' + bucket + (index === null ? '' : '/' + prefix + 'catalog/market-rebuild/v1/china/change-cache-v1/' + index + '.gz');
    const signed = signRawGcS3Request({method, host, path, query, body:body ?? '', headers,
      region:'us-east-1', accessKeyId:env.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey:env.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY, at:Date.now()});
    const signal = AbortSignal.timeout(15000);
    const res = await fetcher('https://' + host + signed.canonicalPath +
      (signed.canonicalQuery ? '?' + signed.canonicalQuery : ''), {method,headers:signed.headers,body,redirect:'error',signal});
    let size = 0; const chunks = [];
    for await (const part of res.body ?? []) {
      size += part.byteLength; need(size <= maxBytes); chunks.push(Buffer.from(part));
    }
    signal.throwIfAborted();
    return {status:res.status, bytes:Buffer.concat(chunks), etag:res.headers.get('etag')};
  }
  return {
    async verify() {
      const acl = await request(null,{acl:''}); need(acl.status === 200);
      const id = privateOwnerAcl(acl.bytes.toString());
      const policy = await request(null,{policy:''});
      nonGrantingPolicy(policy.status,policy.bytes.toString());
      need(id && (!owner || owner === id)); owner = id;
    },
    async read(i) {
      need(owner && i !== null);
      const acl = await request(i,{acl:''});
      if (acl.status === 404) { need((await request(i)).status === 404); return null; }
      need(acl.status === 200 && privateOwnerAcl(acl.bytes.toString()) === owner);
      const r = await request(i); need(r.status === 200 && tag(r.etag));
      return r;
    },
    async write(i, previous, bytes) {
      need(owner && i !== null && Buffer.isBuffer(bytes) && bytes.length <= maxBytes && (!previous || tag(previous.etag)));
      const condition = previous ? {'if-match':previous.etag.slice(1,-1)} : {'if-none-match':'*'};
      const r = await request(i,{},bytes,{'content-type':'application/octet-stream','x-amz-acl':'private',...condition});
      need(r.status === 200 || r.status === 201);
    }
  };
}

// Reapply only consecutive, nonempty responses. Every offer lookup and the
// final empty response still come from the provider. Never cache credentials.
export function changeCheckpoint({source, storage, checkControl, onProgress = ()=>{}, validatePage}) {
  need(source.complete === true && /^[0-9a-f]{64}$/.test(source.receiptSha256)
    && /^[0-9a-f]{64}$/.test(source.descriptorSha256) && source.manifest.market === 'china');
  const parent = digest(JSON.stringify([source.receiptSha256,source.descriptorSha256,source.manifest]));
  let cursor = source.manifest.source.cursor, index = 0, disabled = false, replay = true;
  let queue = [], pending = [], size = 0, previous, loaded = false, reused = 0;
  const stop = async () => { disabled = true; queue = []; pending = []; await onProgress({phase:'china_change_cache_bypassed'}); };
  async function loadSlot() {
    if (index >= slots) {await stop(); return;}
    await checkControl(true);
    try {
      if (index % 16 === 0) await storage.verify();
      previous = await storage.read(index); loaded = true;
      if (!replay || !previous) {replay = false; return;}
      const block = JSON.parse(gunzipSync(previous.bytes,{maxOutputLength:16*MiB}));
      if (block.parent !== parent) {replay = false; return;}
      const rows = block.rows;
      need(block.index === index && Array.isArray(rows) && rows.length > 0 && rows.length <= 32
        && digest(JSON.stringify([parent,index,rows])) === block.sha256);
      let next = cursor;
      for (const row of rows) {
        need(new Date(row.observedAt).toISOString() === row.observedAt
          && Date.parse(row.observedAt) >= Date.parse(source.manifest.sourceObservedAt)
          && Date.parse(row.observedAt) <= Date.now());
        next = validatePage(row.payload,next); need(next !== null);
      }
      queue = rows;
    } catch {await stop();}
  }
  async function flush() {
    if (disabled || !pending.length) return;
    await checkControl(true);
    try {
      const sha256 = digest(JSON.stringify([parent,index,pending]));
      const bytes = gzipSync(JSON.stringify({parent,index,rows:pending,sha256}));
      need(bytes.length <= maxBytes);
      await storage.write(index,previous,bytes);
      const saved = await storage.read(index);
      need(saved?.bytes.equals(bytes));
    } catch {await stop(); return;}
    index++; pending = []; size = 0; loaded = false;
    await onProgress({phase:'china_change_cache_saved',parts:index});
  }
  return {
    async read(requested) {
      if (disabled) return null;
      need(cursor === requested);
      if (!loaded) await loadSlot();
      if (!queue.length) return null;
      const row = queue.shift(); cursor = validatePage(row.payload,cursor); reused++;
      if (!queue.length) {index++; loaded = false;}
      return row;
    },
    async append(payload, observedAt) {
      if (disabled) return;
      need(loaded && !replay);
      const next = validatePage(payload,cursor);
      if (next === null) {await flush(); return;}
      cursor = next;
      const row = {payload:{meta:{cur_change_id:payload.meta.cur_change_id,next_change_id:next},result:payload.result},observedAt};
      pending.push(row); size += Buffer.byteLength(JSON.stringify(row));
      if (pending.length >= 32 || size >= 3*MiB) await flush();
    },
    count:()=>reused
  };
}
