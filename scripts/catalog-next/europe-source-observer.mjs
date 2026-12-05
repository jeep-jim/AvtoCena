import { createHash } from 'node:crypto';
import { types as utilTypes } from 'node:util';
import { classifyEuropeRefusalMarkers } from './europe-refusal-markers.mjs';
import { describeEuropeRefusalDocument } from './europe-refusal-document.mjs';

/** A single access/schema observation, never a market selection or a capture.
 * The native entry owns invocation approval and immutable aggregate output.
 * This module has no storage, environment, CLI, publication or fallback path. */
export const EUROPE_SOURCE_OBSERVER_LIMITS = Object.freeze({
  maxRequests: 1,
  maxResponseBytes: 2 * 1024 * 1024,
  totalTimeoutMs: 30_000,
  maxReportBytes: 16_384,
});
const SOURCE_ID = 'mobile_de_open';
const ADAPTER_REQUEST_PROFILE = 'historical-first-shard-2026';
// The exact adapter file is identical in historical74f, installed1d and the
// reviewed controller. This pin identifies the request, not current access.
const HISTORICAL_ADAPTER_SHA256 = 'aaf05f9e5bcad4a0e6426b87a658dee38f32845573cc57cb3ea6365e67a5dd36';
const REFUSAL_BODY_BYTES = 65_536;
const SOURCE_ORIGIN = 'https://www.mobile.de';
const SEARCH_ORIGIN = 'https://suchen.mobile.de';
const HEADERS = Object.freeze({
  accept: 'application/json,text/plain,*/*',
  'accept-language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
  'cache-control': 'no-cache',
  pragma: 'no-cache',
  referer: `${SOURCE_ORIGIN}/`,
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
  'x-mobile-client': 'de.mobile.consumer-webapp',
});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const record = value => value !== null && typeof value === 'object' && !utilTypes.isProxy(value) && !Array.isArray(value);
const FAILURE_CODES = new Set(['configuration', 'clock', 'timeout', 'response_shape', 'redirect_refused',
  'access_refused', 'http_status', 'content_length', 'body_limit', 'response_body', 'encoding',
  'content_type', 'json', 'source_challenge', 'source_error', 'source_shape', 'pagination_metadata']);
const fail = code => { throw new ObservationFailure(code); };
class ObservationFailure extends Error {
  constructor(code) { super('europe_source_observation_failed'); this.code = code; }
}

export function checkedEuropeSourceObserverConfig(value) {
  if (!record(value) || Object.getPrototypeOf(value) !== Object.prototype) fail('configuration');
  const keys = Object.keys(value).sort().join(',');
  if (!['marketSelection,purpose,sourceId,version',
    'marketSelection,purpose,requestProfile,sourceId,version'].includes(keys)) fail('configuration');
  const fields = Object.fromEntries(Object.keys(value).map(key => [key, Object.getOwnPropertyDescriptor(value, key)]));
  if (Object.values(fields).some(field => !Object.hasOwn(field, 'value'))
    || fields.sourceId.value !== SOURCE_ID || fields.marketSelection.value !== null) fail('configuration');
  if (keys === 'marketSelection,purpose,sourceId,version'
    && fields.version.value === 1 && fields.purpose.value === 'access-schema-only') {
    return Object.freeze({ version: 1, purpose: 'access-schema-only', sourceId: SOURCE_ID, marketSelection: null });
  }
  if (keys === 'marketSelection,purpose,requestProfile,sourceId,version'
    && fields.version.value === 2 && fields.purpose.value === 'adapter-request-compatibility'
    && fields.requestProfile.value === ADAPTER_REQUEST_PROFILE) {
    return Object.freeze({ version: 2, purpose: 'adapter-request-compatibility', sourceId: SOURCE_ID,
      marketSelection: null, requestProfile: ADAPTER_REQUEST_PROFILE });
  }
  fail('configuration');
}

function requestUrl(config) {
  const classic = new URL('/fahrzeuge/search.html', SEARCH_ORIGIN);
  if (config.version === 2) classic.searchParams.set('dam', 'false');
  classic.searchParams.set('isSearchRequest', 'true');
  classic.searchParams.set('vc', 'Car');
  if (config.version === 2) {
    classic.searchParams.set('fr', '2026:2026');
    classic.searchParams.set('pw', '1:85');
  }
  classic.searchParams.set('pageNumber', '1');
  const api = new URL('/consumer/api/search/srp', SOURCE_ORIGIN);
  api.searchParams.set('url', classic.toString());
  return api.toString();
}

