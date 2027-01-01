"use client";
import {createPortal} from "react-dom";
import {CatalogChevron as Chevron} from "./CatalogChevron";

import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogoVisual } from "@/components/catalog/BrandLogoRail";

import {CATALOG_BRANDS,canonicalCatalogBrand,catalogBrandMatches,catalogBrandSelections} from "@/lib/catalog/brands";

type Option = { value: string; label: string };
type BrandStats = {
  generationId?: string;
  stale?:boolean;
  counts: Record<string, number>;
  modelCounts: Record<string, number>;
};

const EMPTY_STATS: BrandStats = { counts: {}, modelCounts: {} };
const REQUEST_CACHE_MS = 30_000;
const REQUESTS = new Map<string, { at: number; promise: Promise<BrandStats> }>();

function clean(value: string) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function splitMakes(value: string) {
  return catalogBrandSelections(value);
}

function loadBrandStats(query: string) {
  const key = query || "__all__";
  const now = Date.now();
  const cached = REQUESTS.get(key);
  if (cached && now - cached.at < REQUEST_CACHE_MS) return cached.promise;
  const suffix = query ? `?${query}` : "";
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
  const promise = fetch(`/api/catalog/brand-counts${suffix}`, { cache: "no-store", signal:controller.signal })
    .then(async (response) => {
      if (!response.ok) throw new Error(`catalog_brand_stats_http_${response.status}`);
      const payload = await response.json();
      const params=new URLSearchParams(query),japan=params.get('market')==='japan'&&params.get('stock')!=='green';
      if(japan&&(!payload?.counts||typeof payload.counts!=='object'||Array.isArray(payload.counts)
        ||payload.stale!==undefined&&typeof payload.stale!=='boolean'
        ||Object.entries(payload.counts).some(([make,count])=>!make.trim()||!Number.isSafeInteger(count)||Number(count)<0)))throw Error('japan_brand_directory_invalid');
      // Empty metadata can contradict source makes already visible on the page.
      // Do not reuse that response when the visitor explicitly retries it.
      if(japan&&(payload.stale===true||!Object.values(payload.counts).some(count=>Number(count)>0))
        &&REQUESTS.get(key)?.promise===promise)REQUESTS.delete(key);
      return {
        generationId: String(payload?.generationId || ""),
        ...(japan?{stale:payload.stale===true}:{}),
        counts: payload?.counts && typeof payload.counts === "object" ? payload.counts : {},
        modelCounts: payload?.modelCounts && typeof payload.modelCounts === "object" ? payload.modelCounts : {},
      } as BrandStats;
    })
    .catch((error) => {
      REQUESTS.delete(key);
      throw error;
    }).finally(()=>clearTimeout(timeout));
  REQUESTS.set(key, { at: now, promise });
  return promise;
}

function modelCountLabel(value: number) {
  const n = Math.max(0, Math.round(Number(value) || 0));
  const mod100 = n % 100;
  const mod10 = n % 10;
  const word = mod100 >= 11 && mod100 <= 14 ? "моделей" : mod10 === 1 ? "модель" : mod10 >= 2 && mod10 <= 4 ? "модели" : "моделей";
  return `${n} ${word}`;
}



