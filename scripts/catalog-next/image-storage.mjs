import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {request as httpsRequest} from 'node:https';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {types} from 'node:util';
import {signRawGcS3Request, signImmutableS3FilePut, parseRawGcS3Delete} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';

const HOST = 's3.regru.cloud', BUCKET = 'avtocena-staging-8120751';
const PREFIX = 'migration-staging/full-20261011/', REGION = 'us-east-1';
const HASH = /^[a-f0-9]{64}$/, ETAG = /^"[a-f0-9]{32}"$/;
const need = (value, code) => { if (!value) throw Error('china_image_storage_' + code); };
const same = (a, b) => a.dev === b.dev && a.ino === b.ino && a.size === b.size
  && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
const TRANSPORT_CAUSES = new Set(['UNKNOWN', 'TIME_LIMIT', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN',
  'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'EPIPE', 'ABORT_ERR', 'ERR_STREAM_PREMATURE_CLOSE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET']);
const ownData = (value, key) => {
  if (!value || typeof value !== 'object' || types.isProxy(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};

/** Only finite transport facts may leave this private storage boundary. */
export function checkedChinaImageStorageFailure(value) {
  const fields = ['version', 'kind', 'method', 'target', 'part', 'phase', 'cause'];
  need(value && typeof value === 'object' && !types.isProxy(value)
    && [Object.prototype, null].includes(Object.getPrototypeOf(value)), 'failure_evidence');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  need(Reflect.ownKeys(descriptors).length === fields.length
    && fields.every(key => descriptors[key] && Object.hasOwn(descriptors[key], 'value')), 'failure_evidence');
  const row = Object.fromEntries(fields.map(key => [key, descriptors[key].value]));
  need(row.version === 1 && row.kind === 'china-image-storage-failure-v1'
    && ['GET', 'HEAD', 'PUT', 'POST'].includes(row.method) && ['bucket', 'image'].includes(row.target)
    && ['acl', 'policy', 'object', 'delete'].includes(row.part) && ['headers', 'body'].includes(row.phase)
    && TRANSPORT_CAUSES.has(row.cause)
    && (row.part !== 'object' || row.target === 'image' && ['GET', 'HEAD', 'PUT'].includes(row.method))
    && (row.part !== 'policy' || row.target === 'bucket' && row.method === 'GET')
    && (row.part !== 'acl' || row.method === 'GET')
    && (row.part !== 'delete' || row.target === 'bucket' && row.method === 'POST')
    && (row.method !== 'PUT' || row.target === 'image' && row.part === 'object')
    && (row.method !== 'POST' || row.target === 'bucket' && row.part === 'delete')
    && (row.method !== 'HEAD' || row.target === 'image' && row.part === 'object'), 'failure_evidence');
  return Object.freeze(row);
}

/** A progressing immutable PUT may take longer than fetch's response-header
 * deadline. Use the native HTTPS writable so the existing idle AbortSignal,
 * backpressure and workflow deadline govern this one upload. No retry,
 * redirect, alternate origin or TLS override is introduced. */
export async function putChinaImageHttps(url, options, requestImpl = httpsRequest) {
  const target = new URL(url);
  need(target.origin === 'https://' + HOST && !target.username && !target.password && !target.search && !target.hash
    && new RegExp('^/' + BUCKET + '/' + PREFIX + 'catalog/market-rebuild/v1/china/code-images/'
      + '[a-f0-9]{40}/[a-f0-9]{32}/[a-f0-9]{64}/image\\.tar\\.gz$').test(target.pathname)
    && options.method === 'PUT' && options.redirect === 'error' && options.signal instanceof AbortSignal
    && typeof options.body?.[Symbol.asyncIterator] === 'function', 'upload_request');
  let outgoing, response, rejectedResponse;
  const responseReady = new Promise((resolve, reject) => {
    outgoing = requestImpl(target, {method: 'PUT', headers: options.headers, signal: options.signal,
      agent: false, maxHeaderSize: 16 * 1024}, incoming => {
      const headers = new Headers();
      for (let index = 0; index < incoming.rawHeaders.length; index += 2)
        headers.append(incoming.rawHeaders[index], incoming.rawHeaders[index + 1]);
      response = {status: incoming.statusCode, headers, body: incoming, url: target.href, redirected: false};
      // An early refusal must remain a definite refusal, not an ambiguous lost
      // creation acknowledgement that could authorize nonce-object cleanup.
      if (!outgoing.writableFinished && ![200, 201].includes(incoming.statusCode)) {
        rejectedResponse = {...response, body: []}; outgoing.destroy(); resolve(rejectedResponse);
      } else {
        incoming.on('error', () => {}); // The caller consumes/rejects the body after the PUT finishes.
        resolve(response);
      }
    });
    outgoing.once('error', reject);
    outgoing.once('close', () => {
      if (!response) reject(Object.assign(Error('image_response_incomplete'), {code: 'ERR_STREAM_PREMATURE_CLOSE'}));
    });
  });
  if (!outgoing) return responseReady;
  const upload = pipeline(Readable.from(options.body, {objectMode: false, highWaterMark: 64 * 1024}), outgoing);
  const [received, sent] = await Promise.allSettled([responseReady, upload]);
  if (rejectedResponse) return rejectedResponse;
  if (received.status === 'rejected' || sent.status === 'rejected') {
    outgoing.destroy(); response?.body.destroy();
    throw received.status === 'rejected' ? received.reason : sent.reason;
  }
  return received.value;
}

const imageFetcher = (url, options) => options.method === 'PUT'
  ? putChinaImageHttps(url, options) : globalThis.fetch(url, options);

/** One sealed code image, one create-only nonce/hash key. No list, arbitrary
 * key, URL, or general delete capability is exposed. The host receives only a
 * short-lived signature for this exact GET, never the storage master secret. */
export function createPrivateChinaImageStorage({runtimeSha, nonce, descriptor, environment = process.env,
  fetcher = imageFetcher, assertAuthority, onProgress = () => {}, now = Date.now}) {
  need(/^[a-f0-9]{40}$/.test(runtimeSha ?? '') && /^[a-f0-9]{32}$/.test(nonce ?? '')
    && descriptor?.name === 'image.tar' && HASH.test(descriptor.sha256 ?? '') && HASH.test(descriptor.compressedSha256 ?? '')
    && [descriptor.bytes, descriptor.compressedBytes].every(value => Number.isSafeInteger(value) && value > 0), 'binding');
  need([fetcher, assertAuthority, onProgress, now].every(value => typeof value === 'function'), 'capability');
  descriptor = Object.freeze({...descriptor});
  for (const [key, value] of Object.entries({YC_OBJECT_STORAGE_ENDPOINT: 'https://' + HOST,
    YC_OBJECT_STORAGE_REGION: REGION, YC_OBJECT_STORAGE_BUCKET: BUCKET, YC_OBJECT_STORAGE_PREFIX: PREFIX}))
    need(environment[key] === value, 'configuration');
  const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID, secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
    && typeof secretAccessKey === 'string' && secretAccessKey.length > 0 && secretAccessKey.length <= 1024
    && !/[\r\n\x00]/.test(secretAccessKey), 'credentials');
  const key = `catalog/market-rebuild/v1/china/code-images/${runtimeSha}/${nonce}/${descriptor.compressedSha256}/image.tar.gz`;
  const physical = '/' + BUCKET + '/' + PREFIX + key;
  const metadata = {'x-amz-meta-runtime-sha': runtimeSha, 'x-amz-meta-release-nonce': nonce,
    'x-amz-meta-compressed-sha256': descriptor.compressedSha256};
  let privacy, created = false, verified = false, staged = false, cleaned = false, objectETag;
  let creationAttempted = false, creationRejected = false;
  const startedAt = now(); let lastProgress = -Infinity;
  function progress(phase, bytes, force = false) {
    const at = now(); if (!force && at - lastProgress < 30000) return; lastProgress = at;
    try { Promise.resolve(onProgress({phase, bytes, expectedBytes: descriptor.compressedBytes,
      elapsedMs: Math.max(0, Math.floor(at - startedAt))})).catch(() => {}); } catch {}
  }
  function signed(method, bucket, query = {}, body, headers = {}, payloadSha256) {
    const options = {method, host: HOST, path: bucket ? '/' + BUCKET : physical, query, headers,
      region: REGION, accessKeyId, secretAccessKey, at: now()};
    return payloadSha256 ? signImmutableS3FilePut({...options, payloadSha256})
      : signRawGcS3Request({...options, body: body ?? ''});
  }
  async function request(method, {bucket = false, query = {}, body, headers = {}, source, readback = false} = {}) {
    const controller = new AbortController(); let timer, expired = false, phase = 'headers';
    const touch = () => { clearTimeout(timer); timer = setTimeout(() => { expired = true; controller.abort(); }, 300000); };
    touch();
    try {
      const signature = signed(method, bucket, query, body, headers, source ? descriptor.compressedSha256 : undefined);
      const url = 'https://' + HOST + signature.canonicalPath + (signature.canonicalQuery ? '?' + signature.canonicalQuery : '');
      const response = await fetcher(url, {method, headers: signature.headers,
        ...(source ? {body: source(touch), duplex: 'half'} : body === undefined ? {} : {body}),
        redirect: 'error', cache: 'no-store', signal: controller.signal});
      phase = 'body';
      need(!response.redirected && (!response.url || response.url === url), 'response_origin');
      if (source && [200, 201].includes(response.status)) {
        created = true; objectETag = response.headers.get('etag');
      } else if (source) creationRejected = true;
      const chunks = [], sum = createHash('sha256'); let bytes = 0;
      const isImage = readback && response.status === 200;
      if (isImage) checkHead(response.headers);
      for await (const chunk of response.body ?? []) {
        bytes += chunk.byteLength; need(bytes <= (isImage ? descriptor.compressedBytes : 65536), 'response_size');
        touch();
        if (isImage) { sum.update(chunk); progress('image_reg_readback', bytes); }
        else chunks.push(Buffer.from(chunk));
      }
      need(!expired, 'timeout');
      if (isImage) need(bytes === descriptor.compressedBytes && sum.digest('hex') === descriptor.compressedSha256, 'readback_hash');
      return {status: response.status, headers: response.headers, bytes,
        data: isImage ? undefined : Buffer.concat(chunks, bytes)};
    } catch (error) {
      controller.abort();
      if (/^china_image_storage_[a-z0-9_]+$/.test(ownData(error, 'message') ?? '')) throw error;
      const code = ownData(ownData(error, 'cause'), 'code') ?? ownData(error, 'code');
      const failure = Error('china_image_storage_' + (expired ? 'timeout' : 'transport'));
      failure.imageStorageFailure = checkedChinaImageStorageFailure({version: 1, kind: 'china-image-storage-failure-v1',
        method, target: bucket ? 'bucket' : 'image', phase,
        part: Object.hasOwn(query, 'acl') ? 'acl' : Object.hasOwn(query, 'policy') ? 'policy'
          : Object.hasOwn(query, 'delete') ? 'delete' : 'object',
        cause: expired ? 'TIME_LIMIT' : TRANSPORT_CAUSES.has(code) ? code : 'UNKNOWN'});
      throw failure;
    } finally { clearTimeout(timer); }
  }
  async function bucketPrivacy() {
    const acl = await request('GET', {bucket: true, query: {acl: ''}}); need(acl.status === 200, 'bucket_acl');
    const owner = privateOwnerAcl(acl.data.toString());
    const policy = await request('GET', {bucket: true, query: {policy: ''}});
    const next = {owner, policySha256: nonGrantingPolicy(policy.status, policy.data.toString())};
    if (privacy) need(JSON.stringify(next) === JSON.stringify(privacy), 'privacy_changed'); else privacy = next;
  }
  async function objectAcl() {
    need(privacy, 'privacy_not_checked');
    const acl = await request('GET', {query: {acl: ''}});
    if (acl.status === 404) return false;
    need(acl.status === 200 && privateOwnerAcl(acl.data.toString()) === privacy.owner, 'object_acl'); return true;
  }
  function checkHead(headers) {
    const current = headers.get('etag');
    need(ETAG.test(current ?? '') && (!objectETag || current === objectETag)
      && headers.get('content-length') === String(descriptor.compressedBytes)
      && [null, '', 'identity'].includes(headers.get('content-encoding'))
      && !headers.get('transfer-encoding') && Object.entries(metadata).every(([name, value]) => headers.get(name) === value), 'object_changed');
    return current;
  }
  async function stage(filename) {
    need(!staged && !cleaned, 'stage_order'); staged = true;
    await assertAuthority();
    const handle = await fs.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const before = await handle.stat(), external = await fs.lstat(filename);
      need(before.isFile() && before.nlink === 1 && same(before, external) && !external.isSymbolicLink()
        && before.size === descriptor.compressedBytes, 'file');
      const localSum = createHash('sha256'); let localBytes = 0;
      for await (const chunk of handle.createReadStream({autoClose: false, start: 0, highWaterMark: 1024 * 1024})) {
        localSum.update(chunk); localBytes += chunk.length;
      }
      need(localBytes === descriptor.compressedBytes && localSum.digest('hex') === descriptor.compressedSha256
        && same(before, await handle.stat()) && same(before, await fs.lstat(filename)), 'file_changed');
      await bucketPrivacy();
      // Establish absence before the only create attempt. If its acknowledgement
      // is lost, cleanup may reconcile only this previously absent, lease-owned
      // nonce key, and must additionally verify every stored byte.
      const existed = await objectAcl(), absent = await request('HEAD');
      need(!existed && absent.status === 404, 'already_exists');
      await assertAuthority();
      progress('image_reg_staging', 0, true);
      let bodyComplete = false;
      creationAttempted = true;
      const result = await request('PUT', {headers: {...metadata, 'content-type': 'application/gzip',
        'content-length': String(descriptor.compressedBytes), 'if-none-match': '*', 'x-amz-acl': 'private'},
      source: async function* (touch) {
        const sum = createHash('sha256'); let bytes = 0;
        for await (const chunk of handle.createReadStream({autoClose: false, start: 0, highWaterMark: 1024 * 1024})) {
          bytes += chunk.length; need(bytes <= descriptor.compressedBytes, 'file_changed'); sum.update(chunk);
          yield chunk; touch(); progress('image_reg_staging', bytes);
        }
        need(bytes === descriptor.compressedBytes && sum.digest('hex') === descriptor.compressedSha256
          && same(before, await handle.stat()) && same(before, await fs.lstat(filename)), 'file_changed');
        bodyComplete = true;
      }});
      need(result.status === 200 || result.status === 201, 'create_failed'); created = true;
      need(bodyComplete, 'upload_incomplete');
      objectETag = result.headers.get('etag'); need(ETAG.test(objectETag ?? ''), 'etag');
      await assertAuthority(); await bucketPrivacy(); need(await objectAcl(), 'object_missing');
      progress('image_reg_readback', 0, true);
      const readback = await request('GET', {headers: {'if-match': objectETag, 'accept-encoding': 'identity'}, readback: true});
      need(readback.status === 200, 'readback');
      await assertAuthority(); verified = true; progress('image_reg_ready', descriptor.compressedBytes, true);
      return {verified: true, bytes: descriptor.compressedBytes, sha256: descriptor.compressedSha256};
    } finally { await handle.close(); }
  }
  async function downloadSource() {
    need(verified && !cleaned, 'download_order'); await assertAuthority();
    await bucketPrivacy(); need(await objectAcl(), 'object_missing');
    const head = await request('HEAD'); need(head.status === 200, 'object_missing'); checkHead(head.headers);
    await assertAuthority();
    const value = signed('GET', false, {}, undefined, {'if-match': objectETag});
    return {amzDate: value.headers['x-amz-date'], credential: accessKeyId + '/' + value.headers['x-amz-date'].slice(0, 8)
      + '/' + REGION + '/s3/aws4_request', signature: value.signature, etag: objectETag};
  }
  async function cleanup() {
    if (cleaned || !created && (!creationAttempted || creationRejected)) return {completed: true, removed: 0};
    await assertAuthority(); await bucketPrivacy();
    const exists = await objectAcl(), head = await request('HEAD');
    if (!exists) { need(head.status === 404, 'missing_changed'); cleaned = true; return {completed: true, removed: 0}; }
    need(head.status === 200, 'object_missing'); const current = checkHead(head.headers);
    if (!created) {
      // Lost PUT acknowledgement is never treated as success. For disposal only,
      // prove exact nonce metadata, size and full hash under the original lease.
      objectETag = current;
      const readback = await request('GET', {headers: {'if-match': current, 'accept-encoding': 'identity'}, readback: true});
      need(readback.status === 200, 'cleanup_readback');
      const rechecked = await request('HEAD'); need(rechecked.status === 200, 'object_missing'); checkHead(rechecked.headers);
    }
    await assertAuthority();
    // Native REG conditional DELETE is not assumed. The exclusive publication
    // lease, successful create-only PUT, immutable nonce key and exact recheck
    // fence this one verbose DeleteObjects request; no mutation is retried.
    const body = '<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>false</Quiet><Object><Key>'
      + PREFIX + key + '</Key></Object></Delete>';
    const deleted = await request('POST', {bucket: true, query: {delete: ''}, body, headers: {'content-type': 'application/xml',
      'content-md5': createHash('md5').update(body).digest('base64'), 'content-length': String(Buffer.byteLength(body))}});
    need(deleted.status === 200, 'delete_response');
    const parsed = parseRawGcS3Delete(deleted.data.toString(), [{key, etag: current, size: descriptor.compressedBytes}]);
    need(parsed.settled && parsed.results.length === 1 && parsed.results[0].status === 'deleted', 'delete_unconfirmed');
    const absent = await request('HEAD'); need(absent.status === 404, 'delete_unconfirmed');
    cleaned = true; progress('image_reg_cleanup', descriptor.compressedBytes, true); return {completed: true, removed: 1};
  }
  return Object.freeze({stage, downloadSource, cleanup});
}