const ERROR_NAMES = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'AbortError', 'TimeoutError', 'AggregateError']);
const TRANSPORT_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE',
  'ENETUNREACH', 'EHOSTUNREACH', 'ABORT_ERR', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_ABORTED', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_SSL_WRONG_VERSION_NUMBER']);
function errorField(value, key) {
  for (let depth = 0; depth < 3 && value !== null && typeof value === 'object'; depth++) {
    if (utilTypes.isProxy(value)) return undefined;
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (field) return Object.hasOwn(field, 'value') ? field.value : undefined;
    value = Object.getPrototypeOf(value);
  }
  return undefined;
}
function transportSummary(error) {
  const name = errorField(error, 'name');
  let code = 'UNCLASSIFIED', node = error;
  const seen = new Set();
  for (let depth = 0; depth < 4 && record(node) && !seen.has(node); depth++) {
    seen.add(node);
    const value = errorField(node, 'code');
    if (TRANSPORT_CODES.has(value)) { code = value; break; }
    node = errorField(node, 'cause');
  }
  return { errorName: ERROR_NAMES.has(name) ? name : 'UnknownError', code };
}

function contentType(value) {
  if (!value) return 'missing';
  const mime = value.split(';', 1)[0].trim().toLowerCase();
  if (mime === 'application/json' || /^application\/[a-z0-9.+-]+\+json$/.test(mime)) return 'json';
  return mime === 'text/html' || mime === 'application/xhtml+xml' ? 'html' : 'other';
}

function refusalServerFamily(headers) {
  let value;
  try { value = headers.get('server'); } catch { return 'other'; }
  if (value === null || value === undefined || value === '') return 'missing';
  if (typeof value !== 'string' || value.length > 128) return 'other';
  const server = value.trim().toLowerCase();
  if (server === 'cloudflare') return 'cloudflare';
  if (['akamai', 'akamaighost', 'akamainetstorage'].includes(server)) return 'akamai';
  return 'other';
}

/** These are bounded response markers, not an attribution of the refusal's
 * underlying cause or permission to challenge, authenticate or retry. */
