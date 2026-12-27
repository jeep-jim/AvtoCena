"use client";
import {hasPreparedGreenPresentation} from "../../lib/catalog/green-prepared-guard";

import { isElectrifiedPrice } from "../../lib/catalog/electrified-price";
import { useTapActivation } from "./useTapActivation";

import { useEffect, useMemo, useRef, useState, type SyntheticEvent, type WheelEvent as ReactWheelEvent } from "react";
import {PublicSheet} from "../ui/PublicSheet";
import { loadPublicRates, subscribePublicRates } from "../../lib/catalog/public-rates-client";
import { isGreenCornerOffer } from "../../lib/catalog/green-corner-contract";
import { JapanAuctionBadges } from "./JapanAuctionBadges";
import { AuctionCardPrice } from "./AuctionCardPrice";
import type { JapanExportRestriction } from "../../lib/catalog/japan-export-restriction";

export type RateHistoryPoint = { date: string; effectiveRate: number };
export type PublicCurrencyRate = {
  invoiceCnyRate?: number;
  currency: string;
  rateSource?: string;
  effectiveRate: number;
  previousEffectiveRate?: number;
  rateDelta?: number;
  rateDate?: string;
  previousRateDate?: string;
  history?: RateHistoryPoint[];
};

type CurrencyRateLike = Partial<PublicCurrencyRate> & { sourcePrice?: number; calculatedEffectiveRate?: number };
type ChartPoint = RateHistoryPoint;
type PriceLike = {
  preparedGeorgiaSelection?:{version:number;generationId:string;city?:string};
  preparedGreenSelection?:{version:number;generationId:string;city?:string};
  id?: string; sourceId?: string; offerType?: string;
  fuel?: string | null; fuelLabel?: string | null; powertrainKind?: string | null;
  market?: string | null;
  auctionDate?: string | null;
  auctionGrade?: string | null;
  japanExportRestriction?: JapanExportRestriction;
  totalRub?: number | null;
  previousTotalRub?: number | null;
  priceDeltaRub?: number | null;
  priceChangedAt?: string;
  sourcePrice?: number | null;
  sourceCurrency?: string | null;
  calculationSnapshot?: { currencyRate?: CurrencyRateLike } | null;
};
type LiveRate = Required<Pick<PublicCurrencyRate, "currency" | "effectiveRate">> & PublicCurrencyRate;
export type PriceTrendDirection = "up" | "down";
export type PriceTrendValue = { direction: PriceTrendDirection; deltaRub: number; formattedDelta: string };

const RATE_ORDER = ["JPY", "CNY", "KRW", "AED", "EUR", "GEL", "USD", "GBP", "PLN", "CHF", "SEK", "NOK", "DKK", "HUF", "CZK"];
const RATE_META: Record<string, { label: string; nominal: number; country: string }> = {
  JPY: { label: "Японская иена", nominal: 100, country: "Япония" },
  CNY: { label: "Китайский юань", nominal: 1, country: "Китай" },
  KRW: { label: "Южнокорейская вона", nominal: 1000, country: "Южная Корея" },
  AED: { label: "Дирхам ОАЭ", nominal: 1, country: "ОАЭ" },
  EUR: { label: "Евро", nominal: 1, country: "Европа" },
  GEL: { label: "Грузинский лари", nominal: 1, country: "Грузия" },
  USD: { label: "Доллар США", nominal: 1, country: "США" },
  GBP: { label: "Фунт стерлингов", nominal: 1, country: "Великобритания" },
  PLN: { label: "Польский злотый", nominal: 1, country: "Польша" },
  CHF: { label: "Швейцарский франк", nominal: 1, country: "Швейцария" },
  SEK: { label: "Шведская крона", nominal: 1, country: "Швеция" },
  NOK: { label: "Норвежская крона", nominal: 1, country: "Норвегия" },
  DKK: { label: "Датская крона", nominal: 1, country: "Дания" },
  HUF: { label: "Венгерский форинт", nominal: 1, country: "Венгрия" },
  CZK: { label: "Чешская крона", nominal: 1, country: "Чехия" },
};

export function currencyName(currency: string) {
  const code = currency.toUpperCase();
  return RATE_META[code]?.label || code;
}

// Only the source vehicle price follows this currency. Ruble fees stay fixed.
export function priceAtCurrencyRate(priceRub: number, sourcePrice: number, savedRate: number, selectedRate: number) {
  if (![priceRub, sourcePrice, savedRate, selectedRate].every(value => Number.isFinite(value) && value > 0)) return 0;
  return Math.round(priceRub + sourcePrice * (selectedRate - savedRate));
}

function loadLiveRates(): Promise<Record<string, LiveRate>> {
  return loadPublicRates().then(rates => Object.fromEntries(
    rates.map(rate => [String(rate.currency).toUpperCase(), rate]),
  )).catch(() => ({}));
}

function money(value: number) {
  return new Intl.NumberFormat("ru-RU").format(Math.round(value));
}

function finiteNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function savedPriceDelta(offer: PriceLike) {
  const current = Number(offer.totalRub || 0);
  const explicitDelta = Number(offer.priceDeltaRub || 0);
  const previous = Number(offer.previousTotalRub || 0);
  return explicitDelta || (current && previous ? current - previous : 0);
}

function currencyDelta(offer: PriceLike) {
  const sourcePrice = Number(offer.calculationSnapshot?.currencyRate?.sourcePrice || offer.sourcePrice || 0);
  const rate = offer.calculationSnapshot?.currencyRate;
  const effectiveRate = Number(rate?.effectiveRate || 0);
  const previousEffectiveRate = Number(rate?.previousEffectiveRate || 0);
  const explicitRateDelta = finiteNumber(rate?.rateDelta);
  const rateDelta = Math.abs(explicitRateDelta) > 1e-9 ? explicitRateDelta : effectiveRate && previousEffectiveRate ? effectiveRate - previousEffectiveRate : 0;
  if (!Number.isFinite(rateDelta) || Math.abs(rateDelta) < 1e-9) return 0;
  return sourcePrice > 0 && Number.isFinite(sourcePrice) ? Math.round(sourcePrice * rateDelta) : 0;
}

function formatDelta(value: number) {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000) return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(absolute / 1_000_000)}M`;
  if (absolute >= 1_000) return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(absolute / 1_000)}K`;
  return money(absolute);
}

// Display the last two publications from one rate source. Keep the quote's
// original rate separately: changing the indicator must not rewrite its total.
let chinaRequest:Promise<PublicCurrencyRate|null>|undefined;
let chinaExpiry=0;
function chinaRate(){
  if(!chinaRequest||Date.now()>=chinaExpiry){
    chinaExpiry=Date.now()+60000;
    chinaRequest=fetch('/api/catalog/china-rate').then(r=>r.ok?r.json():null).catch(()=>null);
  }
  return chinaRequest;
}

