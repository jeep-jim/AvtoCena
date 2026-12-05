import { types as utilTypes } from 'node:util';

/** One authenticated metadata GET to the existing supplier's documented API.
 * No listing retrieval, source activation, subscription change or publication.
 * The native entry owns invocation approval and writes aggregate evidence. */
export const EUROPE_AUTOAPI_ACCESS_LIMITS = Object.freeze({
  maxRequests: 1,
  maxResponseBytes: 2 * 1024 * 1024,
  totalTimeoutMs: 30_000,
  maxReportBytes: 4096,
});

const ENDPOINT = 'https://api1.auto-api.com/api/v2/mobilede/filters';
const FILTER_FIELDS = Object.freeze({
  transmission: 'transmissions', color: 'colors', body_type: 'bodyTypes',
  engine_type: 'engineTypes', full_fuel_type: 'fullFuelTypes',
});
const FAILURE_CODES = new Set(['configuration', 'key_missing_or_invalid', 'clock', 'timeout',
  'cancelled', 'response_shape', 'redirect_refused', 'access_refused', 'http_status',
  'content_type', 'content_length', 'body_limit', 'response_body', 'encoding',
  'json', 'provider_error', 'filter_shape']);
class ObservationFailure extends Error {
  constructor(code) { super('europe_autoapi_access_observation_failed'); this.code = code; }
}
const fail = code => { throw new ObservationFailure(code); };
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Object.getPrototypeOf(value) === Object.prototype;
const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string' && item.trim().length > 0);
const cancel = target => {
  try { void Promise.resolve(target?.cancel()).catch(() => {}); } catch { /* never expose upstream errors */ }
};

function filtersSummary(value) {
  if (!plain(value)) fail('filter_shape');
  if ((Object.hasOwn(value, 'error') && value.error !== null && value.error !== false)
    || (Object.hasOwn(value, 'errors') && value.errors !== null && !(Array.isArray(value.errors) && value.errors.length === 0))
    || value.success === false || value.ok === false
    || value.status === 'error' || value.status === 'failed') fail('provider_error');
  if (!plain(value.mark)) fail('filter_shape');
  const counts = { makes: 0, models: 0, transmissions: 0, colors: 0, bodyTypes: 0, engineTypes: 0, fullFuelTypes: 0 };
  for (const [make, entry] of Object.entries(value.mark)) {
    if (!make.trim() || !plain(entry) || !strings(entry.model)) fail('filter_shape');
    counts.makes++; counts.models += entry.model.length;
  }
  for (const [field, counter] of Object.entries(FILTER_FIELDS)) {
    if (!strings(value[field])) fail('filter_shape');
    counts[counter] = value[field].length;
  }
  return counts;
}

