import {AJES_COUNT_FRESH_MS,ajesCountForSelection,exactAjesCount,latestAjesCountSummary,type AjesCountSummary} from '../../lib/catalog/ajes-count-display';
import {CATALOG_PAGE_REQUEST_TIMEOUT_MS} from './page-request-error';

export type JapanCountParams=Record<string,string|string[]|undefined>;
const countCache=new Map<string,AjesCountSummary>();
const countReads=new Map<string,Promise<AjesCountSummary>>();
// A failed transport is not permission to start an ordinary LIST. Keep this
// verdict attached to the actual shared COUNT promise, never to cached data.
type CountReadEvidence={recovery:boolean;instance?:string};
const countReadEvidence=new WeakMap<Promise<AjesCountSummary>,CountReadEvidence>();
type Recovery={key:string;expiresAt:number;subscribers:number;attempted:boolean;instances:Set<string>;controller?:AbortController};
const recoveries=new Map<string,Recovery>();
const recoveryLimit=6;

/** Match the public COUNT identity; page, presentation and sorting do not
 * change membership. Keep every actual filter, including the selected city. */
export function japanCountQueryKey(params:JapanCountParams):string {
 const ignored=new Set(['sort','page','pageSize','after','view','marketPage','countOnly','derivedOnly','source']);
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
export function readJapanCountSummary(params:JapanCountParams,{refresh=false,derivedOnly=false}:{refresh?:boolean;derivedOnly?:boolean}={}):Promise<AjesCountSummary> {
 const key=japanCountQueryKey(params),retained=rememberJapanCountSummary(key);
 if(!refresh&&retained&&!retained.stale)return Promise.resolve(retained);
 const readKey=JSON.stringify([key,derivedOnly]);
 const pending=countReads.get(readKey);if(pending)return pending;
 const evidence:CountReadEvidence={recovery:false};
 const request=(async()=>{
  const query=new URLSearchParams(JSON.parse(key));query.set('countOnly','1');
  if(derivedOnly)query.set('derivedOnly','1');
  const response=await fetch('/api/catalog/search?'+query.toString(),{cache:'no-store',signal:AbortSignal.timeout(CATALOG_PAGE_REQUEST_TIMEOUT_MS)});
  const result=await response.json().catch(()=>null);
  const summary=latestAjesCountSummary(null,ajesCountForSelection(result?.countSummary,key));
  if(!response.ok||result?.ok!==true)throw Error('japan_count_unavailable');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const expected=Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,'0')).join('');
  const clean=result.requestedQueryHash===expected&&Array.isArray(result.items)&&result.items.length===0
   &&Object.keys(result).every(field=>['ok','total','countSummary','countIncomplete','items','requestedQueryHash'].includes(field));
  const instance=response.headers?.get('X-Japan-Count-Instance');
  if(clean&&instance&&/^[a-f0-9]{32}$/.test(instance))evidence.instance=instance;
  if(!summary){
   evidence.recovery=clean&&result.total===null&&result.countSummary===null&&result.countIncomplete===true;
   throw Error('japan_count_unavailable');
  }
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
  evidence.recovery=clean&&exact!==undefined&&result.total===exact&&result.countIncomplete===false;
  return rememberJapanCountSummary(key,summary)!;
 })();
 countReadEvidence.set(request,evidence);
 countReads.set(readKey,request);
 const release=()=>{if(countReads.get(readKey)===request)countReads.delete(readKey);};
 void request.then(release,release);
 return request;
}

/** A mounted, previously exact supported selection can make one ordinary first-page
 * request to reattach the server's existing renewal after a process restart.
 * Used tokens survive StrictMode/remounts until the original evidence expires;
 * active old subscribers retain their token. A full pool declines new LISTs.
 * The response body is discarded: it never changes cards, cursors or scroll. */