export function currentCurrencyRate(stored: CurrencyRateLike, live: PublicCurrencyRate | null): CurrencyRateLike {
  if(stored.rateSource==='vtb_online'){
    const fresh=live?.rateSource==='vtb_online' && live.currency==='CNY' &&
      Date.parse(live.rateDate||'')>=Date.parse(stored.rateDate||'') ? live : null;
    const changed=fresh && fresh.effectiveRate!==stored.effectiveRate;
    const previousEffectiveRate=fresh?.previousEffectiveRate ?? (changed?stored.effectiveRate:stored.previousEffectiveRate);
    const previousRateDate=fresh?.previousRateDate ?? (changed?stored.rateDate:stored.previousRateDate);
    const effectiveRate=fresh?.effectiveRate??stored.effectiveRate;
    return {...stored,...fresh,calculatedEffectiveRate:stored.effectiveRate,history:[],
      previousEffectiveRate,previousRateDate,rateDelta:effectiveRate&&previousEffectiveRate?effectiveRate-previousEffectiveRate:0};
  }
  const compatible = live && String(stored.currency || live.currency).toUpperCase() === live.currency.toUpperCase()
    && (!stored.rateSource || stored.rateSource.startsWith("cbr"))
    && (!live.rateSource || live.rateSource.startsWith("cbr"));
  const latest = compatible && String(live.rateDate || "") >= String(stored.rateDate || "") ? live : stored;
  // A partial feed for the same official quote may omit the preceding date.
  const sameQuote = latest !== stored && latest.rateDate === stored.rateDate
    && latest.effectiveRate === stored.effectiveRate;
  const history = normalizedHistory(latest);
  const points = sameQuote && history.length === 1 ? normalizedHistory(stored) : history;
  const current = points.at(-1), previous = points.at(-2);
  return {...stored, ...latest,
    calculatedEffectiveRate: stored.calculatedEffectiveRate || stored.effectiveRate,
    sourcePrice: stored.sourcePrice,
    ...(current ? {effectiveRate: current.effectiveRate, rateDate: current.date,
      previousEffectiveRate: previous?.effectiveRate, previousRateDate: previous?.date,
      rateDelta: previous ? current.effectiveRate - previous.effectiveRate : 0, history: points} : {})};
}

export function withLiveRate(offer: PriceLike, liveRate: LiveRate | null): PriceLike {
  if(hasPreparedGreenPresentation(offer))return offer;
  const stored = offer.calculationSnapshot?.currencyRate || {};
  const currency = String(offer.sourceCurrency || stored.currency || "").toUpperCase();
  if (!currency) return offer;
  const rate = currentCurrencyRate({...stored, currency}, liveRate);
  return {...offer, calculationSnapshot: {...offer.calculationSnapshot, currencyRate: rate}};
}

// A bank invoice and a reference series have distinct bases. Never subtract
// one from the other or overwrite the stored offer / payment calculation.
export function chinaDisplayTrend(offer:PriceLike,official:PublicCurrencyRate|null):PriceLike {
  const bank=offer.calculationSnapshot?.currencyRate;
  if(bank?.rateSource!=='vtb_online'||bank.currency!=='CNY'||!bank.effectiveRate||
     currencyDelta(offer)||official?.currency!=='CNY'||(official.rateSource&&!official.rateSource.startsWith('cbr')))return offer;
  const reference=currentCurrencyRate({currency:'CNY',sourcePrice:bank.sourcePrice||offer.sourcePrice||undefined},official);
  if(!reference.previousEffectiveRate||!reference.previousRateDate||!reference.rateDate||
     reference.previousRateDate>=reference.rateDate)return offer;
  return {...offer,calculationSnapshot:{...offer.calculationSnapshot,currencyRate:{
    ...reference,invoiceCnyRate:bank.calculatedEffectiveRate||bank.effectiveRate
  }}};
}

export function resolvePriceTrend(offer: PriceLike): PriceTrendValue | null {
  const current = Number(offer.totalRub || 0);
  const delta = offer.sourceCurrency || offer.calculationSnapshot?.currencyRate ? currencyDelta(offer) : savedPriceDelta(offer);
  if (!current || !Number.isFinite(delta) || Math.abs(delta) < 1) return null;
  return { direction: delta < 0 ? "down" : "up", deltaRub: delta, formattedDelta: formatDelta(delta) };
}

