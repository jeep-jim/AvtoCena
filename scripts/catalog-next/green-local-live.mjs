import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {GREEN_LOCAL_CODE_SCOPE,GREEN_LOCAL_TIMING_POLICY,checkedGreenLocalTarget} from './green-local-code-scope.mjs';
import {greenLocalLiveAcceptancePassed} from './green-local-code-browser.mjs';
const ORIGIN='https://avtocena.com',CITY='Красноярск',MAX_BYTES=4*1024**2;
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('green_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),digits=value=>String(value).replace(/[^0-9]/g,'');
const ERROR_CODES=new Set(['binding','oracle_size','oracle','search','items','generation_headers','budget','origin','http','response_size','health','warm','pagination','filter','detail_url','detail_identity','same_city_price','catalog_ui','catalog_count','catalog_cut','back','overflow','page_error','report_binding'].map(code=>'green_local_live_'+code));

export function greenLiveSavedRub(row,city=CITY){
 const saved=row?.preparedGreenCityPrices;
 if(saved?.version!==1||saved.generationId!==row?.preparedGreenSelection?.generationId)return null;
 const value=city?saved.values?.[city]:saved.baseRub;
 return Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER?value:null;
}
export function greenLiveDetailPriceMatches(savedRub,dataAttribute,panelText){
 return Number.isFinite(savedRub)&&savedRub>0&&savedRub<=Number.MAX_SAFE_INTEGER
  &&Number(dataAttribute)===savedRub&&digits(panelText).includes(String(Math.round(savedRub)));
}
export function checkedGreenLiveSearch(value,target,{allowEmpty=false,city=CITY}={}){
 const meta=value?.preparedGreen;
 need(value?.ok===true&&value.generationId===target.generationId&&meta?.generationId===target.generationId
  &&meta?.manifestSha256===target.manifestSha256&&typeof meta.sourceObservedAt==='string'&&Number.isFinite(Date.parse(meta.sourceObservedAt))
  &&Number.isFinite(Date.parse(meta.pricingAsOf))&&Number.isSafeInteger(value.total)&&value.total>=0
  &&Number.isSafeInteger(value.page)&&value.page>=1&&Number.isSafeInteger(value.pageSize)&&value.pageSize>=1&&value.pageSize<=48
  &&Array.isArray(value.items)&&value.items.length<=value.pageSize&&(allowEmpty||value.total===0||value.items.length>0)
  &&(value.total!==0||value.items.length===0)&&new Set(value.items.map(row=>row.id)).size===value.items.length
  &&!['partial','stale','interrupted','countIncomplete'].some(key=>value[key]===true),'search');
 need(value.items.every(row=>/^green-\d+$/.test(row?.id||'')&&row.market==='japan'&&row.sourceId==='akebono_green_japan_open'
  &&typeof row.sourceOfferId==='string'&&/^\d+$/.test(row.sourceOfferId)&&row.id==='green-'+row.sourceOfferId&&row.offerType==='fixed'
  &&(row.year===undefined||row.year===null||Number.isSafeInteger(row.year)&&row.year>0)
  &&row.preparedGreenSelection?.version===1&&row.preparedGreenSelection.generationId===target.generationId&&row.preparedGreenSelection.city===city
  &&row.preparedGreenCityPrices?.generationId===target.generationId&&Object.hasOwn(row.preparedGreenCityPrices.values||{},city)
  &&(row.preparedGreenCityPrices.values[city]===null||greenLiveSavedRub(row,city)!==null)),'items');
 return value;
}
export function greenLiveDetailPathMatches(pathname,id){
 if(!/^green-\d+$/.test(id||''))return false;const base='/cars/offer/'+id;
 return pathname===base||pathname.startsWith(base+'/')&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname.slice(base.length+1))&&pathname.length<=base.length+161;
}
export function selectGreenLiveDetail(items){
 return items.find(row=>greenLiveSavedRub(row)!==null&&!(Number(row.year)>=1886&&Number(row.year)<1990))||items[0]||null;
}
/** Bounded GET/HEAD acceptance of the exact installed generation. This file
 * never collects inventory, authenticates, writes production, or calls a source.
 * Screens are observed at both widths; elapsed time is recorded without a speed gate. */
