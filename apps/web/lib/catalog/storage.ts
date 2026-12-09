import {georgiaLocalRuntimeConfigured,searchLocalGeorgia,localGeorgiaFacets,localGeorgiaCounts,readLocalGeorgiaOffer,georgiaLocalOfferGuard,carryGeorgiaOfferGuard,withPinnedGeorgiaGeneration} from './georgia-local-reader';
import {greenLocalOfferGuard,carryGreenOfferGuard} from './green-local-reader';
const carryPreparedOfferGuard = <T extends object>(source: object, result: T): T => carryEuropeOfferGuard(source,carryGeorgiaOfferGuard(source,carryGreenOfferGuard(source,carryUaeOfferGuard(source,carryKoreaOfferGuard(source,result)))));
import {europeLocalRuntimeConfigured,searchLocalEurope,localEuropeFacets,localEuropeCounts,readLocalEuropeOffer,europeLocalOfferGuard,carryEuropeOfferGuard,withPinnedEuropeGeneration} from './europe-local-reader';
import {isAllMobiledeOffer} from './mobilede-owner-policy';
import {uaeLocalRuntimeConfigured,searchLocalUae,localUaeFacets,localUaeCounts,readLocalUaeOffer,uaeLocalOfferGuard,carryUaeOfferGuard,withPinnedUaeGeneration} from './uae-local-reader';
import {koreaLocalRuntimeConfigured,searchLocalKorea,localKoreaFacets,localKoreaCounts,readLocalKoreaOffer,koreaLocalOfferGuard,carryKoreaOfferGuard,withPinnedKoreaGeneration} from './korea-local-reader';
import {chinaAggregateCacheKey as originalChinaAggregateCacheKey,legacyAggregateMarketAllowed as chinaLegacyAggregateMarketAllowed,omitLegacyChinaAggregate,readChinaAggregateAuthority,withChinaAggregateAuthority} from './china-public-aggregate';
import {publicJapanChassisEvidence} from './japan-observed-chassis';
import {chinaLocalRuntimeConfigured,searchLocalChina,localChinaFacets,localChinaCounts,readLocalChinaOffer,chinaLocalOfferGuard} from './china-local-reader';
import {budgetSelectionFilterKey} from './budget-selection-key';
import {homeSnapshotMarketIsEmpty} from "./home-editorial-empty";
import {createHomePhaseTiming} from "./home-phase-timing";
import {StableBudgetSelectionCache} from "./stable-budget-selection";
import {AggregateBudgetIndexCache} from './aggregate-budget-index-cache';
import {budgetSelectionBytes,budgetIndexBytes,resetBudgetRowSizes} from './budget-row-size';
import {BudgetSortOrderCache} from './budget-sort-order-cache';
import {budgetSourceRows,resetBudgetSourceIndexes} from './budget-source-index';
import {inspectCompressedSelectors,publishCompressedSelectors,readCompressedSelector,publishSelectorMarket,MAX_PUBLISHED_SELECTOR_BYTES} from './budget-selector-publication';
import {calculatedCatalogPrice} from './calculated-price';
import {compactJapanPowerEstimate} from './ajes-power-estimate';
import {japanSupplierPower,japanUnknownPower} from './japan-source-power';
import {retiredAjesOffer} from './ajes-access-policy';
import {verifyCatalogReadModels} from './verify-read-models';
import {compactFuelPowertrainEvidence} from './specification-evidence-audit';
import {applyUaeManualSpecifications} from './uae-manual-specifications';
import {applyEncyclopediaCalculation,readCalculationIndex} from '../encyclopedia/calculation-index';
import {buildCatalogColorIndex,withCatalogColorFilter,matchesCatalogColor} from './catalog-color-index';
import {parseCatalogSort,compareCatalogTerms,compareSortNumbers,sortNumber} from './catalog-sort';
import {matchesFilterSelection,compileFilterSelection} from './filter-selections';
import {isAllDubicarsOffer,isUnpricedDubicarsOffer} from './dubicars-owner-policy';
import {catalogBodyType} from './pickup-body';
import {filterBudgetRows} from "./budget-selection-filter";
import {BudgetEligibilityCache} from "./budget-eligibility-cache";
import {specificationSelectorDirectory,type CompressedBudgetDirectory} from './budget-selector-codec';
import {enrichBudgetSpecifications} from './budget-specification-index';
import {splitPackedBudgetSelectors,verifiedPackedBudgetSelector,type PackedBudgetDirectory,type PackedBudgetSelector} from './budget-selector-codec';
import {matchingEditorial,withCatalogEditorial,resetCatalogEditorialCache,editorialRevision,editorialEntries,editorialHasHidden,editorialHidden,applyCatalogEditorial,applyCatalogEditorialSpecifications} from "./editorial";
import {splitBudgetMarketIndex,validBudgetMarketIndex,type BudgetMarketDirectory} from './budget-market-index';
import {budgetPricingFingerprint,sharedBudgetPrices,readPreparedBudgetPrices,resetSharedBudgetPriceCache,calculationCacheVersion} from './shared-budget-prices';
import {catalogInventoryAgeDecision,catalogInventoryDate,catalogVehicleExcluded,catalogGrossVehicleWeightKg} from './inventory-admission';
import {compareCatalogDisplayOrder,catalogDisplayOrderComparator} from './display-order';
import {currentDepositCosts} from "./deposit-cost-projection";
import {isReviewedSourceDuplicate, REVIEWED_DUPLICATE_POLICY} from './reviewed-source-duplicates';
import {isChinaModelSpecification} from './china-card-variant';
import { matchesAuctionGrades } from "./auction-grade-filter";
import {splitBudgetReplayIndex,type BudgetReplayChunk,budgetReplayOffer,buildBudgetCountIndex,countBudgetIndex,matchingBudgetIndex,isBudgetCountQuery,type BudgetCountIndex} from "./budget-count-index";
import { getGreenCornerOffer } from "./green-corner";
import { priceCardForCity } from "./card-city-delivery";
import { protectedPhotoUrl } from "./photo-proxy-policy";
import { matchesFuelFilter, compileFuelFilter } from "./fuel-filter";
import { buildJapanPreviewInputIndex, japanPreviewInputPath, matchesJapanPreviewInput } from "./japan-preview-inputs";
import {UnavailableReadCache} from "./unavailable-read-cache";
import { mergeUnavailableOffers, unavailableOfferRecord, type UnavailableOffer } from "./offer-availability";
import { compactPricingSnapshot } from "./compact-pricing-snapshot";
import {datedCatalogPagePath} from "./dated-pages";
import { readCatalogOverview, catalogOverviewMarketComplete, buildCatalogOverviewPayload, catalogOverviewGenerationPath, CATALOG_OVERVIEW_PATH, resetCatalogOverviewCache } from "./overview";
import { selectCatalogPublicationMix } from "./china-source-share";
import { allowedCatalogSourceIds, REQUIRED_CATALOG_SOURCES } from "./required-catalog-sources";
import { boundedDetailShards, writeBoundedDetailShards, detailHash, detailShardPath, type DetailShard } from "./detail-shards";
import { DetailReadCache } from "./detail-read-cache";
import { isSellerPricedOffer } from "./seller-price-contract";
import { safePublicPricing } from "./safe-public-pricing";
import { restoreSourceModelName } from "./source-model-name";
import { confirmedSourceWithdrawalById, isConfirmedSourceWithdrawn } from './confirmed-source-withdrawals';
import { assessJapanExportRestriction } from "./japan-export-restriction";
import { hasModificationSelection, limitModificationInventory } from "./modification-contract";
import { prepareModificationRecovery } from "./modification-recovery";
import { catalogOfferWithinRetention } from "./refresh-policy";
import crypto from "node:crypto";
import sharp from "sharp";
import { getJsonStorage, readDataJson, StorageConflictError, jsonReadByteLength, type JsonReadResult } from "../data";
import { publishAiProductFeed } from "../ai-discovery";
import type { CatalogImage, CatalogMarket, CatalogSearchParams, PublicVehicleOffer, VehicleOffer } from "./types";
import { hasAllowedCatalogSourceProvenance, hasCredibleOfferContent, isCatalogYearAllowed } from "./offer-quality";
import { rankedCatalogImageUrls } from "./image-quality";
import { catalogOfferVisibleRub, catalogRequiredSpecificationRejectionReason, isJapanAuctionOffer, japanAuctionSoldIdentityVerified, japanAuctionSoldPriceVerified } from "./public-priority";
import { normalizeVehicleOfferSpecs } from "./spec-normalization";
import { CATALOG_CHUNK_SIZE, PUBLIC_CATALOG_MARKETS } from "./runtime-config";
import { enforceCatalogModelYearQuota, selectCatalogShowcaseDiversity } from "./inventory-quota";
import { readVehicleKnowledgeModels } from "./vehicle-knowledge";
import {catalogDiscoveryCandidates,matchesCatalogDiscoveryFamily,matchesCatalogDiscoveryModel} from './model-discovery-query';
import { enrichOfferWithKnowledgeCore } from "./knowledge-core";
import { applyEncyclopediaDisplayIdentityBatch } from "./display-identity";
import { catalogPublicPriority, findCatalogPriceOutliers } from "./public-priority";
import { deduplicatePublicCatalogOffers } from "./public-offer-deduplication";
import { isSupportedPublicCatalogIdentity, publicCatalogIdentityRejectionReason } from "./public-identity-policy";

import {publicationWithdrawn, withoutJapanAuctionCounts, retiredSourceUrl} from "./publication-policy";

// A configured Korean authority never contributes its old shared-manifest rows.
// These wrappers leave the existing China authority and all other markets intact.
const legacyAggregateMarketAllowed=(market:unknown)=>chinaLegacyAggregateMarketAllowed(market)&&!(koreaLocalRuntimeConfigured()&&market==='korea')&&!(uaeLocalRuntimeConfigured()&&market==='uae')&&!(georgiaLocalRuntimeConfigured()&&market==='georgia')&&!(europeLocalRuntimeConfigured()&&market==='europe');
const chinaAggregateCacheKey=()=>[...originalChinaAggregateCacheKey(),...(koreaLocalRuntimeConfigured()?['no-old-korea']:[]),...(uaeLocalRuntimeConfigured()?['no-old-uae']:[]),...(georgiaLocalRuntimeConfigured()?['no-old-georgia']:[]),...(europeLocalRuntimeConfigured()?['no-old-europe']:[])];
const omitAnyLegacyAggregate=()=>omitLegacyChinaAggregate()||koreaLocalRuntimeConfigured()||uaeLocalRuntimeConfigured()||georgiaLocalRuntimeConfigured()||europeLocalRuntimeConfigured();
const retiredLegacyCount=(counts:Record<string,number>|undefined)=>(omitLegacyChinaAggregate()?Number(counts?.china||0):0)+(koreaLocalRuntimeConfigured()?Number(counts?.korea||0):0)+(uaeLocalRuntimeConfigured()?Number(counts?.uae||0):0)+(georgiaLocalRuntimeConfigured()?Number(counts?.georgia||0):0)+(europeLocalRuntimeConfigured()?Number(counts?.europe||0):0);

const MARKETS: CatalogMarket[] = [...PUBLIC_CATALOG_MARKETS];
// Owner-requested emergency freeze. Production catalog generations must remain
// immutable while source extraction, identity matching and specification
// confidence are repaired across all six markets. This is deliberately a code
// constant (not an environment toggle), so an old or manually-dispatched
// workflow cannot bypass the freeze with repository secrets. A reviewed code
// change is required to resume Object Storage writes.
export const CATALOG_PRODUCTION_WRITES_PAUSED = true;
// Owner stopped the old five-market collection on 2026-09-08. Reopening requires
// the seller-price catalog contract and an explicit reviewed restart. This
// protects runs using this revision; it cannot cancel a run on an older commit.
export const CATALOG_PRODUCTION_REFRESH_MARKETS: readonly CatalogMarket[] = [];
function isActivePublicCatalogMarket(value: unknown): value is CatalogMarket {
  return String(value || "").toLowerCase() !== "japan" && MARKETS.includes(String(value || "").toLowerCase() as CatalogMarket);
}
const IMAGE_MAX_BYTES = Number(process.env.CATALOG_IMAGE_MAX_BYTES || 8_000_000);
const IMAGE_MAX_WIDTH = Math.max(640, Number(process.env.CATALOG_IMAGE_MAX_WIDTH || 1600));
const IMAGE_MAX_HEIGHT = Math.max(480, Number(process.env.CATALOG_IMAGE_MAX_HEIGHT || 1200));
const IMAGE_WEBP_QUALITY = Math.max(55, Math.min(90, Number(process.env.CATALOG_IMAGE_WEBP_QUALITY || 78)));
const IMAGE_OPTIMIZATION_DISABLED = String(process.env.CATALOG_IMAGE_OPTIMIZATION_DISABLED || "false").toLowerCase() === "true";
const IMAGE_SOURCE_CACHE_VERSION = 1;
const IMAGE_SOURCE_CACHE_SHARD_LIMIT = Math.max(100, Math.min(500, Number(process.env.CATALOG_IMAGE_SOURCE_CACHE_SHARD_LIMIT || 450)));
const IMAGE_SOURCE_HOST_CONCURRENCY = Math.max(1, Math.min(8, Number(process.env.CATALOG_IMAGE_HOST_CONCURRENCY || 3)));
const IMAGE_SOURCE_HOST_RPM = Math.max(30, Math.min(600, Number(process.env.CATALOG_IMAGE_HOST_RPM || 180)));
const INTERNAL_MANIFEST_PATH = "catalog/internal/manifest.json";
const JAPAN_ARCHIVE_MANIFEST_PATH = "catalog/japan-auction-history/manifest.json";
const JAPAN_ARCHIVE_RETENTION_DAYS = 30;
const ALLOWED_IMAGE_HOSTS = [
  /^(.+\.)?encar\.com$/i,
  /^(.+\.)?kcar\.com$/i,
  /^(.+\.)?kcarcdn\.com$/i,
  /^(.+\.)?kcarglobal\.com$/i,
  /^(.+\.)?autowini\.com$/i,
  /^(.+\.)?kbchachacha\.com$/i,
  /^(.+\.)?bobaedream\.co\.kr$/i,
  /^(.+\.)?che168\.com$/i,
  /^(.+\.)?autohome\.com\.cn$/i,
  /^(.+\.)?autoimg\.cn$/i,
  /^(.+\.)?dongchedi\.com$/i,
  /^(.+\.)?byteimg\.com$/i,
  /^(.+\.)?guazi\.com$/i,
  /^(.+\.)?guazistatic-global\.com$/i,
  /^(.+\.)?xin\.com$/i,
  /^(.+\.)?taoche\.com$/i,
  /^(.+\.)?58che\.com$/i,
  /^(.+\.)?58cdn\.com\.cn$/i,
  /^(.+\.)?ganji\.com$/i,
  /^(.+\.)?yiche\.com$/i,
  /^(.+\.)?bitauto\.com$/i,
  /^(.+\.)?xcar\.com\.cn$/i,
  /^(.+\.)?cn2che\.com$/i,
  /^(.+\.)?273\.cn$/i,
  /^(.+\.)?autocango\.com$/i,
  /^(.+\.)?beforward\.jp$/i,
  /^(.+\.)?bf\.jp$/i,
  /^(.+\.)?goo-net\.com$/i,
  /^(.+\.)?goo-net-exchange\.com$/i,
  /^(.+\.)?jpauc\.com$/i,
  /^(.+\.)?carvector\.com$/i,
  /^(.+\.)?jp\.center$/i,
  /^(.+\.)?prestigemotorsport\.com\.au$/i,
  /^(.+\.)?sbtjapan\.com$/i,
  /^(.+\.)?tc-v\.com$/i,
  /^(.+\.)?carfromjapan\.com$/i,
  /^(.+\.)?japan-partner\.com$/i,
  /^(.+\.)?carused\.jp$/i,
  /^(.+\.)?cardealpage\.com$/i,
  /^(.+\.)?picknbuy24\.com$/i,
  /^(.+\.)?autocomjapan\.com$/i,
  /^(.+\.)?everycar\.jp$/i,
  /^(.+\.)?autorec\.co\.jp$/i,
  /^(.+\.)?nikkyo\.com$/i,
  /^(.+\.)?providecars\.com$/i,
  /^(.+\.)?dvmjapan\.com$/i,
  /^(.+\.)?jvsglobal\.net$/i,
  /^(.+\.)?buymycar\.co\.jp$/i,
  /^(.+\.)?japanesecartrade\.com$/i,
  /^(.+\.)?royal-trading\.jp$/i,
  /^(.+\.)?japantransit\.ru$/i,
  /^(.+\.)?dubicars\.com$/i,
  /^(.+\.)?dubizzle\.com$/i,
  /^(.+\.)?dubizzlecdn\.com$/i,
  /^(.+\.)?dubicdn\.com$/i,
  /^(.+\.)?yallamotor\.com$/i,
  /^(.+\.)?carswitch\.com$/i,
  /^(.+\.)?myauto\.ge$/i,
  /^(.+\.)?my\.ge$/i,
  /^(.+\.)?autopapa\.ge$/i,
  /^(.+\.)?auto\.ge$/i,
  /^(.+\.)?ss\.ge$/i,
  /^(.+\.)?mymarket\.ge$/i,
  /^(.+\.)?autouncle\.(?:de|com|dk|se|no|fr|it|es|nl|be|at|ch)$/i,
  /^(.+\.)?autoscout24\.(?:com|de|fr|it|nl|be|at|ch|es|pl)$/i,
  /^(.+\.)?mobile\.de$/i,
  // Exact CDN used by the identity-bound mobile.de consumer gallery.
  /^img\.classistatic\.de$/i,
  /^(.+\.)?otomoto\.pl$/i,
  /^(.+\.)?olxcdn\.com$/i,
  /^(.+\.)?lacentrale\.fr$/i,
  /^(.+\.)?leboncoin\.fr$/i,
  /^(.+\.)?subito\.it$/i,
  /^(.+\.)?coches\.net$/i,
  /^(.+\.)?standvirtual\.com$/i,
  /^(.+\.)?marktplaats\.nl$/i,
  /^(.+\.)?gaspedaal\.nl$/i,
  /^(.+\.)?bilbasen\.dk$/i,
  /^(.+\.)?finn\.no$/i,
  /^(.+\.)?blocket\.se$/i,
  /^(.+\.)?bytbil\.com$/i,
  /^(.+\.)?willhaben\.at$/i,
  /^(.+\.)?car\.gr$/i,
  /^(.+\.)?autotrader\.co\.uk$/i,
  /^(.+\.)?motors\.co\.uk$/i,
  /^(.+\.)?hasznaltauto\.hu$/i,
  /^(.+\.)?tipcars\.com$/i,
  /^(.+\.)?bazos\.(?:cz|sk)$/i,
  /^(.+\.)?cloudfront\.net$/i,
  /^(.+\.)?amazonaws\.com$/i,
  /^(.+\.)?imgix\.net$/i,
  /^(.+\.)?cloudinary\.com$/i,
  /^(.+\.)?scene7\.com$/i,
  /^(.+\.)?akamaihd\.net$/i,
  /^(.+\.)?akamaized\.net$/i,
  /^(.+\.)?alicdn\.com$/i,
  /^(.+\.)?qiniucdn\.com$/i,
  /^(.+\.)?imagekit\.io$/i,
  /^img\.avtocena\.com$/i,
];
export { CATALOG_CHUNK_SIZE };
export type OfferLocation = { market: CatalogMarket; chunk: string };
export type CatalogManifest = { version: 2; generationId: string; updatedAt: string; markets: Record<string, { count: number; chunks: string[]; updatedAt: string; provider?: "auto_api_encar" }> };
type JapanAuctionArchiveManifest = { version: 1; updatedAt: string; retentionDays: 30; activeSlot: "a" | "b"; count: number; chunks: string[]; contentHash: string };
export type CatalogFacets = { generationId: string; makes: string[]; models: Array<{ make: string; model: string; aliases?: string[]; popularityDecile?: number }>; markets: string[]; bodyTypes: string[]; fuels: string[]; transmissions: string[]; drives: string[] };
export type CatalogBrandSummaryModel = { model: string; count: number; marketCounts: Record<string, number> };
export type CatalogBrandSummary = { generationId: string; brands: Record<string, { make: string; count: number; marketCounts: Record<string, number>; models: CatalogBrandSummaryModel[] }> };
export type CatalogSearchProjection = {
  paidEncar?: true;
  chassisCode?:string; engineCode?:string; generation?:string;
  fuelPowertrainEvidence?:VehicleOffer["fuelPowertrainEvidence"];
  encyclopediaCalculation?:VehicleOffer["encyclopediaCalculation"];
  motorPeakKw?:number; batteryKwh?:number;
  astraPower30Evidence?:VehicleOffer["astraPower30Evidence"];
  inventorySourceDate?:string; grossVehicleWeightKg?:number; vehicleCategory?:VehicleOffer["vehicleCategory"];
  chinaPriceConversion?:VehicleOffer["chinaPriceConversion"];
  japanDeliveredPreview?: {totalRub:number;engineCc?:number;estimated:boolean};
  catalogKind?: VehicleOffer["catalogKind"];
  catalogPricingMode?: "seller"; sellerPriceRub?: number;
  id: string; market: string; make: string; model: string; year: number; totalRub?: number | null; mileageKm?: number; engineCc?: number; powerHp?: number;
  color?: string; fuel?: string; bodyType?: string; transmission?: string; drive?: string; auctionGrade?: string; auctionDate?: string; updatedAt?: string; firstSeenAt?: string; sourcePublishedAt?: string;
  trim?: string; powerKw?: number; icePowerKw?: number; powertrainKind?: string; power30MinKw?: number; power30MinKwByMotor?: number[]; utilizationPowerKw?: number;
  powerDataConfidence?: string; powerDataSource?: string; transportToBorderRub?: number;
  japanExportRestriction?: VehicleOffer["japanExportRestriction"];
  modificationSelection?: VehicleOffer["modificationSelection"]; recoveryQualification?: VehicleOffer["recoveryQualification"];
  sourcePrice?: number | null; sourceCurrency?: string | null; priceMode?: string; previousTotalRub?: number | null; priceDeltaRub?: number | null; priceChangedAt?: string;
  calculationStatus?: string; calculationSnapshot?: VehicleOffer["calculationSnapshot"]; publicVisibleRub?: number; publicSpecificationVerified?: boolean; cardImageUrl?: string; seriesId?: string; sourceGroup?: string; cardProjectionVersion?: 1 | 2 | 3;
};
export function publicOffer(offer: VehicleOffer): PublicVehicleOffer { const frozen=chinaLocalOfferGuard(offer)||koreaLocalOfferGuard(offer)||uaeLocalOfferGuard(offer)||greenLocalOfferGuard(offer)||georgiaLocalOfferGuard(offer)||europeLocalOfferGuard(offer); if(frozen)frozen(); else offer=applyCatalogEditorial(offer); const safe = frozen?offer:safePublicPricing(offer); const { operational, vin, frameNumber, sourceId, ...dto } = safe as any; const chassisCode = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/.test(String(operational?.chassisCode || dto.chassisCode || "").trim()) ? String(operational?.chassisCode || dto.chassisCode).trim() : undefined; return carryPreparedOfferGuard(offer, { ...dto, japanChassisEvidence:publicJapanChassisEvidence(safe,chassisCode), ...(offer.market === "korea" && offer.sourceId === "encar_direct" && operational?.provider === "auto_api_encar" ? {paidEncar:true} : {}), ...(offer.market === "uae" && offer.sourceId === "dubicars_uae_exact" && uaeLocalOfferGuard(offer) ? {paidDubicars:true} : {}), ...(offer.market === "europe" && offer.sourceId === "mobile_de_open" && europeLocalOfferGuard(offer) ? {paidMobilede:true} : {}), japanPowerEstimate:compactJapanPowerEstimate(safe), japanSupplierPower:japanSupplierPower(safe), japanPowerUnknown:japanUnknownPower(safe)||undefined, fuelPowertrainEvidence:compactFuelPowertrainEvidence(safe), chassisCode, bodyType:catalogBodyType(offer), catalogEntryKind:isChinaModelSpecification(offer)?"model_variant":undefined, cardImageUrl: dto.cardImageUrl ? protectedPhotoUrl(dto.cardImageUrl, offer.market) : undefined, japanExportRestriction: assessJapanExportRestriction(offer), images: offer.images.map((img) => ({ id: img.id, role: img.role, url: protectedPhotoUrl(img.url, offer.market), width: img.width, height: img.height, size: img.size, mimeType: img.mimeType })) } as any); }
export function compactPublicStorageOffer(offer: VehicleOffer): VehicleOffer {
  // Source adapters may retain complete HTML/JSON responses in operational.raw
  // for diagnostics. Public generations are immutable and were duplicating that
  // payload (hundreds of MB per generation) even though public readers never use
  // it. Keep the normalized card, calculation and verification metadata only.
  const operational = { ...(offer.operational || {}) } as any;
  const publicJapanSoldIdentityVerified = isJapanAuctionOffer(offer) && japanAuctionSoldIdentityVerified(offer);
  const publicJapanSoldPriceVerified = isJapanAuctionOffer(offer) && japanAuctionSoldPriceVerified(offer);
  // Preserve existing photo attestation before discarding bulky source responses.
  if (operational.raw?.listingBoundImages === true || operational.raw?.photoIdentityVerified === true || operational.raw?.detailIdentityVerified === true) operational.photoIdentityVerified = true;
  delete operational.raw;
  delete operational.publicJapanSoldIdentityVerified;
  delete operational.publicJapanSoldPriceVerified;
  if (publicJapanSoldIdentityVerified) operational.publicJapanSoldIdentityVerified = true;
  if (publicJapanSoldPriceVerified) operational.publicJapanSoldPriceVerified = true;
  return { ...offer, inventorySourceDate:catalogInventoryDate(offer), grossVehicleWeightKg:catalogGrossVehicleWeightKg(offer), operational };
}
export function stableOfferId(sourceId: string, sourceOfferId: string) { return crypto.createHash("sha256").update(`${sourceId}:${sourceOfferId}`).digest("hex").slice(0, 24); }
export function publicImageUrl(imageId: string, objectKey: string) { const cdn = process.env.CATALOG_IMAGE_CDN_URL?.replace(/\/+$/g, ""); return cdn ? `${cdn}/${objectKey}` : `/api/catalog/images/${imageId}`; }

type ImageSourceCacheRecord = { objectKey: string; imageId: string; checksum: string; mimeType: string; size: number; createdAt: string };
type ImageSourceCacheShard = { version: 1; records: Record<string, ImageSourceCacheRecord> };
const imageSourceCacheMemory = new Map<string, ImageSourceCacheShard>();
const imageSourceCacheLocks = new Map<string, Promise<unknown>>();
const imageHostStates = new Map<string, { active: number; nextStartAt: number; blockedUntil: number; failures: number; waiters: Array<() => void> }>();

function normalizedImageSourceUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  url.hash = "";
  const transient = /^(x-amz-(algorithm|credential|date|expires|signedheaders|signature|security-token)|key-pair-id|signature|expires)$/i;
  for (const key of [...url.searchParams.keys()]) if (transient.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return url.toString();
}

function imageSourceCacheIdentity(rawUrl: string) {
  const hash = crypto.createHash("sha256").update(normalizedImageSourceUrl(rawUrl)).digest("hex");
  return { hash, shardPath: `catalog/image-source-cache/v${IMAGE_SOURCE_CACHE_VERSION}/${hash.slice(0, 3)}.json` };
}

async function withImageSourceCacheLock<T>(key: string, fn: () => Promise<T>) {
  const previous = imageSourceCacheLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  imageSourceCacheLocks.set(key, previous.then(() => current, () => current));
  await previous.catch(() => undefined);
  try { return await fn(); }
  finally { release(); }
}

async function readImageSourceCacheShard(shardPath: string) {
  const cached = imageSourceCacheMemory.get(shardPath);
  if (cached) return cached;
  const stored = await getJsonStorage().readJson<ImageSourceCacheShard>(shardPath, { version: 1, records: {} }).catch(() => ({ version: 1 as const, records: {} }));
  const valid = stored?.version === 1 && stored.records && typeof stored.records === "object" ? stored : { version: 1 as const, records: {} };
  imageSourceCacheMemory.set(shardPath, valid);
  return valid;
}

async function rememberImageSource(rawUrl: string, image: CatalogImage) {
  const { hash, shardPath } = imageSourceCacheIdentity(rawUrl);
  await withImageSourceCacheLock(shardPath, async () => {
    const storage = getJsonStorage();
    for (let attempt = 0; attempt < 6; attempt++) {
      const meta = await storage.readJsonWithMeta<ImageSourceCacheShard>(shardPath, { version: 1, records: {} });
      const current = meta.value?.version === 1 && meta.value.records && typeof meta.value.records === "object" ? meta.value : { version: 1 as const, records: {} };
      const existing = current.records[hash];
      if (existing?.objectKey === image.objectKey && existing?.checksum === image.checksum) { imageSourceCacheMemory.set(shardPath, current); return; }
      const entries = Object.entries(current.records).filter(([key]) => key !== hash);
      const retained = entries.length >= IMAGE_SOURCE_CACHE_SHARD_LIMIT ? entries.slice(entries.length - IMAGE_SOURCE_CACHE_SHARD_LIMIT + 1) : entries;
      const next: ImageSourceCacheShard = { version: 1, records: Object.fromEntries([...retained, [hash, { objectKey: image.objectKey, imageId: image.id, checksum: image.checksum, mimeType: image.mimeType, size: image.size, createdAt: new Date().toISOString() }]]) };
      try {
        await storage.writeJson(shardPath, next, meta.found && meta.etag ? { ifMatch: meta.etag } : { ifNoneMatch: "*" });
        imageSourceCacheMemory.set(shardPath, next);
        return;
      } catch (error) {
        if (!(error instanceof StorageConflictError)) throw error;
      }
    }
  });
}

async function cachedImageForSource(rawUrl: string) {
  const { hash, shardPath } = imageSourceCacheIdentity(rawUrl);
  const record = (await readImageSourceCacheShard(shardPath)).records[hash];
  if (!record?.objectKey || !(await getJsonStorage().binaryExists?.(record.objectKey).catch(() => false))) return null;
  return { id: record.imageId, url: publicImageUrl(record.imageId, record.objectKey), objectKey: record.objectKey, checksum: record.checksum, mimeType: record.mimeType, size: record.size } satisfies CatalogImage;
}

async function withImageHostLimit<T>(hostname: string, fn: () => Promise<T>) {
  const state = imageHostStates.get(hostname) || { active: 0, nextStartAt: 0, blockedUntil: 0, failures: 0, waiters: [] };
  imageHostStates.set(hostname, state);
  while (state.active >= IMAGE_SOURCE_HOST_CONCURRENCY) await new Promise<void>((resolve) => state.waiters.push(resolve));
  const waitMs = Math.max(0, state.nextStartAt - Date.now(), state.blockedUntil - Date.now());
  if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
  state.active++;
  state.nextStartAt = Date.now() + Math.ceil(60_000 / IMAGE_SOURCE_HOST_RPM);
  try { const result = await fn(); state.failures = 0; return result; }
  catch (error) {
    state.failures++;
    if (String(error instanceof Error ? error.message : error).includes("image_source_rate_limited")) state.blockedUntil = Date.now() + Math.min(5 * 60_000, 30_000 * 2 ** Math.min(3, state.failures - 1));
    throw error;
  }
  finally { state.active--; state.waiters.shift()?.(); }
}

export function resetImageSourceCacheForTests() { imageSourceCacheMemory.clear(); imageSourceCacheLocks.clear(); imageHostStates.clear(); }
const MAX_INDEX_SHARD_BYTES = 180;
export function catalogIndexShardKey(value?: string | number) {
  const normalized = String(value || "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "unknown";
  if (Buffer.byteLength(normalized, "utf8") <= MAX_INDEX_SHARD_BYTES) return normalized;
  const digest = crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 16);
  let prefix = "";
  for (const character of normalized) {
    if (Buffer.byteLength(`${prefix}${character}`, "utf8") > 150) break;
    prefix += character;
  }
  prefix = prefix.replace(/-+$/g, "");
  return `${prefix || "value"}-${digest}`;
}
const cleanShard = catalogIndexShardKey;
function cleanFacet(value: unknown) { return String(value || "").replace(/\s+/g, " ").trim(); }
export function catalogMakeFilterValues(value: unknown) {
  return [...new Set(String(value || "").split(",").map(cleanFacet).filter(Boolean))];
}
function generationPath(generationId: string, rel: string) { return `catalog/generations/${generationId}/${rel}`; }
function currentProjectionPath(market: string) { return `catalog/public/projection/${cleanShard(market)}.json`; }
function catalogBrandReadModelKey(value: unknown) { return cleanFacet(value).toLocaleLowerCase("ru-RU"); }
function generationBrandProjectionPath(generationId: string, make: string) { return generationPath(generationId, `indexes/projection-brand/${currentBrandProjectionPath(make).split("/").at(-1)}`); }
function currentBrandProjectionPath(make: string) {
  const normalized = catalogBrandReadModelKey(make);
  const digest = crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 16);
  const label = cleanShard(make);
  return `catalog/public/projection-brand/${label}-${digest}.json`;
}
const CURRENT_ALL_MARKETS_PROJECTION = "all";
// Source-native IDs often start with a non-hex source name. Stripping that name
// made every JPAuc offer collapse into the same `ac` object (10k+ full records),
// which timed out detail reads and surfaced as a 404. Hash the complete stable ID
// so every source is distributed uniformly across the 256 bounded read shards.
export function currentOfferShardName(id: string) {
  return detailHash(id).slice(0, 2);
}
function currentOfferShardPath(id: string) { return `catalog/public/offers/${currentOfferShardName(id)}.json`; }
const CURRENT_FACETS_PATH = "catalog/public/facets.json";
const CURRENT_BRAND_SUMMARY_PATH = "catalog/public/brand-summary.json";
function uniqueText(values: unknown[]) { return [...new Set(values.map(cleanFacet).filter(Boolean))]; }
export function buildCatalogBrandSummary(generationId: string, rows: CatalogSearchProjection[]): CatalogBrandSummary {
  const brands = new Map<string, { make: string; count: number; marketCounts: Record<string, number>; models: Map<string, CatalogBrandSummaryModel> }>();
  for (const row of rows) {
    const make = cleanFacet(row.make);
    const model = cleanFacet(row.model);
    if (!make) continue;
    const brandKey = catalogBrandReadModelKey(make);
    const brand = brands.get(brandKey) || { make, count: 0, marketCounts: {}, models: new Map<string, CatalogBrandSummaryModel>() };
    brand.count += 1;
    if (row.market) brand.marketCounts[row.market] = (brand.marketCounts[row.market] || 0) + 1;
    if (model) {
      const modelKey = model.toLocaleLowerCase("ru-RU");
      const current = brand.models.get(modelKey) || { model, count: 0, marketCounts: {} };
      current.count += 1;
      if (row.market) current.marketCounts[row.market] = (current.marketCounts[row.market] || 0) + 1;
      brand.models.set(modelKey, current);
    }
    brands.set(brandKey, brand);
  }
  return {
    generationId,
    brands: Object.fromEntries([...brands.entries()]
      .sort((a, b) => a[1].make.localeCompare(b[1].make, "ru"))
      .map(([key, brand]) => [key, {
        make: brand.make, count: brand.count, marketCounts: brand.marketCounts,
        models: [...brand.models.values()].sort((a, b) => b.count - a.count || a.model.localeCompare(b.model, "ru")),
      }])),
  };
}
// Opt-in metadata on the real v2 schema; the native manifest never sets it.
export type CatalogPreparedChinaManifest = CatalogManifest & {
  markets:Record<string,CatalogManifest['markets'][string] & {preparedChinaPriceReadV1?:{directorySha256:string}}>;
};