function DirectionArrowSvg({ direction, className = "" }: { direction: PriceTrendDirection; className?: string }) {
  const down = direction === "down";
  return <svg className={className} width="38" height="29" viewBox="0 0 38 29" fill="none" aria-hidden="true">
    <path d={down ? "M3 5L11.5 13.5L18 9L34 25" : "M3 25L11.5 16.5L18 21L34 5"} stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <path d={down ? "M25 25H34V16" : "M25 5H34V14"} stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function TrendArrow({ direction, className = "" }: { direction: PriceTrendDirection; className?: string }) {
  return <DirectionArrowSvg direction={direction} className={className} />;
}

export function RateDirectionIcon({ direction, className = "" }: { direction: PriceTrendDirection; className?: string }) {
  return <DirectionArrowSvg direction={direction} className={className} />;
}

export function CurrencyFlag({ currency, className = "h-4 w-6" }: { currency: string; className?: string }) {
  const code = String(currency || "").toUpperCase();
  const common = `block shrink-0 overflow-hidden rounded-[4px] border border-black/10 shadow-[0_1px_2px_rgba(0,0,0,.12)] ${className}`;
  if (code === "JPY") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Японии"><rect width="28" height="20" fill="#fff" /><circle cx="14" cy="10" r="5" fill="#bc002d" /></svg>;
  if (code === "CNY") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Китая"><rect width="28" height="20" fill="#de2910" /><polygon points="6,3 7.1,5.4 9.8,5.6 7.7,7.3 8.4,10 6,8.5 3.6,10 4.3,7.3 2.2,5.6 4.9,5.4" fill="#ffde00" /><circle cx="12" cy="4" r=".8" fill="#ffde00" /><circle cx="14" cy="7" r=".8" fill="#ffde00" /><circle cx="13" cy="11" r=".8" fill="#ffde00" /></svg>;
  if (code === "KRW") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Южной Кореи"><rect width="28" height="20" fill="#fff" /><circle cx="14" cy="10" r="4.2" fill="#cd2e3a" /><path d="M9.8 10a4.2 4.2 0 0 0 8.4 0c-2.1-1.9-4.2 1.9-6.3 0-1.05-.95-1.4-.95-2.1 0Z" fill="#0047a0" /><g stroke="#111" strokeWidth="1"><path d="M4 4l4 2M4 6l4 2M20 12l4 2M20 14l4 2" /><path d="M20 4l4 2M21 3l1 1M23 7l1 1M4 14l4 2M5 13l1 1M7 17l1 1" /></g></svg>;
  if (code === "AED") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг ОАЭ"><rect width="28" height="20" fill="#fff" /><rect x="0" y="0" width="28" height="6.67" fill="#00732f" /><rect x="0" y="13.33" width="28" height="6.67" fill="#000" /><rect width="7" height="20" fill="#ff0000" /></svg>;
  if (code === "EUR") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Европейского союза"><rect width="28" height="20" fill="#003399" />{Array.from({ length: 12 }, (_, index) => { const angle = index * Math.PI / 6 - Math.PI / 2; return <circle key={index} cx={14 + Math.cos(angle) * 5.2} cy={10 + Math.sin(angle) * 5.2} r=".7" fill="#ffcc00" />; })}</svg>;
  if (code === "GEL") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Грузии"><rect width="28" height="20" fill="#fff" /><rect x="12" width="4" height="20" fill="#ff0000" /><rect y="8" width="28" height="4" fill="#ff0000" /><g fill="#ff0000"><path d="M5 3h1v2h2v1H6v2H5V6H3V5h2Z" /><path d="M22 3h1v2h2v1h-2v2h-1V6h-2V5h2Z" /><path d="M5 12h1v2h2v1H6v2H5v-2H3v-1h2Z" /><path d="M22 12h1v2h2v1h-2v2h-1v-2h-2v-1h2Z" /></g></svg>;
  if (code === "USD") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг США"><rect width="28" height="20" fill="#fff" />{Array.from({ length: 7 }, (_, index) => <rect key={index} y={index * 3} width="28" height="1.55" fill="#b22234" />)}<rect width="12" height="9" fill="#3c3b6e" /><g fill="#fff">{Array.from({ length: 12 }, (_, index) => <circle key={index} cx={1.5 + (index % 4) * 3} cy={1.5 + Math.floor(index / 4) * 2.7} r=".45" />)}</g></svg>;
  if (code === "GBP") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Великобритании"><rect width="28" height="20" fill="#012169" /><path d="M0 0L28 20M28 0L0 20" stroke="#fff" strokeWidth="5" /><path d="M0 0L28 20M28 0L0 20" stroke="#c8102e" strokeWidth="2" /><path d="M14 0V20M0 10H28" stroke="#fff" strokeWidth="6" /><path d="M14 0V20M0 10H28" stroke="#c8102e" strokeWidth="3" /></svg>;
  if (code === "PLN") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Польши"><rect width="28" height="10" fill="#fff" /><rect y="10" width="28" height="10" fill="#dc143c" /></svg>;
  if (code === "CHF") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Швейцарии"><rect width="28" height="20" fill="#d52b1e" /><path d="M11.5 4H16.5V7.5H20V12.5H16.5V16H11.5V12.5H8V7.5H11.5Z" fill="#fff" /></svg>;
  if (code === "SEK") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Швеции"><rect width="28" height="20" fill="#006aa7" /><rect x="8" width="3" height="20" fill="#fecc00" /><rect y="8.5" width="28" height="3" fill="#fecc00" /></svg>;
  if (code === "NOK") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Норвегии"><rect width="28" height="20" fill="#ba0c2f" /><rect x="8" width="5" height="20" fill="#fff" /><rect y="7.5" width="28" height="5" fill="#fff" /><rect x="9.5" width="2" height="20" fill="#00205b" /><rect y="9" width="28" height="2" fill="#00205b" /></svg>;
  if (code === "DKK") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Дании"><rect width="28" height="20" fill="#c60c30" /><rect x="8" width="3" height="20" fill="#fff" /><rect y="8.5" width="28" height="3" fill="#fff" /></svg>;
  if (code === "HUF") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Венгрии"><rect width="28" height="6.67" fill="#ce2939" /><rect y="6.67" width="28" height="6.66" fill="#fff" /><rect y="13.33" width="28" height="6.67" fill="#477050" /></svg>;
  if (code === "CZK") return <svg viewBox="0 0 28 20" className={common} role="img" aria-label="Флаг Чехии"><rect width="28" height="10" fill="#fff" /><rect y="10" width="28" height="10" fill="#d7141a" /><path d="M0 0L12 10L0 20Z" fill="#11457e" /></svg>;
  return <span className={`flex shrink-0 items-center justify-center rounded-[4px] bg-white/10 text-[8px] font-black ${className}`}>🌐</span>;
}

function formatRate(value: number, currency: string, nominal = 1) {
  const displayed = value * nominal;
  const maximumFractionDigits = nominal > 1 ? 3 : ["JPY", "KRW"].includes(currency) ? 5 : displayed < 1 ? 5 : 4;
  return new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 0, maximumFractionDigits }).format(displayed);
}

