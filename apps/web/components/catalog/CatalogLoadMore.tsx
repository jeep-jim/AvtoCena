"use client";
import {needsJapanFirstCards} from "./japan-count-request";
import {catalogPageErrorMessage} from "./page-request-error";
import Link from 'next/link';
import {useDealerBrowsing} from "@/components/dealers/DealerBrowsingContext";
import {dealerBrowsingHref} from "@/lib/dealers/browsing-context";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {CatalogLoadedCountUpdate,CatalogResultCountUpdate,useCatalogResultCount} from './CatalogSelectionContext';
import {ajesCountText,exactAjesCount,latestAjesCountSummary,type AjesCountSummary} from '@/lib/catalog/ajes-count-display';
import {CatalogPagination} from "./CatalogPagination";

import { loadMoreGreenCorner } from "./green-corner-load-more-action";
import { loadMoreCatalog, JapanCatalogRefreshRequired } from "./catalog-load-more-action";
import type { JapanNavigation } from "./catalog-load-more-action";
import type { CatalogSearchParams } from "@/lib/catalog/types";

type Batch = {cleanScan?:boolean;japanNavigation?:JapanNavigation;incomplete?:boolean;cursor?:string; nextCursor?:string|null;hasMore?:boolean;page: number; cards: ReactNode; count: number};
type Saved = {batches: Batch[]; total: number|null; scrollY: number; savedAt: number};
// Only LIST knows the position of a numbered page among locally admitted
// rows. Never manufacture an offset from an aggregate or reuse another sort.
function checkedJapanNavigation(batch:Batch, total:number|null, size:number) {
  const {japanNavigation:nav,page,cursor,nextCursor,hasMore,count}=batch;
  if(!nav||batch.incomplete||!Number.isSafeInteger(total)||total===null||total<=0||nav.total!==total
    ||!Number.isSafeInteger(size)||size<1||size>48||nav.pageCount!==Math.ceil(total/size)
    ||nav.pageCount<2||nav.pageCount>1_000_000||!Number.isSafeInteger(page)||page<1||page>nav.pageCount
    ||count!==Math.min(size,total-(page-1)*size)||hasMore!==(page<nav.pageCount))return;
  const {cursors,pageCount}=nav;
  if(!cursors||typeof cursors!=='object'||Array.isArray(cursors))return;
  // Each cursor binds target, source layout and query. Its server-side
  // membership check still runs when the visitor follows the link.
  let binding:string|undefined;
  for(const target of [page-1,page,page+1,pageCount]){
    if(target<2||target>pageCount)continue;
    const token=cursors[target];
    const parts=typeof token==='string'&&/^(j[145])\.([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64}|-)(?:\.([a-f0-9]{64}))?$/.exec(token);
    if(!parts||(parts[1]==='j5')!==Boolean(parts[7])||Number(parts[2])>1_000_000||Number(parts[3])>=48||Number(parts[4])!==target
      ||(parts[3]==='0')!==(parts[6]==='-'))return;
    const current=(parts[1]==='j5'?'j1':parts[1])+'.'+parts[5];
    if(binding&&binding!==current)return;
    binding=current;
  }
  if(page===1?Boolean(cursor):cursor!==cursors[page])return;
  if(hasMore?nextCursor!==cursors[page+1]:nextCursor!==null)return;
  return nav;
}

// React nodes remain in this tab, never serialized into cookies or sent back to
// the server. Returning from a detail page restores already fetched batches.
const visits = new Map<string, Saved>();
const TTL = 30 * 60_000;

type DriveUpdate={summary:AjesCountSummary;navigation?:JapanNavigation};
function streamedNavigation(batches:Batch[],update:DriveUpdate|undefined,size:number){
  const links=update?.navigation;
  if(!links)return;
  if(batches.length===1)return links;
  // The user may already have appended cards. Keep their real j1 cursors
  // and carry over only the verified last link from the original page.
  const last=batches.at(-1)!;
  const cursors:Record<string,string>={...links.cursors};
  for(const batch of batches)if(batch.cursor)cursors[batch.page]=batch.cursor;
  if(last.nextCursor)cursors[last.page+1]=last.nextCursor;
  return checkedJapanNavigation({...last,japanNavigation:{...links,cursors}},links.total,size);
}

