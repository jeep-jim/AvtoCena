import {createHash} from 'node:crypto';

export const JAPAN_CROSSOVER_POWER_CONTRACT = 'japan-crossover-power160-browser-v1';
const hash = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

/** Only this body+power journey may use the reviewed preferred/tail stream.
 * Ordinary power, source-count and explicit-price journeys retain j2. The
 * descriptor and registry are bound by the runtime's query hash; partitions
 * remain explicit so the browser can reject a backwards lane transition. */
export function checkedJapanCrossoverCursor(value, visiblePage = 2) {
  const need = condition => { if (!condition) throw Error('japan_browser_crossover_cursor'); };
  need(typeof value === 'string' && value.length <= 320 && Number.isSafeInteger(visiblePage)
    && visiblePage >= 2 && visiblePage <= 1_000_000);
  const match = /^(j2|j3)\.([ku])\.(?:([pt])\.)?([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})$/.exec(value);
  need(match && (match[1] === 'j3') === (match[3] !== undefined)
    && Number(match[4]) <= 1_000_000 && Number(match[5]) <= 24
    && Number(match[6]) === visiblePage && (Number(match[5]) === 0) === (match[9] === '-'));
  return {version: match[1], phase: match[2], partition: match[3] ?? null,
    sourcePage: Number(match[4]), acceptedSkip: Number(match[5]), visiblePage,
    queryHash: match[7], evidenceEpoch: match[8], membershipHash: match[9]};
}

export function japanCrossoverContinuationMatches(previous, following) {
  if (previous.version !== following.version || previous.queryHash !== following.queryHash
    || previous.evidenceEpoch !== following.evidenceEpoch || following.visiblePage !== previous.visiblePage + 1) return false;
  const lane = value => value.version === 'j3' ? ['kp', 'kt', 'up', 'ut'].indexOf(value.phase + value.partition)
    : ['k', 'u'].indexOf(value.phase);
  const before = lane(previous), after = lane(following);
  return before >= 0 && after >= before && (after > before || following.sourcePage > previous.sourcePage
    || following.sourcePage === previous.sourcePage && following.acceptedSkip > previous.acceptedSkip);
}

/** An additional ordinary visitor journey. It cannot stand in for the existing
 * source-price, model, count, power-order or calculation proofs. */
export function japanCrossoverAcceptancePassed(report) {
  const proof = report?.checks?.crossoverPower160, checkedAt = Date.parse(report?.checkedAt);
  let cursor;
  try { cursor = checkedJapanCrossoverCursor(proof?.cursor); } catch { return false; }
  const fresh = value => Number.isFinite(Date.parse(value)) && Date.parse(value) <= checkedAt
    && checkedAt - Date.parse(value) < 30 * 60_000;
  const page = (value, ssr) => value?.kind === (ssr ? 'rendered-ssr' : 'append-api')
    && value.shown === 24 && value.sourceReceiptsFresh === true && fresh(value.observedAt)
    && Number.isSafeInteger(value.sourcePages) && value.sourcePages >= 1 && value.sourcePages <= 8
    && digest(value.receiptsSha256) && (ssr ? value.page === 1 && value.afterSha256 === hash('')
      && value.ssrBindingMatched === true : value.status === 200 && value.stale === false
        && value.partial === false && value.interrupted === false && value.total === null);
  if (!(Number.isFinite(checkedAt) && report?.japanCrossoverPower160Required === true
    && report.japanCrossoverPower160Passed === true && proof?.contract === JAPAN_CROSSOVER_POWER_CONTRACT
    && proof.city === 'Новокузнецк' && proof.bodyType === 'suv' && proof.powerTo === 160
    && proof.documentStatus === 200 && proof.loadedBefore === 24 && proof.added === 24 && proof.loadedAfter === 48
    && proof.duplicateIds === 0 && proof.pageErrors === 0 && proof.alerts === 0
    && proof.explicitApiReads === 0 && proof.ordinaryAppendRequests === 1 && proof.liveExhaustiveScan === false
    && ['sameFilter', 'cityPreserved', 'bodyControlPreserved', 'powerControlPreserved', 'oldIdsPreserved',
      'orderPreserved', 'followedEmittedCursor', 'allBodiesSuv', 'knownBeforeUnknown', 'powerValuesMatchApi']
      .every(key => proof[key] === true)
    && ['beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256', 'powersSha256'].every(key => digest(proof[key]))
    && cursor && proof.cursor === proof.continuationCursor
    && page(proof.firstPage, true) && page(proof.nextPage, false)
    && Array.isArray(proof.powers) && proof.powers.length === 48
    && proof.powersSha256 === hash(JSON.stringify(proof.powers)))) return false;
  let unknown = false;
  for (const value of proof.powers) {
    if (value === null) unknown = true;
    else if (unknown || typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 160) return false;
  }
  return true;
}
