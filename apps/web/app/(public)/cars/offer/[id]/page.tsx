import {convertToRub} from '@/lib/catalog/rates';
import {aleadoDetail as readLotForEstimate} from '@/lib/catalog/aleado-local';
import {aleadoReportedVolume} from '@/lib/catalog/aleado-volume-draft';
import {japanSupplierPreviewPower} from '@/lib/catalog/japan-source-power';
import {auctionEstimate} from '@/lib/catalog/aleado-comparables';
import {georgiaAdvertisedVolume,georgiaAdvertisedFuel} from '@/lib/catalog/georgia-advertised-volume';
import {getPreparedManagementCalculation} from '@/lib/catalog/prepared-management-calculation';
import {upcomingAleado,aleadoIdentity} from '@/lib/catalog/aleado-identity';
import {readPreparedEditorialIndex,matchingDetailEditorial,editorialCalculationOffer} from '@/lib/catalog/prepared-editorial-detail';
import {preparedEuropeDetailPresentation} from '@/lib/catalog/prepared-europe-detail-city';
import {isPriceOnRequestMobiledeOffer} from '@/lib/catalog/mobilede-owner-policy';
import { offerStructuredData, preparedGreenStructuredData, preparedGeorgiaStructuredData, safeJsonLd, verifiedPreparedGreenDetail, verifiedPreparedGeorgiaDetail } from '@/lib/catalog/offer-structured-data';
import { greenLocalRuntimeConfigured } from '@/lib/catalog/green-local-reader';
import { georgiaLocalRuntimeConfigured } from '@/lib/catalog/georgia-local-reader';
import {georgiaPreparedInitialScenario,preparedGeorgiaDetailPresentation} from '@/lib/catalog/georgia-detail-presentation';
import {greenPreparedInitialScenario,preparedGreenDetailPresentation} from '@/lib/catalog/green-detail-presentation';
import { preparedUaeDetailPresentation } from "@/lib/catalog/prepared-uae-detail-city";
import {retiredAjesOffer} from '@/lib/catalog/ajes-access-policy';
import {koreaHistoryIdentity} from './history-identity';
import {isGreenCornerOffer} from "@/lib/catalog/green-corner-contract";
import {DeferredOfferRecommendations} from "@/components/catalog/DeferredOfferRecommendations";
import {isPriceOnRequestDubicarsOffer} from "@/lib/catalog/dubicars-owner-policy";
import {isRetroOffer} from "@/lib/catalog/retro-offer";
import {OfferLeadForm} from "@/components/catalog/OfferLeadForm";
import {SupplierUnavailableOffer} from '@/components/catalog/SupplierUnavailableOffer';
import {readOfferDetailForPage} from '@/lib/catalog/offer-page-data';
import {missingElectrifiedSpecifications} from '@/lib/autobot/missing-specifications';
import {ajesPowerEstimateHp} from '@/lib/catalog/ajes-power-estimate';
import {getOfferFromCurrentShard as getEditorialSourceOffer} from "@/lib/catalog/storage";
import {CatalogEditorialEditor} from "@/components/catalog/CatalogEditorialEditor";
import {canEditCatalog} from "@/lib/catalog/editorial-access";
import {readCatalogEditorial,applyCatalogEditorial,matchingEditorial,withCatalogEditorialSnapshot} from "@/lib/catalog/editorial";
import {commercialParameters} from "@/lib/catalog/commercial-parameters";
import {decodeShareDraft} from '@/lib/catalog/offer-share';
import {SpecTile,type SpecItem} from "@/components/catalog/OfferSpecTile";
import {offerPrecedentParameterDraft as offerParameterDraft} from '@/lib/catalog/power30-precedent';
import {sharedOfferScenario} from '@/lib/catalog/shared-offer-scenario';
import {resolveOfferDisplay} from '@/lib/catalog/offer-display-data';
export {generateOfferMetadata as generateMetadata} from '@/lib/catalog/offer-metadata';
import {SpecialOfferPage} from "@/components/dealers/SpecialOfferPage";
import {parseSpecialId} from "@/lib/dealers/showcase-model";
import { canCopyOffer } from "@/lib/offer-copy";
import { offerPath, offerCardPath, offerRouteId, offerBrandPath } from "@/lib/catalog/offer-url";
import { permanentRedirect } from "next/navigation";
import { OfferUpdatedStatus } from "@/components/catalog/OfferUpdatedStatus";
import { protectedPhotoUrl } from "@/lib/catalog/photo-proxy-policy";
import { readCrmUsers } from "@/lib/crm-users";
import { getCurrentUser, isCrmRole } from "@/lib/auth";
import { getSavedOfferCalculation,getSavedOfferEditForEditor } from "@/lib/catalog/saved-offer-calculation";
import {getPreparedSavedCalculation} from '@/lib/catalog/prepared-saved-calculation';
import {absoluteAvtocenaUrl} from '@/lib/ai-discovery';
import { PageLeadBanner } from "@/components/leads/PublicLeadCaptureV2";
import {restoreProAuctionsPower,proAuctionsReportedVolume,proAuctionsHybridDraft} from "@/lib/catalog/proauctions-source-parameters";
import { businessPaymentPlan } from "../../../../../../../packages/engine/src/calculation/calculateAvtocena";
import { applyActiveBusinessPricing } from "@/lib/catalog/live-business-pricing";
import { customerPriceBreakdown } from "@/lib/catalog/customer-price-breakdown";
import { recyclingPowerInfo, type RecyclingPowerInfo } from "@/lib/catalog/recycling-power";
import { RecyclingFeeHelp } from "@/components/catalog/RecyclingPower";
import { translatedSpecificationGroups } from "@/lib/catalog/specification-translation-storage";
import { enrichOfferWithSourceTableParameters } from "@/lib/catalog/source-table-displacement";
import { expandCustomsBreakdown } from "@/lib/catalog/customs-breakdown";
import { StickyOfferColumn } from "@/components/catalog/StickyOfferColumn";
import { confirmedProductionMonth, confirmedProductionDay } from "@/lib/catalog/production-month";
import { isSellerPricedOffer } from "@/lib/catalog/seller-price-contract";
import { JapanAuctionBadges } from "@/components/catalog/JapanAuctionBadges";
import { SellerPrice } from "@/components/catalog/SellerPrice";
import { SyncedInlineOfferParameters as InlineOfferParameters } from "@/components/catalog/SyncedInlineOfferParameters";
import { OfferSpecificationsDisclosure } from "@/components/catalog/OfferSpecificationsDisclosure";
import { offerSpecificationGroups } from "@/lib/catalog/offer-specification-groups";
import { preparedChinaDetailPresentation } from "@/lib/catalog/prepared-china-detail-city";
import { preparedKoreaDetailPresentation } from "@/lib/catalog/prepared-korea-detail-city";
import { assessJapanExportRestriction } from "@/lib/catalog/japan-export-restriction";
import { japanSanctionsDescription } from "@/lib/catalog/japan-sanctions-display";
import { hasModificationSelection, withoutDeliveredPrice } from "@/lib/catalog/modification-contract";
import { calculateSelectedModification, conditionalModificationRub } from "@/lib/catalog/modification-recovery";
import { type ReactNode } from "react";
import {DealerLink as Link,DealerBrowsingProvider} from "@/components/dealers/DealerBrowsingContext";
import {resolveDealerBrowsingContext} from "@/lib/dealers/resolve-browsing-context";
import { UnavailableOffer } from "@/components/catalog/UnavailableOffer";
import { unavailableOfferRecord } from "@/lib/catalog/offer-availability";
import { money } from "@/lib/avtocena";