function attachRecovery(key:string,observedAt:number):Recovery|undefined {
 for(const [id,entry] of recoveries)if(!entry.subscribers&&Date.now()>=entry.expiresAt)recoveries.delete(id);
 const id=JSON.stringify([key,observedAt]);
 let entry=recoveries.get(id);
 if(!entry){
  if(recoveries.size>=recoveryLimit)return;
  entry={key,expiresAt:observedAt+AJES_COUNT_FRESH_MS,subscribers:0,attempted:false,instances:new Set()};recoveries.set(id,entry);
 }
 entry.subscribers++;return entry;
}
function detachRecovery(entry:Recovery|undefined){
 if(!entry)return;
 if(--entry.subscribers)return;
 entry.controller?.abort();
 if(!entry.attempted||Date.now()>=entry.expiresAt)
  for(const [id,value] of recoveries)if(value===entry)recoveries.delete(id);
}
function recoverJapanCount(entry:Recovery|undefined,instance?:string){
 if(!entry||!entry.subscribers)return;
 if(entry.attempted){
  if(!instance||entry.instances.has(instance)||entry.instances.size>=recoveryLimit)return;
  // A legacy response did not identify its process. Its first later hint
  // binds the consumed attempt; only a different known process can retry.
  if(!entry.instances.size){entry.instances.add(instance);return;}
 }
 if(instance)entry.instances.add(instance);
 // Consume before fetch, including a synchronous failure, refusal or timeout.
 // A real restart permits one new attempt, bounded by the same six-slot limit.
 entry.attempted=true;
 entry.controller?.abort();
 const controller=new AbortController();entry.controller=controller;
 const timeout=setTimeout(()=>controller.abort(),CATALOG_PAGE_REQUEST_TIMEOUT_MS);
 const query=new URLSearchParams(JSON.parse(entry.key));query.set('page','1');query.set('pageSize','24');
 void (async()=>{
  try{
   const response=await fetch('/api/catalog/search?'+query.toString(),{
    method:'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal,
   });
   await response.body?.cancel();
  }catch{/* This instance's consumed attempt is never replayed. */}
  finally{clearTimeout(timeout);if(entry.controller===controller)entry.controller=undefined;}
 })();
}

/** Changing a filter detaches its subscriber; an older response may populate
 * only its own cache entry and cannot overwrite the currently displayed count. */
export function subscribeJapanCount(params:JapanCountParams,receive:(summary:AjesCountSummary)=>void):()=>void {
 let active=true;
 void readJapanCountSummary(params).then(summary=>{if(active)receive(summary);},()=>{});
 return ()=>{active=false;};
}

/** Renew only a count this mounted selection has already received as exact.
 * Supported local projections use cache-only COUNT. One ordinary LIST may
 * reattach server renewal after a valid same-query response contains no newer
 * proof. A single timer accepts late results without a page reload. Other
 * selections keep finite reads through the ordinary supplier scalar reader.
 * An unchanged date or a failure never renews the original evidence. */
export function subscribeJapanCountRenewal(params:JapanCountParams,summary:AjesCountSummary,
 receive:(summary:AjesCountSummary)=>void):()=>void {
 if(exactAjesCount(summary)===undefined)return ()=>{};
 const request=JSON.parse(japanCountQueryKey(params)) as JapanCountParams;
 const observedAt=Date.parse(summary.observedAt),expiresAt=observedAt+AJES_COUNT_FRESH_MS;
 const auctionAwd=request.drive==='awd'&&request.stock!=='green';
 // The grouped reader supports these selectors. Require an already exact
 // power/sanctions projection; other markets, stock and arbitrary keys do not
 // gain an automatic LIST or an unbounded supplier-backed COUNT poll.
 const allowed=new Set(['market','city','powerFrom','powerTo','hideSanctioned','make','model','chassis','yearFrom',
  'yearTo','engineFrom','engineTo','auctionGrade','mileageFrom','mileageTo','salePeriod','frameNumber','lotNumber',
  'bodyType','fuel','transmission','color']);
 const localFiltered=(!params.market||params.market==='japan')&&!request.drive&&Object.keys(request).every(key=>allowed.has(key))
  &&(Boolean(request.powerFrom)||Boolean(request.powerTo)||request.hideSanctioned==='1');
 const recoverable=auctionAwd||localFiltered;
 const recovery=recoverable?attachRecovery(japanCountQueryKey(request),observedAt):undefined;
 const due=[...(recoverable?[expiresAt-15*60_000]:[]),expiresAt-5*60_000,expiresAt+1,expiresAt+60_000],recoveryInterval=60_000;
 let active=true,attempt=0,processObserved=false,timer:ReturnType<typeof setTimeout>|undefined;
 const schedule=()=>{
  if(!active||attempt>=due.length&&request.drive!=='awd'&&!localFiltered)return;
  // A suspended tab may resume after several due times. Space failed reads
  // instead of replaying all missed attempts together.
  const delay=processObserved?recoveryInterval:attempt<due.length?Math.max(attempt?60_000:1,due[attempt]-Date.now()):recoveryInterval;
  timer=setTimeout(()=>{timer=undefined;void read();},delay);
 };
 async function read(){
  if(!active)return;
  attempt=Math.min(attempt+1,due.length);
  let next:AjesCountSummary|undefined;
  const pending=readJapanCountSummary(request,{refresh:true,derivedOnly:localFiltered});
  try{next=await pending;}catch{/* Keep the original evidence date. */}
  if(!active)return;
  if(next&&exactAjesCount(next)!==undefined&&Date.parse(next.observedAt)>observedAt){receive(next);return;}
  const evidence=countReadEvidence.get(pending);
  if(evidence?.recovery){
   // Only source-free selections with a valid same-query process hint gain
   // the faster cadence. The hint never changes the evidence's source date.
   if(recoverable&&evidence.instance)processObserved=true;
   recoverJapanCount(recovery,evidence.instance);
  }
  schedule();
 }
 schedule();
 return ()=>{if(!active)return;active=false;clearTimeout(timer);detachRecovery(recovery);};
}