function refusalClassification(bytes, serverFamily) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return 'unknown'; }
  const cloudflare = serverFamily === 'cloudflare' || /\bcloudflare\b/i.test(text);
  const denied = /\b(?:access[ _-]+denied|permission[ _-]+denied|forbidden|unauthorized|not[ _-]+authorized)\b/i.test(text);
  if (cloudflare && /cf-chl-|_cf_chl_opt|\/cdn-cgi\/challenge-platform\/|\bcaptcha\b|just a moment|checking your browser|verify you are human/i.test(text)) {
    return 'cloudflare_challenge';
  }
  if (cloudflare && (denied || /\berror(?:[ _-]+code)?\s*:?\s*1020\b/i.test(text))) return 'cloudflare_access_denied';
  if (denied && (serverFamily === 'akamai' || /\bakamai\b|errors\.edgesuite\.net/i.test(text))) return 'akamai_access_denied';
  try {
    const value = JSON.parse(text);
    if (record(value) && ((Object.hasOwn(value, 'error') && value.error !== null && value.error !== false)
      || (Array.isArray(value.errors) && value.errors.length > 0))) return 'json_error';
  } catch { /* An incomplete prefix or non-JSON response stays a marker-only diagnosis. */ }
  return denied ? 'permission_denied' : 'unknown';
}
const hasValue = value => typeof value === 'string' ? value.trim().length > 0 : typeof value === 'number' && Number.isFinite(value);
const positive = value => (typeof value === 'number' || typeof value === 'string') && Number.isFinite(Number(value)) && Number(value) > 0;
const countValue = value => Number.isSafeInteger(value) && value >= 0;
function declaredChallenge(value) {
  if (!record(value)) return false;
  const error = record(value.error) ? value.error : {};
  const first = Array.isArray(error.errors) && record(error.errors[0]) ? error.errors[0] : {};
  return [value.type, value.code, error.type, error.code, error.message, first.reason]
    .some(text => typeof text === 'string' && /captcha|challenge|access[ _-]?denied|forbidden|rate[ _-]?limit/i.test(text));
}
function schemaSummary(value) {
  const rootObject = record(value), search = rootObject && record(value.searchResults) ? value.searchResults : null;
  const items = search && Array.isArray(search.items) ? search.items : null;
  const summary = {
    rootObject, searchResultsObject: Boolean(search), itemsArray: Boolean(items),
    numPagesValid: Boolean(search && countValue(search.numPages)),
    numResultsTotalValid: Boolean(search && countValue(search.numResultsTotal)),
    reportedNumPages: search && countValue(search.numPages) ? search.numPages : null,
    reportedNumResultsTotal: search && countValue(search.numResultsTotal) ? search.numResultsTotal : null,
    counts: { rows: items?.length ?? 0, objectRows: 0, idRows: 0, uniqueIds: 0, duplicateIds: 0,
      makeRows: 0, modelRows: 0, positivePriceRows: 0, currencyRows: 0, registrationRows: 0,
      powerRows: 0, engineRows: 0, mileageRows: 0, fuelRows: 0, listingUrlRows: 0, sameSourceUrlRows: 0,
      positiveImageCountRows: 0 },
  };
  const ids = new Set(), counts = summary.counts;
  for (const row of items || []) {
    if (!record(row)) continue;
    counts.objectRows++;
    if (hasValue(row.id)) {
      counts.idRows++;
      const id = String(row.id).trim();
      if (ids.has(id)) counts.duplicateIds++;
      ids.add(id);
    }
    counts.makeRows += Number(hasValue(row.make)); counts.modelRows += Number(hasValue(row.model));
    const price = record(row.price) ? row.price : {}, attr = record(row.attr) ? row.attr : {};
    counts.positivePriceRows += Number(positive(price.grossAmount));
    counts.currencyRows += Number(hasValue(price.grossCurrency));
    counts.registrationRows += Number(hasValue(attr.fr) || hasValue(row.firstRegistration));
    counts.powerRows += Number(hasValue(attr.pw)); counts.engineRows += Number(hasValue(attr.cc));
    counts.mileageRows += Number(hasValue(attr.ml)); counts.fuelRows += Number(hasValue(attr.ft));
    counts.positiveImageCountRows += Number(positive(row.numImages));
    const rawUrl = typeof row.relativeUrl === 'string' && row.relativeUrl ? row.relativeUrl : row.url;
    if (typeof rawUrl === 'string' && rawUrl.trim()) {
      counts.listingUrlRows++;
      try {
        const url = new URL(rawUrl, SEARCH_ORIGIN);
        counts.sameSourceUrlRows += Number(url.protocol === 'https:' && !url.username && !url.password
          && ['www.mobile.de', 'suchen.mobile.de', 'mobile.de'].includes(url.hostname));
      } catch { /* Only a fixed count is retained; never an input URL. */ }
    }
  }
  counts.uniqueIds = ids.size;
  return summary;
}

/** Exactly one fixed SRP GET. Even a valid first page never proves completeness.
 * fetcher/clock are injectable for offline tests; no retry, next page or VIP exists. */
