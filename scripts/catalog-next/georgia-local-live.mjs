import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {GEORGIA_LOCAL_CODE_SCOPE,GEORGIA_LOCAL_TIMING_POLICY,checkedGeorgiaLocalTarget} from './georgia-local-code-scope.mjs';
import {georgiaLocalLiveAcceptancePassed} from './georgia-local-code-browser.mjs';
const ORIGIN='https://avtocena.com',CITY='Красноярск',MAX_BYTES=4*1024**2;
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const priceText=value=>typeof value==='string'?value.replace(/\s/gu,''):null;
const positiveMoney=value=>Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER;
const SOURCES=Object.freeze(['autopapa_georgia_open','myauto_georgia_list']);
const ERROR_CODES=new Set(['binding','oracle_size','oracle','search','items','generation_headers','budget','origin','http','response_size','health','warm','pagination','filter','detail_url','detail_identity','same_city_price','catalog_ui','catalog_count','catalog_cut','back','overflow','page_error','report_binding'].map(code=>'georgia_local_live_'+code));

export function georgiaLiveSavedRub(row,city=CITY){
 const saved=row?.preparedGeorgiaCityPrices;
 if(saved?.version!==1||saved.generationId!==row?.preparedGeorgiaSelection?.generationId)return null;
 const value=city?saved.values?.[city]:saved.baseRub;
 return Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER?value:null;
}
export function georgiaLiveDetailPriceMatches(savedRub,dataAttribute,displayedPrice){
 return positiveMoney(savedRub)&&dataAttribute===String(savedRub)
  &&priceText(displayedPrice)===priceText(Math.round(savedRub).toLocaleString('ru-RU')+'₽');
}
export function georgiaLiveSourceId(row){
 if(typeof row?.sourceOfferId!=='string'||!/^\d+$/.test(row.sourceOfferId)||!/^[a-f0-9]{24}$/.test(row.id??''))return null;
 const matches=SOURCES.filter(sourceId=>row.id===hash(sourceId+':'+row.sourceOfferId).slice(0,24));
 return matches.length===1&&(!Object.hasOwn(row,'sourceId')||row.sourceId===matches[0])?matches[0]:null;
}
/** Null city totals permit only the retained seller quote or an explicit unknown.
 * The main price element and its RUB attribute must agree with the same API row;
 * a seller label elsewhere in the page is never price evidence. */
