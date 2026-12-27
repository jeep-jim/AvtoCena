"use client";
import { PhotoArrows } from "./PhotoArrows";
import {upcomingAleado} from '@/lib/catalog/aleado-identity';
import {georgiaAdvertisedVolume,georgiaAdvertisedFuel} from '@/lib/catalog/georgia-advertised-volume';
import {useObserveJapanChassis} from './CatalogChassisContext';
import {japanPowerEstimateLabel} from "@/lib/catalog/ajes-power-estimate";
import {isAjesJapanOffer,japanSupplierPowerLabel,japanUnknownPower} from "@/lib/catalog/japan-source-power";
import {isPriceOnRequestMobiledeOffer} from '@/lib/catalog/mobilede-owner-policy';
import {isPriceOnRequestDubicarsOffer} from "@/lib/catalog/dubicars-owner-policy";
import {isRetroOffer} from "@/lib/catalog/retro-offer";
import {catalogCoverThumbnail} from "@/lib/catalog/cover-image";
import {AppRouterContext} from "next/dist/shared/lib/app-router-context.shared-runtime";
let lastAuctionRefresh=0;
import {useContext,useEffect,useState,useRef} from "react";
import {useCatalogView} from "./CatalogSelectionContext";
import {publicationWithdrawn} from "@/lib/catalog/publication-policy";
import {chinaCardVariant} from "@/lib/catalog/china-card-variant";
import {useDealerBrowsing} from "@/components/dealers/DealerBrowsingContext";
import {dealerBrowsingHref} from "@/lib/dealers/browsing-context";
import {offerCardPath,preparedEuropeCardContext,preparedChinaCardContext,preparedGreenCardContext,preparedGeorgiaCardContext,preparedKoreaCardContext,preparedUaeCardContext} from "@/lib/catalog/offer-url";
import {useSelectedCity} from "../../lib/location/selected-city";
import {useSavedCalculationPreview} from "./useSavedCalculationPreview";
import {withoutManagementCalculation} from "../../lib/catalog/management-calculation-view";
import {isCatalogSavedPreview,offerWithSavedPreview,savedCalculationPreviewRub} from "../../lib/catalog/saved-calculation-preview";
import { isGreenCornerOffer } from "../../lib/catalog/green-corner-contract";
import { CatalogCover } from "./CatalogCover";
import { recyclingPowerInfo } from "../../lib/catalog/recycling-power";
import { RecyclingPowerLabel } from "./RecyclingPower";
import powerStyles from "./RecyclingPower.module.css";
import { ElectricMotorIcon } from "./ElectricMotorIcon";
import { SpecIcon } from "./OfferSpecTile";
import { hasModificationSelection } from "@/lib/catalog/modification-contract";
import { presentCatalogOffer } from "@/lib/catalog/presentation";
import { catalogImageDeliveryUrl, rankedCatalogImageUrls } from "@/lib/catalog/image-quality";
import { normalizeVehicleOfferSpecs } from "@/lib/catalog/spec-normalization";
import { isSellerPricedOffer } from "@/lib/catalog/seller-price-contract";
import { catalogMarketLabel } from "@/lib/catalog/runtime-config";
import { catalogPowerDisplay } from "@/lib/catalog/power-display";
import { catalogBodyType } from "@/lib/catalog/pickup-body";
import { catalogOfferVisibleRub } from "@/lib/catalog/public-priority";
import { readCatalogPowerScenario } from "@/lib/catalog/power-scenario";
import { FavoriteToggle } from "@/components/catalog/FavoriteToggle";
import { CatalogPrice } from "@/components/catalog/CatalogPrice";
import { CatalogMarketFlag } from "@/components/catalog/CatalogMarketFlag";
import { IntentPrefetchLink } from "@/components/catalog/IntentPrefetchLink";

function ChassisCopy({code}:{code:string}) {
  const [status,setStatus]=useState("");
  return <span className="ac-chassis-copy"><button type="button" aria-label={`Скопировать код кузова ${code}`} onClick={async()=>{
    try { await navigator.clipboard.writeText(code); setStatus("Скопировано"); }
    catch { setStatus("Не удалось скопировать"); }
  }}>{code} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M15 8V4H4v11h4"/></svg></button><small role="status">{status}</small></span>;
}

function MileageIcon({ dense = false }: { dense?: boolean }) {
  return <svg className={dense ? "h-3 w-3 sm:h-3.5 sm:w-3.5" : "h-3.5 w-3.5"} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 17a7 7 0 1 1 14 0" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /><path d="M12 17l3.4-4.1" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /><path d="M6.5 17h11" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>;
}

