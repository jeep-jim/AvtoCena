import {AJES_COUNT_FRESH_MS,ajesCountForSelection,exactAjesCount,latestAjesCountSummary,type AjesCountSummary} from '../../lib/catalog/ajes-count-display';
import {CATALOG_PAGE_REQUEST_TIMEOUT_MS} from './page-request-error';

export type JapanCountParams=Record<string,string|string[]|undefined>;
const countCache=new Map<string,AjesCountSummary>();
const countReads=new Map<string,Promise<AjesCountSummary>>();

/** Match the public COUNT identity; page, presentation and sorting do not
 * change membership. Keep every actual filter, including the selected city. */
export function japanCountQueryKey(params:JapanCountParams):string {
 const ignored=new Set(['sort','page','pageSize','after','view','marketPage','countOnly','source']);
 const query:Record<string,string>={};
 for(const [key,input] of Object.entries(params)){
  if(ignored.has(key))continue;
  const value=String(Array.isArray(input)?input[0]??'':input??'').trim();
  if(value)query[key]=value;
 }
 if(!query.make&&query.brand)query.make=query.brand;
 if(!query.bodyType&&query.body)query.bodyType=query.body;
 if(!query.budgetTo&&query.budget)query.budgetTo=query.budget;
 delete query.brand;delete query.body;delete query.budget;
 query.market='japan';
 return JSON.stringify(Object.fromEntries(Object.entries(query).sort(([a],[b])=>a.localeCompare(b))));
}
export function cachedJapanCountSummary(key:string):AjesCountSummary|null {
 return latestAjesCountSummary(ajesCountForSelection(countCache.get(key),key));
}
export function rememberJapanCountSummary(key:string,summary?:AjesCountSummary|null):AjesCountSummary|null {
 const retained=latestAjesCountSummary(ajesCountForSelection(countCache.get(key),key),ajesCountForSelection(summary,key));
 if(!retained){countCache.delete(key);return null;}
 countCache.delete(key);countCache.set(key,retained);
 while(countCache.size>6)countCache.delete(countCache.keys().next().value!);
 return retained;
}

/** One independent scalar read, shared by consumers of the same full filter.
 * A failed read neither removes a useful count nor renews its source date. */
export function readJapanCountSummary(params:JapanCountParams,{refresh=false}:{refresh?:boolean}={}):Promise<AjesCountSummary> {
 const key=japanCountQueryKey(params),retained=rememberJapanCountSummary(key);
 if(!refresh&&retained&&!retained.stale)return Promise.resolve(retained);
 const pending=countReads.get(key);if(pending)return pending;
 const request=(async()=>{
  const query=new URLSearchParams(JSON.parse(key));query.set('countOnly','1');
  const response=await fetch('/api/catalog/search?'+query.toString(),{cache:'no-store',signal:AbortSignal.timeout(CATALOG_PAGE_REQUEST_TIMEOUT_MS)});
  const result=await response.json().catch(()=>null);
  const summary=latestAjesCountSummary(null,ajesCountForSelection(result?.countSummary,key));
  if(!response.ok||result?.ok!==true||!summary)throw Error('japan_count_unavailable');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const expected=Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,'0')).join('');
  const proof=summary.sourceCountProof??summary.countProof;
  // Grouped drive counts are projected without their private coverage proof.
  // The API binds that already validated exact result to this full selection.
  // Source proofs still have to match independently; an envelope cannot turn
  // a candidate bound, incomplete result or loaded-page count into exactness.
  const exact=exactAjesCount(summary);
  const boundExact=!proof&&result.requestedQueryHash===expected&&exact!==undefined
   &&result.total===exact&&result.countIncomplete===false;
  if((result.requestedQueryHash!==undefined&&result.requestedQueryHash!==expected)
    ||(proof?.requestedQueryHash!==expected&&!boundExact))throw Error('japan_count_query_mismatch');
  return rememberJapanCountSummary(key,summary)!;
 })();
 countReads.set(key,request);
 const release=()=>{if(countReads.get(key)===request)countReads.delete(key);};
 void request.then(release,release);
 return request;
}

/** Changing a filter detaches its subscriber; an older response may populate
 * only its own cache entry and cannot overwrite the currently displayed count. */
export function subscribeJapanCount(params:JapanCountParams,receive:(summary:AjesCountSummary)=>void):()=>void {
 let active=true;
 void readJapanCountSummary(params).then(summary=>{if(active)receive(summary);},()=>{});
 return ()=>{active=false;};
}

/** Renew only a count this mounted selection has already received as exact.
 * The server owns source refresh; these bounded reads only retrieve its public
 * COUNT projection. After the early reads, mounted AWD keeps one recovery
 * timer so a late server result can arrive without a page reload. Other
 * selections keep their finite reads: their COUNT may reach a supplier scalar.
 * An unchanged date or a failure never renews the original evidence. */
export function subscribeJapanCountRenewal(params:JapanCountParams,summary:AjesCountSummary,
 receive:(summary:AjesCountSummary)=>void):()=>void {
 if(exactAjesCount(summary)===undefined)return ()=>{};
 const request=JSON.parse(japanCountQueryKey(params)) as JapanCountParams;
 const observedAt=Date.parse(summary.observedAt),expiresAt=observedAt+AJES_COUNT_FRESH_MS;
 const due=[expiresAt-5*60_000,expiresAt+1,expiresAt+60_000],recoveryInterval=60_000;
 let active=true,attempt=0,timer:ReturnType<typeof setTimeout>|undefined;
 const schedule=()=>{
  if(!active||attempt>=due.length&&request.drive!=='awd')return;
  // A suspended tab may resume after several due times. Space failed reads
  // instead of replaying all missed attempts together.
  const delay=attempt<due.length?Math.max(attempt?60_000:1,due[attempt]-Date.now()):recoveryInterval;
  timer=setTimeout(()=>{timer=undefined;void read();},delay);
 };
 async function read(){
  if(!active)return;
  attempt=Math.min(attempt+1,due.length);
  let next:AjesCountSummary|undefined;
  try{next=await readJapanCountSummary(request,{refresh:true});}catch{/* Keep the original evidence date. */}
  if(!active)return;
  if(next&&exactAjesCount(next)!==undefined&&Date.parse(next.observedAt)>observedAt){receive(next);return;}
  schedule();
 }
 schedule();
 return ()=>{active=false;clearTimeout(timer);};
}
