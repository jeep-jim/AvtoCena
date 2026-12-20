import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {JAPAN_SHARED_LINKS_CITY as CITY,JAPAN_SHARED_LINKS_LEGACY_URL as LEGACY_URL,
 JAPAN_SHARED_LINKS_CANONICAL_URL as CANONICAL_URL,JAPAN_SHARED_LINKS_MULTI_CHASSIS as MULTI_CHASSIS,
 JAPAN_SHARED_LINKS_MULTI_LEGACY_URL as MULTI_LEGACY_URL,JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL as MULTI_CANONICAL_URL,
 japanSharedLinksLiveAcceptancePassed} from './japan-shared-links-code-browser.mjs';
const ORIGIN='https://avtocena.com',MAX_BYTES=4*1024**2,GRADES=['3.5','4','4.5','5'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('japan_shared_links_live_'+code);};
const httpFailureDetails=new WeakMap();
function responseMimeCategory(response){
 try{
  const value=response.headers.get('content-type');if(typeof value!=='string'||!value.trim())return 'missing';
  const mime=value.split(';',1)[0].trim().toLowerCase();
  return mime==='application/json'?'json':['text/html','application/xhtml+xml'].includes(mime)?'html':mime.startsWith('text/')?'text':'other';
 }catch{return 'missing';}
}
const ids=value=>value.items.map(row=>row.id);
const incomplete=value=>value.partial===true||value.stale===true||value.interrupted===true||value.scanLimited===true||value.selectionIncomplete===true||value.sourceScopeComplete===false
 ||value.hasMore!==true&&(value.total===null||value.total!==value.items?.length);
// Legacy and canonical requests can straddle completion of the same async count.
// Never accept conflicting numeric counts or downgrade a known count to unknown.
export async function compareSharedCounts(read,legacy,canonical,rows,phase,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),observe=()=>{}){
 const valid=v=>v?.ok===true&&(v.total===null||Number.isSafeInteger(v.total)&&v.total>=rows)
  &&(v.countSummary==null||typeof v.countSummary==='object');
 let exact;
 for(let attempt=0;attempt<3;attempt++){
  if(attempt)await pause(attempt*1250);
  const a=await read(japanSharedLinksApiUrl(legacy,{countOnly:true}));
  const b=await read(japanSharedLinksApiUrl(canonical,{countOnly:true}));
  const summary=v=>({valid:valid(v),total:Number.isSafeInteger(v?.total)?v.total:null,incomplete:v?.countIncomplete===true});
  observe({scope:phase,attempt:attempt+1,rows,legacy:summary(a),canonical:summary(b)});
  need(valid(a)&&valid(b),phase);
  for(const value of [a,b])if(value.total!==null){
   need(exact===undefined||value.total===exact,phase);
   exact=value.total;
  }
  if(a.total===b.total&&(a.countIncomplete===true)===(b.countIncomplete===true)
    &&(exact===undefined||a.total===exact&&a.countIncomplete!==true))return b;
  need([a,b].some(v=>v.countIncomplete===true&&v.total===null),phase);
 }
 need(false,phase);
}