function formatPointDelta(value: number) {
  const absolute = Math.abs(value);
  const maximumFractionDigits = absolute >= 1 ? 2 : absolute >= 0.01 ? 3 : 5;
  const formatted = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 0, maximumFractionDigits }).format(absolute);
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatted}`;
}

function fullRateDate(value: string | undefined) {
  if (!value) return "";
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("ru-RU");
}

function shortRateDate(value: string | undefined) {
  if (!value) return "";
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? value.slice(5) : parsed.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
}

function validIsoDate(value: unknown) {
  const text = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function normalizedHistory(rate: CurrencyRateLike | undefined): ChartPoint[] {
  const unique = new Map<string, number>();
  for (const point of Array.isArray(rate?.history) ? rate.history : []) {
    const date = validIsoDate(point?.date);
    const effectiveRate = Number(point?.effectiveRate || 0);
    if (date && effectiveRate > 0) unique.set(date, effectiveRate);
  }
  const dateKey=(value?:string)=>rate?.rateSource==='vtb_online'&&value&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():validIsoDate(value);
  const previousDate = dateKey(rate?.previousRateDate);
  const currentDate = dateKey(rate?.rateDate);
  const previous = Number(rate?.previousEffectiveRate || 0);
  const current = Number(rate?.effectiveRate || 0);
  if (previousDate && previous > 0) unique.set(previousDate, previous);
  if (currentDate && current > 0) unique.set(currentDate, current);
  return [...unique]
    .map(([date, effectiveRate]) => ({ date, effectiveRate }))
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-5);
}

function movementColor(delta: number, light: boolean) {
  if (delta < -1e-12) return "#20a85e";
  if (delta > 1e-12) return "#ef3340";
  return light ? "#7c8594" : "#7a8496";
}

function RateSparkline({ rate, light = false, priceRub, sourcePrice, selectedDate, onSelect }: { rate: CurrencyRateLike; light?: boolean; priceRub?: number; sourcePrice?: number; selectedDate?: string; onSelect: (date: string) => void }) {
  const currency = String(rate.currency || "").toUpperCase();
  const meta = RATE_META[currency] || { label: currency || "Валюта", nominal: 1, country: currency || "Валюта" };
  const points = normalizedHistory(rate);
  const chosen = points.findIndex(point => point.date === selectedDate);
  const selectedIndex = chosen >= 0 ? chosen : Math.max(0, points.length - 1);

  const values = points.map((point) => point.effectiveRate * meta.nominal);
  const width = 360;
  const height = 150;
  const paddingX = 16;
  const plotTop = 15;
  const plotBottom = 100;
  const minimum = values.length ? Math.min(...values) : 0;
  const maximum = values.length ? Math.max(...values) : 1;
  const rawSpread = Math.max(0, maximum - minimum);
  const fallbackSpread = Math.max(Math.abs(maximum) * 0.00002, 0.000001);
  const visualSpread = rawSpread > 0 ? rawSpread : fallbackSpread;
  const chartMinimum = minimum - visualSpread * 0.18;
  const chartMaximum = maximum + visualSpread * 0.18;
  const chartSpread = Math.max(chartMaximum - chartMinimum, fallbackSpread);
  const coords = values.map((value, index) => ({
    x: paddingX + (index / Math.max(1, values.length - 1)) * (width - paddingX * 2),
    y: plotTop + ((chartMaximum - value) / chartSpread) * (plotBottom - plotTop),
  }));
  const areaLine = coords.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const first = values[0] || 0;
  const last = values.at(-1) || Number(rate.effectiveRate || 0) * meta.nominal;
  const totalDelta = last - first;
  const overallColor = movementColor(totalDelta, light);
  const selectedPoint = points[selectedIndex] || points.at(-1);
  const selectedValue = values[selectedIndex] ?? values.at(-1) ?? Number(rate.effectiveRate || 0) * meta.nominal;
  const selectedDelta = selectedIndex > 0 ? selectedValue - values[selectedIndex - 1] : 0;
  const selectedColor = movementColor(selectedDelta, light);
  const currentEffective = Number(rate.calculatedEffectiveRate || 0);
  const selectedEffective = selectedValue / Math.max(1, meta.nominal);
  const selectedPrice = priceAtCurrencyRate(Number(priceRub), Number(sourcePrice), currentEffective, selectedEffective);
  const selectedPriceColor = selectedColor;
  const selectedBackground = selectedDelta < -1e-12
    ? light ? "rgba(32,168,94,.10)" : "rgba(32,168,94,.16)"
    : selectedDelta > 1e-12
      ? light ? "rgba(239,51,64,.09)" : "rgba(239,51,64,.16)"
      : light ? "rgba(124,133,148,.10)" : "rgba(255,255,255,.06)";
  const fixedRateLabelColor = light ? "#151922" : "#ffffff";

  return <div className={`ac-rate-chart-native relative overflow-hidden rounded-2xl border p-3 ${light ? "border-[#dfe3ea] bg-[#f1f3f7]" : "border-white/10 bg-white/[0.035]"}`}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className={`text-[10px] font-black normal-case tracking-normal ${light ? "text-[#7a8291]" : "text-white/45"}`}>{selectedPoint ? `Курс на ${fullRateDate(selectedPoint.date)}` : "Курс за 5 публикаций"}</div>
        <div className={`mt-1 text-[11px] font-medium ${light ? "text-[#7a8291]" : "text-white/55"}`}>{meta.label}</div>
        <div className="mt-1 text-sm font-black"><span style={{ color: fixedRateLabelColor }}>{`${meta.nominal} ${currency}`} = </span><span style={{ color: selectedColor }}>{new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 5 }).format(selectedValue)} ₽</span></div>
        {selectedPrice ? <div className="mt-2"><div className={`text-[9px] font-black normal-case tracking-normal ${light ? "text-[#7a8291]" : "text-white/42"}`}>Цена при этом курсе</div><div className="mt-0.5 text-[26px] font-black leading-none tracking-[-0.04em]" style={{ color: selectedPriceColor }}>{money(selectedPrice)}<span className="ml-1 text-[.58em]">₽</span></div></div> : null}
      </div>
      <CurrencyFlag currency={currency} className="h-5 w-7" />
    </div>

    {points.length ? <>
      <svg className="mt-2 block w-full overflow-visible" style={{ aspectRatio: `${width} / ${height}` }} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-label={`Изменение курса ${currency} за пять публикаций`}>
        {[0.25, 0.5, 0.75].map((part) => <line key={part} x1={paddingX} x2={width - paddingX} y1={plotTop + (plotBottom - plotTop) * part} y2={plotTop + (plotBottom - plotTop) * part} stroke={light ? "rgba(28,34,45,.09)" : "rgba(255,255,255,.08)"} strokeWidth="1" strokeDasharray="4 5" />)}
        {coords.map((point, index) => <line key={`guide-${index}`} x1={point.x} x2={point.x} y1={point.y + 7} y2={plotBottom + 12} stroke={light ? "rgba(28,34,45,.09)" : "rgba(255,255,255,.09)"} strokeWidth="1" strokeDasharray="2 5" />)}
        {areaLine ? <path d={`${areaLine} L${coords.at(-1)!.x.toFixed(1)} ${plotBottom + 12} L${coords[0].x.toFixed(1)} ${plotBottom + 12} Z`} fill={overallColor} opacity={light ? 0.09 : 0.14} /> : null}
        {coords.slice(1).map((point, index) => {
          const previousPoint = coords[index];
          const delta = values[index + 1] - values[index];
          return <line key={`segment-${index}`} x1={previousPoint.x} y1={previousPoint.y} x2={point.x} y2={point.y} stroke={movementColor(delta, light)} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />;
        })}
        {coords.map((point, index) => {
          const delta = index > 0 ? values[index] - values[index - 1] : 0;
          const selected = index === selectedIndex;
          return <circle key={`${point.x}-${point.y}`} cx={point.x} cy={point.y} r={selected ? 5.6 : 4.4} fill={movementColor(delta, light)} stroke={light ? (selected ? "#ffffff" : "#f1f3f7") : "var(--ac-surface-2, #293444)"} strokeWidth={selected ? 3.2 : 2.1} className="cursor-pointer" onClick={() => onSelect(points[index].date)} />;
        })}
        {coords.map((point, index) => {
          if (index === 0) return null;
          const delta = values[index] - values[index - 1];
          const labelY = Math.min(plotBottom + 20, Math.max(point.y + 16, plotTop + 16));
          return <text key={`delta-${index}`} x={point.x} y={labelY} textAnchor="middle" fill={movementColor(delta, light)} fontSize="8.5" fontWeight="900">{Math.abs(delta) < 1e-12 ? "0" : formatPointDelta(delta)}</text>;
        })}
      </svg>
      <div className="-mt-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, points.length)},minmax(0,1fr))` }}>
        {points.map((point, index) => {
          const active = index === selectedIndex;
          const idleClass = light ? "border-[#dfe3ea] bg-[#e9edf3] text-[#687282]" : "border-white/10 bg-white/[0.045] text-white/48";
          return <button key={point.date} type="button" onClick={() => onSelect(point.date)} aria-pressed={active} className={`min-w-0 rounded-full border px-1 py-1.5 text-center text-[9px] font-black transition ${active ? "shadow-[0_3px_10px_rgba(41,48,61,.10)]" : idleClass}`} style={active ? { borderColor: selectedColor, color: selectedColor, backgroundColor: selectedBackground } : undefined}>{shortRateDate(point.date)}</button>;
        })}
      </div>
    </> : <div className={`mt-4 rounded-xl px-3 py-8 text-center text-sm font-bold ${light ? "bg-[#e9edf3] text-[#687282]" : "bg-white/[0.04] text-white/45"}`}>История курса обновляется</div>}
  </div>;
}

