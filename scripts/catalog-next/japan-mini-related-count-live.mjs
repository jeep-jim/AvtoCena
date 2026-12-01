import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {japanExactCountQueryHash} from './japan-exact-count-browser.mjs';
import {verifyJapanSourceCountSummary} from './japan-source-count-browser.mjs';

// This observer opens only the owner's existing detail and its ordinary
// same-market recommendations. It does not execute the historical broad Japan
// browser suite, a source probe, a calculation, or any mutation.
export const JAPAN_MINI_RELATED_COUNT_LIVE_KIND='japan-mini-related-count-live-v1';
export const JAPAN_MINI_RELATED_COUNT_OFFER_ID='ajes-stats-72zZtSVvDKpoFAq';
export const JAPAN_MINI_RELATED_COUNT_PATH='/cars/offer/'+JAPAN_MINI_RELATED_COUNT_OFFER_ID+'/bmw-mini-2013';
export const JAPAN_MINI_RELATED_COUNT_QUERY_HASH=japanExactCountQueryHash({market:'japan'});
export const JAPAN_MINI_RELATED_COUNT_CALCULATION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const ORIGIN='https://avtocena.com', SCOPE='catalog-japan-stability-v1';
const POLICY='japan-functional-observed-timing-v1';
// DealerLink renders these source selections through canonicalCatalogHref.
const BRAND_HREF='/cars/japan/BMW/MINI', ALL_HREF='/cars/japan?stock=all';
const OFFER_MAIN='main.ac-offer-page[data-offer-id="'+JAPAN_MINI_RELATED_COUNT_OFFER_ID+'"]';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const hash=value=>createHash('sha256').update(value).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,names)=>object(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...names].sort());
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
 &&Number(value.slice(0,4))>=1&&Number.isFinite(Date.parse(value))
 &&new Date(Date.parse(value)).toISOString()===value.replace(/(?<=:\d\d)Z$/,'.000Z');
const duration=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const normalize=value=>typeof value==='string'?value.replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim():'';
const numberText=value=>String(value).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const need=(value,code)=>{if(!value)throw Error('japan_mini_live_'+code);};
const sourceKeys=['total','stale','observedAt','upperBound','precision','selectionScope','sourceScopeComplete','sourceCountProof'];
const proofKeys=['version','kind','predicateVersion','requestedQueryHash','sourceQueryHash','evidenceEpoch','sourceTotal','sourceObservedAt','sourceScopeComplete','directoryComplete'];
const apiKeys=['status','bodySha256','requestMarkets','sourceMake','sourceModel','modelTitle','partial','sourceCountSummary','stockTotal','marketPreviewCount','loadedAuctionCount','previewIdsSha256'];
const domKeys=['countLabel','displayTotal','status','exactCount','sourceTotal','stockTotal','proofKind','requestedQueryHash','observedAt','loadedAuctionCount','marketPreviewCount','stockAllHref','numericOnly','previewMatchesApi','previewIdsSha256'];
const caseKeys=['viewport','passed','documentStatus','pathPreserved','title','breadcrumb','api','dom','observedAt','durationMs'];
const identityKeys=['path','offerId','singleOfferMain','title','singleTitle','breadcrumbLabel','breadcrumbHref','breadcrumbText'];
const rootKeys=['version','kind','codeScope','countAcceptance','release','nonce','generationManifestSha256','oracleSha256','checkedAt','passed','timingPolicy','speedGateRequired','speedPassed','timingObserved','timings','readOnlyBrowserFence','productionMutations','directSupplierApiRequests','japanPreviewCalculationRequests','unrelatedBrowserBenchmarksExecuted','blockedRequests','relatedRequests','supplierImageRequests','pageErrors','checks'];

export function japanMiniRelatedCountReleaseBinding(oracle,release,nonce){
 need(revision(release)&&typeof nonce==='string'&&/^[a-f0-9]{32}$/.test(nonce),'arguments');
 need(oracle?.version===1&&oracle.runtimeSha===release
  &&/^gen_china_[0-9]+_[0-9]+$/.test(oracle.expectedGeneration||'')
  &&digest(oracle.generationManifestSha256),'oracle_binding');
 return {generationManifestSha256:oracle.generationManifestSha256};
}

/** Exact visitor request; only the markets field is narrowed. Responses are
 * forwarded byte-for-byte from the application, never filled with fixtures. */
