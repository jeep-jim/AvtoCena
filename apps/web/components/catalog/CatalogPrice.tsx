"use client";
import {CalculatedAuctionPrice} from "./PriceTrend";
import {isPriceOnRequestMobiledeOffer} from '@/lib/catalog/mobilede-owner-policy';
import {isPriceOnRequestDubicarsOffer} from "@/lib/catalog/dubicars-owner-policy";
import {isRetroOffer} from "@/lib/catalog/retro-offer";
import { isGreenCornerOffer } from "../../lib/catalog/green-corner-contract";
import { isElectrifiedPrice } from "../../lib/catalog/electrified-price";
import { useSelectedCity } from "../../lib/location/selected-city";
import { priceCardForCity } from "../../lib/catalog/card-city-delivery";
import { isSellerPricedOffer } from "@/lib/catalog/seller-price-contract";
import { PreliminaryPrice } from "@/components/catalog/PreliminaryPrice";
import { PriceTrend } from "@/components/catalog/PriceTrend";
import { isCatalogPowerScenario } from "@/lib/catalog/power-scenario";
import { SellerPrice } from "./SellerPrice";

function CatalogPriceContent({
  offer,
  label,
  dense = false,
  priceClassName = "text-[22px]",
  deliveryCity = "",showSaleDate=false,
}: {
  offer: any;
  label: string;
  dense?: boolean;
  priceClassName?: string;
  deliveryCity?: string;showSaleDate?:boolean;
}) {
  if (offer.deliveredCalculationPreview && !offer.savedCalculationPreview && !(offer.market === "japan" && !isGreenCornerOffer(offer))) return <PriceTrend offer={offer} label={label} statusLabel={offer.deliveredCalculationPreview.power30Precedent ? "Предварительно · мощность по близкой версии" : "Расчёт под ключ"} dense={dense} priceClassName={priceClassName} />;
  if (offer.savedCalculationPreview?.power30Precedent) return <PriceTrend offer={offer} label={label} statusLabel="Предварительно · мощность по близкой версии" dense={dense} priceClassName={priceClassName} />;
  if (isGreenCornerOffer(offer)) {
    const preview = !offer.savedCalculationPreview && Number(offer.japanDeliveredPreview?.totalRub) > 0 ? offer.japanDeliveredPreview : null;
    if (preview || offer.savedCalculationPreview || !isSellerPricedOffer(offer) && Number(offer.totalRub) > 0) {
      const stock = preview ? {...offer, totalRub:preview.totalRub, calculationSnapshot:{...offer.calculationSnapshot, currencyRate:preview.currencyRate || offer.calculationSnapshot?.currencyRate}} : offer;
      return <PriceTrend offer={stock} label={label} statusLabel="В наличии" dense={dense} priceClassName={priceClassName} />;
    }
  }
  if (offer.savedCalculationPreview) return offer.market === "japan" && !isGreenCornerOffer(offer)
    ? <CalculatedAuctionPrice showSaleDate={showSaleDate} offer={offer} label={label} dense={dense} priceClassName={priceClassName} />
    : <PriceTrend offer={offer} label={label} dense={dense} priceClassName={priceClassName} />;
  if (offer.market === "japan" && !isGreenCornerOffer(offer) && Number(offer.japanDeliveredPreview?.totalRub) > 0) return <div title="Предварительная стоимость под ключ по данным аукциона"><CalculatedAuctionPrice showSaleDate={showSaleDate} offer={{...offer, totalRub: offer.japanDeliveredPreview.totalRub, calculationSnapshot:{...offer.calculationSnapshot,currencyRate:offer.japanDeliveredPreview.currencyRate||offer.calculationSnapshot?.currencyRate}}} label={label} dense={dense} priceClassName={priceClassName} /></div>;
  if (isSellerPricedOffer(offer)) return <SellerPrice showSaleDate={showSaleDate} deliveryCity={deliveryCity} offer={offer} panel={false} dense={dense} label={label} priceClassName={priceClassName} />;
  const totalRub = Number(offer?.totalRub || 0);
  const japanAuction = !isGreenCornerOffer(offer) && (String(offer?.market || "").toLowerCase() === "japan"
    || /япони/i.test(String(offer?.marketLabel || "")));
  const highlightElectrified = isElectrifiedPrice(offer);

  if (totalRub > 0) {
    if (japanAuction) return <CalculatedAuctionPrice showSaleDate={showSaleDate} offer={offer} label={label} dense={dense} priceClassName={priceClassName} />;
    const preliminary = isCatalogPowerScenario(offer)
      || String(offer?.calculationStatus || "") === "preliminary_power_pending"
      || offer?.calculationSnapshot?.pricingConfidence === "preliminary";
    if (preliminary) return <PreliminaryPrice offer={offer} label={label} dense={dense} priceClassName={priceClassName} highlightElectrified={highlightElectrified} />;
    return <PriceTrend offer={offer} label={label} dense={dense} priceClassName={priceClassName} highlightElectrified={highlightElectrified} />;
  }

  return (
    <div className="ac-price-trend relative min-w-0">
      <div className={`${dense ? "text-[8px] sm:text-[10px]" : "text-[10px]"} ac-price-trend-label min-w-0 font-black normal-case tracking-normal text-[var(--ac-text)]`}>
        {label}
      </div>
      <div className={`${dense ? "mt-1 sm:mt-1.5" : "mt-1.5"} flex min-w-0 items-end justify-between`}>
        <div className={`ac-price ac-price--flat min-w-0 whitespace-nowrap font-black leading-none tracking-[-0.05em] ${priceClassName}`}>
          Цена по запросу
        </div>
      </div>
    </div>
  );
}