export function japanSharedLinksApiUrl(url,{countOnly=false,page=1,after}={}){
 const query=new URL(url).searchParams;query.set('market','japan');query.set('make','Honda');query.set('model','STEP WAGON');
 query.set('pageSize','24');query.set('page',String(page));if(countOnly)query.set('countOnly','1');if(after)query.set('after',after);
 return '/api/catalog/search?'+query;
}
export function checkedJapanSharedLinksSearch(value,{page=1,allowEmpty=false,chassisCodes=['RP7']}={}){
 need(Array.isArray(chassisCodes)&&chassisCodes.length>0&&chassisCodes.length<=2
  &&chassisCodes.every(code=>MULTI_CHASSIS.includes(code))&&new Set(chassisCodes).size===chassisCodes.length,'chassis');
 need(value?.ok===true&&value.page===page&&value.pageSize===24&&Array.isArray(value.items)
  &&typeof value.hasMore==='boolean'&&(value.nextCursor===null||typeof value.nextCursor==='string'&&value.nextCursor.length>0)
  &&(value.hasMore!==true||typeof value.nextCursor==='string'&&value.nextCursor.length>0)
  &&value.items.length<=24&&(allowEmpty||value.items.length>0)&&new Set(ids(value)).size===value.items.length
  &&(value.total===null||Number.isSafeInteger(value.total)&&value.total>=value.items.length),'search');
 need(value.items.every(row=>typeof row?.id==='string'&&/^ajes-[a-z0-9]+-[a-zA-Z0-9_-]+$/.test(row.id)
  &&row.market==='japan'&&row.make?.toUpperCase()==='HONDA'&&row.model==='STEP WAGON'
  &&chassisCodes.includes(row.chassisCode)&&GRADES.includes(row.auctionGrade)&&Number.isFinite(row.mileageKm)&&row.mileageKm>=0&&row.mileageKm<=60000
  &&Number.isFinite(row.engineCc)&&row.engineCc>0&&row.engineCc<=1500),'items');
 return value;
}
export function japanSharedLinksFilterUrlMatches(value,{page,allowLegacy=false,chassisCodes=['RP7']}={}){
 try{const url=new URL(value,ORIGIN),p=url.searchParams,route=decodeURIComponent(url.pathname).toUpperCase();
  const grade=p.get('auctionGrade'),grades=allowLegacy?grade?.replace(/%7c/gi,'|'):grade;
  const chassis=p.get('chassis'),codes=allowLegacy?chassis?.replace(/%7c/gi,'|'):chassis;
  return url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash
   &&(route==='/CARS/JAPAN/HONDA/STEP WAGON'||route==='/CARS'&&p.get('market')==='japan'&&p.get('make')?.toUpperCase()==='HONDA'&&p.get('model')==='STEP WAGON')
   &&same(codes?.split('|').sort(),[...chassisCodes].sort())&&p.get('city')===CITY&&p.get('mileageTo')==='60000'&&p.get('engineTo')==='1500'
   &&p.get('sort')==='totalRub'&&same(grades?.split('|').sort(),GRADES)
   &&(page===undefined||(p.get('page')||'1')===String(page));
 }catch{return false;}
}
const validExpectedCity=value=>typeof value==='string'&&value.length>0&&value.trim()===value;
export function checkedJapanSharedLinksCardHref(href,expectedId,{expectedCity=CITY}={}){
 need(validExpectedCity(expectedCity),'city');
 need(typeof href==='string'&&href.length>0&&href.trim()===href,'card_href');
 let url;try{url=new URL(href,ORIGIN);}catch{need(false,'card_href');}
 need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'card_href');
 const match=url.pathname.match(/^\/cars\/offer\/([^/]+)(?:\/[^/]+)?$/);
 let id;try{id=match&&decodeURIComponent(match[1]);}catch{need(false,'card_identity');}
 need(typeof expectedId==='string'&&/^ajes-[a-z0-9]+-[a-zA-Z0-9_-]+$/.test(expectedId)&&id===expectedId,'card_identity');
 const cities=url.searchParams.getAll('city');
 need(cities.length===0||cities.length===1&&cities[0]===expectedCity,'city');
 return id;
}
export function japanSharedLinksStoredCityMatches(value,{expectedCity=CITY}={}){
 try{
  if(!validExpectedCity(expectedCity)||value?.storedCity!==expectedCity||typeof value.cookie!=='string')return false;
  const cookies=value.cookie.split(';').map(part=>part.trim()).filter(part=>part.startsWith('avtocena_city='));
  return cookies.length===1&&decodeURIComponent(cookies[0].slice('avtocena_city='.length))===expectedCity;
 }catch{return false;}
}
export async function waitForJapanSharedLinksCityAdoption(page,{timeoutMs=10000,now=Date.now,expectedCity=CITY}={}){
 need(validExpectedCity(expectedCity),'city_persistence');
 need(Number.isFinite(timeoutMs)&&timeoutMs>0&&timeoutMs<=10000,'city_persistence');
 const until=now()+timeoutMs;
 for(;;){
  const state=await page.evaluate(()=>{
   try{return {storedCity:localStorage.getItem('avtocena_city'),cookie:document.cookie};}
   catch{return {storedCity:null,cookie:''};}
  });
  if(japanSharedLinksStoredCityMatches(state,{expectedCity}))return;
  const remaining=until-now();need(remaining>0,'city_persistence');
  await page.waitForTimeout(Math.min(100,remaining));
 }
}
// Playwright also runs init scripts in the initial opaque about:blank page.
// Only the catalog origin owns this preference; storage failures there remain errors.
export function initializeJapanSharedLinksTheme(){
 if(globalThis.location?.origin==='https://avtocena.com')globalThis.localStorage.setItem('avtocena_theme','light');
}
export function japanSharedLinksFailureDiagnostic(error,{phase,viewport,budgetExceeded=false}){
 const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;
 const errorCode=budgetExceeded?'japan_shared_links_live_budget':
  typeof message==='string'&&/^japan_shared_links_live_[a-z_]+$/.test(message)?message:'japan_shared_links_live_operation_failed';
 // Only the actual HTTP check can attach these bounded transport facts. Never
 // copy arbitrary error properties, response bodies, raw MIME values or URLs.
 return {phase,viewport,errorCode,...(errorCode==='japan_shared_links_live_http'?httpFailureDetails.get(error):undefined)};
}
// Routing disables the browser HTTP cache. Observe each loaded document at
// both widths before the next real navigation, preserving the same request cap.
export async function observeJapanSharedLinksNavigations({page,observe,checkLightTheme,observeMultiChassis,onPosition}){
 async function position(phase,viewport){onPosition({phase,viewport});await page.setViewportSize({width:viewport,height:1000});}
 async function both(phase,check){for(const width of [390,1280]){await position(phase,width);await check(width);}}
 await position('first_page_browser',390);
 // Explicit page=1 creates a distinct history entry despite legacy redirects.
 const firstPageResponse=await page.goto(CANONICAL_URL+'&page=1',{waitUntil:'domcontentloaded'});
 need(firstPageResponse?.status()===200,'catalog_http');await both('first_page_browser',()=>observe('explicit_first_page'));
 const previousUrl=page.url();need(new URL(previousUrl).searchParams.get('page')==='1','pagination_query');
 await position('legacy_browser',390);const legacyResponse=await page.goto(LEGACY_URL,{waitUntil:'domcontentloaded'});
 need(legacyResponse?.status()===200&&page.url()!==previousUrl,'catalog_http');await both('legacy_browser',()=>observe('legacy'));
 await position('back',390);await page.goBack({waitUntil:'domcontentloaded'});need(page.url()===previousUrl,'back');
 await both('back',()=>observe('back'));
 // This document really starts and hydrates at desktop width before resizing.
 await position('canonical_browser',1280);const canonicalResponse=await page.goto(CANONICAL_URL,{waitUntil:'domcontentloaded'});
 need(canonicalResponse?.status()===200,'catalog_http');
 await page.waitForFunction(()=>document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false);
 await both('canonical_browser',async width=>{
  await observe('canonical');onPosition({phase:'light_theme',viewport:width});await checkLightTheme(width);
 });
 await position('multi_chassis_browser',390);const multiResponse=await page.goto(MULTI_LEGACY_URL,{waitUntil:'domcontentloaded'});
 need(multiResponse?.status()===200&&japanSharedLinksFilterUrlMatches(page.url(),{page:1,chassisCodes:MULTI_CHASSIS}),'multi_catalog_http');
 await both('multi_chassis_browser',observeMultiChassis);
}
/** Public GET/HEAD observations only. No supplier URL, authenticated session,
 * production mutation, or inventory refresh is available to this runner. */