export function offerPath(generationId: string, market: string, chunk: string) { return generationPath(generationId, `offers/${market}/${chunk}.json`); }
function storedOfferChunkPath(generationId: string, market: string, chunk: string) {
  return String(chunk || "").startsWith("catalog/") ? String(chunk) : offerPath(generationId, market, chunk);
}
export function chunkName(index: number) { return `chunk-${String(index).padStart(4, "0")}`; }
// The manifest is tiny but a signed cross-service Object Storage GET can take
// several seconds after a container resumes. Catalog publications are atomic
// and tolerate a short visibility delay, so keep it in the warm process long
// enough for a real browsing session instead of re-reading it on every tap.
const MANIFEST_CACHE_MS = Math.max(1_000, Number(process.env.CATALOG_MANIFEST_CACHE_MS || 60_000));
let manifestCache: { expiresAt: number; promise: Promise<CatalogManifest> } | null = null;
async function readManifest(): Promise<CatalogManifest> {
  const now = Date.now();
  if (manifestCache && manifestCache.expiresAt > now) return manifestCache.promise;
  const promise = readDataJson<CatalogManifest>("catalog/manifest.json", { version: 2, generationId: "empty", updatedAt: "", markets: {} })
    .catch((error) => { manifestCache = null; throw error; });
  manifestCache = { expiresAt: now + MANIFEST_CACHE_MS, promise };
  return promise;
}
export async function hasPublishedPaidEncar() {
  const korea = (await readManifest()).markets?.korea;
  return korea?.provider === "auto_api_encar" && korea.count > 0;
}
export async function catalogGenerationId() { return (await readManifest()).generationId; }
async function readIndex<T>(generationId: string, path: string, fallback: T) { return readDataJson<T>(generationPath(generationId, `indexes/${path}`), fallback); }
async function writeJsonAtomic(path: string, value: unknown, ifNoneMatch = true) { const storage = getJsonStorage(); try { await storage.writeJson(path, value, ifNoneMatch ? { ifNoneMatch: "*" } : undefined); } catch (e) { if (e instanceof StorageConflictError && ifNoneMatch) return; throw e; } }

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  if (!items.length) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }));
  return results;
}

export function searchProjectionFromOffer(offer: VehicleOffer): CatalogSearchProjection {
  offer = safePublicPricing(offer);
  const visibleRub = catalogOfferVisibleRub(offer);
  const raw: any = offer.operational?.raw || {};
  return {
    chassisCode:(offer as any).chassisCode||offer.operational?.chassisCode,engineCode:(offer as any).engineCode,generation:(offer as any).generation,
    inventorySourceDate:catalogInventoryDate(offer),grossVehicleWeightKg:catalogGrossVehicleWeightKg(offer),vehicleCategory:offer.vehicleCategory,
    catalogPricingMode: offer.catalogPricingMode, sellerPriceRub: offer.sellerPriceRub, catalogKind: offer.catalogKind,
    id: offer.id, market: String(offer.market || ""), make: cleanFacet(offer.make), model: cleanFacet(offer.model), year: Number(offer.year || 0),
    totalRub: visibleRub || null, mileageKm: offer.mileageKm, engineCc: offer.engineCc, powerHp: offer.powerHp, color:cleanFacet(offer.color), fuel: cleanFacet(offer.fuel), bodyType: catalogBodyType(offer),
    transmission: cleanFacet(offer.transmission), drive: cleanFacet(offer.drive), auctionGrade: cleanFacet(offer.auctionGrade), japanExportRestriction: assessJapanExportRestriction(offer), auctionDate: offer.auctionDate, updatedAt: offer.updatedAt,
    firstSeenAt: offer.firstSeenAt, sourcePublishedAt: String((offer.operational as any)?.sourcePublishedAt || "") || undefined,
    motorPeakKw:offer.motorPeakKw,batteryKwh:offer.batteryKwh,
    trim: cleanFacet(offer.trim), powerKw: offer.powerKw, icePowerKw: offer.icePowerKw, powertrainKind: offer.powertrainKind, power30MinKw: offer.power30MinKw, power30MinKwByMotor: offer.power30MinKwByMotor, utilizationPowerKw: offer.utilizationPowerKw,
    powerDataConfidence: offer.powerDataConfidence, powerDataSource: offer.powerDataSource, transportToBorderRub: offer.transportToBorderRub,
    modificationSelection: offer.modificationSelection, recoveryQualification: offer.recoveryQualification,
    fuelPowertrainEvidence:compactFuelPowertrainEvidence(offer), encyclopediaCalculation:offer.encyclopediaCalculation, astraPower30Evidence:offer.astraPower30Evidence, chinaPriceConversion:offer.chinaPriceConversion, sourcePrice: offer.sourcePrice, sourceCurrency: offer.sourceCurrency, priceMode: offer.priceMode, previousTotalRub: visibleRub ? offer.previousTotalRub : null, priceDeltaRub: visibleRub ? offer.priceDeltaRub : null, priceChangedAt: offer.priceChangedAt,
    calculationStatus: offer.calculationStatus, calculationSnapshot: {
      currencyRate: offer.calculationSnapshot?.currencyRate,
      pricingConfidence: offer.calculationSnapshot?.pricingConfidence,
      powerScenario: offer.calculationSnapshot?.powerScenario,
      powerRequiresConfirmation: offer.calculationSnapshot?.powerRequiresConfirmation,
      customs: offer.calculationSnapshot?.customs?.utilizationPowerKw
        ? { utilizationPowerKw: offer.calculationSnapshot.customs.utilizationPowerKw }
        : undefined,
      ...compactPricingSnapshot(offer),
    },
    publicVisibleRub: visibleRub || undefined, publicSpecificationVerified: visibleRub > 0 && !catalogRequiredSpecificationRejectionReason(offer), cardImageUrl: rankedCatalogImageUrls(offer)[0] || undefined,
    seriesId: String(raw?.listing?.seriesId || raw?.seriesId || (offer as any)?.seriesId || "") || undefined,
    ...(offer.market === "korea" && offer.sourceId === "encar_direct" && offer.operational?.provider === "auto_api_encar" ? {paidEncar:true as const} : {}),
    ...(offer.market === "europe" && offer.sourceId === "mobile_de_open" && offer.operational?.provider === "auto_api_mobilede" ? {paidMobilede:true as const} : {}),
    sourceGroup: String(offer.sourceId || "") || undefined, cardProjectionVersion: 3,
  };
}
export function projectionCanRenderCard(row: CatalogSearchProjection) {
  return projectionCanRenderCardAt(row,new Date());
}
function projectionCanRenderCardAt(row: CatalogSearchProjection, now: Date) {
  if(publicationWithdrawn(row))return false;
  if(isAllMobiledeOffer(row))return !isConfirmedSourceWithdrawn(row)&&!isReviewedSourceDuplicate(row);
  if(!catalogInventoryAgeDecision(row,now).eligible || catalogVehicleExcluded(row)) return false;
  if (isConfirmedSourceWithdrawn(row) || isReviewedSourceDuplicate(row)) return false;
  row = safePublicPricing(row);
  return [1, 2, 3].includes(Number(row.cardProjectionVersion))
    && Boolean(row.id && row.market && row.make && row.model && row.year && (row.cardImageUrl||isAllDubicarsOffer(row)))
    && (isUnpricedDubicarsOffer(row) || isSellerPricedOffer(row) || hasModificationSelection(row) || (catalogOfferVisibleRub(row) > 0
    && !catalogRequiredSpecificationRejectionReason(row)));
}
// Current read-model rows are immutable until their existing cache expires.
// Facets and six market searches share those objects: validate each once rather
// than rerunning the full specification audit for every consumer of a page.
let preparedProjectionRows = new WeakMap<CatalogSearchProjection, CatalogSearchProjection | null>();
let projectionAdmissionCache=new WeakMap<CatalogSearchProjection,{day:string;eligible:boolean}>();
export function prepareCatalogProjectionRows(rows: CatalogSearchProjection[]) {
  const visible: CatalogSearchProjection[] = [];
  const now=new Date(),day=new Date(now.getTime()+7*3600000).toISOString().slice(0,10);
  for (const input of rows) {
    if (!preparedProjectionRows.has(input)) {
      const normalized = safePublicPricing(applyEncyclopediaCalculation(applyUaeManualSpecifications(input)));
      const valid = projectionCanRenderCard(normalized) ? normalized : null;
      preparedProjectionRows.set(input, valid);
      if (valid) preparedProjectionRows.set(valid, valid);
    }
    const row = preparedProjectionRows.get(input);
    if(row){
      let admission=projectionAdmissionCache.get(row);
      if(!admission||admission.day!==day){admission={day,eligible:catalogInventoryAgeDecision(row,now).eligible&&!catalogVehicleExcluded(row)};projectionAdmissionCache.set(row,admission);}
      if(admission.eligible&&!editorialHidden(row))visible.push(applyCatalogEditorialSpecifications(row));
    }
  }
  return visible;
}
/** Release workers may prepare exact future policy days without changing the
 * process clock or poisoning the current-day weak caches. */
export function prepareCatalogProjectionRowsForDate(rows: CatalogSearchProjection[], now: Date) {
  return rows.map(input=>safePublicPricing(applyEncyclopediaCalculation(applyUaeManualSpecifications(input))))
    .filter(row=>projectionCanRenderCardAt(row,now)&&!editorialHidden(row)).map(row=>applyCatalogEditorialSpecifications(row));
}
function publishedOfferCanRenderUnderCurrentPolicy(offer: VehicleOffer) {
  if(publicationWithdrawn(offer))return false;
  if(isAllMobiledeOffer(offer))return !isConfirmedSourceWithdrawn(offer)&&!isReviewedSourceDuplicate(offer);
  if(!catalogInventoryAgeDecision(offer).eligible || catalogVehicleExcluded(offer))return false;
  if (isConfirmedSourceWithdrawn(offer) || isReviewedSourceDuplicate(offer)) return false;
  offer = safePublicPricing(offer);
  return isUnpricedDubicarsOffer(offer) || isSellerPricedOffer(offer) || hasModificationSelection(offer) || (catalogOfferVisibleRub(offer) > 0
    && !catalogRequiredSpecificationRejectionReason(offer));
}
function publicOfferFromProjection(row: CatalogSearchProjection): PublicVehicleOffer {
  row = applyCatalogEditorial(safePublicPricing(row));
  const { sourceGroup: _sourceGroup, operational: _operational, ...publicRow } = row as CatalogSearchProjection & {operational?:unknown};
  const imageUrl = protectedPhotoUrl(String(row.cardImageUrl || ""), row.market);
  return {
    ...publicRow, bodyType:catalogBodyType(row), catalogEntryKind:isChinaModelSpecification(row)?"model_variant":undefined, cardImageUrl: imageUrl, status: "active", offerType: "fixed", priceMode: (row.priceMode || "fixed") as any, calculationStatus: (row.calculationStatus || "needs_data") as any,
    sourcePrice: row.sourcePrice ?? null, sourceCurrency: row.sourceCurrency ?? null,
    images: imageUrl ? [{ id: "", url: imageUrl, width: undefined, height: undefined, size: 0, mimeType: "image/jpeg" }] : [],
    firstSeenAt: row.firstSeenAt || row.updatedAt || "", updatedAt: row.updatedAt || row.firstSeenAt || "",
  } as any;
}
function offerDetailFromProjection(row: CatalogSearchProjection): VehicleOffer {
  const id = String(row.id || "");
  const separator = id.indexOf(":");
  const sourceId = separator > 0 ? id.slice(0, separator) : "public_projection";
  const sourceOfferId = separator > 0 ? id.slice(separator + 1) : id;
  const japanAuction = row.market === "japan" && /(?:auction|auc|jpauc|carvector|prestige|jpcenter)/i.test(sourceId);
  return {
    ...(publicOfferFromProjection(row) as any),
    sourceId,
    sourceOfferId,
    offerType: japanAuction ? "auction" : "fixed",
    catalogKind: japanAuction ? "auction_result" : "listing",
    operational: { publicProjectionDetailFallback: true },
  } as VehicleOffer;
}
function offerProjectionScopeFromId(id: string) {
  const sourceId = String(id || "").split(":", 1)[0];
  if ([
    "jpauc_japan_past_open",
    "carvector_japan_stat_open",
    "prestige_japan_auctions_open",
    "auctiondatasearch_japan_open",
    "jpcenter_japan_catalog_open",
  ].includes(sourceId)) return "japan";
  return CURRENT_ALL_MARKETS_PROJECTION;
}
export function isJapanCatalogOfferId(id: string) {
  return offerProjectionScopeFromId(id) === "japan";
}
async function getOfferFromCurrentProjectionLegacy(id: string) {
  if (/^green-\d+$/.test(id)) return getGreenCornerOffer(id);
  const manifest = await readManifest();
  // A complete immutable ID index is authoritative for absence. Do not fetch
  // the full six-market projection again for a genuinely missing detail page.
  if (offerLookupCacheGeneration === manifest.generationId && offerLocationIndexCache) {
    const index = await offerLocationIndexCache;
    if (index.generationId === manifest.generationId && !index.byId[id]) return null;
  }
  const projectionScope = offerProjectionScopeFromId(id);
  // Share the bounded market projection read across simultaneous card opens.
  // At a generation cutover, bypass a stale in-process entry exactly once.
  let projection = await readCurrentSearchProjection(projectionScope);
  if (projection.generationId !== manifest.generationId) {
    projection = await readDataJson<{ generationId: string; items: CatalogSearchProjection[] }>(
      currentProjectionPath(projectionScope),
      { generationId: "", items: [] },
    );
  }
  if (projection.generationId !== manifest.generationId) return null;
  const row = (projection.items || []).find((item) => item.id === id && isActivePublicCatalogMarket(item.market));
  return row && !isConfirmedSourceWithdrawn(row) && catalogInventoryAgeDecision(row).eligible && !catalogVehicleExcluded(row) ? offerDetailFromProjection(row) : null;
}
const SEARCH_PROJECTION_CACHE_MAX = Math.max(1, Math.min(14, Number(process.env.CATALOG_SEARCH_PROJECTION_CACHE_MAX || 8)));
const searchProjectionCache = new DetailReadCache<{ generationId: string; items: CatalogSearchProjection[] }>({sizeOf:jsonReadByteLength,
  maxEntries: SEARCH_PROJECTION_CACHE_MAX, maxBytes: 96 * 1024 * 1024, ttlMs: 300_000, concurrency: 1,
});
const CURRENT_READ_MODEL_CACHE_MS = Math.max(1_000, Number(process.env.CATALOG_CURRENT_READ_MODEL_CACHE_MS || 60_000));
const CURRENT_PROJECTION_CACHE_MS = 5 * 60_000;
const currentProjectionCache = new Map<string, { generationId: string; expiresAt: number; value?: { generationId: string; items: CatalogSearchProjection[] }; meta?: JsonReadResult<{ generationId: string; items: CatalogSearchProjection[] }>; promise: Promise<{ generationId: string; items: CatalogSearchProjection[] }> }>();
// A single Volkswagen projection is 66 MB; a 32 MB budget never retained it.
// Keys include the verified generation, so immutable brand rows can outlive a minute.
const currentBrandProjectionCache = new DetailReadCache<{ generationId: string; items: CatalogSearchProjection[] }>({sizeOf:jsonReadByteLength,
  maxEntries: 64, maxBytes: 384 * 1024 * 1024, ttlMs: 3600_000, concurrency: 2,
});
const unavailableReadCache=new UnavailableReadCache();
const previousLocationCache=new DetailReadCache<{byId:Record<string,OfferLocation>}>({sizeOf:jsonReadByteLength, maxEntries:2,maxBytes:64*1024*1024,ttlMs:300_000,concurrency:1});
const previousOfferChunkCache=new DetailReadCache<VehicleOffer[]>({sizeOf:jsonReadByteLength, maxEntries:4,maxBytes:32*1024*1024,ttlMs:60_000,concurrency:1});
let currentFacetsCache: { expiresAt: number; promise: Promise<CatalogFacets> } | null = null;
const navigationFacetsCache = new DetailReadCache<CatalogFacets>({maxEntries:4,maxBytes:4*1024*1024,ttlMs:300_000,concurrency:2});
let currentBrandSummaryCache: { generationId: string; expiresAt: number; promise: Promise<CatalogBrandSummary> } | null = null;
const currentOfferShardCache = new DetailReadCache<{ generationId: string } & DetailShard<VehicleOffer>>({sizeOf:jsonReadByteLength,
  maxEntries: 256, maxBytes: 128 * 1024 * 1024,
  ttlMs: CURRENT_READ_MODEL_CACHE_MS, concurrency: 4,
});
const immutableOfferShardCache = new DetailReadCache<{generationId:string} & DetailShard<VehicleOffer>>({sizeOf:jsonReadByteLength, maxEntries:1024,maxBytes:192*1024*1024,ttlMs:3600_000,concurrency:4});
let projectionCacheGeneration = "";
let offerLookupCacheGeneration = "";
let offerLocationIndexCache: Promise<{ generationId?: string; byId: Record<string, OfferLocation> }> | null = null;
const offerChunkCache = new Map<string, Promise<VehicleOffer[]>>();
const OFFER_CHUNK_CACHE_MAX = Math.max(1, Math.min(24, Number(process.env.CATALOG_OFFER_CHUNK_CACHE_MAX || 8)));
export function resetCatalogReadCachesForTests() {
  projectionModelKeyCache.clear();projectionModelDirectory=null;
  resetBudgetSourceIndexes();
  unavailableReadCache.clear();
  previousLocationCache.clear();
  previousOfferChunkCache.clear();
  resetCatalogEditorialCache();
  resetSharedBudgetPriceCache();
  budgetEligibility.clear();stableBudgetSelections.clear();
  compactSortCache=new WeakMap();compactSortOrders.clear();resetBudgetRowSizes();
  marketLandingCache.clear();
  editorialLandingCache.clear();
  editorialSummaryCache.clear();
  filteredSearchCache.clear();
  filteredFacetCache.clear();
  catalogCountCache.clear();
  budgetMarketDirectoryCache.clear();
  compressedBudgetDirectoryCache.clear();
  specificationBudgetDirectoryCache.clear();
  packedBudgetDirectoryCache.clear();
  budgetIndexCache.clear();
  aggregateBudgetIndexCache.clear();
  liveBudgetBlockCache.clear();
  liveBudgetReplayCache.clear();
  japanBudgetReplayCache.clear();
  budgetCardCache.clear();
  filteredBudgetSelectionCache.clear();
  preparedProjectionRows = new WeakMap();
  projectionAdmissionCache = new WeakMap();
  resetCatalogOverviewCache();
  manifestCache = null;
  searchProjectionCache.clear();
  currentProjectionCache.clear();
  currentBrandProjectionCache.clear();
  sharedProjectionBrands = new WeakMap();
  currentFacetsCache = null;
  navigationFacetsCache.clear();
  currentBrandSummaryCache = null;
  currentOfferShardCache.clear();
  immutableOfferShardCache.clear();
  projectionCacheGeneration = "";
  offerLookupCacheGeneration = "";
  offerLocationIndexCache = null;
  offerChunkCache.clear();
}
async function readCurrentSearchProjection(market: string) {
  // A small manifest check invalidates a large projection at publication cutover.
  // Otherwise retain the immutable rows instead of downloading them every minute.
  const manifest = await readManifest();
  const {generationId} = manifest;
  const key = cleanShard(market);
  const now = Date.now();
  for (const [id, entry] of currentProjectionCache) {
    if (entry.generationId !== generationId) currentProjectionCache.delete(id);
  }
  const current = currentProjectionCache.get(key);
  if (current && current.expiresAt > now) return current.promise;
  // Once the full projection is loaded, markets share its records instead of
  // downloading and retaining a second complete copy of the same catalog.
  if (key !== CURRENT_ALL_MARKETS_PROJECTION) {
    const all = currentProjectionCache.get(CURRENT_ALL_MARKETS_PROJECTION);
    // A pending all-market download must not hold up an independent market.
    if (all?.value && all.expiresAt > now) {
      const projection = all.value;
      if (projection.generationId === generationId) return {
        generationId: projection.generationId,
        items: (projection.items || []).filter(item => item.market === market),
      };
    }
  }
  let meta: JsonReadResult<{generationId:string;items:CatalogSearchProjection[]}> | undefined;
  const promise = (async () => {
    // Facets are staged before large aliases. Avoid downloading another generation
    // only to discard it and download every active market as well.
    const facets = await readCurrentFacets();
    if (facets.generationId && facets.generationId !== generationId) return {generationId,items:await readProjectionRows(manifest,market===CURRENT_ALL_MARKETS_PROJECTION?{}:{market})};
    // Revalidate at the same freshness deadline. An unchanged large object is
    // reused on 304 instead of downloading and parsing it again every five minutes.
    meta = await getJsonStorage().readJsonWithMeta(currentProjectionPath(market), {generationId:"",items:[] as CatalogSearchProjection[]}, current?.meta);
    return meta.value;
  })().then(value => {
      const entry = currentProjectionCache.get(key);
      if (entry?.promise === promise) {
        entry.value = value;
        entry.meta = meta;
        entry.expiresAt = Date.now() + CURRENT_PROJECTION_CACHE_MS;
        if (value.generationId !== generationId) currentProjectionCache.delete(key);
        if (key === CURRENT_ALL_MARKETS_PROJECTION && value.generationId) {
          for (const [id, other] of currentProjectionCache) {
            if (id === key) continue;
            void other.promise.then(marketValue => {
              if (marketValue.generationId === value.generationId && currentProjectionCache.get(id) === other) currentProjectionCache.delete(id);
            }).catch(() => undefined);
          }
        }
      }
      return value;
    })
    .catch((error) => { if (currentProjectionCache.get(key)?.promise === promise) currentProjectionCache.delete(key); throw error; });
  currentProjectionCache.set(key, { generationId, expiresAt: Infinity, promise });
  while (currentProjectionCache.size > SEARCH_PROJECTION_CACHE_MAX) {
    const oldest = currentProjectionCache.keys().next().value as string | undefined;
    if (!oldest || oldest === key) break;
    currentProjectionCache.delete(oldest);
  }
  return promise;
}
let sharedProjectionBrands = new WeakMap<object, Map<string, CatalogSearchProjection[]>>();
async function readCurrentBrandProjection(make: string, generationId: string) {
  // Reuse a complete, fresh snapshot already resident in this process. Do not
  // await a pending all-market read or reuse rows across a publication cutover.
  const all = currentProjectionCache.get(CURRENT_ALL_MARKETS_PROJECTION);
  if (all?.value?.generationId === generationId && all.expiresAt > Date.now()) {
    let brands = sharedProjectionBrands.get(all.value);
    if (!brands) {
      brands = new Map();
      for (const row of all.value.items || []) {
        const brand = catalogBrandReadModelKey(row.make);
        const rows = brands.get(brand);
        if (rows) rows.push(row);
        else brands.set(brand, [row]);
      }
      sharedProjectionBrands.set(all.value, brands);
    }
    return {generationId, items: brands.get(catalogBrandReadModelKey(make)) || []};
  }
  const key = currentBrandProjectionPath(make);
  return currentBrandProjectionCache.get(`${generationId}:${key}`, async () => {
    // Read the manifest-pinned object first. A staged public alias may already
    // belong to a future, unpublished generation and can be tens of MB large.
    const stored = await readDataJson<{generationId:string;items:CatalogSearchProjection[]}>(generationBrandProjectionPath(generationId,make), {generationId:"",items:[]});
    if (stored.generationId === generationId) return stored;
    const current = await readDataJson<{generationId:string;items:CatalogSearchProjection[]}>(key, {generationId:"",items:[]});
    if (current.generationId === generationId) return current;
    const summary = await readCurrentBrandSummary();
    return summary.generationId === generationId && !summary.brands[catalogBrandReadModelKey(make)] ? {generationId,items:[]} : stored;
  });
}
// Discovery readers share the same full snapshot as catalog searches. They
// validate generation themselves and retain only their small output fields.
export function readCurrentCatalogProjectionSnapshot() {
  return readCurrentSearchProjection(CURRENT_ALL_MARKETS_PROJECTION);
}
async function readCurrentFacets() {
  const now = Date.now();
  if (currentFacetsCache && currentFacetsCache.expiresAt > now) return currentFacetsCache.promise;
  const promise = readDataJson<CatalogFacets>(CURRENT_FACETS_PATH, { generationId: "", makes: [], models: [], markets: [...PUBLIC_CATALOG_MARKETS], bodyTypes: [], fuels: [], transmissions: [], drives: [] })
    .catch((error) => { currentFacetsCache = null; throw error; });
  currentFacetsCache = { expiresAt: now + CURRENT_READ_MODEL_CACHE_MS, promise };
  return promise;
}
async function readCurrentBrandSummary() {
  const {generationId} = await readManifest();
  const now = Date.now();
  if (currentBrandSummaryCache?.generationId === generationId && currentBrandSummaryCache.expiresAt > now) return currentBrandSummaryCache.promise;
  const promise = (async () => {
    const current = await readDataJson<CatalogBrandSummary>(CURRENT_BRAND_SUMMARY_PATH, {generationId:"",brands:{}});
    return current.generationId === generationId ? current : readIndex<CatalogBrandSummary>(generationId,"brand-summary.json",{generationId:"",brands:{}});
  })().catch(error => {currentBrandSummaryCache=null;throw error;});
  currentBrandSummaryCache = {generationId, expiresAt:now+CURRENT_READ_MODEL_CACHE_MS,promise};
  return promise;
}
async function readDetailShardObject(key: string, file: string) {
  const cache=file.startsWith("catalog/generations/")?immutableOfferShardCache:currentOfferShardCache;
  return cache.get(key, () =>
    readDataJson<{generationId:string} & DetailShard<VehicleOffer>>(file, { generationId: "", items: [] }));
}
async function readCurrentOfferShard(id: string) {
  const hash=detailHash(id);
  let depth=2;
  const [root,manifest]=await Promise.all([readDetailShardObject(hash.slice(0,depth),currentOfferShardPath(id)),readManifest()]);
  const generationId=manifest.generationId;
  let shard=root;
  if(root.generationId!==generationId){
    // The public root may have been staged by an unfinished publication. Never
    // descend into that generation. A split active tree has an immutable child
    // at depth three; older unsplit generations retain the existing ID/chunk fallback.
    depth=3;
    const prefix=hash.slice(0,depth);
    shard=await readDetailShardObject(`${generationId}:${prefix}`,detailShardPath(generationId,prefix));
    if(shard.generationId!==generationId)return {generationId:'',items:[]};
  }
  while(shard.children) {
    if (++depth > 64 || !generationId) throw Error('invalid_detail_shard_tree');
    const prefix=hash.slice(0,depth);
    shard=await readDetailShardObject(`${generationId}:${prefix}`,detailShardPath(generationId,prefix));
    if(shard.generationId !== generationId) return {generationId:'',items:[]};
  }
  return shard;
}
async function getOfferFromCurrentShardLegacy(id: string) {
  if(retiredAjesOffer(id))return null;
  if(/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(id))return (await import('./ajes-public')).getAjesOffer(id,{editorial:false});
  if (/^green-\d+$/.test(id)) return getGreenCornerOffer(id);
  const [manifest, current] = await Promise.all([readManifest(), readCurrentOfferShard(id)]);
  if (current.generationId !== manifest.generationId) return null;
  return (current.items || []).find((item) => item.id === id && isActivePublicCatalogMarket(item.market) && !isConfirmedSourceWithdrawn(item) && catalogInventoryAgeDecision(item).eligible && !catalogVehicleExcluded(item)) || null;
}
async function readSearchProjection(generationId: string, market: string) {
  if (projectionCacheGeneration && projectionCacheGeneration !== generationId) searchProjectionCache.clear();
  projectionCacheGeneration = generationId;
  const key = `${generationId}:${cleanShard(market)}`;
  return searchProjectionCache.get(key, () =>
    readIndex<{ generationId: string; items: CatalogSearchProjection[] }>(generationId, `projection/${cleanShard(market)}.json`, { generationId, items: [] }));
}
function projectionNumber(value: unknown, missing: number) { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : missing; }
function projectionUtilizationPowerHp(row: Pick<CatalogSearchProjection,'utilizationPowerKw'|'powertrainKind'|'fuel'|'powerHp'>) {
  const utilizationPowerKw = projectionNumber(row.utilizationPowerKw, 0);
  if (utilizationPowerKw) return utilizationPowerKw * 1.35962;
  const powertrainKind = cleanFacet(row.powertrainKind).toLowerCase();
  const fuel = cleanFacet(row.fuel).toLowerCase();
  if (["electric", "series_hybrid", "other_hybrid"].includes(powertrainKind)
    || /electric|hybrid|phev|hev|bev|электро|гибрид/.test(fuel)) return 0;
  return projectionNumber(row.powerHp, 0);
}
/** Restore explicit source identity before rejecting other models. Mechanical
 * enrichment and priced copies are needed only for matching identities. */
function projectionIdentityMatches(row: Pick<CatalogSearchProjection,'market'|'make'|'model'>, params: CatalogSearchParams, modelKeys: Set<string> | null = null) {
  if(!legacyAggregateMarketAllowed(row.market))return false;
  row = restoreSourceModelName(row);
  const lower = (value: unknown) => cleanFacet(value).toLocaleLowerCase('ru-RU');
  if (params.market && params.market !== 'any' && lower(row.market) !== lower(params.market)) return false;
  if (params.make && !catalogMakeFilterValues(params.make).some(make => lower(row.make) === lower(make))) return false;
  if (params.model) {
    const prefix = `${lower(row.make)}:`;
    const canonical = modelKeys ? [...modelKeys].some(key => key.startsWith(prefix)
      && matchesCatalogDiscoveryFamily(row.model, key.slice(prefix.length), row.make)) : false;
    if (!canonical && !matchesCatalogDiscoveryModel(row.model, params.model, row.make)) return false;
  }
  return true;
}
export function catalogSearchProjectionMatches(row: CatalogSearchProjection, params: CatalogSearchParams, modelKeys: Set<string> | null = null) {
  if(editorialHidden(row))return false;
  if (isConfirmedSourceWithdrawn(row) || isReviewedSourceDuplicate(row)) return false;
  // A make-only membership test has no price or specification input. Keep the
  // same withdrawal/editorial/alias rules without normalizing engines per row.
  if(params.make && Object.entries(params).every(([key,value])=>key==='make'||value===undefined)){
    const identity=applyCatalogEditorialSpecifications(row);
    const make=cleanFacet(identity.make).toLocaleLowerCase("ru-RU");
    return catalogMakeFilterValues(params.make).some(value=>cleanFacet(value).toLocaleLowerCase("ru-RU")===make);
  }
  row = applyCatalogEditorialSpecifications(preparedProjectionRows.get(row) || safePublicPricing(row));
  if (!projectionIdentityMatches(row,params,modelKeys)) return false;
  const priced = params.city && (params.budgetFrom || params.budgetTo || params.hasPrice) ? priceCardForCity(row,params.city).offer : row;
  const filterPrice = calculatedCatalogPrice(priced);
  if ((params.budgetFrom || params.budgetTo) && !(filterPrice > 0)) return false;
  if (params.hasPrice) { const value = filterPrice > 0 ? "yes" : "no"; if (value !== params.hasPrice) return false; }
  if (params.budgetFrom && filterPrice < params.budgetFrom) return false;
  if (params.budgetTo && filterPrice > params.budgetTo) return false;
  if (params.yearFrom && Number(row.year || 0) < params.yearFrom) return false;
  if (params.yearTo && Number(row.year || 0) > params.yearTo) return false;
  if (params.mileageFrom && projectionNumber(row.mileageKm, 0) < params.mileageFrom) return false;
  if (params.mileageTo && projectionNumber(row.mileageKm, Infinity) > params.mileageTo) return false;
  const engineCc = row.engineCc || row.japanDeliveredPreview?.engineCc;
  if ((params.engineFrom || params.engineTo) && !(Number(engineCc) > 0)) return false;
  if (params.engineFrom && projectionNumber(engineCc, 0) < params.engineFrom) return false;
  if (params.engineTo && projectionNumber(engineCc, Infinity) > params.engineTo) return false;
  if (params.powerFrom || params.powerTo) {
    // This public control explains the utilization-fee threshold, so EVs and
    // hybrids must be filtered by the certified calculation power rather than
    // by their much larger short peak rating. Missing certified power remains
    // excluded from an upper-bound query instead of being presented as eligible.
    const utilizationPowerHp = projectionUtilizationPowerHp(row);
    if (!utilizationPowerHp) return false;
    if (params.powerFrom && utilizationPowerHp < params.powerFrom) return false;
    if (params.powerTo && utilizationPowerHp > params.powerTo + 0.01) return false;
  }
  if (!matchesCatalogColor(row, params.color)) return false;
  if (!matchesFuelFilter(row.fuel, params.fuel)) return false;
  if (!matchesFilterSelection(catalogBodyType(row),params.bodyType)) return false;
  if (!matchesFilterSelection(row.transmission,params.transmission)) return false;
  if (!matchesFilterSelection(row.drive,params.drive)) return false;
  if (!matchesAuctionGrades(row.auctionGrade, params.auctionGrade)) return false;
  if (params.auctionDateFrom && (!row.auctionDate || String(row.auctionDate) < params.auctionDateFrom)) return false;
  if (params.auctionDateTo && (!row.auctionDate || String(row.auctionDate) > params.auctionDateTo)) return false;
  return true;
}
/** Yield during large recommendation scans so unrelated requests can progress. */
export async function filterCatalogProjectionRows(rows:CatalogSearchProjection[],params:CatalogSearchParams,modelKeys:Set<string>|null=null){
 const selected:CatalogSearchProjection[]=[];
 for(let offset=0;offset<rows.length;offset+=256){
  const batch=rows.slice(offset,offset+256).filter(row=>projectionIdentityMatches(row,params,modelKeys));
  for(const row of prepareCatalogProjectionRows(batch))if(catalogSearchProjectionMatches(row,params,modelKeys))selected.push(row);
  if(offset+256<rows.length)await new Promise<void>(resolve=>setImmediate(resolve));
 }
 return selected;
}
function projectionFreshness(row: CatalogSearchProjection) { return Date.parse(String(row.auctionDate || row.sourcePublishedAt || row.firstSeenAt || row.updatedAt || "")) || 0; }
export function catalogSearchProjectionComparator(sort = "updatedAt", city?: string) {
  const displayOrder=catalogDisplayOrderComparator();
  const dates=new WeakMap<CatalogSearchProjection,number>();
  const freshness=(row:CatalogSearchProjection)=>{let value=dates.get(row);if(value===undefined){value=projectionFreshness(row);dates.set(row,value);}return value;};
  const priceKeys=new WeakMap<CatalogSearchProjection,number>();
  const price = (row: CatalogSearchProjection, missing: number) => { if(priceKeys.has(row))return priceKeys.get(row)!||missing; const priced=city ? priceCardForCity(row,city).offer : row; const rub=calculatedCatalogPrice(priced); const value=!hasModificationSelection(row) && rub>0 ? rub : 0;priceKeys.set(row,value);return value||missing; };
  const terms=parseCatalogSort(sort)||[];
  return (a:CatalogSearchProjection,b:CatalogSearchProjection)=>terms.length?compareCatalogTerms(a,b,terms,row=>price(row,0))||a.id.localeCompare(b.id):displayOrder(a,b)||Number(price(b,0)>0)-Number(price(a,0)>0)||freshness(b)-freshness(a)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));
}
export function catalogSearchProjectionSort(rows: CatalogSearchProjection[], sort = "updatedAt", city?: string) {
  return rows.sort(catalogSearchProjectionComparator(sort,city));
}
export function catalogSearchProjectionBalanceSources(rows: CatalogSearchProjection[]) {
  const groups = new Map<string, CatalogSearchProjection[]>();
  for (const row of rows) {
    const key = String(row.sourceGroup || "").trim();
    const group = groups.get(key) || [];
    group.push(row);
    groups.set(key, group);
  }
  const knownGroups = [...groups.entries()].filter(([key]) => key);
  if (knownGroups.length < 2) return rows;
  const unknown = groups.get("") || [];
  rows.length = 0;
  for (let index = 0; knownGroups.some(([, group]) => index < group.length); index++) {
    for (const [, group] of knownGroups) if (group[index]) rows.push(group[index]);
  }
  rows.push(...unknown);
  return rows;
}
function sortCatalogSearchRows(rows: CatalogSearchProjection[], params: CatalogSearchParams) {
  const sort = params.sort || "updatedAt";
  catalogSearchProjectionSort(rows, sort, params.city);
  if (sort === "updatedAt") {
    if(params.market && params.market !== "any") catalogSearchProjectionBalanceSources(rows);
    rows.sort(catalogDisplayOrderComparator());
  }
}
const projectionModelKeyCache=new Map<string,Set<string>>();
let projectionModelDirectory:Awaited<ReturnType<typeof readVehicleKnowledgeModels>>|null=null;
async function projectionModelKeys(params: CatalogSearchParams) {
  if (!params.model) return null;
  const lower = (value: unknown) => cleanFacet(value).toLocaleLowerCase("ru-RU");
  const makes = catalogMakeFilterValues(params.make);
  const models=await readVehicleKnowledgeModels();
  if(projectionModelDirectory!==models){projectionModelKeyCache.clear();projectionModelDirectory=models;}
  const key=JSON.stringify([makes,params.model]),cached=projectionModelKeyCache.get(key);
  if(cached)return cached;
  const candidates=catalogDiscoveryCandidates(models,params.model,makes);
  const result=new Set(candidates.map(item=>`${lower(item.make)}:${lower(item.model)}`));
  if(projectionModelKeyCache.size>=256)projectionModelKeyCache.delete(projectionModelKeyCache.keys().next().value!);
  projectionModelKeyCache.set(key,result);return result;
}
async function readProjectionRows(manifest: CatalogManifest, params: CatalogSearchParams) {
  const markets = params.market && params.market !== "any" ? [String(params.market)] : MARKETS.filter(legacyAggregateMarketAllowed);
  // The projection cache already permits one large read at a time. Submit the
  // next market only after that read finishes; otherwise a single bulk snapshot
  // fills the interactive queue and expires its own siblings during slow I/O.
  return (await mapWithConcurrency(markets, 1, async (market) => {
    const projection = await readSearchProjection(manifest.generationId, market);
    if ((projection.items || []).length || Number(manifest.markets?.[market]?.count || 0) === 0) {
      return (projection.items || []).map(safePublicPricing).filter(projectionCanRenderCard);
    }
    // Backward-compatible bridge for the currently published generation: older
    // generations do not have compact projection shards yet. Preserve correctness
    // by falling back to one market scan until the next catalog generation writes
    // the new projection index; subsequent generations stay on the compact path.
    const legacy = (await readMarketOffers(market)).filter((offer) => isPublicOffer(offer) && publishedOfferCanRenderUnderCurrentPolicy(offer));
    return legacy.map(searchProjectionFromOffer);
  })).flat();
}