import { VehicleResearchLink } from "@/components/catalog/VehicleResearchLink";
import { OfferContactActionsStyles, OfferDesktopActions, OfferMobileActions } from "@/components/catalog/OfferContactActions";
import { PreliminaryPrice } from "@/components/catalog/PreliminaryPrice";
import { AuctionResultPrice, PriceTrend } from "@/components/catalog/PriceTrend";
import { VehicleGallery } from "@/components/catalog/VehicleGallery";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { enrichOfferForDisplay } from "@/lib/catalog/display-enrichment";
import { rankedCatalogImageUrls, catalogAuctionSheetUrls } from "@/lib/catalog/image-quality";
import { isRenderablePublicCatalogOffer } from "@/lib/catalog/offer-quality";
import { getOfferForPage, getOfferDetailRecord } from "@/lib/catalog/offer-page-data";
import { catalogPowerDisplay } from "@/lib/catalog/power-display";
import { publicCatalogPowerHp } from "@/lib/catalog/power-sanity";
import { safePublicPricing } from "@/lib/catalog/safe-public-pricing";
import { catalogOfferVisibleRub } from "@/lib/catalog/public-priority";
import { calculateOfferWithRussiaCustoms, calculateOfferWithUserPowerScenario } from "@/lib/catalog/customs-pricing";
import { readCatalogPowerScenario } from "@/lib/catalog/power-scenario";
import { presentCatalogOffer, detailMileageKm } from "@/lib/catalog/presentation";
import { normalizeVehicleOfferSpecs } from "@/lib/catalog/spec-normalization";
import { getUnavailableOffer, getOfferFromCurrentProjection, getOfferFromCurrentShard, isJapanCatalogOfferId, publicOffer } from "@/lib/catalog/storage";

// Offer inventory changes independently from web deploys. Never persist a
// not-found render for an ID that can become available in a later generation.
export const dynamic = "force-dynamic";
export const revalidate = 0;

function sentence(value: unknown) {
  const text = String(value || "").trim();
  return text ? text.charAt(0).toLocaleUpperCase("ru-RU") + text.slice(1) : "";
}