export function japanMiniRelatedCountRequest(value){
 let url;try{url=new URL(value);}catch{need(false,'recommendation_request');}
 const query=url.searchParams;
 need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash
  &&url.pathname==='/api/catalog/recommendations'
  &&[...query.keys()].every(key=>['kind','id','markets'].includes(key)&&query.getAll(key).length===1)
  &&query.get('kind')==='related'&&query.get('id')===JAPAN_MINI_RELATED_COUNT_OFFER_ID
  &&(!query.has('markets')||query.get('markets')==='japan'),'recommendation_request');
 query.set('markets','japan');
 return url.href;
}

/** No proxy endpoint or arbitrary public route is part of this observer. The
 * only external reads are the already-rendered, immutable Japan image shape. */
export function japanMiniRelatedCountRequestScope(value,method,resourceType){
 if(!['GET','HEAD'].includes(method))return 'mutation';
 let url,pathname;try{url=new URL(value);pathname=decodeURIComponent(url.pathname);}catch{return 'external';}
 // Match the path the server can interpret, not only the encoded asset prefix.
 // No approved path needs an encoded separator or a second decoding pass.
 if(url.username||url.password||url.hash||/[\\%\x00-\x1f\x7f]/.test(pathname)
  ||/%(?:2f|5c)/i.test(url.pathname)||pathname.split('/').some(part=>part==='.'||part==='..'))return 'private';
 if(url.origin!==ORIGIN){
  const authority=/^https:\/\/([^/?#]*)/i.exec(value)?.[1];
  return resourceType==='image'&&url.protocol==='https:'&&authority?.toLowerCase()===url.hostname
   &&!url.port&&!url.search&&!/[?#]/.test(value)&&/^(?:7\.tru\.ru|7\.ajes\.com|8\.ajes\.com|9\.ajes\.com)$/.test(url.hostname)
   &&/^\/imgs?\/[A-Za-z0-9_-]+(?:&(?:h|w)=\d+)*$/.test(url.pathname)?'supplier_image':'external';
 }
 if(/^(?:\/crm|\/admin|\/api\/(?:crm|admin|internal|dealers))(?:\/|$)/.test(pathname))return 'private';
 if(resourceType==='document')return method==='GET'&&url.pathname===JAPAN_MINI_RELATED_COUNT_PATH&&!url.search?'document':'unrelated';
 if(url.pathname==='/api/catalog/recommendations'){
  try{japanMiniRelatedCountRequest(value);return method==='GET'&&['fetch','xhr'].includes(resourceType)?'recommendations':'unrelated';}catch{return 'unrelated';}
 }
 if(['/api/auth/me','/api/account/auth'].includes(url.pathname)&&!url.search&&['fetch','xhr'].includes(resourceType))return 'public_bootstrap';
 if(url.pathname.startsWith('/_next/static/')&&['script','stylesheet','font'].includes(resourceType)
  &&/\.(?:js|css|woff2?)$/.test(url.pathname)&&!url.search)return 'asset';
 if((/^\/(?:brand-logos|brands|buyers|fonts|home|icons|logo|pdf-flags)\//.test(url.pathname)
   ||/^\/(?:favicon(?:-dark|-light|-round-v3)?|apple-touch-icon(?:-dark|-light)?|key-logo|map-preview)\./.test(url.pathname))
  &&['image','font'].includes(resourceType)&&!url.search
  &&/\.(?:avif|webp|png|jpe?g|gif|svg|ico|woff2?)$/i.test(url.pathname))return 'asset';
 return 'unrelated';
}

function checkedSourceCount(summary,now){
 need(keys(summary,sourceKeys)&&keys(summary.sourceCountProof,proofKeys)&&typeof summary.stale==='boolean'
  &&timestamp(summary.observedAt)&&timestamp(summary.sourceCountProof.sourceObservedAt),'count_shape');
 // The UI ages retained evidence without changing its observation date. A
 // response crossing the 30-minute boundary must retain the same semantics.
 const aged={...summary,stale:summary.stale===true||now-Date.parse(summary.observedAt)>=30*60_000};
 try{verifyJapanSourceCountSummary(aged,{query:{market:'japan'},now,positive:true});}catch{need(false,'count_proof');}
 return aged.stale?'stale':summary.sourceScopeComplete?'bounded':'source';
}
function safeSourceCount(summary){
 return Object.fromEntries(sourceKeys.map(key=>[key,key==='sourceCountProof'
  ?Object.fromEntries(proofKeys.map(name=>[name,summary.sourceCountProof[name]])):summary[key]]));
}
function checkedApiEvidence(api,now){
 need(keys(api,apiKeys)&&api.status===200&&digest(api.bodySha256)&&api.requestMarkets==='japan'
  &&api.sourceMake==='BMW'&&typeof api.sourceModel==='string'&&/^mini$/i.test(api.sourceModel)
  &&api.modelTitle==='MINI'&&typeof api.partial==='boolean'&&natural(api.stockTotal)
  &&Number.isInteger(api.marketPreviewCount)&&api.marketPreviewCount>=1&&api.marketPreviewCount<=4
  &&Number.isInteger(api.loadedAuctionCount)&&api.loadedAuctionCount>=1&&api.loadedAuctionCount<=8
  &&digest(api.previewIdsSha256),'api_evidence');
 const status=checkedSourceCount(api.sourceCountSummary,now);
 need(api.sourceCountSummary.total>=api.loadedAuctionCount
  &&natural(api.sourceCountSummary.total+api.stockTotal),'count_contradiction');
 return status;
}

/** Project the actual response; raw rows/photos/prices never enter the report. */
export function checkedJapanMiniRelatedCountPayload(payload,{status,bodySha256,now=Date.now()}={}){
 need(status===200&&payload?.kind==='related'
  &&payload.current?.id===JAPAN_MINI_RELATED_COUNT_OFFER_ID&&payload.current?.market==='japan'
  &&payload.make==='BMW'&&/^mini$/i.test(payload.familyModel||'')&&payload.modelTitle==='MINI'
  &&payload.greenCurrent===false&&payload.marketLabel==='Япония'&&payload.marketTotal===null
  &&Array.isArray(payload.crossMarketGroups)&&payload.crossMarketGroups.length===0
  &&Array.isArray(payload.stockModels)&&payload.stockModels.length===0
  &&Array.isArray(payload.sameModel)&&payload.sameModel.length<=4
  &&Array.isArray(payload.marketRows)&&payload.marketRows.length>=1&&payload.marketRows.length<=4,'api_payload');
 const rows=[...payload.sameModel,...payload.marketRows];
 need(rows.every(row=>row?.market==='japan'&&typeof row.id==='string'
  &&(/^(?:ajes-stats-[A-Za-z0-9_-]{1,64}|green-\d+)$/.test(row.id)))
  &&new Set(rows.map(row=>row.id)).size===rows.length&&!rows.some(row=>row.id===JAPAN_MINI_RELATED_COUNT_OFFER_ID),'api_rows');
 const stock=row=>row.sourceId==='akebono_green_japan_open'&&/^green-\d+$/.test(row.id)&&row.offerType==='fixed';
 need(rows.every(row=>!row.id.startsWith('green-')||stock(row)),'stock_identity');
 const marketIds=payload.marketRows.map(row=>row.id),auctionIds=rows.filter(row=>!stock(row)).map(row=>row.id);
 const api={status,bodySha256,requestMarkets:'japan',sourceMake:payload.make,sourceModel:payload.familyModel,
  modelTitle:payload.modelTitle,partial:payload.partial,sourceCountSummary:payload.japanMarketCount,
  stockTotal:payload.greenMarketTotal,marketPreviewCount:marketIds.length,loadedAuctionCount:auctionIds.length,
  previewIdsSha256:hash(JSON.stringify(marketIds))};
 checkedApiEvidence(api,now);api.sourceCountSummary=safeSourceCount(api.sourceCountSummary);
 need(api.stockTotal>=rows.filter(stock).length,'stock_contradiction');
 return {api,marketIds,auctionIds};
}

export function checkedJapanMiniRelatedCountDom(observed,parsed,{now=Date.now()}={}){
 const {api,marketIds}=parsed,status=checkedApiEvidence(api,now),summary=api.sourceCountSummary;
 const total=summary.total+api.stockTotal,expectedLabel=numberText(total);
 const identityPredicates={path:observed?.path===JAPAN_MINI_RELATED_COUNT_PATH,
  offerId:observed?.offerId===JAPAN_MINI_RELATED_COUNT_OFFER_ID,singleOfferMain:observed?.offerMainCount===1,
  title:observed?.title==='MINI',singleTitle:observed?.titleCount===1,
  breadcrumbLabel:observed?.breadcrumb?.label==='MINI',breadcrumbHref:observed?.breadcrumb?.href===BRAND_HREF,
  breadcrumbText:normalize(observed?.breadcrumb?.text).replace(/\s*\/\s*/g,' / ')==='Япония / MINI'};
 if(!Object.values(identityPredicates).every(Boolean)){
  const error=Error('japan_mini_live_mini_dom');error.identityPredicates=identityPredicates;throw error;
 }
 need(observed.countLabelCount===1&&normalize(observed.countLabel)===expectedLabel
  &&observed.marketLabel==='Япония'&&normalize(observed.heading).replace(/\s/g,'')==='Япония'+String(total)&&observed.exactCount===null
  &&observed.exactCountMarkers===0&&observed.status===status
  &&observed.sourceTotal===String(summary.total)&&observed.stockTotal===String(api.stockTotal)
  &&observed.proofKind==='japan-source-count'&&observed.requestedQueryHash===summary.sourceCountProof.requestedQueryHash
  &&observed.observedAt===summary.observedAt&&observed.loadedAuctionCount===String(api.loadedAuctionCount)
  &&observed.stockAllHref===ALL_HREF&&JSON.stringify(observed.marketIds)===JSON.stringify(marketIds),'count_dom');
 return {countLabel:normalize(observed.countLabel),displayTotal:total,status,exactCount:null,
  sourceTotal:summary.total,stockTotal:api.stockTotal,proofKind:'japan-source-count',
  requestedQueryHash:summary.sourceCountProof.requestedQueryHash,observedAt:summary.observedAt,
  loadedAuctionCount:api.loadedAuctionCount,marketPreviewCount:marketIds.length,stockAllHref:ALL_HREF,
  numericOnly:true,previewMatchesApi:true,previewIdsSha256:hash(JSON.stringify(observed.marketIds))};
}

/** Shared JS/Python acceptance contract. Importing this module performs no IO. */
export function japanMiniRelatedCountLiveAcceptancePassed(report){
 try{
  need(keys(report,rootKeys)&&report.version===1&&report.kind===JAPAN_MINI_RELATED_COUNT_LIVE_KIND
   &&report.codeScope===SCOPE&&report.countAcceptance==='japan-source-count-v1'&&revision(report.release)
   &&/^[a-f0-9]{32}$/.test(report.nonce||'')&&digest(report.generationManifestSha256)&&digest(report.oracleSha256)
   &&timestamp(report.checkedAt)&&report.passed===true&&report.timingPolicy===POLICY
   &&report.speedGateRequired===false&&report.speedPassed===null&&report.timingObserved===true
   &&report.readOnlyBrowserFence===true&&report.productionMutations===0&&report.directSupplierApiRequests===0
   &&report.japanPreviewCalculationRequests===0&&report.unrelatedBrowserBenchmarksExecuted===false
   &&report.relatedRequests===2&&natural(report.supplierImageRequests)&&report.pageErrors===0,'report');
  need(keys(report.blockedRequests,['mutation','external','private','unrelated','redirect'])
   &&Object.values(report.blockedRequests).every(natural),'fence');
  const checks=report.checks,now=Date.parse(report.checkedAt);
  need(keys(checks,['targetPath','recommendationScope','responseSubstitution','health','cases'])
   &&checks.targetPath===JAPAN_MINI_RELATED_COUNT_PATH&&checks.recommendationScope==='same-market-japan-only'
   &&checks.responseSubstitution===false&&Array.isArray(checks.health)&&checks.health.length===2
   &&checks.health.every((row,index)=>keys(row,['phase','status','releaseSha','calculationVersion'])
    &&row.phase===['before','after'][index]&&row.status===200&&row.releaseSha===report.release
    &&row.calculationVersion===JAPAN_MINI_RELATED_COUNT_CALCULATION)
   &&Array.isArray(checks.cases)&&checks.cases.length===2,'checks');
  for(const [index,row] of checks.cases.entries()){
   need(keys(row,caseKeys)&&keys(row.viewport,['width','height'])&&row.viewport.width===[390,1440][index]
    &&row.viewport.height===850&&row.passed===true&&row.documentStatus===200&&row.pathPreserved===true
    &&row.title==='MINI'&&keys(row.breadcrumb,['label','href'])&&row.breadcrumb.label==='MINI'
    &&row.breadcrumb.href===BRAND_HREF&&duration(row.durationMs),'case');
   need(timestamp(row.observedAt)&&Date.parse(row.observedAt)<=now
    &&(index===0||Date.parse(checks.cases[index-1].observedAt)<=Date.parse(row.observedAt)),'case_time');
   // Keep each rendered status bound to its actual observation. A first case
   // may cross the freshness boundary while the second viewport is checked.
   checkedApiEvidence(row.api,now);
   const status=checkedApiEvidence(row.api,Date.parse(row.observedAt)),summary=row.api.sourceCountSummary,total=summary.total+row.api.stockTotal,dom=row.dom;
   need(keys(dom,domKeys)&&normalize(dom.countLabel)===numberText(total)&&dom.displayTotal===total
    &&dom.status===status&&dom.exactCount===null&&dom.sourceTotal===summary.total&&dom.stockTotal===row.api.stockTotal
    &&dom.proofKind==='japan-source-count'&&dom.requestedQueryHash===JAPAN_MINI_RELATED_COUNT_QUERY_HASH
    &&dom.observedAt===summary.observedAt&&dom.loadedAuctionCount===row.api.loadedAuctionCount
    &&dom.marketPreviewCount===row.api.marketPreviewCount&&dom.stockAllHref===ALL_HREF
    &&dom.numericOnly===true&&dom.previewMatchesApi===true&&dom.previewIdsSha256===row.api.previewIdsSha256,'dom_proof');
  }
  const timings=report.timings;
  need(keys(timings,['version','unit','scope','latencyThresholdApplied','samples'])&&timings.version===1
   &&timings.unit==='ms'&&timings.scope==='japan-mini-related-count'&&timings.latencyThresholdApplied===false
   &&Array.isArray(timings.samples)&&timings.samples.length===2
   &&timings.samples.every((sample,index)=>keys(sample,['name','durationMs'])
    &&sample.name==='mini_related_'+[390,1440][index]&&sample.durationMs===checks.cases[index].durationMs),'timings');
  return true;
 }catch{return false;}
}

async function boundedJson(response,maxBytes){
 const raw=await response.body();need(raw.length>0&&raw.length<=maxBytes,'response_size');
 let data;try{data=JSON.parse(raw.toString('utf8'));}catch{need(false,'response_json');}
 return {data,bodySha256:hash(raw)};
}
async function health(context,release,phase){
 const response=await context.request.get(ORIGIN+'/api/health',{timeout:30_000,maxRedirects:0});
 try{
  const {data}=await boundedJson(response,64*1024);
  need(response.status()===200&&data?.ok===true&&data.releaseSha===release
   &&data.calculationVersion===JAPAN_MINI_RELATED_COUNT_CALCULATION,'release_changed');
  return {phase,status:200,releaseSha:data.releaseSha,calculationVersion:data.calculationVersion};
 }finally{await response.dispose();}
}

export async function installJapanMiniRelatedCountReadFence(context,report,observation){
 await context.route('**/*',async route=>{
  const request=route.request(),scope=japanMiniRelatedCountRequestScope(request.url(),request.method(),request.resourceType());
  if(['mutation','external','private','unrelated'].includes(scope)){report.blockedRequests[scope]++;await route.abort('blockedbyclient');return;}
  let response;
  try{
   let target=request.url();
   if(scope==='document'){
    need(observation.documents===0&&request.isNavigationRequest()&&request.frame()===observation.mainFrame,'document_scope');
    observation.documents++;
   }
   if(scope==='recommendations'){
    need(observation.requests===0&&request.frame()===observation.mainFrame
     &&request.frame().url()===ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH,'request_scope');
    observation.requests++;report.relatedRequests++;target=japanMiniRelatedCountRequest(target);
   }
   if(scope==='supplier_image')report.supplierImageRequests++;
   response=await route.fetch({url:target,maxRedirects:0,timeout:30_000});
   if(response.status()>=300&&response.status()<400&&response.status()!==304){
    report.blockedRequests.redirect++;
    if(scope==='document'||scope==='recommendations')observation.failure='japan_mini_live_target_redirect';
    await route.abort('blockedbyclient');return;
   }
   if(scope==='recommendations'){
    const {data,bodySha256}=await boundedJson(response,2*1024*1024);
    observation.parsed=checkedJapanMiniRelatedCountPayload(data,{status:response.status(),bodySha256});
   }
   // No status, body or header override: the application response is retained.
   await route.fulfill({response});
  }catch(error){
   // Required document/API proof remains mandatory. A decorative image outage
   // cannot become an unsolicited claim or gate about historical photo coverage.
   if(scope==='document'||scope==='recommendations')
    observation.failure=/^japan_mini_live_[a-z_]+$/.test(error?.message||'')?error.message:'japan_mini_live_network';
   await route.abort('failed').catch(()=>{});
  }finally{if(response)await response.dispose().catch(()=>{});}
 });
 report.readOnlyBrowserFence=true;
}

export async function japanMiniRelatedCountDomObservation(page){
 return page.evaluate(selector=>{
  const mains=document.querySelectorAll(selector),main=mains[0],heading=main?.querySelector('header h1');
  const breadcrumb=main?.querySelector('nav[aria-label="Хлебные крошки"]'),brand=breadcrumb?.querySelectorAll('a')[1];
  const market=main?.querySelector('[data-related-section="market"]'),meta=market?.querySelector('[data-japan-count-status]');
  const marketIds=[...(market?.querySelectorAll('article.ac-catalog-card,article.ac-catalog-list-row')||[])].map(card=>{
   const ids=[...new Set([...card.querySelectorAll('a[href]')].map(link=>/^\/cars\/offer\/([^/?#]+)(?:[/?#]|$)/.exec(link.getAttribute('href')||'')?.[1]).filter(Boolean))];
   return ids.length===1?ids[0]:null;
  });
  return {path:location.pathname+location.search+location.hash,offerId:main?.getAttribute('data-offer-id'),offerMainCount:mains.length,title:heading?.textContent?.trim(),
   titleCount:main?.querySelectorAll('header h1').length,breadcrumb:{label:brand?.textContent?.trim(),href:brand?.getAttribute('href'),text:breadcrumb?.textContent},
   heading:market?.querySelector('h2')?.textContent,marketLabel:market?.querySelector('h2 > span')?.textContent,
   countLabel:market?.querySelector('[data-japan-count-label]')?.textContent,
   countLabelCount:market?.querySelectorAll('[data-japan-count-label]').length,status:meta?.getAttribute('data-japan-count-status'),
   exactCount:market?.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')??null,
   exactCountMarkers:market?.querySelectorAll('[data-catalog-market-count]').length,
   sourceTotal:meta?.getAttribute('data-japan-source-total'),stockTotal:meta?.getAttribute('data-related-stock-total'),
   proofKind:meta?.getAttribute('data-japan-count-proof'),requestedQueryHash:meta?.getAttribute('data-japan-count-query-hash'),
   observedAt:meta?.getAttribute('data-japan-count-observed-at'),loadedAuctionCount:meta?.getAttribute('data-japan-loaded-count'),
   stockAllHref:market?.querySelector('a.ac-market-all-link')?.getAttribute('href'),marketIds};
 },OFFER_MAIN);
}

export async function runJapanMiniRelatedCountLive({oraclePath,releaseSha,nonce,outputFile,playwrightModule,chromeBin,codeScope=SCOPE}){
 const report={version:1,kind:JAPAN_MINI_RELATED_COUNT_LIVE_KIND,codeScope,countAcceptance:'japan-source-count-v1',release:releaseSha,nonce,
  generationManifestSha256:null,oracleSha256:null,checkedAt:new Date().toISOString(),passed:false,timingPolicy:POLICY,
  speedGateRequired:false,speedPassed:null,timingObserved:false,timings:{version:1,unit:'ms',scope:'japan-mini-related-count',latencyThresholdApplied:false,samples:[]},
  readOnlyBrowserFence:false,productionMutations:0,directSupplierApiRequests:0,japanPreviewCalculationRequests:0,
  unrelatedBrowserBenchmarksExecuted:false,blockedRequests:{mutation:0,external:0,private:0,unrelated:0,redirect:0},
  relatedRequests:0,supplierImageRequests:0,pageErrors:0,
  checks:{targetPath:JAPAN_MINI_RELATED_COUNT_PATH,recommendationScope:'same-market-japan-only',responseSubstitution:false,health:[],cases:[]}};
 let browser,context,stage='preconditions';
 try{
  need(codeScope===SCOPE&&typeof outputFile==='string'&&path.isAbsolute(outputFile),'arguments');
  const stat=await fs.lstat(oraclePath);need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=2*1024*1024,'oracle_file');
  const raw=await fs.readFile(oraclePath),binding=japanMiniRelatedCountReleaseBinding(JSON.parse(raw),releaseSha,nonce);
  Object.assign(report,binding,{oracleSha256:hash(raw)});
  const {chromium}=await import(playwrightModule||'playwright');
  browser=await chromium.launch({headless:true,executablePath:chromeBin,args:['--no-sandbox']});
  for(const width of [390,1440]){
   stage='mini_related_'+width;const began=Date.now(),observation={documents:0,requests:0,parsed:null,failure:null,mainFrame:null};
   context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'ru-RU'});
   await installJapanMiniRelatedCountReadFence(context,report,observation);
   if(width===390)report.checks.health.push(await health(context,releaseSha,'before'));
   const page=await context.newPage();observation.mainFrame=page.mainFrame();page.on('pageerror',()=>report.pageErrors++);
   const document=await page.goto(ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH,{waitUntil:'domcontentloaded',timeout:90_000});
   need(document?.status()===200&&page.url()===ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH,'document');
   await page.locator(OFFER_MAIN+' header h1').waitFor({state:'visible',timeout:30_000});
   await page.locator(OFFER_MAIN+' [data-deferred-recommendations="related"]').scrollIntoViewIfNeeded({timeout:30_000});
   await page.locator(OFFER_MAIN+' [data-related-section="market"] [data-japan-count-label]').waitFor({state:'visible',timeout:30_000});
   need(observation.parsed&&observation.requests===1&&!observation.failure,'recommendations_absent');
   const observed=await japanMiniRelatedCountDomObservation(page),observedAt=new Date().toISOString();
   const dom=checkedJapanMiniRelatedCountDom(observed,observation.parsed,{now:Date.parse(observedAt)});
   const durationMs=Date.now()-began;
   report.checks.cases.push({viewport:{width,height:850},passed:true,documentStatus:200,pathPreserved:true,title:observed.title,
    breadcrumb:{label:observed.breadcrumb.label,href:observed.breadcrumb.href},api:observation.parsed.api,dom,observedAt,durationMs});
   report.timings.samples.push({name:'mini_related_'+width,durationMs});
   if(width===1440)report.checks.health.push(await health(context,releaseSha,'after'));
   await context.close();context=null;
  }
  report.checkedAt=new Date().toISOString();report.timingObserved=report.timings.samples.length===2;report.passed=true;
  need(japanMiniRelatedCountLiveAcceptancePassed(report),'final_proof');
 }catch(error){
  report.passed=false;report.checkedAt=new Date().toISOString();
  report.error={stage,code:/^japan_mini_live_[a-z_]+$/.test(error?.message||'')?error.message:'japan_mini_live_check_failed',timeout:error?.name==='TimeoutError'};
  if(report.error.code==='japan_mini_live_mini_dom'&&keys(error.identityPredicates,identityKeys)
   &&Object.values(error.identityPredicates).every(value=>typeof value==='boolean'))
   report.error.identityPredicates={...error.identityPredicates};
 }finally{
  if(context)await context.close().catch(()=>{});if(browser)await browser.close().catch(()=>{});
  const output=JSON.stringify(report);need(Buffer.byteLength(output)<=64*1024,'report_size');
  await fs.writeFile(outputFile,output,{flag:'wx',mode:0o600});
 }
 return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===2,'arguments');
  const report=await runJapanMiniRelatedCountLive({oraclePath:process.env.ORACLE_PATH,releaseSha:process.env.EXPECTED_RELEASE_SHA,
   nonce:process.env.VERIFICATION_NONCE,outputFile:path.resolve(process.env.OUTPUT||path.join(ROOT,'catalog-next-japan-browser-report.json')),
   playwrightModule:process.env.PLAYWRIGHT_MODULE,chromeBin:process.env.CHROME_BIN,codeScope:process.env.CATALOG_CODE_SCOPE||SCOPE});
  console.log('JAPAN_BROWSER '+JSON.stringify(report));if(!report.passed)process.exitCode=1;
 }catch{console.error('japan_mini_live_report_failed');process.exitCode=1;}
}
