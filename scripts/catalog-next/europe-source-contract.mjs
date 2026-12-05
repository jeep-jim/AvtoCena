import {createHash} from 'node:crypto';

// This module performs no I/O and grants no collection, publication or deletion
// authority. The caller must separately bind the owner's confirmed selection.
export const EUROPE_MARKET = 'europe';
export const EUROPE_SOURCE_ID = 'mobile_de_open';
export const EUROPE_SOURCE_NAMESPACE = 'catalog/market-rebuild/v1/europe/';
export const EUROPE_REFRESH_INTERVAL_MS = 48 * 60 * 60 * 1000;

const need = (condition, code) => { if (!condition) throw Error('europe_source_' + code); };
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => record(value)
  && Object.keys(value).sort().join(',') === [...expected].sort().join(',');
const count = value => Number.isSafeInteger(value) && value >= 0;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value);
const stamp = value => {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value, 'timestamp');
  return Date.parse(value);
};

function dimension(value, name) {
  need(record(value), 'scope_' + name);
  if (value.mode === 'all') {
    need(keys(value, ['mode']), 'scope_' + name);
    return Object.freeze({mode:'all'});
  }
  need(keys(value, ['mode','min','max']) && value.mode === 'range'
    && !(value.min === null && value.max === null), 'scope_' + name);
  const valid = bound => bound === null || typeof bound === 'number' && Number.isFinite(bound)
    && bound >= (name === 'years' ? 1 : 0) && (name !== 'years' || Number.isSafeInteger(bound));
  need(valid(value.min) && valid(value.max)
    && (value.min === null || value.max === null || value.min <= value.max), 'scope_' + name);
  return Object.freeze({mode:'range',min:value.min,max:value.max});
}

/** No inferred year, horsepower or displacement bounds. A null range endpoint
 * is explicitly unbounded; two null endpoints must instead use mode:"all".
 * Validation does not manufacture evidence of owner approval. */
export function checkedEuropeSourceScope(value) {
  need(keys(value, ['version','market','sourceId','years','powerHp','engineCc'])
    && value.version === 1 && value.market === EUROPE_MARKET && value.sourceId === EUROPE_SOURCE_ID, 'scope');
  return Object.freeze({version:1,market:EUROPE_MARKET,sourceId:EUROPE_SOURCE_ID,
    years:dimension(value.years,'years'),powerHp:dimension(value.powerHp,'powerHp'),
    engineCc:dimension(value.engineCc,'engineCc')});
}

export const europeSourceScopeSha256 = value => hash(JSON.stringify(checkedEuropeSourceScope(value)));

/** Rolling 48 hours from the actually accepted source observation, not from a
 * retry, a new calculation or a calendar-day modulo. null explicitly means no
 * accepted source; missing/corrupt timestamps are not treated as that state. */
export function europeSourceRefreshDue({acceptedSourceObservedAt,now} = {}) {
  const at = stamp(now);
  if (acceptedSourceObservedAt === null) return true;
  const observed = stamp(acceptedSourceObservedAt);
  need(observed <= at, 'source_from_future');
  return at - observed >= EUROPE_REFRESH_INTERVAL_MS;
}

function identity(value) {
  need(keys(value, ['runId','attempt']) && typeof value.runId === 'string'
    && /^[1-9]\d*$/.test(value.runId) && typeof value.attempt === 'string'
    && /^[1-9]\d*$/.test(value.attempt), 'identity');
  return {runId:value.runId,attempt:value.attempt};
}

export function europeRawSourcePageKey(owner, routeId, pageNumber) {
  owner = identity(owner);
  need(token(routeId) && Number.isSafeInteger(pageNumber) && pageNumber > 0, 'raw_page_identity');
  return EUROPE_SOURCE_NAMESPACE + 'runs/' + owner.runId + '/' + owner.attempt
    + '/source/raw/' + routeId + '/' + pageNumber + '.bin';
}

function providerCount(value) {
  need(value !== null && value !== undefined, 'provider_count_missing');
  need(count(value), 'provider_count');
  return value;
}

/** Verify a stream of captured SRP page metadata against its declared route
 * plan. Each receipt must come from immutable REG storage plus exact readback,
 * before parsing/admission. This pure validator cannot authenticate storage or
 * recover raw bytes; the collector owns that operation and its witness.
 *
 * IDs describe EVERY raw listing, including invalid/unpriced/unadmitted rows.
 * Raw payloads and full normalized rows are not loaded here. Memory contains
 * only route/page metadata and identity sets; there is no car/page quota.
 *
 * IMPORTANT: self-declared routes/counts do not prove that a partition covers
 * the original query universe, or that a changing marketplace is a coherent
 * upstream snapshot. Until a separately implemented partition/snapshot proof
 * exists, even an internally reconciled capture remains sourceCompleteness:
 * false and withdrawalAuthority:false. A caller-supplied boolean cannot seal it.
 */