function DetailRow({ label, value, muted, valueClassName = "" }: { label: string; value: string; muted: string; valueClassName?: string }) {
  return <div className="flex min-w-0 items-end gap-2"><span className={`shrink-0 ${muted}`}>{label}</span><span className="mb-[3px] min-w-3 flex-1 border-b border-dotted border-current opacity-35" aria-hidden="true" /><span className={`shrink-0 whitespace-nowrap ${valueClassName}`}>{value}</span></div>;
}

function CurrencyRateDetails({ rate, impactRub, priceRub, sourcePrice, totalDeltaRub, priceChangedAt, light = false, compact = false, statusLabel = "Изменение курса" }: { rate: CurrencyRateLike; impactRub?: number; priceRub?: number; sourcePrice?: number; totalDeltaRub?: number; priceChangedAt?: string; light?: boolean; compact?: boolean; statusLabel?: string }) {
  const currency = String(rate.currency || "").toUpperCase();
  const [publicRate, setPublicRate] = useState<PublicCurrencyRate | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  useEffect(() => {
    if (!currency || (rate.rateSource && !rate.rateSource.startsWith("cbr"))) return;
    let active = true;
    const apply = (rates: PublicCurrencyRate[]) => { if (active) setPublicRate(rates.find(item => item.currency.toUpperCase() === currency) || null); };
    const unsubscribe = subscribePublicRates(apply);
    void loadPublicRates().then(apply).catch(() => {});
    return () => { active = false; unsubscribe(); };
  }, [currency, rate.rateSource]);
  const chartRate = currentCurrencyRate(rate, publicRate);
  const history = normalizedHistory(chartRate);
  const chosen = history.findIndex(point => point.date === selectedDate);
  const selectedIndex = chosen >= 0 ? chosen : history.length - 1;
  const currentPoint = history[selectedIndex], previousPoint = history[selectedIndex - 1];
  const currentRate = Number(currentPoint?.effectiveRate || chartRate.effectiveRate || 0);
  const previousRate = Number(previousPoint?.effectiveRate || (!history.length ? chartRate.previousEffectiveRate : 0) || 0);
  const rateDelta = currentRate && previousRate ? currentRate - previousRate : 0;
  const currentDate = currentPoint?.date || chartRate.rateDate;
  const previousDate = previousPoint?.date || (!history.length ? chartRate.previousRateDate : undefined);
  const amount = Number(rate.sourcePrice || sourcePrice || 0);
  const displayedImpact = amount > 0 ? Math.round(amount * rateDelta) : undefined;
  const percent = previousRate ? rateDelta / previousRate * 100 : 0;
  const deltaClass = rateDelta < 0 ? "text-[#20a85e]" : rateDelta > 0 ? "text-[#ef3340]" : light ? "text-[#4f5868]" : "text-white/60";
  const muted = light ? "text-[#6b7483]" : "text-white/58";
  const strong = light ? "text-[#141821]" : "text-white";

  return <div>
    {rate.invoiceCnyRate ? <p className="mb-2 text-xs leading-5">В расчёте использован курс ВТБ Онлайн {formatRate(rate.invoiceCnyRate,'CNY')} ₽ за юань. Стрелка показывает, как изменилась бы стоимость автомобиля по курсу ЦБ. Сумма к оплате по ВТБ остаётся прежней.</p> : rate.rateSource==='vtb_online'?<p className="mb-2 text-xs">ВТБ Онлайн · продажа юаня</p>:null}
    {rate.rateSource === "atb_akebono" ? <p className="text-xs leading-5">Курс АТБ для оплаты инвойса. Таможня рассчитывается отдельно по официальному курсу ЦБ. Дата ниже — время получения котировки.</p> : null}
    <RateSparkline rate={chartRate} light={light} priceRub={rate.invoiceCnyRate?undefined:priceRub} sourcePrice={amount} selectedDate={selectedDate} onSelect={setSelectedDate} />
    <div className={`mt-4 flex items-center gap-2.5 ${strong}`}><span className="ac-pulse-dot ac-pulse-dot--status shrink-0" aria-hidden="true"><span /></span><div className={`${compact ? "text-sm leading-5" : "text-base leading-6"} font-black`}>{statusLabel}</div></div>
    <div className={`${compact ? "mt-3 gap-2 text-xs" : "mt-4 gap-3 text-sm"} grid font-bold`}>
      <DetailRow label={`Курс ${currency}`} muted={muted} value={`${previousRate ? `${formatRate(previousRate, currency)} ₽ → ` : ""}${formatRate(currentRate, currency)} ₽`} valueClassName={strong} />
      <DetailRow label="Изменение курса" muted={muted} value={`${rateDelta < 0 ? "−" : rateDelta > 0 ? "+" : ""}${formatRate(Math.abs(rateDelta), currency)} ₽ (${percent < 0 ? "−" : percent > 0 ? "+" : ""}${Math.abs(percent).toFixed(2)}%)`} valueClassName={deltaClass} />
      {currentDate ? <DetailRow label="Период" muted={muted} value={previousDate ? `${fullRateDate(previousDate)} → ${fullRateDate(currentDate)}` : fullRateDate(currentDate)} valueClassName={strong} /> : null}
    </div>
    {displayedImpact !== undefined && previousRate > 0 ? <div className={`mt-4 border-t pt-3 text-sm font-bold ${light ? "border-[#dde1e8]" : "border-white/10"}`}><DetailRow label={rate.invoiceCnyRate?"По курсу ЦБ":"Из-за курса"} muted={muted} value={`${displayedImpact < 0 ? "−" : displayedImpact > 0 ? "+" : ""}${money(Math.abs(displayedImpact))} ₽`} valueClassName={deltaClass} /></div> : null}
    {displayedImpact !== undefined && previousRate > 0 ? <p className={`mt-2 text-[11px] leading-4 ${muted}`}>Изменение стоимости автомобиля за указанный период: цена в валюте × изменение курса. Остальные расходы здесь не пересчитываются.</p> : null}
    {priceRub ? <p className={`mt-2 text-[11px] leading-4 ${muted}`}>На карточке показано влияние последнего изменения курса. Выберите дату на графике, чтобы сравнить её с предыдущей публикацией. Цена при выбранном курсе — оценка с неизменными остальными расходами.</p> : null}
    <div className={`mt-3 text-[11px] leading-4 ${light ? "text-[#7a8290]" : "text-white/42"}`}>* Итоговую цену подтверждает менеджер на момент оплаты.</div>
  </div>;
}