export function CatalogBrandMultiSelect({
  value,
  options,
  contextQuery,
  onChange,
  className = "",
}: {
  value: string;
  options: Option[];
  contextQuery: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const overlay=useRef<HTMLDivElement>(null);
  const [phone,setPhone]=useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [stats, setStats] = useState<BrandStats>(EMPTY_STATS);
  const [statsUnavailable,setStatsUnavailable]=useState(false);
  const [statsLoading,setStatsLoading]=useState(false);
  const [statsLoaded,setStatsLoaded]=useState(false);
  const [retry,setRetry]=useState(0);
  const sourceParams=new URLSearchParams(contextQuery);
  const japaneseAuctions=sourceParams.get('market')==='japan'&&sourceParams.get('stock')!=='green';
  const hasVisibleSourceOptions=japaneseAuctions&&options.some(option=>clean(option.value));
  const root = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => splitMakes(value), [value]);
  const selectedKey = selected.length === 1 ? selected[0].toLocaleLowerCase("ru-RU") : "";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStats(EMPTY_STATS);setStatsUnavailable(false);setStatsLoading(true);setStatsLoaded(false);
    loadBrandStats(contextQuery)
      .then((next) => { if (!cancelled) {
        const unavailable=Boolean(next.stale)||(hasVisibleSourceOptions&&!Object.values(next.counts).some(count=>count>0));
        setStats(next);setStatsLoaded(!unavailable);setStatsUnavailable(unavailable);
      } })
      .catch(() => { if (!cancelled) {setStats(EMPTY_STATS);setStatsUnavailable(true);} })
      .finally(()=>{if(!cancelled)setStatsLoading(false);});
    return () => { cancelled = true; };
  }, [contextQuery, open,retry,hasVisibleSourceOptions]);

  useEffect(() => {
    if (!open) return;
    const resize=()=>{
      setPhone(window.innerWidth<1024);
      if(overlay.current){
       overlay.current.style.top=(window.visualViewport?.offsetTop||0)+'px';
       overlay.current.style.height=(window.visualViewport?.height||window.innerHeight)+'px';
      }
    };
    resize();
    window.visualViewport?.addEventListener('resize',resize);
    window.visualViewport?.addEventListener('scroll',resize);
    const outside = (event: PointerEvent) => {
      if(overlay.current?.contains(event.target as Node))return;
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.visualViewport?.removeEventListener('resize',resize);
      window.visualViewport?.removeEventListener('scroll',resize);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  const [limit,setLimit]=useState(32);
  const counts=useMemo(()=>{
    const result=new Map<string,number>();
    if(open)for(const [brand,count] of Object.entries(stats.modelCounts)){
      const key=canonicalCatalogBrand(brand).toLocaleLowerCase('ru-RU');
      result.set(key,result.has(key)?0:Number(count));
    }
    return result;
  },[open,stats.modelCounts]);
  const brands = useMemo(() => {
    if(!open)return [];
    const optionLabels = new Map(options.filter((option) => option.value).map((option) => [canonicalCatalogBrand(option.value).toLocaleLowerCase("ru-RU"), canonicalCatalogBrand(option.label)]));
    const liveMakes = Object.keys(stats.counts).filter((make) => Number(stats.counts[make] || 0) > 0);
    const needle = query.trim().toLocaleLowerCase("ru-RU");
    // Known brand names remain searchable during an inventory metadata outage;
    // they carry no invented availability/count. Green stock remains source-only.
    const known=!japaneseAuctions&&statsUnavailable&&needle.length>=2&&new URLSearchParams(contextQuery).get('stock')!=='green'?CATALOG_BRANDS.map(brand=>brand.name):[];
    const scoped=!japaneseAuctions&&Boolean(new URLSearchParams(contextQuery).get("market"));
    const source = scoped?options.map(option=>option.value):[...liveMakes, ...(japaneseAuctions&&statsLoaded?[]:options.map((option) => option.value)), ...selected, ...known];
    const seen = new Map<string, Option>();
    for (const make of catalogBrandSelections(source)) {
      const key = make.toLocaleLowerCase("ru-RU");
      if (!seen.has(key)) seen.set(key, { value: make, label: optionLabels.get(key) || make });
    }
    return [...seen.values()]
      .filter((option) => catalogBrandMatches(option.label,needle))
      .sort((left, right) => Number(selected.some(v=>v.toLocaleLowerCase("ru-RU")===right.value.toLocaleLowerCase("ru-RU")))-Number(selected.some(v=>v.toLocaleLowerCase("ru-RU")===left.value.toLocaleLowerCase("ru-RU"))) || left.label.localeCompare(right.label, "ru"));
  }, [open, options, query, selected, stats.counts,statsUnavailable,statsLoaded,japaneseAuctions,contextQuery]);

  const choose = (make: string) => {
    setQuery("");
    onChange(!make ? "" : (selected.some(item=>item.toLowerCase()===make.toLowerCase()) ? selected.filter(item => item.toLowerCase() !== make.toLowerCase()) : [...selected, make]).join(","));
  };

  const triggerLabel = selected.length === 0
    ? "Любая марка"
    : selected.length === 1
      ? selected[0]
      : `Выбрано марок: ${selected.length}`;

  const menu=<div data-japan-source-directory-state={japaneseAuctions?(statsLoading?'loading':statsUnavailable?'unavailable':statsLoaded?'ready':'loading'):undefined} className={phone?"flex h-full min-h-0 flex-col rounded-2xl bg-[var(--ac-surface)] p-3 text-[var(--ac-text)]":"ac-filter-dropdown absolute left-0 right-0 top-[calc(100%+7px)] overflow-hidden rounded-2xl p-2"}>
      <div className="mb-1.5">
        <input autoFocus value={query} onChange={(event) => {setLimit(32);setQuery(event.target.value)}} placeholder="Найти марку" className="ac-filter-search h-10 w-full rounded-xl px-3 text-sm font-bold outline-none" />
      </div>
      <div onScroll={event=>{const el=event.currentTarget;if(el.scrollTop+el.clientHeight>=el.scrollHeight-400)setLimit(n=>n+40)}} className={`ac-brand-options ac-hide-scrollbar space-y-1 overflow-y-auto overscroll-contain ${phone?"min-h-0 flex-1":"max-h-64"}`}>
        {selected.length ? <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => choose("")} className="ac-filter-option mb-1 flex min-h-10 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-black"><span>Любая марка</span><span className="text-[var(--ac-muted)]">×</span></button> : null}
        {brands.slice(0,limit).map((option) => {
          const active = selected.some(make => make.toLocaleLowerCase("ru-RU") === option.value.toLocaleLowerCase("ru-RU"));
          const modelCount=counts.get(option.value.toLocaleLowerCase('ru-RU'))||0;
          return <button key={option.value} type="button" data-facet-value={option.value} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(option.value)} className={`ac-filter-option flex min-h-12 w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left ${active ? "is-brand-selected" : ""}`} aria-pressed={active}>
            <BrandLogoVisual brand={option.value} className="h-8 w-12 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-sm font-black">{option.label}<span className="ml-1.5 text-[11px] font-bold text-[var(--ac-muted)]">· {modelCount ? modelCountLabel(modelCount) : "…"}</span></span>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-black transition ${active ? "text-red-500" : "border border-[var(--ac-border)] text-transparent"}`}>✓</span>
          </button>;
        })}
        {brands.length>limit&&<button type="button" className="w-full min-h-11" onClick={()=>setLimit(n=>n+40)}>Показать ещё</button>}
        {japaneseAuctions&&statsUnavailable?<button type="button" className="min-h-11 w-full px-3 py-4 text-sm font-bold" onClick={()=>setRetry(value=>value+1)}>Не удалось загрузить марки. Повторить</button>:null}
        {!brands.length&&japaneseAuctions&&statsLoading?<div className="px-3 py-5 text-center text-sm font-bold text-[var(--ac-muted)]">Загружаем марки…</div>:null}
        {!brands.length&&(!japaneseAuctions||!statsLoading&&!statsUnavailable) ? <div className="px-3 py-5 text-center text-sm font-bold text-[var(--ac-muted)]">Марка не найдена</div> : null}
      </div>
    <button type="button" className="mt-2 min-h-11 w-full shrink-0 rounded-xl bg-red-500 font-bold text-white" onClick={()=>{setOpen(false);setQuery("")}}>Применить</button></div>;
  return <div ref={root} className={`relative min-w-0 ${open ? "z-[245]" : "z-0"} ${className}`}>
    <input type="hidden" name="make" value={selected.join(',')} />
    <button type="button" onClick={() => {setLimit(32);setPhone(window.innerWidth<1024);setOpen(current=>!current)}} className="ac-filter-control flex h-13 w-full items-center justify-between gap-2 rounded-[15px] px-4 text-left text-sm font-black" aria-expanded={open} aria-label="Выбрать марки автомобилей">
      <span className="flex min-w-0 items-center gap-2"><span className="truncate">{triggerLabel}</span></span><Chevron open={open} />
    </button>
    {open&&(phone?createPortal(<div ref={overlay} role="dialog" aria-modal="true" aria-label="Выбор марки" className="fixed inset-x-0 top-0 z-[25000] h-dvh bg-black/65 p-2" onClick={e=>e.stopPropagation()}>{menu}</div>,document.body):menu)}
  </div>;
}
