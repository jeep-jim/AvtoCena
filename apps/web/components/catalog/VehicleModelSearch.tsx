"use client";
import {uniqueOptions} from "../../lib/catalog/filter-display";
import {seriesMatcher as matchSeries} from '@/lib/catalog/model-discovery-series';
import {inventoryScope} from './MarketFilterInventory';
import {inventorySpellings} from '@/lib/catalog/model-discovery-spelling';
import {groupFilterModels} from "@/lib/catalog/model-filter-options";
import {CatalogChevron} from "./CatalogChevron";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {marketModelChoices,createModelSuggestionSearch, mergeModelSuggestions, typedModelSelection, typedModelMake} from "@/lib/catalog/model-suggestion-search";
import {canonicalCatalogBrand} from "@/lib/catalog/brands";
import {loadModelSuggestions} from "@/lib/catalog/model-suggestion-loader";
import {modelDirectoryMarkets} from "@/lib/catalog/market-selection";
import {matchesCatalogModel} from "@/lib/catalog/model-filter";
import {catalogTypedModelSelection} from "@/lib/catalog/catalog-model-text-selection";

type ModelSuggestion = {
  id?: string;
  make: string;
  model: string;
  aliases?: string[];
  label?: string;
  related?: boolean;
};

type ModelSelection = { make: string; model: string };
let catalogFilterDependentUiMounted = false;

function clean(value: unknown) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function compact(value: unknown) {
  return clean(value).toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
}

const japanModelCaseKey=(value:string)=>value.trim().toUpperCase();
/** One canonical brand/model choice per SQL-equivalent case spelling.
 * Different literal model spacing and width remain selectable. */
export function japanSourceModelOptions(rows:ModelSuggestion[]){
  const exact=new Map<string,ModelSuggestion&{aliases:string[]}>();
  for(const row of rows){
    const make=canonicalCatalogBrand(row.make),model=japanModelCaseKey(row.model);
    const key=JSON.stringify([make.toLocaleLowerCase('ru-RU'),model]),previous=exact.get(key);
    exact.set(key,{...(previous||row),make,model,aliases:[...new Set([...(previous?.aliases||[]),...(row.aliases||[]),row.model])]});
  }
  return [...exact.values()];
}

function japanModelText(value:string,items:ModelSuggestion[],make=''){
  const literal=value.trim();
  if(items.some(item=>item.model===literal))return literal;
  const brands=new Set((make?make.split(','):items.map(item=>item.make)).map(brand=>compact(canonicalCatalogBrand(brand))));
  // A typed leading make is navigation text, not part of MODEL_NAME. Remove
  // only a make established by the selection or the actual source directory.
  for(let index=literal.lastIndexOf(' ');index>0;index=literal.lastIndexOf(' ',index-1)){
    if(brands.has(compact(canonicalCatalogBrand(literal.slice(0,index)))))return literal.slice(index+1).trim();
  }
  return literal;
}

export function japanTypedModelSelection(query:string,items:ModelSuggestion[],multiple:boolean,make='',complete=false){
  return [...new Set((multiple?query.split(','):[query]).map(value=>{
    const literal=items.find(item=>japanModelCaseKey(item.model)===japanModelCaseKey(value));if(literal)return literal.model;
    const name=japanModelText(value,items,make);
    // A4 remains the requested family even if this page currently shows only
    // A4 AVANT or a normalized-equal Ａ４/A 4 spelling. Those suggestions must
    // not change the literal family used by incomplete-directory fallback.
    if(items.some(item=>matchesCatalogModel(item.model,name,item.make)))return japanModelCaseKey(name);
    return catalogTypedModelSelection(name,items,false,complete).model;
  }).filter(Boolean))].join(multiple?'|':'');
}

export function japanTypedModelMake(selection:string,items:ModelSuggestion[],typed=''){
  const brands=new Set<string>();
  for(const model of selection.split('|').filter(Boolean)){
    const literal=items.filter(item=>item.model===model);
    let matches=literal.length?literal:items.filter(item=>[item.model,...(item.aliases||[])].some(name=>compact(name)===compact(model)));
    const explicitMake=typed.split(',').some(value=>japanModelText(value,items)!==value.trim()&&compact(japanModelText(value,items))===compact(model));
    if(!matches.length&&explicitMake)matches=items.filter(item=>matchesCatalogModel(item.model,model,item.make));
    if(!matches.length)return '';
    for(const row of matches)brands.add(canonicalCatalogBrand(row.make));
  }
  return brands.size===1?[...brands][0]:'';
}