export function CatalogLoadMore({query, pendingDrive, driveTicket, initialPage, initialTotal, initialCount, initialCards, greenQuery, initialHasMore, initialNextCursor, initialJapanNavigation, resultQueryKey, initialIncomplete:initialFailure=false, initialScanLimited=false, initialPageKey, sourceScopeComplete}: {
  driveTicket?:string; pendingDrive?:Promise<DriveUpdate|null>;resultQueryKey?:string; resultCountLabel?:string; initialIncomplete?:boolean; initialScanLimited?:boolean; initialPageKey?:string; sourceScopeComplete?:boolean;
  initialJapanNavigation?:JapanNavigation; initialNextCursor?:string|null; initialHasMore?:boolean; greenQuery?: Record<string,string|undefined>; query: CatalogSearchParams; initialPage: number; initialTotal: number|null; initialCount: number; initialCards: ReactNode;
}) {
  const dealer=useDealerBrowsing();
  const streamedCount=useCatalogResultCount(resultQueryKey);
  const green = greenQuery !== undefined;
  const continuousJapanGrid = query.market === 'japan' && !green;
  // A capped local scan is incomplete for page links, but does not invalidate
  // an independent exact count. Outages and stale responses still block both.
  const initialIncomplete=initialFailure||initialScanLimited;
  const basePath = green ? "/cars/green" : "/cars";
  const key = JSON.stringify([dealer?.id,basePath, greenQuery, Object.entries(query).sort(([a],[b])=>a.localeCompare(b)), initialPage, initialPageKey])
    +(continuousJapanGrid?JSON.stringify([initialJapanNavigation,initialIncomplete,sourceScopeComplete]):"");
  const [batches, setBatches] = useState<Batch[]>([{cleanScan:initialScanLimited&&!initialFailure,incomplete:initialIncomplete,page: initialPage, cards: initialCards, count: initialCount, hasMore:initialHasMore, cursor:query.after, nextCursor:initialNextCursor,japanNavigation:initialJapanNavigation}]);
  const [total, setTotal] = useState(initialTotal);
  const [countSummary,setCountSummary]=useState<AjesCountSummary|null>(null);
  const [late,setLate]=useState<{key:string;source:Promise<DriveUpdate|null>;update:DriveUpdate}>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshRequired,setRefreshRequired]=useState(false);
  const prepared = useRef<{key:string;page:number;at:number;promise:ReturnType<typeof loadMoreCatalog> | ReturnType<typeof loadMoreGreenCorner>} | null>(null);
  const activeKey = useRef(key);
  activeKey.current = key;
  const lock = useRef(false);
  const mounted = useRef(true);
  const list = useRef<HTMLDivElement>(null);
  const live = useRef({batches, total});
  live.current = {batches, total};

  useLayoutEffect(() => {
    mounted.current = true;
    setRefreshRequired(false);
    const saved = visits.get(key);
    if (saved && Date.now() - saved.savedAt < TTL && saved.total === initialTotal) {
      setBatches(saved.batches); setTotal(saved.total);
      // Two frames allow the restored cards to establish their layout first.
      let second = 0;
      const frame = requestAnimationFrame(() => {second = requestAnimationFrame(() => window.scrollTo({top: saved.scrollY, behavior: "instant"}));});
      return () => {cancelAnimationFrame(frame); cancelAnimationFrame(second); mounted.current = false;};
    }
    // A new server page must not restore cards from an older membership of
    // the same query. The Japanese caller binds this key to its actual rows.
    if(initialPageKey!==undefined){
      setBatches([{cleanScan:initialScanLimited&&!initialFailure,incomplete:initialIncomplete,page:initialPage,cards:initialCards,count:initialCount,hasMore:initialHasMore,cursor:query.after,nextCursor:initialNextCursor,japanNavigation:initialJapanNavigation}]);
      setTotal(initialTotal);setCountSummary(null);prepared.current=null;setError("");
    }
    return () => {mounted.current = false;};
  }, [key, initialTotal]);

  useEffect(() => {
    const save = () => {
      visits.delete(key);
      visits.set(key, {...live.current, scrollY: window.scrollY, savedAt: Date.now()});
      while (visits.size > 6) visits.delete(visits.keys().next().value!);
    };
    // Save before navigation, so a later effect cleanup cannot capture the
    // detail page's reset scroll position instead of the catalog position.
    const click = (event: MouseEvent) => {
      if ((event.target as Element)?.closest?.('a[href*="/cars/offer/"]')) save();
    };
    document.addEventListener("click", click, true);
    window.addEventListener("pagehide", save);
    return () => {document.removeEventListener("click", click, true); window.removeEventListener("pagehide", save);};
  }, [key]);

  useEffect(()=>{
    if(!pendingDrive||!continuousJapanGrid||initialFailure)return;
    const source=pendingDrive;
    const abort=new AbortController();
    let timer:number|undefined,delay=1200;
    const active=()=>!abort.signal.aborted&&mounted.current&&activeKey.current===key;
    const accept=(update:DriveUpdate|null)=>{
      if(active()&&update&&exactAjesCount(update.summary)!==undefined
        &&(!update.navigation||query.drive==='awd'&&!initialScanLimited&&sourceScopeComplete!==false)){
        setLate({key,source,update});
      }
    };
    // Only the small public update for this rendered page. Never request
    // another LIST or run the supplier's count from a browser timer.
    const end=Date.now()+30*60_000;
    const again=()=>{
      if(!active()||!driveTicket||Date.now()>=end)return;
      timer=window.setTimeout(poll,delay);
      delay=Math.min(delay*2,12_000);
    };
    async function poll(){
      if(!active()||Date.now()>=end)return;
      if(document.hidden){again();return;}
      try{
        const response=await fetch('/api/catalog/japan-drive-status?ticket='+encodeURIComponent(driveTicket!),{
          cache:'no-store',signal:abort.signal,credentials:'omit',redirect:'error',
        });
        if(response.status===202||response.status>=500){again();return;}
        if(response.status!==200)return;
        const body=await response.json();
        if(body.ticket===driveTicket)accept(body.update);
      }catch{again();}
    }
    void Promise.resolve(source).then(update=>update?accept(update):again()).catch(again);
    return ()=>{abort.abort();window.clearTimeout(timer);};
  },[key,pendingDrive,driveTicket,continuousJapanGrid,initialFailure,initialScanLimited,sourceScopeComplete,query.drive]);

  const fallbackQuery = new URLSearchParams(Object.entries(query).filter(([,value]) => value != null && value !== "").map(([key,value])=>[key,String(value)]));
  if (green) { fallbackQuery.delete("market"); for(const [key,value] of Object.entries(greenQuery)) if(value) fallbackQuery.set(key,value); }
  const count = batches.reduce((sum, batch) => sum + batch.count, 0);
  const page = batches[batches.length - 1].page;
  const cursorPaging=initialNextCursor!==undefined;
  const nextCursor=batches.at(-1)!.nextCursor;
  fallbackQuery.delete("after");
  if(cursorPaging&&nextCursor)fallbackQuery.set("after",nextCursor);
  fallbackQuery.set("page", String(page + 1));
  // The header's delayed aggregate belongs to this exact query, never a previous filter.
  const receivedUpdate=late&&late.key===key&&late.source===pendingDrive&&total===null?late.update:undefined;
  const update=receivedUpdate&&(!receivedUpdate.navigation||checkedJapanNavigation(
    {...batches[0],japanNavigation:receivedUpdate.navigation},receivedUpdate.summary.total,Number(query.pageSize??24)
  ))?receivedUpdate:undefined;
  const pageTotal=total??exactAjesCount(update?.summary)??null;
  const sharedTotal=resultQueryKey&&streamedCount?.queryKey===resultQueryKey?streamedCount.total:undefined;
  // A retained summary for this filter can expire while the ticket is open.
  // Resolve the fresh observation before deciding whether to publish it.
  const candidateTotal=query.market==='japan'&&streamedCount?.summary?exactAjesCount(latestAjesCountSummary(streamedCount.summary,update?.summary))??null:pageTotal??(typeof sharedTotal==='number'&&Number.isSafeInteger(sharedTotal)&&sharedTotal>=0?sharedTotal:null);
  const knownTotal=query.market==='japan'&&candidateTotal!==null&&candidateTotal<count?null:candidateTotal;
  const navigation=continuousJapanGrid&&cursorPaging&&sourceScopeComplete!==false&&knownTotal===pageTotal
    &&!batches.some(batch=>batch.incomplete)
    ?checkedJapanNavigation(batches.at(-1)!,knownTotal,Number(query.pageSize??24))
      ??(knownTotal===update?.summary.total?streamedNavigation(batches,update,Number(query.pageSize??24)):undefined)
    :undefined;
  const pageCount = navigation ? navigation.pageCount : cursorPaging ? page+(nextCursor&&batches.at(-1)!.hasMore!==false?1:0) : knownTotal===null ? page+((batches.at(-1)!.hasMore??(batches.at(-1)!.count===24))?1:0) : Math.ceil(knownTotal / 24);
  const windowStart = Math.max(1, Math.min(page - 2, pageCount - 4));
  const numberedPages = [...new Set(cursorPaging?[1,...batches.map(batch=>batch.page).filter(n=>Math.abs(n-page)<=2),...(nextCursor?[page+1]:[]),
    ...(navigation?[page-1,pageCount]:[])]:[1, ...Array.from({length:5},(_,i)=>windowStart+i), pageCount])].filter(n => n >= 1 && n <= pageCount).sort((a,b)=>a-b);
  function pageHref(target: number) {
    const params = new URLSearchParams(fallbackQuery);
    params.set("page", String(target));
    if(cursorPaging){
      params.delete("after");
      const cursor=target===page+1?nextCursor:batches.find(batch=>batch.page===target)?.cursor
        ??(target>1?navigation?.cursors[target]:undefined);
      if(cursor)params.set("after",cursor);
    }
    return dealerBrowsingHref(`${basePath}?${params}`,dealer);
  }
  const incomplete=Boolean(batches.at(-1)!.incomplete);
  const more = batches.at(-1)!.hasMore ?? (knownTotal===null ? page<pageCount : page * 24 < knownTotal && batches[batches.length - 1].count > 0);
  const moreLabel=continuousJapanGrid&&error?'Повторить поиск':continuousJapanGrid&&!count?'Продолжить поиск':'Показать ещё';
  function prepareNext() {
    if (prepared.current?.key === key && prepared.current.page === page + 1 && Date.now()-prepared.current.at<60_000) return prepared.current.promise;
    const promise = green ? loadMoreGreenCorner(greenQuery, page + 1) : loadMoreCatalog(query, page + 1, nextCursor);
    const entry = {key,page:page+1,at:Date.now(),promise};
    prepared.current = entry;
    void promise.catch(()=>{if(prepared.current===entry)prepared.current=null;});
    return promise;
  }
  useEffect(()=>{
    if(!more||query.market==='japan'||query.market==='china'||query.market==='korea')return;
    // Prepare one batch while the visitor reads the visible cars. Do not
    // recursively prefetch the catalogue, or append until explicitly asked.
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    if(connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType||""))return;
    const timer=window.setTimeout(()=>{void prepareNext().catch(()=>{});},350);
    return ()=>window.clearTimeout(timer);
  },[key,page,more]);
  const [resumeIndex,setResumeIndex]=useState(0);
  const offset=resumeIndex<batches.length?resumeIndex:0;
  const seeking=needsJapanFirstCards(continuousJapanGrid,initialPage+offset,knownTotal??(streamedCount?.summary?null:initialTotal),count,batches.slice(offset),batches,
    query.budgetFrom!=null||query.budgetTo!=null||!!query.hasPrice);
  useEffect(()=>{
    if(!seeking||busy||error||refreshRequired)return;
    // Only fill the requested screen. Pause when the tab is hidden.
    let timer:number|undefined;
    const schedule=()=>{
      window.clearTimeout(timer);
      if(document.hidden)return;
      timer=window.setTimeout(()=>{
        if(!document.hidden&&mounted.current&&activeKey.current===key)void load();
      },100);
    };
    schedule();
    document.addEventListener('visibilitychange',schedule);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);};
  },[key,seeking,page,nextCursor,busy,error,refreshRequired,query.after]);
  async function load(retry=false) {
    if (lock.current||refreshRequired) return;
    if(continuousJapanGrid&&!count&&!seeking&&!retry&&batches.length-offset>=8)setResumeIndex(batches.length-1);
    lock.current = true; setBusy(true); setError("");
    try {
      const last=batches.at(-1)!;
      const result = retry ? await loadMoreCatalog(query,last.page,last.cursor) : await prepareNext();
      if (!mounted.current || activeKey.current !== key) return;
      if(retry&&"incomplete" in result&&result.incomplete&&!result.ids.length)throw Error("incomplete_empty_retry");
      setBatches(current => [...(retry?current.slice(0,-1):current), {cleanScan:"cleanScan" in result&&result.cleanScan===true,incomplete:"incomplete" in result&&Boolean(result.incomplete),cursor:retry?last.cursor:nextCursor??undefined, nextCursor:"nextCursor" in result && typeof result.nextCursor === "string" ? result.nextCursor : "nextCursor" in result && result.nextCursor === null ? null : undefined, page: result.page, cards: result.cards, count: result.ids.length,
        japanNavigation:continuousJapanGrid&&"japanNavigation" in result?result.japanNavigation as JapanNavigation|undefined:undefined,
        hasMore:"hasMore" in result && typeof result.hasMore === "boolean" ? result.hasMore : undefined}]);
      setTotal(result.total);
      if(query.market==='japan'&&'countSummary' in result)setCountSummary(current=>latestAjesCountSummary(current,result.countSummary as AjesCountSummary|null|undefined));
    } catch (error) {
      if (mounted.current && activeKey.current===key) {
        if(query.market==='japan'&&error instanceof JapanCatalogRefreshRequired){
          setRefreshRequired(true);prepared.current=null;
          setError(continuousJapanGrid?'Обновить подборку':'Данные подбора обновились. Откройте первую страницу — выбранные фильтры сохранены.');
        }else setError(continuousJapanGrid?'Повторить поиск':catalogPageErrorMessage(error));
      }
    } finally {lock.current = false; if (mounted.current && activeKey.current===key) setBusy(false);}
  }
  return <div ref={list} data-catalog-loaded-count={count} data-catalog-total={knownTotal??undefined} data-catalog-incomplete={continuousJapanGrid?String(incomplete):undefined} data-catalog-error={continuousJapanGrid&&error?'true':undefined} data-catalog-refresh-required={continuousJapanGrid&&refreshRequired?'true':undefined}>
    {query.market==='japan'&&resultQueryKey&&<CatalogLoadedCountUpdate queryKey={resultQueryKey} count={count}/>}
    {resultQueryKey&&update&&knownTotal===update.summary.total&&<CatalogResultCountUpdate queryKey={resultQueryKey} summary={update.summary} text={ajesCountText(update.summary)} total={knownTotal}/>}
    {query.market==='japan'&&resultQueryKey&&countSummary&&<CatalogResultCountUpdate queryKey={resultQueryKey} summary={countSummary} text={ajesCountText(countSummary)} total={exactAjesCount(countSummary)}/>}
    {continuousJapanGrid ? <div data-catalog-japan-grid className="mb-2.5 grid min-w-0 grid-cols-2 gap-2.5 sm:mb-3 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
      {batches.map(batch => <div key={batch.page} data-catalog-batch={batch.page} className="contents">{batch.cards}</div>)}
    </div> : batches.map(batch => <div key={batch.page} data-catalog-batch={batch.page} className="mb-2.5 grid min-w-0 grid-cols-2 gap-2.5 sm:mb-3 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">{batch.cards}</div>)}
    <div className="mx-auto mt-7 flex w-full flex-col items-center gap-3">
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">Загружено автомобилей: {count.toLocaleString("ru-RU")}</p>
      {continuousJapanGrid&&!count&&more&&!error&&!refreshRequired&&<p role="status" className="text-center text-sm text-[var(--ac-muted)]">{busy||seeking?'Ищем автомобили по выбранным фильтрам…':'Поиск ещё не завершён. Продолжить с того же места?'}</p>}
      {!refreshRequired&&(!continuousJapanGrid||batches.every(batch=>batch.count>0))&&pageCount > 1 ? <CatalogPagination page={page} pageCount={pageCount} links={numberedPages.map(number=>({page:number,href:pageHref(number)}))} previousHref={page>1&&(!cursorPaging||page===2||navigation?.cursors[page-1]||batches.some(batch=>batch.page===page-1))?pageHref(page-1):undefined} nextHref={page<pageCount?pageHref(page+1):undefined}/> : null}
      {refreshRequired?null:more ? <a href={pageHref(page+1)} data-no-route-loader="true" role="button" aria-disabled={busy} aria-busy={busy} aria-label={busy ? "Загружаем варианты" : moreLabel} onClick={event => {if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); void load();}} onKeyDown={event => {if (event.key === " ") {event.preventDefault(); void load();}}} className={`ac-catalog-more ${green ? "ac-green-button" : ""} min-h-12 w-full md:w-[calc((100%_-_24px)/3*2_+_12px)] xl:w-[calc((100%_-_12px)/2)] rounded-2xl bg-red-500 px-8 py-3 text-center text-sm font-black text-white transition hover:bg-red-600 ${busy ? "cursor-wait" : ""}`} style={{color:"#fff"}}>{busy ? <><span className="ac-catalog-more__candy" aria-hidden="true"/><span className="ac-catalog-more__label">Загружаем варианты</span></> : moreLabel}</a> : incomplete ? <div className="max-w-md text-center text-sm text-[var(--ac-muted)]">{!continuousJapanGrid&&<p role="status">Показаны сохранённые автомобили. Полный список пока недоступен.</p>}<button type="button" data-no-route-loader="true" disabled={busy} aria-busy={busy} onClick={()=>void load(true)} className="ac-catalog-more relative mt-3 rounded-2xl bg-red-500 px-8 py-3 font-black text-white">{busy?<><span className="ac-catalog-more__candy" aria-hidden="true"/><span className="ac-catalog-more__label">Обновляем список</span></>:continuousJapanGrid?"Повторить поиск":"Повторить"}</button></div> : count>0 ? <p className="text-sm text-[var(--ac-muted)]">{sourceScopeComplete===false?"Вы просмотрели эту подборку.":"Вы посмотрели все доступные предложения"}</p> : null}
      {error ? <div className="max-w-md text-center text-sm text-[var(--ac-text)]"><p role="alert" className={continuousJapanGrid?'sr-only':undefined}>{error}</p>{query.market==='japan'&&cursorPaging&&<Link href={pageHref(1)} prefetch={false} className="mt-2 inline-block font-bold underline">{continuousJapanGrid?'Обновить подборку':'Открыть первую страницу'}</Link>}</div> : null}
    </div>
  </div>;
}