export function georgiaLiveUnpricedDetailMatches(row,dataAttribute,displayedPrice,panelText){
 if(georgiaLiveSavedRub(row)!==null)return false;
 const sourcePrice=Number(row?.sourcePrice),currency=row?.sourceCurrency,rate=row?.calculationSnapshot?.currencyRate;
 const sourceValid=positiveMoney(sourcePrice)&&typeof currency==='string'&&/^[A-Z]{3}$/.test(currency);
 const seller=sourceValid&&row.catalogPricingMode==='seller'&&row.calculationStatus==='needs_data'
  &&!(Number(row.totalRub)>0)&&positiveMoney(row.sellerPriceRub)&&['cbr','cbr_live'].includes(rate?.rateSource)
  &&rate.currency===currency&&Number(rate.sourcePrice)===sourcePrice&&positiveMoney(rate.effectiveRate)
  &&Math.round(sourcePrice*rate.effectiveRate)===row.sellerPriceRub;
 const sellerLabel=typeof panelText==='string'&&/Цена продавца/.test(panelText)&&/Без доставки\s+и платежей/.test(panelText);
 if(seller)return sellerLabel&&georgiaLiveDetailPriceMatches(row.sellerPriceRub,dataAttribute,displayedPrice);
 const selection=row?.modificationSelection;
 const sourceOnly=sourceValid&&row.recoveryQualification?.status==='selection_required'
  &&selection?.version===1&&selection.status==='selection_required'
  &&selection.binding===JSON.stringify([row.id,row.market,row.make,row.model,row.year,row.sourcePrice,row.sourceCurrency])
  &&Array.isArray(selection.options)&&selection.options.length>0&&selection.options.length<=40;
 if(sourceOnly)return dataAttribute===null&&sellerLabel
  &&priceText(displayedPrice)===priceText(sourcePrice.toLocaleString('ru-RU')+currency);
 return dataAttribute===null&&priceText(displayedPrice)==='Ценапозапросу';
}
export function checkedGeorgiaLiveSearch(value,target,{allowEmpty=false,city=CITY}={}){
 const meta=value?.preparedGeorgia;
 need(value?.ok===true&&value.generationId===target.generationId&&meta?.generationId===target.generationId
  &&meta?.manifestSha256===target.manifestSha256&&typeof meta.sourceObservedAt==='string'&&Number.isFinite(Date.parse(meta.sourceObservedAt))
  &&Number.isFinite(Date.parse(meta.pricingAsOf))&&Number.isSafeInteger(value.total)&&value.total>=0
  &&Number.isSafeInteger(value.page)&&value.page>=1&&Number.isSafeInteger(value.pageSize)&&value.pageSize>=1&&value.pageSize<=48
  &&Array.isArray(value.items)&&value.items.length<=value.pageSize&&(allowEmpty||value.total===0||value.items.length>0)
  &&(value.total!==0||value.items.length===0)&&new Set(value.items.map(row=>row.id)).size===value.items.length
  &&!['partial','stale','interrupted','countIncomplete'].some(key=>value[key]===true),'search');
 need(value.items.every(row=>row?.market==='georgia'&&georgiaLiveSourceId(row)!==null&&row.offerType==='fixed'
  &&Number.isSafeInteger(row.year)&&row.year>=2015
  &&row.preparedGeorgiaSelection?.version===1&&row.preparedGeorgiaSelection.generationId===target.generationId&&row.preparedGeorgiaSelection.city===city
  &&row.preparedGeorgiaCityPrices?.generationId===target.generationId&&Object.hasOwn(row.preparedGeorgiaCityPrices.values||{},city)
  &&(row.preparedGeorgiaCityPrices.values[city]===null||georgiaLiveSavedRub(row,city)!==null)),'items');
 return value;
}
export function georgiaLiveDetailPathMatches(pathname,id){
 if(!/^[a-f0-9]{24}$/.test(id||''))return false;const base='/cars/offer/'+id;
 return pathname===base||pathname.startsWith(base+'/')&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname.slice(base.length+1))&&pathname.length<=base.length+161;
}
export function georgiaLiveDetailUrlMatches(value,id,target,{allowRsc=false}={}){
 try{
  const url=value instanceof URL?value:new URL(value,ORIGIN),keys=[...url.searchParams.keys()];
  return url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&georgiaLiveDetailPathMatches(url.pathname,id)
   &&url.searchParams.get('market')==='georgia'&&url.searchParams.get('city')===CITY
   &&url.searchParams.get('preparedCut')===target.generationId
   &&new Set(keys).size===keys.length&&keys.every(key=>['market','city','preparedCut'].includes(key)||allowRsc&&key==='_rsc')
   &&(!url.searchParams.has('_rsc')||url.searchParams.get('_rsc').length>0&&url.searchParams.get('_rsc').length<=128);
 }catch{return false;}
}
export function selectGeorgiaLiveDetail(items){
 return items.find(row=>georgiaLiveSavedRub(row)!==null)||items[0]||null;
}
/** Bounded GET/HEAD acceptance of the exact installed generation. This file
 * never collects inventory, authenticates, writes production, or calls a source.
 * Screens are observed at both widths; elapsed time is recorded without a speed gate. */
