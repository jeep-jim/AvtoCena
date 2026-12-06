import { createHash } from 'node:crypto';
import type { VehicleOffer } from '../../apps/web/lib/catalog/types';
import { normalizeEuropeSavedSourceBatch } from './europe-prepare-saved-batch';
import type { prepareEuropeSavedSourceBatch } from './europe-prepare-saved-batch';
import { checkedEuropeSourcePolicy, europeSourcePolicySha256 } from './europe-source-policy.mjs';
import { buildEuropeSearchRequest, buildEuropeDetailRequest } from './europe-source-request.mjs';
import { europeRawSourcePageKey } from './europe-source-contract.mjs';
import { openEuropePricingContext, runEuropePricingContextBatch } from './europe-pricing-context.mjs';

type BatchInput = Parameters<typeof normalizeEuropeSavedSourceBatch>[0];
type Batch = Awaited<ReturnType<typeof normalizeEuropeSavedSourceBatch>>;
type PricingContext = Parameters<typeof prepareEuropeSavedSourceBatch>[0]['pricingContext'];
export type EuropeSavedPagePin = BatchInput['page'] & { details?: BatchInput['details'] };
export type EuropeSavedPagesInput = Omit<BatchInput, 'page' | 'details'> & { pages: EuropeSavedPagePin[] };

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value: unknown, keys: string[]) => record(value) && Object.keys(value).length === keys.length
  && Object.keys(value).every(key => keys.includes(key));
const digest = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function need(value: unknown, code: string): asserts value { if (!value) throw Error('europe_saved_pages_' + code); }
const countBy = (values: string[]) => values.reduce<Record<string, number>>((counts, value) => {
  counts[value] = (counts[value] ?? 0) + 1; return counts;
}, {});
const fingerprint = (batch: Batch) => hash({ identity: batch.identity, pageNumber: batch.pageNumber,
  status: batch.status, responses: batch.responses, counts: batch.counts, detailPinsNotRead: batch.detailPinsNotRead });

function checkedInput(input: EuropeSavedPagesInput) {
  need(record(input), 'arguments');
  const policy = checkedEuropeSourcePolicy(input.policy);
  europeRawSourcePageKey(input.identity, 'validation', 1);
  const identity = Object.freeze({ runId: input.identity.runId, attempt: input.identity.attempt });
  need(input.storage && typeof input.storage.read === 'function', 'storage');
  const storage = { read: input.storage.read.bind(input.storage) };
  need(Array.isArray(input.pages) && input.pages.length > 0, 'page_pins');
  // Snapshot the explicitly supplied pins before the first await. A caller
  // cannot extend the input or substitute another receipt during replay.
  const pages = input.pages.map(value => {
    need(record(value), 'page_pin');
    need(exact(value, Object.hasOwn(value, 'details') ? ['pageNumber', 'expectedReceiptSha256', 'details']
      : ['pageNumber', 'expectedReceiptSha256']) && digest(value.expectedReceiptSha256), 'page_pin');
    buildEuropeSearchRequest({ policy, pageNumber: value.pageNumber });
    need(value.details === undefined || Array.isArray(value.details), 'detail_pins');
    const details = (value.details ?? []).map(pin => {
      need(exact(pin, ['sourceOfferId', 'expectedReceiptSha256']) && digest(pin.expectedReceiptSha256), 'detail_pin');
      buildEuropeDetailRequest({ sourceOfferId: pin.sourceOfferId });
      return { ...pin };
    });
    need(new Set(details.map(pin => pin.sourceOfferId)).size === details.length, 'duplicate_detail_pin');
    return { page: { pageNumber: value.pageNumber, expectedReceiptSha256: value.expectedReceiptSha256 }, details };
  });
  need(new Set(pages.map(value => value.page.pageNumber)).size === pages.length, 'duplicate_page_pin');
  return { identity, policy, storage, pages,
    inputSha256: hash({ identity, policySha256: europeSourcePolicySha256(policy), pages }) };
}

async function preflight(input: ReturnType<typeof checkedInput>) {
  const ids = new Map<string, { occurrences: number; pages: Set<number> }>(), fingerprints: string[] = [];
  let rawRows = 0, responseReferences = 0, latestResponseObservedAt = '', usable = true;
  for (const page of input.pages) {
    const batch = await normalizeEuropeSavedSourceBatch({ ...input, ...page });
    fingerprints.push(fingerprint(batch)); rawRows += batch.rows.length;
    for (const response of batch.responses) {
      responseReferences++; usable &&= response.status === 'ready';
      if (response.receivedAt > latestResponseObservedAt) latestResponseObservedAt = response.receivedAt;
    }
    for (const row of batch.rows) if (row.sourceOfferId !== null) {
      const prior = ids.get(row.sourceOfferId) ?? { occurrences: 0, pages: new Set<number>() };
      prior.occurrences++; prior.pages.add(batch.pageNumber); ids.set(row.sourceOfferId, prior);
    }
  }
  const repeated = [...ids.values()].filter(value => value.occurrences > 1);
  const crossPage = repeated.filter(value => value.pages.size > 1);
  return { ids, fingerprints, summary: Object.freeze({ kind: 'europe-supplied-source-pages-v1' as const,
    scope: 'explicit_saved_page_pins' as const, inputSha256: input.inputSha256, suppliedPages: input.pages.length,
    rawRows, uniqueSourceIds: ids.size, responseReferences, latestResponseObservedAt,
    duplicateSourceIds: repeated.length, duplicateRows: repeated.reduce((sum, value) => sum + value.occurrences, 0),
    crossPageDuplicateSourceIds: crossPage.length, crossPageDuplicateRows: crossPage.reduce((sum, value) => sum + value.occurrences, 0),
    usable, sourceCompleteness: false as const, publicationAuthority: false as const, withdrawalAuthority: false as const }) };
}