type CatalogPriceProps=Parameters<typeof CatalogPriceContent>[0];

function SelectedCityPrice(props:CatalogPriceProps){
 const selection = props.offer?.preparedEuropeSelection || props.offer?.preparedGeorgiaSelection || props.offer?.preparedGreenSelection || props.offer?.preparedChinaSelection || props.offer?.preparedKoreaSelection || props.offer?.preparedUaeSelection;
 const initialCity = selection?.version === 1 && typeof selection.city === "string" ? selection.city
  : props.offer?.market === "japan" && !isGreenCornerOffer(props.offer) && typeof props.offer.deliveryCity === "string" ? props.offer.deliveryCity : "";
 const city=useSelectedCity(initialCity);
 return <PriceForCity {...props} deliveryCity={city}/>;
}

function PriceForCity(props:CatalogPriceProps){
 const city=props.deliveryCity;
 if(isPriceOnRequestDubicarsOffer(props.offer)||isPriceOnRequestMobiledeOffer(props.offer))return <div data-price-on-request>{props.label&&<p className="text-xs text-[var(--ac-muted)]">{props.label}</p>}<p className={`mt-1 font-black ${props.priceClassName||"text-[22px]"}`}>Цена по запросу</p></div>;
 if(isRetroOffer(props.offer))return <div data-retro-price>{props.label&&<p className="text-xs text-[var(--ac-muted)]">{props.label}</p>}<p className={`mt-1 font-black ${props.priceClassName||"text-[22px]"}`}>Цена по запросу</p></div>;
 const priced = priceCardForCity(props.offer,city);
 return <CatalogPriceContent {...props} offer={priced.offer} deliveryCity={city} />;
}

export function CatalogPrice(props:CatalogPriceProps){
 const lot=props.offer;
 if(lot.aleadoTrade===true){
  const value=Number(lot.sellerPriceRub)>0?Number(lot.sellerPriceRub).toLocaleString('ru-RU')+' ₽':
    Number(lot.sourcePrice)>0?Number(lot.sourcePrice).toLocaleString('ru-RU')+' ¥':'';
  const day=String(lot.auctionDate).slice(0,10).split('-').reverse().join('.');
  return <div><strong className="text-base font-black tabular-nums sm:text-xl">{value||'Аукцион '+day}</strong>
   <p className="text-xs text-[var(--ac-muted)]">{value?'Стартовая цена · '+day:'Стартовая цена не объявлена'}</p></div>;
 }
 return props.deliveryCity===undefined ? <SelectedCityPrice {...props}/> : <PriceForCity {...props}/>;
}