function EngineIcon({ dense = false, fuel = false, electric = false }: { dense?: boolean; fuel?: boolean; electric?: boolean }) {
  const className = dense ? "h-3 w-3 sm:h-3.5 sm:w-3.5" : "h-3.5 w-3.5";
  if (electric) return <ElectricMotorIcon className={className} />;
  if (fuel) return <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 3h8v18H6V3Zm8 4h2.2L19 10v7.2a1.8 1.8 0 0 0 3.6 0V9.5L20 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M8.5 6h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
  return <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 8h12l2 3v6H5V8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M2 11h3M19 12h3M8 5v3M15 5v3M8 17v2M16 17v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

function PowerIcon({ dense = false }: { dense?: boolean }) {
  return <svg className={dense ? "h-3 w-3 sm:h-3.5 sm:w-3.5" : "h-3.5 w-3.5"} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.5 2.8 5.8 13h5.1l-.7 8.2L18.3 11h-5.1z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
}

function ThirtyMinuteIcon({ dense = false }: { dense?: boolean }) {
  return <svg className={dense ? "h-3 w-3 sm:h-3.5 sm:w-3.5" : "h-3.5 w-3.5"} viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="6" width="12" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.8" /><path d="M15.5 10h2v4h-2M7.5 9.5h4M7.5 14.5h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="18" cy="18" r="4" fill="var(--ac-surface, #11141c)" stroke="currentColor" strokeWidth="1.7" /><path d="M18 15.8V18l1.4 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function cardPathForCity(offer:any,city:string){
  const path=offerCardPath(offer);
  const url=new URL(path,"https://avtocena.com");
  if(city)url.searchParams.set("city",city);
  else url.searchParams.delete("city");
  return url.pathname+url.search+url.hash;
}

export function CatalogCard({ offer, compact = false, dense = false, eagerPrefetch = false, deliveryCity }: { offer: any; compact?: boolean; dense?: boolean; eagerPrefetch?: boolean; deliveryCity?:string }) {
  const retro=isRetroOffer(offer);
  const dealer=useDealerBrowsing();
  const view=useCatalogView();
  const europeCut=preparedEuropeCardContext(offer),cut=preparedChinaCardContext(offer),greenCut=preparedGreenCardContext(offer),georgiaCut=preparedGeorgiaCardContext(offer);
  const selection=europeCut||cut||greenCut||georgiaCut||preparedKoreaCardContext(offer)||preparedUaeCardContext(offer);
  const selectedCity=useSelectedCity(selection?.city ?? (isAjesJapanOffer(offer)?offer.deliveryCity:""));
  deliveryCity=deliveryCity??selectedCity;
  const candidatePreview = useSavedCalculationPreview(offer,true);
  const savedPreview = isCatalogSavedPreview(candidatePreview) ? candidatePreview
    : greenCut||georgiaCut ? (offer.savedCalculationPreview?.managementLearned?undefined:offer.savedCalculationPreview)
    : !cut&&!europeCut && savedCalculationPreviewRub(candidatePreview) ? candidatePreview : undefined;
  offer = {...(selection?withoutManagementCalculation(offer):offer),savedCalculationPreview:savedPreview};
  const selectionRequired = !retro && !savedPreview && hasModificationSelection(offer);
  const upcoming=upcomingAleado(offer);
  const sellerPricing = !savedPreview && isSellerPricedOffer(offer);
  const normalizedOffer = savedPreview ? offerWithSavedPreview(offer) : europeCut || greenCut || georgiaCut || selectionRequired || sellerPricing || upcoming ? offer : normalizeVehicleOfferSpecs(offer);
  const projectedCover = catalogImageDeliveryUrl((offer as any)?.cardImageUrl);
  const photos = rankedCatalogImageUrls(normalizedOffer);
  const router=useContext(AppRouterContext);
  const expires=upcoming?Date.parse(offer.expiresAt):NaN;
  const [hidden,setHidden]=useState("");
  useEffect(()=>{
    if(!Number.isFinite(expires))return;
    function expire(){
      if(Date.now()<expires)return;
      setHidden(offer.id);
      if(document.visibilityState==="visible"&&Date.now()-lastAuctionRefresh>15000){
        lastAuctionRefresh=Date.now();router?.refresh();
      }
    }
    const timer=setTimeout(expire,Math.max(0,expires-Date.now()+50));
    document.addEventListener("visibilitychange",expire);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",expire)};
  },[expires,offer.id,router]);
  const [extra,setExtra]=useState<{id:string,urls:string[]}|null>(null);
  const pending=useRef("");
  const baseImages = projectedCover ? [projectedCover,...photos.filter(url=>url!==projectedCover)] : photos;
  const rankedImages=extra?.id===offer.id ? Array.from(new Set([...baseImages,...extra.urls])) : baseImages;
  const [slide,setSlide]=useState({id:offer.id,index:0});
  const index=slide.id===offer.id && slide.index<rankedImages.length?slide.index:0;
  const request=useRef(0);
  const target=useRef({id:offer.id,index:0});
  const [only,setOnly]=useState("");
  const previews=useRef(new Map<string,HTMLImageElement>());
  const cardRoot=useRef<HTMLElement>(null);
  const [readyFor,setReadyFor]=useState("");
  const decoded=useRef(new WeakSet<HTMLImageElement>());
  const initialFrames=useRef<string[]>([]);
  const checkFrames=()=>{
    const frames=initialFrames.current;
    const loaded=frames.filter(key=>{
      const img=previews.current.get(key);
      return img&&decoded.current.has(img);
    });
    if(loaded.length>=2 && (loaded.length>=Math.min(5,frames.length)||
      frames.every(key=>!previews.current.has(key)||loaded.includes(key))))setReadyFor(offer.id);
  };
  const preload=(urls:string[])=>{
    const cache=previews.current;
    for(const url of urls){
      const src=catalogCoverThumbnail(url);
      const existing=cache.get(src);
      if(existing){cache.delete(src);cache.set(src,existing);continue;}
      if(cache.size>=8)cache.delete(cache.keys().next().value!);
      const img=new Image();
      cache.set(src,img);
      img.src=src;
      void img.decode().then(()=>{
        if(cache.get(src)===img && img.naturalWidth>0){
          decoded.current.add(img);
          checkFrames();
        }
      }).catch(()=>{if(cache.get(src)===img){cache.delete(src);checkFrames()}});

    }
  };
  const ahead=(i:number)=>preload([0,1,-1,2,3,4].map(offset=>rankedImages[(i+offset+rankedImages.length)%rankedImages.length]) );
  const prepare=(urls:string[])=>{
    const first=Array.from(new Set(urls.filter(Boolean))).slice(0,5);
    initialFrames.current=first.map(catalogCoverThumbnail);
    preload(first);
    checkFrames();
  };
  const warm=(background=false)=> {

    if(rankedImages.length===1 && extra?.id!==offer.id && pending.current!==offer.id){
      const id=offer.id;
      pending.current=id;
      void fetch('/api/catalog/preview-photos?id='+encodeURIComponent(id))
        .then(r=>{if(!r.ok)throw Error();return r.json()})
        .then((urls:string[])=>{
          if(pending.current!==id)return;
          setExtra({id,urls});
          if(offer.market!=="japan"){
            prepare([rankedImages[0],...urls]);
            return;
          }
          const next=urls.find(url=>url!==rankedImages[0]);
          if(next){const img=new Image();img.src=catalogCoverThumbnail(next)}
        }).catch(()=>{if(pending.current===id)pending.current=""});
    }
    if(only===offer.id || rankedImages.length<2)return;
    if(rankedImages.length===3 && rankedImages.every(url=>url.startsWith("https://i.aleado.ru/")) && index===0){
      void Promise.all(rankedImages.slice(1).map(async url=>{
        const img=new Image();img.src=catalogCoverThumbnail(url);
        try{await img.decode();return img.naturalWidth===128&&img.naturalHeight===96}catch{return false}
      })).then(flags=>{if(flags.every(Boolean))setOnly(offer.id)});
      return;
    }
    if(offer.market!=="japan"){
      if(readyFor!==offer.id)prepare(rankedImages);else if(!background)ahead(index);
      return;
    }
    for(const url of new Set([rankedImages[(index+1)%rankedImages.length],rankedImages[(index+rankedImages.length-1)%rankedImages.length]])){
      const img=new Image();img.fetchPriority="low";img.src=catalogCoverThumbnail(url);
    }
  };
  const warmLatest=useRef(warm);
  warmLatest.current=warm;
  useEffect(()=>{
    const el=cardRoot.current;
    if(!el||offer.market==="japan"||typeof IntersectionObserver==="undefined"||
        !window.matchMedia("(hover:hover) and (pointer:fine)").matches||
        (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData)return;
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){
        observer.disconnect();
        warmLatest.current(true);
      }
    },{rootMargin:"120px"});
    observer.observe(el);
    return ()=>{observer.disconnect();pending.current="";initialFrames.current=[];previews.current.clear()};
  },[offer.id,offer.market,view]);
  const movePhoto=async(step:number)=>{
    const token=++request.current;
    const start=target.current.id===offer.id?target.current.index:index;
    if(offer.market!=="japan"){
      // Never block a click on a remote fetch. Keep relative order among
      // ready thumbnails and include slower images as soon as they arrive.
      for(let offset=1;offset<rankedImages.length;offset++){
        const i=(start+step*offset+rankedImages.length)%rankedImages.length;
        const img=previews.current.get(catalogCoverThumbnail(rankedImages[i]));
        if(!img||!decoded.current.has(img))continue;
        target.current={id:offer.id,index:i};
        setSlide(target.current);
        ahead(i);
        if(step<0)preload([rankedImages[(i-2+rankedImages.length)%rankedImages.length]]);
        return;
      }
      ahead(start);
      return;
    }
    for(let j=1;j<rankedImages.length;j++){
      const i=(start+step*j+rankedImages.length)%rankedImages.length;
      target.current={id:offer.id,index:i};
      if(i===index)return;
      const img=new Image();img.src=catalogCoverThumbnail(rankedImages[i]);
      try{await img.decode()}catch{if(token!==request.current)return;continue}
      if(token!==request.current)return;
      if(rankedImages[i].startsWith("https://i.aleado.ru/")&&img.naturalWidth===128&&img.naturalHeight===96)continue;
      setSlide({id:offer.id,index:i});return;
    }
    target.current={id:offer.id,index};
  };
  const arrows=(offer.market==="japan"||readyFor===offer.id)&&only!==offer.id && rankedImages.length>1 && <PhotoArrows small previous={()=>void movePhoto(-1)} next={()=>void movePhoto(1)}/>;
  const presented = presentCatalogOffer(normalizedOffer);
  const o = { ...presented, marketLabel: catalogMarketLabel(normalizedOffer.market), images: rankedImages };
  const powerDisplay = catalogPowerDisplay(normalizedOffer);
  const powerScenario = readCatalogPowerScenario(normalizedOffer);
  // A saved price scenario is not new auction evidence. Keep discovery labels
  // bound to the original offer; the ordinary normalization path stays intact.
  const powerEvidenceOffer = savedPreview ? offer : normalizedOffer;
  // Public DTOs omit sourceId and private raw volume. Only render the
  // supplier estimate already validated and bound by publicOffer.
  const cardEstimate=offer.japanSupplierPower;
  const cardEstimateHp=offer.market==='japan' && !offer.sourceId && /^aleado-(sold|trades)-/.test(offer.id)
    && cardEstimate?.source==='aleado_catalog' && cardEstimate.offerId===offer.id && cardEstimate.combustionPreviewEligible===true
    && cardEstimate.unit==='hp' && cardEstimate.year===offer.year && cardEstimate.fuel===offer.fuel && cardEstimate.trim===offer.trim
    && Number.isInteger(cardEstimate.hp) && cardEstimate.hp>0 && cardEstimate.hp<=2500 && !offer.powerHp && !offer.powerKw
    ? cardEstimate.hp : undefined;
  const supplierPowerLabel = japanSupplierPowerLabel(powerEvidenceOffer) || (cardEstimateHp ? cardEstimateHp+' л.с. · справочно' : '');
  const unknownJapanPower = japanUnknownPower(powerEvidenceOffer);
  const japanPowerPhase = isAjesJapanOffer(powerEvidenceOffer) ? (unknownJapanPower ? "unknown" : "known") : undefined;
  const japanDiscoveryPowerLabel = supplierPowerLabel || (unknownJapanPower ? "Мощность не указана" : "");
  const japanPowerLabel = supplierPowerLabel || (unknownJapanPower ? "" : japanPowerEstimateLabel(normalizedOffer));
  const powerInfo = powerScenario ? null : recyclingPowerInfo(normalizedOffer);
  const powertrainKind = String(normalizedOffer.powertrainKind || "").toLowerCase();
  const fuelKind = String(normalizedOffer.fuel || o.fuelLabel || "").toLowerCase();
  const isElectric = powertrainKind === "electric" || ["electric", "электро", "электромобиль", "bev"].includes(fuelKind);
  const isElectrified = isElectric || ["series_hybrid", "other_hybrid"].includes(powertrainKind) || /hybrid|гибрид|phev|hev/.test(fuelKind);
  const variantLabel=chinaCardVariant(offer);
  const href = dealerBrowsingHref(cardPathForCity(offer,deliveryCity),dealer);
  const imageUrl = o.images[0] || "";

  /* Imported prices pass the public gate. The separate manager overlay comes
     only from the saved, server-calculated scenario used by the detail page. */
  const visibleRub = retro ? 0 : savedCalculationPreviewRub(savedPreview) || catalogOfferVisibleRub(normalizedOffer);
  useObserveJapanChassis(!publicationWithdrawn(offer)&&(retro||visibleRub||selectionRequired||sellerPricing||isPriceOnRequestDubicarsOffer(normalizedOffer)||isPriceOnRequestMobiledeOffer(normalizedOffer))?offer:null);
  // Defence in depth for an older immutable generation during deployment: the
  // publication gate removes these rows permanently on the next market write,
  // while the card renderer hides them immediately.
  if (!upcoming) {
    if (!retro && !visibleRub && !selectionRequired && !sellerPricing && !isPriceOnRequestDubicarsOffer(normalizedOffer) && !isPriceOnRequestMobiledeOffer(normalizedOffer) && !europeCut && !greenCut && !georgiaCut) return null;
  }
  const displayOffer = {
    ...o,
    ...(upcoming?{aleadoTrade:true,sourcePrice:offer.sourcePrice,sellerPriceRub:offer.sellerPriceRub,auctionDate:offer.auctionDate}:{}),
    deliveryCity: offer.deliveryCity,
    ...(greenCut?{sourceId:offer.sourceId,preparedGreenSelection:offer.preparedGreenSelection,preparedGreenCityPrices:offer.preparedGreenCityPrices}:{}),
    ...(georgiaCut?{preparedGeorgiaSelection:offer.preparedGeorgiaSelection,preparedGeorgiaCityPrices:offer.preparedGeorgiaCityPrices}:{}),
    ...(europeCut?{paidMobilede:true,preparedEuropeSelection:offer.preparedEuropeSelection,preparedEuropeCityPrices:offer.preparedEuropeCityPrices}:{}),
    japanDeliveredPreview: savedPreview ? undefined : offer.japanDeliveredPreview,
    savedCalculationPreview: savedPreview,
    deliveredCalculationPreview: savedPreview ? undefined : offer.deliveredCalculationPreview,
    totalRub: visibleRub || null,
    previousTotalRub: visibleRub ? o.previousTotalRub : null,
    priceDeltaRub: visibleRub ? o.priceDeltaRub : null,
  };
  const snapshot = {
    sourceId: offer.sourceId, offerType: offer.offerType,
    ...(cut?{preparedChinaSelection:offer.preparedChinaSelection,preparedChinaCityPrices:offer.preparedChinaCityPrices}:{}),
    ...(offer.preparedKoreaSelection?{preparedKoreaSelection:offer.preparedKoreaSelection,preparedKoreaCityPrices:offer.preparedKoreaCityPrices}:{}),
    ...(offer.preparedUaeSelection?{preparedUaeSelection:offer.preparedUaeSelection,preparedUaeCityPrices:offer.preparedUaeCityPrices}:{}),
    ...(greenCut?{preparedGreenSelection:offer.preparedGreenSelection,preparedGreenCityPrices:offer.preparedGreenCityPrices}:{}),
    ...(georgiaCut?{preparedGeorgiaSelection:offer.preparedGeorgiaSelection,preparedGeorgiaCityPrices:offer.preparedGeorgiaCityPrices}:{}),
    ...(europeCut?{paidMobilede:true,preparedEuropeSelection:offer.preparedEuropeSelection,preparedEuropeCityPrices:offer.preparedEuropeCityPrices}:{}),
    fuel:normalizedOffer.fuel,powertrainKind:normalizedOffer.powertrainKind,
    japanDeliveredPreview: savedPreview ? undefined : offer.japanDeliveredPreview,
    savedCalculationPreview: savedPreview,
    catalogPricingMode: offer.catalogPricingMode, sellerPriceRub: offer.sellerPriceRub, calculationStatus: offer.calculationStatus, catalogKind: offer.catalogKind,
    id: o.id, title: o.title, price: visibleRub || null, totalRub: visibleRub || null, previousTotalRub: displayOffer.previousTotalRub,
    priceDeltaRub: displayOffer.priceDeltaRub, priceChangedAt: o.priceChangedAt, sourcePrice: o.sourcePrice,
    sourceCurrency: o.sourceCurrency, calculationSnapshot: o.calculationSnapshot, imageUrl, year: o.year,
    mileageKm: o.mileageKm, market: normalizedOffer.market, marketLabel: o.marketLabel, auctionDate: o.auctionDate, auctionGrade: o.auctionGrade, japanExportRestriction: o.japanExportRestriction, href,
  };
  const mediaHeight = dense ? "h-24 sm:h-40 md:h-44" : compact ? "h-36 sm:h-44" : "h-44 sm:h-52";
  const tagClass = dense ? "flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/[0.05] px-1.5 py-1 sm:gap-1.5 sm:px-2.5 sm:py-1.5" : "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.05] px-2.5 py-1.5";
  const priceLabel = o.year ? `${o.year} г.` : "Год уточняется";
  const previewEngineCc = o.engineCc || offer.japanDeliveredPreview?.engineCc;
  const advertisedVolume=georgiaCut&&!previewEngineCc&&!isElectric?georgiaAdvertisedVolume(offer):undefined;
  const advertisedFuel=georgiaCut&&!isElectric&&!normalizedOffer.fuel?georgiaAdvertisedFuel(offer):undefined;
  const engineLabel = advertisedFuel ? [previewEngineCc ? `${previewEngineCc} см³` : advertisedVolume ? `≈ ${advertisedVolume}` : '',`${advertisedFuel} по объявлению`].filter(Boolean).join(' · ') : previewEngineCc ? `${previewEngineCc} см³` : isElectric ? "Электромотор" :
    advertisedVolume ? ["≈ "+advertisedVolume,o.fuelLabel].filter(Boolean).join(" · ") : o.fuelLabel;
  const japanDriveLabel = normalizedOffer.market === "japan" && o.driveLabel && o.driveLabel !== "уточняется" ? o.driveLabel : null;
  const auctionPriceJpy=normalizedOffer.market==='japan'&&offer.japanCatalogPriceOrder==='auction'
    &&Number.isFinite(offer.japanAuctionPriceJpy)&&offer.japanAuctionPriceJpy>0?offer.japanAuctionPriceJpy:null;

  if(publicationWithdrawn(offer))return null;
  if(hidden===offer.id && expires<=Date.now())return null;
  if(view==="list") return <article ref={cardRoot} className="ac-catalog-list-row" data-catalog-body-type={catalogBodyType(normalizedOffer)||undefined} data-japan-power-phase={japanPowerPhase} data-japan-auction-price-jpy={auctionPriceJpy} data-green-corner={isGreenCornerOffer(offer)?"true":undefined}>
    <div className="ac-catalog-list-link">
      <div onPointerEnter={()=>warm()} onFocus={()=>warm()} className="ac-list-photo relative group"><IntentPrefetchLink href={href} eager={eagerPrefetch} className="block h-full w-full">{imageUrl?<CatalogCover key={offer.id} src={rankedImages[index]} alt={o.title} eager={eagerPrefetch} compact/>:<span>Нет фото</span>}</IntentPrefetchLink>{arrows}</div>
      <div className="ac-list-identity"><IntentPrefetchLink href={href} eager={eagerPrefetch}><strong>{o.title}</strong></IntentPrefetchLink><span>{retro?"Ретро · ":""}{priceLabel} · {o.marketLabel}</span>{normalizedOffer.auctionName&&<small title={String(normalizedOffer.auctionName)}>Аукцион · {String(normalizedOffer.auctionName)}</small>}</div>
      <div className="ac-list-body"><span>{normalizedOffer.market==="japan"&&!isGreenCornerOffer(offer)?`Лот ${o.lotNumber||"уточняется"}`:o.transmissionLabel==="уточняется"?"КПП уточняется":o.transmissionLabel}</span>{(o.operational?.chassisCode||o.chassisCode)?<ChassisCopy code={String(o.operational?.chassisCode||o.chassisCode)}/>:<small>{o.bodyLabel&&o.bodyLabel!=="уточняется"?o.bodyLabel:"Кузов уточняется"}</small>}</div>
      <div className="ac-list-engine"><span>{engineLabel}</span><small data-japan-supplier-power={supplierPowerLabel?"true":undefined} data-japan-power-unknown={unknownJapanPower||undefined}>{japanDiscoveryPowerLabel||(powerScenario?`${Math.round(powerScenario.horsepower)} л.с. · уточнить`:o.powerHp?`${Number(o.powerHp).toLocaleString("ru-RU")} л.с.`:japanPowerLabel||powerDisplay?.thirtyMinuteLabel||"Мощность уточняется")}</small>{japanDriveLabel?<small data-japan-drive={o.drive} aria-label={`Привод: ${japanDriveLabel}`}><span className="inline-flex items-center gap-1.5"><SpecIcon name="drive" className="h-3.5 w-3.5 shrink-0"/><span>{japanDriveLabel}</span></span></small>:<small>{o.driveLabel==="уточняется"?"Привод уточняется":o.driveLabel}</small>}</div>
      <div className="ac-list-mileage"><span>{Number.isFinite(o.mileageKm)?`${Number(o.mileageKm).toLocaleString("ru-RU")} км`:"Пробег уточняется"}</span></div>
      <div className="ac-list-price">{selectionRequired?<strong>Выбрать модификацию</strong>:<CatalogPrice showSaleDate offer={displayOffer} label="" dense deliveryCity={deliveryCity} priceClassName="text-[18px]"/>}</div>
    </div><FavoriteToggle offerId={o.id} compact snapshot={snapshot} className="ac-list-favorite"/>
  </article>;
  return (
    <article ref={cardRoot} onPointerEnter={()=>warm()} onFocus={()=>warm()} data-catalog-body-type={catalogBodyType(normalizedOffer)||undefined} data-japan-power-phase={japanPowerPhase} data-japan-auction-price-jpy={auctionPriceJpy} data-green-corner={isGreenCornerOffer(offer) ? "true" : undefined} className="ac-catalog-card group relative min-w-0 overflow-visible rounded-[1.35rem] bg-white/[0.045]">
      <IntentPrefetchLink href={href} eager={eagerPrefetch} className="block overflow-hidden rounded-[1.35rem]">
        <div data-auction-media={upcoming||undefined} className={`relative overflow-hidden bg-white/[0.04] ${mediaHeight}`}>

          {imageUrl ? <CatalogCover key={offer.id} src={rankedImages[index]} alt={o.title} eager={eagerPrefetch} compact={dense} /> : <div className="flex h-full items-center justify-center text-xs font-black text-white/35 sm:text-sm">{(normalizedOffer.market==='europe'||String(o.id).startsWith('aleado-sold-'))?'Нет фото':'Фото загружается'}</div>}
          {retro&&<span className="absolute right-3 top-3 z-10 rounded-full bg-[#20242c] px-3 py-1 text-xs font-bold text-white" data-retro-badge>Ретро</span>}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/42 to-transparent sm:h-24" />
          <div className={`ac-on-image absolute font-black normal-case tracking-normal text-white/90 ${dense ? "left-2 top-2 text-[8px] sm:left-3 sm:top-3 sm:text-[10px]" : "left-3 top-3 text-[10px]"}`}><span className="md:hidden">{isGreenCornerOffer(offer) ? "Зелёный угол" : o.marketLabel}</span><span className="hidden items-center gap-2 md:inline-flex"><CatalogMarketFlag market={normalizedOffer.market} className="h-4 w-6" /><span>{isGreenCornerOffer(offer) ? "Зелёный угол" : o.marketLabel}</span></span></div>
          <div className="ac-on-image absolute bottom-2 left-2 right-2 text-white sm:bottom-3 sm:left-3 sm:right-3">
            <div className={`line-clamp-2 min-w-0 font-black leading-[1.04] tracking-[-0.03em] text-white drop-shadow-[0_2px_15px_rgba(0,0,0,.7)] ${dense ? "text-[12px] sm:text-[17px] sm:leading-[1.08]" : "text-[16px] leading-[1.08]"}`}>{o.title}</div>
          </div>
        </div>
        <div className={`ac-catalog-card-body ${dense ? "p-2.5 sm:p-3.5" : "p-3.5"}`}>
          {variantLabel ? <div className="mb-2" data-china-variant>
            <p title={variantLabel} className="truncate text-[11px] font-semibold leading-snug text-white/80 sm:text-xs">{variantLabel}</p>
          </div> : null}
          {selectionRequired ? <div><p className="text-xs text-white/55">{priceLabel}</p><p className="mt-1 text-base font-black text-white">Выбрать модификацию</p></div> : <CatalogPrice offer={displayOffer} label={priceLabel} dense={dense} deliveryCity={deliveryCity} priceClassName={dense ? "text-[15px] sm:text-[20px] md:text-[22px]" : "text-[20px] sm:text-[22px]"} />}
          <div className={`${powerInfo?.borderline ? powerStyles.wrapChips : ""} flex flex-nowrap overflow-x-auto whitespace-nowrap font-bold text-white/58 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${dense ? "mt-2 gap-1 text-[8px] sm:mt-3 sm:gap-2 sm:text-[11px]" : "mt-3 gap-2 text-[11px]"}`}>
            {japanDriveLabel ? <span className={tagClass} data-japan-drive={o.drive} title="Привод" aria-label={`Привод: ${japanDriveLabel}`}><SpecIcon name="drive" className={dense ? "h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" : "h-3.5 w-3.5 shrink-0"}/><span>{japanDriveLabel}</span></span> : null}
            <span className={tagClass} data-catalog-mileage title={Number.isFinite(o.mileageKm)&&o.mileageKm>=0?'Пробег':'Пробег не указан'} aria-label={Number.isFinite(o.mileageKm)&&o.mileageKm>=0?`Пробег: ${new Intl.NumberFormat('ru-RU').format(o.mileageKm)} км`:'Пробег не указан'}><MileageIcon dense={dense}/><span>{Number.isFinite(o.mileageKm)&&o.mileageKm>=0?`${new Intl.NumberFormat('ru-RU').format(o.mileageKm)} км`:'—'}</span></span>
            <span className={tagClass}><EngineIcon dense={dense} fuel={!previewEngineCc && !isElectric} electric={isElectric} /><span>{engineLabel}</span></span>
            {japanDiscoveryPowerLabel
              ? <span className={tagClass} data-japan-supplier-power={supplierPowerLabel?"true":undefined} data-japan-power-unknown={unknownJapanPower||undefined} title={supplierPowerLabel?"Мощность в л.с. по данным поставщика; расчётная мощность проверяется отдельно":undefined}><PowerIcon dense={dense}/><span>{japanDiscoveryPowerLabel}</span></span>
              : powerScenario
              ? <span className={`${tagClass} border border-amber-400/35 bg-amber-400/10 text-amber-100`} title="Предварительная мощность — можно изменить в карточке автомобиля"><PowerIcon dense={dense} /><span>{Math.round(powerScenario.horsepower)} л.с. · уточнить</span></span>
              : isElectrified && o.powerKw
              ? <span className={tagClass}><PowerIcon dense={dense} /><RecyclingPowerLabel hpLabel={o.powerHp ? `${Number(o.powerHp).toLocaleString("ru-RU", {maximumFractionDigits:2})} л.с.` : ""} info={null} kw={o.powerKw} showKw /></span>
              : o.powerHp
              ? <span className={`${tagClass} ${powerInfo?.borderline ? powerStyles.warningChip : ""}`} title={powerInfo?.reason} data-recycling-power-chip={powerInfo?.borderline || undefined}><PowerIcon dense={dense} /><RecyclingPowerLabel hpLabel={`${Number(o.powerHp).toLocaleString("ru-RU", {maximumFractionDigits:2})} л.с.`} info={powerInfo} kw={o.powerKw} showKw={Boolean(o.powerKw)} /></span>
              : japanPowerLabel ? <span className={tagClass} data-japan-supplier-power={supplierPowerLabel?"true":undefined} title={supplierPowerLabel?"Мощность в л.с. по данным поставщика; расчётная мощность проверяется отдельно":"Предварительные данные мощности; проверьте по документам"}><PowerIcon dense={dense}/><span>{japanPowerLabel}</span></span>
              : !isElectrified ? <span className={tagClass}><PowerIcon dense={dense} /><span>Мощность уточняется</span></span> : null}
            {powerDisplay ? <span className={tagClass} title={powerDisplay.sourceLabel}><ThirtyMinuteIcon dense={dense} /><span>{powerDisplay.thirtyMinuteLabel}</span></span> : null}
            {powerDisplay?.utilizationLabel ? <span className={tagClass} title="Мощность, по которой рассчитывается утилизационный сбор"><ThirtyMinuteIcon dense={dense} /><span>{powerDisplay.utilizationLabel}</span></span> : null}
          </div>
        </div>
      </IntentPrefetchLink>
      {arrows && <div className={`pointer-events-none absolute inset-x-0 top-0 ${mediaHeight}`}>{arrows}</div>}
      <FavoriteToggle offerId={o.id} compact snapshot={snapshot} className={`ac-on-image absolute z-20 bg-black/52 text-red-400 backdrop-blur-md hover:bg-black/68 ${dense ? "right-2 top-2 h-8 w-8 sm:right-3 sm:top-3 sm:h-10 sm:w-10 [&>svg]:h-5 [&>svg]:w-5 sm:[&>svg]:h-[22px] sm:[&>svg]:w-[22px]" : "right-3 top-3"}`} />
    </article>
  );
}