async function currentProjectionRows(params: CatalogSearchParams = {}) {
  const makes = catalogMakeFilterValues(params.make);
  const modelKeys = await projectionModelKeys(params);
  if (makes.length) {
    const manifest = await readManifest();
    const parts = await Promise.all(makes.map(make => readCurrentBrandProjection(make, manifest.generationId)));
    if (parts.every(part=>part.generationId===manifest.generationId)) {
      // A brand projection spans all countries. Scope it before price replay:
      // each grouped market must not calculate every other country's cars.
      const rows=parts.flatMap(part=>part.items);
      const scoped=rows.filter(row=>projectionIdentityMatches(row,params,modelKeys));
      return {generationId:manifest.generationId,rows:prepareCatalogProjectionRows(scoped)};
    }
  }

  const scope = params.market && params.market !== "any" ? String(params.market) : CURRENT_ALL_MARKETS_PROJECTION;
  // Register the shared all-market read before sibling market searches start.
  // All readers coalesce the small manifest check before downloading projections.
  const [manifest, current] = await Promise.all([readManifest(), readCurrentSearchProjection(scope)]);
  if (current.generationId === manifest.generationId) {
    return { generationId: manifest.generationId, rows: prepareCatalogProjectionRows((current.items || []).filter(row=>projectionIdentityMatches(row,params,modelKeys))) };
  }
  return { generationId: manifest.generationId, rows: await readProjectionRows(manifest, params) };
}

/** Small publication summary for directory counts; no full catalog download on a landing page. */
async function readCatalogDirectoryCountRowsEditorial() {
  const [manifest,summary]=await Promise.all([readManifest(),readEditorialBrandSummary()]);
  if(summary.generationId===manifest.generationId) return Object.values(summary.brands).flatMap(brand=>brand.models.map(model=>({make:brand.make,model:model.model,count:model.count-retiredLegacyCount(model.marketCounts)})).filter(row=>row.count>0));
  return (await currentProjectionRows({})).rows.map(row=>({make:row.make,model:row.model,count:1}));
}

/** Names for discovery do not need prices, offer blocks or moderation recounts. */
async function readCatalogModelNamesLegacy(make = '', market = '') {
  const [manifest, summary] = await Promise.all([readManifest(), readCurrentBrandSummary()]);
  const makes = make ? new Set(catalogMakeFilterValues(make).map(value => cleanFacet(value).toLocaleLowerCase('ru-RU'))) : null;
  const markets = market.split('|').filter(value => value && value !== 'any');
  if (summary.generationId === manifest.generationId) {
    return Object.values(summary.brands)
      .filter(brand => !makes || makes.has(cleanFacet(brand.make).toLocaleLowerCase('ru-RU')))
      .flatMap(brand => brand.models
        .filter(model => markets.length ? markets.some(value => legacyAggregateMarketAllowed(value) && Number(model.marketCounts?.[value]) > 0) : model.count - retiredLegacyCount(model.marketCounts) > 0)
        .map(model => ({make: brand.make, model: model.model})));
  }
  // A publication may update the compact facets before the brand summary.
  // Keep the complete directory; never rebuild it by downloading every vehicle.
  // Once Korea has its own authority, the unscoped old directory cannot prove
  // which names still belong to retained markets. Use their verified projection
  // only in this short summary-publication race instead of leaking old Korea.
  if(koreaLocalRuntimeConfigured()||uaeLocalRuntimeConfigured()||georgiaLocalRuntimeConfigured()||europeLocalRuntimeConfigured()){
    const {rows}=await currentProjectionRows({make});
    return [...new Map(rows.filter(row=>!markets.length||markets.includes(row.market))
      .map(row=>[`${row.make}:${row.model}`,{make:row.make,model:row.model}])).values()];
  }
  const facets = await readCurrentFacets();
  if (facets.generationId !== manifest.generationId) throw Error('catalog_model_directory_unavailable');
  return facets.models.filter(row => !makes || makes.has(cleanFacet(row.make).toLocaleLowerCase('ru-RU')));
}
async function readCatalogModelNamesBeforeKorea(make = '', market = '') {
  if(!chinaLocalRuntimeConfigured())return readCatalogModelNamesLegacy(make,market);
  const markets=market.split('|').filter(value=>value&&value!=='any');
  if(markets.length===1&&markets[0]==='china')return (await localChinaFacets({make}))!.models;
  return withChinaAggregateAuthority(undefined,async()=>{
    const legacy=await readCatalogModelNamesLegacy(make,market);
    const china=!markets.length||markets.includes('china')?(await localChinaFacets({make}))!.models:[];
    return [...new Map([...legacy,...china].map(row=>[`${row.make}:${row.model}`,row])).values()];
  });
}

/** Navigation is a name directory, never an availability/count/price query. */
async function readCatalogNavigationFacetsBeforeKorea(market = ''): Promise<CatalogFacets> {
  if(chinaLocalRuntimeConfigured()&&market==='china')return (await localChinaFacets())!;
  return withCatalogEditorial(async () => {
    const [manifest, current, summary] = await Promise.all([
      readManifest(), readCurrentFacets().catch(() => null),
      market && market !== 'any' ? readCurrentBrandSummary().catch((): CatalogBrandSummary | null => null) : Promise.resolve<CatalogBrandSummary | null>(null),
    ]);
    if (!manifest.generationId) throw Error('catalog_navigation_directory_unavailable');
    const valid = (value: CatalogFacets | null): value is CatalogFacets => Boolean(value
      && value.generationId === manifest.generationId
      && ['makes', 'models', 'markets', 'bodyTypes', 'fuels', 'transmissions', 'drives'].every(key => Array.isArray((value as any)[key])));
    const facets = valid(current) ? current : await navigationFacetsCache.get(manifest.generationId, async () => {
      const stored = await readIndex<CatalogFacets | null>(manifest.generationId, 'facets.json', null);
      if (!valid(stored)) throw Error('catalog_navigation_directory_unavailable');
      return stored;
    });
    // A hidden listing must not make a known model disappear from the picker or
    // force a country-wide eligibility/price replay before any cards can render.
    // Actual searches still apply current moderation, age and price predicates.
    // Specification options remain catalog-wide; the prepared summary scopes names.
    if (summary?.generationId === manifest.generationId) {
      const brands = Object.values(summary.brands).filter(brand => Number(brand.marketCounts?.[market]) > 0);
      return withEditorialFacetOptions({...facets,
        makes: brands.map(brand => brand.make),
        models: brands.flatMap(brand => brand.models.filter(model => Number(model.marketCounts?.[market]) > 0)
          .map(model => ({make: brand.make, model: model.model}))),
      }, market);
    }
    return withEditorialFacetOptions(facets, market);
  });
}

async function readCurrentPublicCatalogProjectionEditorial() {
  return currentProjectionRows({});
}

async function readPublicCatalogMarketCountsEditorial() {
  const manifest = await readManifest();
  const chinaAuthority=omitLegacyChinaAggregate()?await readChinaAggregateAuthority().then(x=>x==="legacy"?"unavailable":x):"legacy";
  let chinaCount:number|null=null;
  if(chinaAuthority==='own')chinaCount=await (await import('./prepared-china-http-fixture')).readPreparedChinaHomeCards(0).then(x=>x?.total??null).catch(()=>null);
  const counts = await mapWithConcurrency(MARKETS, 2, async market => {
    if(market === "japan"||market==='korea'&&koreaLocalRuntimeConfigured()||market==='uae'&&uaeLocalRuntimeConfigured()||market==='georgia'&&georgiaLocalRuntimeConfigured()||market==='europe'&&europeLocalRuntimeConfigured())return [market,0] as const;
    if(market==="china"&&chinaAuthority!=="legacy")return [market,chinaCount??0] as const;
    if (!Number(manifest.markets?.[market]?.count || 0)) return [market, 0] as const;
    // Counts must not download every full market projection. Prepared landings
    // already validate generation, completeness and today's inventory policy.
    // Editorial changes use compact eligibility instead of rebuilding a landing.
    const landing = editorialHasHidden(market) ? null : await readMarketLanding({market});
    const compact = landing ? null : await readBudgetSelection({market, sort: "year"});
    const projection = landing || compact ? null : await currentProjectionRows({market});
    const generationId = landing?.generationId ?? compact?.generationId ?? projection?.generationId;
    if (generationId !== manifest.generationId) throw Error("catalog_market_counts_generation_changed");
    return [market, landing?.total ?? compact?.rows.length ?? projection!.rows.filter(row => row.market === market).length] as const;
  });
  const markets = Object.fromEntries(counts);
  return {
    generationId: manifest.generationId,
    updatedAt: manifest.updatedAt,
    markets,
    ...(chinaAuthority!=="legacy"&&chinaCount===null?{countIncomplete:true}:{}),
    total: Object.values(markets).reduce((sum, count) => sum + count, 0),
  };
}

async function readCatalogBrandCountsEditorial(params: CatalogSearchParams = {}) {
  const filters: CatalogSearchParams = { ...params, make: undefined };
  const hasPredicates = Boolean(filters.model || filters.hasPrice || filters.budgetFrom || filters.budgetTo
    || filters.yearFrom || filters.yearTo || filters.mileageFrom || filters.mileageTo || filters.engineFrom || filters.engineTo
    || filters.powerFrom || filters.powerTo || filters.fuel || filters.transmission || filters.drive || filters.bodyType
    || filters.auctionGrade || filters.auctionDateFrom || filters.auctionDateTo);
  if (!hasPredicates) {
    const [manifest, summary] = await Promise.all([readManifest(), readEditorialBrandSummary()]);
    if (summary.generationId === manifest.generationId) {
      const market = filters.market && filters.market !== "any" ? filters.market : undefined;
      // Old summaries still count reviewed aliases. Only the affected make
      // needs its small brand projection; all other counts stay summary-only.
      const affected = !omitLegacyChinaAggregate() && (!market || market === "china") && Object.values(summary.brands).some(brand=>brand.make==="Roewe" && brand.marketCounts.china>0);
      const reviewed = affected ? (await readCurrentBrandProjection("Roewe",manifest.generationId)).items.filter(isReviewedSourceDuplicate) : [];
      const brands = Object.values(summary.brands).map(brand => ({
        make: brand.make, count: (market ? Number(brand.marketCounts[market] || 0) : brand.count-retiredLegacyCount(brand.marketCounts)) - reviewed.filter(row=>row.make===brand.make).length,
        models: brand.models.filter(model => market ? Number(model.marketCounts[market] || 0) > 0 : model.count-retiredLegacyCount(model.marketCounts)>0).length,
      })).filter(brand => brand.count > 0);
      return {generationId: manifest.generationId, counts: Object.fromEntries(brands.map(brand => [brand.make, brand.count])), modelCounts: Object.fromEntries(brands.map(brand => [brand.make, brand.models]))};
    }
  }
  const compact=await readBudgetSelection(filters);
  if(compact){
    const counts=new Map<string,number>(),models=new Map<string,Set<string>>();
    for(const tuple of compact.rows){
      const row=tuple[5],make=cleanFacet(row.make);if(!make)continue;
      counts.set(make,(counts.get(make)||0)+1);
      const model=cleanFacet(row.model);
      if(model){const set=models.get(make)||new Set<string>();set.add(model.toLocaleLowerCase("ru-RU"));models.set(make,set);}
    }
    const ordered=[...counts].sort((a,b)=>a[0].localeCompare(b[0],"ru"));
    return {generationId:compact.generationId,counts:Object.fromEntries(ordered),modelCounts:Object.fromEntries(ordered.map(([make])=>[make,models.get(make)?.size||0]))};
  }
  let { generationId, rows } = await currentProjectionRows(filters);
  if (filters.budgetFrom || filters.budgetTo || filters.engineFrom || filters.engineTo || filters.hasPrice) {
    rows=await currentSearchPrices(rows,generationId);
  }
  const modelKeys = await projectionModelKeys(filters);
  const counts = new Map<string, number>();
  const models = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!catalogSearchProjectionMatches(row, filters, modelKeys)) continue;
    const make = cleanFacet(row.make);
    if (!make) continue;
    counts.set(make, (counts.get(make) || 0) + 1);
    const model = cleanFacet(row.model);
    if (model) {
      const set = models.get(make) || new Set<string>();
      set.add(model.toLocaleLowerCase("ru-RU"));
      models.set(make, set);
    }
  }
  const ordered = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
  return {
    generationId,
    counts: Object.fromEntries(ordered),
    modelCounts: Object.fromEntries(ordered.map(([make]) => [make, models.get(make)?.size || 0])),
  };
}

async function readCatalogBrandModelCountsEditorial(make: string) {
  const filters: CatalogSearchParams = { make };
  const [manifest, summary] = await Promise.all([readManifest(), readEditorialBrandSummary()]);
  if (summary.generationId === manifest.generationId) {
    const models=summary.brands[catalogBrandReadModelKey(make)]?.models||[];
    return {generationId:manifest.generationId,models:omitAnyLegacyAggregate()?models.map(m=>{
      const marketCounts=Object.fromEntries(Object.entries(m.marketCounts).filter(([market])=>legacyAggregateMarketAllowed(market)));return {...m,count:m.count-retiredLegacyCount(m.marketCounts),marketCounts};
    }).filter(m=>m.count>0):models};
  }
  let { generationId, rows } = await currentProjectionRows(filters);
  if (filters.budgetFrom || filters.budgetTo || filters.engineFrom || filters.engineTo || filters.hasPrice) {
    rows=await currentSearchPrices(rows,generationId);
  }
  const models = new Map<string, CatalogBrandSummaryModel>();
  for (const row of rows) {
    if (!catalogSearchProjectionMatches(row, filters)) continue;
    const model = cleanFacet(row.model);
    if (!model) continue;
    const key = model.toLocaleLowerCase("ru-RU");
    const current = models.get(key) || { model, count: 0, marketCounts: {} };
    current.count += 1;
    current.marketCounts[row.market] = (current.marketCounts[row.market] || 0) + 1;
    models.set(key, current);
  }
  return { generationId, models: [...models.values()].sort((a, b) => b.count - a.count || a.model.localeCompare(b.model, "ru")) };
}

async function readOfferLists(paths: string[]) {
  const concurrency = Math.max(1, Math.min(32, Number(process.env.CATALOG_READ_CONCURRENCY || 12)));
  return (await mapWithConcurrency(paths, concurrency, (path) => readDataJson<VehicleOffer[]>(path, []))).flat();
}

export async function readMarketOffers(market: string) {
  const manifest = await readManifest();
  const chunks: string[] = manifest.markets?.[market]?.chunks || [];
  return readOfferLists(chunks.map((chunk) => storedOfferChunkPath(manifest.generationId, market, chunk)));
}
export async function readAllOffersForMaintenance(options: { excludeMarket?: CatalogMarket } = {}) {
  const [manifest, japanArchive] = await Promise.all([
    readDataJson<any>(INTERNAL_MANIFEST_PATH, { generationId: "", sources: {} }),
    readDataJson<JapanAuctionArchiveManifest | null>(JAPAN_ARCHIVE_MANIFEST_PATH, null),
  ]);
  const chunks: string[] = [
    ...Object.entries<any>(manifest.sources || {}).filter(([sourceId]) => !options.excludeMarket || !allowedCatalogSourceIds(options.excludeMarket).includes(sourceId)).flatMap(([, source]) => source.chunks || []),
    ...(options.excludeMarket !== "japan" && Array.isArray(japanArchive?.chunks) ? japanArchive.chunks : []),
  ];
  const rows = await readOfferLists([...new Set(chunks)]);
  return [...new Map(rows.filter(offer => offer.market !== options.excludeMarket).map((offer) => [offer.id, offer])).values()];
}
/** Preserve the non-public assortment reserve for the next market refresh. */
export async function readMarketMaintenanceOffers(market: CatalogMarket, options: { excludeIds?: ReadonlySet<string>; withinRetention?: boolean } = {}) {
  const manifest = await readDataJson<any>(INTERNAL_MANIFEST_PATH, {sources:{}});
  const approved = new Set(allowedCatalogSourceIds(market));
  const chunks = Object.entries<any>(manifest.sources || {}).filter(([id]) => approved.has(id)).flatMap(([,source]) => source.chunks || []);
  const rows: VehicleOffer[] = [];
  // Discard superseded public duplicates before reading the next raw chunk.
  // Loading the entire reserve first kept gigabytes of unreachable source data
  // alive alongside the new intake until the merge phase.
  for (const path of new Set<string>(chunks)) {
    const chunk = await readDataJson<VehicleOffer[] | null>(path, null);
    if (!Array.isArray(chunk)) throw new Error(`catalog_maintenance_chunk_missing:${path}`);
    for (const offer of chunk) {
      if (offer.market === market && !options.excludeIds?.has(offer.id) && (!options.withinRetention || catalogOfferWithinRetention(offer))) rows.push(offer);
    }
  }
  return rows;
}
export const readAllOffers = readAllOffersForMaintenance;
/** Maintenance-only stream: never materialize every other market's raw payloads. */
export async function* iterateOffersForMaintenance(options: { excludeMarket: CatalogMarket }) {
  const manifest = await readDataJson<any>(INTERNAL_MANIFEST_PATH, { sources: {} });
  const excludedSources = new Set(allowedCatalogSourceIds(options.excludeMarket));
  const seenPaths = new Set<string>();
  for (const [sourceId, source] of Object.entries<any>(manifest.sources || {})) {
    if (excludedSources.has(sourceId)) continue;
    for (const path of source.chunks || []) {
      if (seenPaths.has(path)) continue;
      seenPaths.add(path);
      const rows = await readDataJson<VehicleOffer[] | null>(path, null);
      if (!Array.isArray(rows)) throw new Error(`catalog_maintenance_chunk_missing:${path}`);
      if (rows.some(row => !row?.id || row.sourceId !== sourceId || !MARKETS.includes(row.market))) {
        throw new Error(`catalog_maintenance_chunk_invalid:${path}`);
      }
      yield rows.filter(row => row.market !== options.excludeMarket);
    }
  }
}
async function facetsFromProjection(generationId: string, rows: CatalogSearchProjection[], params: CatalogSearchParams, hasFilters: boolean): Promise<CatalogFacets> {
  if (!hasFilters) {
    return {
      generationId,
      makes: uniqueText(rows.map((row) => row.make)).sort((a, b) => a.localeCompare(b, "ru")),
      models: [], markets: [...PUBLIC_CATALOG_MARKETS],
      bodyTypes: uniqueText(rows.map((row) => row.bodyType)).sort(),
      fuels: uniqueText(rows.map((row) => row.fuel)).sort(),
      transmissions: uniqueText(rows.map((row) => row.transmission)).sort(),
      drives: uniqueText(rows.map((row) => row.drive)).sort(),
    };
  }
  const modelKeys = await projectionModelKeys(params);
  if (params.budgetFrom || params.budgetTo || params.engineFrom || params.engineTo || params.hasPrice) {
    rows=await currentSearchPrices(rows,generationId);
  }
  const offers = rows.filter((row) => catalogSearchProjectionMatches(row, params, modelKeys));
  return preparedFacetsFromRows(generationId,offers);
}