export async function runGreenLocalLive({environment=process.env,fetcher=globalThis.fetch}={}){
 const started=Date.now(),deadline=started+240000,runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
 need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
 const target=checkedGreenLocalTarget({generationId:environment.GREEN_GENERATION_ID,manifestSha256:environment.GREEN_MANIFEST_SHA256});
 const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
 const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
 const report={version:1,kind:'green-local-browser-v1',codeScope:GREEN_LOCAL_CODE_SCOPE,release:runtimeSha,nonce,
  generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),greenTarget:target,
  timingPolicy:GREEN_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:false,
  passed:false,catalogPassed:false,filterPassed:false,paginationPassed:false,sameCityDetailPassed:false,
  identityPassed:false,readOnlyBrowserFence:false,generationPinnedPassed:false,backNavigationPassed:false,
  emptyComplete:false,detailCase:null,productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,
  elapsedMs:0,checkedAt:new Date().toISOString()};
 let browser,budgetExceeded=false,phase='initial',viewport=null;
 const totalTimer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},240000);totalTimer.unref();
 const admit=()=>need(Date.now()<deadline&&report.apiRequests<32&&report.siteRequests<256,'budget');
 async function json(relative,{green=true}={}){
  admit();report.apiRequests++;report.siteRequests++;
  const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
  const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
  need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
  if(green)need(response.headers.get('x-avtocena-green-generation')===target.generationId&&response.headers.get('x-avtocena-green-manifest')===target.manifestSha256,'generation_headers');
  const chunks=[];let size=0;for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
  return JSON.parse(Buffer.concat(chunks,size));
 }
 const health=async()=>{const value=await json('/api/health',{green:false});need(value.ok===true&&value.releaseSha===runtimeSha
  &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');};
 const query=new URLSearchParams({market:'japan',stock:'green',city:CITY,pageSize:'24',page:'1',preparedCut:target.generationId});
 try{
  phase='health';await health();phase='search_first';const first=checkedGreenLiveSearch(await json('/api/catalog/green?'+query),target);
  if(environment.GREEN_EXPECTED_ROWS!==undefined)need(/^\d+$/.test(environment.GREEN_EXPECTED_ROWS)&&first.total===Number(environment.GREEN_EXPECTED_ROWS),'search');
  report.emptyComplete=first.total===0;
  phase='search_warm';const warm=checkedGreenLiveSearch(await json('/api/catalog/green?'+query),target);
  need(first.total===warm.total&&same(first.items.map(row=>[row.id,greenLiveSavedRub(row)]),warm.items.map(row=>[row.id,greenLiveSavedRub(row)])),'warm');
  query.set('page','2');phase='search_page2';const second=checkedGreenLiveSearch(await json('/api/catalog/green?'+query),target,{allowEmpty:true});
  need(second.total===first.total&&second.page===2&&second.items.length===Math.min(24,Math.max(0,first.total-24))&&second.items.every(row=>!first.items.some(old=>old.id===row.id)),'pagination');
  report.catalogPassed=true;report.paginationPassed=true;
  const car=selectGreenLiveDetail([...first.items,...second.items]);
  const filterQuery=new URLSearchParams(query);filterQuery.set('page','1');
  if(car?.make)filterQuery.set('make',car.make);if(Number.isSafeInteger(car?.year)&&car.year>0){filterQuery.set('yearFrom',String(car.year));filterQuery.set('yearTo',String(car.year));}
  if(!car)filterQuery.set('yearTo','2007');
  phase='search_filter';const filtered=checkedGreenLiveSearch(await json('/api/catalog/green?'+filterQuery),target,{allowEmpty:true});
  need(filtered.total<=first.total&&filtered.items.every(row=>(!filterQuery.has('make')||row.make===car.make)&&(!filterQuery.has('yearFrom')||row.year===car.year)),'filter');report.filterPassed=true;
  phase='browser_import';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright'),{chromium}=playwright.chromium?playwright:playwright.default;
  phase='browser_launch';browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const catalogQuery=new URLSearchParams({market:'japan',stock:'green',city:CITY,preparedCut:target.generationId});
  const catalogUrl=ORIGIN+'/cars/green?'+catalogQuery;
  viewport=390;phase='context';const context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);
  let pageErrors=0;page.on('pageerror',()=>pageErrors++);
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),api=url.pathname.startsWith('/api/');
    const greenApi=url.pathname==='/api/catalog/green'||['/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors'].includes(url.pathname)
     &&(url.searchParams.get('market')==='green'||url.searchParams.get('market')==='japan'&&url.searchParams.get('stock')==='green');
    if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'||api&&!greenApi){await route.abort('blockedbyclient');return;}
    if(Date.now()>=deadline||report.siteRequests>=256||api&&report.apiRequests>=32){budgetExceeded=true;await route.abort('blockedbyclient');return;}
    report.siteRequests++;if(api)report.apiRequests++;await route.continue();
  });
  for(const width of [390,1440]){
   viewport=width;
   if(width===390){phase='catalog_navigation';const navigation=await page.goto(catalogUrl,{waitUntil:'domcontentloaded'});need(navigation?.status()===200,'catalog_ui');}
   else{
    // Mobile Back already returned to the pinned catalog. Observe that same
    // anonymous page at desktop width instead of loading an identical catalog
    // in a second context. Desktop identity/count/detail/Back checks still run.
    phase='catalog_resize';await page.setViewportSize({width,height:1000});
    const current=new URL(page.url());need(current.origin===ORIGIN&&current.pathname==='/cars/green'
      &&current.searchParams.get('city')===CITY&&current.searchParams.get('preparedCut')===target.generationId,'catalog_cut');
   }
   const catalog=page.locator('[data-green-generation="'+target.generationId+'"]').first();await catalog.waitFor({state:'visible'});need(await catalog.getAttribute('data-green-manifest')===target.manifestSha256,'catalog_cut');
   need(Number(await catalog.locator('[data-catalog-total]').first().getAttribute('data-catalog-total'))===first.total,'catalog_count');
   if(car){
    phase='detail_navigation';const detailUrl=ORIGIN+'/cars/offer/'+car.id+'?'+new URLSearchParams({market:'green',city:CITY,preparedCut:target.generationId});
    const response=await page.goto(detailUrl,{waitUntil:'domcontentloaded'}),current=new URL(page.url());
    need(response?.status()===200&&current.origin===ORIGIN&&greenLiveDetailPathMatches(current.pathname,car.id)&&current.searchParams.get('city')===CITY&&current.searchParams.get('preparedCut')===target.generationId,'detail_url');
    const main=page.locator('main[data-offer-id="'+car.id+'"]');await main.waitFor({state:'visible'});need((await main.locator('h1').innerText()).trim().length>0,'detail_identity');
    const rub=greenLiveSavedRub(car);
    if(rub!==null){phase='detail_price';need(greenLiveDetailPriceMatches(rub,await main.getAttribute('data-offer-price-rub'),await main.locator('.ac-offer-price-panel').first().innerText()),'same_city_price');report.detailCase='priced';}
    else{need(/Цена по запросу|инвойс|Цена продавца/i.test(await main.innerText()),'same_city_price');report.detailCase='unpriced';}
    report.sameCityDetailPassed=true;
   }else{
    need(await catalog.locator('article[data-green-corner="true"]').count()===0,'catalog_count');
    phase='empty_filter_navigation';const response=await page.goto(ORIGIN+'/cars/green?'+filterQuery,{waitUntil:'domcontentloaded'});need(response?.status()===200,'catalog_ui');
    report.detailCase='not_applicable_complete_empty';report.sameCityDetailPassed=null;
   }
   phase='back';await page.goBack({waitUntil:'domcontentloaded'});
   const backMatches=url=>url.origin===ORIGIN&&url.pathname==='/cars/green'&&url.searchParams.get('preparedCut')===target.generationId;
   // One Back must finish at this same pinned catalog. Wait for its URL
   // completion without issuing another traversal or accepting stale DOM.
   const backRemaining=deadline-Date.now();need(!budgetExceeded&&backRemaining>0,'budget');
   try{await page.waitForURL(backMatches,{waitUntil:'domcontentloaded',timeout:Math.min(20000,backRemaining)});}
   catch{need(false,'back');}
   need(backMatches(new URL(page.url())),'back');
   await page.locator('[data-green-generation="'+target.generationId+'"]').first().waitFor({state:'visible'});
   phase='overflow';need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');need(pageErrors===0,'page_error');
  }
  await context.close();
  report.identityPassed=true;report.backNavigationPassed=true;phase='final_health';await health();need(!budgetExceeded,'budget');
  report.generationPinnedPassed=true;report.readOnlyBrowserFence=true;report.passed=true;report.timingObserved=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  phase='report_binding';need(greenLocalLiveAcceptancePassed(report,{runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),greenTarget:target,startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
  return report;
 }catch(error){const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;report.failureDiagnostic={version:1,kind:'green-local-browser-failure-v1',phase,viewport,errorCode:budgetExceeded?'green_local_live_budget':ERROR_CODES.has(message)?message:'green_local_live_operation_failed'};throw error;}
 finally{clearTimeout(totalTimer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await runGreenLocalLive();}catch{process.exitCode=1;}}
