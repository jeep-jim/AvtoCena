import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {japanNationalLive,nationalSummaryMatches,nationalCountPassed,nationalHeadingPassed,JAPAN_DRIVE_LIVE_FLAGS,japanDriveCatalogUrl,japanDriveLiveAcceptancePassed,japanDriveCountLiveRuntime,
 japanCombinedLive,japanDriveLiveLimits,JAPAN_COMBINED_QUERY,JAPAN_COMBINED_QUERY_HASH,japanCombinedCatalogUrl,japanCombinedCountApiUrl,japanCombinedListApiUrl,japanCombinedCountPassed,japanCombinedHeadingPassed,
 japanDrivePageFillLiveRuntime,japanDriveLiveCity,japanDriveUnfilteredCatalogUrl,japanDriveScalarCountLiveRuntime,
 japanDriveScalarCountApiUrl,japanDriveScalarCountApiPassed,japanDriveScalarCountDomPassed,JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH} from './japan-drive-code-browser.mjs';
import {checkedJapanSharedLinksCardHref,waitForJapanSharedLinksCityAdoption,initializeJapanSharedLinksTheme} from './japan-shared-links-live.mjs';
import {japanPageReadEvidence,japanSsrPageReadEvidence} from './japan-browser-acceptance.mjs';
const ORIGIN='https://avtocena.com',MAX_BYTES=4*1024**2;
const requestFailureDetails=new WeakMap();
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('japan_drive_live_'+code);};
const ids=value=>value.items.map(row=>row.id);
const PHASE_NAMES=Object.freeze(['catalog-total','query-resolution','count','supplier-read','editorial-read','enrichment-sum','pricing']);
/** Observational only: the source-read phase includes cache/queue work, while
 * enrichment-sum contains concurrent row tasks and is not additive wall time. */