function ensureCatalogFilterLayoutPolish() {
  const styleId = "ac-catalog-filter-layout-dependent-polish";
  if (!document.getElementById(styleId)) {
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      @media(min-width:1024px){
        .ac-catalog-filter-panel input.ac-filter-control[name="model"]{height:52px!important;min-height:52px!important;border-radius:15px!important}
        .ac-catalog-filter-panel .ac-primary-lower-grid{grid-template-columns:minmax(0,1fr) minmax(0,.7fr) minmax(260px,1fr) minmax(130px,.55fr)!important;gap:10px!important}
      }
      @media(max-width:1023px){
        .ac-mobile-filter-sheet input.ac-filter-control[name="model"]{height:46px!important;min-height:46px!important;border-radius:13px!important}
        .ac-mobile-filter-sheet .ac-mobile-secondary-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}
        .ac-mobile-filter-sheet .ac-mobile-secondary-grid .ac-filter-control{min-width:0!important;padding-left:11px!important;padding-right:11px!important;font-size:12px!important}
        .ac-mobile-filter-sheet .ac-mobile-secondary-grid>.ac-mobile-secondary-span{grid-column:1/-1!important}
        .ac-mobile-filter-sheet .ac-mobile-eyebrow-hidden{display:none!important}
        .ac-mobile-filter-sheet.ac-mobile-filter-sheet.ac-mobile-filter-sheet .ac-filter-clear--mobile{margin-left:auto!important;margin-right:24px!important}
        .ac-filter-more-button>.ac-filter-tray-main{display:inline-flex!important;align-items:center!important;gap:8px!important;min-width:0!important}
        .ac-filter-more-button>.ac-filter-tray-main>svg{width:20px!important;height:20px!important;flex:0 0 20px!important}
        .ac-filter-more-button>.ac-filter-tray-clear{order:5!important;margin-left:auto!important;margin-right:0!important}
      }
    `;
    document.head.appendChild(style);
  }

  const desktop = document.querySelector<HTMLElement>(".ac-catalog-filter-panel");
  if (desktop) {
    Array.from(desktop.children).forEach((child) => {
      const row = child as HTMLElement;
      if (row.querySelector(".ac-power-limit") && row.querySelector(".ac-electric-filter") && row.querySelector(".ac-sort-control")) row.classList.add("ac-primary-lower-grid");
    });
  }

  const sheet = document.querySelector<HTMLElement>(".ac-mobile-filter-sheet");
  if (sheet) {
    const header = sheet.querySelector<HTMLElement>(":scope > div:first-child > div:nth-child(2)");
    header?.querySelectorAll<HTMLElement>("div").forEach((element) => {
      if (!element.children.length && clean(element.textContent).toLocaleLowerCase("ru-RU") === "каталог") element.classList.add("ac-mobile-eyebrow-hidden");
    });


    const advanced = sheet.querySelector<HTMLElement>(".ac-advanced-fields");
    advanced?.querySelectorAll<HTMLElement>(":scope > div").forEach((grid) => {
      const secondaryNames = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="hidden"][name]')).map((input) => input.name);
      if (!secondaryNames.some((name) => ["bodyType", "transmission", "fuel", "drive"].includes(name))) return;
      grid.classList.add("ac-mobile-secondary-grid");
      const visibleChildren = Array.from(grid.children).filter((child) => !(child as HTMLElement).classList.contains("ac-mobile-market-field"));
      visibleChildren.forEach((child) => (child as HTMLElement).classList.remove("ac-mobile-secondary-span"));
      if (visibleChildren.length % 2 === 1) (visibleChildren.at(-1) as HTMLElement | undefined)?.classList.add("ac-mobile-secondary-span");
    });
  }

  const tray = document.querySelector<HTMLElement>(".ac-filter-more-button");
  if (tray) {
    const main = tray.querySelector<HTMLElement>(":scope > span:first-child");
    if (main) {
      main.classList.add("ac-filter-tray-main");
      const icon = tray.querySelector<SVGElement>(":scope > svg");
      if (icon && !main.contains(icon)) main.prepend(icon);
    }
    const clear = tray.querySelector<HTMLElement>(":scope > .ac-filter-tray-clear");
    if (clear && clear !== tray.lastElementChild) tray.appendChild(clear);
  }
}

function useCatalogFilterDependentUi(enabled = true) {
  useEffect(() => {
    if (!enabled || catalogFilterDependentUiMounted) return;
    catalogFilterDependentUiMounted = true;
    let frame = 0;
    const refresh = () => {
      frame = 0;
      ensureCatalogFilterLayoutPolish();
    };
    const requestRefresh = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(refresh);
    };
    let delay = 0;
    const delayedRefresh = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(".ac-catalog-filter-panel, .ac-mobile-filter-sheet")) return;
      window.clearTimeout(delay);
      delay = window.setTimeout(requestRefresh, 260);
    };

    refresh();
    const observer = new MutationObserver((records) => {
      if (records.some(record => {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        return Boolean(target?.closest(".ac-catalog-filter-panel, .ac-mobile-filter-sheet")) || Array.from(record.addedNodes).some(node => node instanceof Element && (node.matches(".ac-catalog-filter-panel, .ac-mobile-filter-sheet") || node.querySelector(".ac-catalog-filter-panel, .ac-mobile-filter-sheet")));
      })) requestRefresh();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("input", delayedRefresh, true);
    document.addEventListener("change", delayedRefresh, true);
    document.addEventListener("click", delayedRefresh, true);
    window.addEventListener("popstate", requestRefresh);
    window.addEventListener("resize", requestRefresh);

    return () => {
      catalogFilterDependentUiMounted = false;
      window.clearTimeout(delay);
      observer.disconnect();
      document.removeEventListener("input", delayedRefresh, true);
      document.removeEventListener("change", delayedRefresh, true);
      document.removeEventListener("click", delayedRefresh, true);
      window.removeEventListener("popstate", requestRefresh);
      window.removeEventListener("resize", requestRefresh);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [enabled]);
}

export function VehicleModelSearch({
  value,
  make,
  placeholder = "Любая модель",
  onMakeChange,
  onValueChange,
  onSubmit,
  className = "",
  inputClassName = "ac-filter-control h-13 w-full rounded-[15px] px-4 text-sm font-black outline-none",
  contextual = true,
  required = false,
  multiple = false,
  contextQuery,
  sourceItems,
}: {
  value: string;
  make: string;
  placeholder?: string;
  onMakeChange?: (make: string) => void;
  onValueChange?: (model: string) => void;
  onSubmit?: (selection: ModelSelection) => void;
  className?: string;
  inputClassName?: string;
  contextual?: boolean;
  required?: boolean;
  multiple?: boolean;
  contextQuery?: string;
  sourceItems?:ModelSuggestion[];
}) {
  const [query, setQuery] = useState(multiple ? value.split("|").filter(Boolean).join(", ") : value || "");
  const [remoteItems, setItems] = useState<ModelSuggestion[]>([]);
  const [directory,setDirectory]=useState<ReturnType<typeof createModelSuggestionSearch>|null>(null);
  const [inventory,setInventory]=useState<ReturnType<typeof createModelSuggestionSearch>|null>(null);
  const [stockDirectory,setStockDirectory]=useState<ReturnType<typeof createModelSuggestionSearch>|null>(null);
  const [supplierLoading,setSupplierLoading]=useState(0);
  const [supplierError,setSupplierError]=useState(false);
  const [supplierResult,setSupplierResult]=useState<{key:string;searches:Array<ReturnType<typeof createModelSuggestionSearch>>;complete:boolean}>({key:'',searches:[],complete:false});
  const [visibleCount,setVisibleCount]=useState(60);
  const [inventoryError,setInventoryError]=useState(false);
  const [inventoryLoading,setInventoryLoading]=useState(false);
  const [directoryError,setDirectoryError]=useState(false),[retry,setRetry]=useState(0);
  const searchQuery = multiple ? query.split(",").at(-1)?.trim() || "" : query;
  const [open, setOpen] = useState(false);
  const sourceStock=new URLSearchParams(contextQuery||'').get('stock')||'';
  const sourceMarket=new URLSearchParams(contextQuery||'').get('market')||'';
  const japaneseAuctions=contextual&&sourceMarket==='japan'&&sourceStock!=='green';
  const supplierKey=JSON.stringify([sourceMarket,sourceStock,make,Boolean(sourceItems)]);
  const supplierSearches=useMemo(()=>supplierResult.key===supplierKey?supplierResult.searches:[],[supplierKey,supplierResult]);
  const scope=contextual?inventoryScope(sourceMarket,sourceStock):'';
  const inventoryKey=JSON.stringify([scope||sourceMarket,make]);
  const [loadedKey,setLoadedKey]=useState('');
  const sourceOnly=Boolean(scope)||japaneseAuctions||Boolean(sourceItems)&&(sourceStock==='green'||sourceMarket==='georgia');
  const marketSearch=useMemo(()=>{
    // Global discovery may also use spellings of live rows. Never use a
    // previous market's cached rows to populate a different market.
    if(!open||!contextual||japaneseAuctions||(!scope&&sourceMarket))return null;
    const rows=sourceItems??(loadedKey===inventoryKey?inventory?.('',make):undefined);
    if(!rows)return null;
    const makes=new Set(make.split(',').filter(Boolean).map(canonicalCatalogBrand));
    const present=rows.filter(row=>!makes.size||makes.has(canonicalCatalogBrand(row.make)));
    return createModelSuggestionSearch({version:1,allowSingleLetter:Boolean(scope||!sourceMarket),brands:[],models:present.map(row=>[row.make,row.model,
      [...new Set([...(row.aliases||[]),...inventorySpellings(row.model)])],1])});
  },[scope,open,sourceItems,loadedKey,inventoryKey,inventory,make,contextual,japaneseAuctions,sourceMarket]);
  const sourceSearch=useMemo(()=>sourceItems&&!scope?createModelSuggestionSearch({version:1,allowSingleLetter:true,brands:[],models:sourceItems.map(item=>[item.make,item.model,item.aliases||[],1])}):null,[sourceItems,scope]);
  const ungrouped=useMemo(()=>{
    if(contextual&&multiple&&!open)return [];
    // A Japanese auction option must come from this source's directory or an
    // actual visible auction row. Encyclopedia/stock names are not availability.
    if(japaneseAuctions)return japanSourceModelOptions([...supplierSearches.flatMap(search=>search(searchQuery,make)),...(sourceSearch?.(searchQuery,make)||[])]);
    if(scope)return marketModelChoices(marketSearch?.(searchQuery,make)||[],searchQuery);
    const stockMatches=marketSearch?.(searchQuery,make)??(loadedKey===inventoryKey?inventory?.(searchQuery,make):undefined)??[];
    const local=sourceSearch?mergeModelSuggestions(stockMatches,mergeModelSuggestions(sourceSearch(searchQuery,make),sourceOnly?[]:directory?.(searchQuery,make)||[],searchQuery),searchQuery):contextual?mergeModelSuggestions(stockMatches,directory?.(searchQuery,make)||[],searchQuery):remoteItems.map(item=>({...item,aliases:item.aliases||[]}));
    const merged=mergeModelSuggestions([...supplierSearches.flatMap(search=>search(searchQuery,make)),...(stockDirectory?.(searchQuery,make)||[])],local,searchQuery);
    // A typed family must expose its distinct model names, including Cross/L
    // variants. The merge above already removes normalized-equal duplicates.
    return contextual&&!searchQuery.trim()?groupFilterModels(merged):merged;
  },[open,multiple,scope,inventoryKey,loadedKey,marketSearch,sourceSearch,sourceOnly,japaneseAuctions,contextual,inventory,directory,searchQuery,make,remoteItems,supplierSearches,stockDirectory]);
  const candidates=useMemo(()=>{
    const rows=uniqueOptions(ungrouped);
    if(!contextual)return rows;
    const names=new Set(rows.map(row=>row.make.toLowerCase()+'|'+compact(row.model)));
    const needle=compact(searchQuery);
    return rows.filter(row=>{
      const words=row.model.split(/\s+/);
      for(let i=1;i<words.length;i++){
        const base=compact(words.slice(0,i).join(' '));
        if(base.length>=2&&(!needle||base.startsWith(needle))&&names.has(row.make.toLowerCase()+'|'+base))return false;
      }
      return true;
    });
  },[ungrouped,contextual,searchQuery]);
  const items=useMemo(()=>{
    if(!/^mercedes[ -]?benz$/i.test(make.trim()))return candidates;
    const letters=new Set<string>();
    for(const item of candidates){
      const name=item.model.replace(/^(?:mercedes[ -](?:benz|amg)[ -])?(?:amg[ -])?/i,'');
      const code=/^([a-z])(?=[ -]?(?:class\b|\d{2,3}))/i.exec(name)?.[1].toUpperCase();
      if(code&&matchSeries(make,code)?.(item.model))letters.add(code);
    }
    const queryCode=searchQuery.trim().toUpperCase();
    const groups=[...letters].sort().filter(code=>(!queryCode||queryCode===code)&&!candidates.some(i=>i.model.toUpperCase()===code));
    return [...groups.map((model):typeof candidates[number]=>({make,model,aliases:[]})),...candidates];
  },[candidates,make,searchQuery]);
  useEffect(()=>setVisibleCount(60),[searchQuery,make]);
  const [loading, setLoading] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialogInput=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDivElement>(null);
  const [mobile,setMobile]=useState(false);
  const [viewport,setViewport]=useState<{top:number;height:number}|null>(null);
  const closeRef=useRef(()=>{});
  const closingWithoutApply=useRef(false);
  useEffect(()=>{const media=window.matchMedia('(max-width:1023px)');const sync=()=>setMobile(media.matches&&contextual&&multiple);sync();media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync);},[contextual,multiple]);
  useEffect(()=>{
    if(!open||!mobile)return;
    const previous=document.body.style.overflow;document.body.style.overflow='hidden';
    const update=()=>{const v=window.visualViewport;setViewport({top:v?.offsetTop||0,height:v?.height||window.innerHeight});};
    const keydown=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closeRef.current();}if(event.key==='Tab'){const controls=dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input');const first=controls?.[0],last=controls?.[controls.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};
    update();window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);window.addEventListener('resize',update);window.addEventListener('keydown',keydown,true);
    return()=>{document.body.style.overflow=previous;window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);window.removeEventListener('resize',update);window.removeEventListener('keydown',keydown,true);};
  },[open,mobile]);
  const submitRef = useRef(onSubmit);

  useCatalogFilterDependentUi(contextual);
  useLayoutEffect(() => { submitRef.current = onSubmit; }, [onSubmit]);
  useEffect(() => { if (!multiple) setQuery(value || ""); }, [value, multiple]);
  useEffect(() => {
    if (multiple && document.activeElement !== input.current && document.activeElement !== dialogInput.current && !(mobile&&open)) setQuery(value.split("|").filter(Boolean).join(", "));
  }, [value, multiple, mobile, open]);
  const selectedModels = value.split("|").map(name=>japaneseAuctions?name.trim():clean(name)).filter(Boolean);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node) && !dialog.current?.contains(event.target as Node)) { if(mobile)closeRef.current();else setOpen(false); }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape"&&!mobile) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open,mobile]);

  useEffect(()=>{
    setSupplierResult(current=>japaneseAuctions&&current.key===supplierKey?current:{key:supplierKey,searches:[],complete:false});
    setSupplierError(false);setSupplierLoading(0);
    if(scope||!contextual||!open||sourceStock==='green'||sourceMarket==='georgia'&&sourceItems)return;
    const markets=modelDirectoryMarkets(sourceMarket,make,Boolean(sourceItems));
    let cancelled=false;setSupplierLoading(markets.length);
    // Each directory can extend the picker immediately, independently of peers.
    for(const market of markets)loadModelSuggestions(true,{market,make,...(sourceStock==='trades'?{stock:'trades'}:{})}).then(search=>{
      if(!cancelled){
        setSupplierResult(current=>{
          const previous=current.key===supplierKey?current.searches:[];
          if(japaneseAuctions&&search.stale&&previous.length){
            const rows=japanSourceModelOptions([...previous.flatMap(read=>read('',make)),...search('',make)]);
            const retained=createModelSuggestionSearch({version:1,brands:[],models:rows.map(row=>[row.make,row.model,row.aliases,1])});
            return {key:supplierKey,searches:[retained],complete:false};
          }
          return {key:supplierKey,searches:japaneseAuctions?[search]:[...previous,search],complete:!search.stale};
        });
        if(search.stale)setSupplierError(true);
      }
    }).catch(()=>{if(!cancelled){setSupplierError(true);setSupplierResult(current=>current.key===supplierKey?{...current,complete:false}:current);}}).finally(()=>{if(!cancelled)setSupplierLoading(count=>Math.max(0,count-1));});
    return()=>{cancelled=true;};
  },[Boolean(sourceItems),contextual,sourceMarket,sourceStock,make,open,retry,japaneseAuctions,supplierKey]);

  useEffect(()=>{
    if(sourceOnly||!contextual||!open||directory)return;
    let cancelled=false;setLoading(true);setDirectoryError(false);
    loadModelSuggestions().then(search=>{if(!cancelled){setLoading(false);setDirectory(()=>search);}}).catch(()=>{if(!cancelled)setDirectoryError(true);}).finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[sourceOnly,contextual,open,directory,retry]);

  useEffect(()=>{
    if(japaneseAuctions||sourceItems||!contextual||!open)return;
    let cancelled=false;setInventoryLoading(true);setInventoryError(false);
    loadModelSuggestions(true,undefined,make,scope||sourceMarket).then(search=>{if(!cancelled){setLoadedKey(inventoryKey);setInventoryLoading(false);setInventory(()=>search);}})
      .catch(()=>{if(!cancelled)setInventoryError(true);})
      .finally(()=>{if(!cancelled)setInventoryLoading(false);});
    return()=>{cancelled=true;};
  },[scope,inventoryKey,japaneseAuctions,sourceItems,contextual,open,retry,make,sourceMarket]);
  useEffect(()=>{
    if(scope||japaneseAuctions||sourceItems||!contextual||!open||sourceMarket&&!sourceMarket.split('|').some(market=>market==='japan'||market==='green'))return;
    let cancelled=false;
    loadModelSuggestions(true,undefined,make,'green').then(search=>{if(!cancelled)setStockDirectory(()=>search);})
      .catch(()=>{if(!cancelled)setInventoryError(true);});
    return()=>{cancelled=true;};
  },[scope,inventoryKey,japaneseAuctions,sourceItems,contextual,open,retry,make,sourceMarket]);
  const searching = scope?!marketSearch&&!inventoryError:japaneseAuctions?supplierLoading>0:loading || (contextual && ((!directory&&!directoryError&&!sourceOnly) || inventoryLoading || supplierLoading>0));
  const suggestionError = scope?!marketSearch&&inventoryError:japaneseAuctions?supplierError:directoryError || inventoryError || supplierError;

  const multipleMakes = String(make || "").split(",").map(clean).filter(Boolean).length > 1;
  const canSearch = Boolean(scope || (contextual&&!sourceMarket) || !clean(searchQuery) || clean(make) || compact(searchQuery).length >= 2);
  useEffect(() => {
    if(sourceItems||contextual)return;
    if (!open || !canSearch) {
      setItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: clean(searchQuery), make: clean(make), limit: "50" });
        if (!contextual) params.set("scope", "autocalc");
        const response = await fetch(`/api/catalog/models?${params.toString()}`, { cache: "no-store", signal: controller.signal });
        const payload = response.ok ? await response.json() : { items: [] };
        if (!controller.signal.aborted) setItems(Array.isArray(payload?.items) ? payload.items : []);
      } catch {
        if (!controller.signal.aborted) setItems([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 160);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [sourceItems, canSearch, make, open, searchQuery, contextual]);

  const exact = useMemo(() => {
    if(japaneseAuctions){const literal=items.find(item=>item.model===searchQuery.trim());if(literal)return literal;}
    const requested = compact(searchQuery);
    return items.find((item) => compact(item.model) === requested || (item.aliases || []).some((alias) => compact(alias) === requested));
  }, [items, searchQuery,japaneseAuctions]);

  const applySelection = (item: ModelSuggestion) => {
    if (multiple) {
      const next = selectedModels.includes(item.model) ? selectedModels.filter(model => model !== item.model) : [...selectedModels, item.model];
      onValueChange?.(next.join("|"));
      if (!make) onMakeChange?.(item.make);
      setQuery(mobile ? "" : next.length ? `${next.join(", ")}, ` : "");
      setOpen(true);
      (mobile?dialogInput:input).current?.focus({preventScroll:true});
      return root.current?.closest("form") || null;
    }
    setQuery(item.model);
    setOpen(false);
    onValueChange?.(item.model);
    onMakeChange?.(item.make);
    const form = root.current?.closest("form");
    const modelInput = input.current;
    const makeInput = form?.querySelector<HTMLInputElement>('input[name="make"]');
    if (modelInput) modelInput.value = item.model;
    if (makeInput) makeInput.value = item.make;
    return form;
  };

  const choose = (item: ModelSuggestion, submit = false) => {
    if (!submit) {
      applySelection(item);
      return;
    }

    let form: HTMLFormElement | null = null;
    flushSync(() => { form = applySelection(item); });
    const selection = { make: item.make, model: item.model };
    window.requestAnimationFrame(() => {
      if (submitRef.current) submitRef.current(selection);
      else form?.requestSubmit();
    });
  };

  const directoryComplete=japaneseAuctions?supplierLoading===0&&!supplierError&&supplierResult.key===supplierKey&&supplierResult.complete:!searching&&!suggestionError;
  const typedSelection = () => japaneseAuctions?japanTypedModelSelection(query,items,multiple,make,directoryComplete):contextual?catalogTypedModelSelection(query,items,multiple,directoryComplete,multiple?selectedModels:[]).model:typedModelSelection(query, items, multiple, false);
  const typedMake = (selection:string) => {
    if(!contextual)return typedModelMake(selection,items);
    // A leading Japanese make is explicit input. It still has to come from
    // the selected make or this source's actual model directory.
    const names=(multiple?query.split(','):[query]).map(value=>value.trim()).filter(Boolean);
    if(japaneseAuctions&&names.length&&names.every(name=>japanModelText(name,items,make)!==name))return japanTypedModelMake(selection,items,query);
    return catalogTypedModelSelection(query,items,multiple,directoryComplete,multiple?selectedModels:[]).make;
  };
  const applyTypedModel = () => {
    if(multiple&&(!query.trim()||query===value.split("|").filter(Boolean).join(", "))){
      setOpen(false);
      input.current?.blur();dialogInput.current?.blur();
      return;
    }
    const typed=typedSelection();
    const next=mobile&&multiple?[...new Set([...selectedModels,...typed.split("|").filter(Boolean)])].join("|"):typed;
    if(!make){const inferred=typedMake(next);if(inferred)onMakeChange?.(inferred);}
    if(next!==value)onValueChange?.(next);
    setQuery(multiple ? next.split("|").join(", ") : next);
    setOpen(false);
    input.current?.blur();dialogInput.current?.blur();
  };
  closeRef.current=applyTypedModel;
  const collapseModels = () => {
    // The header only dismisses the picker. The lower Apply button keeps the
    // existing typed-selection behavior; a blur caused here must not apply it.
    closingWithoutApply.current=true;
    setQuery(multiple ? value.split("|").filter(Boolean).join(", ") : value || "");
    setOpen(false);
    try { input.current?.blur();dialogInput.current?.blur(); }
    finally { closingWithoutApply.current=false; }
  };

  const options=<>


      {mobile&&<input ref={dialogInput} autoFocus type="search" aria-label="Поиск модели" value={query} autoComplete="off" spellCheck={false} enterKeyHint="done" placeholder="Начните вводить модель" className="my-2 h-12 w-full shrink-0 rounded-xl bg-[var(--ac-surface-2)] px-3 text-base font-bold outline-none" onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();applyTypedModel();}}}/>}
      {mobile&&multiple&&selectedModels.length>0&&<div className="ac-hide-scrollbar flex shrink-0 gap-2 overflow-x-auto pb-2">{selectedModels.map(model=><button key={model} type="button" aria-label={`Убрать модель ${model}`} onPointerDown={event=>event.preventDefault()} onClick={()=>onValueChange?.(selectedModels.filter(value=>value!==model).join("|"))} className="shrink-0 rounded-full bg-[var(--ac-surface-2)] px-3 py-2 text-xs font-bold">{model} ×</button>)}</div>}
      {multiple && !mobile && <><button type="button" className="ac-filter-option min-h-11 w-full rounded-xl text-sm font-bold" onClick={() => { onValueChange?.(""); setQuery(""); }}>Любая модель</button></>}
      <div className={`ac-model-options ac-hide-scrollbar min-h-0 overflow-y-auto overscroll-contain ${mobile?"flex-1":"max-h-[min(18rem,35dvh)]"}`}>
        {!canSearch ? <div className="px-3 py-4 text-sm font-bold text-[var(--ac-muted)]">Введите минимум 2 символа модели</div> : null}
        {canSearch && searching && !items.length ? <div className="px-3 py-4 text-sm font-bold text-[var(--ac-muted)]">Ищем модель…</div> : null}
        {canSearch && items.length ? items.slice(0,visibleCount).map((item) => <button
          key={item.id || `${item.make}:${item.model}`}
          type="button"
          data-model-value={item.model}
          data-model-make={item.make}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => choose(item)}
          aria-pressed={multiple ? selectedModels.includes(item.model) : undefined}
          className="ac-filter-option flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm font-bold"
        >
          <span className="min-w-0"><span className="block truncate">{item.model}</span>{item.related&&<span className="block text-[11px] font-semibold opacity-70">Похожая модель</span>}{!make || multipleMakes ? <span className="block truncate text-[11px] font-semibold opacity-55">{canonicalCatalogBrand(item.make)}</span> : null}</span>
          {multiple ? <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-sm" style={{ background: selectedModels.includes(item.model) ? "#ff353d" : "var(--ac-surface-3)", border: selectedModels.includes(item.model) ? "1px solid #ff353d" : "1px solid rgba(103,113,130,.55)", color: selectedModels.includes(item.model) ? "#fff" : "transparent" }}>✓</span> : <span className="shrink-0 opacity-70">↵</span>}
        </button>) : null}
        {items.length>visibleCount?<button type="button" className="min-h-11 w-full px-3 py-3 text-sm font-bold" onPointerDown={event=>event.preventDefault()} onClick={()=>setVisibleCount(count=>count+60)}>Показать ещё · {items.length-visibleCount}</button>:null}
        {contextual&&suggestionError?<button type="button" className="px-3 py-4 text-sm font-bold" onClick={()=>setRetry(value=>value+1)}>Не удалось загрузить все модели. Повторить</button>:null}
        {canSearch && !searching && !suggestionError && !items.length ? <div className="px-3 py-4 text-sm font-bold text-[var(--ac-muted)]">Модель не найдена. Попробуйте часть названия</div> : null}
      </div>
      <div className="mt-2 flex shrink-0 gap-2">
        {multiple&&selectedModels.length>0&&<button type="button" onPointerDown={event=>event.preventDefault()} onClick={()=>{onValueChange?.("");setQuery("");}} className="min-h-11 min-w-fit basis-1/4 rounded-xl bg-[var(--ac-surface-2)] px-3 text-sm font-bold">Очистить</button>}
        <button type="button" onPointerDown={event=>event.preventDefault()} onClick={applyTypedModel} className="min-h-11 flex-1 rounded-xl bg-red-500 px-4 text-sm font-bold text-white">Применить</button>
      </div>
  </>;

  return <div ref={root} className={`relative min-w-0 ${open ? "z-[235]" : "z-0"} ${className}`}>
    {multiple && <input type="hidden" name="model" value={value} />}
    <input
      ref={input}
      type="search"
      name={multiple ? undefined : "model"}
      value={query}
      placeholder={placeholder}
      autoComplete="off"
      spellCheck={false}
      readOnly={mobile}
      onClick={()=>{if(mobile){if(multiple)setQuery("");setOpen(true);}}}
      onFocus={() => {if(mobile&&multiple)setQuery("");setOpen(true);}}
      onBlur={(event) => {
        if (!closingWithoutApply.current && !mobile && multiple && !root.current?.contains(event.relatedTarget as Node)) applyTypedModel();
      }}
      onChange={(event) => {
        setQuery(event.target.value);
        if (!multiple) onValueChange?.(event.target.value);
        setOpen(true);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        if (multiple) { applyTypedModel(); return; }
        if(contextual){
          // Enter and Apply share discovery semantics. Explicit option clicks
          // still use the selected make and literal model.
          const model=typedSelection();
          choose({make:make||typedMake(model),model},true);
        }else if (exact) choose(exact, true);
        else { setOpen(false); input.current?.blur(); submitRef.current?.({make, model:japaneseAuctions?query.trim():clean(query)}); }
      }}
      className={inputClassName} style={multiple?{paddingRight:42}:undefined}
      required={required}
      aria-label="Модель автомобиля"
      aria-expanded={open}
      aria-autocomplete="list"
    />
    {multiple&&<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[var(--ac-muted)]"><path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
    {open&&!mobile?<div className="ac-filter-dropdown absolute left-0 right-0 top-[calc(100%+7px)] overflow-hidden rounded-2xl p-2">{options}</div>:null}
    {open&&mobile?createPortal(<div data-model-picker className="fixed inset-x-0 z-[25000] flex items-start justify-center bg-black/65 p-2 backdrop-blur-md" style={{top:viewport?.top||0,height:viewport?.height||'100dvh'}} onMouseDown={event=>event.stopPropagation()} onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget)applyTypedModel();}}><div ref={dialog} role="dialog" aria-modal="true" aria-label="Выбор моделей" className="flex max-h-full w-full max-w-[560px] flex-col overflow-hidden rounded-3xl bg-[var(--ac-surface)] p-3 text-[var(--ac-text)]">{options}</div></div>,document.body):null}
  </div>;
}
