import {auctionSaleDateLabel} from "../../lib/catalog/auction-sale-period";
import { isElectrifiedPrice } from "../../lib/catalog/electrified-price";
import { JapanAuctionBadges } from "./JapanAuctionBadges";
import { japanSanctionsDescription, type JapanSanctionsDisplayOffer } from "../../lib/catalog/japan-sanctions-display";

type AuctionCardPriceProps = {
  showSaleDate?:boolean;
  priceDirection?: "up" | "down";
  offer: JapanSanctionsDisplayOffer & { auctionDate?:unknown; fuelLabel?: unknown; totalRub?: number | null; auctionGrade?: unknown };
  label: string;
  dense?: boolean;
  interactiveGrade?: boolean;
  priceClassName?: string;
};

export function AuctionCardPrice({ offer, label, priceDirection, showSaleDate=false,dense = false, interactiveGrade = false, priceClassName = "text-[22px]" }: AuctionCardPriceProps) {
  const totalRub = Number(offer?.totalRub || 0);
  const sanctionsVisible = Boolean(japanSanctionsDescription(offer));
  return <div className={`ac-auction-card-price relative min-w-0 ${interactiveGrade ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3" : ""}`}>
    <div className={`${dense ? "text-[8px] sm:text-[10px]" : "text-[10px]"} ${interactiveGrade ? "col-start-1 row-start-1" : ""} flex min-w-0 items-center justify-between gap-1 font-black text-[var(--ac-text)]`}><span className="ac-price-trend-label shrink-0 whitespace-nowrap">{label}</span>{!interactiveGrade && !sanctionsVisible ? <span className={`shrink-0 whitespace-nowrap ${showSaleDate ? "text-center" : "text-right"} font-bold text-[var(--ac-muted)]`}>{showSaleDate&&auctionSaleDateLabel(offer.auctionDate)&&<time className="hidden md:block text-[10px] font-medium leading-[1.4] tabular-nums" dateTime={String(offer.auctionDate).slice(0,10)}>{auctionSaleDateLabel(offer.auctionDate)}</time>}Лот продан</span> : null}</div>
    <div className={`${dense ? "mt-1 gap-1 sm:mt-1.5 sm:gap-3" : "mt-1.5 gap-3"} flex min-w-0 flex-wrap items-end justify-between ${interactiveGrade ? "col-start-1 row-start-2" : ""}`}>
      <div className={`ac-price ${priceDirection ? `ac-price--${priceDirection}` : `ac-price--flat ${isElectrifiedPrice(offer) ? "ac-price--electrified" : ""}`} min-w-0 font-black leading-none tracking-[-0.05em] text-[var(--ac-text)] ${totalRub ? "whitespace-nowrap" : "break-words"} ${priceClassName}`}>
        {totalRub ? <><span>{new Intl.NumberFormat("ru-RU").format(Math.round(totalRub))}</span><span className="ml-[0.18em] inline-block translate-y-[-0.03em] text-[0.58em] tracking-[-0.02em]">₽</span></> : "Цена по запросу"}
      </div>
      {!interactiveGrade ? <JapanAuctionBadges offer={offer} dense={dense} /> : null}
    </div>
    {interactiveGrade ? <div className="col-start-2 row-start-1 row-span-2 flex items-center justify-center"><JapanAuctionBadges offer={offer} dense={dense} interactive /></div> : null}
  </div>;
}