export function CurrencyRatesSheet({ open, onClose, rates, initialCurrency, impactRub, priceRub, sourcePrice, totalDeltaRub, priceChangedAt, statusLabel }: { open: boolean; onClose: () => void; rates: PublicCurrencyRate[]; initialCurrency?: string; impactRub?: number; priceRub?: number; sourcePrice?: number; totalDeltaRub?: number; priceChangedAt?: string; statusLabel?: string }) {
  const orderedRates = useMemo(() => [...rates].filter((rate) => rate?.currency && Number(rate?.effectiveRate) > 0).sort((left, right) => {
    const leftIndex = RATE_ORDER.indexOf(String(left.currency).toUpperCase());
    const rightIndex = RATE_ORDER.indexOf(String(right.currency).toUpperCase());
    return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
  }), [rates]);
  const [activeCurrency, setActiveCurrency] = useState("");
  const [dark, setDark] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark");
  const closeRef = useRef(onClose);
  const rateKey = orderedRates.map((rate) => String(rate.currency).toUpperCase()).join("|");

  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const requested = String(initialCurrency || "").toUpperCase();
    setActiveCurrency(orderedRates.some((rate) => String(rate.currency).toUpperCase() === requested) ? requested : String(orderedRates[0]?.currency || "").toUpperCase());
  }, [open, initialCurrency, rateKey]);

  const scrollRateTabs = (event: ReactWheelEvent<HTMLDivElement>) => {
    const node = event.currentTarget;
    if (node.scrollWidth <= node.clientWidth) return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (!delta) return;
    node.scrollLeft += delta;
    event.preventDefault();
  };
  const dismiss = (event: SyntheticEvent) => {
    event.preventDefault();
    event.stopPropagation();
    closeRef.current();
  };
  if (!open || typeof document === "undefined") return null;
  const activeRate = orderedRates.find((rate) => String(rate.currency).toUpperCase() === activeCurrency) || orderedRates[0];
  if (!activeRate) return null;
  const activeCurrencyCode = String(activeRate.currency).toUpperCase();
  const activeCountry = RATE_META[activeCurrencyCode]?.country || activeCurrencyCode;
  const sheetClass = dark ? "bg-[#0f1219] text-white" : "bg-[#f8f9fb] text-[#151922]";
  const headerClass = dark ? "border-white/10 bg-[#0f1219]/95" : "border-[#dfe3e9] bg-[#f8f9fb]/95";
  const closeClass = dark ? "bg-white/[0.07] text-white" : "bg-[#edf0f4] text-[#202630]";

  return <PublicSheet title="Курсы валют" onClose={onClose} showHeader={false} maxWidth={570} className={`ac-rate-sheet ${sheetClass}`}>
        <div className={`sticky top-0 z-10 border-b px-5 pb-4 pt-5 backdrop-blur-xl md:rounded-t-[30px] ${headerClass}`}>
          <div className="flex items-center justify-between gap-3"><div><div className="text-[13px] font-bold leading-none text-[#ef3340]">{activeCountry} · {currencyName(activeCurrencyCode)}</div><h2 className="mt-1.5 text-xl font-black">{orderedRates.length > 1 ? "Курсы валют" : `Курс ${activeCurrencyCode}`}</h2></div><button type="button" onTouchEnd={dismiss} onClick={dismiss} className={`flex h-11 w-11 items-center justify-center rounded-full text-2xl font-medium ${closeClass}`} aria-label="Закрыть">×</button></div>
          {orderedRates.length > 1 ? <div className="ac-hide-scrollbar -mx-1 mt-4 flex touch-pan-x snap-x snap-proximity gap-2 overflow-x-auto overscroll-x-contain px-1 pb-1" style={{ WebkitOverflowScrolling: "touch" }} onWheel={scrollRateTabs}>{orderedRates.map((rate) => {
            const currency = String(rate.currency).toUpperCase();
            const active = currency === activeCurrencyCode;
            const delta = finiteNumber(rate.rateDelta) || (Number(rate.effectiveRate || 0) - Number(rate.previousEffectiveRate || 0));
            const inactiveClass = dark ? "border-white/10 bg-white/[0.05]" : "border-[#dde2e9] bg-[#f0f2f6]";
            const activeClass = dark ? "border-[#ef3340] bg-[#ef3340]/12" : "border-[#ef3340] bg-[#fff0f1]";
            return <button key={currency} title={currencyName(currency)} aria-label={currencyName(currency)} type="button" onClick={() => setActiveCurrency(currency)} className={`relative z-[1] min-w-[88px] touch-manipulation snap-start rounded-2xl border px-3 py-2.5 text-left transition active:scale-[.98] ${active ? activeClass : inactiveClass}`}><div className="pointer-events-none flex items-center justify-between gap-2"><CurrencyFlag currency={currency} className="h-4 w-6" /><span className={delta < 0 ? "text-[#20a85e]" : delta > 0 ? "text-[#ef3340]" : dark ? "text-white/45" : "text-[#788190]"}>{delta ? <RateDirectionIcon direction={delta < 0 ? "down" : "up"} className="h-4 w-5" /> : "—"}</span></div><div className="pointer-events-none mt-1 text-xs font-black">{currency}</div></button>;
          })}</div> : null}
        </div>
        <div className="px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-5"><CurrencyRateDetails rate={activeRate} impactRub={impactRub} priceRub={priceRub} sourcePrice={sourcePrice} totalDeltaRub={totalDeltaRub} priceChangedAt={priceChangedAt} light={!dark} statusLabel={statusLabel} /></div>
  </PublicSheet>;
}

function TrendPopover({ offer, currency, panel, light, currencyDriven, currencyImpactRub }: { offer: PriceLike; currency: string; panel: boolean; light: boolean; currencyDriven: boolean; currencyImpactRub?: number }) {
  const rate = { currency, ...(offer.calculationSnapshot?.currencyRate || {}) };
  const placementClass = panel ? "top-[calc(100%+12px)]" : "bottom-[calc(100%+10px)]";
  const widthClass = panel ? "w-[min(430px,calc(100vw-48px))]" : "w-[min(360px,82vw)]";
  const panelClass = light ? "border-[#dfe3ea] bg-[#f8f9fb] text-[#151922] shadow-[0_20px_65px_rgba(34,40,52,.22)]" : "border-white/10 bg-[#11141c] text-white shadow-[0_20px_65px_rgba(0,0,0,.55)]";
  const tailClass = panel ? `absolute -top-1.5 right-3 h-3 w-3 rotate-45 border-l border-t ${light ? "border-[#dfe3ea] bg-[#f8f9fb]" : "border-white/10 bg-[#11141c]"}` : `absolute -bottom-1.5 right-3 h-3 w-3 rotate-45 border-b border-r ${light ? "border-[#dfe3ea] bg-[#f8f9fb]" : "border-white/10 bg-[#11141c]"}`;
  return <div className={`ac-price-trend-popover absolute right-0 z-[400] ${widthClass} rounded-2xl border p-3.5 text-left ${panelClass} ${placementClass}`} role="tooltip" onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}><div className={`mb-3 text-[10px] font-black normal-case tracking-normal ${light ? "text-[#747d8d]" : "text-white/48"}`}>{currencyDriven ? "Почему изменилась цена" : "Курс валюты и расчёт"}</div><CurrencyRateDetails rate={rate} impactRub={currencyImpactRub} priceRub={Number(offer.totalRub || 0)} sourcePrice={Number(offer.sourcePrice || 0)} totalDeltaRub={savedPriceDelta(offer)} priceChangedAt={offer.priceChangedAt} compact light={light} statusLabel={currencyDriven ? "Изменение курса" : "Изменение курса"} />{currencyDriven ? null : <div className={`mt-3 text-[11px] leading-4 ${light ? "text-[#7a8290]" : "text-white/42"}`}>Стрелка показывает влияние последнего изменения курса на стоимость автомобиля.</div>}<span className={tailClass} /></div>;
}

