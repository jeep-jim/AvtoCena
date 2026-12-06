import {createHash} from 'node:crypto';
import {checkedEuropeSourcePolicy,europeSourcePolicySha256} from './europe-source-policy.mjs';
import {EUROPE_MARKET,EUROPE_SOURCE_ID,europeRawSourcePageKey,europeSourceScopeSha256} from './europe-source-contract.mjs';
import {buildEuropeSearchRequest} from './europe-source-request.mjs';
import {retainEuropeSourceResponse,openEuropeSavedSourceResponse} from './europe-saved-source.mjs';

const need = (value,code) => {if (!value) throw Error('europe_source_collector_' + code);};
const hash = value => createHash('sha256').update(value).digest('hex');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const stamp = value => {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,'timestamp');
  return value;
};
const frozen = value => {
  if (record(value) || Array.isArray(value)) {for (const child of Object.values(value)) frozen(child);Object.freeze(value);}
  return value;
};

/** Sequential capture of the existing ONE SRP query, without a transport or
 * entry point. receive(request) must return the complete response shape used
 * by retainEuropeSourceResponse; no fetch, headers, credentials, alternative
 * source, retries, page/car quota or VIP selection is supplied here.
 *
 * The caller owns its verified private REG capability and live owner lease.
 * Every request and every immutable write is fenced by assertAuthority. Raw
 * bytes are retained/read back by the existing helper BEFORE decoding. A
 * refusal, malformed response or inconsistent advertised pagination throws;
 * already retained evidence remains, but there is no successful terminal result.
 *
 * Only after ALL advertised pages have been captured does exact pinned replay
 * reconcile raw source IDs. Its frozen inventory is compatible with the
 * supplied-page preparation input. It is NOT a full-source reference: this
 * consumer schema supplies neither partition coverage nor snapshot isolation.
 * Even a fully replayed empty query grants no publication/withdrawal authority.
 */
export async function collectEuropeSourcePages(input) {
  need(record(input) && Object.keys(input).every(key => ['identity','policy','storage','receive','assertAuthority','now'].includes(key)), 'arguments');
  const policy = checkedEuropeSourcePolicy(input.policy);
  europeRawSourcePageKey(input.identity,'validation',1);
  const identity = Object.freeze({runId:input.identity.runId,attempt:input.identity.attempt});
  need(input.storage && typeof input.storage.read === 'function' && typeof input.storage.create === 'function','storage');
  const storage = {read:input.storage.read.bind(input.storage),create:input.storage.create.bind(input.storage)};
  const receive = input.receive,assertAuthority = input.assertAuthority,clock = input.now ?? (() => new Date().toISOString());
  need(typeof receive === 'function' && typeof assertAuthority === 'function' && typeof clock === 'function','dependencies');
  let lastClock = '';
  const now = () => {const at = stamp(clock());need(at >= lastClock,'clock_reversed');lastClock = at;return at;};
  const authority = async () => {
    try {need(await assertAuthority() !== false,'authority');} catch {throw Error('europe_source_collector_authority');}
  };
  const startedAt = now(),policySha256 = europeSourcePolicySha256(policy),scopeSha256 = europeSourceScopeSha256(policy.scope);
  const pages = [],responses = [],rawHashes = new Set();
  let providerCount = null,pageCount = null,latestResponseObservedAt = '',rawRows = 0,rawBytes = 0;
  // pageCount is learned from the first verified saved response, never from a
  // caller-selected limit. A verified empty query still requires its page1.
  for (let pageNumber = 1; pageNumber <= Math.max(1,pageCount ?? 1); pageNumber++) {
    const request = buildEuropeSearchRequest({policy,pageNumber});
    await authority();
    let received;
    try {received = await receive(request);} catch {throw Error('europe_source_collector_receive_failed');}
    need(record(received) && Object.keys(received).sort().join(',') === 'bytes,contentType,receivedAt,status'
      && received.bytes instanceof Uint8Array,'response');
    // Pin the response before the authority callback can yield to its producer.
    const response = {status:received.status,contentType:received.contentType,
      receivedAt:received.receivedAt,bytes:Buffer.from(received.bytes)};
    await authority();
    const summary = await retainEuropeSourceResponse({identity,policy,request,response,storage,assertAuthority:authority,now});
    need(summary.status === 'ready','response_' + summary.status);
    need(summary.receivedAt >= startedAt && summary.receivedAt >= latestResponseObservedAt,'observation_order');
    latestResponseObservedAt = summary.receivedAt;
    if (providerCount === null) {providerCount = summary.providerCount;pageCount = summary.pageCount;}
    need(summary.providerCount === providerCount && summary.pageCount === pageCount,'pagination_changed');
    need(!rawHashes.has(summary.rawSha256),'repeated_page');rawHashes.add(summary.rawSha256);
    rawRows += summary.rowCount;rawBytes += summary.rawBytes;
    need(count(rawRows) && count(rawBytes),'count_overflow');
    pages.push(Object.freeze({pageNumber,expectedReceiptSha256:summary.receiptSha256}));
    responses.push(summary);
  }

  const ids = new Set(),listingHashes = new Set();let replayedPages = 0,replayedRows = 0;
  for (const [index,page] of pages.entries()) {
    await authority();
    const opened = await openEuropeSavedSourceResponse({identity,policy,storage,
      request:buildEuropeSearchRequest({policy,pageNumber:page.pageNumber}),expectedReceiptSha256:page.expectedReceiptSha256});
    need(JSON.stringify(opened.summary) === JSON.stringify(responses[index]),'replay_changed');
    const pageIds = new Set();let pageRows = 0;
    for (const row of opened.rows) {
      pageRows++;need(row.sourceOfferId !== null,'source_identity_missing');
      pageIds.add(row.sourceOfferId);ids.add(row.sourceOfferId);
    }
    need(pageRows === opened.summary.rowCount,'row_accounting');
    const listingSha256 = hash(JSON.stringify([...pageIds].sort()));
    need(!listingHashes.has(listingSha256),'repeated_listing_page');listingHashes.add(listingSha256);
    replayedPages++;replayedRows += pageRows;need(count(replayedRows),'count_overflow');
    await authority();
  }
  need(replayedPages === Math.max(1,pageCount) && replayedRows === rawRows,'replay_incomplete');
  need(ids.size === providerCount,'source_count_mismatch');
  const finishedAt = now();need(responses.every(value => value.parsedAt <= finishedAt),'observation_order');
  await authority();
  const inventory = {version:1,kind:'europe-declared-pagination-replay-v1',market:EUROPE_MARKET,sourceId:EUROPE_SOURCE_ID,
    identity,policySha256,scopeSha256,routeId:buildEuropeSearchRequest({policy,pageNumber:1}).routeId,
    startedAt,finishedAt,latestResponseObservedAt,providerReportedCount:providerCount,declaredPageCount:pageCount,
    capturedPages:pages.length,replayedPages,rawRows,uniqueSourceRows:ids.size,duplicateSourceOccurrences:rawRows-ids.size,rawBytes,
    pages,responses,status:'declared_pagination_replayed',declaredPaginationReplayComplete:true,
    partitionCoverage:'unproven',upstreamSnapshotConsistency:'unproven',
    missingWitnesses:['partition_coverage','upstream_snapshot_consistency'],
    complete:false,sourceCompleteness:false,freshSourceAuthority:false,publicationAuthority:false,withdrawalAuthority:false};
  return frozen({...inventory,inventorySha256:hash(JSON.stringify(inventory))});
}