export async function observeEuropeAutoApiAccess({
  apiKey, fetchImpl = globalThis.fetch, now = () => new Date().toISOString(), signal,
} = {}) {
  let started = null, finished = null, timer, reader, response;
  let terminal = false, abortCode = null, abortListener;
  let requests = 0, errorCode = null, phase = 'configuration', filterCounts = null, bodyComplete = false;
  const controller = new AbortController();
  const http = { status: null, contentType: 'missing', declaredBytes: null, bytesRead: 0, retainedBytes: 0 };
  const timestamp = () => {
    let value;
    try { value = now(); } catch { fail('clock'); }
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) fail('clock');
    return Date.parse(value);
  };
  const active = () => { if (terminal || controller.signal.aborted) fail(abortCode || 'cancelled'); };
  try {
    if (typeof fetchImpl !== 'function' || typeof now !== 'function'
      || (signal !== undefined && !(signal instanceof AbortSignal))) fail('configuration');
    started = timestamp();
    if (typeof apiKey !== 'string') fail('key_missing_or_invalid');
    const key = apiKey.trim();
    if (!key || key.length > 4096 || /[^\x21-\x7e]/.test(key)) fail('key_missing_or_invalid');
    if (signal?.aborted) fail('cancelled');
    const url = new URL(ENDPOINT);
    url.searchParams.set('api_key', key);
    const target = url.toString();
    let stop;
    const interrupted = new Promise((_, reject) => {
      stop = code => {
        if (terminal || controller.signal.aborted) return;
        abortCode = code; controller.abort(); reject(new ObservationFailure(code));
      };
    });
    timer = setTimeout(() => stop('timeout'), EUROPE_AUTOAPI_ACCESS_LIMITS.totalTimeoutMs);
    abortListener = () => stop('cancelled');
    signal?.addEventListener('abort', abortListener, { once: true });
    const observe = async () => {
      active(); phase = 'request'; requests++;
      const received = await fetchImpl(target, { method: 'GET', redirect: 'error', credentials: 'omit',
        headers: { accept: 'application/json' }, signal: controller.signal });
      if (terminal || controller.signal.aborted) { cancel(received?.body); active(); }
      response = received; phase = 'headers';
      if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599
        || typeof response.headers?.get !== 'function') fail('response_shape');
      http.status = response.status;
      if (response.redirected || (response.url && response.url !== target)
        || (response.status >= 300 && response.status < 400)) fail('redirect_refused');
      if ([401, 403, 429].includes(response.status)) fail('access_refused');
      if (response.status !== 200) fail('http_status');
      const type = response.headers.get('content-type');
      const mime = typeof type === 'string' ? type.split(';', 1)[0].trim().toLowerCase() : '';
      http.contentType = !mime ? 'missing' : mime === 'application/json' || /^application\/[a-z0-9.+-]+\+json$/.test(mime) ? 'json' : 'other';
      if (http.contentType !== 'json') fail('content_type');
      const declared = response.headers.get('content-length');
      if (declared !== null) {
        if (typeof declared !== 'string' || !/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared))) fail('content_length');
        http.declaredBytes = Number(declared);
        if (http.declaredBytes > EUROPE_AUTOAPI_ACCESS_LIMITS.maxResponseBytes) fail('body_limit');
      }
      if (typeof response.body?.getReader !== 'function') fail('response_body');
      reader = response.body.getReader(); phase = 'body';
      const chunks = [];
      while (true) {
        const part = await reader.read(); active();
        if (!part || typeof part.done !== 'boolean' || (part.value !== undefined && !(part.value instanceof Uint8Array))
          || (!part.done && !part.value?.byteLength)) fail('response_body');
        if (part.value?.byteLength) {
          http.bytesRead += part.value.byteLength;
          if (http.bytesRead > EUROPE_AUTOAPI_ACCESS_LIMITS.maxResponseBytes) fail('body_limit');
          chunks.push(Buffer.from(part.value)); http.retainedBytes += part.value.byteLength;
        }
        if (part.done) break;
      }
      bodyComplete = true; active(); phase = 'decode';
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, http.retainedBytes)); }
      catch { fail('encoding'); }
      let value;
      try { value = JSON.parse(text); } catch { fail('json'); }
      active(); phase = 'schema'; filterCounts = filtersSummary(value); active(); phase = 'complete';
    };
    await Promise.race([observe(), interrupted]);
  } catch (error) {
    const known = !utilTypes.isProxy(error) && error instanceof ObservationFailure && FAILURE_CODES.has(error.code);
    errorCode = abortCode || (known ? error.code : 'transport');
  } finally {
    terminal = true; clearTimeout(timer); controller.abort();
    if (abortListener) signal?.removeEventListener('abort', abortListener);
    if (!bodyComplete) cancel(reader || response?.body);
    if (reader) { try { reader.releaseLock(); } catch { /* cancelled pending reads may still settle */ } }
    try { finished = timestamp(); } catch { errorCode ||= 'clock'; }
  }
  const passed = errorCode === null && phase === 'complete';
  const report = {
    version: 1, kind: 'europe-autoapi-access-observation-v1', market: 'europe',
    provider: 'auto_api', platform: 'mobilede', purpose: 'documented-filter-access-only',
    passed, accepted: passed, status: passed ? 'observed' : ['access_refused', 'redirect_refused'].includes(errorCode) ? 'refused' : 'failed',
    phase, errorCode,
    startedAtUtc: started === null ? null : new Date(started).toISOString(),
    finishedAtUtc: finished === null ? null : new Date(finished).toISOString(),
    elapsedMs: started === null || finished === null ? null : Math.max(0, finished - started),
    limits: { ...EUROPE_AUTOAPI_ACCESS_LIMITS },
    requestScope: { method: 'GET', endpoint: 'mobilede_filters', apiVersion: 'v2', authenticatedWithExistingKey: requests === 1 },
    providerRequests: requests, retries: 0, redirectsFollowed: 0, listingRequests: 0, detailRequests: 0,
    storageReads: 0, storageWrites: 0, hostRequests: 0, publicSiteRequests: 0, publicationWrites: 0,
    sourceMutations: 0, subscriptionWrites: 0, purchases: 0,
    marketCollectionStarted: false, sourceCompleteness: false, listingAccessEstablished: false,
    dataFreshnessEstablished: false, subscriptionScopeEstablished: false, activated: false,
    bodyComplete, http: { ...http }, filterCounts: passed ? filterCounts : null,
  };
  if (Buffer.byteLength(JSON.stringify(report)) > EUROPE_AUTOAPI_ACCESS_LIMITS.maxReportBytes) {
    return { version: 1, kind: 'europe-autoapi-access-observation-v1', passed: false, accepted: false,
      status: 'failed', errorCode: 'report_limit', providerRequests: requests,
      sourceCompleteness: false, marketCollectionStarted: false, activated: false };
  }
  return report;
}
