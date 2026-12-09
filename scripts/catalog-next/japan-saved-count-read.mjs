// One existing REG object only. No application imports or supplier/host calls.
import {createHash, createHmac} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

export const SAVED_COUNT_URL = 'https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/catalog/partner-cache/ajes/evidence/count-last.json';
export const MAX_BYTES = 2 * 1024 * 1024;
export const DEADLINE_MS = 10_000;
export const MARKER_PATH = '.github/market-runs/japan-saved-count-read.json';
export const OPERATION = 'japan-saved-count-read';
const FAILURE_START = '2026-12-09T16:54:39.003Z';
const FAILURE_END = '2026-12-09T16:54:39.613Z';
const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const iso = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const knownLabels = new Set(['total', 'count', 'count(*)', 'tag0', 'tag1', 'tag2', 'error', 'message', 'status', 'code']);
const numericLabel = /^(?:total|count(?:\(\*\))?|tag[012])$/i;
const labelShape = label => ({bytes:Buffer.byteLength(label), sha256:hash(label),
  category:knownLabels.has(label.toLowerCase()) ? label.toLowerCase() : 'other'});

// The saved writer owns exactly these five fields. It does not retain query
// identity, response values for arbitrary labels, or the supplier body digest.
export function savedCountShape(value) {
  if (!plain(value) || Object.keys(value).sort().join(',') !== 'array,fields,length,numeric,observedAt'
    || !iso(value.observedAt) || typeof value.array !== 'boolean'
    || (value.array ? !Number.isSafeInteger(value.length) || value.length < 0 : value.length !== null)
    || !Array.isArray(value.fields) || value.fields.length > 30 || value.fields.some(x => typeof x !== 'string')
    || !plain(value.numeric) || Object.keys(value.numeric).some(key => !numericLabel.test(key))) return null;
  return {
    observedAt:value.observedAt, array:value.array, length:value.length,
    fields:value.fields.map(labelShape),
    numeric:Object.entries(value.numeric).map(([key, item]) => {
      const valueType = item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item;
      const digitsOnly = ['number', 'string'].includes(valueType) && /^\d+$/.test(String(item));
      return {...labelShape(key), valueType, digitsOnly,
        safeInteger:digitsOnly && Number.isSafeInteger(Number(item))};
    }),
  };
}

function signedHeaders(env, date) {
  const access = env.REGCLOUD_S3_ACCESS_KEY_ID;
  const secret = env.REGCLOUD_S3_SECRET_ACCESS_KEY;
  if (typeof access !== 'string' || !access || typeof secret !== 'string' || !secret) return null;
  const url = new URL(SAVED_COUNT_URL), amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8), scope = `${day}/us-east-1/s3/aws4_request`, payload = hash('');
  const headers = {host:url.host, 'x-amz-content-sha256':payload, 'x-amz-date':amzDate};
  const names = Object.keys(headers).sort(), canonical = names.map(key => `${key}:${headers[key]}\n`).join('');
  const request = ['GET', url.pathname, '', canonical, names.join(';'), payload].join('\n');
  const signing = hmac(hmac(hmac(hmac(`AWS4${secret}`, day), 'us-east-1'), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signing).update(['AWS4-HMAC-SHA256', amzDate, scope, hash(request)].join('\n')).digest('hex');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
  return headers;
}

export async function readSavedCount({env = process.env, fetcher = globalThis.fetch, now = () => new Date()} = {}) {
  const report = {
    version:1, kind:'japan-saved-count-shape-v1', readStatus:'configuration_unavailable',
    storageGetRequests:0, supplierRequests:0, storageWrites:0, hostCalls:0,
    objectBytes:null, objectSha256:null, shape:null,
    correlation:{queryBound:false, failureStartedAt:FAILURE_START, failureFinishedAt:FAILURE_END, temporalRelation:'unknown'},
    limitations:['volatile_best_effort_last_slot', 'no_query_or_runtime_identity',
      'timestamp_compatibility_only', 'object_digest_is_not_supplier_response_digest',
      'numeric_absence_does_not_prove_null', 'raw_labels_and_values_omitted'],
  };
  let headers;
  try { headers = signedHeaders(env, now()); } catch { return report; }
  if (!headers) return report;
  const controller = new AbortController();
  let reader, timer;
  const cancel = () => { try { void reader?.cancel().catch(() => {}); } catch {} };
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); cancel(); reject(new Error('deadline')); }, DEADLINE_MS);
  });
  const bounded = promise => Promise.race([promise, deadline]);
  try {
    report.readStatus = 'unavailable';
    report.storageGetRequests = 1;
    const response = await bounded(fetcher(SAVED_COUNT_URL, {method:'GET', headers, redirect:'error', signal:controller.signal}));
    if (response.redirected || response.url && response.url !== SAVED_COUNT_URL || response.status !== 200) {
      try { void response.body?.cancel().catch(() => {}); } catch {}
      report.readStatus = response.status === 404 && !response.redirected ? 'missing' : 'unavailable';
      return report;
    }
    if (Number(response.headers.get('content-length')) > MAX_BYTES) {
      try { void response.body?.cancel().catch(() => {}); } catch {}
      report.readStatus = 'byte_limit'; return report;
    }
    reader = response.body?.getReader();
    if (!reader) return report;
    const chunks = []; let bytes = 0;
    while (true) {
      const {done, value} = await bounded(reader.read());
      if (done) break;
      if (!(value instanceof Uint8Array)) return report;
      if (bytes + value.byteLength > MAX_BYTES) { cancel(); report.readStatus = 'byte_limit'; return report; }
      bytes += value.byteLength; chunks.push(value);
    }
    const body = Buffer.concat(chunks, bytes);
    report.objectBytes = bytes; report.objectSha256 = hash(body);
    let value;
    try { value = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(body)); }
    catch { report.readStatus = 'invalid_json'; return report; }
    const shape = savedCountShape(value);
    if (!shape) { report.readStatus = 'invalid_shape'; return report; }
    report.shape = shape; report.readStatus = 'read';
    report.correlation.temporalRelation = shape.observedAt < FAILURE_START ? 'before_failure_window'
      : shape.observedAt > FAILURE_END ? 'after_failure_window' : 'within_failure_window';
    return report;
  } catch { report.readStatus = controller.signal.aborted ? 'deadline' : 'unavailable'; return report; }
  finally { clearTimeout(timer); cancel(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    if (process.argv.length !== 3 || !['--verify', '--run'].includes(process.argv[2])
      || process.env.GITHUB_ACTIONS !== 'true'
      || process.env.GITHUB_WORKFLOW !== 'Read one saved Japan COUNT shape') throw Error();
    const invocation = verifyReadonlyInvocation({root, markerPath:MARKER_PATH, operation:OPERATION});
    if (process.argv[2] === '--verify') {
      console.log(JSON.stringify({kind:'japan-saved-count-invocation-v1', verified:true, ...invocation,
        maxStorageGetRequests:1, maximumBytes:MAX_BYTES, deadlineMs:DEADLINE_MS, supplierRequests:0, storageWrites:0, hostCalls:0}));
    } else {
      const report = await readSavedCount();
      console.log(JSON.stringify({...report, invocation}));
      if (!['read', 'missing'].includes(report.readStatus)) process.exitCode = 1;
    }
  } catch {
    console.log(JSON.stringify({kind:'japan-saved-count-invocation-v1', verified:false,
      errorCode:'invocation_refused', storageGetRequests:0, supplierRequests:0, storageWrites:0, hostCalls:0}));
    process.exitCode = 1;
  }
}
