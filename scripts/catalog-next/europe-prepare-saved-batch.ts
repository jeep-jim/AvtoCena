import type { VehicleOffer } from '../../apps/web/lib/catalog/types';
import { normalizeEuropeSavedOffer, type EuropeSavedDisposition } from './europe-saved-normalizer';
import { openEuropeSavedSourceResponse } from './europe-saved-source.mjs';
import { buildEuropeSearchRequest, buildEuropeDetailRequest } from './europe-source-request.mjs';
import { checkedEuropeSourcePolicy } from './europe-source-policy.mjs';
import { europeRawSourcePageKey } from './europe-source-contract.mjs';
import { openEuropePricingContext, runEuropePricingContextBatch } from './europe-pricing-context.mjs';

type Pin = { expectedReceiptSha256: string };
type SourceInput = {
  identity: { runId: string; attempt: string };
  policy: unknown;
  storage: { read(key: string): Promise<Uint8Array | null> };
  page: Pin & { pageNumber: number };
  details?: Array<Pin & { sourceOfferId: string }>;
};
type PricingContext = { directory: string; runtimeRoot: string; expectedReceiptSha256: string };
type Disposition = EuropeSavedDisposition | 'retained_source_response' | 'retained_detail_response' | 'retained_duplicate_source_id';

function need(condition: unknown, code: string): asserts condition {
  if (!condition) throw Error('europe_saved_batch_' + code);
}
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value: unknown, keys: string[]) => record(value) && Object.keys(value).length === keys.length
  && Object.keys(value).every(key => keys.includes(key));
const digest = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const countBy = (values: string[]) => values.reduce<Record<string, number>>((counts, value) => {
  counts[value] = (counts[value] ?? 0) + 1; return counts;
}, {});

/** One saved SRP page and explicitly supplied saved VIP pins. The capability
 * performs real storage reads when backed by REG. This helper performs no
 * provider requests, creates, writes, source selection or publication.
 *
 * Every listing occurrence survives, including malformed IDs and duplicates.
 * All occurrences of a repeated ID in THIS page remain outside pricing; a
 * future generation aggregator must reconcile duplicates across pages too.
 */
export async function normalizeEuropeSavedSourceBatch(input: SourceInput) {
  need(record(input), 'arguments');
  const policy = checkedEuropeSourcePolicy(input.policy);
  europeRawSourcePageKey(input.identity, 'validation', 1);
  const identity = Object.freeze({ runId: input.identity.runId, attempt: input.identity.attempt });
  need(input.storage && typeof input.storage.read === 'function', 'storage');
  need(exact(input.page, ['pageNumber', 'expectedReceiptSha256']) && digest(input.page.expectedReceiptSha256), 'page_pin');
  const page = { ...input.page }, pageRequest = buildEuropeSearchRequest({ policy, pageNumber: page.pageNumber });
  need(input.details === undefined || Array.isArray(input.details), 'detail_pins');
  const detailPins = (input.details ?? []).map(pin => {
    need(exact(pin, ['sourceOfferId', 'expectedReceiptSha256']) && digest(pin.expectedReceiptSha256), 'detail_pin');
    const request = buildEuropeDetailRequest({ sourceOfferId: pin.sourceOfferId });
    return { ...pin, request };
  });
  need(new Set(detailPins.map(pin => pin.sourceOfferId)).size === detailPins.length, 'duplicate_detail_pin');
  const saved = await openEuropeSavedSourceResponse({ identity, policy, storage: input.storage,
    request: pageRequest, expectedReceiptSha256: page.expectedReceiptSha256 });
  const listings = [...saved.rows];
  const occurrences = countBy(listings.map(row => row.sourceOfferId).filter((id): id is string => id !== null));
  const details = new Map<string, { summary: typeof saved.summary; rows: typeof listings }>();
  if (saved.summary.status === 'ready') {
    need(detailPins.every(pin => Object.hasOwn(occurrences, pin.sourceOfferId)), 'unmatched_detail_pin');
    for (const pin of detailPins) {
      const opened = await openEuropeSavedSourceResponse({ identity, policy, storage: input.storage,
        request: pin.request, expectedReceiptSha256: pin.expectedReceiptSha256 });
      details.set(pin.sourceOfferId, { summary: opened.summary, rows: [...opened.rows] });
    }
  }
  const rows = listings.map(listing => {
    const detail = listing.sourceOfferId === null ? undefined : details.get(listing.sourceOfferId);
    const vip = detail?.rows[0]?.raw;
    // A merged draft is observed no earlier than the newest response used to
    // construct it. Both original response dates remain in source provenance.
    const sourceObservedAt = vip === undefined ? listing.receivedAt
      : [listing.receivedAt, detail!.summary.receivedAt].sort().at(-1)!;
    const normalization = normalizeEuropeSavedOffer({ policy, srp: listing.raw,
      ...(vip === undefined ? {} : { vip }), sourceObservedAt });
    let disposition: Disposition = normalization.disposition;
    const issues = [...normalization.issues];
    if (detail && detail.summary.receivedAt < listing.receivedAt) issues.push('detail_predates_listing');
    if (saved.summary.status !== 'ready') {
      disposition = 'retained_source_response'; issues.push('source_response_' + saved.summary.status);
    } else if (detail && detail.summary.status !== 'ready') {
      disposition = 'retained_detail_response'; issues.push('detail_response_' + detail.summary.status);
    }
    const duplicate = listing.sourceOfferId !== null && occurrences[listing.sourceOfferId] > 1;
    if (duplicate) { disposition = 'retained_duplicate_source_id'; issues.push('duplicate_source_id_in_batch'); }
    const pricingEligible = saved.summary.status === 'ready' && (!detail || detail.summary.status === 'ready')
      && !duplicate && normalization.offer !== null;
    return {
      index: listing.index, sourceOfferId: listing.sourceOfferId, sourceObservedAt, disposition,
      issues: [...new Set(issues)], pricingEligible, normalization, pricedOffer: null as VehicleOffer | null,
      source: { listing: { receiptKey: saved.summary.receiptKey, receiptSha256: saved.summary.receiptSha256,
        rawSha256: listing.rawSha256, receivedAt: listing.receivedAt, responseStatus: listing.responseStatus,
        disposition: listing.disposition, issues: listing.issues },
      detail: detail ? { ...detail.summary } : null },
    };
  });
  const responses = [saved.summary, ...[...details.values()].map(detail => detail.summary)];
  return {
    kind: 'europe-saved-normalized-batch-v1' as const, market: 'europe' as const, sourceId: 'mobile_de_open' as const,
    identity, pageNumber: page.pageNumber,
    status: saved.summary.status !== 'ready' ? 'source_response_unusable' : rows.length ? 'normalized' : 'empty_response',
    responses, rows, detailPinsNotRead: saved.summary.status === 'ready' ? [] : detailPins.map(({ request: _request, ...pin }) => pin),
    counts: { rawRows: rows.length, duplicateRows: rows.filter(row => row.disposition === 'retained_duplicate_source_id').length,
      normalization: countBy(rows.map(row => row.normalization.disposition)),
      preparation: countBy(rows.map(row => row.disposition)), pricingEligibleRows: rows.filter(row => row.pricingEligible).length },
    crossPageDuplicates: 'not_checked' as const,
    sourceCompleteness: false as const, publicationAuthority: false as const, withdrawalAuthority: false as const,
  };
}