function knownValue(value: unknown) {
  const normalized = sentence(value);
  if (!normalized || /уточняется|не указан|unknown|неизвест/i.test(normalized)) return "";
  // Never leak unresolved Chinese/Japanese/Korean source text into public specs.
  if (/[가-힣\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(normalized)) return "";
  return normalized;
}

function driveValue(value: unknown) {
  const normalized = knownValue(value);
  if (!normalized) return "";
  return /привод/i.test(normalized) ? normalized : `${normalized} привод`;
}

function safeExternalUrl(value: unknown) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

type BreakdownLine = { note?: string; id?: string; title: string; amountRub: number };
function customerBreakdownTitle(id: string, title: string) {
  if (id === "topavto-commission" || /комиссия\s+topavto/i.test(title)) return "Комиссия Автодилера";
  if (id === "customs") return "Таможенные платежи";
  if (id === "utilization-fee") return "Утилизационный сбор";
  return title;
}

function priceBreakdown(offer: any): BreakdownLine[] {
  const actual = Array.isArray(offer?.calculationSnapshot?.breakdown)
    ? offer.calculationSnapshot.breakdown
      .map((line: any) => {
        const id = String(line?.id || line?.title || "");
        const title = customerBreakdownTitle(id, String(line?.title || "Расход"));
        return { id, title, amountRub: Number(line?.amountRub || 0) };
      })
      .filter((line: BreakdownLine) => line.amountRub !== 0)
    : [];
  if (actual.length) {
    const customs = offer?.calculationSnapshot?.customs || {};
    const knownCustomsRub = Number(customs?.knownCustomsRub || 0);
    const utilizationFeeRub = Number(customs?.utilizationFeeRub || 0);
    const alreadySplit = actual.some((line: BreakdownLine) => line.id === "utilization-fee");
    if (!alreadySplit && knownCustomsRub > 0 && utilizationFeeRub > 0) {
      const combinedIndex = actual.findIndex((line: BreakdownLine) => line.id === "customs");
      const combined = actual[combinedIndex];
      const expectedCombined = knownCustomsRub + utilizationFeeRub;
      if (combined && Math.abs(combined.amountRub - expectedCombined) <= 2) {
        actual.splice(
          combinedIndex,
          1,
          { id: "customs", title: "Таможенные платежи", amountRub: knownCustomsRub },
          { id: "utilization-fee", title: "Утилизационный сбор", amountRub: utilizationFeeRub },
        );
      }
    }
    const breakdown = customerPriceBreakdown(expandCustomsBreakdown(actual,customs), offer.calculationSnapshot?.marketConfig?.securityDepositRub);
    if (customs.ruleVersion === "rf_personal_m1_util_2027") {
      for (const row of breakdown) if (row.id === "utilization-fee") row.title = "Утилизационный сбор · 2027";
    }
    return breakdown;
  }
  const total = Number(offer?.totalRub || 0);
  return total ? [{ id: "total", title: "Стоимость автомобиля", amountRub: total }] : [];
}

function OfferPriceBreakdown({ offer, powerInfo }: { offer: any; powerInfo: RecyclingPowerInfo | null }) {
  const lines = priceBreakdown(offer);
  if (!lines.length) return null;
  const vehicleLine = lines.find((line) => line.id === "car")
    || lines.find((line) => /цена автомобиля|стоимость автомобиля/i.test(line.title))
    || lines[0];
  const detailLines = lines.filter((line) => line !== vehicleLine);
  return <details className="ac-offer-breakdown group min-w-0 rounded-[1.35rem] bg-[var(--ac-surface-2)]">
    <summary className="cursor-pointer list-none p-4 [&::-webkit-details-marker]:hidden">
      <div className="flex items-center justify-between gap-3">
        <h2 className="ac-offer-block-title text-lg font-bold tracking-[-0.02em] text-[var(--ac-text)] md:text-xl">Структура цены</h2>
        <svg className="mr-1 shrink-0 transition-transform group-open:rotate-180" width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M5 7L9 11L13 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div data-price-line={vehicleLine.id} data-price-amount-rub={vehicleLine.amountRub} className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 text-[12px] font-medium md:text-[13px]">
        <span className="ac-offer-breakdown-label ac-cost-label"><span className="shrink-0">Цена автомобиля</span></span>
        <span className="ac-offer-breakdown-value ac-cost-amount">{money(vehicleLine.amountRub)} ₽</span>
      </div>
    </summary>
    {detailLines.length ? <div className="ac-offer-breakdown-lines px-4 pb-3">{detailLines.map((line, index) => <div key={`${line.id || line.title}-${index}`} data-price-line={line.id} data-price-amount-rub={line.amountRub} className="ac-cost-row gap-y-1"><span className="ac-offer-breakdown-label ac-cost-label"><span className="min-w-0 leading-snug">{line.title}</span></span><span className="ac-offer-breakdown-value ac-cost-amount">{money(line.amountRub)} ₽</span>{/utilization|утил/i.test(`${line.id} ${line.title}`) ? <div className="col-span-2"><RecyclingFeeHelp info={powerInfo} /></div> : null}</div>)}</div> : null}
  </details>;
}

async function OfferPageContent({ params, searchParams }: { params: Promise<{ id: string; slug?: string }>; searchParams?: Promise<{ market?:string;city?:string;preparedCut?:string;powerHp?: string; modificationId?: string; calculation?:string;estimate?:string;preview?:string;dealer?:string;edit?:string }> }) {
  const { id: routeId, slug: routeSlug } = await params;
  if (parseSpecialId(offerRouteId(routeId))) return <SpecialOfferPage id={offerRouteId(routeId)} initialCity={(await searchParams)?.estimate ? decodeShareDraft((await searchParams)!.estimate!)?.deliveryCity || "" : undefined} previewRequested={(await searchParams)?.preview === "1"}/>;
  let id = offerRouteId(routeId);
  try { id = offerRouteId(decodeURIComponent(routeId)); } catch { /* Keep the route value. */ }
  if(retiredAjesOffer(id))return <UnavailableOffer offer={null}/>;
  const query = searchParams ? await searchParams : {};
  const dealer=await resolveDealerBrowsingContext(query.dealer||"",query.preview==="1");
  const requestedPowerHp = Number(query?.powerHp || 0);
  const safeRequestedPowerHp = Number.isFinite(requestedPowerHp) && requestedPowerHp >= 20 && requestedPowerHp <= 2500 ? Math.round(requestedPowerHp) : 0;
  // The hashed current shard is the bounded authoritative detail record: unlike
  // a search projection it contains the complete gallery, price breakdown and
  // source URL. A projection remains the fast publication-cutover fallback so a
  // live card never becomes a 404 while the immutable indexes catch up.
  // Japan must prefer the current full shard because its compact projection
  // intentionally has one card image and no calculation/source details. Other
  // markets keep the immutable detail record first because it retains exact
  // identity evidence (for example Encar's resolver-backed Lexus UX250h model)
  // which can be absent from a compact current shard.
  const editorialPreview = query.edit === "1" && canEditCatalog(await getCurrentUser());
  const detail = await readOfferDetailForPage(id,!Boolean(query.calculation||query.estimate||editorialPreview||query.modificationId||safeRequestedPowerHp),{market:query.market,city:query.city,preparedCut:query.preparedCut});
  if(detail.unavailable)return <SupplierUnavailableOffer disabled={'disabled' in detail&&detail.disabled}/>;
  if(detail.withdrawn)return <UnavailableOffer offer={detail.withdrawn} />;
  let storedOffer = detail.offer;
  if(!storedOffer && editorialPreview){
    const source=await getEditorialSourceOffer(id);
    if(source)storedOffer=applyCatalogEditorial(source,await readCatalogEditorial());
  }
  const sourceHybridDraft = storedOffer ? proAuctionsHybridDraft(storedOffer) : {};
  // getOfferForPage reads only immutable records that already passed the
  // publication gate. Re-validating their compact representation here can no
  // longer see source-only evidence removed from operational.raw and used to
  // turn valid Georgia cards into a soft 404.
  if (!storedOffer) return <UnavailableOffer offer={await getUnavailableOffer(id)} />;
  if(retiredAjesOffer(storedOffer.id,storedOffer.sourceId))return <UnavailableOffer offer={null}/>;
  const editorialIndex=await readPreparedEditorialIndex();
  const detailEditorial=matchingDetailEditorial(storedOffer,editorialIndex);
  if(detailEditorial&&detailEditorial.status!=='visible'&&!editorialPreview)return <UnavailableOffer offer={unavailableOfferRecord(storedOffer)} />;
  if(storedOffer.market==='korea' &&
     (storedOffer.sourceId!=='encar_direct' || storedOffer.operational?.provider!=='auto_api_encar')) permanentRedirect('/cars?'+new URLSearchParams({market:'korea',make:storedOffer.make||'',model:storedOffer.model||''}));
  const canonicalPath = offerPath(storedOffer);
  if (`/cars/offer/${encodeURIComponent(routeId)}${routeSlug ? `/${encodeURIComponent(routeSlug)}` : ""}` !== canonicalPath && `/cars/offer/${routeId}${routeSlug ? `/${routeSlug}` : ""}` !== canonicalPath) {
    const preserved = new URLSearchParams();
    for (const [key,value] of Object.entries(query)) {
      if (Array.isArray(value)) value.forEach(item=>preserved.append(key,String(item)));
      else if (value !== undefined) preserved.set(key,String(value));
    }
    permanentRedirect(canonicalPath + (preserved.size ? `?${preserved}` : ''));
  }
  if(!detail.prepared){const explicit=await editorialCalculationOffer(storedOffer);if(explicit.sourceResetPending)return <UnavailableOffer offer={unavailableOfferRecord(storedOffer)} calculationUnavailable />;if(explicit.offer)storedOffer=explicit.offer;}
  const preparedGreen = verifiedPreparedGreenDetail(detail);
  const preparedGeorgia = verifiedPreparedGeorgiaDetail(detail);
  const [clientScenario,currentUser,display] = await withCatalogEditorialSnapshot(editorialIndex,()=>Promise.all([query.calculation ? getSavedOfferCalculation(storedOffer,query.calculation) : Promise.resolve(null),getCurrentUser(),resolveOfferDisplay(storedOffer,safeRequestedPowerHp,query.modificationId || '')]));
  const preparedEditorial=display.preparedEditorial;
  if(preparedEditorial?.hidden&&!editorialPreview)return <UnavailableOffer offer={unavailableOfferRecord(storedOffer)} />;
  const savedCalculation=detail.prepared?await getPreparedSavedCalculation(display.offer,query.city??storedOffer.deliveryCity??'',!preparedEditorial?.sourceResetPending):await withCatalogEditorialSnapshot(editorialIndex,()=>getSavedOfferEditForEditor(storedOffer));
  const learnedScenario=detail.prepared&&!savedCalculation&&!preparedEditorial?.quoteInvalidated&&!clientScenario&&!query.estimate
    ?await withCatalogEditorialSnapshot(editorialIndex,()=>getPreparedManagementCalculation(storedOffer,display.offer,query.city??storedOffer.deliveryCity??'',undefined,display.raw)).catch(()=>null):null;
  const sharedScenario = query.estimate ? await withCatalogEditorialSnapshot(editorialIndex,()=>sharedOfferScenario(storedOffer,query.estimate!)) : null;
  // The last saved edit belongs to the vehicle, independently of shared scenarios.
  const savedByName = isCrmRole(currentUser?.role) && savedCalculation
    ? savedCalculation.savedByName || (await readCrmUsers()).find(user=>user.id===savedCalculation.savedBy)?.displayName || "Сотрудник"
    : undefined;
  const initialScenario = sharedScenario || learnedScenario || (clientScenario ? {draft:clientScenario.draft,calculation:clientScenario.calculation} : !preparedEditorial?.quoteInvalidated&&!savedCalculation&&detail.prepared&&storedOffer.market==='georgia'?georgiaPreparedInitialScenario(display.raw):!preparedEditorial?.quoteInvalidated&&!savedCalculation&&detail.prepared&&isGreenCornerOffer(storedOffer)?greenPreparedInitialScenario(display.raw):null);
  const {offer,sellerPricing,selectionRequired,selectedModification,enrichedOffer,normalizedEnrichedOffer,initialPublic,pricedOffer,raw} = display;
  const trade=aleadoIdentity(storedOffer)&&upcomingAleado(storedOffer);
  const retro=isRetroOffer(offer);
  const sourceUrl = enrichedOffer.market === "japan" && !isGreenCornerOffer(enrichedOffer)
    ? undefined
    : safeExternalUrl((enrichedOffer as any)?.operational?.sourceUrl);
  const presented = presentCatalogOffer(raw);
  const powerScenario = readCatalogPowerScenario(raw);
  // A user-entered horsepower value is an explicit on-page calculation scenario.
  // It never mutates the stored/catalog price, but the detail page must show the
  // resulting estimate instead of reverting to “Цена по запросу”.
  const customerScenarioRub = safeRequestedPowerHp
    && !selectionRequired
    && raw.calculationSnapshot?.customs?.status === "ready"
    && raw.calculationSnapshot?.priceIncludesAllCustoms === true
    && powerScenario?.source === "customer_input"
    && Number(raw.totalRub || 0) > 0
    && Number(raw.totalRub || 0) <= 15_000_000
      ? Math.round(Number(raw.totalRub))
      : 0;
  const modificationRub = selectedModification ? conditionalModificationRub(selectedModification) : 0;
  const visibleRub = modificationRub || customerScenarioRub || (detail.prepared&&offer.market==='georgia'?Number(raw.preparedGeorgiaCalculation?.calculation.totalRub)||0:detail.prepared&&isGreenCornerOffer(offer)?Number(raw.preparedGreenCalculation?.calculation.totalRub)||0:catalogOfferVisibleRub(raw));
  // Give current source/CORE knowledge and an explicit customer power scenario
  // one last chance to finish an older stored row. If that still cannot produce
  // an admitted delivered price, keep the row internal instead of rendering a
  // public page, except the explicitly admitted unpriced Dubicars inventory.
  if (!trade && !preparedEditorial?.quoteInvalidated && !retro && !initialScenario && !savedCalculation && !visibleRub && !selectionRequired && !sellerPricing && !isPriceOnRequestDubicarsOffer(raw) && !isPriceOnRequestMobiledeOffer(raw) && !(detail.prepared&&(isGreenCornerOffer(offer)||offer.market==='georgia'))) return <UnavailableOffer offer={unavailableOfferRecord(offer)} calculationUnavailable />;
  const displayedRub=initialScenario?.calculation.totalRub || (savedCalculation?savedCalculation.calculation?.totalRub||0:visibleRub);
  const structuredContext={totalRub:sellerPricing&&!savedCalculation&&!initialScenario?null:displayedRub||null,
    parameters:initialScenario?.draft||savedCalculation?.draft,
    ...(detail.prepared?{url:absoluteAvtocenaUrl(offerCardPath(raw))}:{})};
  const greenStructuredData = preparedGreen&&!preparedEditorial?.changed&&!savedCalculation&&!learnedScenario ? preparedGreenStructuredData(storedOffer)
    : isGreenCornerOffer(storedOffer) && greenLocalRuntimeConfigured() ? offerStructuredData(raw, {
      ...structuredContext,
    }) : null;
  const georgiaStructuredData = preparedGeorgia&&!preparedEditorial?.changed&&!savedCalculation&&!learnedScenario ? preparedGeorgiaStructuredData(storedOffer)
    : storedOffer.market === 'georgia' && georgiaLocalRuntimeConfigured() ? offerStructuredData(raw, {
      ...structuredContext,
    }) : null;
  const otherPreparedStructuredData=detail.prepared&&!preparedGreen&&!preparedGeorgia?offerStructuredData(raw,structuredContext):null;
  const specificationGroups = await translatedSpecificationGroups(offerSpecificationGroups(offer, { bodyLabel: presented.bodyLabel }));
  const o = {
    ...presented,
    japanExportRestriction: assessJapanExportRestriction(offer),
    totalRub: visibleRub || null,
    previousTotalRub: visibleRub && !selectionRequired && !customerScenarioRub ? presented.previousTotalRub : null,
    priceDeltaRub: visibleRub && !selectionRequired && !customerScenarioRub ? presented.priceDeltaRub : null,
    // Rank before the public DTO removes the source identity and image checksums.
    images: rankedCatalogImageUrls(pricedOffer).map(url => protectedPhotoUrl(url, pricedOffer.market)),
  };
  const updatedAt = new Date(o.updatedAt);
  const updatedDate = Number.isNaN(updatedAt.getTime()) ? "" : updatedAt.toLocaleDateString("ru-RU");
  const updatedTime = Number.isNaN(updatedAt.getTime()) ? "" : updatedAt.toLocaleTimeString("ru-RU");
  const auctionAt = new Date(o.auctionDate || "");
  const auctionDateLabel = Number.isNaN(auctionAt.getTime()) ? "" : auctionAt.toLocaleDateString("ru-RU");
  const favoriteRub = retro ? 0 : displayedRub;
  const snapshot = { ...(detail.prepared&&offer.market==='europe'?{paidMobilede:true,preparedEuropeSelection:raw.preparedEuropeSelection,preparedEuropeCityPrices:raw.preparedEuropeCityPrices}:{}), sourceId: offer.sourceId, offerType: offer.offerType, ...(detail.prepared&&offer.market==='georgia'?{preparedGeorgiaSelection:raw.preparedGeorgiaSelection,preparedGeorgiaCityPrices:raw.preparedGeorgiaCityPrices,savedCalculationPreview:raw.savedCalculationPreview,deliveredCalculationPreview:raw.deliveredCalculationPreview}:{}), ...(detail.prepared&&isGreenCornerOffer(offer)?{preparedGreenSelection:raw.preparedGreenSelection,preparedGreenCityPrices:raw.preparedGreenCityPrices,savedCalculationPreview:raw.savedCalculationPreview,japanDeliveredPreview:raw.japanDeliveredPreview}:{}), fuel:offer.fuel,powertrainKind:offer.powertrainKind, catalogPricingMode: offer.catalogPricingMode, sellerPriceRub: offer.sellerPriceRub, calculationStatus: initialPublic.calculationStatus, catalogKind: offer.catalogKind, id: o.id, title: o.title, price: favoriteRub || null, totalRub: favoriteRub || null, previousTotalRub: o.previousTotalRub, priceDeltaRub: o.priceDeltaRub, priceChangedAt: o.priceChangedAt, sourcePrice: o.sourcePrice, sourceCurrency: o.sourceCurrency, calculationSnapshot: selectionRequired ? {} : initialPublic.calculationSnapshot, imageUrl: o.images[0], year: o.year, mileageKm: o.mileageKm, market: raw.market, marketLabel: o.marketLabel, auctionDate: o.auctionDate, auctionGrade: o.auctionGrade, japanExportRestriction: o.japanExportRestriction, href: detail.prepared&&(isGreenCornerOffer(offer)||offer.market==='georgia'||offer.market==='europe')?offerCardPath(raw):offerPath(storedOffer) };
  const marketHref = isGreenCornerOffer(offer) ? "/cars/green" : `/cars?market=${encodeURIComponent(raw.market || "")}`;
  const makeHref = offerBrandPath(raw);
  const powerDisplay = catalogPowerDisplay(raw);
  const safePowerHp = publicCatalogPowerHp(raw);
  const preliminaryPricing = Boolean(powerScenario)
    || String(raw?.calculationStatus || "") === "preliminary_power_pending"
    || raw?.calculationSnapshot?.pricingConfidence === "preliminary";
  const lotForEstimate=aleadoIdentity(storedOffer)&&!trade&&!detailEditorial&&!initialScenario&&!savedCalculation&&!storedOffer.editorialSpecifications&&!offer.editorialSpecifications
    ?readLotForEstimate(storedOffer.id):null;
  const lotPower=lotForEstimate&&lotForEstimate.year===offer.year&&lotForEstimate.fuel===offer.fuel?japanSupplierPreviewPower(lotForEstimate):undefined;
  const lotCc=lotPower&&lotForEstimate?aleadoReportedVolume(lotForEstimate):undefined;
  const baseDraft=offerParameterDraft(offer,raw);
  const useLot=Boolean(lotPower&&lotCc&&!baseDraft.powerHp&&!baseDraft.powerKw&&(!baseDraft.engineCc||Number(baseDraft.engineCc)===lotPower.cc||Number(baseDraft.engineCc)===lotCc));
  const preparedCity = (detail.prepared&&offer.market==='georgia'?preparedGeorgiaDetailPresentation:detail.prepared&&isGreenCornerOffer(offer) ? preparedGreenDetailPresentation : offer.market === "europe" ? preparedEuropeDetailPresentation : offer.market === "uae" ? preparedUaeDetailPresentation : offer.market === "korea" ? preparedKoreaDetailPresentation : preparedChinaDetailPresentation)({
    prepared: detail.prepared === true, market: offer.market, requestedCity: query.city,
    draft: useLot?{...baseDraft,powerHp:String(lotPower?.hp),engineCc:String(lotCc)}:baseDraft, preliminaryPricing,
    deliveryQuoteStatus: raw.preparedGeorgiaCalculation?.calculation.deliveryQuote?.status || raw.preparedGreenCalculation?.calculation.deliveryQuote?.status || raw.calculationSnapshot?.deliveryQuote?.status,
  });
  const powertrainKind = String(raw.powertrainKind || "").toLowerCase();
  const fuelKind = String(raw.fuel || o.fuelLabel || "").toLowerCase();
  const isElectric = powertrainKind === "electric" || ["electric", "электро", "электромобиль", "bev"].includes(fuelKind);
  const isHybrid = ["series_hybrid", "other_hybrid"].includes(powertrainKind) || /hybrid|гибрид|phev|hev/.test(fuelKind);
  const electrified = isElectric || isHybrid;
  const greenCorner = isGreenCornerOffer(offer);
  const japanAuction = String(raw.market || "").toLowerCase() === "japan" && !greenCorner;
  const powerValue = electrified
    ? o.powerKw ? `${o.powerKw} кВт` : safePowerHp ? `${safePowerHp} л.с.` : ""
    : safePowerHp ? `${safePowerHp} л.с.` : o.powerKw ? `${o.powerKw} кВт` : "";
  const mileageKm = detailMileageKm(o.mileageKm);
  const mileageTile = mileageKm !== null ? { label: "Пробег", value: `${money(mileageKm)} км`, icon: "mileage" as const } : null;
  const transmissionValue = knownValue(o.transmissionLabel);
  const fuelValue = knownValue(o.fuelLabel);
  const driveLabel = driveValue(o.driveLabel);
  const bodyValue = knownValue(o.bodyLabel);
  const thirtyMinuteInfo = powerDisplay?.estimated
    ? "Для предварительной цены использована доступная расчётная мощность. Точную 30-минутную мощность менеджер подтвердит по документам автомобиля."
    : "Максимальная мощность электромотора, которую автомобиль может поддерживать в течение 30 минут. По этому значению рассчитывается утилизационный сбор.";
  const peakPowerTile = { label: "Мощность", value: powerValue || "Мощность уточняется", icon: "power" as const };
  const powerTile = powerDisplay && electrified
    ? { label: "30-минутная мощность", value: powerDisplay.thirtyMinuteLabel, icon: "thirtyMinute" as const, info: thirtyMinuteInfo }
    : null;

  const advertisedFuel=preparedGeorgia&&!isElectric&&!offer.fuel?georgiaAdvertisedFuel(storedOffer):undefined;
  const advertisedVolume=preparedGeorgia&&!isElectric&&!o.engineCc?georgiaAdvertisedVolume(storedOffer):undefined;
  const specs = (isElectric ? [
    { label: "Год", value: `${o.year} г.`, icon: "year" as const },
    mileageTile,
    { label: "Силовая установка", value: "Электромотор", icon: "electricMotor" as const },
    transmissionValue ? { label: "Коробка", value: transmissionValue, icon: "transmission" as const } : null,
    peakPowerTile,
    powerTile,
    driveLabel ? { label: "Привод", value: driveLabel, icon: "drive" as const } : null,
    bodyValue ? { label: "Кузов", value: bodyValue, icon: "body" as const } : null,
  ] : [
    { label: "Год", value: `${o.year} г.`, icon: "year" as const },
    mileageTile,
    o.engineCc ? { label: "Двигатель", value: `${money(o.engineCc)} см³`, icon: "engine" as const } : null,
    advertisedFuel ? { label: "Топливо по объявлению", value: advertisedFuel, icon: "fuel" as const } : null,
    advertisedVolume ? { label: "Заявленный объём", value: advertisedVolume, icon: "engine" as const } : null,
    fuelValue ? { label: "Топливо", value: fuelValue, icon: "fuel" as const } : null,
    peakPowerTile,
    powerTile,
    transmissionValue ? { label: "Коробка", value: transmissionValue, icon: "transmission" as const } : null,
    driveLabel ? { label: "Привод", value: driveLabel, icon: "drive" as const } : null,
    bodyValue ? { label: "Кузов", value: bodyValue, icon: "body" as const } : null,
  ]).filter(Boolean) as SpecItem[];
  // Keep the editable power control out of the two-column spec grid entirely.
  // This prevents a tall half-width grid row on narrow phones and guarantees the
  // same full-width two-control layout on desktop and mobile.
  const nonEditableSpecs = specs.filter((spec) => selectionRequired
    ? !["Мощность", "Двигатель", "Топливо", "30-минутная мощность", "Силовая установка"].includes(spec.label)
    : spec.label !== "Мощность");
  const displayOnlySpecs = nonEditableSpecs.filter(spec=>!["Год","Двигатель","Топливо","Силовая установка","30-минутная мощность"].includes(spec.label));
  const primarySpecs = displayOnlySpecs.slice(0, 4);
  const secondarySpecs = displayOnlySpecs.slice(4);

  const estimate=trade?auctionEstimate(storedOffer):null;
  const yen=(n:number)=>n.toLocaleString('ru-RU')+' ¥';
  const auctionRate=trade?await convertToRub(1,'JPY',{preferLive:true}).catch(()=>null):null;
  const rubles=(amount:number)=>auctionRate&&auctionRate.effectiveRate>0&&['cbr','cbr_live'].includes(auctionRate.rateSource)
    ? ' ≈ '+Math.round(amount*auctionRate.effectiveRate).toLocaleString('ru-RU')+' ₽':'';
  const auctionDrive=({fwd:'Передний привод',rwd:'Задний привод',awd:'Полный привод'} as Record<string,string>)[String(o.drive).toLowerCase()]||o.drive;
  const auctionSummary=trade?<section data-aleado-auction className="min-w-0 flex-1">
    <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
      <span className="rounded-full bg-red-500/10 px-3 py-1 text-red-500">Предстоящий аукцион</span>
      {storedOffer.lotNumber&&<span>Лот № {storedOffer.lotNumber}</span>}
      <div className="ml-auto flex items-center [&>span]:flex-row [&>span]:items-center [&>span]:gap-2"><JapanAuctionBadges offer={o} interactive /></div>
    </div>
    <h2 className="mt-3 text-2xl font-black tracking-tight">{auctionDateLabel} · {storedOffer.auctionName||'Япония'}</h2>
    {(!storedOffer.expiresAt || String(storedOffer.expiresAt).endsWith('T15:00:00.000Z')) && <p className="mt-1 text-sm font-medium text-[var(--ac-muted)]">Время торгов не указано</p>}
    <p className="mt-2 text-sm font-bold">{Number(storedOffer.sourcePrice)>0?'Стартовая цена '+yen(Number(storedOffer.sourcePrice))+rubles(Number(storedOffer.sourcePrice)):'Стартовая цена не указана'}</p>
    <p className="mt-2 text-sm font-bold">{[o.year && o.year+" г.",o.mileageKm!=null && o.mileageKm.toLocaleString("ru-RU")+" км",o.engineCc && o.engineCc+" см³",auctionDrive].filter(Boolean).join(" · ")}</p>

  </section>:null;
  const auctionStatus = japanAuction && !trade ? <div data-japan-auction-status className="flex min-h-14 min-w-0 items-center justify-between gap-3 rounded-2xl bg-[var(--ac-surface-2)] px-4 py-2">
    <p className="min-w-0 text-xs font-semibold leading-5 text-[var(--ac-muted)]"><span>Продано на торгах{enrichedOffer.auctionName ? ` · ${enrichedOffer.auctionName}` : ""}</span>{" · "}<span className="whitespace-nowrap">{auctionDateLabel || updatedDate}</span>{sourceUrl ? <a href={sourceUrl} target="_blank" rel="noopener noreferrer" aria-label="Открыть результат аукциона" className="ml-2">↗</a> : null}</p>
    <JapanAuctionBadges offer={o} interactive hideRestriction />
  </div> : null;

  const editorialSource = canEditCatalog(currentUser) ? (aleadoIdentity(storedOffer)?detail.offer:await getOfferFromCurrentShard(o.id)) : null;
  const editorialEntry=editorialSource&&editorialIndex?matchingEditorial(editorialSource,editorialIndex):undefined;
  const history = koreaHistoryIdentity(storedOffer, o.id, retro);
  const updatedStatus = <OfferUpdatedStatus sourceUnavailable={enrichedOffer.market==="korea"&&!sourceUrl} date={updatedDate} time={updatedTime} sourceUrl={sourceUrl} />;

  return <main data-offer-gallery-count={detail.prepared&&offer.market==='europe'?o.images.length:undefined} data-prepared-europe-generation={detail.prepared&&offer.market==='europe'?raw.preparedEuropeSelection?.generationId:undefined} data-prepared-georgia-generation={detail.prepared&&offer.market==='georgia'?raw.preparedGeorgiaSelection?.generationId:undefined} data-autobot-electrified={offer.fuel==='hybrid'||offer.fuel==='electric'?'true':'false'} data-autobot-missing={JSON.stringify(missingElectrifiedSpecifications(offer))} data-offer-id={o.id} data-offer-share-name={o.title} data-offer-share-year={initialScenario?.draft.year || savedCalculation?.draft.year || offer.year} data-offer-share-engine-cc={initialScenario?.draft.engineCc || savedCalculation?.draft.engineCc || offer.engineCc} data-offer-share-fuel={initialScenario?.draft.fuel || savedCalculation?.draft.fuel || offer.fuel} data-offer-saved-version={clientScenario?.version} data-offer-price-rub={retro ? undefined : displayedRub || (!savedCalculation&&sellerPricing ? offer.sellerPriceRub : undefined)} data-offer-preview={JSON.stringify({id:o.id,title:o.title,imageUrl:o.images[0],fuel:offer.fuel,powertrainKind:offer.powertrainKind,year:o.year,totalRub:favoriteRub || null,marketLabel:o.marketLabel})} className="ac-offer-page ac-page-copy min-h-screen overflow-x-clip bg-[#07080d] text-white">
    {otherPreparedStructuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(otherPreparedStructuredData) }} /> : null}
    {greenStructuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(greenStructuredData) }} /> : null}
    {georgiaStructuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(georgiaStructuredData) }} /> : null}
    <PublicHeader backHref="/cars" backLabel="В каталог" />
    <section className="relative z-0 mx-auto w-full max-w-[1500px] px-4 py-7 md:px-8 md:py-10">
      <div className="ac-offer-layout grid min-w-0 gap-3 xl:gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(390px,.75fr)] xl:items-start 2xl:grid-cols-[minmax(0,1.6fr)_480px]">
        <div className="min-w-0">
          <header className="min-w-0">
            <nav aria-label="Хлебные крошки" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-black normal-case tracking-normal text-[var(--ac-muted)] md:text-xs"><Link href={marketHref} className="transition hover:text-red-500">{o.marketLabel}</Link><span aria-hidden="true">/</span><Link href={makeHref} className="transition hover:text-red-500">{o.makeLabel}</Link>{o.modelLabel && o.modelLabel !== o.makeLabel ? <><span aria-hidden="true">/</span><span className="min-w-0 truncate">{o.modelLabel}</span></> : null}</nav>
            <div className="relative mt-2 min-w-0"><h1 className="min-w-0 break-words text-3xl font-black leading-[1.02] tracking-[-0.04em] md:text-5xl">{o.title}</h1></div>
          </header>
          <div className="mt-5 min-w-0 overflow-hidden"><VehicleGallery auctionSummary={auctionSummary} preserveAllImages={(detail.prepared&&offer.market==='europe')||(aleadoIdentity(offer)&&!offer.images?.length)} editor={canEditCatalog(currentUser)?<CatalogEditorialEditor offerId={o.id} originalTitle={o.title} sourcePrice={editorialSource?.editorialPriceKey?null:editorialSource?.sourcePrice} sourceCurrency={editorialSource?.sourceCurrency} sourcePhotos={rankedCatalogImageUrls(editorialSource)} sourceSpecifications={Object.fromEntries(['bodyType','drive','transmission','color'].map(key=>[key,editorialSource?.editorialSpecifications?.[key as keyof typeof editorialSource.editorialSpecifications]?undefined:(editorialSource as any)?.[key]]))} initial={editorialEntry||null}/>:undefined} images={o.images} title={o.title} offerId={o.id} snapshot={snapshot} auctionSheetUrls={catalogAuctionSheetUrls(storedOffer)} /></div>
          {trade&&<OfferMobileActions offerId={o.id} snapshot={snapshot}/>}
          {trade&&<details className="mt-4 rounded-[1.35rem] border border-[var(--ac-border)] bg-[var(--ac-surface)] p-5">
            <summary className="cursor-pointer font-bold">Похожие {storedOffer.model}{estimate?" · медиана "+yen(estimate.median):" · история продаж"}</summary>
            {estimate?<div data-aleado-sales={estimate.count}>
              <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3">
                <div><div className="text-xs text-[var(--ac-muted)]">Медиана продаж</div><strong className="text-3xl font-black tabular-nums">{yen(estimate.median)}</strong><div className="text-sm font-bold">{rubles(estimate.median)}</div></div>
                <div><div className="text-xs text-[var(--ac-muted)]">Средние 50% продаж</div><strong className="text-lg font-bold tabular-nums">{yen(estimate.low)} – {yen(estimate.high)}</strong></div>
              </div>
              <p className="mt-3 text-sm leading-6 text-[var(--ac-muted)]">Продано за 90 дней до аукциона: {estimate.count}. Кузов {estimate.chassis}, {estimate.year} г., оценка {estimate.grade}, тот же привод и топливо. Разница в пробеге до 30 000 км, в объёме до 50 см³.</p>
              <p className="mt-2 text-xs text-[var(--ac-muted)]">Цены в Японии без доставки и платежей. Итог этого аукциона пока неизвестен.</p>
            </div>:<p className="mt-2 text-sm text-[var(--ac-muted)]">Недостаточно сопоставимых продаж для оценки.</p>}
          </details>}

          <OfferSpecificationsDisclosure historyOfferId={history?.offerId} historyLot={history?.lot} historyPreparedCut={detail.prepared === true && offer.market === "korea" ? raw.preparedKoreaSelection?.generationId : undefined} groups={specificationGroups} title={o.title} mode="desktop" sourceUrl={sourceUrl} headerAside={auctionStatus || updatedStatus} />
          {!trade&&!retro&&<OfferDesktopActions position="below" offerId={o.id} snapshot={snapshot} />}
        </div>

        <StickyOfferColumn>
          {auctionStatus ? <div className="mb-3 xl:hidden">{auctionStatus}</div> : null}
          <div id="offer-parameters" className="scroll-mt-24"/>
          {trade&&<section className="hidden xl:block rounded-[1.35rem] bg-[var(--ac-surface)] p-5" data-auction-request>
            <h2 className="text-xl font-black">Заявка дилеру</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--ac-muted)]">Выберите дилера, чтобы проверить лот и узнать стоимость с доставкой. Заявка не является ставкой.</p>
            <OfferDesktopActions offerId={o.id} snapshot={snapshot} />
          </section>}
          <AuctionCalculationPanel trade={Boolean(trade)}>

          {retro ? <section className="rounded-[1.35rem] border border-[var(--ac-border)] bg-[var(--ac-surface)] p-5 text-[var(--ac-text)]" data-retro-offer>
            <span className="inline-flex rounded-full border border-[var(--ac-border)] px-3 py-1 text-xs font-bold">Ретро</span>
            <h2 className="mt-4 text-3xl font-black">Цена по запросу</h2>
            <p className="mt-4 text-xl font-bold">Классика вне времени</p>
            <p className="mt-2 text-sm leading-6 text-[var(--ac-muted)]">Стоимость покупки и доставки уточним индивидуально.</p>
            <OfferSpecificationsDisclosure historyOfferId={history?.offerId} historyLot={history?.lot} historyPreparedCut={detail.prepared === true && offer.market === "korea" ? raw.preparedKoreaSelection?.generationId : undefined} groups={specificationGroups} title={o.title} mode="mobile" sourceUrl={sourceUrl}/>
            <OfferLeadForm offerId={o.id} title="Уточнить стоимость"/>
          </section> : <InlineOfferParameters calculationUnavailable={Boolean(preparedEditorial?.quoteInvalidated&&!savedCalculation?.calculation)} estimatedPowerHp={useLot?lotPower?.hp:ajesPowerEstimateHp(offer)} initialCurrencyRate={raw.calculationSnapshot?.currencyRate} localCitySelection={Boolean(currentUser)} preparedChinaCityContext={detail.prepared === true && offer.market === "china" || offer.market === "china" && preparedCity.pinnedCity} preparedKoreaCityContext={detail.prepared === true && offer.market === "korea"} preparedUaeCityContext={detail.prepared === true && offer.market === "uae"} preparedEuropeCityContext={detail.prepared === true && offer.market === "europe"} preparedGeorgiaCityContext={detail.prepared === true && offer.market === "georgia"} preparedGreenCityContext={detail.prepared === true && isGreenCornerOffer(offer)} initialScenario={initialScenario} copyOffer={canCopyOffer(currentUser) ? {title:o.title,mileageKm:o.mileageKm} : undefined} priceIdentity={{preparedGeorgiaSelection:(offer as any).preparedGeorgiaSelection,preparedGreenSelection:(offer as any).preparedGreenSelection,id:offer.id,sourceId:offer.sourceId,offerType:offer.offerType,market:offer.market,auctionGrade:offer.auctionGrade}} afterPrice={trade?null:<OfferMobileActions offerId={o.id} snapshot={snapshot} />} originalBreakdown={!selectionRequired && visibleRub > 0 ? <div className="ac-original-calculation mt-4"><OfferPriceBreakdown offer={o} powerInfo={recyclingPowerInfo(raw)} /></div> : null} canSave={isCrmRole(currentUser?.role)} savedCalculation={savedCalculation ? {version:savedCalculation.version,draft:savedCalculation.draft,calculation:savedCalculation.calculation,savedAt:isCrmRole(currentUser?.role) ? savedCalculation.savedAt : undefined,savedByName} : null} deliveryMarket={offer.market} exportWarning={japanSanctionsDescription(o)} sourcePriceOnly={sellerPricing || (selectionRequired && !selectedModification)} autoCalculate={trade?Boolean(estimate):(!preparedEditorial?.quoteInvalidated&&!savedCalculation&&sellerPricing&&!selectionRequired&&!initialScenario)||(!detail.prepared&&selectionRequired&&!selectedModification)} isPickup={commercialParameters(offer).isPickup} researchContext={[offer.make,offer.model,offer.trim,offer.market].filter(Boolean).join(" ")} showCommercial={commercialParameters(offer).showCommercial} key={[offer.id,clientScenario?.version||'',query.estimate||''].join(':')} offerId={offer.id} reportedVolume={proAuctionsReportedVolume(offer)} initial={preparedCity.initialDraft} price={trade?<div className="ac-offer-price-panel rounded-[1.35rem] bg-[var(--ac-surface-2)] p-5"><p className="text-sm font-bold">Предварительный расчёт</p><p className="mt-1 text-sm text-[var(--ac-muted)]">{estimate?'По медиане продаж '+yen(estimate.median):'Нет цены для расчёта по аналогам'}</p></div>:sellerPricing ? <SellerPrice hideJapanBadges offer={{...offer, japanExportRestriction:o.japanExportRestriction}} /> : selectionRequired
            ? <div className="ac-offer-price-panel rounded-[1.35rem] bg-[var(--ac-surface-2)] p-5"><p className="text-xs font-bold normal-case">Цена продавца</p><p className={`ac-price mt-2 text-3xl font-black ${electrified ? "ac-price--electrified" : ""}`}>{Number(offer.sourcePrice).toLocaleString("ru-RU")} {offer.sourceCurrency}</p><p className="mt-2 text-xs text-[var(--ac-muted)]">Без доставки и платежей. Уточните параметры ниже для расчёта.</p></div>
            : japanAuction
            ? <AuctionResultPrice offer={{...o,auctionGrade:undefined,japanExportRestriction:undefined}} label="Завершённый аукцион" priceClassName="text-3xl md:text-4xl" className="ac-offer-price-panel" panel />
            : preliminaryPricing
            ? <PreliminaryPrice offer={o} label={preparedCity.priceLabel} priceClassName="text-3xl md:text-4xl" className="ac-offer-price-panel" panel highlightElectrified={electrified} />
            : <PriceTrend hideAuctionGrade offer={o} label={preparedCity.priceLabel} priceClassName="text-3xl md:text-4xl" className="ac-offer-price-panel" panel highlightElectrified={electrified} />}>
          {!japanAuction && o.priceMode === "auction_start" ? <p className="mt-2 rounded-2xl bg-amber-400/10 p-3 text-sm font-bold text-amber-200">Расчёт сделан от стартовой цены. Финальная стоимость аукциона может измениться.</p> : null}
          <aside className="ac-offer-detail-stack mt-4 min-w-0">
            <div className="ac-offer-spec-stack min-w-0 space-y-2.5">
              <div className="ac-offer-spec-grid grid min-w-0 grid-cols-2 gap-2.5" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridAutoFlow: "row" }}>{primarySpecs.map((spec, index) => <SpecTile key={spec.label} {...spec} fullWidth={primarySpecs.length % 2 === 1 && index === primarySpecs.length - 1} />)}</div>
              {secondarySpecs.length ? <div className="ac-offer-spec-grid grid min-w-0 grid-cols-2 gap-2.5" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridAutoFlow: "row" }}>{secondarySpecs.map((spec, index) => <SpecTile key={spec.label} {...spec} fullWidth={secondarySpecs.length % 2 === 1 && index === secondarySpecs.length - 1} />)}</div> : null}
              <VehicleResearchLink offerId={offer.id} identity={{ make: offer.make, model: offer.model, year: offer.year, trim: offer.trim, market: offer.market, powertrainKind: offer.powertrainKind, chassisCode: typeof offer.operational?.chassisCode === "string" ? offer.operational.chassisCode : typeof offer.operational?.modelCode === "string" ? offer.operational.modelCode : undefined }} />
              <OfferSpecificationsDisclosure historyOfferId={history?.offerId} historyLot={history?.lot} historyPreparedCut={detail.prepared === true && offer.market === "korea" ? raw.preparedKoreaSelection?.generationId : undefined} groups={specificationGroups} title={o.title} mode="mobile" sourceUrl={sourceUrl} />
            </div>

            {!japanAuction ? <div className="mt-3 xl:hidden">{updatedStatus}</div> : null}
            {!trade&&<OfferDesktopActions offerId={o.id} snapshot={snapshot} />}
          </aside>
          </InlineOfferParameters>}
          </AuctionCalculationPanel>
        </StickyOfferColumn>
      </div>


      <DeferredOfferRecommendations city={aleadoIdentity(storedOffer)||offer.market==="china"?query.city:detail.prepared === true && (["korea","uae","georgia","europe"].includes(offer.market)||isGreenCornerOffer(offer)) ? query.city : undefined} preparedCut={detail.prepared === true ? (offer.market==='georgia'?raw.preparedGeorgiaSelection?.generationId:isGreenCornerOffer(offer) ? raw.preparedGreenSelection?.generationId : offer.market === "korea" ? raw.preparedKoreaSelection?.generationId : offer.market === "europe" ? raw.preparedEuropeSelection?.generationId : offer.market === "uae" ? raw.preparedUaeSelection?.generationId : undefined) : undefined} markets={dealer?.markets} offerId={offer.id} />
      {!retro&&!trade&&<PageLeadBanner kind="offer" />}
    </section>
    <OfferContactActionsStyles />
    <style dangerouslySetInnerHTML={{ __html: `
      html:not([data-theme="light"]) .ac-offer-page .ac-offer-spec-tile{background:#11141c!important}
      html[data-theme="light"] .ac-offer-page .ac-offer-spec-tile{background:#d9e0e9!important}
      html[data-theme="light"] .ac-offer-page [data-japan-auction-status]{background:#fff!important;border:1px solid var(--ac-border)}
      html body .ac-offer-page .ac-offer-detail-stack>.ac-offer-spec-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-auto-flow:row!important}
      html body .ac-offer-page .ac-offer-detail-stack>.ac-offer-spec-grid>.ac-offer-spec-tile:last-child:nth-child(odd){grid-column:1/-1!important}
      html[data-theme="light"] .ac-offer-page .ac-offer-breakdown,
      html[data-theme="light"] .ac-offer-page .ac-offer-status,
      html[data-theme="light"] .ac-offer-page .ac-offer-form{background:#f8f9fb!important;border:1px solid rgba(30,36,48,.10)!important;box-shadow:0 14px 34px rgba(38,43,57,.10)!important}
      html[data-theme="light"] .ac-offer-page .ac-offer-price-panel{background:#fff!important;background-color:#fff!important;border:1px solid rgba(30,36,48,.10)!important;box-shadow:0 14px 34px rgba(38,43,57,.12)!important}
      html[data-theme="light"] .ac-offer-page .ac-offer-form .soft-input{background:#e3e7ed!important;border:1px solid #c7ced9!important;color:#171b24!important;box-shadow:none!important}
      html[data-theme="light"] .ac-offer-page .ac-offer-form .soft-input::placeholder{color:#737d8e!important;opacity:1!important}
      html[data-theme="light"] .ac-offer-page .ac-preliminary-notice{background:#fff2cc!important;border-color:#e9c56b!important;color:#704500!important;box-shadow:0 8px 24px rgba(111,75,0,.08)!important}
      html[data-theme="light"] .ac-offer-page .ac-spec-info-popover{background:#fff!important;border-color:rgba(30,36,48,.14)!important;color:#394150!important}
      html:not([data-theme="light"]) .ac-offer-page .ac-offer-price-panel.is-down{background:#0b3021!important}
      html[data-theme="light"] .ac-offer-page .ac-offer-price-panel.is-down{background:#cfe5d8!important}
      @media (max-width:639px){.ac-offer-page .ac-public-header{z-index:1000!important;isolation:isolate!important;background:var(--ac-surface)!important}.ac-offer-page .ac-price-trend-arrow{z-index:0!important}.ac-offer-page .ac-price-trend-popover{z-index:40!important}.ac-offer-page button[aria-label="Открыть фотографии автомобиля"]{height:auto!important;aspect-ratio:4/3!important}.ac-offer-page .ac-vehicle-thumbnails{margin-top:10px!important}.ac-offer-page .ac-offer-spec-tile:nth-child(odd) .ac-spec-info-popover{left:0!important;right:auto!important}.ac-offer-page .ac-offer-spec-tile:nth-child(even) .ac-spec-info-popover{left:auto!important;right:0!important}}
    ` }} />
  </main>;
}

export default async function OfferPage(props:Parameters<typeof OfferPageContent>[0]) {
 const query=await props.searchParams;
 const dealer=await resolveDealerBrowsingContext(query?.dealer||'',query?.preview==='1');
 return <DealerBrowsingProvider dealer={dealer}><OfferPageContent {...props}/></DealerBrowsingProvider>;
}


function AuctionCalculationPanel({trade,children}:{trade:boolean;children:React.ReactNode}){
  if(!trade)return <>{children}</>;
  return <section data-auction-calculation className="mt-3 min-w-0 rounded-2xl bg-[var(--ac-surface)] p-4">
    <h2 className="mb-3 text-lg font-bold">Предварительный расчёт</h2>
    {children}
  </section>;
}