export async function runGeorgiaLocalLive({environment=process.env,fetcher=globalThis.fetch}={}){
 const started=Date.now(),deadline=started+240000,runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
 need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
 const target=checkedGeorgiaLocalTarget({generationId:environment.GEORGIA_GENERATION_ID,manifestSha256:environment.GEORGIA_MANIFEST_SHA256});
 const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
 const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
 const report={version:1,kind:'georgia-local-browser-v1',codeScope:GEORGIA_LOCAL_CODE_SCOPE,release:runtimeSha,nonce,
  generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),georgiaTarget:target,
  timingPolicy:GEORGIA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:false,
  passed:false,catalogPassed:false,filterPassed:false,paginationPassed:false,sameCityDetailPassed:false,
  identityPassed:false,readOnlyBrowserFence:false,generationPinnedPassed:false,backNavigationPassed:false,
  emptyComplete:false,detailCase:null,productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,
  detailNavigation:null,detailClickAttempts:0,detailHttpResponses:0,detailHttpFailures:0,catalogPage:null,
  browserRequests:{document:0,script:0,stylesheet:0,fetch:0,xhr:0,other:0},
  elapsedMs:0,checkedAt:new Date().toISOString()};
 let browser,budgetExceeded=false,phase='initial',viewport=null;
 const totalTimer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},240000);totalTimer.unref();
 const admit=()=>need(Date.now()<deadline&&report.apiRequests<32&&report.siteRequests<256,'budget');
 async function json(relative,{georgia=true}={}){
  admit();report.apiRequests++;report.siteRequests++;
  const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
  const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
  need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
  if(georgia)need(response.headers.get('x-avtocena-georgia-generation')===target.generationId&&response.headers.get('x-avtocena-georgia-manifest')===target.manifestSha256,'generation_headers');
  const chunks=[];let size=0;for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
  return JSON.parse(Buffer.concat(chunks,size));
 }
 const health=async()=>{const value=await json('/api/health',{georgia:false});need(value.ok===true&&value.releaseSha===runtimeSha
  &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');};
 const query=new URLSearchParams({market:'georgia',city:CITY,pageSize:'24',page:'1',preparedCut:target.generationId});
 try{
  phase='health';await health();phase='search_first';const first=checkedGeorgiaLiveSearch(await json('/api/catalog/georgia?'+query),target);
  if(environment.GEORGIA_EXPECTED_ROWS!==undefined)need(/^\d+$/.test(environment.GEORGIA_EXPECTED_ROWS)&&first.total===Number(environment.GEORGIA_EXPECTED_ROWS),'search');
  report.emptyComplete=first.total===0;
  phase='search_warm';const warm=checkedGeorgiaLiveSearch(await json('/api/catalog/georgia?'+query),target);
  need(first.total===warm.total&&same(first.items.map(row=>[row.id,georgiaLiveSavedRub(row)]),warm.items.map(row=>[row.id,georgiaLiveSavedRub(row)])),'warm');
  query.set('page','2');phase='search_page2';const second=checkedGeorgiaLiveSearch(await json('/api/catalog/georgia?'+query),target,{allowEmpty:true});
  need(second.total===first.total&&second.page===2&&second.items.length===Math.min(24,Math.max(0,first.total-24))&&second.items.every(row=>!first.items.some(old=>old.id===row.id)),'pagination');
  report.catalogPassed=true;report.paginationPassed=true;
  const car=selectGeorgiaLiveDetail([...first.items,...second.items]);
  report.detailNavigation=car?'catalog_link':'not_applicable_complete_empty';
  const catalogPage=!car||first.items.some(row=>row.id===car.id)?1:2;report.catalogPage=catalogPage;
  const filterQuery=new URLSearchParams(query);filterQuery.set('page','1');
  if(car?.make)filterQuery.set('make',car.make);if(Number.isSafeInteger(car?.year)&&car.year>0){filterQuery.set('yearFrom',String(car.year));filterQuery.set('yearTo',String(car.year));}
  if(!car)filterQuery.set('yearTo','2015');
  phase='search_filter';const filtered=checkedGeorgiaLiveSearch(await json('/api/catalog/georgia?'+filterQuery),target,{allowEmpty:true});
  need(filtered.total<=first.total&&filtered.items.every(row=>(!filterQuery.has('make')||row.make===car.make)&&(!filterQuery.has('yearFrom')||row.year===car.year)),'filter');report.filterPassed=true;
  phase='browser_import';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright'),{chromium}=playwright.chromium?playwright:playwright.default;
  phase='browser_launch';browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const catalogQuery=new URLSearchParams({market:'georgia',city:CITY,preparedCut:target.generationId,page:String(catalogPage)});
  const catalogUrl=ORIGIN+'/cars/georgia?'+catalogQuery;
  const emptyCatalogMatches=(url,yearTo=null)=>{
   const keys=[...url.searchParams.keys()];
   return url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&url.pathname==='/cars/georgia'
    &&(!url.searchParams.has('market')||url.searchParams.get('market')==='georgia')
    &&url.searchParams.get('city')===CITY&&url.searchParams.get('preparedCut')===target.generationId
    &&(url.searchParams.get('page')||'1')==='1'
    &&(yearTo===null?!url.searchParams.has('yearTo'):url.searchParams.get('yearTo')===yearTo)
    &&new Set(keys).size===keys.length&&keys.every(key=>['market','city','preparedCut','page',...(yearTo===null?[]:['yearTo'])].includes(key));
  };
  const backMatches=url=>url.origin===ORIGIN&&url.pathname==='/cars/georgia'&&url.searchParams.get('preparedCut')===target.generationId
   &&url.searchParams.get('city')===CITY&&(url.searchParams.get('page')||'1')===String(catalogPage)
   &&(Boolean(car)||emptyCatalogMatches(url));
  viewport=390;phase='context';const context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);
  let pageErrors=0;page.on('pageerror',()=>pageErrors++);
  // Register before interaction: the actual Next Link may prefetch on focus
  // and reuse this exact immutable detail response on the second click.
  const detailResponses=new Set(),detailFailures=new Set();
  page.on('response',response=>{
    try{const url=new URL(response.url());
      if(car&&response.request().method()==='GET'&&georgiaLiveDetailUrlMatches(url,car.id,target,{allowRsc:true})){
        if(response.status()===200&&/^(?:text\/html|text\/x-component)(?:;|$)/i.test(response.headers()['content-type']||'')){
          detailResponses.add(url.pathname);report.detailHttpResponses++;
        }else{detailFailures.add(url.pathname);report.detailHttpFailures++;}
      }
    }catch{}
  });
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),api=url.pathname.startsWith('/api/');
    const georgiaApi=url.pathname==='/api/catalog/georgia'||['/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors'].includes(url.pathname)
     &&url.searchParams.get('market')==='georgia';
    if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'||api&&!georgiaApi){await route.abort('blockedbyclient');return;}
    if(Date.now()>=deadline||report.siteRequests>=256||api&&report.apiRequests>=32){budgetExceeded=true;await route.abort('blockedbyclient');return;}
    report.siteRequests++;if(api)report.apiRequests++;
    const type=request.resourceType(),bucket=Object.hasOwn(report.browserRequests,type)?type:'other';report.browserRequests[bucket]++;
    await route.continue();
  });
  async function observeCatalog(){
   const catalog=page.locator('[data-georgia-generation="'+target.generationId+'"]').first();await catalog.waitFor({state:'visible'});
   need(await catalog.getAttribute('data-georgia-manifest')===target.manifestSha256,'catalog_cut');
   need(Number(await catalog.locator('[data-catalog-result-count]').first().getAttribute('data-catalog-result-count'))===first.total,'catalog_count');
   if(!car)need(await catalog.locator('article').count()===0,'catalog_count');
  }
  async function observeEmptyFilterCommit(yearTo,code){
   const remaining=deadline-Date.now();need(!budgetExceeded&&remaining>0,'budget');
   // The unchanged filters expose the pending router transition and committed
   // server query. An empty old result alone cannot prove the new filter ran.
   try{await page.waitForFunction(({selector,yearTo})=>{
    const form=document.querySelector(selector);
    return form?.getAttribute('aria-busy')==='false'&&form.querySelector('input[name="yearTo"]')?.value===yearTo;
   },{selector:'form.ac-catalog-filter-panel',yearTo},{timeout:Math.min(20000,remaining)});}
   catch{need(false,code);}
  }
  for(const width of [390,1440]){
   viewport=width;
   if(width===390){phase='catalog_navigation';const navigation=await page.goto(catalogUrl,{waitUntil:'domcontentloaded'});need(navigation?.status()===200,'catalog_ui');}
   else{
    // Mobile Back already returned to the pinned catalog. Observe that same
    // anonymous page at desktop width, then repeat identity/count/detail/Back.
    phase='catalog_resize';await page.setViewportSize({width,height:1000});
    need(backMatches(new URL(page.url())),'catalog_cut');
   }
   await observeCatalog();
   if(car){
    phase='detail_navigation';const prefix='[data-georgia-generation="'+target.generationId+'"] article a[data-intent-prefetch="true"]';
    const linkSelector=prefix+'[href^="/cars/offer/'+car.id+'/"],'+prefix+'[href^="/cars/offer/'+car.id+'?"]';
    const link=page.locator(linkSelector).first();await link.waitFor({state:'visible'});
    const href=await link.getAttribute('href');need(typeof href==='string'&&georgiaLiveDetailUrlMatches(href,car.id,target),'detail_url');
    const detailUrl=new URL(href,ORIGIN),remaining=deadline-Date.now();need(!budgetExceeded&&remaining>0,'budget');
    // Wait for the real CatalogCard's Next Link handler. An SSR-only anchor
    // would force another full document load before its client handler exists.
    await page.waitForFunction(selector=>{const node=document.querySelector(selector);return node&&Object.keys(node)
      .some(key=>key.startsWith('__reactProps$')&&typeof node[key]?.onClick==='function');},linkSelector,{timeout:Math.min(20000,remaining)});
    report.detailClickAttempts++;await link.click();
    const detailRemaining=deadline-Date.now();need(!budgetExceeded&&detailRemaining>0,'budget');
    await page.waitForURL(url=>url.pathname===detailUrl.pathname&&georgiaLiveDetailUrlMatches(url,car.id,target),
      {waitUntil:'domcontentloaded',timeout:Math.min(20000,detailRemaining)});
    const current=new URL(page.url());need(current.pathname===detailUrl.pathname&&georgiaLiveDetailUrlMatches(current,car.id,target),'detail_url');
    const main=page.locator('main[data-offer-id="'+car.id+'"]');await main.waitFor({state:'visible'});need(await main.getAttribute('data-prepared-georgia-generation')===target.generationId&&(await main.locator('h1').innerText()).trim().length>0,'detail_identity');
    need(detailResponses.has(detailUrl.pathname)&&!detailFailures.has(detailUrl.pathname),'detail_url');
    phase='detail_price';const rub=georgiaLiveSavedRub(car),panel=main.locator('.ac-offer-price-panel'),price=panel.locator('.ac-price');
    need(await panel.count()===1&&await price.count()===1,'same_city_price');await price.waitFor({state:'visible'});
    const attribute=await main.getAttribute('data-offer-price-rub'),displayedPrice=await price.innerText();
    if(rub!==null){need(georgiaLiveDetailPriceMatches(rub,attribute,displayedPrice),'same_city_price');report.detailCase='priced';}
    else{need(georgiaLiveUnpricedDetailMatches(car,attribute,displayedPrice,await panel.innerText()),'same_city_price');report.detailCase='unpriced';}
    report.sameCityDetailPassed=true;
   }else{
    phase='empty_filter_hydration';
    const formSelector=width===390?'form[role="dialog"][aria-label="Фильтры каталога"]':'form.ac-catalog-filter-panel';
    if(width===390)await page.locator('button[aria-label="Открыть фильтры"]').first().click();
    else{
     const expand=page.locator(formSelector+' button[aria-label="Расширенные фильтры"]').first();
     if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
    }
    const inputSelector=formSelector+' input[aria-label="Год: до"]',input=page.locator(inputSelector).first();await input.waitFor({state:'visible'});
    const remaining=deadline-Date.now();need(!budgetExceeded&&remaining>0,'budget');
    await page.waitForFunction(selector=>{const node=document.querySelector(selector);return node&&Object.keys(node)
     .some(key=>key.startsWith('__reactProps$')&&typeof node[key]?.onChange==='function'&&typeof node[key]?.onBlur==='function');},inputSelector,{timeout:Math.min(20000,remaining)});
    phase='empty_filter_navigation';await input.fill('2015');
    // On mobile, pointer blur commits the range and this ordinary button
    // closes the sheet within the runtime's existing coalescing window. Enter
    // while it is open would apply the query above an extra overlay history step.
    if(width===390)await page.locator(formSelector).getByRole('button',{name:'Показать автомобили',exact:true}).click();
    else await input.press('Enter');
    const filterRemaining=deadline-Date.now();need(!budgetExceeded&&filterRemaining>0,'budget');
    try{await page.waitForURL(url=>emptyCatalogMatches(url,'2015'),{waitUntil:'domcontentloaded',timeout:Math.min(20000,filterRemaining)});}
    catch{need(false,'filter');}
    need(emptyCatalogMatches(new URL(page.url()),'2015'),'filter');
    phase='empty_filter_result';await observeEmptyFilterCommit('2015','filter');await observeCatalog();
    report.detailCase='not_applicable_complete_empty';report.sameCityDetailPassed=null;
   }
   phase='back';await page.goBack({waitUntil:'domcontentloaded'});
   // One Back must finish at this same pinned catalog. Wait for its URL
   // completion without issuing another traversal or accepting stale DOM.
   const backRemaining=deadline-Date.now();need(!budgetExceeded&&backRemaining>0,'budget');
   try{await page.waitForURL(backMatches,{waitUntil:'domcontentloaded',timeout:Math.min(20000,backRemaining)});}
   catch{need(false,'back');}
   need(backMatches(new URL(page.url())),'back');
   if(!car)await observeEmptyFilterCommit('','back');await observeCatalog();
   phase='overflow';need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');need(pageErrors===0,'page_error');
  }
  phase='detail_completion';await context.close();need(detailFailures.size===0,'detail_url');
  report.identityPassed=true;report.backNavigationPassed=true;phase='final_health';await health();need(!budgetExceeded,'budget');
  report.generationPinnedPassed=true;report.readOnlyBrowserFence=true;report.passed=true;report.timingObserved=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  phase='report_binding';need(georgiaLocalLiveAcceptancePassed(report,{runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),georgiaTarget:target,startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
  return report;
 }catch(error){const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;report.failureDiagnostic={version:1,kind:'georgia-local-browser-failure-v1',phase,viewport,errorCode:budgetExceeded?'georgia_local_live_budget':ERROR_CODES.has(message)?message:'georgia_local_live_operation_failed'};throw error;}
 finally{clearTimeout(totalTimer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await runGeorgiaLocalLive();}catch{process.exitCode=1;}}