async function* replay(input: EuropeSavedPagesInput & { pricingContext?: PricingContext }, prepare: boolean) {
  const checked = checkedInput(input);
  const capturedContext = record(input.pricingContext) ? { ...input.pricingContext } : input.pricingContext;
  // Verify ALL supplied SRP/VIP observations and reconcile ALL raw listing IDs
  // before a worker can see even the first page. Retain only compact evidence
  // and the ID census; whole-market raw rows/galleries are not kept in memory.
  const inspected = await preflight(checked);
  let context: PricingContext | null = null, receipt: any = null;
  if (prepare && inspected.summary.usable) {
    need(exact(capturedContext, ['directory', 'runtimeRoot', 'expectedReceiptSha256']), 'pricing_context');
    context = capturedContext as PricingContext;
    ({ receipt } = await openEuropePricingContext(context));
    need(inspected.summary.latestResponseObservedAt <= receipt.sourceObservedAt, 'context_predates_response');
  }
  let workerInvocations = 0, workerRows = 0;
  for (const [pageIndex, page] of checked.pages.entries()) {
    // Re-open the same immutable pins instead of trusting a mutable cache.
    // Failure after a yield produces no successful terminal replay record.
    const batch = await normalizeEuropeSavedSourceBatch({ ...checked, ...page });
    need(fingerprint(batch) === inspected.fingerprints[pageIndex], 'replay_changed');
    const rows = batch.rows.map(row => {
      const occurrence = row.sourceOfferId === null ? undefined : inspected.ids.get(row.sourceOfferId);
      const duplicate = (occurrence?.occurrences ?? 0) > 1;
      return { ...row, pageNumber: batch.pageNumber,
        disposition: duplicate ? 'retained_duplicate_source_id' as const : row.disposition,
        issues: [...new Set([...row.issues, ...(occurrence && occurrence.pages.size > 1 ? ['duplicate_source_id_in_supplied_pages'] : []),
          ...(!inspected.summary.usable ? ['source_set_response_unusable'] : [])])],
        pricingEligible: inspected.summary.usable && row.pricingEligible && !duplicate };
    });
    const eligible = rows.filter(row => row.pricingEligible);
    let pricing = null;
    if (prepare && context) {
      const calculated = eligible.length ? await runEuropePricingContextBatch({ ...context,
        offers: eligible.map(row => row.normalization.offer!) }) : null;
      if (calculated) { workerInvocations++; workerRows += eligible.length; }
      for (const [index, row] of eligible.entries()) {
        const offer = calculated!.offers[index] as VehicleOffer, original = row.normalization.offer!;
        need(offer.id === original.id && offer.market === 'europe' && offer.sourceId === 'mobile_de_open'
          && offer.sourceOfferId === row.sourceOfferId && offer.updatedAt === row.sourceObservedAt
          && offer.firstSeenAt === original.firstSeenAt, 'pricing_row_identity');
        row.pricedOffer = offer;
      }
      pricing = { contextReceiptSha256: context.expectedReceiptSha256, runtimeSha: receipt.runtimeSha,
        sourceObservedAt: receipt.sourceObservedAt, pricingAsOf: receipt.pricingAsOf,
        workerRows: eligible.length, workerInvoked: calculated !== null,
        ...(calculated ? { networkAttempts: calculated.networkAttempts, storageWrites: calculated.storageWrites,
          unsealedReads: calculated.unsealedReads, enrichment: calculated.enrichment } : {}) };
    }
    yield { ...batch,
      kind: prepare ? 'europe-saved-preparation-page-v1' as const : 'europe-saved-normalized-page-v1' as const,
      status: !inspected.summary.usable ? 'source_set_unusable' : !prepare ? batch.status
        : batch.status === 'empty_response' ? 'empty_response' : eligible.length ? 'pricing_complete' : 'no_priceable_rows',
      pageStatus: batch.status, rows, ...(prepare ? { pricing } : {}),
      counts: { ...batch.counts, duplicateRows: rows.filter(row => row.disposition === 'retained_duplicate_source_id').length,
        preparation: countBy(rows.map(row => row.disposition)), pricingEligibleRows: eligible.length },
      crossPageDuplicates: 'checked_in_supplied_pages' as const,
      sourceSet: { ...inspected.summary, replayedPages: pageIndex + 1, replayComplete: false as const } };
  }
  // This return value is available only after the iterator is fully consumed.
  // It attests replay of the supplied pins, never source/market completeness.
  return { ...inspected.summary, replayedPages: checked.pages.length, replayComplete: true as const,
    ...(prepare ? { workerInvocations, workerRows } : {}) };
}

/** Pages may be sparse or out of order. Every occurrence survives, but every
 * repeated ID (including identical rows) stays outside pricing. Missing IDs
 * remain unknown. This input is not a collector, coverage proof or generation. */
export async function* normalizeEuropeSavedSourcePages(input: EuropeSavedPagesInput) {
  return yield* replay(input, false);
}

/** Uses the existing sealed pricing worker once per eligible page, after the
 * complete supplied-set preflight and its maximum observation-date check.
 * Cancellation, partial consumption and replay errors never return completion.
 * Neither this module nor the page helper performs provider/FX/state writes. */
export async function* prepareEuropeSavedSourcePages(input: EuropeSavedPagesInput & { pricingContext: PricingContext }) {
  return yield* replay(input, true);
}