/** Connect verified saved observations to the EXISTING sealed pricing worker.
 * The sealed context timestamp may describe the end of a larger snapshot; it
 * must cover every supplied response and never replaces per-row source dates.
 * A completed pricing call is neither an accepted generation nor a full price
 * for every row. Consult each returned offer's existing calculation status.
 */
export async function prepareEuropeSavedSourceBatch(input: SourceInput & { pricingContext: PricingContext }) {
  const normalized = await normalizeEuropeSavedSourceBatch(input);
  if (normalized.status === 'source_response_unusable') return {
    ...normalized, kind: 'europe-saved-preparation-batch-v1' as const, pricing: null,
  };
  need(exact(input.pricingContext, ['directory', 'runtimeRoot', 'expectedReceiptSha256']), 'pricing_context');
  const context = { ...input.pricingContext };
  const { receipt } = await openEuropePricingContext(context);
  need(normalized.responses.every(response => response.receivedAt <= receipt.sourceObservedAt), 'context_predates_response');
  const eligible = normalized.rows.filter(row => row.pricingEligible);
  const calculated = eligible.length ? await runEuropePricingContextBatch({ ...context,
    offers: eligible.map(row => row.normalization.offer!) }) : null;
  const byIndex = new Map<number, VehicleOffer>();
  for (const [index, row] of eligible.entries()) {
    const offer = calculated!.offers[index] as VehicleOffer, original = row.normalization.offer!;
    need(offer.id === original.id && offer.market === 'europe' && offer.sourceId === 'mobile_de_open'
      && offer.sourceOfferId === row.sourceOfferId && offer.updatedAt === row.sourceObservedAt
      && offer.firstSeenAt === original.firstSeenAt, 'pricing_row_identity');
    byIndex.set(row.index, offer);
  }
  return {
    ...normalized, kind: 'europe-saved-preparation-batch-v1' as const,
    status: normalized.status === 'empty_response' ? 'empty_response' : eligible.length ? 'pricing_complete' : 'no_priceable_rows',
    rows: normalized.rows.map(row => ({ ...row, pricedOffer: byIndex.get(row.index) ?? null })),
    pricing: { contextReceiptSha256: context.expectedReceiptSha256, runtimeSha: receipt.runtimeSha,
      sourceObservedAt: receipt.sourceObservedAt, pricingAsOf: receipt.pricingAsOf, workerRows: eligible.length,
      workerInvoked: calculated !== null,
      ...(calculated ? { networkAttempts: calculated.networkAttempts, storageWrites: calculated.storageWrites,
        unsealedReads: calculated.unsealedReads, enrichment: calculated.enrichment } : {}) },
  };
}