export function japanDriveResponsePhaseTimings(response){
 const empty=status=>({status,phases:{}});let raw;
 try{
  const headers=typeof response?.headers==='function'?response.headers():response?.headers;
  raw=typeof headers?.get==='function'?headers.get('server-timing'):headers?.['server-timing'];
 }catch{return empty('absent');}
 if(raw==null||raw==='')return empty('absent');
 if(typeof raw!=='string'||raw.length>8192||Buffer.byteLength(raw)>8192||/["\\\r\n]/.test(raw))return empty('invalid');
 const entries=raw.split(',');if(entries.length>32)return empty('invalid');
 const phases={};
 for(const entry of entries){
  const name=entry.split(';',1)[0].trim();if(!PHASE_NAMES.includes(name))continue;
  const match=entry.trim().match(/^([a-z-]+);dur=([0-9]+(?:\.[0-9]+)?)$/),ms=match?Number(match[2]):NaN;
  if(!match||Object.hasOwn(phases,name)||!Number.isFinite(ms)||ms<0||ms>Number.MAX_SAFE_INTEGER)return empty('invalid');
  phases[name]=ms;
 }
 return {status:Object.keys(phases).length?'recorded':'absent',phases};
}
/** Numeric DOM observation only; the document viewport is not a clipping ancestor. */
export function japanDriveBottomRowGeometry({width,rows}){
 const unavailable=()=>({status:'unavailable',width,rows});
 try{
  const list=document.querySelector('main.ac-ajes-catalog [data-catalog-loaded-count]');
  const grid=list?.querySelector('[data-catalog-japan-grid]'),results=list?.closest('.ac-catalog-results');
  const cards=[...(list?.querySelectorAll('article.ac-catalog-card')||[])];
  const box=node=>{
   if(!node)return null;
   const r=node.getBoundingClientRect(),value={left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
   if(!Object.values(value).every(Number.isFinite))throw Error();return value;
  };
  if(![390,1280].includes(width)||![24,48].includes(rows)||innerWidth!==width||!grid||!results||cards.length!==rows)return unavailable();
  const bounds=cards.map(box);if(bounds.some(r=>r.width<=0||r.height<=0))return unavailable();
  const top=Math.max(...bounds.map(r=>r.top)),last=cards.filter((_,i)=>Math.abs(bounds[i].top-top)<1);
  const clippingAncestors=[],seen=new Set();
  for(const card of last){
   let depth=0;
   for(let node=card.parentElement;node&&node!==document.body&&node!==document.documentElement;node=node.parentElement){
    if(++depth>32)return unavailable();if(seen.has(node))continue;seen.add(node);
    const style=getComputedStyle(node);if(style.display==='contents')continue;
    const paint=/(?:^|\s)(?:paint|strict|content)(?:\s|$)/.test(style.contain);
    const clipX=Number(paint||['hidden','clip','auto','scroll'].includes(style.overflowX));
    const clipY=Number(paint||['hidden','clip','auto','scroll'].includes(style.overflowY));
    const shaped=Number(Boolean(style.clipPath&&style.clipPath!=='none'||style.maskImage&&style.maskImage!=='none'));
    if(clipX||clipY||shaped)clippingAncestors.push({depth,clipX,clipY,shaped,box:box(node),
     clientLeft:node.clientLeft,clientTop:node.clientTop,clientWidth:node.clientWidth,clientHeight:node.clientHeight,
     scrollWidth:node.scrollWidth,scrollHeight:node.scrollHeight});
   }
  }
  return {status:'recorded',width,rows,viewportHeight:innerHeight,
   bottomRow:last.map(card=>({card:box(card),link:box(card.querySelector(':scope > a')),body:box(card.querySelector('.ac-catalog-card-body'))})),
   grid:box(grid),results:box(results),pagination:box(list.querySelector('.ac-pagination')),more:box(list.querySelector('a.ac-catalog-more')),
   clippingAncestors};
 }catch{return unavailable();}
}
async function recordJapanDriveBottomRow(page,width,rows){
 try{return await page.evaluate(japanDriveBottomRowGeometry,{width,rows});}
 catch{return {status:'unavailable',width,rows};}
}
export function japanDriveApiUrl(drive,runtimeSha){const query=new URL(japanDriveCatalogUrl(drive,runtimeSha)).searchParams;
 query.set('market','japan');query.set('pageSize','24');query.set('page','1');return '/api/catalog/search?'+query;}
export function japanCombinedUrlMatches(value,{page=1,after}={}){
 try{const url=new URL(value,ORIGIN),p=url.searchParams;
  return url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&url.pathname==='/cars/japan'
   &&[...p.keys()].every(key=>['market','drive','powerTo','hideSanctioned','city','page','after'].includes(key))
   &&Object.entries(JAPAN_COMBINED_QUERY).every(([key,value])=>key==='market'?!p.has(key)||p.getAll(key).length===1&&p.get(key)===value:p.getAll(key).length===1&&p.get(key)===value)
   &&p.getAll('page').length<=1&&(p.get('page')||'1')===String(page)
   &&(after===undefined?!p.has('after'):p.getAll('after').length===1&&p.get('after')===after);
 }catch{return false;}
}
export async function checkJapanCombinedCount(read,heading){
 return read(japanCombinedCountApiUrl(),(value,transport)=>{
  need(value?.ok===true&&Array.isArray(value.items)&&value.items.length===0,'combined_api');
  const count={url:japanCombinedCountApiUrl(),...transport,total:value.total,countSummary:value.countSummary,
   requestedQueryHash:value.requestedQueryHash,itemRows:0,countIncomplete:value.countIncomplete,checkedAt:new Date().toISOString(),probes:1};
  need(japanCombinedCountPassed(count)&&heading.total===String(count.total)&&heading.observedAt===count.countSummary.observedAt,'combined_api');return count;
 });
}
export function checkedJapanCombinedSearch(value,count,{page=1}={}){
 need(japanCombinedCountPassed(count)&&value?.ok===true&&value.page===page&&value.pageSize===24
  &&Array.isArray(value.items)&&value.items.length>0&&value.items.length<=24&&new Set(ids(value)).size===value.items.length
  &&value.total===count.total&&nationalSummaryMatches(value.countSummary,count)
  &&typeof value.hasMore==='boolean'&&(value.hasMore?typeof value.nextCursor==='string'&&value.nextCursor.length>0:value.nextCursor===null)
  &&['partial','stale','interrupted'].every(key=>value[key]===false)&&!japanDriveVisitorRestricted(value),'combined_list');
 need(value.items.every(row=>typeof row?.id==='string'&&/^ajes-[a-z0-9]+-[a-zA-Z0-9_-]+$/.test(row.id)&&row.market==='japan'&&row.drive==='awd'),'combined_classification');
 return value;
}
/** This ticket is issued by the real combined-query navigation. It is never
 * invented, retried out of band or copied into a report. */
async function checkedTransientStatusRead(response){
 if(![502,503,504].includes(response.status()))return false;
 // Only a bounded, non-application gateway response can be observed while
 // waiting for the browser's own next poll. JSON proof/error payloads and
 // explicit supplier refusals remain terminal, even under a 5xx status.
 const raw=await response.body(),mime=response.headers()['content-type']||'';
 need(raw.length<=64*1024&&(!raw.length||/^text\/(?:html|plain)(?:;|$)/i.test(mime)),'transient_status_body');
 need(!/visitor_restricted/i.test(raw.toString('utf8')),'visitor_restricted');
 return true;
}
export function createJapanCombinedDelivery({runtimeSha,now=Date.now}){
 need(japanCombinedLive(runtimeSha),'combined_runtime');
 const stats={polls:0,pending:0,transientFailures:0,heldMs:0,ready:false,statusReads:[]};
 let ticket,previous,summary,inFlight=false,failed=false,closed=false;
 async function forward(request,{page,phase,send,hold}){
  try{
   const match=/^https:\/\/avtocena\.com\/api\/catalog\/japan-drive-status\?ticket=([a-f0-9]{32})$/.exec(request.url());
   need(!closed&&!failed&&!inFlight&&!summary&&stats.polls<10&&match&&(!ticket||ticket===match[1])
    &&['combined_navigation','combined_delivery'].includes(phase)&&japanCombinedUrlMatches(page.url())
    &&request.method()==='GET'&&request.resourceType()==='fetch'&&!request.redirectedFrom()
    &&request.frame()===page.mainFrame(),'combined_ticket');
   ticket=match[1];inFlight=true;stats.polls++;
   const start=now(),delay=stats.polls<=6?0:Math.max(0,previous+93000-start);
   if(delay>0){await hold(delay);stats.heldMs+=Math.max(0,now()-start);}
   need(!closed&&!failed&&japanCombinedUrlMatches(page.url()),'combined_ticket');previous=now();
   const response=await send();
   need(response&&response.request()===request&&response.url()===request.url()&&!request.redirectedTo(),'combined_status');
   stats.statusReads.push({ms:Math.max(0,now()-previous),status:response.status()});
   if(await checkedTransientStatusRead(response)){stats.transientFailures++;inFlight=false;return;}
   const raw=await response.body();need(raw.length<=MAX_BYTES,'combined_status_size');
   if(response.status()===202){need(raw.length===0,'combined_pending');stats.pending++;inFlight=false;return;}
   need(response.status()===200&&/^application\/json(?:;|$)/i.test(response.headers()['content-type']||''),'combined_status');
   const value=JSON.parse(raw);need(value?.ticket===ticket&&value.update?.summary,'combined_delivery');
   summary=value.update.summary;stats.ready=true;inFlight=false;
  }catch(error){failed=true;throw error;}
 }
 function finish(){closed=true;need(!failed&&!inFlight&&(!stats.polls||stats.ready&&stats.polls===stats.pending+stats.transientFailures+1),'combined_delivery');}
 function reconcile(count){need(closed&&!failed&&japanCombinedCountPassed(count)&&(!summary||nationalSummaryMatches(summary,count)),'combined_update');}
 return {stats,forward,finish,reconcile};
}
export function checkedJapanDriveScalarCount(value,transport){
 need(value?.ok===true&&Array.isArray(value.items)&&value.items.length===0,'scalar_count');
 const observed={url:japanDriveScalarCountApiUrl(),httpStatus:transport?.httpStatus,mimeCategory:transport?.mimeCategory,
  bodySha256:transport?.bodySha256,checkedAt:new Date().toISOString(),total:value.total,countIncomplete:value.countIncomplete,
  itemRows:value.items.length,countSummary:value.countSummary};
 need(japanDriveScalarCountApiPassed(observed),'scalar_count');return observed;
}
/** Inspect only finite public refusal codes and the existing sanitized receipts. */
export function japanDriveVisitorRestricted(value){
 const evidence=japanPageReadEvidence(value);
 return evidence.receipts.some(row=>row.reason==='visitor_restricted')
  ||['reason','error'].some(key=>value?.[key]==='visitor_restricted');
}

// The browser owns the status ticket. Never synthesize a poll, expose its
// capability in a report, or fulfill a request on behalf of the site.
export function nationalDeliveryWindow(deadline,now=Date.now){
 const end=Math.min(deadline,now()+450000);
 return ()=>{
  const left=end-now();
  need(Number.isSafeInteger(left)&&left>0,'national_status_timeout');
  return left;
 };
}
export function createJapanNationalDelivery({runtimeSha,now=Date.now}){
 need(japanNationalLive(runtimeSha),'national_runtime');
 const recoverTransient=japanCombinedLive(runtimeSha);
 const stats={polls:0,pending:0,...(recoverTransient?{transientFailures:0}:{}),heldMs:0,ready:false,statusReads:[]};
 let ticket,previous,update,closed=false,inFlight=false,failed=false,reconciled=false;
 let secondary,secondaryReads=0;
 // A real FWD document now owns an independent status URL. Pin it to
 // that navigation's exact response, never to a query supplied by a poll.
 function bindFwd(response,body){
  const url=japanDriveCatalogUrl('fwd',runtimeSha);
  need(reconciled&&!secondary&&response?.url()===url&&response.status()===200
   &&/^text\/html(?:;|$)/i.test(response.headers()['content-type']||'')
   &&typeof body==='string'&&Buffer.byteLength(body)<=MAX_BYTES,'fwd_document');
  const issued=new Set([...body.replaceAll('\\"','"').matchAll(/"driveTicket":"([a-f0-9]{32})"/g)].map(x=>x[1]));
  need(issued.size<=1&&(!ticket||!issued.has(ticket)),'fwd_document');
  secondary={url,token:[...issued][0]};
 }
 function isFwdRead(request,page,phase){
  if(!reconciled||failed||!secondary?.token||secondaryReads>=2
    ||!['fwd_navigation','fwd_browser','back_navigation'].includes(phase))return false;
  const here=page.url();
  if(here!==secondary.url&&!(phase==='back_navigation'
    &&japanDriveFilterUrlMatches(here,'awd',{runtimeSha})&&!new URL(here).searchParams.has('after')))return false;
  if(request.url()!==ORIGIN+'/api/catalog/japan-drive-status?ticket='+secondary.token
    ||request.method()!=='GET'||request.resourceType()!=='fetch'||request.redirectedFrom()
    ||request.frame()!==page.mainFrame()||request.headers().referer!==secondary.url)return false;
  secondaryReads++;
  return true;
 }
 async function forward(request,{page,phase,send,hold}){
  try{
   const match=/^https:\/\/avtocena\.com\/api\/catalog\/japan-drive-status\?ticket=([a-f0-9]{32})$/.exec(request.url());
   need(!failed&&!closed&&!inFlight&&!update&&stats.polls<10&&match&&(!ticket||ticket===match[1])
    &&request.method()==='GET'&&request.resourceType()==='fetch'&&!request.redirectedFrom()
    &&['owner_awd_filter','national_delivery'].includes(phase)&&request.frame()===page.mainFrame()
    &&japanDriveFilterUrlMatches(page.url(),'awd',{runtimeSha})&&!new URL(page.url()).searchParams.has('after'),'national_ticket');
   ticket=match[1];inFlight=true;stats.polls++;
   // Reserve two of the same twelve status reads for the other drive.
   // Space only actual browser polls, under the same absolute deadline.
   const start=now(),delay=stats.polls<=6?0:Math.max(0,previous+93000-start);
   if(delay>0){await hold(delay);stats.heldMs+=Math.max(0,now()-start);}
   need(!failed&&!closed&&japanDriveFilterUrlMatches(page.url(),'awd',{runtimeSha}),'national_ticket');
   previous=now();
   const response=await send();
   need(response&&response.request()===request&&response.url()===request.url()&&!request.redirectedTo(),'national_status');
   stats.stage='body';stats.httpStatus=response.status();
   // Sent once for each genuine poll. Report only server wait and status,
   // excluding any pacing delay and the private URL of the tab.
   stats.statusReads.push({ms:Math.max(0,now()-previous),status:stats.httpStatus});
   if(recoverTransient&&await checkedTransientStatusRead(response)){
    stats.transientFailures++;stats.stage='transient';inFlight=false;return;
   }
   if(response.status()===202){
    need((await response.body()).length===0,'national_pending');
    stats.pending++;stats.stage='pending';inFlight=false;return;
   }
   need(response.status()===200&&/^application\/json(?:;|$)/i.test(response.headers()['content-type']||''),'national_status');
   const raw=await response.body();
   need(raw.length>0&&raw.length<=MAX_BYTES,'national_status_size');
   const value=JSON.parse(raw);
   need(value?.ticket===ticket&&value.update?.summary&&value.update.navigation,'national_delivery');
   update=value.update;stats.ready=true;stats.stage='ready';inFlight=false;
  }catch(error){failed=true;throw error;}
 }
 function finish(){
  closed=true;
  need(!failed&&!inFlight&&(!stats.polls||stats.ready&&stats.polls===stats.pending+(stats.transientFailures??0)+1),'national_delivery');
 }
 function reconcile(count,first){
  need(closed&&!failed&&nationalCountPassed(count)&&count.probes===1,'national_delivery');
  if(update)need(nationalSummaryMatches(update.summary,count)
   &&nationalLastCursor({...first,countSummary:update.summary,japanNavigation:update.navigation},count)===nationalLastCursor(first,count),
   'national_update');
  reconciled=true;
 }
 return {forward,finish,reconcile,bindFwd,isFwdRead,stats};
}
// The heading is a readiness signal only. An independent public COUNT must
// confirm the exact same total and source timestamp, once, without retrying.
export async function checkJapanNationalCount(read,heading){
 return read(japanDriveScalarCountApiUrl(),(value,transport)=>{
  need(value?.ok===true&&Array.isArray(value.items)&&value.items.length===0,'national_api');
  const count={url:japanDriveScalarCountApiUrl(),...transport,total:value.total,countSummary:value.countSummary,
   itemRows:value.items.length,countIncomplete:value.countIncomplete,checkedAt:new Date().toISOString(),probes:1};
  need(nationalCountPassed(count)&&heading.total===String(count.total)&&heading.observedAt===count.countSummary.observedAt,'national_api');
  return count;
 });
}
export function checkJapanNationalFirstPage(warm,first,count){
 need(same(ids(warm),ids(first))&&warm.nextCursor===first.nextCursor,'national_membership');
 if(warm.total!==null)need(nationalLastCursor(warm,count)===nationalLastCursor(first,count),'national_tail_changed');
}
function nationalLastCursor(value,count){
 const last=Math.ceil(count.total/24),nav=value.japanNavigation,token=nav?.cursors?.[last];
 need(value.total===count.total&&nationalSummaryMatches(value.countSummary,count)&&nav?.total===value.total
  &&nav.pageCount===last&&nav.cursors?.[value.page+1]===value.nextCursor
  &&typeof token==='string'&&/^j5\.[1-9]\d{0,6}\.0\.[1-9]\d{0,6}\.[a-f0-9]{64}\.-\.[a-f0-9]{64}$/.test(token)
  &&Number(token.split('.')[3])===last,'national_tail');
 return token;
}
export function checkedJapanDriveSearch(value,drive,{runtimeSha,page=1,nationalCount,warm=false}={}){
 const pageFill=japanDrivePageFillLiveRuntime(runtimeSha);
 if(pageFill)need(!japanDriveVisitorRestricted(value),'visitor_restricted');
 need(['awd','fwd'].includes(drive),'drive');
 need(value?.ok===true&&value.page===page&&value.pageSize===24&&Array.isArray(value.items)&&value.items.length>0&&value.items.length<=24
  &&typeof value.hasMore==='boolean'&&(value.nextCursor===null||typeof value.nextCursor==='string'&&value.nextCursor.length>0)
  &&(!value.hasMore||typeof value.nextCursor==='string'&&value.nextCursor.length>0)
  &&new Set(ids(value)).size===value.items.length,'search');
 if(japanNationalLive(runtimeSha)&&drive==='awd'){
  need(value.sourceScopeComplete===true,'national_scope');
  if(warm)need(value.total===null?value.countSummary===null:Number.isSafeInteger(value.total)&&value.total>48,'national_warm');
  else{need(nationalCountPassed(nationalCount),'national_count');nationalLastCursor(value,nationalCount);}
 }else need(value.total===null&&(japanDriveCountLiveRuntime(runtimeSha)
  ?value.sourceScopeComplete===true&&value.countSummary===null
  :value.sourceScopeComplete===false&&(value.countSummary==null||typeof value.countSummary==='object'&&value.countSummary.upperBound===true)),'count_scope');
 need(value.items.every(row=>typeof row?.id==='string'&&/^ajes-[a-z0-9]+-[a-zA-Z0-9_-]+$/.test(row.id)&&row.market==='japan'&&row.drive===drive),'classification');
 if(pageFill){
  const evidence=japanPageReadEvidence(value);
  need(value.items.length===24&&value.hasMore===true&&['partial','stale','interrupted','scanLimited'].every(key=>value[key]===false)
   &&Number.isSafeInteger(value.reads)&&value.reads>=1&&value.reads<=8&&evidence.status==='recorded'
   &&evidence.receipts.length===value.reads&&evidence.omitted===0&&!evidence.limited
   &&evidence.receipts.every(row=>row.kind==='list'&&row.table==='stats'&&row.pageSize===48&&row.outcome==='fresh'),'page_fill');
 }
 return value;
}
export function japanDriveFilterUrlMatches(value,drive,{page=1,runtimeSha}={}){
 try{const url=new URL(value,ORIGIN),p=url.searchParams;return ['awd','fwd'].includes(drive)&&url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash
  &&[...p.keys()].every(key=>['market','drive','sort','city','page','after'].includes(key))
  &&(url.pathname==='/cars/japan'||url.pathname==='/cars'&&p.get('market')==='japan')
  &&(!p.has('market')||p.getAll('market').length===1&&p.get('market')==='japan')
  &&p.getAll('drive').length===1&&p.get('drive')===drive&&p.getAll('city').length===1&&p.get('city')===japanDriveLiveCity(runtimeSha)
  &&(japanDrivePageFillLiveRuntime(runtimeSha)?!p.has('sort'):p.getAll('sort').length===1&&p.get('sort')==='totalRub')
  &&['make','model','chassis'].every(k=>p.getAll(k).every(value=>!value))&&p.getAll('page').length<=1&&(p.get('page')||'1')===String(page);
 }catch{return false;}
}
export function japanDriveFailureDiagnostic(error,{phase,viewport,budgetExceeded=false}){
 const safe=error&&['object','function'].includes(typeof error)&&!types.isProxy(error);
 const descriptor=safe?Object.getOwnPropertyDescriptor(error,'message'):undefined;
 const message=descriptor&&Object.hasOwn(descriptor,'value')?descriptor.value:undefined;
 const name=safe?Object.getOwnPropertyDescriptor(error,'name'):undefined;
 const browserTimeout=name&&Object.hasOwn(name,'value')&&name.value==='TimeoutError';
 const observed=requestFailureDetails.get(error);
 return {phase,viewport,errorCode:budgetExceeded?'japan_drive_live_budget':observed?.errorCode||
  (typeof message==='string'&&/^japan_drive_live_[a-z_]+$/.test(message)?message:
   browserTimeout?'japan_drive_live_browser_timeout':'japan_drive_live_operation_failed'),
  ...(observed?{request:observed.request}:{})};
}
// The public page aborts its own request at 90 s. Observe the actual
// request before the click and retry once only after that client abort.
// Any HTTP response (including supplier denials) goes to the original checks.
export async function combinedNextResponse({page,more,cursor,deadline,canRetry,now=Date.now}){
 const matches=request=>{
  const url=new URL(request.url()),p=url.searchParams;
  return url.origin===ORIGIN&&url.pathname==='/api/catalog/search'&&p.get('market')==='japan'&&p.get('drive')==='awd'
   &&p.get('powerTo')==='160'&&p.get('hideSanctioned')==='1'&&p.get('page')==='2'&&p.get('after')===cursor;
 };
 let previous;
 for(let attempt=0;attempt<2;attempt++){
  const started=now();
  need(deadline>started,'budget');
  const [request]=await Promise.all([page.waitForRequest(matches,{timeout:Math.min(20000,deadline-started)}),more.click()]);
  need(request.method()==='GET'&&!request.redirectedFrom()&&(!previous||previous===request.url()),'combined_continuation_request');
  const response=await request.response();
  if(response)return response;
  const elapsed=now()-started;
  need(attempt===0&&elapsed>=89500&&elapsed<=110000&&request.failure()?.errorText==='net::ERR_ABORTED'
   &&deadline-now()>95000&&canRetry(),'combined_continuation_transport');
  await page.locator('main.ac-ajes-catalog [role="alert"]').first().waitFor({state:'attached',timeout:3000});
  need(canRetry()&&await more.getAttribute('aria-busy')==='false'
   &&japanCombinedUrlMatches(new URL(await more.getAttribute('href'),ORIGIN),{page:2,after:cursor}),'combined_retry_state');
  previous=request.url();
  console.log(JSON.stringify({phase:'combined_append_client_timeout',retry:1}));
 }
}

export function japanDriveRequestTimeoutMs(kind,{deadline,now=Date.now()}={}){
 need(['health','catalog_search','catalog_count'].includes(kind),'request_kind');
 const remaining=deadline-now;need(Number.isFinite(remaining)&&remaining>=1,'budget');
 // Match the existing catalog client deadline; health keeps its former limit.
 return Math.min(kind==='health'?30000:90000,Math.floor(remaining));
}
function japanDriveResponseFailureEvidence(value){
 try{
  const result={pageReadEvidence:japanPageReadEvidence(value)},p=value?.pipelineFailureDiagnostic;
  if(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===4
   &&p.version===1&&p.kind==='japan-pipeline-failure-v1'
   &&['query_resolution','evidence_snapshot','source_selection','source_read','admission_conversion','pricing','evidence_check','projection'].includes(p.stage)
   &&['object_storage_read_timeout','object_storage_unavailable','configuration_unavailable','currency_unavailable','cache_queue','unexpected'].includes(p.category))
   result.pipelineFailureDiagnostic={version:1,kind:'japan-pipeline-failure-v1',stage:p.stage,category:p.category};
  return result;
 }catch{return {status:'omitted'};}
}
/** Observe the same bounded request, preserving its original rejection. Only
 * locally owned transport facts and finite fields from parsed JSON are saved. */
export async function readJapanDriveLiveJson(relative,{fetcher=globalThis.fetch,deadline,requestOrdinal,runtimeSha,check=value=>value,now=Date.now,observePhaseTiming}={}){
 const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
 const combinedCount=japanCombinedLive(runtimeSha)&&relative===japanCombinedCountApiUrl();
 const combinedList=japanCombinedLive(runtimeSha)&&relative===japanCombinedListApiUrl();
 const scalarCount=combinedCount||(japanDriveScalarCountLiveRuntime(runtimeSha)||japanNationalLive(runtimeSha))&&relative===japanDriveScalarCountApiUrl();
 const drive=['awd','fwd'].find(value=>relative===japanDriveApiUrl(value,runtimeSha))||(scalarCount||combinedList?'awd':null);
 const kind=relative==='/api/health'?'health':scalarCount?'catalog_count':drive?'catalog_search':null;
 need(kind!==null,'request_kind');need(Number.isSafeInteger(requestOrdinal)&&requestOrdinal>=1&&requestOrdinal<=japanDriveLiveLimits(runtimeSha).api,'budget');
 const started=now(),timeoutMs=japanDriveRequestTimeoutMs(kind,{deadline,now:started}),signal=AbortSignal.timeout(timeoutMs);
 let stage='fetch',httpStatus=null,mimeCategory=null,httpError,bodyFailure,value,parsed=false,checking=false;
 try{
  const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal});
  httpStatus=Number.isInteger(response.status)&&response.status>=100&&response.status<=599?response.status:null;
  mimeCategory=/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||'')?'json':'non_json';
  if(response.status!==200||mimeCategory!=='json')httpError=Error('japan_drive_live_http');
  // Never inspect arbitrary error text. A JSON error may carry this request's
  // receipt, but cannot turn an already failed HTTP response into a success.
  if(mimeCategory!=='json')throw httpError;
  stage='body';const chunks=[];let size=0;
  for await(const chunk of response.body||[]){size+=chunk.byteLength;
   if(size>MAX_BYTES){bodyFailure='response_size';need(false,'response_size');}chunks.push(Buffer.from(chunk));}
  const raw=Buffer.concat(chunks,size);
  stage='json';try{value=JSON.parse(raw);parsed=true;}catch(error){bodyFailure='bad_json';throw error;}
  if(japanDrivePageFillLiveRuntime(runtimeSha)&&kind!=='health'){checking=true;need(!japanDriveVisitorRestricted(value),'visitor_restricted');}
  if(httpError)throw httpError;
  checking=true;const checked=scalarCount?check(value,{httpStatus,mimeCategory,bodySha256:hash(raw)}):check(value);
  if(kind==='catalog_search'&&drive==='awd'&&typeof observePhaseTiming==='function'){
   try{observePhaseTiming(japanDriveResponsePhaseTimings(response));}catch{}
  }
  return checked;
 }catch(error){
  const failure=error===httpError?'http':bodyFailure||(checking?'acceptance':signal.aborted?'request_timeout':stage==='fetch'?'transport':'response_body');
  const original=httpError||error;
  if(original&&['object','function'].includes(typeof original))requestFailureDetails.set(original,{
   errorCode:httpError?'japan_drive_live_http':failure==='acceptance'?undefined:'japan_drive_live_'+failure,
   request:{kind,drive,requestOrdinal,stage,httpStatus,mimeCategory,elapsedMs:Math.max(0,now()-started),timeoutMs,ownAbort:signal.aborted,
    ...(httpError&&error!==httpError?{bodyFailure:failure}:{}),
    ...(kind!=='health'&&parsed?{responseEvidence:japanDriveResponseFailureEvidence(value)}:{})},
  });
  throw original;
 }
}
/** Two bounded public drive selections, both actual viewports, and real Back.
 * No source export, authentication, mutation, image download or inventory sweep. */