export type CatalogFacetProjection=Pick<CatalogSearchProjection,"make"|"model"|"bodyType"|"fuel"|"transmission"|"drive">;
function preparedFacetsFromRows(generationId:string,offers:CatalogFacetProjection[]) {
  const values = (selector: (offer: CatalogFacetProjection) => unknown) => uniqueText(offers.map(selector)).sort((a, b) => a.localeCompare(b, "ru"));
  const offerModels = [...new Map(offers.map((offer) => [`${cleanFacet(offer.make)}:${cleanFacet(offer.model)}`, { make: cleanFacet(offer.make), model: cleanFacet(offer.model) }])).values()]
    .filter((item) => item.make && item.model)
    .sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`, "ru"));
  return {
    generationId, makes: values((offer) => offer.make), models: offerModels, markets: [...PUBLIC_CATALOG_MARKETS],
    bodyTypes: values((offer) => offer.bodyType), fuels: values((offer) => offer.fuel), transmissions: values((offer) => offer.transmission), drives: values((offer) => offer.drive),
  };
}

// First eight pages use exactly the same sort/source balancing as full search.
// Immutable, generation-scoped objects avoid parsing an entire market on cold starts.
const MARKET_LANDING_LIMIT = 192;
type MarketLanding = {
  version: 1; policyDate?:string; generationId: string; market: string; sourceTotal: number; duplicatePolicy?: string;
  total: number; items: CatalogSearchProjection[]; facets: CatalogFacets;
};
export function catalogMarketLandingPath(generationId: string, market: string) {
  return generationPath(generationId, `indexes/market-landing-v1/${cleanShard(market)}.json`);
}
const editorialLandingCache = new DetailReadCache<MarketLanding>({maxEntries:8,maxBytes:12_000_000,ttlMs:300_000,concurrency:2});
const marketLandingCache = new DetailReadCache<MarketLanding>({maxEntries: 8, maxBytes: 12_000_000, ttlMs: 300_000, concurrency: 4});
// City is delivery context, not an inventory predicate. Budget/price sorting
// still fail this guard and retain their exact city-aware search path.
function canUseMarketLanding(params: CatalogSearchParams) {
  return isActivePublicCatalogMarket(params.market)
    && (!params.sort || params.sort === "updatedAt")
    && Object.entries(params).every(([key, value]) => ["market", "sort", "page", "pageSize", "city"].includes(key) || !value);
}
export async function buildCatalogMarketLanding(generationId: string, market: string, items: CatalogSearchProjection[], options: {now?:Date} = {}): Promise<MarketLanding> {
  const now=options.now||new Date();
  const rows = options.now ? prepareCatalogProjectionRowsForDate(items,now) : prepareCatalogProjectionRows(items);
  sortCatalogSearchRows(rows, {market: market as CatalogMarket, sort: "updatedAt"});
  return {version: 1, policyDate:new Date(now.getTime()+7*3600000).toISOString().slice(0,10), generationId, market, duplicatePolicy: REVIEWED_DUPLICATE_POLICY, sourceTotal: items.length, total: rows.length,
    items: rows.slice(0, MARKET_LANDING_LIMIT), facets: await facetsFromProjection(generationId, rows, {}, false)};
}
async function readMarketLanding(params: CatalogSearchParams): Promise<MarketLanding | null> {
  if (!canUseMarketLanding(params) || params.market === "japan") return null;
  const manifest = await readManifest();
  const market = String(params.market);
  const path = catalogMarketLandingPath(manifest.generationId, market);
  if(editorialHasHidden(market)){
    // Rebuild only this small landing in process memory once per editorial
    // revision/generation/day. No full price replay, feed crawl or catalog write.
    const key=JSON.stringify([manifest.generationId,market,editorialRevision(),new Date(Date.now()+7*3600000).toISOString().slice(0,10)]);
    return editorialLandingCache.get(key,async()=>{
      const projection=await currentProjectionRows({market});
      if(projection.generationId!==manifest.generationId)throw Error('catalog_editorial_generation_changed');
      return buildCatalogMarketLanding(manifest.generationId,market,projection.rows);
    });
  }
  try {
    return await marketLandingCache.get(path+new Date(Date.now()+7*3600000).toISOString().slice(0,10), async () => {
      let value = await readDataJson<MarketLanding | null>(path, null);
      const day=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      if(value?.policyDate!==day)value=await readDataJson<MarketLanding|null>(datedCatalogPagePath(path,day),null);
      if (!value || value.policyDate!==new Date(Date.now()+7*3600000).toISOString().slice(0,10) || (market === "china" && value.duplicatePolicy !== REVIEWED_DUPLICATE_POLICY) || value.version !== 1 || value.generationId !== manifest.generationId || value.market !== market
        || value.sourceTotal !== Number(manifest.markets?.[market]?.count || 0)
        || !Number.isInteger(value.total) || value.total < 0 || value.total > value.sourceTotal
        || !Array.isArray(value.items) || value.items.length !== Math.min(value.total, MARKET_LANDING_LIMIT)
        || value.facets?.generationId !== manifest.generationId
        || value.items.some(row => row.market !== market || !projectionCanRenderCard(row))) {
        // Do not cache missing objects: a legacy generation can be backfilled.
        throw new Error("catalog_market_landing_unavailable");
      }
      return value;
    });
  } catch { return null; } // Existing full search remains the authoritative fallback.
}
/** Append only derived indexes; never change catalog pointers, prices or inventory. */
export async function backfillCatalogMarketLandings(options: {refreshDateSensitive?: boolean; repairLease?: import('./publication-lease').CatalogRepairLease} = {}) {
  const manifest = await readDataJson<CatalogManifest>("catalog/manifest.json", {generationId: "", markets: {}} as CatalogManifest);
  if (!manifest.generationId) throw new Error("catalog_market_landing_no_generation");
  const storage = getJsonStorage();
  const policyDate = new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const assertRefreshContext = async () => {
    if (!options.refreshDateSensitive) return;
    const [current, lock] = await Promise.all([
      storage.readJson<{generationId:string}>("catalog/manifest.json", {generationId:""}),
      storage.readJson<{lockedUntil?:string}|null>("catalog/import-lock.json", null),
    ]);
    if (current.generationId !== manifest.generationId) throw Error("catalog_market_landing_generation_changed_retry");
    if (new Date(Date.now()+7*3600000).toISOString().slice(0,10) !== policyDate) throw Error("catalog_market_landing_date_changed_retry");
    const {assertCatalogDerivativeLease} = await import('./publication-lease');
    assertCatalogDerivativeLease(lock, options.repairLease, 'catalog_market_landing');
  };
  await assertRefreshContext();
  const results = [];
  for (const market of MARKETS) {
    const count = Number(manifest.markets?.[market]?.count || 0);
    if (!count) continue;
    const landingPath = catalogMarketLandingPath(manifest.generationId, market);
    const previous = options.refreshDateSensitive ? await storage.readJsonWithMeta<MarketLanding|null>(landingPath, null) : null;
    if (previous?.found && !previous.etag) throw Error("catalog_market_landing_etag_required");
    const projection = await readDataJson<{generationId: string; items: CatalogSearchProjection[]} | null>(
      generationPath(manifest.generationId, `indexes/projection/${cleanShard(market)}.json`), null);
    if (projection?.generationId !== manifest.generationId || !Array.isArray(projection.items) || projection.items.length !== count) {
      throw new Error(`catalog_market_landing_incomplete:${market}`);
    }
    const landing = await buildCatalogMarketLanding(manifest.generationId, market, projection.items);
    if (options.refreshDateSensitive) {
      await assertRefreshContext();
      // Daily age eligibility changes even when the feed generation does not.
      // Replace only the derivative, conditionally; never overwrite a concurrent refresh.
      await storage.writeJson(landingPath, landing, previous?.found ? {ifMatch:previous.etag!} : {ifNoneMatch:"*"});
    } else await writeJsonAtomic(landingPath, landing);
    results.push({market, total: landing.total, samples: landing.items.length, bytes: Buffer.byteLength(JSON.stringify(landing))});
  }
  const current = await readDataJson<{generationId: string}>("catalog/manifest.json", {generationId: ""});
  if (current.generationId !== manifest.generationId) throw new Error("catalog_market_landing_generation_changed_retry");
  await assertRefreshContext();
  return {generationId: manifest.generationId, results};
}
function withEditorialFacetOptions(facets:CatalogFacets,market?:string):CatalogFacets {
 const entries=editorialEntries().filter(entry=>entry.status==='visible'&&legacyAggregateMarketAllowed(entry.market)&&(!market||market==='any'||entry.market===market));
 const values=(field:'bodyType'|'drive'|'transmission',existing:string[])=>uniqueText([...existing,...entries.map(entry=>entry.specifications?.[field])]).sort();
 return {...facets,bodyTypes:values('bodyType',facets.bodyTypes),drives:values('drive',facets.drives),transmissions:values('transmission',facets.transmissions)};
}
let budgetFacetCache=new WeakMap<BudgetCountIndex["rows"],CatalogFacets>();
const filteredFacetCache=new DetailReadCache<CatalogFacets>({maxEntries:48,maxBytes:4*1024*1024,ttlMs:30_000,concurrency:6});
async function readCatalogFacetsEditorial(input: CatalogSearchParams = {}): Promise<CatalogFacets> {
  const manifest=await readManifest();
  const {sort:_sort,page:_page,pageSize:_size,...filters}=input;
  const params=filters.budgetFrom||filters.budgetTo||filters.hasPrice?filters:{...filters,city:undefined};
  const key=JSON.stringify([...chinaAggregateCacheKey(),editorialRevision(),new Date(Date.now()+7*3600000).toISOString().slice(0,10),manifest.generationId,Object.entries(params).filter(([,v])=>v!==undefined&&v!=='').sort(([a],[b])=>a.localeCompare(b))]);
  return filteredFacetCache.get(key,()=>readCatalogFacetsUncached(params));
}
async function readCatalogFacetsUncached(input: CatalogSearchParams = {}): Promise<CatalogFacets> {
  // Ordering and pagination cannot change available filter values. In particular,
  // a sort-only request should reuse the prepared market facets.
  const {sort:_sort,page:_page,pageSize:_pageSize,...filters}=input;
  // Delivery city affects price-bound membership, not the available brands or
  // specifications otherwise. Keeping it on an unbounded request bypassed the
  // prepared market facets and loaded every full country projection.
  const params:CatalogSearchParams=filters.budgetFrom||filters.budgetTo||filters.hasPrice
    ? filters : {...filters,city:undefined};
  // Hidden listings invalidate prepared facet counts, not the compact metadata.
  // Force metadata selection for an otherwise unfiltered directory so one hidden
  // offer cannot trigger full-country projection downloads on every cache expiry.
  const budget=await readBudgetSelection(editorialHasHidden(params.market)
    ? {...params,sort:"year"} : params);
  if(budget){
    const cached=budgetFacetCache.get(budget.rows);
    if(cached)return cached;
    const rows=budget.rows.map(row=>row[5]);
    const values=(key:keyof typeof rows[number])=>uniqueText(rows.map(row=>row[key])).sort((a,b)=>a.localeCompare(b,"ru"));
    const models=[...new Map(rows.map(row=>[`${cleanFacet(row.make)}:${cleanFacet(row.model)}`,{make:cleanFacet(row.make),model:cleanFacet(row.model)}])).values()].filter(row=>row.make&&row.model).sort((a,b)=>`${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`,"ru"));
    const facets={generationId:budget.generationId,makes:values("make"),models,markets:[...PUBLIC_CATALOG_MARKETS],bodyTypes:values("bodyType"),fuels:values("fuel"),transmissions:values("transmission"),drives:values("drive")};
    budgetFacetCache.set(budget.rows,facets);
    return facets;
  }
  const landing = await readMarketLanding(params);
  if (landing) return withEditorialFacetOptions(landing.facets,params.market);
  if (params.market && params.market !== "any" && !isActivePublicCatalogMarket(params.market)) {
    const manifest = await readManifest();
    return { generationId: manifest.generationId, makes: [], models: [], markets: [...PUBLIC_CATALOG_MARKETS], bodyTypes: [], fuels: [], transmissions: [], drives: [] };
  }
  const hasFilters = Boolean(params.color || params.make || params.model || params.hasPrice
    || params.budgetFrom || params.budgetTo || params.yearFrom || params.yearTo
    || params.mileageFrom || params.mileageTo || params.engineFrom || params.engineTo
    || params.powerFrom || params.powerTo || params.fuel || params.bodyType
    || params.transmission || params.drive || params.auctionGrade || params.auctionDateFrom || params.auctionDateTo);
  if (!hasFilters && !omitAnyLegacyAggregate() && !editorialHasHidden() && (!params.market || params.market === "any")) {
    const [manifest, facets] = await Promise.all([readManifest(), readCurrentFacets()]);
    if (facets.generationId === manifest.generationId) return withEditorialFacetOptions(facets);
    const stored = await readIndex<CatalogFacets | null>(manifest.generationId, "facets.json", null);
    if (stored?.generationId === manifest.generationId) return withEditorialFacetOptions(stored);
  }
  const { generationId, rows } = await currentProjectionRows(params);
  return facetsFromProjection(generationId, rows, params, hasFilters);
}

export async function persistInternalCatalog(
  storage: ReturnType<typeof getJsonStorage>,
  generationId: string,
  offers: VehicleOffer[],
  preserved?: AsyncIterable<VehicleOffer[]>,
  replaceSourceIds: ReadonlySet<string> = new Set(),
) {
  const now = new Date().toISOString();
  const currentManifest = await storage.readJsonWithMeta<any>(INTERNAL_MANIFEST_PATH, { generationId: "", sources: {} });
  // Source chunks are immutable. A one-market refresh can therefore keep the
  // exact chunk references for untouched source IDs instead of downloading and
  // uploading every retained record again. The internal manifest protects all
  // referenced chunks from cleanup, regardless of the generation in their path.
  const sources: Record<string, { count: number; chunks: string[]; updatedAt: string }> = {};
  for (const [sourceId, entry] of Object.entries(replaceSourceIds.size ? currentManifest.value?.sources || {} : {})) {
    if (replaceSourceIds.has(sourceId)) continue;
    const value = entry as { count?: unknown; chunks?: unknown; updatedAt?: unknown };
    if (!Number.isInteger(Number(value.count)) || Number(value.count) < 0
      || !Array.isArray(value.chunks) || value.chunks.some((path) => typeof path !== "string" || !path.startsWith(`catalog/internal/offers/${sourceId}/`))) {
      throw new Error(`catalog_internal_manifest_source_invalid:${sourceId}`);
    }
    sources[sourceId] = { count: Number(value.count), chunks: [...value.chunks], updatedAt: String(value.updatedAt || now) };
  }
  const preservedSourceIds = new Set(Object.keys(sources));
  const bySource = new Map<string, VehicleOffer[]>();
  const seenIds = new Set<string>();
  async function flush(sourceId: string) {
    const list = bySource.get(sourceId) || [];
    if (!list.length) return;
    const source = sources[sourceId] ||= { count: 0, chunks: [], updatedAt: now };
    const file = `catalog/internal/offers/${sourceId}/${generationId}-${chunkName(source.chunks.length + 1)}.json`;
    await writeJsonAtomic(file, list);
    source.chunks.push(file);
    source.count += list.length;
    bySource.set(sourceId, []);
  }
  async function append(offer: VehicleOffer) {
    if (preservedSourceIds.has(offer.sourceId)) return;
    if (offer.market === "japan" || seenIds.has(offer.id)) return;
    if (!hasAllowedCatalogSourceProvenance(offer)) return;
    seenIds.add(offer.id);
    const buffer = bySource.get(offer.sourceId) || [];
    buffer.push(offer);
    bySource.set(offer.sourceId, buffer);
    if (buffer.length >= CATALOG_CHUNK_SIZE) await flush(offer.sourceId);
  }
  // Completed Japanese auctions live in their own bounded monthly archive.
  // Repeating them in every internal generation was one of the main sources of
  // Object Storage growth.
  // Full preserved internal records win over their compact public counterparts.
  // Missing public records are appended below, keeping the internal superset.
  if (preserved) for await (const rows of preserved) for (const offer of rows) await append(offer);
  for (const offer of offers) await append(offer);
  for (const sourceId of bySource.keys()) await flush(sourceId);
  // Never rebase a stale reserve on a newer writer's ETag. A conflict requires
  // a fresh read and rebuild under the publication lock, not an overwrite.
  await storage.writeJson(INTERNAL_MANIFEST_PATH, { generationId, updatedAt: now, sources },
    currentManifest.found && currentManifest.etag ? { ifMatch: currentManifest.etag } : { ifNoneMatch: "*" });
}

async function persistJapanAuctionHistory(storage: ReturnType<typeof getJsonStorage>, offers: VehicleOffer[]) {
  // The Japan publisher applies the 30-day source-date cutoff before this write.
  // Storage owns the separate bounded representation and records that retention
  // contract without re-filtering an untouched market during another market's
  // atomic publication.
  const retained = offers.filter((offer) => offer.market === "japan");
  const archiveHash = crypto.createHash("sha256").update("[");
  for (let index = 0; index < retained.length; index++) {
    if (index) archiveHash.update(",");
    archiveHash.update(JSON.stringify(retained[index]));
  }
  const contentHash = archiveHash.update("]").digest("hex");
  const current = await storage.readJsonWithMeta<JapanAuctionArchiveManifest | null>(JAPAN_ARCHIVE_MANIFEST_PATH, null);
  if (current.value?.version === 1 && current.value.contentHash === contentHash) return current.value;

  const activeSlot: "a" | "b" = current.value?.activeSlot === "a" ? "b" : "a";
  const chunks: string[] = [];
  for (let index = 0; index < retained.length; index += CATALOG_CHUNK_SIZE) {
    const path = `catalog/japan-auction-history/slots/${activeSlot}/${chunkName(chunks.length + 1)}.json`;
    chunks.push(path);
    await writeJsonAtomic(path, retained.slice(index, index + CATALOG_CHUNK_SIZE), false);
  }
  const manifest: JapanAuctionArchiveManifest = {
    version: 1,
    updatedAt: new Date().toISOString(),
    retentionDays: JAPAN_ARCHIVE_RETENTION_DAYS,
    activeSlot,
    count: retained.length,
    chunks,
    contentHash,
  };
  await storage.writeJson(JAPAN_ARCHIVE_MANIFEST_PATH, manifest, current.found && current.etag ? { ifMatch: current.etag } : { ifNoneMatch: "*" });
  return manifest;
}
export function isPublicOffer(o: VehicleOffer) {
  return isActivePublicCatalogMarket(o.market)
    && o.status === "active"
    && (isAllDubicarsOffer(o)||isCatalogYearAllowed(o.year, o.market))
    && hasCredibleOfferContent(o)
    && catalogPublicPriority(o).eligible;
}
async function writeIndexShard(generationId: string, name: string, key: string, ids: string[]) { await writeJsonAtomic(generationPath(generationId, `indexes/${name}/${cleanShard(key)}.json`), { generationId, updatedAt: new Date().toISOString(), ids }); }
async function runWithConcurrency(tasks: Array<() => Promise<void>>, concurrency: number) {
  if (!tasks.length) return;
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), tasks.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const current = cursor++;
      if (current >= tasks.length) return;
      await tasks[current]();
    }
  }));
}
function catalogMaintenanceIoConcurrency() {
  const value=Number(process.env.CATALOG_MAINTENANCE_IO_CONCURRENCY || 4);
  return Number.isFinite(value) ? Math.max(1,Math.min(4,Math.floor(value))) : 4;
}
async function assertCurrentCatalogReadModelsReady(generationId: string, offers: VehicleOffer[]) {
  await verifyCatalogReadModels(getJsonStorage(),generationId,offers.map(({id,market})=>({id,market})),
    (stage,count)=>{if(process.env.CATALOG_PUBLICATION_PROGRESS==='1')console.log(JSON.stringify({stage:'verify_'+stage,count,generationId,rss:process.memoryUsage().rss}));});
}

export type PersistCatalogOptions = {
  unavailableOffers?: UnavailableOffer[];
  productionRefreshMarket?: CatalogMarket;
  // Explicit staging mode; production remains frozen and needs a reviewed rebuild.
  modificationRecovery?: boolean;
  beforePersistValidate?: (publicOffers: VehicleOffer[]) => void | Promise<void>;
  beforePublishValidate?: (publishedOffers: VehicleOffer[]) => void | Promise<void>;
  beforeManifestCommit?: () => void | Promise<void>;
  expectedBaseGenerationId?: string;
  // Recovery writers may preserve already-published markets byte-for-byte while
  // rebuilding only their target market. Those rows are trusted only because
  // the caller has already read and hash-validated the current public market.
  preservePublicOffersByMarket?: Partial<Record<CatalogMarket, VehicleOffer[]>>;
  preservedInternalOffers?: AsyncIterable<VehicleOffer[]>;
  replaceInternalSourceIds?: ReadonlySet<string>;
  retainedPowerMixIds?: ReadonlySet<string>;
  retainedPowerMixMinimumByMarket?: Readonly<Record<string, number>>;
  // A normal market refresh may append canonical newcomers while keeping every
  // already-published row byte-stable. Protected rows win duplicate and quota
  // ties, which makes routine collection genuinely grow-only.
  appendPublicOffersByMarket?: Partial<Record<CatalogMarket, VehicleOffer[]>>;
};
export function isCatalogProductionRefreshAllowed(options: PersistCatalogOptions): boolean {
  const market = options.productionRefreshMarket;
  const preserved = options.preservePublicOffersByMarket || {};
  const appended = Object.keys(options.appendPublicOffersByMarket || {});
  const targetAppendOnly = appended.length === 0 || (appended.length === 1 && appended[0] === market);
  const weeklyInventory = process.env.CATALOG_SELLER_INVENTORY === "1" && market && MARKETS.includes(market);
  return Boolean(market && (CATALOG_PRODUCTION_REFRESH_MARKETS.includes(market) || weeklyInventory)
    && !options.modificationRecovery && targetAppendOnly
    && typeof options.beforePersistValidate === "function"
    && typeof options.beforePublishValidate === "function"
    && !Object.prototype.hasOwnProperty.call(preserved, market)
    && MARKETS.filter((other) => other !== market).every((other) => Array.isArray(preserved[other]))
    && Object.keys(preserved).every((other) => MARKETS.includes(other as CatalogMarket)));
}
export async function persistCatalogOffers(nextOffers: VehicleOffer[], options: PersistCatalogOptions = {}) {
  const progress = (stage: string, details: Record<string, unknown> = {}) => {
    if (process.env.CATALOG_PUBLICATION_PROGRESS === "1") console.log(JSON.stringify({ stage, ...details, rss: process.memoryUsage().rss }));
  };
  progress("persist_start", { inputCount: nextOffers.length });
  if (CATALOG_PRODUCTION_WRITES_PAUSED && process.env.JSON_STORAGE_DRIVER === "object" && !isCatalogProductionRefreshAllowed(options)) {
    throw new Error("catalog_production_writes_paused");
  }
  const storage = getJsonStorage();
  const baselineManifest = await readManifest();
  const expectedBaseGenerationId = options.expectedBaseGenerationId ?? baselineManifest.generationId;
  if (baselineManifest.generationId !== expectedBaseGenerationId) throw new Error("catalog_publish_base_changed");
  const growOnlyMarkets = new Set(String(process.env.CATALOG_GROW_ONLY_MARKETS ?? "").split(",").map((value) => value.trim()).filter(Boolean));
  const preservedPublicOffersByMarket = options.preservePublicOffersByMarket || {};
  const appendPublicOffersByMarket = options.appendPublicOffersByMarket || {};
  const preservedMarketKeys = Object.keys(preservedPublicOffersByMarket);
  const appendMarketKeys = Object.keys(appendPublicOffersByMarket);
  for (const market of preservedMarketKeys) {
    if (!MARKETS.includes(market as CatalogMarket)) throw new Error(`catalog_preserved_public_market_unknown:${market}`);
  }
  for (const market of appendMarketKeys) {
    if (!MARKETS.includes(market as CatalogMarket)) throw new Error(`catalog_append_public_market_unknown:${market}`);
    if (preservedMarketKeys.includes(market)) throw new Error(`catalog_public_market_mode_conflict:${market}`);
  }
  const exactPreserveMarkets = new Set(preservedMarketKeys as CatalogMarket[]);
  const protectedPublicIds = new Set([
    ...Object.values(preservedPublicOffersByMarket),
    ...Object.values(appendPublicOffersByMarket),
  ].flatMap((rows) => rows || []).map((offer) => String(offer?.id || "")).filter(Boolean));
  const normalized = await mapWithConcurrency(nextOffers, 12, async (offer) => exactPreserveMarkets.has(offer.market) || protectedPublicIds.has(String(offer.id))
    ? offer
    : normalizeVehicleOfferSpecs(await enrichOfferWithKnowledgeCore(offer)));
  if (growOnlyMarkets.size) {
    const current = await readAllOffersForMaintenance();
    const merged = new Map(normalized.map((offer) => [offer.id, offer]));
    for (const offer of current) {
      if (exactPreserveMarkets.has(offer.market)) continue;
      if (!growOnlyMarkets.has(String(offer.market)) || offer.status !== "active" || !catalogOfferWithinRetention(offer) || !hasCredibleOfferContent(offer)) continue;
      const incoming = merged.get(offer.id);
      if (incoming && incoming.status !== "active") continue;
      if (!incoming || incoming.status !== "active" || !hasCredibleOfferContent({ ...incoming, status: "active" })) {
        const restored = normalizeVehicleOfferSpecs(await enrichOfferWithKnowledgeCore(offer));
        merged.set(offer.id, restored);
      }
    }
    nextOffers = [...merged.values()];
  } else {
    nextOffers = normalized;
  }
  if (options.modificationRecovery) nextOffers = await Promise.all(nextOffers.map(prepareModificationRecovery));
  const publicOffers = nextOffers.filter((offer) => !exactPreserveMarkets.has(offer.market) && !protectedPublicIds.has(String(offer.id)) && isPublicOffer(offer));
  for (const [market, rows] of Object.entries(preservedPublicOffersByMarket)) {
    for (const offer of rows || []) {
      if (!offer?.id || String(offer.market || "") !== market) throw new Error(`catalog_preserved_public_row_invalid:${market}:${String(offer?.id || "missing")}`);
      // Preservation is byte-stable only for owner-approved provenance. Legacy
      // rows from removed sites are deliberately purged instead of being carried
      // into another immutable public generation.
      if (!hasAllowedCatalogSourceProvenance(offer)) continue;
      publicOffers.push(offer);
    }
  }
  for (const [market, rows] of Object.entries(appendPublicOffersByMarket)) {
    for (const offer of rows || []) {
      if (!offer?.id || String(offer.market || "") !== market) throw new Error(`catalog_append_public_row_invalid:${market}:${String(offer?.id || "missing")}`);
      if (!hasAllowedCatalogSourceProvenance(offer)) throw new Error(`catalog_append_public_source_forbidden:${market}:${String(offer?.sourceId || "missing")}:${String(offer?.id || "missing")}`);
      publicOffers.push(offer);
    }
  }
  const seenPublicIds = new Set<string>();
  for (const offer of publicOffers) {
    const id = String(offer?.id || "");
    if (!id) throw new Error("catalog_public_offer_id_missing");
    if (seenPublicIds.has(id)) throw new Error(`catalog_public_offer_id_duplicate:${id}`);
    seenPublicIds.add(id);
  }
  // A guarded writer can inspect the exact normalized public rows that would be
  // persisted. The validator runs before any generation/internal/index object is
  // written, so a preservation mismatch cannot switch or partially stage a new
  // catalog generation.
  if (options.beforePersistValidate) await options.beforePersistValidate(publicOffers);
  progress("persist_normalized", { count: publicOffers.length });
  const canonicalPublic = await canonicalizePublicCatalogOffers(publicOffers, exactPreserveMarkets, protectedPublicIds, options.retainedPowerMixIds, options.retainedPowerMixMinimumByMarket);
  const publishedOffers = options.modificationRecovery
    ? limitModificationInventory(canonicalPublic.offers, catalogOfferVisibleRub)
    : canonicalPublic.offers;
  if (options.modificationRecovery && publishedOffers.some(o => o.market !== "japan" && !o.recoveryQualification)) {
    throw new Error("recovery_cannot_carry_unqualified_preserved_rows");
  }
  if (options.beforePublishValidate) await options.beforePublishValidate(publishedOffers);
  await options.beforeManifestCommit?.();
  progress("persist_validations_passed", { publicCount: publishedOffers.length });
  const generationId = `gen_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const japanArchive = await persistJapanAuctionHistory(storage, publicOffers.filter((offer) => offer.market === "japan"));
  progress("japan_archive_written", { count: japanArchive.count });
  const sourceAllowedInternalOffers = nextOffers.filter(hasAllowedCatalogSourceProvenance);
  await persistInternalCatalog(
    storage,
    generationId,
    sourceAllowedInternalOffers,
    options.preservedInternalOffers,
    options.replaceInternalSourceIds,
  );
  progress("internal_manifest_written");
  const byMarket = new Map<string, VehicleOffer[]>();
  for (const offer of publishedOffers) {
    const rows = byMarket.get(offer.market) || [];
    rows.push(offer); byMarket.set(offer.market, rows);
  }
  const markets: CatalogManifest["markets"] = {};
  const byId: Record<string, OfferLocation> = {};
  const imagesById: Record<string, { objectKey: string; mimeType: string; checksum: string; size: number }> = {};
  for (const [market, offers] of byMarket) {
    const chunks: string[] = [];
    for (let i = 0; i < offers.length; i += CATALOG_CHUNK_SIZE) {
      const name = chunkName(chunks.length + 1);
      chunks.push(name);
      const slice = offers.slice(i, i + CATALOG_CHUNK_SIZE);
      slice.forEach((o) => { byId[o.id] = { market: o.market, chunk: name }; o.images.forEach((img) => { imagesById[img.id] = { objectKey: img.objectKey, mimeType: img.mimeType, checksum: img.checksum, size: img.size }; }); });
      await writeJsonAtomic(offerPath(generationId, market, name), slice.map(compactPublicStorageOffer));
      if (chunks.length % 50 === 0) progress("market_chunk_progress", {market, written: Math.min(i + CATALOG_CHUNK_SIZE, offers.length), total: offers.length});
    }
    markets[market] = { count: offers.length, chunks, updatedAt: Object.prototype.hasOwnProperty.call(preservedPublicOffersByMarket, market) ? (baselineManifest?.markets?.[market]?.updatedAt || now) : now };
    if (market === "korea" && offers.length && offers.every(offer =>
      offer.sourceId === "encar_direct" && offer.operational?.provider === "auto_api_encar")) {
      markets[market].provider = "auto_api_encar";
    }
    progress("market_chunks_written", { market, count: offers.length, chunks: chunks.length });
  }
  await rebuildIndexes(generationId, publishedOffers, byId, imagesById);
  progress("generation_indexes_written");
  const previousManifest = await readManifest();
  const previousUnavailable = previousManifest?.generationId
    ? await readIndex<UnavailableOffer[]>(previousManifest.generationId, "unavailable.json", []) : [];
  await writeJsonAtomic(generationPath(generationId, "indexes/unavailable.json"),
    mergeUnavailableOffers(previousUnavailable, options.unavailableOffers || [], new Set(publishedOffers.map(row => row.id))));
  // Every immutable generation is already canonical. Until the manifest switch
  // readers keep using the previous complete generation; immediately after it
  // they can safely fall back to these generation indexes while the optional
  // one-hop read models are refreshed.
  const manifest: CatalogManifest = { version: 2, generationId, updatedAt: now, markets };
  // Stage every one-hop read model before the public manifest cutover. Readers
  // compare each read model with the still-current manifest, so while staging
  // they safely fall back to the previous immutable generation. Only after the
  // projections AND full offer-detail shards are verified do we expose the new
  // generation. This prevents cards from pointing at temporarily unavailable
  // /cars/offer/:id pages.
  // A recovery can identify the complete immutable chunks without recollecting
  // the source. This is evidence only; it never activates a generation.
  const publicationCheckpoint = {version:1, generationId, expectedBaseGenerationId,
    producerRevision:process.env.GITHUB_SHA || null, manifest};
  await writeJsonAtomic(generationPath(generationId, "publication-checkpoint.json"),
    {...publicationCheckpoint,stage:"generation_indexes_ready",updatedAt:new Date().toISOString()}, false);
  progress("current_read_models_start");
  await writeCurrentCatalogReadModels(generationId, publishedOffers, true);
  progress("current_read_models_written");
  await assertCurrentCatalogReadModelsReady(generationId, publishedOffers);
  progress("all_read_models_verified");
  await writeJsonAtomic(generationPath(generationId, "publication-checkpoint.json"),
    {...publicationCheckpoint,stage:"read_models_verified",updatedAt:new Date().toISOString()}, false);
  for (let attempt = 0; attempt < 5; attempt++) {
    await options.beforeManifestCommit?.();
    const current = await storage.readJsonWithMeta<CatalogManifest>("catalog/manifest.json", { ...manifest, generationId: "empty" });
    if (current.value.generationId !== expectedBaseGenerationId) throw new Error("catalog_publish_base_changed");
    try {
      if (current.found && current.value?.generationId && current.value.generationId !== generationId) await storage.writeJson("catalog/previous-manifest.json", current.value);
      await storage.writeJson("catalog/manifest.json", manifest, current.found && current.etag ? { ifMatch: current.etag } : { ifNoneMatch: "*" });
      resetCatalogReadCachesForTests();
      return manifest;
    }
    catch (e) { if (e instanceof StorageConflictError) continue; throw e; }
  }
  throw new StorageConflictError();
}
export async function rebuildIndexes(generationId: string, offers: VehicleOffer[], byId: Record<string, OfferLocation>, imagesById: Record<string, { objectKey: string; mimeType: string; checksum: string; size: number }> = {}) {
  await writeJsonAtomic(generationPath(generationId,'indexes/colors-v1.json'),buildCatalogColorIndex(generationId,offers));
  // Public search and facets use compact current projections. Only the market
  // shard is still read by the homepage; the thousands of per-value shards that
  // used to be written here were dead data duplicated in every generation.
  const maps: Record<string, Map<string, string[]>> = { market: new Map() };
  const makes = new Map<string, string>();
  const models = new Map<string, { make: string; model: string }>();
  for (const o of offers) {
    const make = cleanFacet(o.make);
    const model = cleanFacet(o.model);
    if (make) makes.set(cleanShard(make), make);
    if (make && model) models.set(`${cleanShard(make)}:${cleanShard(model)}`, { make, model });
    const pairs = { market: o.market };
    for (const [name, key] of Object.entries(pairs)) { const map = maps[name]; const shard = cleanShard(key); const ids = map.get(shard) || []; ids.push(o.id); map.set(shard, ids); }
  }
  await writeJsonAtomic(generationPath(generationId, "indexes/offers-by-id.json"), { generationId, byId });
  await writeJsonAtomic(generationPath(generationId, "indexes/images-by-id.json"), { generationId, imagesById });
  const facets: CatalogFacets = {
    generationId,
    makes: [...makes.values()].sort((a,b) => a.localeCompare(b, "ru")),
    models: [...models.values()].sort((a,b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`, "ru")),
    markets: [...new Set(offers.map((offer) => cleanFacet(offer.market)).filter(Boolean))].sort(),
    bodyTypes: [...new Set(offers.map((offer) => cleanFacet(offer.bodyType)).filter(Boolean))].sort(),
    fuels: [...new Set(offers.map((offer) => cleanFacet(offer.fuel)).filter(Boolean))].sort(),
    transmissions: [...new Set(offers.map((offer) => cleanFacet(offer.transmission)).filter(Boolean))].sort(),
    drives: [...new Set(offers.map((offer) => cleanFacet(offer.drive)).filter(Boolean))].sort(),
  };
  await writeJsonAtomic(generationPath(generationId, "indexes/facets.json"), facets);
  const projectionsByMarket = new Map<string, CatalogSearchProjection[]>();
  for (const offer of offers) {
    const market = String(offer.market || "");
    if (!market) continue;
    const row = searchProjectionFromOffer(offer);
    const marketRows = projectionsByMarket.get(market) || [];
    marketRows.push(row);
    projectionsByMarket.set(market, marketRows);
  }
  await mapWithConcurrency([...projectionsByMarket.entries()], 4, async ([market, items]) => {
    const projection = { generationId, items };
    await writeJsonAtomic(generationPath(generationId, `indexes/projection/${cleanShard(market)}.json`), projection);
    await writeJsonAtomic(catalogMarketLandingPath(generationId, market), await buildCatalogMarketLanding(generationId, market, items));
  });
  const freshness = (offer: VehicleOffer) => Date.parse(String((offer.operational as any)?.sourcePublishedAt || offer.firstSeenAt || offer.updatedAt || "")) || 0;
  await writeJsonAtomic(generationPath(generationId, "indexes/order-updatedAt.json"), { generationId, ids: [...offers].sort((a,b) => freshness(b) - freshness(a) || String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).map((o) => o.id) });
  const tasks = Object.entries(maps).flatMap(([name, map]) => [...map.entries()].map(([key, ids]) => () => writeIndexShard(generationId, name, key, ids)));
  const concurrency = Math.max(1, Number(process.env.CATALOG_INDEX_WRITE_CONCURRENCY || 6));
  await runWithConcurrency(tasks, concurrency);
}

async function canonicalizePublicCatalogOffers(storedOffers: VehicleOffer[], exactPreserveMarkets = new Set<CatalogMarket>(), protectedPublicIds = new Set<string>(), retainedPowerMixIds?: ReadonlySet<string>, minimumCountByMarket?: Readonly<Record<string, number>>) {
  // Keep source/internal objects immutable. Mutable rows receive the same
  // deterministic V2 + source-translation identity used by cards.
  // A one-market writer must not rename, reprice or delete another market.
  // Protected rows were read from the active public generation and hash-gated
  // by the caller; only that market's own refresh may revalidate them.
  const protectedRows = storedOffers.filter((offer) => protectedPublicIds.has(String(offer.id)) && hasAllowedCatalogSourceProvenance(offer));
  const exactPreservedRows = protectedRows.filter((offer) => exactPreserveMarkets.has(offer.market));
  const appendProtectedRows = protectedRows.filter((offer) => !exactPreserveMarkets.has(offer.market));
  const mutableRows = storedOffers.filter((offer) => !protectedPublicIds.has(String(offer.id)));
  const identityRows = await applyEncyclopediaDisplayIdentityBatch(mutableRows);
  // Canonical display aliases can change a selector's identity binding. Resolve
  // it again against the canonical model instead of carrying unrelated options.
  const identifiedOffers = await Promise.all(identityRows.map(offer => offer.modificationSelection
    ? prepareModificationRecovery(offer) : offer));
  const qualityRejected = identifiedOffers.filter((offer) => !isPublicOffer(offer));
  const qualityEligibleOffers = identifiedOffers.filter(isPublicOffer);
  const identityRejected = qualityEligibleOffers.filter((offer) => !isSupportedPublicCatalogIdentity(offer));
  const identityEligibleOffers = qualityEligibleOffers.filter(isSupportedPublicCatalogIdentity);
  const priceOutliers = findCatalogPriceOutliers(identityEligibleOffers);
  const rejectedPriceIds = new Set(priceOutliers.map((outlier) => outlier.id).filter((id) => !protectedPublicIds.has(String(id))));
  const priceFilteredOffers = identityEligibleOffers.filter((offer) => !rejectedPriceIds.has(offer.id));
  const deduplicated = deduplicatePublicCatalogOffers([...appendProtectedRows, ...priceFilteredOffers], { protectedIds: protectedPublicIds });
  const quota = enforceCatalogModelYearQuota(deduplicated.rows, { protectedIds: protectedPublicIds });
  // Other markets are immutable snapshots, not candidates for this refresh.
  // Deduplication and model-year quotas apply only to the market being rebuilt.
  const { powerMix, sourceShare } = selectCatalogPublicationMix(quota.rows, process.env.CATALOG_SELLER_INVENTORY === "1", retainedPowerMixIds, minimumCountByMarket);
  return { offers: [...exactPreservedRows, ...powerMix.rows], qualityRejected, identityRejected, priceOutliers, deduplicated, quota, powerMix, sourceShare };
}

export async function previewCanonicalPublicCatalogOffers(storedOffers: VehicleOffer[], protectedPublicOffers: VehicleOffer[] = [], retainedPowerMixIds?: ReadonlySet<string>, minimumCountByMarket?: Readonly<Record<string, number>>) {
  // Match persistence's knowledge/specification normalization before auditing
  // rejections. Otherwise a row can pass preview and disappear during the
  // writer's later normalization, leaving no per-ID removal evidence.
  const protectedIds = new Set(protectedPublicOffers.map((offer) => String(offer?.id || "")).filter(Boolean));
  const normalized = await Promise.all(storedOffers.filter((offer) => !protectedIds.has(String(offer?.id || ""))).map(async offer =>
    normalizeVehicleOfferSpecs(await enrichOfferWithKnowledgeCore(offer))));
  return canonicalizePublicCatalogOffers([...protectedPublicOffers, ...normalized], new Set<CatalogMarket>(), protectedIds, retainedPowerMixIds, minimumCountByMarket);
}

async function writeGenerationDirectoryIndexes(generationId:string,rows:CatalogSearchProjection[]) {
  await writeBudgetSearchIndex(generationId,prepareCatalogProjectionRows(rows));
  const brands=new Map<string,CatalogSearchProjection[]>();
  for(const row of rows){const make=catalogBrandReadModelKey(row.make);if(!make)continue;const items=brands.get(make)||[];items.push(row);brands.set(make,items);}
  await mapWithConcurrency([...brands],catalogMaintenanceIoConcurrency(),([make,items])=>writeJsonAtomic(generationBrandProjectionPath(generationId,make),{generationId,items}));
  const summary=buildCatalogBrandSummary(generationId,rows);
  // Publish the small readiness record only after all immutable brand shards exist.
  await writeJsonAtomic(generationPath(generationId,"indexes/brand-summary.json"),summary);
  return {brands:brands.size,rows:rows.length};
}
/** Append derived indexes to the active immutable generation; never touch aliases, offers or the publication lock. */
export async function backfillCatalogGenerationDirectories() {
  const manifest=await getJsonStorage().readJson<CatalogManifest>("catalog/manifest.json",{generationId:"",markets:{}} as CatalogManifest);
  if(!manifest.generationId)throw Error("catalog_directory_no_generation");
  const rows:CatalogSearchProjection[]=[];
  for(const market of MARKETS){const count=Number(manifest.markets[market]?.count||0);if(!count)continue;
    const part=await readDataJson<{generationId:string;items:CatalogSearchProjection[]}>(generationPath(manifest.generationId,`indexes/projection/${cleanShard(market)}.json`),{generationId:"",items:[]});
    if(part.generationId!==manifest.generationId||part.items.length!==count)throw Error(`catalog_directory_projection_incomplete:${market}`);
    for(const row of part.items)rows.push(row);
  }
  const result=await writeGenerationDirectoryIndexes(manifest.generationId,rows);
  return {generationId:manifest.generationId,...result};
}

type PreparedCurrentReadModels = {
  facets: CatalogFacets;
  projections: CatalogSearchProjection[];
  japanInputs: ReturnType<typeof buildJapanPreviewInputIndex>;
  writeDetails: () => Promise<number>;
};
async function writeCurrentCatalogReadModels(generationId: string, storedOffers: VehicleOffer[], alreadyCanonical = false, prepared?: PreparedCurrentReadModels) {
  const reportStage=(stage:string)=>{if(process.env.CATALOG_PUBLICATION_PROGRESS === "1")
    console.log(JSON.stringify({stage:"current_read_models_"+stage,generationId,at:new Date().toISOString(),rss:process.memoryUsage().rss}));};
  reportStage("begin");
  const exactMarkets = alreadyCanonical ? new Set<CatalogMarket>(storedOffers.map((offer) => offer.market).filter(Boolean)) : undefined;
  const protectedIds = alreadyCanonical ? new Set(storedOffers.map((offer) => String(offer.id || "")).filter(Boolean)) : undefined;
  const canonical = await canonicalizePublicCatalogOffers(storedOffers, exactMarkets, protectedIds);
  const { offers, qualityRejected, identityRejected, priceOutliers, deduplicated, quota } = canonical;
  // Derived calculation inputs only: published vehicle records remain unchanged.
  await writeJsonAtomic(japanPreviewInputPath(generationId), prepared?.japanInputs || buildJapanPreviewInputIndex(generationId, offers.filter(offer=>offer.market === "japan").map(compactPublicStorageOffer)), false);
  reportStage("canonicalized");
  // Only old selector names are needed to clear removed brands. Loading the
  // complete previous catalog here retained another full generation in memory.
  const [previousBrandSummary, previousFacets] = await Promise.all([
    readDataJson<CatalogBrandSummary>(CURRENT_BRAND_SUMMARY_PATH, {generationId:"", brands:{}}),
    readDataJson<Partial<CatalogFacets>>(CURRENT_FACETS_PATH, {makes:[]}),
  ]);

  reportStage("previous_selectors_read");
  const makes = uniqueText(offers.map((offer) => offer.make)).sort((a, b) => a.localeCompare(b, "ru"));
  const models = [...new Map(offers.map((offer) => {
    const make = cleanFacet(offer.make);
    const model = cleanFacet(offer.model);
    return [`${make}:${model}`, { make, model }];
  })).values()].filter((item) => item.make && item.model)
    .sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`, "ru"));
  const facets: CatalogFacets = prepared?.facets || {
    generationId,
    makes,
    models,
    markets: [...new Set(offers.map((offer) => cleanFacet(offer.market)).filter(Boolean))].sort(),
    bodyTypes: uniqueText(offers.map((offer) => offer.bodyType)).sort(),
    fuels: uniqueText(offers.map((offer) => offer.fuel)).sort(),
    transmissions: uniqueText(offers.map((offer) => offer.transmission)).sort(),
    drives: uniqueText(offers.map((offer) => offer.drive)).sort(),
  };

  const projectionsByMarket = new Map<string, CatalogSearchProjection[]>();
  const projectionsByBrand = new Map<string, CatalogSearchProjection[]>();
  const allProjectionItems: CatalogSearchProjection[] = [];

  for (const row of prepared?.projections || offers.map(searchProjectionFromOffer)) {
    const market = String(row.market || "");
    if (market) {
      allProjectionItems.push(row);
      const marketRows=projectionsByMarket.get(market)||[];marketRows.push(row);projectionsByMarket.set(market,marketRows);
      const make = cleanFacet(row.make);
      const brandKey = catalogBrandReadModelKey(make);
      if (brandKey) {const brandRows=projectionsByBrand.get(brandKey)||[];brandRows.push(row);projectionsByBrand.set(brandKey,brandRows);}
    }

  }

  reportStage("projections_built");
  await writeGenerationDirectoryIndexes(generationId,allProjectionItems);
  reportStage("directory_written");
  await writeJsonAtomic(CURRENT_FACETS_PATH, facets, false);
  await writeJsonAtomic(currentProjectionPath(CURRENT_ALL_MARKETS_PROJECTION), { generationId, items: allProjectionItems }, false);
  reportStage("all_projection_written");
  const brandSummary = buildCatalogBrandSummary(generationId, allProjectionItems);
  await writeJsonAtomic(CURRENT_BRAND_SUMMARY_PATH, brandSummary, false);
  const brandProjectionsToWrite = new Set([
    ...projectionsByBrand.keys(),
    ...Object.keys(previousBrandSummary.brands || {}),
    ...(previousFacets.makes || []).map(catalogBrandReadModelKey).filter(Boolean),
  ]);
  await mapWithConcurrency([...brandProjectionsToWrite], catalogMaintenanceIoConcurrency(), (make) =>
    writeJsonAtomic(currentBrandProjectionPath(make), { generationId, items: projectionsByBrand.get(make) || [] }, false));
  await mapWithConcurrency(MARKETS, catalogMaintenanceIoConcurrency(), (market) =>
    writeJsonAtomic(currentProjectionPath(market), { generationId, items: projectionsByMarket.get(market) || [] }, false));
  reportStage("brands_markets_written");
  // Compact only the <=500 rows being written, not every offer at once.
  // All 256 mutable roots are refreshed, including now-empty buckets.
  const offerShardCount = prepared ? await prepared.writeDetails() : await writeBoundedDetailShards(generationId, offers,
    compactPublicStorageOffer, (path, value) => writeJsonAtomic(path, value, false),
    CATALOG_CHUNK_SIZE, catalogMaintenanceIoConcurrency());
  reportStage("details_written");
  const aiProductFeed = await publishAiProductFeed({ generationId, items: allProjectionItems });

  reportStage("ai_feed_written");
  // Stage the small landing snapshot with every publication, before switching
  // the manifest. A separate workflow used to leave it on an old generation,
  // forcing every homepage visit to parse the entire catalog instead.
  const overview = await buildCatalogOverviewFromProjections(generationId, allProjectionItems);
  await writeJsonAtomic(catalogOverviewGenerationPath(generationId), overview, false);
  await writeJsonAtomic(CATALOG_OVERVIEW_PATH, overview, false);

  reportStage("complete");
  return {
    generationId,
    total: allProjectionItems.length,
    markets: Object.fromEntries(MARKETS.map((market) => [market, projectionsByMarket.get(market)?.length || 0])),
    projectionMarkets: projectionsByMarket.size,
    allProjectionCount: allProjectionItems.length,
    brandSummaryCount: Object.keys(brandSummary.brands).length,
    brandProjectionCount: projectionsByBrand.size,
    offerShards: offerShardCount,
    identityRejected: identityRejected.length,
    identityRejections: identityRejected.slice(0, 100).map((offer) => ({
      id: offer.id,
      market: offer.market,
      make: offer.make,
      model: offer.model,
      reason: publicCatalogIdentityRejectionReason(offer),
    })),
    qualityRejected: qualityRejected.length,
    qualityRejections: qualityRejected.slice(0, 100).map((offer) => ({
      id: offer.id,
      market: offer.market,
      make: offer.make,
      model: offer.model,
      reason: catalogPublicPriority(offer).reason,
    })),
    priceOutliersRejected: priceOutliers.length,
    priceOutliers: priceOutliers.slice(0, 50),
    semanticDuplicatesRejected: deduplicated.removed.length,
    semanticDuplicates: deduplicated.removed.slice(0, 100),
    modelYearQuotaRejected: quota.removed.length,
    aiProductFeedProducts: aiProductFeed.productCount,
    aiProductFeedBytes: aiProductFeed.size,
  };
}

export async function publishCurrentCatalogReadModels() {
  const manifest = await readManifest();
  const marketIds = MARKETS.filter((market) => Number(manifest.markets?.[market]?.count || 0) > 0);
  const {createDetailSpool}=await import('./detail-spool');
  const spool=await createDetailSpool<VehicleOffer>(CATALOG_CHUNK_SIZE);
  const projections:CatalogSearchProjection[]=[], japanInputs=buildJapanPreviewInputIndex(manifest.generationId,[]);
  const values={makes:new Set<string>(),bodyTypes:new Set<string>(),fuels:new Set<string>(),transmissions:new Set<string>(),drives:new Set<string>()};
  const models=new Map<string,{make:string;model:string}>();
  const assertGeneration=async()=>{
    const current=await getJsonStorage().readJson<CatalogManifest>('catalog/manifest.json',{} as CatalogManifest);
    if(current.generationId!==manifest.generationId)throw Error('catalog_current_readmodel_generation_changed');
  };
  try {
    // Immutable rows have already passed source/publication gates. Read exactly
    // one source chunk, retain its compact projection, and spool full details.
    for(const market of marketIds) {
      let actual=0;
      for(const chunk of manifest.markets[market].chunks) {
        const rows=await readDataJson<VehicleOffer[]|null>(storedOfferChunkPath(manifest.generationId,market,chunk),null);
        if(!Array.isArray(rows))throw Error(`catalog_current_readmodel_chunk_missing:${market}:${chunk}`);
        const compact:VehicleOffer[]=[];
        for(const offer of rows) {
          if(offer.market!==market)throw Error(`catalog_current_readmodel_chunk_market_mismatch:${market}`);
          if(!hasAllowedCatalogSourceProvenance(offer))throw Error(`catalog_current_readmodel_source_provenance:${market}:${offer.id}`);
          actual++;projections.push(searchProjectionFromOffer(offer));compact.push(compactPublicStorageOffer(offer));
          const make=cleanFacet(offer.make),model=cleanFacet(offer.model);
          if(make)values.makes.add(make);
          if(make&&model)models.set(`${make}:${model}`,{make,model});
          for(const [key,field] of [['bodyTypes','bodyType'],['fuels','fuel'],['transmissions','transmission'],['drives','drive']] as const) {
            const value=cleanFacet(offer[field]);if(value)values[key].add(value);
          }
        }
        Object.assign(japanInputs.entries,buildJapanPreviewInputIndex(manifest.generationId,compact).entries);
        await spool.append(compact);
      }
      if(actual!==Number(manifest.markets[market].count))throw Error(`catalog_current_readmodel_manifest_count_mismatch:${market}:${actual}:${manifest.markets[market].count}`);
      if(process.env.CATALOG_PUBLICATION_PROGRESS==='1')console.log(JSON.stringify({stage:'current_read_models_market_spooled',market,count:actual,rss:process.memoryUsage().rss}));
    }
    const expectedTotal=marketIds.reduce((sum,market)=>sum+Number(manifest.markets[market].count),0);
    if(projections.length!==expectedTotal)throw Error('catalog_current_readmodel_manifest_count_mismatch');
    await assertGeneration();
    const facets:CatalogFacets={generationId:manifest.generationId,
      makes:[...values.makes].sort((a,b)=>a.localeCompare(b,'ru')),
      models:[...models.values()].sort((a,b)=>`${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`,'ru')),
      markets:[...marketIds].sort(),bodyTypes:[...values.bodyTypes].sort(),fuels:[...values.fuels].sort(),
      transmissions:[...values.transmissions].sort(),drives:[...values.drives].sort()};
    const result=await writeCurrentCatalogReadModels(manifest.generationId, [], true, {facets,projections,japanInputs,
      writeDetails:()=>spool.publish(manifest.generationId,(key,value)=>writeJsonAtomic(key,value,false))});
    await assertGeneration();
    return result;
  } finally {await spool.close();}
}

async function getOfferWithoutEditorialLegacy(id: string) {
  if(retiredAjesOffer(id))return null;
  if (/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(id)) return (await import('./ajes-public')).getAjesOffer(id);
  if (/^green-\d+$/.test(id)) return getGreenCornerOffer(id);
  const [manifest, current] = await Promise.all([readManifest(), readCurrentOfferShard(id)]);
  const readProjectionFallback = () => getOfferFromCurrentProjection(id);
  if (current.generationId === manifest.generationId) {
    // Current offer shards contain only records that were already admitted by
    // persistCatalogOffers. Do not re-run source validation after compact public
    // storage intentionally removed operational.raw; that made valid Georgia and
    // Regional cards navigate to a soft 404. If a shard is incomplete, fall
    // through to the immutable generation index instead of returning early.
    const currentOffer = (current.items || []).find((item) => item.id === id);
    if (currentOffer && isActivePublicCatalogMarket(currentOffer.market)) return isConfirmedSourceWithdrawn(currentOffer) || !catalogInventoryAgeDecision(currentOffer).eligible || catalogVehicleExcluded(currentOffer) ? null : currentOffer;
  }
  if (offerLookupCacheGeneration !== manifest.generationId) {
    offerLookupCacheGeneration = manifest.generationId;
    offerLocationIndexCache = null;
    offerChunkCache.clear();
  }
  offerLocationIndexCache ||= readIndex<{ generationId?: string; byId: Record<string, OfferLocation> }>(manifest.generationId, "offers-by-id.json", { byId: {} })
    .catch((error) => { offerLocationIndexCache = null; throw error; });
  const byId = await offerLocationIndexCache;
  const loc = byId.byId[id];
  if (!loc) return byId.generationId === manifest.generationId ? null : readProjectionFallback();
  const path = storedOfferChunkPath(manifest.generationId, loc.market, loc.chunk);
  let chunkPromise = offerChunkCache.get(path);
  if (!chunkPromise) {
    chunkPromise = readDataJson<VehicleOffer[]>(path, []).catch((error) => { offerChunkCache.delete(path); throw error; });
    offerChunkCache.set(path, chunkPromise);
    while (offerChunkCache.size > OFFER_CHUNK_CACHE_MAX) {
      const oldest = offerChunkCache.keys().next().value as string | undefined;
      if (!oldest || oldest === path) break;
      offerChunkCache.delete(oldest);
    }
  }
  const chunk = await chunkPromise;
  // Generation chunks are also immutable, already-filtered public storage.
  const offer = chunk.find((candidate) => candidate.id === id && isActivePublicCatalogMarket(candidate.market));
  return offer ? (isConfirmedSourceWithdrawn(offer) || !catalogInventoryAgeDecision(offer).eligible || catalogVehicleExcluded(offer) ? null : offer) : readProjectionFallback();
}
const BUDGET_CARD_BLOCK_SIZE=256;
const budgetCardCache=new DetailReadCache<{generationId:string;items:CatalogSearchProjection[]}>({sizeOf:jsonReadByteLength, maxEntries:512,maxBytes:128*1024*1024,ttlMs:3600_000,concurrency:6});
async function writeBudgetSearchIndex(generationId:string,rows:CatalogSearchProjection[]){
 // Card blocks retain the existing pricing replay inputs; the small selector never carries photos or ledgers.
 const ordered=[...rows];
 ordered.sort((a,b)=>a.market.localeCompare(b.market)||projectionFreshness(b)-projectionFreshness(a));
 const blocks=new Map<string,number>();
 const chunks:CatalogSearchProjection[][]=[];
 for(let start=0;start<ordered.length;start+=BUDGET_CARD_BLOCK_SIZE){
  const chunk=ordered.slice(start,start+BUDGET_CARD_BLOCK_SIZE),block=chunks.length;
  for(const row of chunk)blocks.set(row.id,block);
  chunks.push(chunk);
 }
 await mapWithConcurrency(chunks.map((items,block)=>({items,block})),catalogMaintenanceIoConcurrency(),({items,block})=>writeJsonAtomic(generationPath(generationId,`indexes/budget-cards-v3/${block}.json`),{generationId,items}));
 const {index,chunks:pricingChunks}=splitBudgetReplayIndex(buildBudgetCountIndex(generationId,rows,blocks,3));
 await mapWithConcurrency(pricingChunks,catalogMaintenanceIoConcurrency(),chunk=>writeJsonAtomic(generationPath(generationId,`indexes/${chunk.path}`),chunk.value));
 // Versioned paths are append-only: never silently reuse an older immutable schema.
 // Readiness is published last. Missing/incomplete generations keep the original exact search.
 await writeJsonAtomic(generationPath(generationId,"indexes/budget-count-v3.json"),index);
 const committed=await readIndex<BudgetCountIndex|null>(generationId,"budget-count-v3.json",null);
 if(committed?.generationId===generationId)await writeBudgetMarketSelectors(committed);
 return index;
}
// Price selection must replay the same FX, customs anniversaries and business
// settings as rendered cards. Cache only compact tuples, never whole markets.
const liveBudgetBlockCache = new DetailReadCache<BudgetCountIndex|null>({maxEntries:512,maxBytes:32*1024*1024,ttlMs:60_000,concurrency:3});
async function currentSearchPrices(rows:CatalogSearchProjection[],generationId:string){
 const {applyActiveBusinessPriceBatch}=await import("./live-business-pricing");
 const {attachJapanSearchValues}=await import("./japan-delivered-preview");
 const {attachSellerDeliveredPreviews}=await import('./seller-delivered-preview');
 const configurations=await (await import('../effective-market-settings')).getEffectiveMarketsWithDefaults();
 const result:CatalogSearchProjection[]=[];
 for(let start=0;start<rows.length;start+=128){
  const prepared=rows.slice(start,start+128);
  const priced=await applyActiveBusinessPriceBatch(prepared as any[],{readOnly:true}) as CatalogSearchProjection[];
  // Use only retained projection inputs here: no per-listing detail or supplier scan.
  // The same preview must exist before ordering, not only after a page is selected.
  const delivered=await attachSellerDeliveredPreviews(priced as any[],configurations,{projectionOnly:true}) as CatalogSearchProjection[];
  result.push(...await attachJapanSearchValues(delivered,generationId));
 }
 return result;
}
async function currentBudgetBlock(generationId:string,version:1|2|3,block:number){
 return liveBudgetBlockCache.get(`${generationId}:v${version}:${block}:${editorialRevision()}`,async()=>{
  const part=await budgetCardCache.get(`${generationId}:v${version}:${block}`,()=>readIndex(generationId,`budget-cards-v${version}/${block}.json`,{generationId:"",items:[] as CatalogSearchProjection[]}));
  if(part.generationId!==generationId)return null;
  const priced=await currentSearchPrices(prepareCatalogProjectionRows(part.items),generationId);
  return buildBudgetCountIndex(generationId,priced,new Map(priced.map(row=>[row.id,block])));
 });
}
const liveBudgetReplayCache=new DetailReadCache<BudgetCountIndex['rows']>({maxEntries:6,maxBytes:48*1024*1024,ttlMs:60_000,concurrency:2});
const japanBudgetReplayCache=new DetailReadCache<BudgetCountIndex['rows']>({maxEntries:4,maxBytes:48*1024*1024,ttlMs:86400_000,concurrency:2});
async function currentBudgetReplay(index:BudgetCountIndex,market:string,displayPrices=false){
 const displayRows=(rows:CatalogSearchProjection[])=>displayPrices?rows.map(row=>row.catalogPricingMode==="seller"?{...row,totalRub:Number(row.japanDeliveredPreview?.totalRub||row.sellerPriceRub)||null}:row):rows;
 const fingerprint=await budgetPricingFingerprint(market);
 const load=async()=>{
  const source=[...index.rows,...(index.otherRows||[])].filter(row=>row[0]===market);
  const originals=new Map(source.map(row=>[row[5].id,row]));
  const paths=index.pricingChunks?.[market];
  const refreshed:BudgetCountIndex['rows']=[];
  if(paths){
   const seen=new Set<string>();
   // Discard each input chunk after replay. Only compact prices survive in cache.
   const parts=await mapWithConcurrency(paths,3,async path=>{
    const chunk=await readIndex<BudgetReplayChunk|null>(index.generationId,path,null);
    if(!chunk || chunk.generationId!==index.generationId || chunk.market!==market || !Array.isArray(chunk.entries) || chunk.entries.length>500)throw Error('catalog_budget_replay_invalid');
    const input=chunk.entries.map(([id,replay])=>{const row=originals.get(id);if(!row||seen.has(id))throw Error('catalog_budget_replay_identity');seen.add(id);return budgetReplayOffer([...row.slice(0,7),replay] as any);});
    const priced=await currentSearchPrices(input,index.generationId);
    return buildBudgetCountIndex(index.generationId,displayRows(priced),new Map(input.map(row=>[row.id,originals.get(row.id)![5].block]))).rows;
   });
   if(seen.size!==index.rows.filter(row=>row[0]===market).length)throw Error('catalog_budget_replay_incomplete');
   for(const row of parts.flat()){row[5]=originals.get(row[5].id)![5];refreshed.push(row);}
  } else {
   for(let start=0;start<source.length;start+=128){
    const chunk=source.slice(start,start+128),replay=chunk.filter(row=>row[7] || displayPrices&&row[3]);
    const priced=await currentSearchPrices(replay.map(row=>({...budgetReplayOffer(row),...(displayPrices&&row[3]?{sourcePrice:row[3].sourcePrice,sourceCurrency:row[3].sourceCurrency}: {})})),index.generationId);
    const rebuilt=buildBudgetCountIndex(index.generationId,displayRows(priced),new Map(replay.map(row=>[row[5].id,row[5].block])));
    refreshed.push(...rebuilt.rows.map(row=>{row[5]=originals.get(row[5].id)![5];return row;}),...chunk.filter(row=>!row[7] && !(displayPrices&&row[3])));
   }
  }
  if((index.otherRows||[]).some(row=>row[0]===market)){
   // Older selectors placed labelled seller prices in otherRows and omitted
   // their currency inputs. Recover those keys once, with bounded block reads;
   // the shared numeric snapshot prevents repetition on later requests/instances.
   const missing=(index.otherRows||[]).filter(row=>row[0]===market);
   const ids=new Set(missing.map(row=>row[5].id));
   const blockById=new Map(missing.map(row=>[row[5].id,row[5].block]));
   const recoveredIds=new Set<string>();
   const blocks=[...new Set(missing.map(row=>row[5].block))];
   const recovered=await mapWithConcurrency(blocks,2,async block=>{
    const part=await budgetCardCache.get(`${index.generationId}:v${index.version}:${block}`,()=>readIndex(index.generationId,`budget-cards-v${index.version}/${block}.json`,{generationId:"",items:[] as CatalogSearchProjection[]}));
    if(part.generationId!==index.generationId)throw Error('catalog_display_price_block_missing');
    const candidates=part.items.filter(row=>ids.has(row.id));for(const row of candidates)recoveredIds.add(row.id);
    const priced=await currentSearchPrices(prepareCatalogProjectionRows(candidates),index.generationId);
    return buildBudgetCountIndex(index.generationId,displayRows(priced),blockById).rows;
   });
   if(recoveredIds.size!==ids.size)throw Error("catalog_display_price_rows_missing");
   const merged=new Map(refreshed.map(row=>[row[5].id,row]));
   for(const row of recovered.flat()){row[5]=originals.get(row[5].id)![5];merged.set(row[5].id,row);}
   return [...merged.values()].filter(row=>row[1]>0);
  }
  return refreshed;
 };
 if(fingerprint){
  try{return await sharedBudgetPrices(index,market,fingerprint,load,undefined,displayPrices);}
  catch(error){
   if(!['catalog_budget_context_changed','catalog_budget_snapshot_invalid'].includes((error as Error).message))throw error;
   return load(); // Do not retain a retry under a version already known to have changed.
  }
 }
 if(market==='japan'){
  const {japanSearchContext}=await import('./japan-delivered-preview');
  const context=await japanSearchContext(index.generationId);
  if(context)return japanBudgetReplayCache.get(`${index.generationId}:${context.key}:${displayPrices}:${editorialRevision()}`,async()=>{
   const rows=await load();
   if((await japanSearchContext(index.generationId))?.key!==context.key)throw Error('japan_quote_context_changed');
   return rows;
  });
 }
 return liveBudgetReplayCache.get(`${index.generationId}:${market}:${fingerprint||"legacy"}:${displayPrices}:${editorialRevision()}`,load);
}
const budgetEligibility=new BudgetEligibilityCache();
const stableBudgetSelections=new StableBudgetSelectionCache();
const filteredBudgetSelectionCache = new DetailReadCache<CompactSelection|null>({maxEntries:32,maxBytes:256*1024*1024,ttlMs:30_000,concurrency:4,sizeOf:budgetSelectionBytes});
async function readBudgetSelection(params:CatalogSearchParams){
 const hasBudget=Boolean(params.budgetFrom || params.budgetTo);
 const metadataFields=['color','make','model','yearFrom','yearTo','mileageFrom','mileageTo','fuel','bodyType','transmission','drive','powerFrom','powerTo','engineFrom','engineTo'];
 // The prepared landing covers only the first 192 rows. Deep category pages
 // must use the same verified compact display order rather than reading the
 // complete market projection. Keep first-page reads on the small landing.
 const compactDefaultQuery=canUseMarketLanding(params)&&(editorialHasHidden(params.market)||Number(params.page||1)*Number(params.pageSize||24)>MARKET_LANDING_LIMIT);
 const metadataQuery=(compactDefaultQuery || hasBudget || Boolean(params.sort && params.sort!=="updatedAt") || metadataFields.some(key=>Boolean((params as any)[key]))) && Object.entries(params).every(([key,value])=>value===undefined || value==='' || [...metadataFields,'market','city','budgetFrom','budgetTo','sort','page','pageSize'].includes(key));
 const defaultBrandQuery=Boolean((params.make || params.model) && (!params.sort || params.sort==="updatedAt"));
 const defaultDisplayQuery=defaultBrandQuery||compactDefaultQuery;
 if(defaultBrandQuery && hasBudget)return null;
 if(!hasBudget && !metadataQuery)return null;
 const manifest=await readManifest();
 const key=JSON.stringify([...chinaAggregateCacheKey(),defaultDisplayQuery?"default-display":"general",editorialRevision(),new Date(Date.now()+7*3600000).toISOString().slice(0,10),manifest.generationId,budgetSelectionFilterKey(params)]);
 return filteredBudgetSelectionCache.get(key,async()=>{
  const index=await readBudgetCountIndex(manifest.generationId,params.market).catch(()=>null);
  if(!index || index.inventoryPolicyVersion!==1 || ![1,2,3].includes(index.version)||index.generationId!==manifest.generationId || (!hasBudget && !Array.isArray(index.otherRows)))return null;
  // Older selectors cannot distinguish seller-only display prices in default
  // ranking. Keep their authoritative fallback until enriched selectors exist.
  if(defaultDisplayQuery && index.displayOrderVersion!==1)return null;
  const cardVersion=index.version;
  const {japanSearchQuotes,attachJapanSearchValues}=await import("./japan-delivered-preview");
  const quotes=(hasBudget||params.engineFrom||params.engineTo)&&(!params.market||params.market==="any"||params.market==="japan")&&index.rows.some(row=>row[3])?await japanSearchQuotes(manifest.generationId):{};
  // Narrow on compact year/mileage metadata before reading card blocks.
  // Older indexes keep the exact card matcher until the derived index is rebuilt.
  const costs=hasBudget?await currentDepositCosts():{};
  const pricedIndex=hasBudget?{...index,rows:index.rows.map(row=>{
   if(index.pricingChunks?.[row[0]] || row[7] || row[4] || !(row[1]>0))return row;
   const deposit=costs[row[0]]||0;
   return [row[0],row[1]+deposit-(row[6]||0),row[2],row[3],row[4],row[5],deposit,row[7]] as typeof row;
  })}:index;
  // Never discard an old expensive row before replay: a lower current rate may
  // move it into budget. Non-price metadata can still narrow block reads first.
  const wantedMakes=params.make?new Set(catalogMakeFilterValues(params.make).map(make=>cleanFacet(make).toLocaleLowerCase('ru-RU'))):null;
  const sourceRows=await budgetSourceRows(index,wantedMakes,make=>cleanFacet(make).toLocaleLowerCase('ru-RU'));
  const same=(a:unknown,b:unknown)=>cleanFacet(a).toLocaleLowerCase('ru-RU')===cleanFacet(b).toLocaleLowerCase('ru-RU');
  const editedRow=(row:BudgetCountIndex['rows'][number])=>{const metadata=applyCatalogEditorialSpecifications(row[5]);if(metadata===row[5])return row;const edited:typeof row=[...row];edited[5]=metadata;return edited;};
  const eligibilityContext=JSON.stringify([...chinaAggregateCacheKey(),editorialRevision(),new Date(Date.now()+7*3600000).toISOString().slice(0,10)]);
  const eligible=await budgetEligibility.get(index,eligibilityContext,original=>{
   const row=editedRow(original);
   return legacyAggregateMarketAllowed(row[0]) && !editorialHidden({id:row[5].id,market:row[0]}) && catalogInventoryAgeDecision({...row[5],market:row[0]}).eligible && !catalogVehicleExcluded(row[5]);
  });
  // No price/specification filter participates in this membership. Its only
  // authorities are the immutable index, current policy day and editorial
  // revision. Reusing rows also preserves the weak facet/order caches.
  if(!hasBudget && !metadataFields.some(key=>Boolean((params as any)[key]))){
   const market=!params.market||params.market==='any'?'any':params.market;
   // Manual seller prices invalidate stored display ranking. Keep the existing
   // authoritative path for that exceptional case, never reuse an old rank.
   if(compactDefaultQuery&&editorialEntries().some(entry=>entry.status==='visible'&&entry.sellerPrice&&(market==='any'||entry.market===market)))return null;
   const rows=await stableBudgetSelections.get(index,eligibilityContext,market,()=>
    filterBudgetRows(sourceRows,editedRow,row=>eligible.has(row[5].id)&&(market==='any'||same(row[0],market))));
   return {generationId:manifest.generationId,cardVersion,indexKey:compactSortOrders.indexKey(index),rows};
  }
  const compactModelKeys=params.model?await projectionModelKeys(params):null;
  // Safety normalization never changes make. Apply editorial values first, then
  // reject unrelated makes before the expensive model/specification matcher.

  const fuelMatches=compileFuelFilter(params.fuel);
  const bodyMatches=compileFilterSelection(params.bodyType);
  const transmissionMatches=compileFilterSelection(params.transmission);
  const driveMatches=compileFilterSelection(params.drive);
  const marketKey=params.market&&params.market!=='any'?cleanFacet(params.market).toLocaleLowerCase('ru-RU'):null;
  let candidates=await filterBudgetRows(sourceRows,editedRow,row=>
   (!wantedMakes || wantedMakes.has(cleanFacet(row[5].make).toLocaleLowerCase('ru-RU'))) &&
   ((!params.make && !params.model) || catalogSearchProjectionMatches({...row[5],market:row[0]} as CatalogSearchProjection,{make:params.make,model:params.model},compactModelKeys)) &&
   eligible.has(row[5].id) && (!params.color || matchesCatalogColor({...row[5],market:row[0]},params.color)) &&
   (!marketKey || cleanFacet(row[0]).toLocaleLowerCase('ru-RU')===marketKey)
   && fuelMatches(row[5].fuel)
   && (!params.bodyType || bodyMatches(catalogBodyType(row[5])))
   && transmissionMatches(row[5].transmission)
   && driveMatches(row[5].drive) &&
   (!params.yearFrom || Number(row[5].year||0)>=params.yearFrom) && (!params.yearTo || Number(row[5].year||0)<=params.yearTo)
   && (index.filterVersion!==1 || ((!params.mileageFrom || projectionNumber(row[5].mileageKm,0)>=params.mileageFrom) && (!params.mileageTo || projectionNumber(row[5].mileageKm,Infinity)<=params.mileageTo))));
  if(hasBudget && index.version===3){
   const ids=new Set(candidates.map(row=>row[5].id));
   const markets=[...new Set(candidates.map(row=>row[0]))];
   const parts=await mapWithConcurrency(markets,2,market=>currentBudgetReplay(pricedIndex,market));
   candidates=matchingBudgetIndex({...index,rows:parts.flat().filter(row=>ids.has(row[5].id))},params,quotes);
  } else if(hasBudget){
   const ids=new Set(candidates.map(row=>row[5].id));
   const blocks=[...new Set(candidates.map(row=>row[5].block))];
   const parts=await mapWithConcurrency(blocks,3,block=>currentBudgetBlock(manifest.generationId,cardVersion,block));
   if(parts.some(part=>!part))return null;
   const liveRows=parts.flatMap(part=>part!.rows).filter(row=>ids.has(row[5].id));
   candidates=matchingBudgetIndex({...index,rows:liveRows},params,quotes);
  }

  if(hasBudget)candidates=candidates.map(editedRow);
  // A newly edited seller price invalidates its stored ranking inputs.
  if(defaultBrandQuery && candidates.some(row=>matchingEditorial({id:row[5].id,market:row[0]})?.sellerPrice))return null;
  const specificationQuery=Boolean(params.engineFrom||params.engineTo||params.powerFrom||params.powerTo);
  if(index.specificationFilterVersion===1 && specificationQuery){
   candidates=candidates.filter(row=>{
    const identity=row[3],quote=identity?quotes[identity.id]:undefined;
    const preview=quote&&identity&&matchesJapanPreviewInput(quote,identity)?quote:undefined;
    const engine=projectionNumber(row[5].engineCc||preview?.engineCc,0);
    if((params.engineFrom||params.engineTo)&&(!engine||(params.engineFrom&&engine<params.engineFrom)||(params.engineTo&&engine>params.engineTo)))return false;
    const hp=projectionUtilizationPowerHp(row[5]);
    return !(params.powerFrom||params.powerTo)||Boolean(hp&&(!params.powerFrom||hp>=params.powerFrom)&&(!params.powerTo||hp<=params.powerTo+0.01));
   });
  }
  if(metadataQuery && (!specificationQuery||index.specificationFilterVersion===1) && (index.filterVersion===1 || !(params.mileageFrom || params.mileageTo)))return {generationId:manifest.generationId,cardVersion,indexKey:compactSortOrders.indexKey(index),rows:candidates};
  const ids=new Set(candidates.map(row=>row[5].id));
  const blocks=[...new Set(candidates.map(row=>row[5].block))];
  const modelKeys=await projectionModelKeys(params);
  const matched=new Set<string>(),seen=new Set<string>();let incomplete=false;
  // Bound decoded memory even when a visitor combines budget, mileage and year.
  // Never materialize the all-market projection for this query.
  await mapWithConcurrency(blocks,2,async block=>{
   const part=await budgetCardCache.get(`${manifest.generationId}:v${cardVersion}:${block}`,()=>readIndex(manifest.generationId,`budget-cards-v${cardVersion}/${block}.json`,{generationId:"",items:[] as CatalogSearchProjection[]}));
   if(part.generationId!==manifest.generationId){incomplete=true;return;}
   const selected=part.items.filter(row=>ids.has(row.id));
   for(const row of selected)seen.add(row.id);
   const prepared=hasBudget?await currentSearchPrices(prepareCatalogProjectionRows(selected),manifest.generationId):await attachJapanSearchValues(prepareCatalogProjectionRows(selected),manifest.generationId);
   for(const row of prepared)if(catalogSearchProjectionMatches(row,params,modelKeys))matched.add(row.id);
  });
  if(incomplete || seen.size!==ids.size)return null;
  return {generationId:manifest.generationId,cardVersion,indexKey:compactSortOrders.indexKey(index),rows:candidates.filter(row=>matched.has(row[5].id))};
 });
}
// Selection rows already expire after 30s and are keyed by generation/day/filters.
// Their identity changes on refresh. Reuse only the order across pagination,
// without extending the price freshness window or retaining old selections.
type OrderedBudgetRow=CatalogSearchProjection & {block:number};
// Sort compact identities, not full card payloads. A direction toggle shares the
// same price pass. Weak ownership cannot outlive the existing bounded selection cache.
type CompactSelection={generationId:string;cardVersion:1|2|3;indexKey:number;rows:BudgetCountIndex['rows']};
const compactSortOrders=new BudgetSortOrderCache();
let compactSortCache=new WeakMap<BudgetCountIndex['rows'],{context:string;prices?:Promise<Float64Array|null>;sellerPrices?:Float64Array;orders:Map<string,Uint32Array>}>();
async function searchSortedBudgetSelection(selected:CompactSelection,params:CatalogSearchParams,internalPageLimit:number){
 const mode=params.sort||"year";
 const terms=parseCatalogSort(mode);if(!terms?.length)return null;
 const markets=[...new Set(selected.rows.map(row=>row[0]))];
 const priceFingerprint=async(market:string)=>{
  if(market==='japan'){
   const {japanSearchContext}=await import('./japan-delivered-preview');
   return (await japanSearchContext(selected.generationId))?.key??null;
  }
  return budgetPricingFingerprint(market);
 };
 const fingerprints=terms.some(term=>term.startsWith('totalRub'))?await Promise.all(markets.map(priceFingerprint)):[];
 // Unversioned markets retain the existing short freshness bound.
 const pricing=JSON.stringify([fingerprints,fingerprints.some(value=>value===null)?Math.floor(Date.now()/30_000):null]);
 let cache=compactSortCache.get(selected.rows);
 if(!cache||cache.context!==pricing){cache={context:pricing,orders:new Map()};compactSortCache.set(selected.rows,cache);}
 const state=cache;
 const order=await compactSortOrders.get({generation:selected.generationId,index:selected.indexKey,revision:editorialRevision(),day:new Date(Date.now()+7*3600000).toISOString().slice(0,10),city:params.city||'',mode,pricing},selected.rows,async()=>{
 let order=state.orders.get(mode);
 if(!order){
  let keys:Float64Array;
  if(terms.some(term=>term.startsWith("totalRub"))){
   if(!state.prices)state.prices=(async()=>{
    const values=new Float64Array(selected.rows.length);values.fill(NaN);
    const sellerValues=new Float64Array(selected.rows.length);sellerValues.fill(NaN);state!.sellerPrices=sellerValues;
    // V3 already has bounded price-only replay and a validated shared snapshot.
    // Sorting must not fetch every full card (including images and ledgers).
    // A narrow model search must not wait for every vehicle in its country to
    // be repriced after a rate/day change. The existing exact card replay below
    // is cheaper when both the matching rows and their source blocks are small.
    const narrowModel = Boolean(params.make || params.model) && selected.rows.length <= 4096
      && new Set(selected.rows.map(row=>row[5].block)).size <= 32;
    const index=selected.cardVersion===3?await readBudgetCountIndex(selected.generationId,params.market):null;
    if(index?.version===3 && index.generationId===selected.generationId){
     const markets=[...new Set(selected.rows.map(row=>row[0]))];
     const supported=markets.every(market=>market==="japan" || index.pricingChunks?.[market] || index.rows.filter(row=>row[0]===market).every(row=>row[7]));
     // Prepared exact prices are cheaper than fetching every matching card.
     // If absent, narrow searches still use only their own bounded blocks.
     const prepared=narrowModel?await Promise.all(markets.map((market,position)=>
      fingerprints[position] && market!=='japan'
       ?readPreparedBudgetPrices(index,market,fingerprints[position]!,true):null)):null;
     if(supported && (!narrowModel || prepared?.every(rows=>rows!==null))){
      const {japanSearchQuotes}=await import("./japan-delivered-preview");
      const quotes=markets.includes("japan")?await japanSearchQuotes(selected.generationId):{};
      const current=(prepared as BudgetCountIndex['rows'][]|null) ?? await mapWithConcurrency(markets,2,market=>currentBudgetReplay(index,market,true));
      const prices=new Map(current.flat().map(row=>[row[5].id,row]));
      for(let position=0;position<selected.rows.length;position++){
       const row=prices.get(selected.rows[position][5].id);if(!row)continue;
       const [market,totalRub,basis,japan,seller]=row;
       const candidate=japan?quotes[japan.id]:undefined;
       const preview=candidate&&japan&&matchesJapanPreviewInput(candidate,japan)?candidate:undefined;
       const offer={market,totalRub,catalogPricingMode:seller?"seller" as const:undefined,calculationSnapshot:{deliveryPricingBasis:basis},japanDeliveredPreview:preview};
       const priced=params.city?priceCardForCity(offer,params.city).offer:offer;
       const rub=calculatedCatalogPrice(priced);
       if(rub>0)values[position]=rub;else if(seller&&totalRub>0)sellerValues[position]=totalRub;
      }
      return values;
     }
    }
    const positions=new Map(selected.rows.map((row,index)=>[row[5].id,index]));
    const blocks=[...new Set(selected.rows.map(row=>row[5].block))];let incomplete=false;let seen=0;
    await mapWithConcurrency(blocks,2,async block=>{
     const part=await budgetCardCache.get(`${selected.generationId}:v${selected.cardVersion}:${block}`,()=>readIndex(selected.generationId,`budget-cards-v${selected.cardVersion}/${block}.json`,{generationId:"",items:[] as CatalogSearchProjection[]}));
     if(part.generationId!==selected.generationId){incomplete=true;return;}
     const candidates=part.items.filter(row=>positions.has(row.id));seen+=candidates.length;
     const priced=await currentSearchPrices(prepareCatalogProjectionRows(candidates),selected.generationId);
     for(const row of priced){
      const position=positions.get(row.id)!;
      const offer=params.city?priceCardForCity(row,params.city).offer:row;
      const rub=calculatedCatalogPrice(offer);
      if(!hasModificationSelection(row)&&rub>0)values[position]=rub;else if(Number(offer.sellerPriceRub)>0)sellerValues[position]=Number(offer.sellerPriceRub);
     }
    });
    return incomplete||seen!==selected.rows.length?null:values;
   })().catch(error=>{state!.prices=undefined;throw error;});
   const prices=await state.prices;if(!prices)return null;keys=prices;
  }else keys=new Float64Array(0);
  order=Uint32Array.from(selected.rows,(_,index)=>index);
  order.sort((a,b)=>{
   for(const term of terms){
    const value=(index:number)=>term.startsWith('totalRub')?keys[index]:term.startsWith('mileage')?sortNumber(selected.rows[index][5].mileageKm,true):sortNumber(selected.rows[index][5].year);
    const delta=compareSortNumbers(value(a),value(b),term);if(delta)return delta;
    if(term.startsWith("totalRub")&&!Number.isFinite(keys[a])&&!Number.isFinite(keys[b])){const seller=compareSortNumbers(state!.sellerPrices?.[a]??NaN,state!.sellerPrices?.[b]??NaN,term);if(seller)return seller;}
   }
   return selected.rows[a][5].id.localeCompare(selected.rows[b][5].id);
  });
  if(fingerprints.length){
   const after=await Promise.all(markets.map(priceFingerprint));
   // A short TTL boundary invalidates the next lookup, not an otherwise exact
   // in-flight calculation. Only a real input change invalidates this result.
   if(JSON.stringify(after)!==JSON.stringify(fingerprints)){state.prices=undefined;state.sellerPrices=undefined;state.orders.clear();throw Error('catalog_sort_context_changed');}
  }
  state.orders.set(mode,order);
 }
 return order;
 });
 if(!order)return null;
 const page=Math.max(1,Number(params.page||1));
 const pageSize=Math.min(Math.max(1,Math.min(384,internalPageLimit)),Math.max(1,Number(params.pageSize||24)));
 const visible=Array.from(order.slice((page-1)*pageSize,page*pageSize),position=>selected.rows[position][5]);
 const blocks=[...new Set(visible.map(row=>row.block))];
 const parts=await mapWithConcurrency(blocks,6,block=>budgetCardCache.get(`${selected.generationId}:v${selected.cardVersion}:${block}`,()=>readIndex(selected.generationId,`budget-cards-v${selected.cardVersion}/${block}.json`,{generationId:"",items:[] as CatalogSearchProjection[]})));
 if(parts.some(part=>part.generationId!==selected.generationId))return null;
 const byId=new Map(parts.flatMap(part=>part.items).map(row=>[row.id,row]));
 if(visible.some(row=>!byId.has(row.id)))return null;
 const cards=await currentSearchPrices(visible.map(row=>byId.get(row.id)!),selected.generationId);
 return {generationId:selected.generationId,total:selected.rows.length,page,pageSize,items:cards.map(publicOfferFromProjection),usedIndexShards:blocks.map(block=>`budget-cards-v${selected.cardVersion}/${block}.json`)};
}
async function searchBudgetIndex(params:CatalogSearchParams,internalPageLimit:number){
 const selected=await readBudgetSelection(params);if(!selected)return null;
 if(params.sort && params.sort!=="updatedAt")return searchSortedBudgetSelection(selected,params,internalPageLimit);
 const useDisplayKeys=Boolean((params.make || params.model || canUseMarketLanding(params)) && !(params.budgetFrom || params.budgetTo));
 // Keep positions across short filter-cache expiry. The immutable selector,
 // exact membership, editorial revision and policy date fence the order.
 // Do not retain a second expanded object for every matching vehicle.
 const buildOrder=async()=>{
  const positions=new WeakMap<object,number>();
  const rows=selected.rows.map(([market,totalRub,basis,japan,seller,metadata],position)=>{
   const row={...metadata,market,
    totalRub:!useDisplayKeys || metadata.displayOrderCalculated===undefined?totalRub:metadata.displayOrderCalculated?metadata.displayOrderPriceRub:null,
    sellerPriceRub:useDisplayKeys?metadata.displayOrderPriceRub:undefined,
    catalogPricingMode:!useDisplayKeys || metadata.displayOrderCalculated===undefined?(seller?"seller" as const:undefined):(metadata.displayOrderCalculated?undefined:"seller" as const),
    calculationSnapshot:{deliveryPricingBasis:basis}} as OrderedBudgetRow;
   positions.set(row,position);return row;
  });
  sortCatalogSearchRows(rows,params);
  return Uint32Array.from(rows,row=>positions.get(row)!);
 };
 const order=params.budgetFrom||params.budgetTo?await buildOrder():await compactSortOrders.get({generation:selected.generationId,index:selected.indexKey,revision:editorialRevision(),day:new Date(Date.now()+7*3600000).toISOString().slice(0,10),city:params.city||'',mode:`default:${params.market||'any'}:${useDisplayKeys}`,pricing:null},selected.rows,buildOrder);
 if(!order)return null;
 const page=Math.max(1,Number(params.page||1));
 const pageSize=Math.min(Math.max(1,Math.min(384,internalPageLimit)),Math.max(1,Number(params.pageSize||24)));
 const visible=Array.from(order.slice((page-1)*pageSize,page*pageSize),position=>selected.rows[position][5]);
 const blocks=[...new Set(visible.map(row=>row.block))];
 const parts=await mapWithConcurrency(blocks,6,block=>budgetCardCache.get(`${selected.generationId}:v${selected.cardVersion}:${block}`,()=>readIndex(selected.generationId,`budget-cards-v${selected.cardVersion}/${block}.json`,{generationId:"",items:[] as CatalogSearchProjection[]})));
 if(parts.some(part=>part.generationId!==selected.generationId))return null;
 const byId=new Map(parts.flatMap(part=>part.items).map(row=>[row.id,row]));
 if(visible.some(row=>!byId.has(row.id)))return null;
 const visibleCards=visible.map(row=>byId.get(row.id)!);
 const cards=params.budgetFrom || params.budgetTo ? await currentSearchPrices(prepareCatalogProjectionRows(visibleCards),selected.generationId) : visibleCards;
 return {generationId:selected.generationId,total:selected.rows.length,page,pageSize,items:cards.map(publicOfferFromProjection),usedIndexShards:blocks.map(block=>`budget-cards-v${selected.cardVersion}/${block}.json`)};
}
const budgetIndexCache=new DetailReadCache<BudgetCountIndex|null>({maxEntries:14,maxBytes:256*1024*1024,ttlMs:3600_000,concurrency:2,sizeOf:value=>jsonReadByteLength(value)??budgetIndexBytes(value)});
const budgetMarketDirectoryCache=new DetailReadCache<BudgetMarketDirectory|null>({maxEntries:1,maxBytes:8192,ttlMs:300_000,concurrency:1});
const packedBudgetDirectoryCache=new DetailReadCache<PackedBudgetDirectory|null>({maxEntries:1,maxBytes:8192,ttlMs:300_000,concurrency:1});
const compressedBudgetDirectoryCache=new DetailReadCache<CompressedBudgetDirectory|null>({maxEntries:1,maxBytes:4*1024*1024,ttlMs:300_000,concurrency:1});
const aggregateBudgetIndexCache=new AggregateBudgetIndexCache();
const aggregateBudgetIndexes=new WeakMap<CompressedBudgetDirectory,Promise<BudgetCountIndex|null>>();
const specificationBudgetDirectoryCache=new DetailReadCache<CompressedBudgetDirectory|null>({maxEntries:1,maxBytes:4*1024*1024,ttlMs:300_000,concurrency:1});
const specificationSelectorPath=(name:string)=>`${specificationSelectorDirectory(readCalculationIndex()?.digest||null,calculationCacheVersion())}/${name}.json`;
async function readBudgetCountIndex(generationId:string,market?:string){
 if(market && MARKETS.includes(market as CatalogMarket)){
  const manifest=await readManifest();
  // An explicitly empty partition has no selector. Falling through to the
  // legacy all-market object here turns an empty market into a massive read.
  // Missing/unknown counts are not evidence of emptiness.
  if(manifest.generationId===generationId && manifest.markets?.[market as CatalogMarket]?.count===0)return null;
 }
 if(!market || market==='any'){
  const directory=await specificationBudgetDirectoryCache.get(generationId,()=>readIndex<CompressedBudgetDirectory|null>(generationId,specificationSelectorPath('ready'),null)).catch(()=>null);
  const manifest=await readManifest();
  const required=MARKETS.filter(m=>Number(manifest.markets?.[m]?.count)>0);
  if(directory?.generationId===generationId && directory.encyclopediaDigest===(readCalculationIndex()?.digest||null) && required.length && required.every(m=>directory.markets?.[m])){
   let pending=aggregateBudgetIndexes.get(directory);
   if(!pending){pending=(async()=>{
    const parts=await mapWithConcurrency(Object.keys(directory.markets),2,name=>readBudgetCountIndex(generationId,name));
    return aggregateBudgetIndexCache.merge(parts);
   })().catch(()=>null);aggregateBudgetIndexes.set(directory,pending);}
   const merged=await pending;
   if(merged)return merged;
   aggregateBudgetIndexes.delete(directory);
  }
 }

 if(market && MARKETS.includes(market as CatalogMarket)){
  const specificationDirectory=await specificationBudgetDirectoryCache.get(generationId,()=>readIndex<CompressedBudgetDirectory|null>(generationId,specificationSelectorPath('ready'),null)).catch(()=>null);
  if(specificationDirectory?.generationId===generationId && specificationDirectory.encyclopediaDigest===(readCalculationIndex()?.digest||null) && specificationDirectory.markets?.[market]){
   const rich=await budgetIndexCache.get(`${generationId}:specifications:${market}`,async()=>readCompressedSelector(specificationDirectory,market,name=>readIndex(generationId,specificationSelectorPath(name),null))).catch(()=>null);
   if(rich?.specificationFilterVersion===1)return rich;
  }
  const compressedDirectory=await compressedBudgetDirectoryCache.get(generationId,()=>readIndex<CompressedBudgetDirectory|null>(generationId,'budget-markets-v3/ready.json',null)).catch(()=>null);
  if(compressedDirectory?.generationId===generationId && compressedDirectory.markets?.[market]){
   const compressed=await budgetIndexCache.get(`${generationId}:compressed:${market}`,async()=>readCompressedSelector(compressedDirectory,market,name=>readIndex(generationId,`budget-markets-v3/${name}.json`,null))).catch(()=>null);
   if(compressed)return compressed;
  }
  const packedDirectory=await packedBudgetDirectoryCache.get(generationId,()=>readIndex<PackedBudgetDirectory|null>(generationId,'budget-markets-v2/ready.json',null)).catch(()=>null);
  if(packedDirectory?.generationId===generationId && packedDirectory.markets?.[market]){
   const packed=await budgetIndexCache.get(`${generationId}:packed:${market}`,async()=>verifiedPackedBudgetSelector(packedDirectory,market,await readIndex<PackedBudgetSelector|null>(generationId,`budget-markets-v2/${market}.json`,null))).catch(()=>null);
   if(packed)return packed;
  }
  const directory=await budgetMarketDirectoryCache.get(generationId,()=>readIndex<BudgetMarketDirectory|null>(generationId,'budget-markets-v1/ready.json',null)).catch(()=>null);
  if(directory?.version===1 && directory.generationId===generationId && directory.markets?.[market]){
   const part=await budgetIndexCache.get(`${generationId}:${market}`,async()=>{
    const candidate=await readIndex<BudgetCountIndex|null>(generationId,`budget-markets-v1/${market}.json`,null);
    return validBudgetMarketIndex(directory,market,candidate)?candidate:null;
   }).catch(()=>null);
   if(part)return part;
  }
 }
 return budgetIndexCache.get(generationId,async()=>await readIndex<BudgetCountIndex|null>(generationId,"budget-count-v3.json",null) ?? await readIndex<BudgetCountIndex|null>(generationId,"budget-count-v2.json",null) ?? await readIndex<BudgetCountIndex|null>(generationId,"budget-count-v1.json",null));
}
async function writeBudgetMarketSelectors(index:BudgetCountIndex){
 return publishCompressedSelectors(index,
  name=>readIndex(index.generationId,`budget-markets-v3/${name}.json`,null),
  (name,value)=>writeJsonAtomic(generationPath(index.generationId,`indexes/budget-markets-v3/${name}.json`),value));
}
/** Read existing selectors without supplier calls or derived writes. */
export async function inspectBudgetMarketSelectors(){
 const manifest=await getJsonStorage().readJson<CatalogManifest>('catalog/manifest.json',{} as CatalogManifest);
 const result=await inspectCompressedSelectors(manifest,name=>readIndex(manifest.generationId,`budget-markets-v3/${name}.json`,null));
 const after=await getJsonStorage().readJson<CatalogManifest>('catalog/manifest.json',{} as CatalogManifest);
 if(JSON.stringify(after)!==JSON.stringify(manifest))throw Error('publication_changed');
 return result;
}
/** Append disposable selectors to the existing generation, never rewrite cards or manifest. */
export async function backfillBudgetMarketSelectors(markets?:CatalogMarket[]){
 if(markets){
  const selected=preparationMarkets(markets),manifest=await readManifest();
  const directory=await readIndex<CompressedBudgetDirectory|null>(manifest.generationId,'budget-markets-v3/ready.json',null);
  for(const market of selected){
   if(manifest.markets?.[market]?.count===0)continue;
   const part=directory?.generationId===manifest.generationId && await readCompressedSelector(directory,market,name=>readIndex(manifest.generationId,`budget-markets-v3/${name}.json`,null));
   if(!part || part.generationId!==manifest.generationId || !part.sourceRows)throw Error('budget_market_partition_not_ready:'+market);
  }
  return directory;
 }
 const inspected=await inspectBudgetMarketSelectors();
 if(inspected.valid)return inspected.directory!;
 const index=await readIndex<BudgetCountIndex|null>(inspected.generationId,'budget-count-v3.json',null);
 if(!index || index.generationId!==inspected.generationId)throw Error('catalog_budget_market_source_missing');
 const present=[...new Set([...index.rows,...(index.otherRows||[])].map(row=>row[0]))].sort();
 if(JSON.stringify(present)!==JSON.stringify(inspected.requiredMarkets))throw Error('catalog_budget_market_ownership_mismatch');
 const directory=await writeBudgetMarketSelectors(index);
 resetCatalogReadCachesForTests();
 return directory;
}
function preparationMarkets(markets:CatalogMarket[]){
 if(!Array.isArray(markets)||!markets.length||markets.some(m=>!MARKETS.includes(m))||new Set(markets).size!==markets.length)throw Error('preparation_markets_invalid');
 return markets;
}
/** Merge only completed selected partitions. Concurrent markets never erase each other. */
async function mergeSpecificationReadiness(manifest:CatalogManifest,directory:CompressedBudgetDirectory){
 const storage=getJsonStorage(),path=generationPath(manifest.generationId,`indexes/${specificationSelectorPath('ready')}`);
 for(let attempt=0;attempt<4;attempt++){
  const previous=await storage.readJsonWithMeta<CompressedBudgetDirectory|null>(path,null);
  if(previous.found && (!previous.etag || previous.value?.version!==4 || previous.value.generationId!==manifest.generationId || previous.value.encyclopediaDigest!==directory.encyclopediaDigest))throw Error('budget_specification_readiness_invalid');
  const merged={...directory,markets:{...previous.value?.markets,...directory.markets}};
  if(Buffer.byteLength(JSON.stringify(merged))>MAX_PUBLISHED_SELECTOR_BYTES)throw Error('budget_selector_directory_too_large');
  if((await storage.readJson<CatalogManifest>('catalog/manifest.json',{} as CatalogManifest)).generationId!==manifest.generationId)throw Error('budget_specification_publication_changed');
  try{await storage.writeJson(path,merged,previous.found?{ifMatch:previous.etag}:{ifNoneMatch:'*'});return merged;}
  catch(error){if(!(error instanceof StorageConflictError))throw error;}
 }
 throw Error('budget_specification_readiness_conflict');
}
/** Backfill compact specifications without changing inventory or older selectors. */
export async function backfillBudgetSpecificationSelectors(markets?:CatalogMarket[]){
 const manifest=await readManifest();
 const old=await readIndex<CompressedBudgetDirectory|null>(manifest.generationId,specificationSelectorPath('ready'),null);
 const directory:CompressedBudgetDirectory={version:4,generationId:manifest.generationId,markets:{},encyclopediaDigest:readCalculationIndex()?.digest||null};
 for(const market of markets?preparationMarkets(markets):MARKETS){
  if(manifest.markets?.[market]?.count===0)continue;
  const existing=old?.version===4&&await readCompressedSelector(old,market,name=>readIndex(manifest.generationId,specificationSelectorPath(name),null));
  if(old?.encyclopediaDigest===directory.encyclopediaDigest && existing?.specificationFilterVersion===1 && existing.bodyFilterVersion===1 && existing.displayOrderVersion===1){directory.markets[market]=old!.markets[market];continue;}
  const source=await readBudgetCountIndex(manifest.generationId,market);
  if(!source||source.generationId!==manifest.generationId||source.version!==3)throw Error('budget_specification_source_missing');
  const hasMarketRows=[...source.rows,...(source.otherRows||[])].some(row=>row[0]===market);
  if(!hasMarketRows){
   if(Number(manifest.markets?.[market]?.count||0)>0)throw Error('budget_specification_nonempty_market_missing');
   continue; // Empty markets have no partition; never synthesize inventory.
  }
  const rich=await enrichBudgetSpecifications(source,block=>readIndex(manifest.generationId,`budget-cards-v${source.version}/${block}.json`,{generationId:'',items:[] as CatalogSearchProjection[]}));
  const part=splitBudgetMarketIndex(rich).parts.get(market);
  if(!part)throw Error('budget_specification_partition_missing');
  directory.markets[market]=await publishSelectorMarket(part,market,
   name=>readIndex(manifest.generationId,specificationSelectorPath(name),null),
   (name,value)=>writeJsonAtomic(generationPath(manifest.generationId,`indexes/${specificationSelectorPath(name)}`),value));
 }
 const current=await getJsonStorage().readJson<CatalogManifest>('catalog/manifest.json',{} as CatalogManifest);
 if(current.generationId!==manifest.generationId)throw Error('budget_specification_publication_changed');
 if(Buffer.byteLength(JSON.stringify(directory))>MAX_PUBLISHED_SELECTOR_BYTES)throw Error('budget_selector_directory_too_large');
 const ready=markets?await mergeSpecificationReadiness(manifest,directory):directory;
 if(!markets)await writeJsonAtomic(generationPath(manifest.generationId,`indexes/${specificationSelectorPath('ready')}`),directory);
 resetCatalogReadCachesForTests();return ready;
}
/** Background warmup shares the same dependency checks and exact calculator as requests. */
export async function warmBudgetPriceCaches(markets?:CatalogMarket[]){
 const manifest=await readManifest(),results=[];
 for(const market of (markets?preparationMarkets(markets):MARKETS).filter(market=>market!=='japan')){
  const index=await readBudgetCountIndex(manifest.generationId,market);
  if(!index || index.version!==3 || index.generationId!==manifest.generationId)continue;
  const start=performance.now(),rows=await currentBudgetReplay(index,market);
  await currentBudgetReplay(index,market,true);
  results.push({market,rows:rows.length,ms:Math.round(performance.now()-start)});
 }
 return {generationId:manifest.generationId,results};
}
/** Derived immutable index only; generation data and current aliases are untouched. */
export async function backfillCatalogBudgetCountIndex(){
 const {generationId,rows}=await currentProjectionRows({});
 const manifest=await getJsonStorage().readJson<CatalogManifest>("catalog/manifest.json",{} as CatalogManifest);
 if(manifest.generationId!==generationId)throw Error("catalog_budget_generation_changed");
 const index=await writeBudgetSearchIndex(generationId,rows);
 const stored=await readIndex<BudgetCountIndex|null>(generationId,"budget-count-v3.json",null);
 if(stored?.version!==3 || stored.generationId!==generationId || stored.filterVersion!==1 || !Array.isArray(stored.otherRows)
  || stored.rows.length!==index.rows.length || stored.otherRows.length!==index.otherRows!.length)throw Error("catalog_compact_index_v3_not_verified");
 budgetIndexCache.clear();stableBudgetSelections.clear();filteredBudgetSelectionCache.clear();liveBudgetReplayCache.clear();liveBudgetBlockCache.clear();
 return {generationId,version:stored.version,verified:true,sourceRows:stored.sourceRows,rows:stored.rows.length,otherRows:stored.otherRows.length,bytes:Buffer.byteLength(JSON.stringify(stored))};
}
const catalogCountCache = new DetailReadCache<{generationId: string; total: number}>({maxEntries:128,maxBytes:128*1024,ttlMs:30_000,concurrency:4});
/** Exact filter semantics without sorting, materializing or repricing result cards. */
async function countCatalogOffersEditorial(params: CatalogSearchParams) {
  const {page: _page, pageSize: _pageSize, sort: _sort, city, ...filters} = params;
  const query = {...filters, city: filters.budgetFrom || filters.budgetTo || filters.hasPrice ? city : undefined};
  const manifest = await readManifest();
  const key = JSON.stringify([...chinaAggregateCacheKey(),editorialRevision(),manifest.generationId, Object.entries(query).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b))]);
  return catalogCountCache.get(key, async () => {
    const hasPredicates = Object.entries(filters).some(([name,value]) => name !== "market" && value !== undefined && value !== "");
    if (!hasPredicates) {
      const summary = await readCatalogBrandCountsEditorial(query);
      return {generationId: summary.generationId, total: Object.values(summary.counts).reduce((sum,count)=>sum+count,0)};
    }
    const budget=await readBudgetSelection(query);
    if(budget)return {generationId:budget.generationId,total:budget.rows.length};
    let {generationId, rows} = await currentProjectionRows(query);
    if (query.budgetFrom || query.budgetTo || query.engineFrom || query.engineTo || query.hasPrice) {
      rows = await currentSearchPrices(rows, generationId);
    }
    const modelKeys = await projectionModelKeys(query);
    let total = 0;
    for (const row of rows) if (catalogSearchProjectionMatches(row, query, modelKeys)) total++;
    return {generationId, total};
  });
}
// Let six country groups progress together; underlying detail and card reads
// remain bounded by their separate queues.
const filteredSearchCache = new DetailReadCache<Awaited<ReturnType<typeof searchOffersUncached>>>({maxEntries:48,maxBytes:8*1024*1024,ttlMs:30_000,concurrency:6,groupConcurrency:{related:1}});
async function searchOffersEditorial(params: CatalogSearchParams, internalPageLimit = 48, admissionGroup = '') {
  const manifest=await readManifest();
  // HTML supplies empty controls and explicit defaults; the API omits them.
  // Both select identical rows. Share that work without changing any caller's
  // filters, current-day/editorial fence, or bounded cache lifetime.
  const cacheParams={...params,page:params.page||1,pageSize:params.pageSize||24,sort:params.sort||'updatedAt'};
  const key=JSON.stringify([...chinaAggregateCacheKey(),editorialRevision(),new Date(Date.now()+7*3600000).toISOString().slice(0,10),manifest.generationId,internalPageLimit,Object.entries(cacheParams).filter(([,v])=>v!==undefined&&v!=='').sort(([a],[b])=>a.localeCompare(b))]);
  return filteredSearchCache.get(key,()=>searchOffersUncached(params,internalPageLimit),key,admissionGroup);
}
async function searchOffersUncached(params: CatalogSearchParams, internalPageLimit = 48) {
  if(params.market === "japan")return {generationId:await catalogGenerationId(),total:0,page:Math.max(1,Number(params.page||1)),pageSize:Math.min(internalPageLimit,Number(params.pageSize||24)),items:[],usedIndexShards:[]};
  const budgetResult=await searchBudgetIndex(params,internalPageLimit);
  if(budgetResult)return budgetResult;
  return searchOffersWithoutBudgetIndexForTests(params,internalPageLimit);
}
/** Read-only parity check against the existing projection search. */
async function searchOffersWithoutBudgetIndexForTestsEditorial(params:CatalogSearchParams,internalPageLimit=48){
  if (params.budgetFrom || params.budgetTo || params.hasPrice || parseCatalogSort(params.sort)?.some(term=>term.startsWith("totalRub")) || ((!params.market || params.market === "any" || params.market === "japan") && (params.engineFrom || params.engineTo))) {
    const {generationId,rows}=await currentProjectionRows(params);
    const prepared=await currentSearchPrices(rows,generationId);
    const modelKeys=await projectionModelKeys(params);
    const matching=prepared.filter(row=>catalogSearchProjectionMatches(row,params,modelKeys));
    sortCatalogSearchRows(matching,params);
    const page=Math.max(1,Number(params.page||1));
    const pageSize=Math.min(Math.max(1,Math.min(384,internalPageLimit)),Math.max(1,Number(params.pageSize||24)));
    return {generationId,total:matching.length,page,pageSize,items:matching.slice((page-1)*pageSize,page*pageSize).map(publicOfferFromProjection),usedIndexShards:catalogMakeFilterValues(params.make).map(currentBrandProjectionPath)};
  }
  return searchOffersStored(params,internalPageLimit);
}
async function searchOffersStored(params: CatalogSearchParams, internalPageLimit = 48) {
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.min(Math.max(1, Math.min(384, internalPageLimit)), Math.max(1, Number(params.pageSize || 24)));
  const landing = await readMarketLanding(params);
  if (landing && (page * pageSize <= landing.items.length || landing.total <= landing.items.length || (page - 1) * pageSize >= landing.total)) {
    return {generationId: landing.generationId, total: landing.total, page, pageSize,
      items: landing.items.slice((page - 1) * pageSize, page * pageSize).map(publicOfferFromProjection),
      usedIndexShards: [catalogMarketLandingPath(landing.generationId, landing.market)]};
  }
  if (params.market && params.market !== "any" && !isActivePublicCatalogMarket(params.market)) {
    const manifest = await readManifest();
    return { generationId: manifest.generationId, total: 0, page, pageSize, items: [], usedIndexShards: [] };
  }
  const needsProjection = Boolean(params.color || (params.market && params.market !== "any") || params.make || params.model || params.hasPrice
    || params.budgetFrom || params.budgetTo || params.yearFrom || params.yearTo || params.mileageFrom || params.mileageTo
    || params.engineFrom || params.engineTo || params.powerFrom || params.powerTo || params.auctionGrade || params.auctionDateFrom || params.auctionDateTo
    || params.fuel || params.bodyType || params.transmission || params.drive
    || (params.sort && params.sort !== "updatedAt"));

  const requestedMakes = catalogMakeFilterValues(params.make);
  // Related offers query the same brand across six markets concurrently. Share
  // its compact projection instead of downloading every complete market.
  if (requestedMakes.length) {
    const manifest = await readManifest();
    const parts = await mapWithConcurrency(requestedMakes, Math.min(8, requestedMakes.length), async (make) => ({
      make, projection: await readCurrentBrandProjection(make, manifest.generationId).catch(() => ({generationId: "", items: []})),
    }));
    if (parts.every(({ projection }) => projection.generationId === manifest.generationId)) {
      const modelKeys = await projectionModelKeys(params);
      const rows = await filterCatalogProjectionRows(parts.flatMap(({ projection }) => projection.items || []),params,modelKeys);
      if (needsProjection) sortCatalogSearchRows(rows, params);
      else sortCatalogSearchRows(rows,params);
      const total = rows.length;
      const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
      if (pageRows.every(projectionCanRenderCard)) return {
        generationId: manifest.generationId, total, page, pageSize,
        items: pageRows.map(publicOfferFromProjection),
        usedIndexShards: requestedMakes.map(currentBrandProjectionPath),
      };
    }
  }

  const currentProjectionScope = params.market && params.market !== "any" ? String(params.market) : CURRENT_ALL_MARKETS_PROJECTION;
  const [manifest, current] = await Promise.all([
    readManifest(),
    readCurrentSearchProjection(currentProjectionScope),
  ]);
  if (current.generationId === manifest.generationId) {
    const modelKeys = await projectionModelKeys(params);
    const rows = await filterCatalogProjectionRows(current.items || [],params,modelKeys);
    if (needsProjection) sortCatalogSearchRows(rows, params);
    else sortCatalogSearchRows(rows,params);
    const total = rows.length;
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
    if (pageRows.every(projectionCanRenderCard)) {
      return {
        generationId: current.generationId, total, page, pageSize,
        items: pageRows.map(publicOfferFromProjection),
        usedIndexShards: [currentProjectionPath(currentProjectionScope)],
      };
    }
  }

  // Current generations contain a compact per-market projection with every field
  // required by public cards and filters. Prefer that single object over reading a
  // market shard + multiple range shards + offers-by-id + ordering and then the
  // same projection again. The Promise cache above also lets facets + results in
  // the same server render share one immutable generation read.
  const directMarkets = params.market && params.market !== "any" ? [String(params.market)] : MARKETS.filter(legacyAggregateMarketAllowed);
  const directProjectionParts = await mapWithConcurrency(directMarkets, Math.min(7, directMarkets.length || 1), async (market) => ({
    market, projection: await readSearchProjection(manifest.generationId, market),
  }));
  const directProjectionReady = directProjectionParts.every(({ market, projection }) =>
    projection.generationId === manifest.generationId
      && ((projection.items || []).length > 0 || Number(manifest.markets?.[market]?.count || 0) === 0));
  if (directProjectionReady) {
    const modelKeys = await projectionModelKeys(params);
    const rows = directProjectionParts.flatMap(({ projection }) => projection.items || [])
      .filter(projectionCanRenderCard)
      .filter((row) => catalogSearchProjectionMatches(row, params, modelKeys));
    if (needsProjection) {
      sortCatalogSearchRows(rows, params);
    } else {
      rows.sort((a, b) => {
        const af = Date.parse(String(a.sourcePublishedAt || a.firstSeenAt || a.updatedAt || "")) || 0;
        const bf = Date.parse(String(b.sourcePublishedAt || b.firstSeenAt || b.updatedAt || "")) || 0;
        return bf - af || String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      });
    }
    const total = rows.length;
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
    if (pageRows.every(projectionCanRenderCard)) {
      return {
        generationId: manifest.generationId, total, page, pageSize,
        items: pageRows.map(publicOfferFromProjection),
        usedIndexShards: directMarkets.map((market) => `catalog/generations/${manifest.generationId}/indexes/projection/${cleanShard(market)}.json`),
      };
    }
  }

  // Legacy generations may not contain every optional index shard. Use their
  // ordering index only as the candidate list, then apply every requested
  // filter against the projection (or its exact offer-scan fallback) below.
  const ids: Set<string> | null = null;
  const used: string[] = [];
  const byId = await readIndex<{ byId: Record<string, OfferLocation> }>(manifest.generationId, "offers-by-id.json", { byId: {} });
  const order = await readIndex<{ ids: string[] }>(manifest.generationId, "order-updatedAt.json", { ids: Object.keys(byId.byId) });
  const idList = (ids ? order.ids.filter((id) => ids.has(id)) : order.ids).filter(id=>(!omitAnyLegacyAggregate()||!!byId.byId[id]&&legacyAggregateMarketAllowed(byId.byId[id].market))&&!editorialHidden({id,market:byId.byId[id]?.market}));
  let total = idList.length;
  let pageIds = idList.slice((page - 1) * pageSize, page * pageSize);

  if (needsProjection) {
    const allowed = new Set(idList);
    const modelKeys = await projectionModelKeys(params);
    const projectionRows = (await readProjectionRows(manifest, params))
      .filter((row) => allowed.has(row.id) && catalogSearchProjectionMatches(row, params, modelKeys));
    sortCatalogSearchRows(projectionRows, params);
    total = projectionRows.length;
    pageIds = projectionRows.slice((page - 1) * pageSize, page * pageSize).map((row) => row.id);
    const markets = params.market && params.market !== "any" ? [String(params.market)] : MARKETS.filter(legacyAggregateMarketAllowed);
    used.push(...markets.map((market) => `catalog/generations/${manifest.generationId}/indexes/projection/${cleanShard(market)}.json`));
  }

  const projectionMarkets = params.market && params.market !== "any" ? [String(params.market)] : [...new Set(pageIds.map((id) => String(byId.byId[id]?.market || "")).filter(Boolean))];
  if (projectionMarkets.length) {
    const projected = (await mapWithConcurrency(projectionMarkets, Math.min(7, projectionMarkets.length), async (market) => (await readSearchProjection(manifest.generationId, market)).items || [])).flat();
    const projectedById = new Map(projected.filter(projectionCanRenderCard).map((row) => [row.id, row]));
    if (pageIds.length && pageIds.every((id) => projectedById.has(id))) {
      used.push(...projectionMarkets.map((market) => `catalog/generations/${manifest.generationId}/indexes/projection/${cleanShard(market)}.json`));
      return { generationId: manifest.generationId, total, page, pageSize, items: pageIds.map((id) => publicOfferFromProjection(projectedById.get(id)!)), usedIndexShards: [...new Set(used.length ? used : [`catalog/generations/${manifest.generationId}/indexes/order-updatedAt.json`])] };
    }
  }

  const pageSet = new Set(pageIds);
  const chunkKeys = new Map<string, OfferLocation>();
  for (const id of pageIds) { const loc = byId.byId[id]; if (loc) chunkKeys.set(`${loc.market}/${loc.chunk}`, loc); }
  const chunkLocations = [...chunkKeys.values()];
  const readConcurrency = Math.max(1, Math.min(32, Number(process.env.CATALOG_SEARCH_CHUNK_CONCURRENCY || 12)));
  const loaded = (await mapWithConcurrency(chunkLocations, readConcurrency, (loc) => readDataJson<VehicleOffer[]>(storedOfferChunkPath(manifest.generationId, loc.market, loc.chunk), []))).flat();
  let items = loaded.filter((offer) => pageSet.has(offer.id) && isPublicOffer(offer) && publishedOfferCanRenderUnderCurrentPolicy(offer));
  const rank = new Map(pageIds.map((id, index) => [id, index]));
  items.sort((a,b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  return { generationId: manifest.generationId, total, page, pageSize, items: items.map(publicOffer), usedIndexShards: used.length ? used : [`catalog/generations/${manifest.generationId}/indexes/order-updatedAt.json`] };
}

function selectHomepageShowcase(rows: CatalogSearchProjection[], limit: number, now=new Date()) {
 return selectCatalogShowcaseDiversity(rows.filter(row=>projectionCanRenderCardAt(row,now)).sort(compareCatalogDisplayOrder),limit);
}

export async function buildCatalogOverviewFromProjections(generationId: string, projections: CatalogSearchProjection[], options: {now?:Date} = {}) {
  const now=options.now||new Date();
  const visible = projections.filter(row=>projectionCanRenderCardAt(row,now));
  const facets = await facetsFromProjection(generationId, visible, {}, false);
  const markets = Object.fromEntries(MARKETS.map(market => {
    const rows = visible.filter(row => row.market === market);
    catalogSearchProjectionSort(rows, "updatedAt");
    return [market, {sourceTotal: projections.filter(row => row.market === market).length,
      total: rows.length, items: selectHomepageShowcase(rows, 24, now).map(publicOfferFromProjection)}];
  }));
  return {...buildCatalogOverviewPayload(generationId, facets, markets),policyDate:new Date(now.getTime()+7*3600000).toISOString().slice(0,10)};
}

async function readHomeCatalogSnapshotOriginal(perMarket: number, timing: ReturnType<typeof createHomePhaseTiming>) {
  // An independently served market is not an input to the retained markets'
  // overview completeness check, shard recovery or inventory count.
  const markets = MARKETS.filter(legacyAggregateMarketAllowed);
  const manifest = await timing.measure("snapshotManifest",()=>readManifest());
  timing.setGeneration(manifest.generationId);
  const limit = Math.min(12, Math.max(1, Number(perMarket || 6)));
  const overview = await timing.measure("snapshotOverview",()=>readCatalogOverview(manifest.generationId)).catch(() => null);
  if ((overview as any)?.policyDate===new Date(Date.now()+7*3600000).toISOString().slice(0,10) && overview?.generationId === manifest.generationId && markets.every(market => {
    if(market === "japan")return true;
    const count = Number(manifest.markets?.[market]?.count || 0);
    const summary = overview.markets[market];
    return catalogOverviewMarketComplete(summary, count, limit);
  })) {
    const marketCounts = Object.fromEntries(markets.map(market => [market, overview.markets[market].total]));
    return {generationId: manifest.generationId, marketCounts,
      total: Object.values(marketCounts).reduce((sum, count) => sum + count, 0),
      items: markets.flatMap(market => overview.markets[market].items.slice(0, limit)).sort(compareCatalogDisplayOrder)};
  }
  const currentProjection = await timing.measure("snapshotProjection",async()=>{
    if(!omitAnyLegacyAggregate())return readCurrentSearchProjection(CURRENT_ALL_MARKETS_PROJECTION);
    // The retained markets must not await the obsolete all-market alias and
    // every one of its China parts. Reuse their existing readers, one at a
    // time, and keep the same generation check before selecting home cards.
    const projections=await mapWithConcurrency(markets,1,market=>readCurrentSearchProjection(market));
    return {generationId:projections.every(value=>value.generationId===manifest.generationId)?manifest.generationId:"",
      items:projections.flatMap(value=>value.items||[])};
  });
  if (currentProjection.generationId === manifest.generationId) {
    const rawProjectionRows = (currentProjection.items || []).filter(row => legacyAggregateMarketAllowed(row.market));
    // Current read models are replaced independently from the immutable public
    // generation. During that short window a combined projection can have the
    // new generation id while one market shard is still absent. Never publish a
    // false zero on the homepage: use the fast path only when every market that
    // exists in the manifest has at least one renderable projection row.
    const projectionComplete = markets.every((market) =>
      Number(manifest.markets?.[market]?.count || 0) <= 0
        || rawProjectionRows.some((row) => row.market === market));
    if (projectionComplete) {
      const projectionRows = rawProjectionRows.filter(projectionCanRenderCard);
      const marketCounts: Record<string, number> = {};
      const items = markets.flatMap((market) => {
        const rows = projectionRows.filter((row) => row.market === market && projectionCanRenderCard(row));
        marketCounts[market] = rows.length;
        catalogSearchProjectionSort(rows, "updatedAt");
        return selectHomepageShowcase(rows, limit).map(publicOfferFromProjection);
      });
      return {
        generationId: manifest.generationId,
        items:items.sort(compareCatalogDisplayOrder),
        marketCounts,
        total: Object.values(marketCounts).reduce((sum, count) => sum + count, 0),
      };
    }
  }
  const [byId, order, marketShards] = await Promise.all([
    readIndex<{ byId: Record<string, OfferLocation> }>(manifest.generationId, "offers-by-id.json", { byId: {} }),
    readIndex<{ ids: string[] }>(manifest.generationId, "order-updatedAt.json", { ids: [] }),
    mapWithConcurrency(markets, markets.length, async (market) => ({
      market,
      shard: await readIndex<{ ids: string[] }>(manifest.generationId, `market/${cleanShard(market)}.json`, { ids: [] }),
    })),
  ]);

  const marketCounts: Record<string, number> = {};
  // Homepage cards only need the compact card projection. Reading full offer chunks
  // for ~6 cards x 6 markets turned a simple initial render into dozens of object-store
  // reads. Prefer the per-market projection shards and fall back to full chunks only for
  // IDs from an older generation that cannot render a card from projection.
  const projectionShards = await mapWithConcurrency(markets, markets.length, async (market) => ({
    market,
    items: (await readSearchProjection(manifest.generationId, market)).items || [],
  }));
  const projected = projectionShards.flatMap(({ items }) => items);
  const projectedById = new Map(projected.filter(projectionCanRenderCard).map((row) => [row.id, row]));
  const orderRank = new Map((order.ids || []).map((id, index) => [id, index]));
  const selectedIds: string[] = [];
  for (const { market, shard } of marketShards) {
    const allowed = new Set(shard.ids || []);
    const projection = projectionShards.find((entry) => entry.market === market)?.items || [];
    const candidates = projection
      .filter((row) => allowed.has(row.id) && byId.byId[row.id] && projectionCanRenderCard(row))
      .sort((a, b) => Number(orderRank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - Number(orderRank.get(b.id) ?? Number.MAX_SAFE_INTEGER));
    marketCounts[market] = candidates.length;
    const diverse = selectHomepageShowcase(candidates, limit);
    selectedIds.push(...diverse.map((row) => row.id));
    if (diverse.length >= limit) continue;
    const alreadySelected = new Set(diverse.map((row) => row.id));
    for (const id of order.ids || []) {
      if (!allowed.has(id) || !byId.byId[id] || alreadySelected.has(id)) continue;
      selectedIds.push(id);
      alreadySelected.add(id);
      if (alreadySelected.size >= limit) break;
    }
  }
  const missingIds = selectedIds.filter((id) => !projectedById.has(id));

  const fallbackById = new Map<string, VehicleOffer>();
  if (missingIds.length) {
    const chunkLocations = new Map<string, OfferLocation>();
    for (const id of missingIds) {
      const location = byId.byId[id];
      if (location) chunkLocations.set(`${location.market}/${location.chunk}`, location);
    }
    const readConcurrency = Math.max(1, Math.min(32, Number(process.env.CATALOG_SEARCH_CHUNK_CONCURRENCY || 12)));
    const loaded = (await mapWithConcurrency([...chunkLocations.values()], readConcurrency, (location) =>
      readDataJson<VehicleOffer[]>(storedOfferChunkPath(manifest.generationId, location.market, location.chunk), []))).flat();
    for (const offer of loaded.filter((candidate) => isPublicOffer(candidate) && publishedOfferCanRenderUnderCurrentPolicy(candidate))) {
      fallbackById.set(offer.id, offer);
    }
  }

  const items = selectedIds.flatMap((id) => {
    const row = projectedById.get(id);
    if (row) return [publicOfferFromProjection(row)];
    const offer = fallbackById.get(id);
    return offer ? [publicOffer(offer)] : [];
  });

  return {
    generationId: manifest.generationId,
    items,
    marketCounts,
    total: Object.values(marketCounts).reduce((sum, count) => sum + count, 0),
  };
}

function isPrivateHost(hostname: string) { const h = hostname.toLowerCase(); if (["localhost", "0.0.0.0"].includes(h)) return true; if (/^(127\.|10\.|169\.254\.|192\.168\.)/.test(h)) return true; const m = h.match(/^172\.(\d+)\./); if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true; return h === "metadata.google.internal" || h === "169.254.169.254"; }
export function assertSafeImageUrl(rawUrl: string) {
  if(retiredSourceUrl(rawUrl))throw new Error("image_source_withdrawn");
  const parsed = new URL(rawUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("image_url_protocol_blocked");
  if (isPrivateHost(parsed.hostname)) throw new Error("image_url_private_host_blocked");
  if (!ALLOWED_IMAGE_HOSTS.some((re) => re.test(parsed.hostname))) throw new Error("image_url_host_not_allowed");
  if (parsed.hostname.toLowerCase() === "img.classistatic.de"
    && (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password
      || !/^\/api\/v1\/mo-prod\/images\/[^/]+/.test(parsed.pathname))) {
    throw new Error("image_url_path_not_allowed");
  }
  return parsed.toString();
}

async function optimizeCatalogImage(input: Buffer, sourceMimeType: string) {
  if (IMAGE_OPTIMIZATION_DISABLED) return { data: input, mimeType: sourceMimeType, extension: sourceMimeType.includes("png") ? "png" : sourceMimeType.includes("webp") ? "webp" : "jpg", width: undefined, height: undefined };
  try {
    const result = await sharp(input, { failOn: "warning", limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: IMAGE_MAX_WIDTH, height: IMAGE_MAX_HEIGHT, fit: "inside", withoutEnlargement: true })
      .webp({ quality: IMAGE_WEBP_QUALITY, effort: 4, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });
    return { data: result.data, mimeType: "image/webp", extension: "webp", width: result.info.width, height: result.info.height };
  } catch {
    // A malformed but browser-decodable source image must not make the whole
    // market publication fail. Keep the already size-bounded original.
    return { data: input, mimeType: sourceMimeType, extension: sourceMimeType.includes("png") ? "png" : sourceMimeType.includes("webp") ? "webp" : "jpg", width: undefined, height: undefined };
  }
}

export async function cacheImageFromUrl(url: string, market: string, init?: RequestInit): Promise<CatalogImage | null> {
  let safeUrl: string; try { safeUrl = assertSafeImageUrl(url); } catch { return null; }
  // The catalog stores source URLs. Enforce that contract here as well as in
  // gallery wrappers: a legacy adapter must not silently fetch/store binaries.
  // Unconfigured callers also use URLs; an empty environment is not opt-in.
  const mode = String(process.env.CATALOG_IMAGE_STORAGE_MODE || "source_urls_only").trim().toLowerCase();
  if (mode === "source_urls_only") {
    const extension = new URL(safeUrl).pathname.match(/\.(jpe?g|png|webp|avif)$/i)?.[1]?.toLowerCase();
    const mimeType = extension === "jpg" || extension === "jpeg" ? "image/jpeg" : extension ? `image/${extension}` : "";
    return { id: "", url: safeUrl, objectKey: "", checksum: "", size: 0, mimeType };
  }
  // Old maintenance code can explicitly request binary storage. Unknown values
  // must not silently opt into downloads. Active collectors never enable this.
  if (mode !== "binary") return null;
  try {
    const existing = await cachedImageForSource(safeUrl);
    if (existing) return existing;
    return await withImageHostLimit(new URL(safeUrl).hostname.toLowerCase(), async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Number(process.env.CATALOG_IMAGE_TIMEOUT_MS || 12000));
      try {
        let currentUrl = safeUrl; let res: Response | null = null;
        for (let redirects = 0; redirects <= 3; redirects++) {
          res = await fetch(currentUrl, { ...init, signal: controller.signal, redirect: "manual" });
          if (res.status === 403 || res.status === 429) throw new Error(`image_source_rate_limited_${res.status}`);
          if ([301,302,303,307,308].includes(res.status)) { const location = res.headers.get("location"); if (!location || redirects === 3) return null; currentUrl = assertSafeImageUrl(new URL(location, currentUrl).toString()); continue; }
          break;
        }
        if (!res || !res.ok) return null;
        const mimeType = (res.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
        if (!/^image\/(jpeg|png|webp)$/.test(mimeType)) return null;
        const len = Number(res.headers.get("content-length") || 0); if (len > IMAGE_MAX_BYTES) return null;
        const buf = Buffer.from(await res.arrayBuffer()); if (!buf.length || buf.length > IMAGE_MAX_BYTES) return null;
        const optimized = await optimizeCatalogImage(buf, mimeType);
        const checksum = crypto.createHash("sha256").update(optimized.data).digest("hex"); const imageId = checksum.slice(0, 32); const objectKey = `catalog/images/${market}/${checksum}.${optimized.extension}`; const storage = getJsonStorage();
        if (!(await storage.binaryExists?.(objectKey))) {
          try { await storage.putBinary?.(objectKey, optimized.data, optimized.mimeType, { ifNoneMatch: "*" }); }
          catch (error) { if (!(error instanceof StorageConflictError) || !(await storage.binaryExists?.(objectKey))) throw error; }
        }
        const image = { id: imageId, url: publicImageUrl(imageId, objectKey), objectKey, checksum, mimeType: optimized.mimeType, size: optimized.data.length, width: optimized.width, height: optimized.height } satisfies CatalogImage;
        await rememberImageSource(safeUrl, image).catch(() => undefined);
        return image;
      } finally { clearTimeout(timeout); }
    });
  } catch { return null; }
}

/** Bounded lookup for a missing page: compact metadata, then one legacy chunk.
 * No source request, full-catalog scan or access-error-to-sold inference. */
export async function getUnavailableOffer(id: string): Promise<UnavailableOffer | null> {
  const confirmed = confirmedSourceWithdrawalById(id);
  if (confirmed) return publicationWithdrawn(confirmed) ? null : confirmed;
  const manifest = await readManifest();
  const row = manifest?.generationId ? await unavailableReadCache.get(manifest.generationId,id,()=>readIndex<UnavailableOffer[]>(manifest.generationId,"unavailable.json",[])) : null;
  if (row) return publicationWithdrawn(row) ? null : row;
  const previous = await readDataJson<CatalogManifest | null>("catalog/previous-manifest.json", null);
  if (!previous?.generationId || previous.generationId === manifest?.generationId) return null;
  const index = await previousLocationCache.get(previous.generationId,()=>readIndex<{byId: Record<string, OfferLocation>}>(previous.generationId, "offers-by-id.json", {byId:{}}));
  const location = index.byId[id];
  if (!location || location.market === "japan") return null;
  const path=offerPath(previous.generationId, location.market, location.chunk);
  const offers = await previousOfferChunkCache.get(path,()=>readDataJson<VehicleOffer[]>(path, []));
  const offer = offers.find(item => item.id === id);
  return offer ? unavailableOfferRecord(offer) : null;
}

/** Exactly one materialized query identity, using the same model/alias resolver
 * and predicate as catalog search. A changed alias expansion cannot reuse it. */
export async function compilePreparedChinaModelScope(makeValue:unknown,modelValue:unknown) {
 const make=cleanFacet(makeValue),model=cleanFacet(modelValue);
 if(!make||!model||make.length>128||model.length>128||/[,|]/.test(make)||/[,|]/.test(model))return null;
 const params={market:'china',make,model} satisfies CatalogSearchParams;
 const keys=await projectionModelKeys(params);
 const keySha256=crypto.createHash('sha256').update(JSON.stringify(['china-model-scope-v1',
  make.toLocaleLowerCase('ru-RU'),model.toLocaleLowerCase('ru-RU'),[...(keys||[])].sort()])).digest('hex');
 return {keySha256,matches:(row:CatalogSearchProjection)=>projectionCanRenderCard(row)&&catalogSearchProjectionMatches(row,params,keys)};
}
export function preparedChinaModelIndexedPrice(row:CatalogSearchProjection){
 const rub=calculatedCatalogPrice(row);
 if(!Number.isSafeInteger(rub)||rub<=0||row.totalRub!==rub)throw Error('prepared_china_model_price');
 return rub;
}
export function preparedChinaModelPublicItem(row:CatalogSearchProjection,rub:number){
 const item=publicOfferFromProjection(row);
 if(row.totalRub!==rub||catalogOfferVisibleRub(item)!==rub)throw Error('prepared_china_projection_visibility');
 return item;
}

/** Use the existing public filter, ordering and DTO on authenticated prepared
 * rows without reapplying mutable encyclopedia prices or invoking the engine. */
/** Pure cut-scoped compatibility selection. Its authorized caller supplies
 * already prepared rows from one independently verified generation. */
export async function selectPreparedChinaCompatibilityRows(rows:CatalogSearchProjection[],params:CatalogSearchParams) {
 return rows.filter(await compilePreparedChinaCompatibilityPredicate(params));
}
export async function compilePreparedChinaCompatibilityPredicate(params:CatalogSearchParams){
 const modelKeys=await projectionModelKeys(params);
 return (row:CatalogSearchProjection)=>projectionCanRenderCard(row)&&catalogSearchProjectionMatches(row,params,modelKeys);
}
export function orderPreparedChinaCompatibilityRows(rows:CatalogSearchProjection[],params:CatalogSearchParams) {
 sortCatalogSearchRows(rows,params);
}
export function facetsForPreparedChinaCompatibilityRows(generationId:string,rows:CatalogFacetProjection[],params:CatalogSearchParams) {
 const hasFilters=Object.entries(params).some(([key,value])=>!['market','city','page','pageSize','sort'].includes(key)&&value!==undefined&&value!=='');
 if(hasFilters)return preparedFacetsFromRows(generationId,rows);
 return {generationId,makes:uniqueText(rows.map(row=>row.make)).sort((a,b)=>a.localeCompare(b,'ru')),models:[],
  markets:[...PUBLIC_CATALOG_MARKETS],bodyTypes:uniqueText(rows.map(row=>row.bodyType)).sort(),fuels:uniqueText(rows.map(row=>row.fuel)).sort(),
  transmissions:uniqueText(rows.map(row=>row.transmission)).sort(),drives:uniqueText(rows.map(row=>row.drive)).sort()};
}
export async function projectPreparedChinaFixtureSearch(rows:CatalogSearchProjection[],params:CatalogSearchParams,countOnly:boolean) {
 const modelKeys=await projectionModelKeys(params);
 const matches=rows.filter(row=>projectionCanRenderCard(row)&&catalogSearchProjectionMatches(row,params,modelKeys));
 if(countOnly)return {total:matches.length,items:[],marketCountInfo:{}};
 sortCatalogSearchRows(matches,params);
 const page=Math.max(1,Number(params.page||1)),pageSize=Math.min(48,Math.max(1,Number(params.pageSize||24)));
 const items=matches.slice((page-1)*pageSize,page*pageSize).map(row=>preparedChinaModelPublicItem(row,row.totalRub||0));
 return {total:matches.length,page,pageSize,items,usedIndexShards:[]};
}

async function searchOffersBeforeKorea(params: CatalogSearchParams, internalPageLimit = 48, admissionGroup?: 'related'){
 if(chinaLocalRuntimeConfigured()&&params.market==='china')return (await searchLocalChina({...params,pageSize:Math.min(48,params.pageSize||24)}))!;
 return withChinaAggregateAuthority(params.market,()=>withCatalogEditorial(()=>withCatalogColorFilter(params,()=>searchOffersEditorial(params,internalPageLimit,admissionGroup))));
}

export async function searchOffersWithoutBudgetIndexForTests(params:CatalogSearchParams,internalPageLimit=48){return withCatalogEditorial(()=>searchOffersWithoutBudgetIndexForTestsEditorial(params,internalPageLimit));}

async function countCatalogOffersBeforeKorea(params: CatalogSearchParams){
 if(chinaLocalRuntimeConfigured()&&params.market==='china'){const result=(await searchLocalChina(params,{countOnly:true}))!;return {generationId:result.generationId,total:result.total};}
 return withChinaAggregateAuthority(params.market,()=>withCatalogEditorial(()=>withCatalogColorFilter(params,async()=>{
  const legacy=await countCatalogOffersEditorial(params);
  if(chinaLocalRuntimeConfigured()&&(!params.market||params.market==='any')){const china=(await searchLocalChina({...params,market:'china'},{countOnly:true}))!;return {...legacy,total:legacy.total+china.total,independentChina:true,chinaGenerationId:china.generationId};}
  return legacy;
 })));
}

async function readCatalogFacetsBeforeKorea(params: CatalogSearchParams = {}){
 if(chinaLocalRuntimeConfigured()&&params.market==='china')return (await localChinaFacets(params))!;
 return withChinaAggregateAuthority(params.market,()=>withCatalogEditorial(()=>withCatalogColorFilter(params,async()=>{
  const legacy=await readCatalogFacetsEditorial(params);
  if(!chinaLocalRuntimeConfigured()||params.market&&params.market!=='any')return legacy;
  const china=await localChinaFacets(params).catch(()=>null);
  if(!china)return legacy;
  const merged={...legacy};
  for(const key of ['makes','bodyTypes','fuels','transmissions','drives'] as const)merged[key]=[...new Set([...legacy[key],...china[key]])].sort((a,b)=>a.localeCompare(b,'ru'));
  merged.models=[...new Map([...legacy.models,...china.models].map(row=>[`${row.make}:${row.model}`,row])).values()];
  return merged;
 })));
}

async function readCatalogBrandCountsBeforeKorea(params: CatalogSearchParams = {}){
 if(chinaLocalRuntimeConfigured()&&params.market==='china'){const china=(await localChinaCounts({...params,make:undefined}))!;return {generationId:china.generationId,counts:china.counts,modelCounts:china.modelCounts};}
 return withChinaAggregateAuthority(params.market,()=>withCatalogEditorial(()=>withCatalogColorFilter(params,async()=>{
  const legacy=await readCatalogBrandCountsEditorial(params);
  if(!chinaLocalRuntimeConfigured()||params.market&&params.market!=='any')return legacy;
  const [china,foreignFacets]=await Promise.all([localChinaCounts({...params,make:undefined}),readCatalogFacetsEditorial({...params,make:undefined})]);
  const foreignNames=foreignFacets.models;
  const counts={...legacy.counts},modelCounts={...legacy.modelCounts};
  for(const [make,count] of Object.entries(china!.counts))counts[make]=(counts[make]||0)+Number(count);
  for(const make of Object.keys(china!.counts))modelCounts[make]=new Set([...foreignNames.filter(row=>row.make===make).map(row=>row.model),...china!.models.filter((row:any)=>row.make===make).map((row:any)=>row.model)]).size;
  return {...legacy,counts,modelCounts};
 })));
}

async function readCatalogBrandModelCountsBeforeKorea(make: string){return withChinaAggregateAuthority(undefined,()=>withCatalogEditorial(async()=>{
 const legacy=await readCatalogBrandModelCountsEditorial(make);
 if(!chinaLocalRuntimeConfigured())return legacy;
 const china=(await localChinaCounts({make}))!,models=new Map(legacy.models.map(row=>[row.model.toLocaleLowerCase('ru-RU'),{...row,marketCounts:{...row.marketCounts}}]));
 for(const row of china.models){const key=row.model.toLocaleLowerCase('ru-RU'),old=models.get(key)||{model:row.model,count:0,marketCounts:{}};models.set(key,{...old,count:old.count+row.count,marketCounts:{...old.marketCounts,china:row.count}});}
 return {...legacy,models:[...models.values()].sort((a,b)=>b.count-a.count||a.model.localeCompare(b.model,'ru'))};
 }));}

async function readCatalogDirectoryCountRowsBeforeKorea(){return withChinaAggregateAuthority(undefined,()=>withCatalogEditorial(async()=>{
 const legacy=await readCatalogDirectoryCountRowsEditorial();if(!chinaLocalRuntimeConfigured())return legacy;
 const china=(await localChinaCounts())!,rows=new Map(legacy.map(row=>[`${row.make}:${row.model}`,{...row}]));
 for(const row of china.models){const key=`${row.make}:${row.model}`,old=rows.get(key);rows.set(key,{...row,count:(old?.count||0)+row.count});}
 return [...rows.values()];
 }));}

export async function readCurrentPublicCatalogProjection(){return withChinaAggregateAuthority(undefined,()=>withCatalogEditorial(()=>readCurrentPublicCatalogProjectionEditorial()));}

async function readPublicCatalogMarketCountsBeforeKorea(){return withChinaAggregateAuthority(undefined,()=>withCatalogEditorial(()=>readPublicCatalogMarketCountsEditorial()));}

const editorialSummaryCache=new DetailReadCache<CatalogBrandSummary>({maxEntries:4,maxBytes:8*1024*1024,ttlMs:30_000,concurrency:2});
async function readEditorialBrandSummary(){
 const stored=await readCurrentBrandSummary();
 const summary={...stored,brands:Object.fromEntries(Object.entries(stored.brands).map(([key,brand])=>[key,{...withoutJapanAuctionCounts(brand),models:brand.models.map(withoutJapanAuctionCounts).filter(model=>model.count>0)}]).filter(([,brand])=>(brand as CatalogBrandSummary["brands"][string]).count>0))} as CatalogBrandSummary;
 if(!editorialHasHidden())return summary;
 return editorialSummaryCache.get(`${summary.generationId}:${editorialRevision()}`,async()=>{
  const brands={...summary.brands};
  const makes=[...new Set(editorialEntries().filter(e=>e.status!=='visible').map(e=>e.make))];
  for(const make of makes){
   const part=await readCurrentBrandProjection(make,summary.generationId);
   if(part.generationId!==summary.generationId)return {generationId:'',brands:{}};
   const replacement=buildCatalogBrandSummary(summary.generationId,part.items.filter(row=>!editorialHidden(row)));
   const key=catalogBrandReadModelKey(make);delete brands[key];Object.assign(brands,replacement.brands);
  }
  return {...summary,brands};
 });
}

async function readHomeCatalogSnapshotBeforeKorea(perMarket=6){
 const timing=createHomePhaseTiming();
 return timing.measure("snapshotContext",()=>withChinaAggregateAuthority(undefined,()=>timing.measure("snapshotBody",async()=>{
  const independentChina=omitLegacyChinaAggregate();
  const retainedMarkets=MARKETS.filter(legacyAggregateMarketAllowed);
  const readRetained=()=>withCatalogEditorial(async()=>{
   const snapshot=await timing.measure("snapshotPrepared",()=>readHomeCatalogSnapshotOriginal(perMarket,timing));
   const marketCounts={...snapshot.marketCounts};
   const unavailableMarkets:CatalogMarket[]=[];
   const prepared=await mapWithConcurrency(retainedMarkets,2,async market=>{
    let items=snapshot.items.filter(item=>item.market===market);
    try{
     // A failed refresh may retain only cards already confirmed visible by the
     // captured editorial state. Its full count remains unknown, not zero.
     items=items.filter(item=>!editorialHidden(item)).map(item=>applyCatalogEditorial(item));
     if(editorialHasHidden(market)&&!homeSnapshotMarketIsEmpty(snapshot,market)){
      const result=await timing.measure(`snapshotEditorial:${market}`,()=>searchOffers({market,pageSize:Math.min(12,Math.max(1,perMarket)),sort:'updatedAt'}));
      marketCounts[market]=result.total;
      return result.items;
     }
     return items;
    }catch(error){
     if(!independentChina)throw error;
     unavailableMarkets.push(market);delete marketCounts[market];
     // If editorial application itself failed no card from this market has
     // been confirmed. A search failure can keep the already filtered sample.
     try{return items.filter(item=>!editorialHidden(item)).map(item=>applyCatalogEditorial(item));}catch{return [];}
    }
   });
   return {...snapshot,items:prepared.flat(),marketCounts,unavailableMarkets,
    countIncomplete:unavailableMarkets.length>0};
  });
  if(!independentChina){
   const snapshot=await readRetained();
   return {...snapshot,items:snapshot.items.sort(compareCatalogDisplayOrder),
    total:Object.values(snapshot.marketCounts).reduce((a,b)=>a+b,0),independentChina:false};
  }
  // The native cut needs none of the mutable retained-market inputs. Start it
  // independently and catch only the failed branch; never substitute old China.
  const [retained,fresh]=await Promise.all([
   readRetained().catch(()=>null),
   timing.measure("snapshotEditorial:china",()=>import('./prepared-china-http-fixture')
    .then(m=>m.readPreparedChinaHomeCards(Math.min(12,Math.max(1,perMarket))))).catch(()=>null),
  ]);
  const marketCounts:Record<string,number>={...retained?.marketCounts};
  const unavailableMarkets:CatalogMarket[]=retained?[...retained.unavailableMarkets]:[...retainedMarkets];
  const items=retained?[...retained.items]:[];
  if(fresh){marketCounts.china=fresh.total;items.push(...fresh.items);}
  else unavailableMarkets.push('china');
  return {generationId:retained?.generationId??fresh?.generationId??'unavailable',
   items:items.sort(compareCatalogDisplayOrder),marketCounts,
   total:Object.values(marketCounts).reduce((a,b)=>a+b,0),independentChina:true,
   countIncomplete:unavailableMarkets.length>0,unavailableMarkets};
})));}

export async function getOffer(id:string){return withCatalogEditorial(async()=>{const offer=await getOfferWithoutEditorial(id);return offer&&!editorialHidden(offer)?applyCatalogEditorial(offer):null;});}

async function withIndependentKoreaOffer(id:string,legacy:()=>Promise<VehicleOffer|null>) {
 if(!koreaLocalRuntimeConfigured())return legacy();
 const local=await readLocalKoreaOffer(id).catch(()=>null);
 if(local?.offer)return local.offer;
 const previous=await legacy();
 return previous?.market==='korea'?null:previous;
}
/** An explicit save must use the accepted local China source and its marker.
 * A missing or unavailable current row cannot be revived from old REG shards. */
async function withCurrentLocalChinaOffer(id:string,legacy:()=>Promise<VehicleOffer|null>) {
 if(!chinaLocalRuntimeConfigured())return legacy();
 const local=await readLocalChinaOffer(id).catch(()=>null);
 if(local?.offer)return local.offer;
 const previous=await legacy();
 return previous?.market==='china'?null:previous;
}
async function withIndependentEuropeOffer(id:string,legacy:()=>Promise<VehicleOffer|null>) {
 if(!europeLocalRuntimeConfigured())return legacy();
 const local=await readLocalEuropeOffer(id).catch(()=>null);
 if(local?.offer)return local.offer;
 const previous=await legacy();
 return previous?.market==='europe'?null:previous;
}
async function withIndependentUaeOffer(id:string,legacy:()=>Promise<VehicleOffer|null>) {
 if(!uaeLocalRuntimeConfigured())return legacy();
 const local=await readLocalUaeOffer(id).catch(()=>null);
 if(local?.offer)return local.offer;
 const previous=await legacy();
 return previous?.market==='uae'?null:previous;
}
async function withIndependentGeorgiaOffer(id:string,legacy:()=>Promise<VehicleOffer|null>) {
 if(!georgiaLocalRuntimeConfigured())return legacy();
 const local=await readLocalGeorgiaOffer(id).catch(()=>null);
 if(local?.offer)return local.offer;
 const previous=await legacy();
 return previous?.market==='georgia'?null:previous;
}
export async function getOfferWithoutEditorial(id:string){return withIndependentEuropeOffer(id,()=>withIndependentGeorgiaOffer(id,()=>withIndependentUaeOffer(id,()=>withIndependentKoreaOffer(id,()=>getOfferWithoutEditorialLegacy(id)))));}
export async function getOfferFromCurrentShard(id:string){return withIndependentEuropeOffer(id,()=>withIndependentGeorgiaOffer(id,()=>withIndependentUaeOffer(id,()=>withIndependentKoreaOffer(id,()=>withCurrentLocalChinaOffer(id,()=>getOfferFromCurrentShardLegacy(id))))));}
export async function getOfferFromCurrentProjection(id:string){return withIndependentEuropeOffer(id,()=>withIndependentGeorgiaOffer(id,()=>withIndependentUaeOffer(id,()=>withIndependentKoreaOffer(id,()=>getOfferFromCurrentProjectionLegacy(id)))));}

const includesIndependentKorea=(market?:string)=>koreaLocalRuntimeConfigured()&&(!market||market==='any'||market.split('|').includes('korea'));
function mergePreparedKoreaFacets(legacy:CatalogFacets,korea:CatalogFacets):CatalogFacets {
 const merged={...legacy};
 for(const key of ['makes','bodyTypes','fuels','transmissions','drives'] as const)merged[key]=[...new Set([...legacy[key],...korea[key]])].sort((a,b)=>a.localeCompare(b,'ru'));
 merged.models=[...new Map([...legacy.models,...korea.models].map(row=>[`${row.make}:${row.model}`,row])).values()];
 return merged;
}
async function readCatalogModelNamesBeforeUae(make='',market=''){
 if(!includesIndependentKorea(market))return readCatalogModelNamesBeforeKorea(make,market);
 if(market==='korea')return (await localKoreaFacets({make,market:'korea'}))!.models;
 const [legacy,korea]=await Promise.all([readCatalogModelNamesBeforeKorea(make,market),localKoreaFacets({make,market:'korea'}).catch(()=>null)]);
 return [...new Map([...legacy,...(korea?.models||[])].map(row=>[`${row.make}:${row.model}`,row])).values()];
}
async function readCatalogNavigationFacetsBeforeUae(market=''):Promise<CatalogFacets>{
 if(!includesIndependentKorea(market))return readCatalogNavigationFacetsBeforeKorea(market);
 if(market==='korea')return (await localKoreaFacets({market:'korea'}))!;
 return readCatalogFacets({market});
}
async function searchOffersBeforeUae(params:CatalogSearchParams,internalPageLimit=48,admissionGroup?:'related'){
 if(!includesIndependentKorea(params.market))return searchOffersBeforeKorea(params,internalPageLimit,admissionGroup);
 if(params.market==='korea')return (await searchLocalKorea(params))!;
 return withPinnedKoreaGeneration(async()=>{
  const page=Math.max(1,Number(params.page)||1),pageSize=Math.max(1,Math.min(48,Number(params.pageSize)||24));
  if(!Number.isSafeInteger(page)||!Number.isSafeInteger(page*pageSize))throw Error('korea_aggregate_page');
  // Bounded sorted cursors preserve the caller's page without loading either
  // entire market. Default ordering interleaves the two canonical sequences.
  const foreignMarket=params.market&&params.market!=='any'?params.market.split('|').filter(m=>m!=='korea').join('|'):undefined;
  const loads=[
   (page:number)=>searchOffersBeforeKorea({...params,market:foreignMarket,page,pageSize:48},48,admissionGroup),
   (page:number)=>searchLocalKorea({...params,market:'korea',page,pageSize:48}).then(value=>value!),
  ];
  const parts=await Promise.all(loads.map(load=>load(1)));
  const cursors=parts.map((part,index)=>({part,index,page:1,offset:0,generation:part.generationId}));
  const output:any[]=[],end=page*pageSize,start=end-pageSize;
  const compare=catalogSearchProjectionComparator(params.sort,params.city),sorted=Boolean(parseCatalogSort(params.sort)?.length);
  let seen=0,turn=0;
  while(seen<end){
   for(const cursor of cursors)if(cursor.offset>=cursor.part.items.length&&cursor.page*48<cursor.part.total){
    cursor.part=await loads[cursor.index](++cursor.page);
    if(cursor.part.generationId!==cursor.generation)throw Error('catalog_aggregate_generation_changed');
    cursor.offset=0;
   }
   const ready=cursors.filter(cursor=>cursor.offset<cursor.part.items.length);if(!ready.length)break;
   const selected=ready.length===1?ready[0]:sorted
    ?compare(ready[0].part.items[ready[0].offset] as any,ready[1].part.items[ready[1].offset] as any)<=0?ready[0]:ready[1]
    :ready.find(cursor=>cursor.index===turn++%2)||ready[0];
   const item=selected.part.items[selected.offset++];if(seen++>=start)output.push(item);
  }
  return {...parts[0],items:output,total:parts.reduce((sum,part)=>sum+part.total,0),page,pageSize,
   independentKorea:true,koreaGenerationId:parts[1].generationId};
 }).catch(async()=>{const legacy=await searchOffersBeforeKorea(params,internalPageLimit,admissionGroup);return {...legacy,independentKorea:true,countIncomplete:true};});
}
async function countCatalogOffersBeforeUae(params:CatalogSearchParams){
 if(!includesIndependentKorea(params.market))return countCatalogOffersBeforeKorea(params);
 if(params.market==='korea'){const result=(await searchLocalKorea(params,{countOnly:true}))!;return {generationId:result.generationId,total:result.total};}
 const [legacy,korea]=await Promise.all([countCatalogOffersBeforeKorea(params),searchLocalKorea({...params,market:'korea'},{countOnly:true}).catch(()=>null)]);
 return {...legacy,total:legacy.total+(korea?.total||0),independentKorea:true,koreaGenerationId:korea?.generationId,countIncomplete:!korea};
}
async function readCatalogFacetsBeforeUae(params:CatalogSearchParams={}){
 if(!includesIndependentKorea(params.market))return readCatalogFacetsBeforeKorea(params);
 if(params.market==='korea')return (await localKoreaFacets(params))!;
 const [legacy,korea]=await Promise.all([readCatalogFacetsBeforeKorea(params),localKoreaFacets({...params,market:'korea'}).catch(()=>null)]);
 return korea?mergePreparedKoreaFacets(legacy,korea):legacy;
}
async function readCatalogBrandCountsBeforeUae(params:CatalogSearchParams={}){
 if(!includesIndependentKorea(params.market))return readCatalogBrandCountsBeforeKorea(params);
 if(params.market==='korea'){const value=(await localKoreaCounts({...params,make:undefined}))!;return {generationId:value.generationId,counts:value.counts,modelCounts:value.modelCounts};}
 const [legacy,korea,facets]=await Promise.all([readCatalogBrandCountsBeforeKorea(params),localKoreaCounts({...params,market:'korea',make:undefined}).catch(()=>null),readCatalogFacetsBeforeKorea({...params,make:undefined})]);
 if(!korea)return legacy;
 const counts={...legacy.counts},modelCounts={...legacy.modelCounts};
 for(const [make,count] of Object.entries(korea.counts)){
  counts[make]=(counts[make]||0)+Number(count);
  modelCounts[make]=new Set([...facets.models.filter(row=>row.make===make).map(row=>row.model),...korea.models.filter((row:any)=>row.make===make).map((row:any)=>row.model)]).size;
 }
 return {...legacy,counts,modelCounts};
}
async function readCatalogBrandModelCountsBeforeUae(make:string){
 const legacy=await readCatalogBrandModelCountsBeforeKorea(make);if(!koreaLocalRuntimeConfigured())return legacy;
 const korea=await localKoreaCounts({make}).catch(()=>null);if(!korea)return legacy;
 const rows=new Map(legacy.models.map(row=>[row.model.toLocaleLowerCase('ru-RU'),{...row,marketCounts:{...row.marketCounts}}]));
 for(const row of korea.models){const key=row.model.toLocaleLowerCase('ru-RU'),old=rows.get(key)||{model:row.model,count:0,marketCounts:{}};rows.set(key,{...old,count:old.count+row.count,marketCounts:{...old.marketCounts,korea:row.count}});}
 return {...legacy,models:[...rows.values()].sort((a,b)=>b.count-a.count||a.model.localeCompare(b.model,'ru'))};
}
async function readCatalogDirectoryCountRowsBeforeUae(){
 const legacy=await readCatalogDirectoryCountRowsBeforeKorea();if(!koreaLocalRuntimeConfigured())return legacy;
 const korea=await localKoreaCounts().catch(()=>null);if(!korea)return legacy;
 const rows=new Map(legacy.map(row=>[`${row.make}:${row.model}`,{...row}]));
 for(const row of korea.models){const key=`${row.make}:${row.model}`;rows.set(key,{...row,count:(rows.get(key)?.count||0)+row.count});}return [...rows.values()];
}
async function readPublicCatalogMarketCountsBeforeUae(){
 const legacy=await readPublicCatalogMarketCountsBeforeKorea();if(!koreaLocalRuntimeConfigured())return legacy;
 const korea=await searchLocalKorea({market:'korea'},{countOnly:true}).catch(()=>null),markets={...legacy.markets};
 delete markets.korea;if(korea)markets.korea=korea.total;
 return {...legacy,markets,total:Object.values(markets).reduce((sum,count)=>sum+count,0),countIncomplete:legacy.countIncomplete||!korea};
}
async function readHomeCatalogSnapshotBeforeUae(perMarket=6){
 if(!koreaLocalRuntimeConfigured())return readHomeCatalogSnapshotBeforeKorea(perMarket);
 const [legacy,korea]=await Promise.all([readHomeCatalogSnapshotBeforeKorea(perMarket).catch(()=>null),searchLocalKorea({market:'korea',pageSize:Math.min(12,Math.max(1,perMarket))}).catch(()=>null)]);
 const marketCounts:Record<string,number>={...legacy?.marketCounts};delete marketCounts.korea;
 const items=(legacy?.items||[]).filter(item=>item.market!=='korea');if(korea){marketCounts.korea=korea.total;items.push(...korea.items);}
 const unavailableMarkets=[...new Set([...(legacy?.unavailableMarkets||(!legacy?MARKETS.filter(m=>m!=='korea'):[])),...(!korea?['korea']:[])])];
 return {...legacy,generationId:legacy?.generationId||korea?.generationId||'unavailable',marketCounts,items:items.sort(compareCatalogDisplayOrder),total:Object.values(marketCounts).reduce((sum,count)=>sum+count,0),independentKorea:true,countIncomplete:unavailableMarkets.length>0,unavailableMarkets};
}

/** Bounded saved-brand adapter for recommendations from a prepared Korea card.
 * Reads the accepted neighbor's stored projection only; it cannot invoke the
 * ordinary search repricer, supplier, rate reader or market publication. */
export async function readSavedNeighborRecommendationCandidates({market,make,model,city,limit=24}:{market:string;make:string;model:string;city?:string;limit?:number}){
 if(market==='europe'&&europeLocalRuntimeConfigured())return (await searchLocalEurope({market,make,model,city,pageSize:limit}))!;
 if(market==='georgia'&&georgiaLocalRuntimeConfigured())return (await searchLocalGeorgia({market,make,model,city,pageSize:limit}))!;
 if(market==='uae'&&uaeLocalRuntimeConfigured())return (await searchLocalUae({market,make,model,city,pageSize:limit}))!;
 if(['korea','china','japan'].includes(market)||!PUBLIC_CATALOG_MARKETS.includes(market as CatalogMarket))return {items:[] as PublicVehicleOffer[],partial:true};
 const manifest=await readManifest(),part=await readCurrentBrandProjection(make,manifest.generationId);
 if(part.generationId!==manifest.generationId)throw Error('saved_recommendation_generation_changed');
 const normalize=(value:unknown)=>String(value||'').trim().toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
 const requestedCity=normalize(city);
 const rows=part.items.filter(row=>row.market===market&&normalize(row.make)===normalize(make)&&normalize(row.model)===normalize(model))
  .filter(row=>!publicationWithdrawn(row)&&!isConfirmedSourceWithdrawn(row)&&!isReviewedSourceDuplicate(row)&&projectionCanRenderCard(row))
  .filter(row=>!requestedCity||normalize((row as any).deliveryCity||(row.calculationSnapshot as any)?.deliveryQuote?.city)===requestedCity)
  .slice(0,Math.max(1,Math.min(48,limit)));
 const items=rows.map(row=>{
  const {sourceGroup:_group,operational:_private,sourceId:_source,sourceOfferId:_lot,vin:_vin,frameNumber:_frame,...safe}=row as any;
  const image=protectedPhotoUrl(String(row.cardImageUrl||''),row.market);
  return {...safe,status:'active',offerType:'fixed',images:image?[{id:'',url:image,size:0,mimeType:'image/jpeg'}]:[],cardImageUrl:image} as PublicVehicleOffer;
 });
 if((await readManifest()).generationId!==manifest.generationId)throw Error('saved_recommendation_generation_changed');
 return {items,partial:Boolean(requestedCity&&part.items.some(row=>row.market===market&&normalize(row.make)===normalize(make)&&normalize(row.model)===normalize(model))&&!items.length)};
}

const includesIndependentUae=(market?:string)=>uaeLocalRuntimeConfigured()&&(!market||market==='any'||market.split('|').includes('uae'));
function mergePreparedUaeFacets(legacy:CatalogFacets,uae:CatalogFacets):CatalogFacets {
 const merged={...legacy};
 for(const key of ['makes','bodyTypes','fuels','transmissions','drives'] as const)merged[key]=[...new Set([...legacy[key],...uae[key]])].sort((a,b)=>a.localeCompare(b,'ru'));
 merged.models=[...new Map([...legacy.models,...uae.models].map(row=>[`${row.make}:${row.model}`,row])).values()];
 return merged;
}
async function readCatalogModelNamesBeforeGeorgia(make='',market=''){
 if(!includesIndependentUae(market))return readCatalogModelNamesBeforeUae(make,market);
 if(market==='uae')return (await localUaeFacets({make,market:'uae'}))!.models;
 const [legacy,uae]=await Promise.all([readCatalogModelNamesBeforeUae(make,market),localUaeFacets({make,market:'uae'}).catch(()=>null)]);
 return [...new Map([...legacy,...(uae?.models||[])].map(row=>[`${row.make}:${row.model}`,row])).values()];
}
async function readCatalogNavigationFacetsBeforeGeorgia(market=''):Promise<CatalogFacets>{
 if(!includesIndependentUae(market))return readCatalogNavigationFacetsBeforeUae(market);
 if(market==='uae')return (await localUaeFacets({market:'uae'}))!;
 return readCatalogFacets({market});
}
async function searchOffersBeforeGeorgia(params:CatalogSearchParams,internalPageLimit=48,admissionGroup?:'related'){
 if(!includesIndependentUae(params.market))return searchOffersBeforeUae(params,internalPageLimit,admissionGroup);
 if(params.market==='uae')return (await searchLocalUae(params))!;
 return withPinnedUaeGeneration(async()=>{
  const page=Math.max(1,Number(params.page)||1),pageSize=Math.max(1,Math.min(48,Number(params.pageSize)||24));
  if(!Number.isSafeInteger(page)||!Number.isSafeInteger(page*pageSize))throw Error('uae_aggregate_page');
  // Bounded sorted cursors preserve the caller's page without loading either
  // entire market. Default ordering interleaves the two canonical sequences.
  const foreignMarket=params.market&&params.market!=='any'?params.market.split('|').filter(m=>m!=='uae').join('|'):undefined;
  const loads=[
   (page:number)=>searchOffersBeforeUae({...params,market:foreignMarket,page,pageSize:48},48,admissionGroup),
   (page:number)=>searchLocalUae({...params,market:'uae',page,pageSize:48}).then(value=>value!),
  ];
  const parts=await Promise.all(loads.map(load=>load(1)));
  const cursors=parts.map((part,index)=>({part,index,page:1,offset:0,generation:part.generationId}));
  const output:any[]=[],end=page*pageSize,start=end-pageSize;
  const compare=catalogSearchProjectionComparator(params.sort,params.city),sorted=Boolean(parseCatalogSort(params.sort)?.length);
  let seen=0,turn=0;
  while(seen<end){
   for(const cursor of cursors)if(cursor.offset>=cursor.part.items.length&&cursor.page*48<cursor.part.total){
    cursor.part=await loads[cursor.index](++cursor.page);
    if(cursor.part.generationId!==cursor.generation)throw Error('catalog_aggregate_generation_changed');
    cursor.offset=0;
   }
   const ready=cursors.filter(cursor=>cursor.offset<cursor.part.items.length);if(!ready.length)break;
   const selected=ready.length===1?ready[0]:sorted
    ?compare(ready[0].part.items[ready[0].offset] as any,ready[1].part.items[ready[1].offset] as any)<=0?ready[0]:ready[1]
    :ready.find(cursor=>cursor.index===turn++%2)||ready[0];
   const item=selected.part.items[selected.offset++];if(seen++>=start)output.push(item);
  }
  return {...parts[0],items:output,total:parts.reduce((sum,part)=>sum+part.total,0),page,pageSize,
   independentUae:true,uaeGenerationId:parts[1].generationId};
 }).catch(async()=>{const legacy=await searchOffersBeforeUae(params,internalPageLimit,admissionGroup);return {...legacy,independentUae:true,countIncomplete:true};});
}
async function countCatalogOffersBeforeGeorgia(params:CatalogSearchParams){
 if(!includesIndependentUae(params.market))return countCatalogOffersBeforeUae(params);
 if(params.market==='uae'){const result=(await searchLocalUae(params,{countOnly:true}))!;return {generationId:result.generationId,total:result.total};}
 const [legacy,uae]=await Promise.all([countCatalogOffersBeforeUae(params),searchLocalUae({...params,market:'uae'},{countOnly:true}).catch(()=>null)]);
 return {...legacy,total:legacy.total+(uae?.total||0),independentUae:true,uaeGenerationId:uae?.generationId,countIncomplete:('countIncomplete' in legacy&&legacy.countIncomplete)||!uae};
}
async function readCatalogFacetsBeforeGeorgia(params:CatalogSearchParams={}){
 if(!includesIndependentUae(params.market))return readCatalogFacetsBeforeUae(params);
 if(params.market==='uae')return (await localUaeFacets(params))!;
 const [legacy,uae]=await Promise.all([readCatalogFacetsBeforeUae(params),localUaeFacets({...params,market:'uae'}).catch(()=>null)]);
 return uae?mergePreparedUaeFacets(legacy,uae):legacy;
}
async function readCatalogBrandCountsBeforeGeorgia(params:CatalogSearchParams={}){
 if(!includesIndependentUae(params.market))return readCatalogBrandCountsBeforeUae(params);
 if(params.market==='uae'){const value=(await localUaeCounts({...params,make:undefined}))!;return {generationId:value.generationId,counts:value.counts,modelCounts:value.modelCounts};}
 const [legacy,uae,facets]=await Promise.all([readCatalogBrandCountsBeforeUae(params),localUaeCounts({...params,market:'uae',make:undefined}).catch(()=>null),readCatalogFacetsBeforeUae({...params,make:undefined})]);
 if(!uae)return legacy;
 const counts={...legacy.counts},modelCounts={...legacy.modelCounts};
 for(const [make,count] of Object.entries(uae.counts)){
  counts[make]=(counts[make]||0)+Number(count);
  modelCounts[make]=new Set([...facets.models.filter(row=>row.make===make).map(row=>row.model),...uae.models.filter((row:any)=>row.make===make).map((row:any)=>row.model)]).size;
 }
 return {...legacy,counts,modelCounts};
}
async function readCatalogBrandModelCountsBeforeGeorgia(make:string){
 const legacy=await readCatalogBrandModelCountsBeforeUae(make);if(!uaeLocalRuntimeConfigured())return legacy;
 const uae=await localUaeCounts({make}).catch(()=>null);if(!uae)return legacy;
 const rows=new Map(legacy.models.map(row=>[row.model.toLocaleLowerCase('ru-RU'),{...row,marketCounts:{...row.marketCounts}}]));
 for(const row of uae.models){const key=row.model.toLocaleLowerCase('ru-RU'),old=rows.get(key)||{model:row.model,count:0,marketCounts:{}};rows.set(key,{...old,count:old.count+row.count,marketCounts:{...old.marketCounts,uae:row.count}});}
 return {...legacy,models:[...rows.values()].sort((a,b)=>b.count-a.count||a.model.localeCompare(b.model,'ru'))};
}
async function readCatalogDirectoryCountRowsBeforeGeorgia(){
 const legacy=await readCatalogDirectoryCountRowsBeforeUae();if(!uaeLocalRuntimeConfigured())return legacy;
 const uae=await localUaeCounts().catch(()=>null);if(!uae)return legacy;
 const rows=new Map(legacy.map(row=>[`${row.make}:${row.model}`,{...row}]));
 for(const row of uae.models){const key=`${row.make}:${row.model}`;rows.set(key,{...row,count:(rows.get(key)?.count||0)+row.count});}return [...rows.values()];
}
async function readPublicCatalogMarketCountsBeforeGeorgia(){
 const legacy=await readPublicCatalogMarketCountsBeforeUae();if(!uaeLocalRuntimeConfigured())return legacy;
 const uae=await searchLocalUae({market:'uae'},{countOnly:true}).catch(()=>null),markets={...legacy.markets};
 delete markets.uae;if(uae)markets.uae=uae.total;
 return {...legacy,markets,total:Object.values(markets).reduce((sum,count)=>sum+count,0),countIncomplete:legacy.countIncomplete||!uae};
}
async function readHomeCatalogSnapshotBeforeGeorgia(perMarket=6){
 if(!uaeLocalRuntimeConfigured())return readHomeCatalogSnapshotBeforeUae(perMarket);
 const [legacy,uae]=await Promise.all([readHomeCatalogSnapshotBeforeUae(perMarket).catch(()=>null),searchLocalUae({market:'uae',pageSize:Math.min(12,Math.max(1,perMarket))}).catch(()=>null)]);
 const marketCounts:Record<string,number>={...legacy?.marketCounts};delete marketCounts.uae;
 const items=(legacy?.items||[]).filter(item=>item.market!=='uae');if(uae){marketCounts.uae=uae.total;items.push(...uae.items);}
 const unavailableMarkets=[...new Set([...(legacy?.unavailableMarkets||(!legacy?MARKETS.filter(m=>m!=='uae'):[])),...(!uae?['uae']:[])])];
 return {...legacy,generationId:legacy?.generationId||uae?.generationId||'unavailable',marketCounts,items:items.sort(compareCatalogDisplayOrder),total:Object.values(marketCounts).reduce((sum,count)=>sum+count,0),independentUae:true,countIncomplete:unavailableMarkets.length>0,unavailableMarkets};
}

const includesIndependentGeorgia=(market?:string)=>georgiaLocalRuntimeConfigured()&&(!market||market==='any'||market.split('|').includes('georgia'));
function mergePreparedGeorgiaFacets(legacy:CatalogFacets,georgia:CatalogFacets):CatalogFacets {
 const merged={...legacy};
 for(const key of ['makes','bodyTypes','fuels','transmissions','drives'] as const)merged[key]=[...new Set([...legacy[key],...georgia[key]])].sort((a,b)=>a.localeCompare(b,'ru'));
 merged.models=[...new Map([...legacy.models,...georgia.models].map(row=>[`${row.make}:${row.model}`,row])).values()];
 return merged;
}
async function readCatalogModelNamesBeforeEurope(make='',market=''){
 if(!includesIndependentGeorgia(market))return readCatalogModelNamesBeforeGeorgia(make,market);
 if(market==='georgia')return (await localGeorgiaFacets({make,market:'georgia'}))!.models;
 const [legacy,georgia]=await Promise.all([readCatalogModelNamesBeforeGeorgia(make,market),localGeorgiaFacets({make,market:'georgia'}).catch(()=>null)]);
 return [...new Map([...legacy,...(georgia?.models||[])].map(row=>[`${row.make}:${row.model}`,row])).values()];
}
async function readCatalogNavigationFacetsBeforeEurope(market=''):Promise<CatalogFacets>{
 if(!includesIndependentGeorgia(market))return readCatalogNavigationFacetsBeforeGeorgia(market);
 if(market==='georgia')return (await localGeorgiaFacets({market:'georgia'}))!;
 return readCatalogFacets({market});
}
async function searchOffersBeforeEurope(params:CatalogSearchParams,internalPageLimit=48,admissionGroup?:'related'){
 if(!includesIndependentGeorgia(params.market))return searchOffersBeforeGeorgia(params,internalPageLimit,admissionGroup);
 if(params.market==='georgia')return (await searchLocalGeorgia(params))!;
 return withPinnedGeorgiaGeneration(async()=>{
  const page=Math.max(1,Number(params.page)||1),pageSize=Math.max(1,Math.min(48,Number(params.pageSize)||24));
  if(!Number.isSafeInteger(page)||!Number.isSafeInteger(page*pageSize))throw Error('georgia_aggregate_page');
  // Bounded sorted cursors preserve the caller's page without loading either
  // entire market. Default ordering interleaves the two canonical sequences.
  const foreignMarket=params.market&&params.market!=='any'?params.market.split('|').filter(m=>m!=='georgia').join('|'):undefined;
  const loads=[
   (page:number)=>searchOffersBeforeGeorgia({...params,market:foreignMarket,page,pageSize:48},48,admissionGroup),
   (page:number)=>searchLocalGeorgia({...params,market:'georgia',page,pageSize:48}).then(value=>value!),
  ];
  const parts=await Promise.all(loads.map(load=>load(1)));
  const cursors=parts.map((part,index)=>({part,index,page:1,offset:0,generation:part.generationId}));
  const output:any[]=[],end=page*pageSize,start=end-pageSize;
  const compare=catalogSearchProjectionComparator(params.sort,params.city),sorted=Boolean(parseCatalogSort(params.sort)?.length);
  let seen=0,turn=0;
  while(seen<end){
   for(const cursor of cursors)if(cursor.offset>=cursor.part.items.length&&cursor.page*48<cursor.part.total){
    cursor.part=await loads[cursor.index](++cursor.page);
    if(cursor.part.generationId!==cursor.generation)throw Error('catalog_aggregate_generation_changed');
    cursor.offset=0;
   }
   const ready=cursors.filter(cursor=>cursor.offset<cursor.part.items.length);if(!ready.length)break;
   const selected=ready.length===1?ready[0]:sorted
    ?compare(ready[0].part.items[ready[0].offset] as any,ready[1].part.items[ready[1].offset] as any)<=0?ready[0]:ready[1]
    :ready.find(cursor=>cursor.index===turn++%2)||ready[0];
   const item=selected.part.items[selected.offset++];if(seen++>=start)output.push(item);
  }
  return {...parts[0],items:output,total:parts.reduce((sum,part)=>sum+part.total,0),page,pageSize,
   independentGeorgia:true,georgiaGenerationId:parts[1].generationId};
 }).catch(async()=>{const legacy=await searchOffersBeforeGeorgia(params,internalPageLimit,admissionGroup);return {...legacy,independentGeorgia:true,countIncomplete:true};});
}
async function countCatalogOffersBeforeEurope(params:CatalogSearchParams){
 if(!includesIndependentGeorgia(params.market))return countCatalogOffersBeforeGeorgia(params);
 if(params.market==='georgia'){const result=(await searchLocalGeorgia(params,{countOnly:true}))!;return {generationId:result.generationId,total:result.total};}
 const [legacy,georgia]=await Promise.all([countCatalogOffersBeforeGeorgia(params),searchLocalGeorgia({...params,market:'georgia'},{countOnly:true}).catch(()=>null)]);
 return {...legacy,total:legacy.total+(georgia?.total||0),independentGeorgia:true,georgiaGenerationId:georgia?.generationId,countIncomplete:('countIncomplete' in legacy&&legacy.countIncomplete)||!georgia};
}
async function readCatalogFacetsBeforeEurope(params:CatalogSearchParams={}){
 if(!includesIndependentGeorgia(params.market))return readCatalogFacetsBeforeGeorgia(params);
 if(params.market==='georgia')return (await localGeorgiaFacets(params))!;
 const [legacy,georgia]=await Promise.all([readCatalogFacetsBeforeGeorgia(params),localGeorgiaFacets({...params,market:'georgia'}).catch(()=>null)]);
 return georgia?mergePreparedGeorgiaFacets(legacy,georgia):legacy;
}
async function readCatalogBrandCountsBeforeEurope(params:CatalogSearchParams={}){
 if(!includesIndependentGeorgia(params.market))return readCatalogBrandCountsBeforeGeorgia(params);
 if(params.market==='georgia'){const value=(await localGeorgiaCounts({...params,make:undefined}))!;return {generationId:value.generationId,counts:value.counts,modelCounts:value.modelCounts};}
 const [legacy,georgia,facets]=await Promise.all([readCatalogBrandCountsBeforeGeorgia(params),localGeorgiaCounts({...params,market:'georgia',make:undefined}).catch(()=>null),readCatalogFacetsBeforeGeorgia({...params,make:undefined})]);
 if(!georgia)return legacy;
 const counts={...legacy.counts},modelCounts={...legacy.modelCounts};
 for(const [make,count] of Object.entries(georgia.counts)){
  counts[make]=(counts[make]||0)+Number(count);
  modelCounts[make]=new Set([...facets.models.filter(row=>row.make===make).map(row=>row.model),...georgia.models.filter((row:any)=>row.make===make).map((row:any)=>row.model)]).size;
 }
 return {...legacy,counts,modelCounts};
}
async function readCatalogBrandModelCountsBeforeEurope(make:string){
 const legacy=await readCatalogBrandModelCountsBeforeGeorgia(make);if(!georgiaLocalRuntimeConfigured())return legacy;
 const georgia=await localGeorgiaCounts({make}).catch(()=>null);if(!georgia)return legacy;
 const rows=new Map(legacy.models.map(row=>[row.model.toLocaleLowerCase('ru-RU'),{...row,marketCounts:{...row.marketCounts}}]));
 for(const row of georgia.models){const key=row.model.toLocaleLowerCase('ru-RU'),old=rows.get(key)||{model:row.model,count:0,marketCounts:{}};rows.set(key,{...old,count:old.count+row.count,marketCounts:{...old.marketCounts,georgia:row.count}});}
 return {...legacy,models:[...rows.values()].sort((a,b)=>b.count-a.count||a.model.localeCompare(b.model,'ru'))};
}
async function readCatalogDirectoryCountRowsBeforeEurope(){
 const legacy=await readCatalogDirectoryCountRowsBeforeGeorgia();if(!georgiaLocalRuntimeConfigured())return legacy;
 const georgia=await localGeorgiaCounts().catch(()=>null);if(!georgia)return legacy;
 const rows=new Map(legacy.map(row=>[`${row.make}:${row.model}`,{...row}]));
 for(const row of georgia.models){const key=`${row.make}:${row.model}`;rows.set(key,{...row,count:(rows.get(key)?.count||0)+row.count});}return [...rows.values()];
}
async function readPublicCatalogMarketCountsBeforeEurope(){
 const legacy=await readPublicCatalogMarketCountsBeforeGeorgia();if(!georgiaLocalRuntimeConfigured())return legacy;
 const georgia=await searchLocalGeorgia({market:'georgia'},{countOnly:true}).catch(()=>null),markets={...legacy.markets};
 delete markets.georgia;if(georgia)markets.georgia=georgia.total;
 return {...legacy,markets,total:Object.values(markets).reduce((sum,count)=>sum+count,0),countIncomplete:legacy.countIncomplete||!georgia};
}
async function readHomeCatalogSnapshotBeforeEurope(perMarket=6){
 if(!georgiaLocalRuntimeConfigured())return readHomeCatalogSnapshotBeforeGeorgia(perMarket);
 const [legacy,georgia]=await Promise.all([readHomeCatalogSnapshotBeforeGeorgia(perMarket).catch(()=>null),searchLocalGeorgia({market:'georgia',pageSize:Math.min(12,Math.max(1,perMarket))}).catch(()=>null)]);
 const marketCounts:Record<string,number>={...legacy?.marketCounts};delete marketCounts.georgia;
 const items=(legacy?.items||[]).filter(item=>item.market!=='georgia');if(georgia){marketCounts.georgia=georgia.total;items.push(...georgia.items);}
 const unavailableMarkets=[...new Set([...(legacy?.unavailableMarkets||(!legacy?MARKETS.filter(m=>m!=='georgia'):[])),...(!georgia?['georgia']:[])])];
 return {...legacy,generationId:legacy?.generationId||georgia?.generationId||'unavailable',marketCounts,items:items.sort(compareCatalogDisplayOrder),total:Object.values(marketCounts).reduce((sum,count)=>sum+count,0),independentGeorgia:true,countIncomplete:unavailableMarkets.length>0,unavailableMarkets};
}

const includesIndependentEurope=(market?:string)=>europeLocalRuntimeConfigured()&&(!market||market==='any'||market.split('|').includes('europe'));
function mergePreparedEuropeFacets(legacy:CatalogFacets,europe:CatalogFacets):CatalogFacets {
 const merged={...legacy};
 for(const key of ['makes','bodyTypes','fuels','transmissions','drives'] as const)merged[key]=[...new Set([...legacy[key],...europe[key]])].sort((a,b)=>a.localeCompare(b,'ru'));
 merged.models=[...new Map([...legacy.models,...europe.models].map(row=>[`${row.make}:${row.model}`,row])).values()];
 return merged;
}
export async function readCatalogModelNames(make='',market=''){
 if(!includesIndependentEurope(market))return readCatalogModelNamesBeforeEurope(make,market);
 if(market==='europe')return (await localEuropeFacets({make,market:'europe'}))!.models;
 const [legacy,europe]=await Promise.all([readCatalogModelNamesBeforeEurope(make,market),localEuropeFacets({make,market:'europe'}).catch(()=>null)]);
 return [...new Map([...legacy,...(europe?.models||[])].map(row=>[`${row.make}:${row.model}`,row])).values()];
}
export async function readCatalogNavigationFacets(market=''):Promise<CatalogFacets>{
 if(!includesIndependentEurope(market))return readCatalogNavigationFacetsBeforeEurope(market);
 if(market==='europe')return (await localEuropeFacets({market:'europe'}))!;
 return readCatalogFacets({market});
}
export async function searchOffers(params:CatalogSearchParams,internalPageLimit=48,admissionGroup?:'related'){
 if(!includesIndependentEurope(params.market))return searchOffersBeforeEurope(params,internalPageLimit,admissionGroup);
 if(params.market==='europe')return (await searchLocalEurope(params))!;
 return withPinnedEuropeGeneration(async()=>{
  const page=Math.max(1,Number(params.page)||1),pageSize=Math.max(1,Math.min(48,Number(params.pageSize)||24));
  if(!Number.isSafeInteger(page)||!Number.isSafeInteger(page*pageSize))throw Error('europe_aggregate_page');
  // Bounded sorted cursors preserve the caller's page without loading either
  // entire market. Default ordering interleaves the two canonical sequences.
  const foreignMarket=params.market&&params.market!=='any'?params.market.split('|').filter(m=>m!=='europe').join('|'):undefined;
  const loads=[
   (page:number)=>searchOffersBeforeEurope({...params,market:foreignMarket,page,pageSize:48},48,admissionGroup),
   (page:number)=>searchLocalEurope({...params,market:'europe',page,pageSize:48}).then(value=>value!),
  ];
  const parts=await Promise.all(loads.map(load=>load(1)));
  const cursors=parts.map((part,index)=>({part,index,page:1,offset:0,generation:part.generationId}));
  const output:any[]=[],end=page*pageSize,start=end-pageSize;
  const compare=catalogSearchProjectionComparator(params.sort,params.city),sorted=Boolean(parseCatalogSort(params.sort)?.length);
  let seen=0,turn=0;
  while(seen<end){
   for(const cursor of cursors)if(cursor.offset>=cursor.part.items.length&&cursor.page*48<cursor.part.total){
    cursor.part=await loads[cursor.index](++cursor.page);
    if(cursor.part.generationId!==cursor.generation)throw Error('catalog_aggregate_generation_changed');
    cursor.offset=0;
   }
   const ready=cursors.filter(cursor=>cursor.offset<cursor.part.items.length);if(!ready.length)break;
   const selected=ready.length===1?ready[0]:sorted
    ?compare(ready[0].part.items[ready[0].offset] as any,ready[1].part.items[ready[1].offset] as any)<=0?ready[0]:ready[1]
    :ready.find(cursor=>cursor.index===turn++%2)||ready[0];
   const item=selected.part.items[selected.offset++];if(seen++>=start)output.push(item);
  }
  return {...parts[0],items:output,total:parts.reduce((sum,part)=>sum+part.total,0),page,pageSize,
   independentEurope:true,europeGenerationId:parts[1].generationId};
 }).catch(async()=>{const legacy=await searchOffersBeforeEurope(params,internalPageLimit,admissionGroup);return {...legacy,independentEurope:true,countIncomplete:true};});
}
export async function countCatalogOffers(params:CatalogSearchParams){
 if(!includesIndependentEurope(params.market))return countCatalogOffersBeforeEurope(params);
 if(params.market==='europe'){const result=(await searchLocalEurope(params,{countOnly:true}))!;return {generationId:result.generationId,total:result.total};}
 const [legacy,europe]=await Promise.all([countCatalogOffersBeforeEurope(params),searchLocalEurope({...params,market:'europe'},{countOnly:true}).catch(()=>null)]);
 return {...legacy,total:legacy.total+(europe?.total||0),independentEurope:true,europeGenerationId:europe?.generationId,countIncomplete:('countIncomplete' in legacy&&legacy.countIncomplete)||!europe};
}
export async function readCatalogFacets(params:CatalogSearchParams={}){
 if(!includesIndependentEurope(params.market))return readCatalogFacetsBeforeEurope(params);
 if(params.market==='europe')return (await localEuropeFacets(params))!;
 const [legacy,europe]=await Promise.all([readCatalogFacetsBeforeEurope(params),localEuropeFacets({...params,market:'europe'}).catch(()=>null)]);
 return europe?mergePreparedEuropeFacets(legacy,europe):legacy;
}
export async function readCatalogBrandCounts(params:CatalogSearchParams={}){
 if(!includesIndependentEurope(params.market))return readCatalogBrandCountsBeforeEurope(params);
 if(params.market==='europe'){const value=(await localEuropeCounts({...params,make:undefined}))!;return {generationId:value.generationId,counts:value.counts,modelCounts:value.modelCounts};}
 const [legacy,europe,facets]=await Promise.all([readCatalogBrandCountsBeforeEurope(params),localEuropeCounts({...params,market:'europe',make:undefined}).catch(()=>null),readCatalogFacetsBeforeEurope({...params,make:undefined})]);
 if(!europe)return legacy;
 const counts={...legacy.counts},modelCounts={...legacy.modelCounts};
 for(const [make,count] of Object.entries(europe.counts)){
  counts[make]=(counts[make]||0)+Number(count);
  modelCounts[make]=new Set([...facets.models.filter(row=>row.make===make).map(row=>row.model),...europe.models.filter((row:any)=>row.make===make).map((row:any)=>row.model)]).size;
 }
 return {...legacy,counts,modelCounts};
}
export async function readCatalogBrandModelCounts(make:string){
 const legacy=await readCatalogBrandModelCountsBeforeEurope(make);if(!europeLocalRuntimeConfigured())return legacy;
 const europe=await localEuropeCounts({make}).catch(()=>null);if(!europe)return legacy;
 const rows=new Map(legacy.models.map(row=>[row.model.toLocaleLowerCase('ru-RU'),{...row,marketCounts:{...row.marketCounts}}]));
 for(const row of europe.models){const key=row.model.toLocaleLowerCase('ru-RU'),old=rows.get(key)||{model:row.model,count:0,marketCounts:{}};rows.set(key,{...old,count:old.count+row.count,marketCounts:{...old.marketCounts,europe:row.count}});}
 return {...legacy,models:[...rows.values()].sort((a,b)=>b.count-a.count||a.model.localeCompare(b.model,'ru'))};
}
export async function readCatalogDirectoryCountRows(){
 const legacy=await readCatalogDirectoryCountRowsBeforeEurope();if(!europeLocalRuntimeConfigured())return legacy;
 const europe=await localEuropeCounts().catch(()=>null);if(!europe)return legacy;
 const rows=new Map(legacy.map(row=>[`${row.make}:${row.model}`,{...row}]));
 for(const row of europe.models){const key=`${row.make}:${row.model}`;rows.set(key,{...row,count:(rows.get(key)?.count||0)+row.count});}return [...rows.values()];
}
export async function readPublicCatalogMarketCounts(){
 const legacy=await readPublicCatalogMarketCountsBeforeEurope();if(!europeLocalRuntimeConfigured())return legacy;
 const europe=await searchLocalEurope({market:'europe'},{countOnly:true}).catch(()=>null),markets={...legacy.markets};
 delete markets.europe;if(europe)markets.europe=europe.total;
 return {...legacy,markets,total:Object.values(markets).reduce((sum,count)=>sum+count,0),countIncomplete:legacy.countIncomplete||!europe};
}
export async function readHomeCatalogSnapshot(perMarket=6){
 if(!europeLocalRuntimeConfigured())return readHomeCatalogSnapshotBeforeEurope(perMarket);
 const [legacy,europe]=await Promise.all([readHomeCatalogSnapshotBeforeEurope(perMarket).catch(()=>null),searchLocalEurope({market:'europe',pageSize:Math.min(12,Math.max(1,perMarket))}).catch(()=>null)]);
 const marketCounts:Record<string,number>={...legacy?.marketCounts};delete marketCounts.europe;
 const items=(legacy?.items||[]).filter(item=>item.market!=='europe');if(europe){marketCounts.europe=europe.total;items.push(...europe.items);}
 const unavailableMarkets=[...new Set([...(legacy?.unavailableMarkets||(!legacy?MARKETS.filter(m=>m!=='europe'):[])),...(!europe?['europe']:[])])];
 return {...legacy,generationId:legacy?.generationId||europe?.generationId||'unavailable',marketCounts,items:items.sort(compareCatalogDisplayOrder),total:Object.values(marketCounts).reduce((sum,count)=>sum+count,0),independentEurope:true,countIncomplete:unavailableMarkets.length>0,unavailableMarkets};
}