export async function runJapanSharedLinksLive({environment=process.env,fetcher=globalThis.fetch}={}){
 const started=Date.now(),deadline=started+180000,runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
 need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
 const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
 const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
 const report={version:1,kind:'japan-shared-links-live-v1',release:runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,
  oracleSha256:hash(oracleRaw),legacyUrl:LEGACY_URL,canonicalUrl:CANONICAL_URL,city:CITY,grades:GRADES,viewports:[390,1280],passed:false,
  legacyApiPassed:false,canonicalApiPassed:false,equalResultsPassed:false,countSemanticsPassed:false,cardsPassed:false,
  filterStatePassed:false,cityPassed:false,paginationQueryPassed:false,backNavigationPassed:false,lightThemePassed:false,readOnlyBrowserFence:false,
  multiChassisPassed:false,multiChassis:{chassisCodes:MULTI_CHASSIS,legacyUrl:MULTI_LEGACY_URL,canonicalUrl:MULTI_CANONICAL_URL,
   legacyApiPassed:false,canonicalApiPassed:false,equalResultsPassed:false,countSemanticsPassed:false,cardsPassed:false,
   filterStatePassed:false,cityPassed:false,paginationQueryPassed:false,firstPageRows:0,firstPageIdsSha256:null,
   sourceState:null,countCase:null,total:null,browserObservations:[]},
  sourceState:null,paginationCase:null,nextPagePassed:null,firstPageRows:0,firstPageIdsSha256:null,secondPageRows:null,secondPageIdsSha256:null,
  productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,browserObservations:[],elapsedMs:0,checkedAt:new Date().toISOString()};
 const countPairs=[];
 let browser,budgetExceeded=false,phase='initial',viewport=null;
 const timer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},180000);timer.unref();
 const admit=()=>need(!budgetExceeded&&Date.now()<deadline&&report.apiRequests<40&&report.siteRequests<320,'budget');
 async function json(relative){admit();const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
  report.apiRequests++;report.siteRequests++;
  const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
  const status=response.status;
  if(!(status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))){
   const error=Error('japan_shared_links_live_http');
   httpFailureDetails.set(error,{httpStatus:Number.isInteger(status)&&status>=100&&status<=599?status:null,
    mimeCategory:responseMimeCategory(response),requestOrdinal:report.apiRequests});
   throw error;
  }
  const chunks=[];let size=0;for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
  return JSON.parse(Buffer.concat(chunks,size));
 }
 const health=async()=>{const value=await json('/api/health');need(value.ok===true&&value.releaseSha===runtimeSha
  &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');};
 try{
  phase='health';await health();phase='legacy_api';const legacy=checkedJapanSharedLinksSearch(await json(japanSharedLinksApiUrl(LEGACY_URL)));report.legacyApiPassed=true;
  phase='canonical_api';const canonical=checkedJapanSharedLinksSearch(await json(japanSharedLinksApiUrl(CANONICAL_URL)));report.canonicalApiPassed=true;
  need(same(ids(legacy),ids(canonical))&&legacy.total===canonical.total,'equivalent');report.equalResultsPassed=true;
  report.firstPageRows=canonical.items.length;report.firstPageIdsSha256=hash(JSON.stringify(ids(canonical)));
  report.sourceState=incomplete(canonical)?'source_incomplete':'complete';
  phase='count';const countCanonical=await compareSharedCounts(json,LEGACY_URL,CANONICAL_URL,canonical.items.length,phase,undefined,pair=>countPairs.push(pair));
  report.countSemanticsPassed=true;report.countCase=countCanonical.total===null?'unknown_preserved':'same_numeric_total';
  if(canonical.hasMore===true){
   phase='next_api';need(typeof canonical.nextCursor==='string'&&canonical.nextCursor.length>0,'pagination');
   const second=checkedJapanSharedLinksSearch(await json(japanSharedLinksApiUrl(CANONICAL_URL,{page:2,after:canonical.nextCursor})),{page:2});
   need(ids(second).every(id=>!ids(canonical).includes(id)),'pagination');report.paginationCase='next_page';report.nextPagePassed=true;
   report.secondPageRows=second.items.length;report.secondPageIdsSha256=hash(JSON.stringify(ids(second)));
  }else if(incomplete(canonical)){report.paginationCase='source_incomplete';}
  else{report.paginationCase='complete_single_page';report.secondPageRows=0;}
  phase='multi_legacy_api';const multiLegacy=checkedJapanSharedLinksSearch(await json(japanSharedLinksApiUrl(MULTI_LEGACY_URL)),{chassisCodes:MULTI_CHASSIS});
  report.multiChassis.legacyApiPassed=true;
  phase='multi_canonical_api';const multiCanonical=checkedJapanSharedLinksSearch(await json(japanSharedLinksApiUrl(MULTI_CANONICAL_URL)),{chassisCodes:MULTI_CHASSIS});
  report.multiChassis.canonicalApiPassed=true;
  need(same(ids(multiLegacy),ids(multiCanonical))&&multiLegacy.total===multiCanonical.total,'multi_equivalent');report.multiChassis.equalResultsPassed=true;
  report.multiChassis.firstPageRows=multiCanonical.items.length;report.multiChassis.firstPageIdsSha256=hash(JSON.stringify(ids(multiCanonical)));
  phase='multi_count';const multiCountCanonical=await compareSharedCounts(json,MULTI_LEGACY_URL,MULTI_CANONICAL_URL,multiCanonical.items.length,phase,undefined,pair=>countPairs.push(pair));
  report.multiChassis.total=multiCountCanonical.total;report.multiChassis.countSemanticsPassed=true;
  report.multiChassis.countCase=multiCountCanonical.total===null?'unknown_preserved':'same_numeric_total';
  report.multiChassis.sourceState=incomplete(multiCanonical)||multiCountCanonical.countIncomplete===true||multiCountCanonical.total===null?'source_incomplete':'complete';
  phase='browser';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright'),{chromium}=playwright.chromium?playwright:playwright.default;
  browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block',colorScheme:'light'});
  await context.addInitScript(initializeJapanSharedLinksTheme);
  await context.route('**/*',async route=>{const request=route.request(),url=new URL(request.url()),api=url.pathname.startsWith('/api/');
   const permittedApi=['/api/catalog/search','/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors','/api/catalog/source-models','/api/catalog/source-chassis'].includes(url.pathname)
    &&url.searchParams.get('market')==='japan';
   if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'||api&&!permittedApi){await route.abort('blockedbyclient');return;}
   if(Date.now()>=deadline||report.siteRequests>=320||api&&report.apiRequests>=40){budgetExceeded=true;await route.abort('blockedbyclient');return;}
   report.siteRequests++;if(api)report.apiRequests++;await route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);let pageErrors=0;page.on('pageerror',()=>pageErrors++);
  async function observe(label,{expected=canonical,chassisCodes=['RP7']}={}){
   need(japanSharedLinksFilterUrlMatches(page.url(),{page:1,allowLegacy:true,chassisCodes}),'catalog_url');
   await page.waitForFunction(()=>document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false);
   const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();await list.waitFor({state:'visible'});
   const rows=await list.locator('article.ac-catalog-card').evaluateAll(nodes=>nodes.map(node=>node.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
   need(rows.length===expected.items.length&&Number(await list.getAttribute('data-catalog-loaded-count'))===rows.length,'cards');
   // Ordinary Japan cards have bare detail URLs. Their delivery city survives
   // navigation through adoptJapanCatalogCity's cookie and localStorage pair.
   const observedIds=rows.map((href,index)=>checkedJapanSharedLinksCardHref(href,expected.items[index].id));
   need(same(observedIds,ids(expected)),'cards');
   need(Date.now()<deadline,'budget');
   await waitForJapanSharedLinksCityAdoption(page,{timeoutMs:Math.min(10000,deadline-Date.now())});
   if(viewport===390)await page.locator('button[aria-label="Открыть фильтры"]').first().click();
   const filterForm=page.locator(viewport===390?'form.ac-mobile-filter-sheet':'form.ac-catalog-filter-panel');
   await filterForm.waitFor({state:'visible'});
   const values=await filterForm.evaluate(form=>Object.fromEntries(new FormData(form)));
   need(values.market==='japan'&&values.make?.toUpperCase()==='HONDA'&&values.model==='STEP WAGON'
    &&same(values.chassis?.split('|').sort(),[...chassisCodes].sort())&&same(values.auctionGrade?.split('|').sort(),GRADES)&&values.mileageTo==='60000'&&values.engineTo==='1500','filter_state');
   const cityControl=filterForm.locator('.ac-catalog-city-filter button').first();await cityControl.waitFor({state:'visible'});
   need(await cityControl.getAttribute('aria-label')==='Выбрать город. Сейчас: '+CITY&&(await cityControl.innerText()).trim()===CITY,'city_control');
   if(viewport===390)await filterForm.locator('button[data-ac-mobile-close]').first().click();
   const count=page.locator('[data-japan-count-status]').first();await count.waitFor({state:'attached'});
   need(['exact','stale','bounded','source','partial','pending'].includes(await count.getAttribute('data-japan-count-status'))
    &&Number(await count.getAttribute('data-japan-loaded-count'))===rows.length,'count_ui');
   const more=page.locator('a.ac-catalog-more[href]');
   if(expected.hasMore===true)need(await more.count()>0,'pagination_missing');
   for(const href of await more.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))))need(japanSharedLinksFilterUrlMatches(href,{page:2,chassisCodes}),'pagination_query');
   need(pageErrors===0&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page');
   const observation={label,width:viewport,rows:rows.length,idsSha256:hash(JSON.stringify(observedIds)),countStatus:await count.getAttribute('data-japan-count-status')};
   report.browserObservations.push(observation);return observation;
  }
  async function checkLightTheme(width){
   if(width===390){const button=page.locator('button[aria-label="Открыть фильтры"]').first();await button.waitFor({state:'visible'});await button.click();}
   const form=page.locator(width===390?'form.ac-mobile-filter-sheet':'form.ac-catalog-filter-panel');
   // Opening the mobile sheet and restoring the city are asynchronous.
   // Require two stable, readable samples after the form is actually visible.
   await form.waitFor({state:'visible',timeout:Math.max(1,Math.min(5000,deadline-Date.now()))});
   const settleBy=Math.min(deadline,Date.now()+4000);
   let stable=0,contrast;
   do {
    contrast=await form.evaluate(form=>{
    const rgba=text=>{const srgb=text.match(/^color\(srgb\s+([^)]+)\)$/),match=srgb||text.match(/^rgba?\(([^)]+)\)$/);
     if(!match)throw Error('japan_shared_links_live_contrast_color');
     const values=match[1].trim().split(/[\s,/]+/).map(Number),scale=srgb?255:1;
     if(values.length<3||values.length>4||!values.every(Number.isFinite))throw Error('japan_shared_links_live_contrast_color');
     return [values[0]*scale,values[1]*scale,values[2]*scale,values[3]??1];};
    const over=(top,bottom)=>[0,1,2].map(i=>top[i]*top[3]+bottom[i]*(1-top[3])).concat(1);
    const luminance=color=>color.slice(0,3).map(value=>{value/=255;return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const controls=[['chassis','input[aria-label="Код кузова"]'],['model','input[aria-label="Модель автомобиля"]'],
     ['mileageTo','input[aria-label="Пробег: до"]'],['engineTo','input[aria-label="Объём двигателя: до"]'],
     ['auctionGrade','button[aria-label="Аукционные оценки"]'],['make','button[aria-label="Выбрать марки автомобилей"]'],
     ['market','input[name="market"] + button'],['city','.ac-catalog-city-filter button']];
    const rows=controls.map(([name,selector])=>{const control=form.querySelector(selector);if(!control)return {name,ratio:0,width:0,height:0,value:''};
     const spans=control.querySelectorAll('span.truncate'),node=control.tagName==='BUTTON'?(spans.item(spans.length-1)||control):control;
     const chain=[];for(let current=node;current;current=current.parentElement)chain.unshift(current);let bg=[255,255,255,1];
     for(const current of chain)bg=over(rgba(getComputedStyle(current).backgroundColor),bg);
     const style=getComputedStyle(node),fg=over(rgba(style.webkitTextFillColor||style.color),bg),a=luminance(fg),b=luminance(bg);
     return {name,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),width:control.getBoundingClientRect().width,
      height:control.getBoundingClientRect().height,value:control.value||node.textContent?.trim()||''};});
    return {theme:document.documentElement.dataset.theme,rows};});
    const readable=contrast.theme==='light'&&contrast.rows.length===8&&contrast.rows.every(row=>row.ratio>=4.5&&row.width>0&&row.height>0&&row.value.length>0);
    stable=readable?stable+1:0;
    if(stable===2)break;
    await page.waitForTimeout(Math.min(100,Math.max(0,settleBy-Date.now())));
   }while(Date.now()<settleBy);
   if(stable!==2)report.contrastFailure={width,light:contrast.theme==='light',fields:contrast.rows.map(row=>({
    name:row.name,readable:row.ratio>=4.5,visible:row.width>0&&row.height>0,filled:row.value.length>0}))};
   need(stable===2,'contrast');
   if(width===390)await form.locator('button[data-ac-mobile-close]').first().click();
  }
  async function observeMultiChassis(width){
   const multiObservation=await observe('multi_chassis',{expected:multiCanonical,chassisCodes:MULTI_CHASSIS});
   if(width===390)await page.locator('button[aria-label="Открыть фильтры"]').first().click();
   const multiForm=page.locator(width===390?'form.ac-mobile-filter-sheet':'form.ac-catalog-filter-panel');
   const multiInput=multiForm.locator('input[aria-label="Код кузова"]');await multiInput.waitFor({state:'visible'});
   multiObservation.displayValue=await multiInput.inputValue();need(multiObservation.displayValue==='RP6, RP7'&&pageErrors===0,'multi_visible_filter');
   if(width===390)await multiForm.locator('button[data-ac-mobile-close]').first().click();
   report.multiChassis.browserObservations.push(multiObservation);
  }
  await observeJapanSharedLinksNavigations({page,observe,checkLightTheme,observeMultiChassis,
   onPosition:position=>{phase=position.phase;viewport=position.viewport;}});
  await context.close();phase='final_health';await health();need(!budgetExceeded,'budget');
  for(const key of ['cardsPassed','filterStatePassed','cityPassed','paginationQueryPassed','backNavigationPassed','lightThemePassed','readOnlyBrowserFence'])report[key]=true;
  for(const key of ['cardsPassed','filterStatePassed','cityPassed','paginationQueryPassed'])report.multiChassis[key]=true;
  report.multiChassisPassed=true;
  report.passed=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  need(japanSharedLinksLiveAcceptancePassed(report,{runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report');return report;
 }catch(error){if(countPairs.length)report.countPairs=countPairs;
  report.failureDiagnostic=japanSharedLinksFailureDiagnostic(error,{phase,viewport,budgetExceeded});throw error;
 }finally{clearTimeout(timer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await runJapanSharedLinksLive();}catch{process.exitCode=1;}}