export async function runJapanDriveLive({environment=process.env,fetcher=globalThis.fetch}={}){
 const runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE,national=japanNationalLive(runtimeSha);
 const combined=japanCombinedLive(runtimeSha),limits=japanDriveLiveLimits(runtimeSha);
 const started=Date.now(),budget=limits.elapsedMs,deadline=started+budget;
 const countFix=japanDriveCountLiveRuntime(runtimeSha);
 const scalarCount=japanDriveScalarCountLiveRuntime(runtimeSha);
 const pageFill=japanDrivePageFillLiveRuntime(runtimeSha),CITY=japanDriveLiveCity(runtimeSha);
 need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
 const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
 const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
 const report={version:1,kind:'japan-drive-live-v1',release:runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,
  oracleSha256:hash(oracleRaw),city:CITY,viewports:[390,1280],passed:false,...Object.fromEntries(JAPAN_DRIVE_LIVE_FLAGS.map(k=>[k,false])),
  ...(countFix?{driveCountIconPassed:false,driveContinuationPassed:false}:{}),
  ...(scalarCount?{driveScalarCountPassed:false,scalarCount:null}:{}),
  ...(pageFill?{ownerScenarioPassed:false,imagesBlocked:true,interactionTimings:[],phaseTimings:{unit:'ms',samples:[]},bottomRowGeometry:[]}:{}),
  queries:[],browserObservations:[],productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,elapsedMs:0,checkedAt:new Date().toISOString()};
 let browser,deliveryError,budgetExceeded=false,sourceRefused=false,phase='initial',viewport=null;
 const timer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},budget);timer.unref();
 const admit=()=>{need(!sourceRefused,'visitor_restricted');need(!budgetExceeded&&Date.now()<deadline&&report.apiRequests<limits.api&&report.siteRequests<limits.site,'budget');};
 async function json(relative,check){admit();
  report.apiRequests++;report.siteRequests++;
  return readJapanDriveLiveJson(relative,{fetcher,deadline,requestOrdinal:report.apiRequests,runtimeSha,check,
   observePhaseTiming:pageFill&&phase!=='national_warm'&&relative===japanDriveApiUrl('awd',runtimeSha)
    ?value=>report.phaseTimings.samples.push({label:'initial_awd_api',...value}):undefined});
 }
 const health=async()=>{const value=await json('/api/health');need(value.ok===true&&value.releaseSha===runtimeSha
  &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');};
 try{
  phase='health';await health();const selections={};
  const delivery=national?createJapanNationalDelivery({runtimeSha}):null;
  const combinedDelivery=combined?createJapanCombinedDelivery({runtimeSha}):null;
  let statusRead,warm,deliveryRemaining,combinedRemaining,combinedStatusRead;
  if(national){
   phase='national_warm';
   const start=performance.now();
   report.nationalDelivery=delivery.stats;
   warm=await json(japanDriveApiUrl('awd',runtimeSha),value=>checkedJapanDriveSearch(value,'awd',{runtimeSha,warm:true}));
   delivery.stats.warmListMs=Math.round(performance.now()-start);
   delivery.stats.warmExact=warm.total!==null;
   selections.awd=warm;
  }
  async function readSelections(){
  for(const drive of ['awd','fwd']){phase=drive+'_api';const value=await json(japanDriveApiUrl(drive,runtimeSha),value=>checkedJapanDriveSearch(value,drive,{runtimeSha,nationalCount:report.nationalCount}));
   if(national&&drive==='awd'){
    checkJapanNationalFirstPage(warm,value,report.nationalCount);
    delivery.reconcile(report.nationalCount,value);
   }
   selections[drive]=value;
   report.queries.push({drive,url:japanDriveCatalogUrl(drive,runtimeSha),passed:true,rows:value.items.length,idsSha256:hash(JSON.stringify(ids(value))),total:value.total,
    hasMore:value.hasMore,...(countFix?{sourceState:'local_drive_selection',sourceScopeComplete:true,countSummary:value.countSummary,
      ...(national&&drive==='awd'?{lastCursorSha256:hash(nationalLastCursor(value,report.nationalCount))}:{})}:{sourceState:'source_incomplete',sourceScopeComplete:false}),
    ...(pageFill?{sourcePageSize:48,sourceReads:value.reads,sourceFresh:true}:{})});report[drive+'ApiPassed']=true;
  }
  if(scalarCount){phase='awd_count_api';report.scalarCount=await json(japanDriveScalarCountApiUrl(),checkedJapanDriveScalarCount);}
  need(ids(selections.awd).every(id=>!ids(selections.fwd).includes(id)),'disjoint_drive');report.classificationPassed=true;
  }
  if(!national)await readSelections();
  phase='browser';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright'),{chromium}=playwright.chromium?playwright:playwright.default;
  browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:pageFill?1280:390,height:1000},serviceWorkers:'block',colorScheme:'light'});await context.addInitScript(initializeJapanSharedLinksTheme);
  await context.route('**/*',async route=>{const request=route.request(),url=new URL(request.url()),api=url.pathname.startsWith('/api/');
   const status=national&&url.pathname==='/api/catalog/japan-drive-status';
   const permittedApi=status||['/api/catalog/search','/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors','/api/catalog/source-models','/api/catalog/source-chassis'].includes(url.pathname)&&url.searchParams.get('market')==='japan';
   if(sourceRefused||url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'||api&&!permittedApi){await route.abort('blockedbyclient');return;}
   if(Date.now()>=deadline||report.siteRequests>=limits.site||api&&report.apiRequests>=limits.api){budgetExceeded=true;await route.abort('blockedbyclient');return;}
   if(status){
    if(combined&&phase.startsWith('combined_')){
     let sent=false,limit;
     if(!combinedRemaining){await route.abort('blockedbyclient');deliveryError=Error('japan_drive_live_combined_ticket');await context.close();return;}
     const work=combinedDelivery.forward(request,{page,phase,hold:delay=>new Promise(resolve=>{const timer=setTimeout(resolve,delay);timer.unref();}),send:async()=>{
      admit();combinedRemaining();report.siteRequests++;report.apiRequests++;sent=true;await route.continue();return request.response();
     }});
     const timeout=new Promise((_,reject)=>{limit=setTimeout(()=>reject(Error('japan_drive_live_combined_status_timeout')),combinedRemaining());limit.unref();});
     combinedStatusRead=Promise.race([work,timeout]).catch(async error=>{deliveryError??=error;if(!sent)await route.abort('blockedbyclient').catch(()=>{});await context.close().catch(()=>{});}).finally(()=>clearTimeout(limit));
     return combinedStatusRead;
    }
    // Forward only the other document's own read, including one already
    // issued when Back begins. It cannot set or validate an AWD result.
    if(delivery.isFwdRead(request,page,phase)){
     report.siteRequests++;report.apiRequests++;
     await route.continue();return;
    }
    // The ticket and its DOM projection share one absolute deadline.
    // Pacing must not consume a separate, shorter HTTP timeout.
    let sent=false,limit;
    if(!deliveryRemaining){await route.abort('blockedbyclient');deliveryError=Error('japan_drive_live_national_ticket');await context.close();return;}
    const stats=delivery.stats;
    stats.stage='ticket';stats.httpStatus=null;
    const start=Date.now();
    const work=delivery.forward(request,{page,phase,
     hold:delay=>new Promise(resolve=>{stats.stage='hold';const timer=setTimeout(resolve,delay);timer.unref();}),
     send:async()=>{
      admit();need(!deliveryError,'national_status');
      deliveryRemaining();
      report.siteRequests++;report.apiRequests++;sent=true;
      stats.stage='continue';
      await route.continue();
      stats.stage='response';
      return request.response();
     }});
    const timeout=new Promise((_,reject)=>{limit=setTimeout(()=>reject(Error('japan_drive_live_national_status_timeout')),
     deliveryRemaining());limit.unref();});
    statusRead=Promise.race([work,timeout]).catch(async error=>{
     deliveryError??=error;
     if(!sent)await route.abort('blockedbyclient').catch(()=>{});
     await context.close().catch(()=>{});
    }).finally(()=>{clearTimeout(limit);stats.lastPollMs=Date.now()-start;});
    return statusRead;
   }
   report.siteRequests++;if(api)report.apiRequests++;await route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);let pageErrors=0;page.on('pageerror',()=>pageErrors++);
  const sourceChecks=new Set();
  if(pageFill)page.on('response',response=>{
   const url=new URL(response.url());
   if(url.origin!==ORIGIN||url.pathname!=='/api/catalog/search'
    ||!/^application\/json(?:;|$)/i.test(response.headers()['content-type']||''))return;
   const pending=(async()=>{
    const raw=await response.body();if(!raw.length||raw.length>MAX_BYTES)return;
    if(japanDriveVisitorRestricted(JSON.parse(raw))){sourceRefused=true;await context.close();}
   })().catch(()=>{});
   sourceChecks.add(pending);void pending.finally(()=>sourceChecks.delete(pending));
  });
  async function checkSsrRefusal(expected={page:1}){
   if(!pageFill)return;
   const raw=await page.locator('main.ac-ajes-catalog').getAttribute('data-japan-source-receipts');
   const evidence=japanSsrPageReadEvidence(raw,expected);
   if(evidence.receipts.some(row=>row.reason==='visitor_restricted')){
    sourceRefused=true;await context.close();need(false,'visitor_restricted');
   }
   need(!sourceRefused,'visitor_restricted');
   if(expected.after)need(evidence.bindingMatched&&evidence.status==='recorded'&&!evidence.limited&&evidence.receipts.length>0
    &&evidence.receipts.length<=8&&evidence.receipts.every(r=>r.kind==='list'&&r.table==='stats'&&r.pageSize===48&&r.outcome==='fresh'),'national_tail_receipts');
  }
  async function waitForCorrectCards(drive){
   const expected=drive?ids(selections[drive]):null;
   await page.waitForFunction(({drive,expected})=>{
    const main=document.querySelector('main.ac-ajes-catalog'),raw=main?.getAttribute('data-japan-source-receipts');
    if(raw&&raw.length<=8192)try{if(JSON.parse(raw)?.receipts?.some(row=>row?.reason==='visitor_restricted'))return true;}catch{}
    const list=main?.querySelector('[data-catalog-loaded-count]'),cards=[...(list?.querySelectorAll('article.ac-catalog-card')||[])];
    if(!cards.length||cards.length>(expected?.length||24)||Number(list.getAttribute('data-catalog-loaded-count'))!==cards.length)return false;
    if(!expected)return cards.every(card=>card.querySelector('a[href*="/cars/offer/"]'))&&cards[0].getBoundingClientRect().width>0;
    return cards.length===expected.length&&cards.every((card,i)=>{
     const href=card.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href');
     return href?.includes(expected[i])&&card.querySelector('[data-japan-drive="'+drive+'"]')&&card.getBoundingClientRect().width>0;
    });
   },{drive,expected},{timeout:Math.min(45000,Math.max(1,deadline-Date.now()))});
   await checkSsrRefusal();
   const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();
   await list.locator('article.ac-catalog-card').first().waitFor({state:'visible'});
   const hrefs=await list.locator('article.ac-catalog-card').evaluateAll(cards=>cards.map(card=>card.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
   if(drive)need(same(hrefs.map((href,i)=>checkedJapanSharedLinksCardHref(href,expected[i],{expectedCity:CITY})),expected),'cards');
   return hrefs.length;
  }
  function timing(label,method,width,url,since,rows,observedIds){
   const value={label,method,width,url,elapsedMs:Math.max(0,Math.round((performance.now()-since)*10)/10),rows,
    ...(observedIds?{idsSha256:hash(JSON.stringify(observedIds))}:{})};
   report.interactionTimings.push(value);
  }
  async function waitForScalarCount(rows){
   const expected=report.scalarCount;
   need(japanDriveScalarCountApiPassed(expected),'scalar_count');
   await page.waitForFunction(({total,observedAt,queryHash,rows})=>{
    const node=document.querySelector('[data-japan-count-status]');
    return node?.getAttribute('data-japan-count-status')==='exact'
     &&node.getAttribute('data-japan-count-proof')==='japan-admitted-scalar'
     &&node.getAttribute('data-japan-count-query-hash')===queryHash&&node.getAttribute('data-japan-count-observed-at')===observedAt
     &&node.getAttribute('data-japan-loaded-count')===String(rows)
     &&node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')===String(total);
   },{total:expected.total,observedAt:expected.countSummary.observedAt,queryHash:JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,rows},
    {timeout:Math.min(20000,Math.max(1,deadline-Date.now()))});
  }
  async function nationalHeading(list,rows){
   const count=report.nationalCount,lastPage=Math.ceil(count.total/24),first=selections.awd;
   const lastToken=nationalLastCursor(first,count);
   await page.waitForFunction(({rows,total,observedAt})=>{
    const node=document.querySelector('main.ac-ajes-catalog [data-japan-count-status]');
    return node?.getAttribute('data-japan-count-status')==='exact'&&node.getAttribute('data-japan-loaded-count')===String(rows)
     &&node.getAttribute('data-japan-count-observed-at')===observedAt
     &&node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')===String(total);
   },{rows,total:count.total,observedAt:count.countSummary.observedAt},{timeout:Math.min(20000,Math.max(1,deadline-Date.now()))});
   const link=list.locator('nav.ac-pagination a[aria-label="Страница '+lastPage+'"]');
   await link.waitFor({state:'visible'});
   const finalUrl=new URL(await link.getAttribute('href'),ORIGIN);
   need(japanDriveFilterUrlMatches(finalUrl,'awd',{page:lastPage,runtimeSha})
    &&finalUrl.searchParams.getAll('after').length===1&&finalUrl.searchParams.get('after')===lastToken
    &&await link.innerText()===String(lastPage)&&await list.getAttribute('data-catalog-total')===String(count.total)
    &&await list.getAttribute('data-catalog-incomplete')==='false','national_link');
   const label=page.locator('main.ac-ajes-catalog [data-japan-count-label]').first();
   await label.waitFor({state:'visible'});
   return {lastPage,lastCursorSha256:hash(lastToken)};
  }
  async function countAndIcons(list,drive,rows){
   const exact=(national||scalarCount)&&drive==='awd';
   const tail=exact&&national?await nationalHeading(list,rows):null;
   if(exact&&!national)await waitForScalarCount(rows);
   const count=page.locator('[data-japan-count-status]').first();
   const observation=await count.evaluate((node,exact)=>({countLabel:node.querySelector('[data-japan-count-label]')?.textContent?.trim(),
    sourceTotal:node.getAttribute('data-japan-source-total'),marketTotal:node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')??null,
    ...(exact?{countStatus:node.getAttribute('data-japan-count-status'),countProof:node.getAttribute('data-japan-count-proof'),
     countQueryHash:node.getAttribute('data-japan-count-query-hash'),countObservedAt:node.getAttribute('data-japan-count-observed-at'),
     countLoadedRows:Number(node.getAttribute('data-japan-loaded-count'))}:{})}),exact);
   if(!tail)need(exact?japanDriveScalarCountDomPassed(observation,report.scalarCount,rows)
    :observation.countLabel===''&&observation.sourceTotal===null&&observation.marketTotal===null,'count_filtered');
   const iconRows=await list.locator('article.ac-catalog-card').evaluateAll((cards,drive)=>cards.filter(card=>{
    const chip=card.querySelector('[data-japan-drive="'+drive+'"]'),svg=chip?.querySelector('svg'),rect=svg?.getBoundingClientRect();
    return chip?.getAttribute('aria-label')==='Привод: '+(drive==='awd'?'полный':'передний')&&svg?.getAttribute('aria-hidden')==='true'
     &&svg.querySelectorAll('rect').length===4&&svg.querySelector('path')?.getAttribute('d')==='M8.2 6.5h7.6M12 6.5v11M8.2 17.5h7.6'
     &&rect.width>=12&&rect.height>=12;
   }).length,drive);
   need(iconRows===rows,'drive_icons');
   const result={...observation,...tail,iconRows};
   if(tail)need(nationalHeadingPassed(result,report.nationalCount,rows),'national_heading');
   return result;
  }
  async function observe(label,drive){
   phase=label+'_browser';need(japanDriveFilterUrlMatches(page.url(),drive,{runtimeSha}),'catalog_url');
   await checkSsrRefusal();
   await page.waitForFunction(()=>document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false);
   const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();await list.waitFor({state:'visible'});
   const expected=selections[drive],hrefs=await list.locator('article.ac-catalog-card').evaluateAll(nodes=>nodes.map(node=>node.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
   need(hrefs.length===expected.items.length&&Number(await list.getAttribute('data-catalog-loaded-count'))===hrefs.length,'cards');
   const observedIds=hrefs.map((href,i)=>checkedJapanSharedLinksCardHref(href,expected.items[i].id,{expectedCity:CITY}));need(same(observedIds,ids(expected)),'cards');
   need(Date.now()<deadline,'budget');await waitForJapanSharedLinksCityAdoption(page,{timeoutMs:Math.min(10000,deadline-Date.now()),expectedCity:CITY});
   if(viewport===390)await page.locator('button[aria-label="Открыть фильтры"]').first().click();
   const form=page.locator(viewport===390?'form.ac-mobile-filter-sheet':'form.ac-catalog-filter-panel');await form.waitFor({state:'visible'});
   const values=await form.evaluate(form=>Object.fromEntries(new FormData(form)));
   need(values.market==='japan'&&values.drive===drive&&['make','model','chassis'].every(k=>!values[k]),'filter_state');
   const city=form.locator('.ac-catalog-city-filter button').first();need(await city.getAttribute('aria-label')==='Выбрать город. Сейчас: '+CITY&&(await city.innerText()).trim()===CITY,'city_control');
   if(viewport===390)await form.locator('button[data-ac-mobile-close]').first().click();
   if(scalarCount&&drive==='awd')await waitForScalarCount(hrefs.length);
   if(national&&drive==='awd')await nationalHeading(list,hrefs.length);
   const count=page.locator('[data-japan-count-status]').first();await count.waitFor({state:'attached'});const status=await count.getAttribute('data-japan-count-status');
   need(((national||scalarCount)&&drive==='awd'?status==='exact':['stale','bounded','source','partial','pending'].includes(status))
    &&Number(await count.getAttribute('data-japan-loaded-count'))===hrefs.length,'count_ui');
   const more=page.locator('a.ac-catalog-more[href]');if(expected.hasMore)need(await more.count()>0,'pagination_missing');
   for(const href of await more.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))))need(japanDriveFilterUrlMatches(href,drive,{page:2,runtimeSha}),'pagination_query');
   need(pageErrors===0&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page');
   if(countFix)need((national||scalarCount)&&drive==='awd'?status==='exact':['partial','pending','stale'].includes(status),'count_filtered');
   const driveCount=countFix?await countAndIcons(list,drive,hrefs.length):{};
   report.browserObservations.push({label,width:viewport,drive,rows:hrefs.length,idsSha256:hash(JSON.stringify(observedIds)),countStatus:status,...driveCount});
   if(pageFill&&label==='awd')report.bottomRowGeometry.push(await recordJapanDriveBottomRow(page,viewport,hrefs.length));
  }
  async function both(label,drive){for(const width of [390,1280]){viewport=width;await page.setViewportSize({width,height:1000});await observe(label,drive);}}
  viewport=pageFill?1280:390;phase='awd_navigation';
  if(pageFill){
   phase='owner_unfiltered_navigation';
   const initialUrl=japanDriveUnfilteredCatalogUrl(runtimeSha),initialStart=performance.now();
   // Independent count/directory Suspense can keep the HTML stream open after
   // the cards are visible. Keep the actual card/refusal/control gates below.
   await page.goto(initialUrl,{waitUntil:'commit'});
   phase='owner_unfiltered_cards';
   const initialRows=await waitForCorrectCards();
   need(page.url()===initialUrl,'owner_initial_url');
   timing('initial','goto-to-linked-cards',1280,initialUrl,initialStart,initialRows);
   phase='owner_unfiltered_controls';
   await page.waitForFunction(()=>document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false);
   await waitForJapanSharedLinksCityAdoption(page,{timeoutMs:Math.min(10000,Math.max(1,deadline-Date.now())),expectedCity:CITY});
   const form=page.locator('form.ac-catalog-filter-panel');await form.waitFor({state:'visible'});
   need(await form.locator('input[name="drive"]').inputValue()==='','owner_initial_drive');
   await form.locator('input[name="drive"] + button').click();
   phase='owner_awd_filter';
   if(national)deliveryRemaining=nationalDeliveryWindow(deadline);
   const filterStart=performance.now();
   await form.locator('.ac-filter-dropdown').getByRole('button',{name:'Полный',exact:true}).click();
   await page.waitForURL(url=>japanDriveFilterUrlMatches(url,'awd',{runtimeSha}));
   const rows=await waitForCorrectCards('awd');
   timing('awd','filter-click-to-correct-visible-cards',1280,japanDriveCatalogUrl('awd',runtimeSha),filterStart,rows,ids(selections.awd));
   if(national){
    phase='national_delivery';
    const signal=await page.waitForFunction(()=>{
     const main=document.querySelector('main.ac-ajes-catalog');
     const heading=main?.querySelector('[data-japan-count-status="exact"][data-japan-loaded-count="24"]');
     const total=heading?.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count');
     if(!total||main.querySelector('[data-catalog-loaded-count="24"]')?.getAttribute('data-catalog-total')!==total)return false;
     return {total,observedAt:heading.getAttribute('data-japan-count-observed-at')};
    },null,{timeout:deliveryRemaining()});
    delivery.stats.filterToCountMs=Math.round(performance.now()-filterStart);
    const heading=await signal.jsonValue();await signal.dispose();
    await statusRead;if(deliveryError)throw deliveryError;
    delivery.finish();
    need(japanDriveFilterUrlMatches(page.url(),'awd',{runtimeSha})&&pageErrors===0,'national_heading');
    phase='national_count';
    report.nationalCount=await checkJapanNationalCount(json,heading);
    await readSelections();
   }
  }else await page.goto(japanDriveCatalogUrl('awd'),{waitUntil:'domcontentloaded'});
  await both('awd','awd');const previous=page.url();
  viewport=1280;phase='fwd_navigation';await page.setViewportSize({width:1280,height:1000});
  const fwdStart=performance.now();const fwdDocument=await page.goto(japanDriveCatalogUrl('fwd',runtimeSha),{waitUntil:'domcontentloaded'});
  if(national)delivery.bindFwd(fwdDocument,await fwdDocument.text());
  if(pageFill){const rows=await waitForCorrectCards('fwd');timing('fwd','goto-to-correct-visible-cards',1280,japanDriveCatalogUrl('fwd',runtimeSha),fwdStart,rows,ids(selections.fwd));}
  need(page.url()!==previous,'navigation');await both('fwd','fwd');phase='back_navigation';
  const backStart=performance.now();await page.goBack({waitUntil:'domcontentloaded'});need(page.url()===previous,'back');
  if(pageFill){const rows=await waitForCorrectCards('awd');timing('back','history-back-to-correct-visible-cards',1280,japanDriveCatalogUrl('awd',runtimeSha),backStart,rows,ids(selections.awd));}
  await both('back','awd');
  if(countFix){
   phase='awd_append';viewport=1280;
   const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first(),more=page.locator('a.ac-catalog-more[href]').first();
   need(selections.awd.items.length===24&&selections.awd.hasMore===true,'continuation_initial');
   const moreUrl=new URL(await more.getAttribute('href'),ORIGIN),cursor=moreUrl.searchParams.get('after');
   need(japanDriveFilterUrlMatches(moreUrl,'awd',{page:2,runtimeSha})&&Boolean(cursor)
    &&(!national||cursor===selections.awd.nextCursor&&moreUrl.searchParams.getAll('after').length===1),'continuation_query');
   const responsePromise=page.waitForResponse(response=>{
    const url=new URL(response.url()),params=url.searchParams;
    return url.origin===ORIGIN&&url.pathname==='/api/catalog/search'&&params.get('market')==='japan'
     &&params.get('drive')==='awd'&&params.get('page')==='2'&&params.get('after')===cursor;
   },{timeout:Math.min(90000,Math.max(1,deadline-Date.now()))});
   const appendStart=performance.now(),[response]=await Promise.all([responsePromise,more.click()]);
   const requested=new URL(response.url()).searchParams;
   need(response.status()===200&&/^application\/json(?:;|$)/i.test(response.headers()['content-type']||'')
    &&response.request().method()==='GET'&&requested.get('city')===CITY&&(pageFill?!requested.has('sort'):requested.get('sort')==='totalRub')
    &&[...requested.keys()].every(key=>['market','drive','sort','city','page','after','marketPage','pageSize'].includes(key))
    &&['market','drive','city','page','after',...(pageFill?[]:['sort'])].every(key=>requested.getAll(key).length===1)
    &&(!requested.has('pageSize')||requested.get('pageSize')==='24')&&requested.get('marketPage')==='1','continuation_response');
   const raw=await response.body();need(raw.length>0&&raw.length<=MAX_BYTES,'response_size');
   const next=checkedJapanDriveSearch(JSON.parse(raw),'awd',{runtimeSha,page:2,nationalCount:report.nationalCount});
   need(next.items.length===24&&next.hasMore===true&&Boolean(next.nextCursor),'continuation_page');
   if(pageFill)report.phaseTimings.samples.push({label:'append_awd_api',...japanDriveResponsePhaseTimings(response)});
   await page.waitForFunction(()=>document.querySelector('main.ac-ajes-catalog [data-catalog-loaded-count]')?.getAttribute('data-catalog-loaded-count')==='48',null,{timeout:Math.min(20000,Math.max(1,deadline-Date.now()))});
   const expected=[...ids(selections.awd),...ids(next)],hrefs=await list.locator('article.ac-catalog-card').evaluateAll(nodes=>nodes.map(node=>node.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
   need(hrefs.length===48&&new Set(expected).size===48,'continuation_cards');
   const actual=hrefs.map((href,i)=>checkedJapanSharedLinksCardHref(href,expected[i],{expectedCity:CITY}));need(same(actual,expected),'continuation_prefix');
   if(pageFill)timing('append','show-more-click-to-correct-visible-cards',1280,japanDriveCatalogUrl('awd',runtimeSha),appendStart,48,actual);
   const third=new URL(await more.getAttribute('href'),ORIGIN);
   need(japanDriveFilterUrlMatches(page.url(),'awd',{runtimeSha})&&japanDriveFilterUrlMatches(third,'awd',{page:3,runtimeSha})&&third.searchParams.get('after')===next.nextCursor,'continuation_cursor');
   const driveCount=await countAndIcons(list,'awd',48);
   need(pageErrors===0,'page');
   report.continuation={drive:'awd',width:1280,clicked:true,firstRows:24,rows:48,uniqueIds:48,
    firstIdsSha256:hash(JSON.stringify(actual.slice(0,24))),idsSha256:hash(JSON.stringify(actual)),apiIdsSha256:hash(JSON.stringify(ids(next))),
    retainedPrefix:true,apiPage:2,apiRows:24,nextPage:3,queryPreserved:true,cursorMatched:true,total:next.total,...(national?{countSummary:next.countSummary}:{}),sourceScopeComplete:true,...driveCount};
   report.driveCountIconPassed=true;report.driveContinuationPassed=true;
   if(scalarCount)report.driveScalarCountPassed=true;
   if(pageFill)report.bottomRowGeometry.push(await recordJapanDriveBottomRow(page,1280,48));
   if(national){
    phase='national_tail';
    const n=report.nationalCount.total,lastPage=Math.ceil(n/24),tailRows=1+(n-1)%24;
    const last=list.locator('nav.ac-pagination a[aria-label="Страница '+lastPage+'"]');
    const token=nationalLastCursor(next,report.nationalCount);
    need(token===nationalLastCursor(selections.awd,report.nationalCount),'national_tail_changed');
    const target=url=>japanDriveFilterUrlMatches(url,'awd',{page:lastPage,runtimeSha})&&url.searchParams.get('after')===token;
    const tailDeadline=Math.min(deadline,Date.now()+90000);
    const tailWait=()=>Math.max(1,tailDeadline-Date.now());
    await Promise.all([page.waitForURL(target,{timeout:tailWait()}),last.click({timeout:tailWait()})]);
    const finalList=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count="'+tailRows+'"]');
    await finalList.locator('nav.ac-pagination a[aria-label="Страница '+lastPage+'"][aria-current="page"]').waitFor({state:'visible',timeout:tailWait()});
    await checkSsrRefusal({page:lastPage,after:token});
    const finalCount=await countAndIcons(finalList,'awd',tailRows);
    const hrefs=await finalList.locator('article.ac-catalog-card').evaluateAll(cards=>cards.map(card=>card.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
    const tailIds=hrefs.map(href=>{
     const id=/\/cars\/offer\/(ajes-[a-z0-9]+-[a-zA-Z0-9_-]+)(?:[/?#]|$)/.exec(href||'')?.[1];
     need(id&&checkedJapanSharedLinksCardHref(href,id,{expectedCity:CITY})===id,'national_tail_identity');
     return id;
    });
    need(tailIds.length===tailRows&&new Set(tailIds).size===tailRows&&tailIds.every(id=>!actual.includes(id))
     &&await finalList.locator('a.ac-catalog-more,nav.ac-pagination a[aria-label="Следующая страница"]').count()===0
     &&await finalList.locator('nav.ac-pagination a[aria-label="Предыдущая страница"]').count()===1
     &&pageErrors===0,'national_tail_rows');
    report.lastPageCheck={visited:true,noMore:true,rows:tailRows,uniqueRows:new Set(tailIds).size,disjoint:true,idsSha256:hash(JSON.stringify(tailIds)),...finalCount};
   }
  }
  if(combined){
   // One real visitor selection starts the independently bounded aggregate.
   // A short locally filtered page is not used as an inventory count.
   phase='combined_navigation';viewport=1280;await page.setViewportSize({width:1280,height:1000});
   combinedRemaining=nationalDeliveryWindow(deadline);
   const proof={version:1,kind:'japan-combined-count-live-v1',passed:false,query:{...JAPAN_COMBINED_QUERY},
    queryHash:JAPAN_COMBINED_QUERY_HASH,browser:[],delivery:combinedDelivery.stats};
   report.combined=proof;
   await page.goto(japanCombinedCatalogUrl(),{waitUntil:'domcontentloaded'});
   phase='combined_delivery';
   const signal=await page.waitForFunction(()=>{
    const main=document.querySelector('main.ac-ajes-catalog'),heading=main?.querySelector('[data-japan-count-status="exact"]');
    const total=heading?.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count');
    const list=main?.querySelector('[data-catalog-loaded-count]'),rows=Number(list?.getAttribute('data-catalog-loaded-count'));
    if(!total||!Number.isSafeInteger(rows)||rows<=0||rows>24||list.getAttribute('data-catalog-total')!==total
     ||heading.getAttribute('data-japan-loaded-count')!==String(rows))return false;
    return {total,observedAt:heading.getAttribute('data-japan-count-observed-at')};
   },null,{timeout:combinedRemaining()});
   const heading=await signal.jsonValue();await signal.dispose();await combinedStatusRead;if(deliveryError)throw deliveryError;
   combinedDelivery.finish();need(japanCombinedUrlMatches(page.url())&&pageErrors===0,'combined_heading');
   phase='combined_count';const count=await checkJapanCombinedCount(json,heading);combinedDelivery.reconcile(count);proof.count=count;
   phase='combined_list';const first=await json(japanCombinedListApiUrl(),value=>checkedJapanCombinedSearch(value,count));
   const firstIds=ids(first);proof.first={url:japanCombinedListApiUrl(),rows:firstIds.length,idsSha256:hash(JSON.stringify(firstIds)),
    total:first.total,countSummary:first.countSummary,hasMore:first.hasMore,nextCursorSha256:first.nextCursor?hash(first.nextCursor):null,
    queryPreserved:true,classificationPassed:true};
   async function combinedHeading(rows){
    const node=page.locator('main.ac-ajes-catalog [data-japan-count-status]').first();
    const value=await node.evaluate(node=>({countStatus:node.getAttribute('data-japan-count-status'),countLabel:node.querySelector('[data-japan-count-label]')?.textContent?.trim(),
     sourceTotal:node.getAttribute('data-japan-source-total'),marketTotal:node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')??null,
     countProof:node.getAttribute('data-japan-count-proof'),countQueryHash:node.getAttribute('data-japan-count-query-hash'),
     countObservedAt:node.getAttribute('data-japan-count-observed-at'),countLoadedRows:Number(node.getAttribute('data-japan-loaded-count'))}));
    const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();
    need(japanCombinedHeadingPassed(value,count,rows)&&await list.getAttribute('data-catalog-total')===String(count.total),'combined_heading');return value;
   }
   for(const width of [390,1280]){
    phase='combined_browser';viewport=width;await page.setViewportSize({width,height:1000});
    await page.waitForFunction(()=>document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false);
    await checkSsrRefusal();need(japanCombinedUrlMatches(page.url()),'combined_url');
    const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();
    const observed=await list.locator('article.ac-catalog-card').evaluateAll(cards=>cards.map(card=>({
     href:card.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href'),phase:card.getAttribute('data-japan-power-phase'),
     awd:Boolean(card.querySelector('[data-japan-drive="awd"]')),sanctions:Boolean(card.querySelector('[data-japan-sanctions-trigger]')),
     visible:card.getBoundingClientRect().width>0})));
    need(observed.length===firstIds.length&&Number(await list.getAttribute('data-catalog-loaded-count'))===firstIds.length
     &&observed.every((row,i)=>row.awd&&!row.sanctions&&row.visible&&['known','unknown'].includes(row.phase)
      &&checkedJapanSharedLinksCardHref(row.href,firstIds[i],{expectedCity:CITY})===firstIds[i]),'combined_cards');
    if(width===390)await page.locator('button[aria-label="Открыть фильтры"]').first().click();
    const form=page.locator(width===390?'form.ac-mobile-filter-sheet':'form.ac-catalog-filter-panel');await form.waitFor({state:'visible'});
    const values=await form.evaluate(form=>Object.fromEntries(new FormData(form)));
    need(values.market==='japan'&&values.drive==='awd'&&values.powerTo==='160'&&values.hideSanctioned==='1'
     &&['make','model','chassis'].every(key=>!values[key]),'combined_filter_state');
    need(await form.locator('.ac-catalog-city-filter button').first().getAttribute('aria-label')==='Выбрать город. Сейчас: '+CITY,'combined_city');
    if(width===390)await form.locator('button[data-ac-mobile-close]').first().click();
    need(pageErrors===0&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'combined_page');
    proof.browser.push({width,rows:firstIds.length,idsSha256:hash(JSON.stringify(firstIds)),queryPreserved:true,filterStatePassed:true,noSanctions:true,
     knownPowerRows:observed.filter(row=>row.phase==='known').length,unknownPowerRows:observed.filter(row=>row.phase==='unknown').length,
     ...await combinedHeading(firstIds.length)});
   }
   if(first.hasMore){
    phase='combined_append';const more=page.locator('a.ac-catalog-more[href]').first();await more.waitFor({state:'visible'});
    const nextUrl=new URL(await more.getAttribute('href'),ORIGIN),cursor=first.nextCursor;
    need(japanCombinedUrlMatches(nextUrl,{page:2,after:cursor}),'combined_continuation_query');
    const response=await combinedNextResponse({page,more,cursor,deadline,
     canRetry:()=>!sourceRefused&&!deliveryError&&!budgetExceeded&&report.apiRequests<limits.api&&report.siteRequests<limits.site});
    const request=response.request(),p=new URL(response.url()).searchParams;
    need(response.status()===200&&/^application\/json(?:;|$)/i.test(response.headers()['content-type']||'')
     &&request.method()==='GET'&&!request.redirectedFrom()&&p.get('city')===CITY&&p.get('marketPage')==='1'
     &&[...p.keys()].every(key=>['market','drive','powerTo','hideSanctioned','city','page','after','marketPage','pageSize'].includes(key))
     &&Object.keys(JAPAN_COMBINED_QUERY).every(key=>p.getAll(key).length===1&&p.get(key)===JAPAN_COMBINED_QUERY[key])
     &&p.getAll('page').length===1&&p.getAll('after').length===1&&(!p.has('pageSize')||p.get('pageSize')==='24'),'combined_continuation_response');
    const raw=await response.body();need(raw.length>0&&raw.length<=MAX_BYTES,'combined_response_size');
    const next=checkedJapanCombinedSearch(JSON.parse(raw),count,{page:2}),expected=[...firstIds,...ids(next)];
    need(new Set(expected).size===expected.length&&expected.length<=count.total,'combined_continuation_disjoint');
    await page.waitForFunction(rows=>document.querySelector('main.ac-ajes-catalog [data-catalog-loaded-count]')?.getAttribute('data-catalog-loaded-count')===String(rows),expected.length,
     {timeout:Math.min(20000,Math.max(1,deadline-Date.now()))});
    const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();
    const hrefs=await list.locator('article.ac-catalog-card').evaluateAll(cards=>cards.map(card=>card.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
    need(hrefs.length===expected.length&&hrefs.every((href,i)=>checkedJapanSharedLinksCardHref(href,expected[i],{expectedCity:CITY})===expected[i])
     &&japanCombinedUrlMatches(page.url())&&await list.locator('[data-japan-sanctions-trigger]').count()===0&&pageErrors===0,'combined_continuation_cards');
    proof.continuation={required:true,clicked:true,firstRows:firstIds.length,apiPage:2,apiRows:next.items.length,rows:expected.length,uniqueIds:new Set(expected).size,
     firstIdsSha256:hash(JSON.stringify(firstIds)),apiIdsSha256:hash(JSON.stringify(ids(next))),idsSha256:hash(JSON.stringify(expected)),queryPreserved:true,cursorMatched:true,
     total:next.total,countSummary:next.countSummary,...await combinedHeading(expected.length)};
   }else proof.continuation={required:false,reason:'complete-first-page'};
   proof.passed=true;proof.checkedAt=new Date().toISOString();
  }
  if(pageFill){await Promise.all([...sourceChecks]);need(!sourceRefused,'visitor_restricted');report.ownerScenarioPassed=true;}
  await context.close();if(deliveryError)throw deliveryError;phase='final_health';await health();need(!budgetExceeded,'budget');
  for(const key of JAPAN_DRIVE_LIVE_FLAGS)report[key]=true;report.passed=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  need(japanDriveLiveAcceptancePassed(report,{runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report');return report;
 }catch(error){report.passed=false;if(deliveryError)error=deliveryError;if(sourceRefused)error=Error('japan_drive_live_visitor_restricted');report.failureDiagnostic=japanDriveFailureDiagnostic(error,{phase,viewport,budgetExceeded});throw error;
 }finally{clearTimeout(timer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await runJapanDriveLive();}catch{process.exitCode=1;}}