export async function runEuropeSourceObserver({ config, fetcher = globalThis.fetch, clock = Date.now } = {}) {
  let phase = 'configuration', errorCode = null, transport = null, sourceShape = null, configSha256 = null;
  let checkedConfig = null;
  let refusalDiagnosis = null;
  let refusalHeaders = null;
  const refusalChunks = [];
  let started = null, finished = null, requests = 0, timer, reader, timedOut = false, bodyComplete = false;
  const http = { status: null, contentType: 'missing', declaredBytes: null, bytesRead: 0, retainedBytes: 0, sha256: null };
  const controller = new AbortController();
  const now = () => {
    const value = clock();
    if (!Number.isSafeInteger(value) || value < 0 || value > 253402300799999) fail('clock');
    return value;
  };
  const active = () => {
    if (timedOut || now() - started >= EUROPE_SOURCE_OBSERVER_LIMITS.totalTimeoutMs) fail('timeout');
  };
  try {
    started = now();
    checkedConfig = checkedEuropeSourceObserverConfig(config);
    configSha256 = digest(JSON.stringify(checkedConfig));
    if (typeof fetcher !== 'function') fail('configuration');
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true; controller.abort(); reject(new ObservationFailure('timeout'));
      }, EUROPE_SOURCE_OBSERVER_LIMITS.totalTimeoutMs);
    });
    const observe = async () => {
      phase = 'request'; active();
      const url = requestUrl(checkedConfig); requests++;
      const response = await fetcher(url, { method: 'GET', headers: { ...HEADERS }, redirect: 'error',
        credentials: 'omit', cache: 'no-store', signal: controller.signal });
      active(); phase = 'headers';
      const status = response?.status;
      if (!response || !Number.isInteger(status) || status < 100 || status > 599
        || typeof response.headers?.get !== 'function') fail('response_shape');
      http.status = status;
      http.contentType = contentType(response.headers.get('content-type'));
      if (response.redirected || (response.url && response.url !== url)) fail('redirect_refused');
      if ([401, 403, 429].includes(status)) {
        if (checkedConfig.version === 2) {
          refusalHeaders = response.headers;
          refusalDiagnosis = { version: 1, maxBodyBytes: REFUSAL_BODY_BYTES, bytesRead: 0, sha256: null,
            bodyComplete: false, readStatus: 'reader_unavailable', classification: 'unknown',
            serverFamily: refusalServerFamily(response.headers) };
          phase = 'refusal_body';
          // BYOB is required: a default reader may deliver a chunk larger than
          // the remaining allowance. There is deliberately no fallback reader.
          try { reader = response.body?.getReader({ mode: 'byob' }); } catch { /* reported below */ }
          if (!reader) fail('access_refused');
          refusalDiagnosis.readStatus = 'read_failed';
          while (http.bytesRead < REFUSAL_BODY_BYTES) {
            active();
            const allowance = Math.min(8192, REFUSAL_BODY_BYTES - http.bytesRead);
            const part = await reader.read(new Uint8Array(allowance));
            active();
            if (!part || typeof part.done !== 'boolean'
              || (part.value !== undefined && !(part.value instanceof Uint8Array))
              || (part.value?.byteLength ?? 0) > allowance
              || (!part.done && !part.value?.byteLength)) fail('response_body');
            if (part.value?.byteLength) {
              refusalChunks.push(Buffer.from(part.value));
              http.bytesRead += part.value.byteLength; http.retainedBytes += part.value.byteLength;
            }
            if (part.done) {
              bodyComplete = true; refusalDiagnosis.readStatus = 'complete'; break;
            }
          }
          if (!bodyComplete) refusalDiagnosis.readStatus = 'prefix_limit';
        }
        fail('access_refused');
      }
      if (status !== 200) fail('http_status');
      const declared = response.headers.get('content-length');
      if (declared !== null) {
        if (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared))) fail('content_length');
        http.declaredBytes = Number(declared);
        if (http.declaredBytes > EUROPE_SOURCE_OBSERVER_LIMITS.maxResponseBytes) fail('body_limit');
      }
      if (typeof response.body?.getReader !== 'function') fail('response_body');
      reader = response.body.getReader(); phase = 'body';
      const chunks = [];
      while (true) {
        const part = await reader.read(); active();
        if (part.done) break;
        if (!(part.value instanceof Uint8Array)) fail('response_body');
        http.bytesRead += part.value.byteLength;
        if (http.bytesRead > EUROPE_SOURCE_OBSERVER_LIMITS.maxResponseBytes) fail('body_limit');
        chunks.push(Buffer.from(part.value)); http.retainedBytes += part.value.byteLength;
      }
      bodyComplete = true; active(); phase = 'decode';
      const bytes = Buffer.concat(chunks, http.retainedBytes);
      http.sha256 = digest(bytes);
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { fail('encoding'); }
      if (http.contentType !== 'json') {
        if (http.contentType === 'html' && /captcha|challenge|access[ _-]?denied|forbidden/i.test(text)) fail('source_challenge');
        fail('content_type');
      }
      let value;
      try { value = JSON.parse(text); } catch { fail('json'); }
      active(); phase = 'schema'; sourceShape = schemaSummary(value);
      if (declaredChallenge(value)) fail('source_challenge');
      if (record(value) && Object.hasOwn(value, 'error') && value.error !== null && value.error !== false) fail('source_error');
      if (!sourceShape.rootObject || !sourceShape.searchResultsObject || !sourceShape.itemsArray) fail('source_shape');
      if (!sourceShape.numPagesValid || !sourceShape.numResultsTotalValid) fail('pagination_metadata');
      if ((sourceShape.reportedNumResultsTotal > 0 && sourceShape.reportedNumPages < 1)
        || (sourceShape.reportedNumResultsTotal > 0 && sourceShape.counts.rows === 0)
        || sourceShape.counts.rows > sourceShape.reportedNumResultsTotal
        || (sourceShape.counts.rows > 0 && sourceShape.reportedNumPages < 1)) fail('pagination_metadata');
      active(); phase = 'complete';
    };
    await Promise.race([observe(), timeout]);
  } catch (error) {
    const failureCode = errorField(error, 'code');
    const known = !utilTypes.isProxy(error) && error instanceof ObservationFailure && FAILURE_CODES.has(failureCode);
    errorCode = refusalDiagnosis ? 'access_refused' : timedOut ? 'timeout' : known ? failureCode : 'transport';
    if (refusalDiagnosis && (timedOut || (known && failureCode === 'timeout'))) refusalDiagnosis.readStatus = 'timeout';
    if (!known && !timedOut) transport = transportSummary(error);
  } finally {
    clearTimeout(timer); controller.abort();
    if (reader && !bodyComplete) { try { void Promise.resolve(reader.cancel()).catch(() => {}); } catch { /* no output */ } }
    if (reader) { try { reader.releaseLock(); } catch { /* a timed-out read may still be settling */ } }
    try { finished = now(); } catch { errorCode ||= 'clock'; }
  }
  const adapterCompatibility = checkedConfig?.version === 2;
  if (refusalDiagnosis) {
    const bytes = Buffer.concat(refusalChunks, http.retainedBytes);
    http.sha256 = bytes.length || bodyComplete ? digest(bytes) : null;
    refusalDiagnosis = { ...refusalDiagnosis, bytesRead: http.bytesRead, sha256: http.sha256, bodyComplete,
      classification: refusalClassification(bytes, refusalDiagnosis.serverFamily) };
  }
  const report = {
    version: 1, kind: 'europe-mobile-source-observation-v1', market: 'europe', sourceId: SOURCE_ID,
    purpose: checkedConfig?.purpose ?? 'access-schema-only',
    ...(adapterCompatibility ? { subsetDiagnostic: true, requestProfile: ADAPTER_REQUEST_PROFILE,
      adapterSha256: HISTORICAL_ADAPTER_SHA256 } : {}),
    ...(refusalDiagnosis ? { refusalDiagnosis } : {}),
    ...(refusalDiagnosis ? { refusalMarkers: {
      ...classifyEuropeRefusalMarkers({
        bytes: Buffer.concat(refusalChunks, http.retainedBytes), headers: refusalHeaders, status: http.status,
      }),
      inputBodyComplete: bodyComplete,
    } } : {}),
    ...(refusalDiagnosis && http.contentType === 'html' ? { refusalDocument: {
      ...describeEuropeRefusalDocument(Buffer.concat(refusalChunks, http.retainedBytes)),
      inputBodyComplete: bodyComplete,
    } } : {}),
    notMarketSelection: true, selectionPolicyApplied: false, sourceCompleteness: false,
    passed: errorCode === null && phase === 'complete', status: errorCode === null && phase === 'complete' ? 'observed'
      : ['access_refused', 'source_challenge', 'redirect_refused'].includes(errorCode) ? 'refused' : 'failed',
    phase, errorCode, transport,
    startedAtUtc: started === null ? null : new Date(started).toISOString(),
    finishedAtUtc: finished === null ? null : new Date(finished).toISOString(),
    elapsedMs: started === null || finished === null ? null : Math.max(0, finished - started),
    configSha256, limits: { ...EUROPE_SOURCE_OBSERVER_LIMITS },
    requestScope: { method: 'GET', endpoint: 'mobile_consumer_srp', vehicleClass: 'Car', page: 1,
      yearFilterApplied: adapterCompatibility, powerFilterApplied: adapterCompatibility,
      engineFilterApplied: false, damageFilterApplied: adapterCompatibility },
    providerRequests: requests, retries: 0, nextPageRequests: 0, vipRequests: 0, redirectsFollowed: 0,
    storageReads: 0, storageWrites: 0, hostRequests: 0, publicationWrites: 0, sourceMutations: 0,
    bodyComplete, http, sourceShape,
  };
  // All dynamic report fields are fixed-shape counters or bounded enumerations.
  if (Buffer.byteLength(JSON.stringify(report)) > EUROPE_SOURCE_OBSERVER_LIMITS.maxReportBytes) {
    return { version: 1, kind: 'europe-mobile-source-observation-v1', passed: false, status: 'failed',
      errorCode: 'report_limit', notMarketSelection: true, sourceCompleteness: false, providerRequests: requests };
  }
  return report;
}
