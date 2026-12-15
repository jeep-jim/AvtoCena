import {CatalogPageRequestError,CATALOG_PAGE_REQUEST_TIMEOUT_MS} from "./page-request-error";
import { CatalogCard } from "./CatalogCard";
import type { CatalogSearchParams } from "@/lib/catalog/types";
import type {AjesCountSummary} from '@/lib/catalog/ajes-count-display';

export type JapanNavigation = {total:number; pageCount:number; cursors:Record<string,string>};

export class JapanCatalogRefreshRequired extends Error {
  constructor(){super('japan_cursor_refresh_required');}
}

// Pagination is a public read, not a mutation. GET avoids the Server Action
// queue and the page/layout render that accompanies an action response.
export async function loadMoreCatalog(query: CatalogSearchParams, page: number, after?:string|null) {
  const params = new URLSearchParams(Object.entries(query).filter(([,v])=>v!==undefined&&v!=="").map(([k,v])=>[k,String(v)]));
  if(after)params.set("after",after);else params.delete("after");
  params.set("marketPage","1");
  params.set("page",String(page));
  const signal=AbortSignal.timeout(CATALOG_PAGE_REQUEST_TIMEOUT_MS);
  let result;
  try {
    const response = await fetch(`/api/catalog/search?${params}`, {signal});
    if(query.market==='japan'&&response.status===409){
      const failure=await response.json().catch(()=>null);
      if(failure?.error==='japan_cursor_refresh_required')throw new JapanCatalogRefreshRequired();
    }
    if (!response.ok) throw new CatalogPageRequestError('unavailable');
    result = await response.json();
  } catch(error) {
    if(signal.aborted)throw new CatalogPageRequestError('timeout');
    throw error;
  }
  if (result.page !== page || !Array.isArray(result.items) || !(Number.isSafeInteger(result.total)||result.total===null)) throw new CatalogPageRequestError("invalid");
  if(query.market==='georgia'&&query.preparedCut&&(result.preparedGeorgia?.generationId!==query.preparedCut||result.items.some((row:any)=>row?.market!=='georgia'||row.preparedGeorgiaSelection?.generationId!==query.preparedCut)))throw new CatalogPageRequestError('unavailable');
  if(query.market==='china'&&query.preparedCut&&(result.generationId!==query.preparedCut||result.items.some((row:any)=>row?.market!=='china'||row.preparedChinaSelection?.generationId!==query.preparedCut)))throw new CatalogPageRequestError('unavailable');
  return {cleanScan:result.scanLimited===true&&!result.partial&&!result.stale&&!result.interrupted&&!result.selectionIncomplete,incomplete:Boolean(result.partial||result.stale||result.interrupted||result.scanLimited),cards: result.items.map((offer: any) => <CatalogCard key={offer.id} offer={offer} compact dense />), ids: result.items.map((offer: any) => offer.id), total: result.total,
    ...(query.market==='japan'&&result.sourceScopeComplete!==false&&result.japanNavigation
      ?{japanNavigation:result.japanNavigation as JapanNavigation}:{}),
    countSummary:query.market==='japan'?(result.countSummary??null) as AjesCountSummary|null:undefined, page, generationId: result.generationId, nextCursor: typeof result.nextCursor === "string" ? result.nextCursor : result.nextCursor === null ? null : undefined, hasMore: typeof result.hasMore === "boolean" ? result.hasMore : undefined};
}
