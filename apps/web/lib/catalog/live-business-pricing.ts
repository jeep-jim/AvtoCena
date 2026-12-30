import {europeLocalOfferGuard} from './europe-local-reader';
import {georgiaPreparedOfferGuard} from './georgia-prepared-guard';
import {greenPreparedOfferGuard} from './green-prepared-guard';
import {hasAstraPower30Evidence} from '../encyclopedia/astra-power30-evidence';
import {applyEncyclopediaCalculation,hasEncyclopediaCalculationEvidence} from '../encyclopedia/calculation-index';
import {applyUaeManualSpecifications} from './uae-manual-specifications';
import {specificationEvidenceComplete} from './modification-matching';
import {applyCatalogEditorial,readCatalogEditorial} from './editorial';
import {youngImportIncludesLogistics} from "./korea-customs-value";
import {withChinaCnyPrice,withChinaCnyPrices} from "./china-cny-price";
import {isGreenCornerOffer} from "./green-corner-contract";
import {greenCornerPaymentRate} from "./green-corner-payment-rate";
import { applyJapanServiceCosts, japanServiceCostBasis } from "./japan-service-pricing";
import { compactRepricedProjection } from "./compact-pricing-snapshot";
import { che168GlobalPriceAdjustment } from "./china-owner-policy";
import { withReplayInputs } from "./pricing-replay-inputs";
import { synchronizeCombustionPower } from "./combustion-power-consistency";
import { calculateRussiaCustomsForIndividual } from "../../../../packages/engine/src/calculation/russiaCustomsV2";
import { getEffectiveMarketsWithDefaults, getEffectiveMarketVersion } from "../effective-market-settings";
import { calculateAvtocenaFromBusinessConfig } from "../../../../packages/engine/src/calculation/calculateAvtocena";
import { applyEncyclopediaDisplayIdentity, applyEncyclopediaDisplayIdentityBatch } from "./display-identity";
import { resolveCatalogMarketConfig } from "./estimated-market-config";
import { activeCatalogFxBatch, catalogPricingNow, convertToRub } from "./rates";
import type { CatalogMarket, VehicleOffer } from "./types";
import { safePublicPricing } from './safe-public-pricing';
import {chinaLocalOfferGuard} from './china-local-reader';
import {koreaLocalOfferGuard} from './korea-local-reader';
import {uaeLocalOfferGuard} from './uae-local-reader';
const preparedMarketOfferGuard = (offer: object) => chinaLocalOfferGuard(offer) || koreaLocalOfferGuard(offer) || uaeLocalOfferGuard(offer) || europeLocalOfferGuard(offer) || (greenPreparedOfferGuard(offer)||georgiaPreparedOfferGuard(offer));