/** An initial search can finish after both the short stream and its
 * ticket. Recheck only the derived result for this exact key. No LIST,
 * supplier scalar, stale result or prior filter can satisfy this wait. */
export function subscribeLateJapanCount(params:JapanCountParams,receive:(value:AjesCountSummary)=>void){
 const key=japanCountQueryKey(params);
 const q:Record<string,string>=JSON.parse(key);
 if(params.market&&params.market!=='japan'||q.stock||q.drive&&q.drive!=='awd'
   ||!(q.drive==='awd'||q.powerFrom||q.powerTo||q.hideSanctioned==='1'))return;
 const selectors=['make','model','chassis','yearFrom','yearTo','engineFrom','engineTo','auctionGrade',
  'mileageFrom','mileageTo','salePeriod','frameNumber','lotNumber','bodyType','fuel','transmission','color'];
 const broad=!selectors.some(k=>q[k]);
 if(Object.keys(q).some(k=>!selectors.includes(k)
   &&!['market','city','drive','powerFrom','powerTo','hideSanctioned'].includes(k)))return;
 // A cold nationwide projection can outlive the original stream. Only a
 // validated empty same-query response permits another derived-only read.
 const delays=broad?[750,1250,2500,5000,10000,20000,...Array(35).fill(60000)]:[1500,2500,4000,8000,15000,30000,60000];
 let active=true,step=0,timer:ReturnType<typeof setTimeout>|undefined;
 function next(){
  if(active&&step<delays.length)timer=setTimeout(read,delays[step++]);
 }
 async function read(){
  if(!active)return;
  const pending=readJapanCountSummary(q,{refresh:true,derivedOnly:true});
  try{
   const value=await pending;
   if(active&&exactAjesCount(value)!==undefined)receive(value);
  }catch{
   if(countReadEvidence.get(pending)?.recovery)next();
  }
 }
 next();
 return ()=>{active=false;clearTimeout(timer);};
}

/** Continue only an unfinished first screen. Never derive a position from COUNT. */
export function needsJapanFirstCards(japan:boolean,first:number,total:number|null,rows:number,
 batches:ReadonlyArray<{page:number;cursor?:string;nextCursor?:string|null;hasMore?:boolean;cleanScan?:boolean;incomplete?:boolean}>,history=batches,priced=false){
 const last=batches.at(-1);
 // Budget matching runs after pricing. Allow at most two additional clean
 // continuations for a sparse first screen, never a background full scan.
 const sparse=priced&&first===1&&rows>0&&rows<4&&batches.length<=2;
 return japan&&first>=1&&(total===null||total>rows)&&(rows===0||sparse)&&batches.length<=8
  &&last?.page===first+batches.length-1&&last.hasMore===true&&!!last.nextCursor
  &&batches.every(b=>b.cleanScan===true&&!b.incomplete)&&history.every(b=>b.cursor!==last.nextCursor);
}
