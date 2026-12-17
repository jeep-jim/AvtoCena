import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';

export const CHINA_GENERATION_FILES = Object.freeze([
  'DISPOSITIONS.ndjson', 'FILTER_SEMANTICS.json', 'FX_RECEIPT.json', 'GENERATION.json',
  'RECONCILIATION.json', 'RUNTIME_CONTEXT.json', 'SOURCE.json', 'china-market.json',
  'cny-anchors.json', 'details.sqlite', 'editorial.json', 'exchange-rates.json',
  'query.sqlite', 'source.sqlite', 'management-knowledge.json',
]);
const hash = value => createHash('sha256').update(value).digest('hex');
const need = (value, code) => assert(value, 'china_generation_storage_' + code);
const TRANSIENT_READ_CAUSES = new Set(['TIME_LIMIT', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN',
  'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET']);
const REQUEST_BUDGET_MS = 60000, READ_ATTEMPTS = 3, READ_RETRY_DELAY_MS = 250;
const ownData = (value, key) => {
  if (!value || typeof value !== 'object' || types.isProxy(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};

/** Safe aggregate transport evidence; private generation keys and exception text
 * must never escape through preparation reports. */
export function checkedChinaGenerationStorageFailure(value) {
  need(value && typeof value === 'object' && !types.isProxy(value), 'failure_evidence');
  const fields = ['version', 'kind', 'method', 'target', 'part', 'phase', 'attempts', 'cause'];
  const prototype = Object.getPrototypeOf(value), descriptors = Object.getOwnPropertyDescriptors(value);
  need((prototype === Object.prototype || prototype === null) && Reflect.ownKeys(descriptors).length === fields.length
    && fields.every(key => Object.hasOwn(descriptors, key) && Object.hasOwn(descriptors[key], 'value')), 'failure_evidence');
  const result = Object.fromEntries(fields.map(key => [key, descriptors[key].value]));
  need(result.version === 1 && result.kind === 'china-generation-storage-failure-v1'
    && ['GET', 'PUT'].includes(result.method) && ['bucket', 'generation'].includes(result.target)
    && ['acl', 'policy', 'object'].includes(result.part) && ['headers', 'body'].includes(result.phase)
    && Number.isSafeInteger(result.attempts) && result.attempts >= 1
    && result.attempts <= (result.method === 'GET' ? READ_ATTEMPTS : 1)
    && (result.cause === 'UNKNOWN' || TRANSIENT_READ_CAUSES.has(result.cause))
    && (result.target !== 'bucket' || result.part !== 'object')
    && (result.part !== 'policy' || result.target === 'bucket')
    && (result.method !== 'PUT' || result.target === 'generation' && result.part === 'object'), 'failure_evidence');
  return Object.freeze(result);
}

function transportCause(error, signal) {
  if (signal.aborted && signal.reason?.name === 'TimeoutError' || ownData(error, 'name') === 'TimeoutError') return 'TIME_LIMIT';
  const code = ownData(ownData(error, 'cause'), 'code') ?? ownData(error, 'code');
  return TRANSIENT_READ_CAUSES.has(code) ? code : 'UNKNOWN';
}

export function chinaGenerationRoot(owner) {
  need(owner && /^[1-9]\d{0,19}$/.test(owner.runId ?? '') && /^[1-9]\d{0,5}$/.test(owner.attempt ?? '') &&
    /^[a-f0-9]{40}$/.test(owner.revision ?? ''), 'owner');
  return `catalog/market-rebuild/v1/china/runs/${owner.runId}/${owner.attempt}/generation`;
}

/** Private create-only transport for one complete China generation. Neither
 * live heads nor any other market are addressable. No list/delete capability. */
const resumableReads = new WeakSet();
export const canResumeGenerationRead = error => resumableReads.has(error);

export function createPrivateChinaGenerationStorage({owner, environment = process.env, fetcher = fetch,
  verifyLostPartAck = false, retryTransientReads = false, retryTimedOutObjects = false, clock = Date.now, pause = ms => new Promise(resolve => setTimeout(resolve, ms))}) {
  need(typeof retryTimedOutObjects === 'boolean' && (!retryTimedOutObjects || retryTransientReads === true)
    && typeof verifyLostPartAck === 'boolean' && typeof fetcher === 'function' && typeof retryTransientReads === 'boolean'
    && typeof clock === 'function' && typeof pause === 'function', 'capability');
  const root = chinaGenerationRoot(owner);
  for (const [key, value] of Object.entries({YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud',
    YC_OBJECT_STORAGE_REGION: 'us-east-1', YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751',
    YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/'})) need(environment[key] === value, 'configuration');
  const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID, secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && accessKeyId.length > 0 && typeof secretAccessKey === 'string' && secretAccessKey.length > 0, 'credentials');
  const valid = key => key === root + '/complete.json' || CHINA_GENERATION_FILES.some(name =>
    key.startsWith(root + '/files/' + name + '/') && /^[0-9]+-[a-f0-9]{64}$/.test(key.slice((root + '/files/' + name + '/').length)));
  let privacy;
  const request = async (method, key, query = {}, body, headers = {}, limit = 64 * 1024) => {
    need(key === null || valid(key), 'key');
    const target = '/avtocena-staging-8120751' + (key === null ? '' : '/migration-staging/full-20261011/' + key);
    const part = Object.hasOwn(query, 'acl') ? 'acl' : Object.hasOwn(query, 'policy') ? 'policy' : 'object';
    const maxAttempts = method === 'GET' && retryTransientReads ? READ_ATTEMPTS : 1;
    // Run 65 stalled reading ACL headers. Reserve a fresh minute for each
    // opted-in GET including privacy checks. Never retry a denied response.
    const independentReads = retryTimedOutObjects && method === 'GET';
    // Runs 61 and 63 lost the upload acknowledgement at 60s. Give only
    // a content-addressed part a longer single PUT. Never issue a second PUT.
    const requestLimit = method === 'PUT' && verifyLostPartAck && key?.startsWith(root + '/files/')
      && key.endsWith('-' + hash(body)) ? 120000 : REQUEST_BUDGET_MS;
    const budget = independentReads
      ? REQUEST_BUDGET_MS * maxAttempts + READ_RETRY_DELAY_MS * (maxAttempts - 1)
      : requestLimit;
    const deadline = clock() + budget;
    for (let attempts = 1; ; attempts++) {
      const at = clock(), remaining = deadline - at;
      need(Number.isSafeInteger(at) && remaining > 0 && remaining <= budget, 'clock');
      const signed = signRawGcS3Request({method, host: 's3.regru.cloud', path: target, query, body: body ?? '', headers,
        region: 'us-east-1', accessKeyId, secretAccessKey, at});
      const signal = AbortSignal.timeout(Math.min(remaining, requestLimit));
      let phase = 'headers', responseStatus;
      try {
        const response = await fetcher('https://s3.regru.cloud' + signed.canonicalPath +
          (signed.canonicalQuery ? '?' + signed.canonicalQuery : ''), {method, headers: signed.headers, body,
          redirect: 'error', signal});
        phase = 'body'; responseStatus = response.status;
        const chunks = []; let bytes = 0;
        for await (const chunk of response.body ?? []) {
          bytes += chunk.byteLength; need(bytes <= limit, 'response_size'); chunks.push(Buffer.from(chunk));
        }
        if (independentReads) signal.throwIfAborted();
        return {status: response.status, data: Buffer.concat(chunks, bytes)};
      } catch (error) {
        const cause = transportCause(error, signal);
        const failure = Error('china_generation_storage_' + (phase === 'headers' ? 'transport' : 'incomplete'));
        failure.generationStorageFailure = checkedChinaGenerationStorageFailure({version: 1,
          kind: 'china-generation-storage-failure-v1', method, target: key === null ? 'bucket' : 'generation',
          part, phase, attempts, cause});
        // Retry only known transient GET failures inside the bounded window. Partial bodies are discarded; immutable receipt,
        // ACL, size and checksum validation remain in their original callers.
        // A PUT is never replayed, including when its acknowledgement is lost.
        if (method !== 'GET' || !TRANSIENT_READ_CAUSES.has(cause)
          || responseStatus !== undefined && !(responseStatus === 200 || part === 'policy' && responseStatus === 404)) throw failure;
        if (attempts >= maxAttempts || deadline - clock() <= READ_RETRY_DELAY_MS) {
          if (independentReads && key !== null && attempts === READ_ATTEMPTS) resumableReads.add(failure);
          throw failure;
        }
        await pause(READ_RETRY_DELAY_MS);
        if (clock() >= deadline) throw failure;
      }
    }
  };
  const assertPrivateBucket = async () => {
    const acl = await request('GET', null, {acl: ''}); need(acl.status === 200, 'bucket_acl');
    const currentOwner = privateOwnerAcl(acl.data.toString());
    const policy = await request('GET', null, {policy: ''});
    const current = {owner: currentOwner, policySha256: nonGrantingPolicy(policy.status, policy.data.toString())};
    if (privacy) need(JSON.stringify(current) === JSON.stringify(privacy), 'privacy_changed'); else privacy = current;
    return {verified: true};
  };
  const getBinary = async key => {
    need(privacy, 'privacy_not_checked');
    const acl = await request('GET', key, {acl: ''});
    need(acl.status === 200 && privateOwnerAcl(acl.data.toString()) === privacy.owner, 'object_acl');
    const result = await request('GET', key, {}, undefined, {}, 8 * 1024 * 1024);
    need(result.status === 200 && result.data.length > 0, 'read');
    return {data: result.data, size: result.data.length, checksum: hash(result.data)};
  };
  const putBinary = async (key, bytes, contentType, condition) => {
    need(privacy && valid(key) && Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 8 * 1024 * 1024, 'write');
    need(JSON.stringify(condition) === JSON.stringify({ifNoneMatch: '*'}), 'create_only');
    let result;
    try {
      result = await request('PUT', key, {}, bytes,
      {'content-type': contentType, 'if-none-match': '*', 'x-amz-acl': 'private'});
    } catch (error) {
      // Never repeat PUT. Only reconcile a content-addressed part owned by this
      // invocation. The publication receipt must still be acknowledged directly.
      const evidence = error.generationStorageFailure;
      if (!verifyLostPartAck || evidence?.method !== 'PUT' || evidence.phase !== 'headers'
        || !TRANSIENT_READ_CAUSES.has(evidence.cause) || !key.startsWith(root + '/files/')
        || !key.endsWith('-' + hash(bytes))) throw error;
      const stored = await getBinary(key).catch(() => null);
      if (!stored || stored.size !== bytes.length || !stored.data.equals(bytes)) throw error;
      return {size: stored.size, checksum: stored.checksum};
    }
    need(result.status === 200 || result.status === 201, 'create_failed');
    return {size: bytes.length, checksum: hash(bytes)};
  };
  return {root, assertPrivateBucket, getBinary, putBinary};
}