function positive(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function assertFxOfferScope(offer: Partial<VehicleOffer>) {
  const fx = activeCatalogFxBatch();
  if (fx && (offer.market !== fx.receipt.market ||
    (offer.sourceCurrency && !Object.hasOwn(fx.receipt.rates, offer.sourceCurrency.trim().toUpperCase())))) {
    throw Error("catalog_fx_batch_offer_scope");
  }
}

function snapshotSourcePriceRub(offer: Partial<VehicleOffer>) {
  return positive(offer.calculationSnapshot?.currencyRate?.sourcePriceRub)
    || positive(offer.calculationSnapshot?.sourcePriceRub)
    || positive(offer.calculationSnapshot?.customsValue?.vehiclePriceRub);
}

function snapshotCustomsParts(offer: Partial<VehicleOffer>) {
  const customs = offer.calculationSnapshot?.customs;
  const total = positive(customs?.totalCustomsRub);
  const utilizationFeeRub = positive(customs?.utilizationFeeRub);
  const customsRub = positive(customs?.knownCustomsRub)
    || Math.max(0, total - utilizationFeeRub);
  return { customsRub, utilizationFeeRub, total: customsRub + utilizationFeeRub || total };
}

function uniqueText(values: unknown[]) {
  return [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];
}

async function attachCurrentCurrencyRate<T extends Partial<VehicleOffer>>(offer: T): Promise<T> {
  const invoice = offer.market==='china' && offer.sourceCurrency==='CNY' ? activeCatalogFxBatch()?.receipt.chinaInvoice : undefined;
  if (offer.catalogPricingMode === 'seller') {
    const rate = isGreenCornerOffer(offer) ? await greenCornerPaymentRate(offer as VehicleOffer) : await convertToRub(offer.sourcePrice ?? null, offer.sourceCurrency ?? null).catch(() => null);
    if (!rate || !(['cbr','cbr_live'].includes(rate.rateSource) || isGreenCornerOffer(offer) && rate.rateSource==='atb_akebono')
      || !Number.isFinite(Date.parse(rate.rateDate)) || Math.abs(catalogPricingNow()-Date.parse(rate.rateDate)) > 4*86400000) return offer;
    const sellerRate = invoice ? {...rate,...invoice,fetchedAt:invoice.collected,sourcePriceRub:Math.round(Number(offer.sourcePrice)*invoice.effectiveRate)} : rate;
    return {...offer, sellerPriceRub:Math.round(sellerRate.sourcePriceRub), totalRub:null,
      publicVisibleRub:undefined,publicSpecificationVerified:false,calculationStatus:'needs_data',
      calculationSnapshot:{currencyRate:sellerRate,sourcePriceRub:Math.round(sellerRate.sourcePriceRub),pricingConfidence:'unavailable'}} as T;
  }
  if (String(offer.market || "") === "japan") {
    // Older compact cards omitted the reserve. Recover its exact saved amount;
    // never infer a historical charge from today's percentage or exchange rate.
    if (Number((offer as any).cardProjectionVersion) >= 3 && offer.id
      && (offer.calculationSnapshot?.serviceCostBasis?.exchangeReserveRub == null || offer.calculationSnapshot?.serviceCostBasis?.retiredExportRub == null || offer.calculationSnapshot?.serviceCostBasis?.vehiclePriceRub == null || offer.calculationSnapshot?.serviceCostBasis?.rfDeliveryRub == null)) {
      const {getOfferFromCurrentShard} = await import("./storage");
      const full = await getOfferFromCurrentShard(offer.id).catch(() => null);
      const basis = japanServiceCostBasis(full?.calculationSnapshot);
      if (basis?.exchangeReserveRub != null) return {...offer, calculationSnapshot:{...offer.calculationSnapshot,serviceCostBasis:{...offer.calculationSnapshot?.serviceCostBasis,...basis}}} as T;
    }
    return offer;
  }
  const fx = activeCatalogFxBatch();
  if (fx && !offer.calculationSnapshot?.customsInput &&
    (offer.calculationSnapshot?.customs?.status === 'ready' || positive(offer.totalRub) || positive((offer as any).publicVisibleRub))) {
    // A historical total without replay inputs cannot be rebound to new FX.
    // Retain the listing and its seller equivalent, never a mixed customs quote.
    const rate = await convertToRub(offer.sourcePrice ?? null, offer.sourceCurrency ?? null);
    const fresh = rate && Number.isFinite(Date.parse(rate.rateDate)) && Math.abs(catalogPricingNow() - Date.parse(rate.rateDate)) <= 4 * 86400000;
    return {...offer, totalRub: null, previousTotalRub: null, priceDeltaRub: null,
      publicVisibleRub: undefined, publicSpecificationVerified: false,
      savedCalculationPreview: undefined, deliveredCalculationPreview: undefined, japanDeliveredPreview: undefined,
      catalogPricingMode: 'seller', sellerPriceRub: fresh ? rate.sourcePriceRub : undefined,
      calculationStatus: fresh ? 'needs_customs_data' : 'needs_currency_rate',
      calculationSnapshot: {currencyRate: rate || undefined, sourcePriceRub: fresh ? rate.sourcePriceRub : undefined,
        pricingConfidence: 'unavailable', missing: ['customs_replay_inputs'], breakdown: [],
        priceIncludesAllCustoms: false, priceIncludesUtilizationFee: false}} as T;
  }
  const sourcePrice = positive(offer.sourcePrice);
  const sourceCurrency = String(offer.sourceCurrency || "").trim().toUpperCase();
  if (!sourcePrice || !sourceCurrency) return offer;

  const storedRate = offer.calculationSnapshot?.currencyRate;
  if (!fx && !offer.chinaPriceConversion && !offer.calculationSnapshot?.customsInput && snapshotSourcePriceRub(offer) > 0 && positive(storedRate?.effectiveRate) > 0) return offer;

  const [rate,eurRate] = await Promise.all([convertToRub(sourcePrice, sourceCurrency).catch(() => null),convertToRub(1,"EUR").catch(() => null)]);
  const fresh = (item:any) => item && ["cbr","cbr_live"].includes(item.rateSource) && Number.isFinite(Date.parse(item.rateDate)) && Math.abs(catalogPricingNow()-Date.parse(item.rateDate)) <= 4*86400000;
  if (!rate && !offer.calculationSnapshot?.customsInput) return offer;
  if (offer.calculationSnapshot?.customsInput && (!fresh(rate) || !fresh(eurRate))) return {...offer,totalRub:null,publicVisibleRub:undefined,publicSpecificationVerified:false,calculationStatus:"needs_currency_rate",calculationSnapshot:{...offer.calculationSnapshot,missing:["fresh_official_currency_rates"],priceIncludesAllCustoms:false}} as T;

  if (!rate) return offer;
  return {
    ...offer,
    calculationSnapshot: {
      ...(offer.calculationSnapshot || {}),
      currencyRate: invoice ? {...rate,...invoice,fetchedAt:invoice.collected,sourcePriceRub:Math.round(sourcePrice*invoice.effectiveRate)} : rate,
      ...(invoice ? {customsCurrencyRate:rate} : {}),
      sourcePriceRub: invoice ? Math.round(sourcePrice*invoice.effectiveRate) : rate.sourcePriceRub,
      ...(offer.calculationSnapshot?.customsInput ? {eurRate,customsInput:{...offer.calculationSnapshot.customsInput,
        customsValueRub:rate.sourcePriceRub,eurRateRub:eurRate!.effectiveRate}} : {}),
    },
  } as T;
}

export function repriceOfferWithBusinessConfig<T extends Partial<VehicleOffer>>(offer: T, configured: any): T {
  offer = safePublicPricing(offer);
  if (offer.catalogPricingMode === 'seller') return offer;
  offer = synchronizeCombustionPower(offer);
  const market = String(offer.market || "") as CatalogMarket;
  if (!market) return offer;
  if (market === "japan") return applyJapanServiceCosts(offer, configured);
  offer = withReplayInputs(offer);
  let snapshot = offer.calculationSnapshot || {};
  const resolved = resolveCatalogMarketConfig(market, configured);
  if (offer.transportToBorderRub != null && Number.isFinite(offer.transportToBorderRub) && offer.transportToBorderRub >= 0 && snapshot.customsInput?.vehicleCategory === "N1") resolved.config = {...resolved.config,logisticsRub:offer.transportToBorderRub};
  // Replay the exact inputs saved by the shared engine: a tariff anniversary or
  // changed N1 freight costs must not leave the previous customs amount frozen.
  if (snapshot.customsInput && snapshot.customs?.status === "ready" && !snapshot.missing?.length && snapshot.priceIncludesAllCustoms !== false) {
    const officialVehicleRub = offer.market==='china' && snapshot.currencyRate?.rateSource==='vtb_online' ? Number(snapshot.customsCurrencyRate?.sourcePriceRub) : snapshotSourcePriceRub(offer);
    if (offer.market==="china" && snapshot.currencyRate?.rateSource==="vtb_online" && !(officialVehicleRub>0)) throw Error('china_customs_rate_missing');
    const inputs = {...snapshot.customsInput, customsValueRub:officialVehicleRub, importedAt:new Date(catalogPricingNow()),
      ...(offer.powertrainKind === 'combustion' && offer.utilizationPowerKw === offer.powerKw && offer.powerKw
        ? {powerHp:offer.powerHp,powerKw:offer.powerKw,icePowerKw:offer.icePowerKw,utilizationPowerKw:offer.utilizationPowerKw} : {})};
    const commercial = inputs.vehicleCategory === "N1" || String(inputs.tnVedCode || "").replace(/\D/g, "").startsWith("8704");
    const estimateYear = Number(inputs.year || inputs.productionDate);
    const yearOnly = !inputs.productionDate || /^\d{4}$/.test(String(inputs.productionDate).trim());
    const estimateDate = inputs.importedAt;
    const pricingYear = estimateDate.getTime() >= Date.UTC(2026, 11, 30)
      ? Math.max(2027, estimateDate.getUTCFullYear()) : estimateDate.getUTCFullYear();
    const includeTransport = commercial || (yearOnly && estimateYear >= 1900 && (market === "china" || market === "korea")
      ? pricingYear - estimateYear < 3 : youngImportIncludesLogistics(market, inputs));
    if (includeTransport) inputs.customsValueRub = officialVehicleRub + Number(resolved.config.logisticsRub || 0);
    const customs = calculateRussiaCustomsForIndividual({...inputs, catalogYearEstimate: !commercial});
    snapshot = {...snapshot,customs,customsInput:inputs,missing:customs.missing,customsCompleteness:customs.status,
      customsValue:{...snapshot.customsValue,vehiclePriceRub:officialVehicleRub,totalRub:inputs.customsValueRub,transportIncludedInCustomsValue:includeTransport,transportToBorderRub:Number(resolved.config.logisticsRub || 0),transportExcludedFromCustomsValueRub:includeTransport ? 0 : Number(resolved.config.logisticsRub || 0)},
      warnings:uniqueText([...(snapshot.warnings || []).filter((w:string)=>!w.startsWith("Месяц выпуска неизвестен") && !w.startsWith("Предварительная цена по году выпуска")),...customs.warnings]),
      priceIncludesAllCustoms:customs.status === "ready",priceIncludesUtilizationFee:customs.status === "ready"};
    offer = {...offer,calculationSnapshot:snapshot} as T;
    if (customs.status !== "ready") return {...offer,totalRub:null,publicVisibleRub:undefined,publicSpecificationVerified:false,calculationStatus:"needs_customs_data"} as T;
  }
  if (snapshot.customs?.status !== "ready" || snapshot.priceIncludesAllCustoms === false || snapshot.priceIncludesUtilizationFee === false || snapshot.missing?.length) return offer;
  if (resolved.config.logisticsRateStatus === "unavailable") return {
    ...offer,
    totalRub: null,
    publicVisibleRub: undefined,
    publicSpecificationVerified: false,
    calculationStatus: "needs_currency_rate",
    calculationSnapshot: {
      ...(offer.calculationSnapshot || {}),
      missing: ["fresh_official_usd_logistics_rate"],
      pricingConfidence: "unavailable",
      warnings: uniqueText([...(offer.calculationSnapshot?.warnings || []), "Для расчёта логистики нужен актуальный официальный курс доллара Банка России."]),
    },
  } as T;
  const sourcePriceRub = snapshotSourcePriceRub(offer);
  const customs = snapshotCustomsParts(offer);
  if (!sourcePriceRub || !customs.total) return offer;

  const savedAdjustment = snapshot.sourcePriceAdjustment;
  const adjustment = che168GlobalPriceAdjustment(offer, sourcePriceRub)
    || (market === 'china' && (offer.sourceCurrency === 'USD' || offer.chinaPriceConversion)
      && savedAdjustment?.policy === 'owner_che168_global_minus_2_percent_20260913'
      ? {...savedAdjustment, originalCarPriceRub: sourcePriceRub, adjustmentRub: -Math.round(sourcePriceRub * 0.02)} : undefined);
  const calculation = calculateAvtocenaFromBusinessConfig({
    ...(adjustment ? {
      sourcePriceAdjustmentRub: adjustment.adjustmentRub,
      sourcePriceAdjustmentLabel: adjustment.label,
      sourcePriceAdjustmentNote: adjustment.warning,
    } : {}),
    marketId: market,
    marketConfig: resolved.config,
    sourcePriceRub,
    customsRub: customs.customsRub,
    utilizationFeeRub: customs.utilizationFeeRub,
  });
  const previousTotal = positive(offer.totalRub);
  const changed = previousTotal > 0 && previousTotal !== calculation.totalRub;
  const oldSnapshot = offer.calculationSnapshot || {};
  const repricedAt = new Date(catalogPricingNow()).toISOString();

  return {
    ...offer,
    totalRub: calculation.totalRub,
    ...(Number((offer as any).cardProjectionVersion) >= 3 ? { publicVisibleRub: calculation.totalRub } : {}),
    previousTotalRub: changed ? previousTotal : offer.previousTotalRub,
    priceDeltaRub: changed ? calculation.totalRub - previousTotal : offer.priceDeltaRub,
    priceChangedAt: changed ? repricedAt : offer.priceChangedAt,
    priceMode: (resolved.estimated || oldSnapshot.customs?.ageEstimated) && offer.priceMode !== "auction_start" ? "estimated" : offer.priceMode,
    calculationStatus: offer.priceMode === "auction_start"
      ? "auction_start"
      : resolved.estimated || oldSnapshot.pricingConfidence === "estimated" || oldSnapshot.customs?.ageEstimated
        ? "estimated"
        : "ready",
    calculationSnapshot: {
      ...oldSnapshot,
      ...calculation.snapshot,
      sourcePriceAdjustment: adjustment,
      currencyRate: oldSnapshot.currencyRate,
      sourcePriceRub: oldSnapshot.sourcePriceRub || oldSnapshot.currencyRate?.sourcePriceRub,
      customs: oldSnapshot.customs,
      customsValue: oldSnapshot.customsValue,
      customsCompleteness: oldSnapshot.customsCompleteness,
      powerConfidence: oldSnapshot.powerConfidence,
      powerSource: oldSnapshot.powerSource,
      vehicleKnowledge: oldSnapshot.vehicleKnowledge,
      pricingConfidence: resolved.estimated || oldSnapshot.customs?.ageEstimated ? "estimated" : oldSnapshot.pricingConfidence || "exact",
      estimatedMarketFields: resolved.estimatedFields,
      provisionalMarketConfig: Boolean(resolved.config?.provisional),
      businessConfigVersion: resolved.config?.id,
      businessRepricedAt: repricedAt,
      warnings: uniqueText([...(oldSnapshot.warnings || []), ...resolved.warnings]),
    },
  } as T;
}

async function repriceEditorialOffer<T extends Partial<VehicleOffer>>(offer:T):Promise<T>{
 if(!offer.editorialPriceKey||offer.catalogPricingMode==='seller'||Number(offer.totalRub)>0)return offer;
 if(activeCatalogFxBatch()){
  // The offline context contains the compiled encyclopedia, not mutable detail
  // shards or the general knowledge corpus. Its next stage may fill these gaps.
  if(!specificationEvidenceComplete(offer))return {...offer,totalRub:null,
   previousTotalRub:null,priceDeltaRub:null,publicVisibleRub:undefined,publicSpecificationVerified:false,
   savedCalculationPreview:undefined,deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined,
   calculationStatus:'needs_data',calculationSnapshot:undefined} as T;
  const {calculateOfferWithVerifiedSpecifications}=await import('./customs-pricing');
  const result=await calculateOfferWithVerifiedSpecifications(offer as VehicleOffer);
  return {...result,...((offer as any).cardProjectionVersion?{publicVisibleRub:result.totalRub||undefined}: {})} as T;
 }
 const {calculateOfferWithRussiaCustoms}=await import('./customs-pricing');
 // Compact rows lack engine inputs. Only manually edited rows need a detail read.
 const full=offer.id&&(offer as any).cardProjectionVersion
  ? await (await import('./storage')).getOfferFromCurrentShard(offer.id) : null;
 const result=await calculateOfferWithRussiaCustoms({...full,...offer} as VehicleOffer);
 return {...result,...((offer as any).cardProjectionVersion?{publicVisibleRub:result.totalRub||undefined}: {})} as T;
}

/** Compiled local lookup; the release warmup executes this before activation. */
async function repriceEncyclopediaOffer<T extends Partial<VehicleOffer>>(input:T):Promise<T>{
 const offer=applyEncyclopediaCalculation(applyUaeManualSpecifications(input));
 // A completed price does not imply complete display specifications. Enrich
 // every card first, while preserving the existing Japan/calculated-price path.
 if(offer.market==='japan'||(Number(offer.totalRub)>0&&offer.catalogPricingMode!=='seller'))return offer;
 if(!(hasEncyclopediaCalculationEvidence(offer)||hasAstraPower30Evidence(offer))||!specificationEvidenceComplete(offer))return offer;
 const {calculateOfferWithVerifiedSpecifications}=await import('./customs-pricing');
 const result=await calculateOfferWithVerifiedSpecifications(offer as VehicleOffer);
 if(!(Number(result.totalRub)>0)||result.calculationSnapshot?.customs?.status!=='ready')return {...offer,operational:{...offer.operational,encyclopediaCalculationBlocked:{status:result.calculationStatus,missing:result.calculationSnapshot?.missing||result.calculationSnapshot?.customs?.missing||[]}}};
 return {...result,catalogPricingMode:undefined,sellerPriceRub:undefined,modificationSelection:undefined,
  publicVisibleRub:result.totalRub,publicSpecificationVerified:true} as unknown as T;
}

export async function applyActiveBusinessPricing<T extends Partial<VehicleOffer>>(offer: T): Promise<T> {
  const frozen = preparedMarketOfferGuard(offer); if (frozen) { frozen(); return offer; }
  if (!offer.market) return offer;
  assertFxOfferScope(offer);
  const editorial=await readCatalogEditorial();
  offer=offer.id?applyCatalogEditorial(offer as T & {id:string},editorial):offer;
  assertFxOfferScope(offer);
  offer=await repriceEncyclopediaOffer(await repriceEditorialOffer(await withChinaCnyPrice(offer)));
  const rated = await attachCurrentCurrencyRate(withReplayInputs(safePublicPricing(offer)));
  const configured = await getEffectiveMarketVersion(String(rated.market));
  const repriced = repriceOfferWithBusinessConfig(rated, configured);
  return await applyEncyclopediaDisplayIdentity(repriced as any) as T;
}

/** Shared price replay for selectors and visible cards; no display-identity or saved-draft reads. */
export async function applyActiveBusinessPriceBatch<T extends Partial<VehicleOffer>>(offers: T[], options:{readOnly?:boolean;retainFullSnapshot?:boolean}={}, marketSnapshot?:Promise<Awaited<ReturnType<typeof getEffectiveMarketsWithDefaults>>>|Awaited<ReturnType<typeof getEffectiveMarketsWithDefaults>>): Promise<T[]> {
  if (!offers.length) return offers;
  if(offers.some(offer=>preparedMarketOfferGuard(offer))){
    const mutable=offers.filter(offer=>!preparedMarketOfferGuard(offer));
    const priced=await applyActiveBusinessPriceBatch(mutable,options,marketSnapshot),byId=new Map(mutable.map((offer,i)=>[offer,priced[i]]));
    return offers.map(offer=>{const guard=preparedMarketOfferGuard(offer);if(guard){guard();return offer;}return byId.get(offer)!;});
  }
  const fx = activeCatalogFxBatch();
  if(options.retainFullSnapshot && (!fx||!options.readOnly))throw Error("catalog_fx_full_snapshot_scope");
  offers.forEach(assertFxOfferScope);
  const editorial=await readCatalogEditorial();
  offers=offers.map(offer=>offer.id?applyCatalogEditorial(offer as T & {id:string},editorial):offer);
  offers.forEach(assertFxOfferScope);
  offers=await Promise.all((await withChinaCnyPrices(offers,options)).map(async offer=>repriceEncyclopediaOffer(await repriceEditorialOffer(offer))));
  if (fx && marketSnapshot) throw Error("catalog_fx_external_market_snapshot");
  // A market preparation must not evaluate another market's settings or dates.
  const configsPromise = fx
    ? getEffectiveMarketVersion(fx.receipt.market).then(config => new Map([[fx.receipt.market, config]]))
    : (marketSnapshot ? Promise.resolve(marketSnapshot) : getEffectiveMarketsWithDefaults())
      .then(markets => new Map(markets.map(market => [market.id, market.effectiveVersion || null])));
  const [configs, ratedOffers] = await Promise.all([
    configsPromise,
    Promise.all(offers.map((offer) => attachCurrentCurrencyRate(withReplayInputs(safePublicPricing(offer))))),
  ]);
  const repriced = ratedOffers.map((offer) => {
    const priced = repriceOfferWithBusinessConfig(offer, configs.get(String(offer.market)));
    return options.retainFullSnapshot ? priced : compactRepricedProjection(priced);
  });
  return repriced;
}

export async function applyActiveBusinessPricingBatch<T extends Partial<VehicleOffer>>(offers: T[]): Promise<T[]> {
  if (!offers.length) return offers;
  if(offers.some(offer=>preparedMarketOfferGuard(offer))){
    const mutable=offers.filter(offer=>!preparedMarketOfferGuard(offer)),priced=await applyActiveBusinessPricingBatch(mutable);
    const byId=new Map(mutable.map((offer,i)=>[offer,priced[i]]));
    return offers.map(offer=>{const guard=preparedMarketOfferGuard(offer);if(guard){guard();return offer;}return byId.get(offer)!;});
  }
  // Share one immutable market-settings snapshot across pricing and preview stages.
  // Previously the same batch fetched effective market settings twice.
  const marketsPromise=getEffectiveMarketsWithDefaults();
  const [repriced, markets] = await Promise.all([applyActiveBusinessPriceBatch(offers,{},marketsPromise),marketsPromise]);
  const configs = new Map(markets.map((market) => [market.id, market.effectiveVersion || null]));
  const identified = await applyEncyclopediaDisplayIdentityBatch(repriced as any[]) as T[];
  const { attachJapanDeliveredPreviews } = await import("./japan-delivered-preview");
  const {attachSavedCalculationPreviews}=await import("./saved-calculation-previews");
  const saved=await attachSavedCalculationPreviews(identified).catch(()=>identified);
  const {attachSellerDeliveredPreviews}=await import("./seller-delivered-preview");
  const delivered=await attachSellerDeliveredPreviews(saved,markets);
  const japan=await attachJapanDeliveredPreviews(delivered, configs.get("japan"));
  const {attachManagementPreviews}=await import("./management-previews");
  return attachManagementPreviews(japan,markets);
}

export { attachCurrentCurrencyRate };