export function AuctionResultPrice({ offer, label = "Завершённый аукцион", priceClassName = "text-[22px]", className = "", panel = false, dense = false }: {
  offer: PriceLike; label?: string; priceClassName?: string; className?: string; panel?: boolean; dense?: boolean;
}) {
  return <div className={`relative ${panel ? "ac-price-trend-panel rounded-[1.35rem] p-4 shadow-[0_14px_38px_rgba(0,0,0,.14)]" : ""} ${className}`}>
    <AuctionCardPrice offer={offer} label={label} dense={dense} priceClassName={priceClassName} interactiveGrade={panel} />
  </div>;
}

export function PriceTrend({ offer, statusLabel, label = "Ориентир", priceClassName = "text-[22px]", className = "", panel = false, dense = false, highlightElectrified = isElectrifiedPrice(offer), hideAuctionGrade = false }: { offer: PriceLike; label?: string; priceClassName?: string; className?: string; panel?: boolean; dense?: boolean; highlightElectrified?: boolean; statusLabel?: string; hideAuctionGrade?: boolean }) {
  const tapActivation = useTapActivation();
  const currency = String(offer.sourceCurrency || offer.calculationSnapshot?.currencyRate?.currency || "").toUpperCase();
  const [liveRate, setLiveRate] = useState<LiveRate | null>(null);
  const [officialCny,setOfficialCny]=useState<PublicCurrencyRate|null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [desktopHover, setDesktopHover] = useState(false);
  // Keep the first client render identical to SSR; the effect below applies
  // the persisted theme immediately after hydration without replacing DOM.
  const [lightTheme, setLightTheme] = useState(false);
  const trendRoot = useRef<HTMLSpanElement>(null);
  const panelRoot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (hasPreparedGreenPresentation(offer) || !currency || currency === "RUB") return;
    const saved = offer.calculationSnapshot?.currencyRate;
    if(saved?.rateSource==='vtb_online' && currency==='CNY'){
      let active=true;
      const refresh=()=>{void chinaRate().then(rate=>{if(active)setLiveRate(rate)})};
      const apply=(rates:PublicCurrencyRate[])=>{if(active)setOfficialCny(rates.find(r=>r.currency==='CNY')||null)};
      const stop=subscribePublicRates(apply);
      void loadPublicRates().then(apply).catch(()=>{});
      refresh();
      const timer=setInterval(refresh,1800000);
      return ()=>{active=false;stop();clearInterval(timer)};
    }
    if (saved?.rateSource && !saved.rateSource.startsWith("cbr")) return;
    let active = true;
    const unsubscribe = subscribePublicRates(rates => { if (active) setLiveRate(rates.find(rate => rate.currency.toUpperCase() === currency) || null); });
    void loadLiveRates().then((rates) => { if (active) setLiveRate(rates[currency] || null); });
    return () => { active = false; unsubscribe(); };
  }, [currency, offer.calculationSnapshot?.currencyRate]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
    const sync = () => { setDesktopHover(media.matches); if (!media.matches) setPopoverOpen(false); };
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setLightTheme(root.dataset.theme === "light");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!popoverOpen) return;
    const close = (event: PointerEvent) => { if (!trendRoot.current?.contains(event.target as Node)) setPopoverOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setPopoverOpen(false); };
    document.addEventListener("pointerdown", close);
    window.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); window.removeEventListener("keydown", escape); };
  }, [popoverOpen]);

  const pricedOffer = useMemo(() => chinaDisplayTrend(withLiveRate(offer,liveRate),officialCny),[offer,liveRate,officialCny]);
  const referenceOnly=Boolean(pricedOffer.calculationSnapshot?.currencyRate?.invoiceCnyRate);
  const invoice=offer.calculationSnapshot?.currencyRate;
  const bankLabel=invoice?.rateSource==='vtb_online'&&invoice.effectiveRate?'ВТБ '+formatRate(invoice.effectiveRate,'CNY')+' ₽/¥':'';
  const greenCorner = isGreenCornerOffer(offer);
  const waitingForRate = !liveRate && normalizedHistory(offer.calculationSnapshot?.currencyRate).length < 2
    && currency !== "RUB" && (!offer.calculationSnapshot?.currencyRate?.rateSource || offer.calculationSnapshot.currencyRate.rateSource.startsWith("cbr"));
  const trend = greenCorner || waitingForRate ? null : resolvePriceTrend(pricedOffer);
  const direction = greenCorner ? "down" : trend?.direction;
  useEffect(() => {
    const node = panelRoot.current;
    if (!node || !panel) return;
    if (highlightElectrified && !greenCorner) {
      const background = lightTheme ? "rgba(197, 138, 0, 0.10)" : "rgba(255, 210, 31, 0.14)";
      node.style.setProperty("background", background, "important");
      node.style.setProperty("background-color", background, "important");
    } else if (!lightTheme && direction === "up") {
      node.style.setProperty("background", "#3d3644", "important");
      node.style.setProperty("background-color", "#3d3644", "important");
    } else {
      node.style.removeProperty("background");
      node.style.removeProperty("background-color");
    }
    return () => {
      node.style.removeProperty("background");
      node.style.removeProperty("background-color");
    };
  }, [panel, lightTheme, direction, highlightElectrified, greenCorner]);
  const stateClass = direction === "down" ? "is-down" : direction === "up" ? "is-up" : "is-flat";
  const priceStateClass = direction === "down" ? "ac-price--down" : direction === "up" ? "ac-price--up" : "ac-price--flat";
  const hasPrice = Boolean(pricedOffer.totalRub);
  const trendUsesCurrency = Boolean(trend) && Boolean(currencyDelta(pricedOffer));
  const currencyImpactRub = currencyDelta(pricedOffer) || undefined;
  const trendTitle = trend ? trendUsesCurrency ? `Из-за курса: ${fullRateDate(pricedOffer.calculationSnapshot?.currencyRate?.previousRateDate)} → ${fullRateDate(pricedOffer.calculationSnapshot?.currencyRate?.rateDate)}. Нажмите, чтобы увидеть расчёт` : "Изменение относительно предыдущего сохранённого расчёта. Нажмите, чтобы увидеть пояснение" : "Ожидается следующий снимок валютного курса";
  const sheetRate: PublicCurrencyRate | null = currency && pricedOffer.calculationSnapshot?.currencyRate?.effectiveRate ? { currency, ...(pricedOffer.calculationSnapshot.currencyRate as PublicCurrencyRate) } : liveRate;
  // A saved/live exchange rate is useful even when the total price has not
  // changed yet. Keeping this tied to `trend` made the offer price inert on
  // mobile until a second price snapshot existed.
  const canShowRate = Boolean(sheetRate);
  const openSheet = () => { if (canShowRate) { setPopoverOpen(false); setSheetOpen(true); } };
  const priceColor = !greenCorner && highlightElectrified ? (lightTheme ? "#c58a00" : "#ffd21f") : undefined;

  return <div
    ref={panelRoot}
    {...tapActivation}
    className={`relative ${panel ? `ac-price-trend-panel rounded-[1.35rem] p-4 shadow-[0_14px_38px_rgba(0,0,0,.14)] ${canShowRate ? "cursor-pointer" : ""}` : ""} ${stateClass} ${className}`}
    role={panel && canShowRate ? "button" : undefined}
    tabIndex={panel && canShowRate ? 0 : undefined}
    aria-label={panel && canShowRate ? `Показать курс ${currency} и полный расчёт` : undefined}
    onClick={panel ? (event) => { event.preventDefault(); event.stopPropagation(); openSheet(); } : undefined}
    onKeyDown={panel ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openSheet(); } } : undefined}
  >
    <div className="flex min-w-0 items-center justify-between gap-2"><div className={`${dense ? "text-[8px] sm:text-[10px]" : panel ? "text-[10px] md:text-[11px]" : "text-[10px]"} ac-price-trend-label min-w-0 font-black normal-case tracking-normal text-[var(--ac-text)]`}>{label}{bankLabel&&<span className="ml-1 inline-block font-bold">{bankLabel}</span>}</div>{trend ? <span className={`${dense ? "text-[9px] sm:text-xs" : "text-xs md:text-sm"} ac-price-trend-delta shrink-0 font-black leading-none`} title={trendTitle}>{referenceOnly?"ЦБ ":""}{trend.direction === "down" ? "−" : "+"}{trend.formattedDelta}</span> : statusLabel ? <span className={`${dense ? "text-[8px] sm:text-[10px]" : "text-[10px]"} shrink-0 font-bold text-[var(--ac-muted)]`}>{statusLabel}</span> : null}</div>
    <div className={`${dense ? "mt-1 gap-1 sm:mt-1.5 sm:gap-3" : "mt-1.5 gap-3"} flex min-w-0 items-end justify-between`}>
      <div role={canShowRate ? "button" : undefined} tabIndex={canShowRate ? 0 : undefined} aria-label={canShowRate ? `Показать курс ${currency}` : undefined} onClick={event=>{if(canShowRate){event.preventDefault();event.stopPropagation();openSheet();}}} onKeyDown={event=>{if(canShowRate && (event.key==="Enter" || event.key===" ")){event.preventDefault();event.stopPropagation();openSheet();}}} className={`ac-price ${priceStateClass} ${!greenCorner && highlightElectrified ? "ac-price--electrified" : ""} min-w-0 font-black leading-none tracking-[-0.05em] ${hasPrice ? "whitespace-nowrap" : "break-words"} ${priceClassName}`} style={priceColor ? { color: priceColor } : undefined}>{hasPrice ? <><span>{money(Number(pricedOffer.totalRub))}</span><span className="ml-[0.18em] inline-block translate-y-[-0.03em] text-[0.58em] tracking-[-0.02em]">₽</span></> : "Цена по запросу"}</div>
      {offer.market === "japan" ? <JapanAuctionBadges offer={hideAuctionGrade ? {...offer, auctionGrade: undefined} : offer} dense={dense} interactive={panel} /> : null}
      {!greenCorner && trend ? <span
        ref={trendRoot}
        role={canShowRate ? "button" : undefined}
        tabIndex={canShowRate ? 0 : undefined}
        aria-label={referenceOnly?`Динамика по курсу ЦБ ${trend.formattedDelta}`:`${trend.direction === "down" ? "Цена снизилась" : "Цена выросла"} на ${trend.formattedDelta}. ${trendUsesCurrency ? "Показать влияние курса валюты" : "Показать курс валюты и полный расчёт"}`}
        aria-expanded={canShowRate ? popoverOpen || sheetOpen : undefined}
        className={`ac-price-trend-arrow relative flex shrink-0 items-center rounded-lg pb-0.5 outline-none transition ${canShowRate ? `lg:cursor-pointer lg:hover:scale-105 lg:focus-visible:ring-2 lg:focus-visible:ring-current/50 cursor-pointer` : "pointer-events-none"}`}
        onClick={(event) => {
          if (!canShowRate) return;
          event.preventDefault();
          event.stopPropagation();
          if (desktopHover) setPopoverOpen((current) => !current); else openSheet();
        }}
        onKeyDown={(event) => {
          if (!canShowRate) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            if (desktopHover) setPopoverOpen((current) => !current); else openSheet();
          }
        }}
      ><TrendArrow direction={trend.direction} className={dense ? "h-5 w-7 sm:h-6 sm:w-8" : "h-6 w-8 md:h-7 md:w-10"} />{canShowRate && desktopHover && popoverOpen ? <TrendPopover offer={pricedOffer} currency={currency || "валюты"} panel={panel} light={lightTheme} currencyDriven={trendUsesCurrency} currencyImpactRub={currencyImpactRub} /> : null}</span> : null}
    </div>
    {sheetRate ? <CurrencyRatesSheet open={sheetOpen} onClose={() => setSheetOpen(false)} rates={[sheetRate]} initialCurrency={currency} impactRub={currencyImpactRub} priceRub={Number(pricedOffer.totalRub || 0)} sourcePrice={Number(pricedOffer.sourcePrice || 0)} totalDeltaRub={savedPriceDelta(pricedOffer)} priceChangedAt={pricedOffer.priceChangedAt} statusLabel={trendUsesCurrency ? "Изменение курса" : "Изменение курса"} /> : null}
  </div>;
}

/** Calculated auction totals share the rate colour, while retaining auction badges. */
export function CalculatedAuctionPrice({offer,...props}: Omit<Parameters<typeof AuctionCardPrice>[0], 'offer'> & {offer:PriceLike}) {
 const currency=String(offer.sourceCurrency||offer.calculationSnapshot?.currencyRate?.currency||'JPY').toUpperCase();
 const [live,setLive]=useState<LiveRate|null>(null);
 useEffect(()=>{let active=true;const apply=(rates:PublicCurrencyRate[])=>{if(active)setLive(rates.find(r=>r.currency.toUpperCase()===currency) as LiveRate||null);};
 const stop=subscribePublicRates(apply);void loadLiveRates().then(rates=>{if(active)setLive(rates[currency]||null);});return()=>{active=false;stop();};},[currency]);
 const trend=resolvePriceTrend(withLiveRate({...offer,sourceCurrency:currency},live));
 return <AuctionCardPrice {...props} offer={offer} priceDirection={trend?.direction}/>;
}