export function validateEuropeSourceCompleteness(value) {
  need(keys(value, ['version','kind','identity','scope','startedAt','providerCount','routes','pages','completion'])
    && value.version === 1 && value.kind === 'europe-source-capture-v1', 'capture');
  const owner = identity(value.identity), scope = checkedEuropeSourceScope(value.scope);
  const scopeSha256 = europeSourceScopeSha256(scope), started = stamp(value.startedAt);
  const expectedTotal = providerCount(value.providerCount);
  need(Array.isArray(value.routes) && value.routes.length > 0, 'routes');
  const routes = new Map();
  for (const route of value.routes) {
    need(keys(route, ['routeId','providerCount','pageCount']) && token(route.routeId)
      && !routes.has(route.routeId), 'route_identity');
    const total = providerCount(route.providerCount);
    need(count(route.pageCount) && (total > 0 ? route.pageCount > 0 : route.pageCount <= 1)
      && total <= expectedTotal, 'route_pagination');
    routes.set(route.routeId, {total,pageCount:route.pageCount,pages:new Set(),ids:new Set(),
      rawHashes:new Set(),listingHashes:new Set(),rawRows:0});
  }
  const complete = value.completion;
  need(keys(complete, ['completed','providerCount','finishedAt']) && complete.completed === true, 'collection_incomplete');
  need(providerCount(complete.providerCount) === expectedTotal, 'provider_count_changed');
  const finished = stamp(complete.finishedAt);
  need(finished >= started, 'capture_chronology');
  need(value.pages !== null && typeof value.pages !== 'string'
    && typeof value.pages?.[Symbol.iterator] === 'function', 'pages');
  const allIds = new Set();
  let rawRows = 0, capturedPages = 0, rawBytes = 0;
  for (const page of value.pages) {
    need(keys(page, ['routeId','pageNumber','scopeSha256','providerCount','pageCount','hasNext',
      'truncated','receivedAt','parsedAt','raw','rawRowCount','sourceIds']), 'page');
    const route = routes.get(page.routeId);
    need(route && page.scopeSha256 === scopeSha256 && Number.isSafeInteger(page.pageNumber)
      && page.pageNumber >= 1 && page.pageNumber <= Math.max(1,route.pageCount), 'page_identity');
    need(!route.pages.has(page.pageNumber), 'duplicate_page');
    need(providerCount(page.providerCount) === route.total && page.pageCount === route.pageCount, 'page_metadata_changed');
    need(page.truncated === false && page.hasNext === (page.pageNumber < route.pageCount), 'page_truncated');
    const raw = page.raw;
    need(keys(raw, ['storage','key','bytes','sha256','readbackBytes','readbackSha256','retainedAt'])
      && raw.storage === 'reg' && raw.key === europeRawSourcePageKey(owner,page.routeId,page.pageNumber)
      && Number.isSafeInteger(raw.bytes) && raw.bytes > 0 && digest(raw.sha256)
      && raw.readbackBytes === raw.bytes && raw.readbackSha256 === raw.sha256, 'raw_not_retained');
    const received = stamp(page.receivedAt), retained = stamp(raw.retainedAt), parsed = stamp(page.parsedAt);
    need(started <= received && received <= retained && retained <= parsed && parsed <= finished, 'raw_retention_order');
    need(count(page.rawRowCount) && Array.isArray(page.sourceIds) && page.sourceIds.length === page.rawRowCount
      && (route.total === 0 ? page.rawRowCount === 0 : page.rawRowCount > 0), 'raw_row_accounting');
    const pageIds = new Set();
    for (const id of page.sourceIds) {
      need(typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(id), 'source_identity_missing');
      pageIds.add(id);
    }
    // A reordered replay is still the same page, even if HTML timestamps differ.
    const listingHash = hash(JSON.stringify([...pageIds].sort()));
    need(!route.rawHashes.has(raw.sha256) && !route.listingHashes.has(listingHash), 'repeated_page');
    route.rawHashes.add(raw.sha256); route.listingHashes.add(listingHash); route.pages.add(page.pageNumber);
    for (const id of pageIds) { route.ids.add(id); allIds.add(id); }
    route.rawRows += page.rawRowCount; rawRows += page.rawRowCount; rawBytes += raw.bytes; capturedPages++;
    need(count(route.rawRows) && count(rawRows) && count(rawBytes) && count(capturedPages), 'count_overflow');
  }
  for (const route of routes.values()) {
    need(route.pages.size === Math.max(1,route.pageCount), 'missing_page');
    need(route.ids.size === route.total, 'route_count_mismatch');
  }
  need(allIds.size === expectedTotal, 'source_count_mismatch');
  return Object.freeze({version:1,kind:'europe-source-completeness-v1',market:EUROPE_MARKET,sourceId:EUROPE_SOURCE_ID,
    namespace:EUROPE_SOURCE_NAMESPACE,scopeSha256,startedAt:value.startedAt,finishedAt:complete.finishedAt,
    status:'declared_routes_complete',declaredRoutesComplete:true,declaredRouteCount:routes.size,
    capturedPages,rawRows,uniqueSourceRows:allIds.size,duplicateSourceRows:rawRows - allIds.size,rawBytes,
    providerReportedCount:expectedTotal,rawRetentionReceiptsReconciled:true,
    complete:false,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,
    partitionCoverage:'unproven',upstreamSnapshotConsistency:'unproven'});
}
