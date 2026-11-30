// Ordinary AJ catalogue rows have already passed admission against the
// caller's evidence epoch. Do not enrich specifications a second time after
// its power/membership decision.
import type {VehicleOffer} from './types';
import {activeCatalogFxBatch} from './rates';
import {applyCatalogEditorial,readCatalogEditorial} from './editorial';
import {getEffectiveMarketsWithDefaults} from '../effective-market-settings';
import {attachCurrentCurrencyRate,repriceOfferWithBusinessConfig} from './live-business-pricing';
import {safePublicPricing} from './safe-public-pricing';
import {withReplayInputs} from './pricing-replay-inputs';
import {compactRepricedProjection} from './compact-pricing-snapshot';
import {applyEncyclopediaDisplayIdentityBatch} from './display-identity';
import {readCriticalAjesSetting} from './ajes-critical-read';

type Markets=Awaited<ReturnType<typeof getEffectiveMarketsWithDefaults>>;
function assertAdmittedAjesRows(offers:Partial<VehicleOffer>[]){
 if(activeCatalogFxBatch())throw Error('ajes_admitted_pricing_fx_scope');
 if(offers.some(offer=>{
  const raw=offer?.operational?.raw as Record<string,unknown>|undefined;
  return !offer||offer.market!=='japan'||offer.sourceId!=='ajes_japan_feed'
  ||typeof offer.sourceOfferId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(offer.sourceOfferId)
  ||offer.id!==`ajes-stats-${offer.sourceOfferId}`||offer.catalogPricingMode!=='seller'
  ||(offer as any).cardProjectionVersion!==undefined
  ||offer.offerType!=='auction'||offer.status!=='sold'||offer.catalogKind!=='auction_result'
  ||offer.auctionResult!=='sold'||offer.auctionPriceKind!=='published_result'
  ||!offer.operational||typeof offer.operational!=='object'||Array.isArray(offer.operational)
  ||offer.operational.publicJapanSoldIdentityVerified!==true||offer.operational.publicJapanSoldPriceVerified!==true
  ||!raw||typeof raw!=='object'||Array.isArray(raw)||raw.auctionResult!==true
  ||typeof raw.finalPriceJpy!=='number'||!Number.isFinite(raw.finalPriceJpy)||!(raw.finalPriceJpy>0)
  ||!Number.isFinite(offer.sourcePrice)||!(Number(offer.sourcePrice)>0)
  ||typeof offer.sourceCurrency!=='string'||!/^[A-Z]{3}$/.test(offer.sourceCurrency);
 }))
  throw Error('ajes_admitted_pricing_identity');
}

/** Same price-only stages as the shared batch for full AJ seller rows.
 * The supplied market snapshot may also be used by the existing count fence.
 * This does not claim to prove admission: only the internal admitted caller
 * may select it; the caller must retain its epoch and post-pricing guards.
 */
export async function applyAjesAdmittedPriceBatch<T extends Partial<VehicleOffer>>(
 offers:T[],marketSnapshot?:Markets|Promise<Markets>,
):Promise<T[]>{
 if(!offers.length)return offers;
 assertAdmittedAjesRows(offers);
 const [markets,editorial]=await Promise.all([
  marketSnapshot?Promise.resolve(marketSnapshot):readCriticalAjesSetting(getEffectiveMarketsWithDefaults),
  readCriticalAjesSetting(readCatalogEditorial),
 ]);
 const edited=offers.map(offer=>applyCatalogEditorial(offer as T&{id:string},editorial));
 assertAdmittedAjesRows(edited);
 const configs=new Map(markets.map(market=>[market.id,market.effectiveVersion||null]));
 const rated=await Promise.all(edited.map(offer=>attachCurrentCurrencyRate(withReplayInputs(safePublicPricing(offer)))));
 return rated.map(offer=>compactRepricedProjection(repriceOfferWithBusinessConfig(offer,configs.get('japan'))));
}

/** Existing display and preview order, with one immutable settings snapshot. */
export async function applyAjesAdmittedPricingBatch<T extends Partial<VehicleOffer>>(offers:T[]):Promise<T[]>{
 if(!offers.length)return offers;
 assertAdmittedAjesRows(offers);
 const marketsPromise=readCriticalAjesSetting(getEffectiveMarketsWithDefaults);
 const [repriced,markets]=await Promise.all([applyAjesAdmittedPriceBatch(offers,marketsPromise),marketsPromise]);
 const configs=new Map(markets.map(market=>[market.id,market.effectiveVersion||null]));
 const identified=await applyEncyclopediaDisplayIdentityBatch(repriced as any[]) as T[];
 const {attachSavedCalculationPreviews}=await import('./saved-calculation-previews');
 const saved=await attachSavedCalculationPreviews(identified).catch(()=>identified);
 const {attachSellerDeliveredPreviews}=await import('./seller-delivered-preview');
 const delivered=await attachSellerDeliveredPreviews(saved,markets);
 const {attachJapanDeliveredPreviews}=await import('./japan-delivered-preview');
 const japan=await attachJapanDeliveredPreviews(delivered,configs.get('japan'));
 const {attachManagementPreviews}=await import('./management-previews');
 return attachManagementPreviews(japan,markets);
}
