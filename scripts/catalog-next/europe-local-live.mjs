import * as marketNames from './market-names-code-scope.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import {japanNationalBindingReady as japanLifecycleBindingReady,JAPAN_NATIONAL_RUNTIME as JAPAN_LIFECYCLE_RUNTIME} from './japan-lifecycle-scope.mjs';
import {japanNationalBindingReady as japanSuccessorBindingReady,JAPAN_NATIONAL_RUNTIME as JAPAN_SUCCESSOR_RUNTIME} from './japan-national-successor-scope.mjs';
import {japanNationalBindingReady,JAPAN_NATIONAL_RUNTIME} from './japan-national-code-scope.mjs';
import {catalogIdentityBindingReady,CATALOG_IDENTITY_RUNTIME} from './catalog-identity-code-scope.mjs';
import {japanDriveCompleteBindingReady,JAPAN_DRIVE_COMPLETE_RUNTIME} from './japan-drive-complete-code-scope.mjs';
import {japanDriveSpeedBindingReady,JAPAN_DRIVE_SPEED_RUNTIME} from './japan-drive-speed-code-scope.mjs';
import {catalogAwdBindingReady,CATALOG_AWD_RUNTIME} from './catalog-brand-model-awd-code-scope.mjs';
import {catalogRailBindingReady,CATALOG_RAIL_RUNTIME} from './catalog-rail-code-scope.mjs';
import {catalogBrandModelBindingReady,CATALOG_BRAND_MODEL_RUNTIME} from './catalog-brand-model-code-scope.mjs';
import {EUROPE_DETAIL_CANDIDATE_LIMIT,readEuropePublicDetailState,checkedEuropePublicDetailState,europeSavedDetailWitnessesPassed,europeSavedDetailFailureReason} from './europe-saved-detail-live-proof.mjs';
import {CATALOG_RECOVERY_RUNTIME} from './catalog-recovery-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_SPEED_RUNTIME} from './europe-model-search-speed-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY,checkedEuropeLocalTarget} from './europe-local-code-scope.mjs';
import {checkedEuropePreservedTargets,europeLocalLiveAcceptancePassed,EUROPE_MODEL_SEARCH_LIVE_QUERIES,
  europeModelSearchLiveProofPassed,europeRecommendationsLiveProofPassed} from './europe-local-code-browser.mjs';
import {EUROPE_MODEL_SEARCH_RUNTIME} from './europe-model-search-code-scope.mjs';

const ORIGIN='https://avtocena.com',CITY='Новокузнецк',MAX_BYTES=4*1024**2;
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('europe_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digits=value=>String(value).replace(/[^0-9]/g,'');
const ERROR_CODES=new Set(['binding','oracle_size','oracle','search','items','generation_headers','budget','origin','http',
  'response_size','health','warm','pagination','priced_detail','filter','detail_url','detail_identity','same_city_price',
  'overflow','page_error','report_binding','catalog_dom','gallery','gallery_count','gallery_selection','back',
  'model_search','recommendations','saved_detail'].map(code=>'europe_local_live_'+code));

/** Fixed aggregate buckets only. Rejected requests are never continued, and
 * an exhausted budget remains exhausted even if the subsequent browser error
 * is a generic navigation timeout. No URL, header or payload enters the report. */
export function createEuropeLiveRequestBudget(report,{deadline,now=Date.now}) {
  report.requestTypes={api:0,document:0,script:0,stylesheet:0,font:0,fetch:0,xhr:0,other:0};
  report.budgetExceeded=false;report.budgetReason=null;
  const exceed=reason=>{report.budgetExceeded=true;report.budgetReason??=reason;return false;};
  return {
    expire:()=>exceed('deadline'),
    remaining(){const left=deadline-now();if(left<=0)exceed('deadline');need(!report.budgetExceeded,'budget');return left;},
    admit({api=false,type='other'}={}) {
      if(report.budgetExceeded)return false;
      if(now()>=deadline)return exceed('deadline');
      if(report.siteRequests>=256)return exceed('site_requests');
      if(api&&report.apiRequests>=32)return exceed('api_requests');
      const bucket=api?'api':type!=='api'&&Object.hasOwn(report.requestTypes,type)?type:'other';
      report.siteRequests++;if(api)report.apiRequests++;report.requestTypes[bucket]++;return true;
    }
  };
}

export function checkedEuropeLiveSearch(value,target,{allowEmpty=false}={}) {
  const observedAt=value?.preparedEurope?.sourceObservedAt;
  need(typeof observedAt==='string'&&Number.isFinite(Date.parse(observedAt))&&value?.ok===true
    &&value.generationId===target.generationId&&value.preparedEurope?.generationId===target.generationId
    &&value.preparedEurope?.manifestSha256===target.manifestSha256&&Number.isSafeInteger(value.total)&&value.total>0
    &&Array.isArray(value.items)&&(allowEmpty||value.items.length>0)&&value.items.length<=24
    &&new Set(value.items.map(row=>row.id)).size===value.items.length
    &&!['partial','stale','interrupted','countIncomplete'].some(key=>value[key]===true),'search');
  // The paid EUROPE snapshot has no year floor or ceiling. An unknown year stays
  // unknown; it is neither invented nor treated as a reason to hide a vehicle.
  need(value.items.every(row=>/^[a-f0-9]{24}$/.test(row.id||'')&&row.market==='europe'&&row.paidMobilede===true
    &&(!Object.hasOwn(row,'sourceOfferId')||typeof row.sourceOfferId==='string'&&/^[0-9]{1,32}$/.test(row.sourceOfferId)
      &&hash('mobile_de_open:'+row.sourceOfferId).slice(0,24)===row.id)
    &&(row.year===undefined||row.year===null||Number.isSafeInteger(row.year)&&row.year>=0)
    &&Number.isSafeInteger(row.galleryImageCount)&&row.galleryImageCount>=0
    &&row.preparedEuropeSelection?.generationId===target.generationId&&row.preparedEuropeSelection?.city===CITY),'items');
  return value;
}

export function europeLiveDetailPathMatches(pathname,offerId) {
  if(!/^[a-f0-9]{24}$/.test(offerId||''))return false;
  const base='/cars/offer/'+offerId;
  return pathname===base||pathname.startsWith(base+'/')
    &&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname.slice(base.length+1))&&pathname.length<=base.length+161;
}

export function europeLiveDetailUrlMatches(value,offerId,target,{allowRsc=false}={}) {
  try {
    const url=value instanceof URL?value:new URL(value,ORIGIN),keys=[...url.searchParams.keys()];
    return url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&europeLiveDetailPathMatches(url.pathname,offerId)
      &&url.searchParams.get('market')==='europe'&&url.searchParams.get('city')===CITY
      &&url.searchParams.get('preparedCut')===target.generationId&&new Set(keys).size===keys.length
      &&keys.every(key=>['market','city','preparedCut'].includes(key)||allowRsc&&key==='_rsc')
      &&(!url.searchParams.has('_rsc')||url.searchParams.get('_rsc').length>0&&url.searchParams.get('_rsc').length<=128);
  }catch{return false;}
}

export function selectEuropeLivePricedDetail(items) {
  return items.find(row=>Number.isFinite(row.totalRub)&&row.totalRub>0&&typeof row.make==='string'&&row.make
    &&Number.isSafeInteger(row.galleryImageCount)&&row.galleryImageCount>=2
    // Retro cars remain in the inventory; their accepted UI says price on
    // request, so they cannot witness the displayed numeric-price equality.
    &&!(Number.isInteger(Number(row.year))&&Number(row.year)>=1886&&Number(row.year)<1990));
}

/** One bounded live acceptance of the exact prepared EUROPE generation. Ordinary
 * API and browser reads only; no supplier, authentication, response replacement
 * or mutation capability. Timing is recorded, never converted to a speed pass. */
export async function runEuropeLocalLive({environment=process.env,fetcher=globalThis.fetch}={}) {
  const started=Date.now(),deadline=started+240000;
  const runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
  need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
  const target=checkedEuropeLocalTarget({generationId:environment.EUROPE_GENERATION_ID,manifestSha256:environment.EUROPE_MANIFEST_SHA256});
  const preserved=checkedEuropePreservedTargets(Object.fromEntries([['Korea','KOREA'],['Uae','UAE'],['Green','GREEN'],['Georgia','GEORGIA']]
    .map(([name,env])=>['preserved'+name+'Target',{generationId:environment['PRESERVED_'+env+'_GENERATION_ID'],
      manifestSha256:environment['PRESERVED_'+env+'_MANIFEST_SHA256']}])));
  const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
  const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
  const report={version:1,kind:'europe-local-browser-v1',codeScope:EUROPE_LOCAL_CODE_SCOPE,release:runtimeSha,nonce,
    generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),europeTarget:target,...preserved,
    timingPolicy:EUROPE_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:false,
    passed:false,catalogPassed:false,filterPassed:false,paginationPassed:false,sameCityDetailPassed:false,
    identityPassed:false,readOnlyBrowserFence:false,generationPinnedPassed:false,allPhotosPassed:false,
    galleryImageCount:0,galleryViewports:[],catalogViewports:[],filteredCatalogViewports:[],
    detailClickAttempts:0,detailHttpResponses:0,detailHttpFailures:0,backNavigationPassed:false,
    modelSearchRequired:(runtimeSha===EUROPE_MODEL_SEARCH_RUNTIME||runtimeSha===EUROPE_MODEL_SEARCH_SPEED_RUNTIME||runtimeSha===CATALOG_RECOVERY_RUNTIME||(marketNames.japanNationalBindingReady()&&runtimeSha===marketNames.JAPAN_NATIONAL_RUNTIME||recoveryNational.japanNationalBindingReady()&&runtimeSha===recoveryNational.JAPAN_NATIONAL_RUNTIME||firstResults.japanNationalBindingReady()&&runtimeSha===firstResults.JAPAN_NATIONAL_RUNTIME||japanLifecycleBindingReady()&&runtimeSha===JAPAN_LIFECYCLE_RUNTIME||japanSuccessorBindingReady()&&runtimeSha===JAPAN_SUCCESSOR_RUNTIME||japanNationalBindingReady()&&runtimeSha===JAPAN_NATIONAL_RUNTIME||catalogIdentityBindingReady()&&runtimeSha===CATALOG_IDENTITY_RUNTIME||japanDriveCompleteBindingReady()&&runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME||japanDriveSpeedBindingReady()&&runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME||catalogAwdBindingReady()&&runtimeSha===CATALOG_AWD_RUNTIME||catalogBrandModelBindingReady()&&runtimeSha===CATALOG_BRAND_MODEL_RUNTIME||catalogRailBindingReady()&&runtimeSha===CATALOG_RAIL_RUNTIME)),modelSearchPassed:false,modelSearchCases:[],
    recommendationsRequired:(runtimeSha===EUROPE_MODEL_SEARCH_RUNTIME||runtimeSha===EUROPE_MODEL_SEARCH_SPEED_RUNTIME||runtimeSha===CATALOG_RECOVERY_RUNTIME||(marketNames.japanNationalBindingReady()&&runtimeSha===marketNames.JAPAN_NATIONAL_RUNTIME||recoveryNational.japanNationalBindingReady()&&runtimeSha===recoveryNational.JAPAN_NATIONAL_RUNTIME||firstResults.japanNationalBindingReady()&&runtimeSha===firstResults.JAPAN_NATIONAL_RUNTIME||japanLifecycleBindingReady()&&runtimeSha===JAPAN_LIFECYCLE_RUNTIME||japanSuccessorBindingReady()&&runtimeSha===JAPAN_SUCCESSOR_RUNTIME||japanNationalBindingReady()&&runtimeSha===JAPAN_NATIONAL_RUNTIME||catalogIdentityBindingReady()&&runtimeSha===CATALOG_IDENTITY_RUNTIME||japanDriveCompleteBindingReady()&&runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME||japanDriveSpeedBindingReady()&&runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME||catalogAwdBindingReady()&&runtimeSha===CATALOG_AWD_RUNTIME||catalogBrandModelBindingReady()&&runtimeSha===CATALOG_BRAND_MODEL_RUNTIME||catalogRailBindingReady()&&runtimeSha===CATALOG_RAIL_RUNTIME)),recommendationsPassed:false,recommendationCounts:null,
    productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,
    elapsedMs:0,checkedAt:new Date().toISOString()};
  const savedDetailRequired=runtimeSha===CATALOG_RECOVERY_RUNTIME||(marketNames.japanNationalBindingReady()&&runtimeSha===marketNames.JAPAN_NATIONAL_RUNTIME||recoveryNational.japanNationalBindingReady()&&runtimeSha===recoveryNational.JAPAN_NATIONAL_RUNTIME||firstResults.japanNationalBindingReady()&&runtimeSha===firstResults.JAPAN_NATIONAL_RUNTIME||japanLifecycleBindingReady()&&runtimeSha===JAPAN_LIFECYCLE_RUNTIME||japanSuccessorBindingReady()&&runtimeSha===JAPAN_SUCCESSOR_RUNTIME||japanNationalBindingReady()&&runtimeSha===JAPAN_NATIONAL_RUNTIME||catalogIdentityBindingReady()&&runtimeSha===CATALOG_IDENTITY_RUNTIME||japanDriveCompleteBindingReady()&&runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME||japanDriveSpeedBindingReady()&&runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME||catalogAwdBindingReady()&&runtimeSha===CATALOG_AWD_RUNTIME||catalogBrandModelBindingReady()&&runtimeSha===CATALOG_BRAND_MODEL_RUNTIME||catalogRailBindingReady()&&runtimeSha===CATALOG_RAIL_RUNTIME);
  if(savedDetailRequired)report.detailWitnesses={version:1,kind:'europe-saved-detail-witnesses-v1',candidateLimit:EUROPE_DETAIL_CANDIDATE_LIMIT,cases:[]};
  let browser,phase='initial',viewport=null;
  const budget=createEuropeLiveRequestBudget(report,{deadline});
  const totalTimer=setTimeout(()=>{budget.expire();void browser?.close().catch(()=>{});},240000);totalTimer.unref();
  async function json(relative,{europe=true}={}) {
    need(budget.admit({api:true}),'budget');
    const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
    const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',
      signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
    need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
    if(europe)need(response.headers.get('x-avtocena-europe-generation')===target.generationId
      &&response.headers.get('x-avtocena-europe-manifest')===target.manifestSha256,'generation_headers');
    const chunks=[];let size=0;
    for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
    return JSON.parse(Buffer.concat(chunks,size));
  }
  async function health(){const value=await json('/api/health',{europe:false});need(value.ok===true&&value.releaseSha===runtimeSha
    &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');}
  const query=new URLSearchParams({market:'europe',city:CITY,pageSize:'24',page:'1'});
  try {
    phase='health';await health();
    phase='search_first';const first=checkedEuropeLiveSearch(await json('/api/catalog/search?'+query),target);
    phase='search_warm';const warm=checkedEuropeLiveSearch(await json('/api/catalog/search?'+query),target);
    need(first.total===warm.total&&same(first.items.map(x=>[x.id,x.totalRub]),warm.items.map(x=>[x.id,x.totalRub])),'warm');
    query.set('page','2');query.set('preparedCut',target.generationId);
    phase='search_page2';const second=checkedEuropeLiveSearch(await json('/api/catalog/search?'+query),target,{allowEmpty:true});
    need(second.total===first.total&&second.page===2&&second.items.every(row=>!first.items.some(old=>old.id===row.id))
      &&second.items.length===Math.min(24,Math.max(0,first.total-24)),'pagination');
    report.catalogPassed=true;report.paginationPassed=true;
    if(report.modelSearchRequired){
      phase='model_search';
      let recommendationWitness;
      for(const model of EUROPE_MODEL_SEARCH_LIVE_QUERIES){
        const modelQuery=new URLSearchParams({market:'europe',city:CITY,pageSize:'24',page:'1',
          preparedCut:target.generationId,model});
        const found=checkedEuropeLiveSearch(await json('/api/catalog/search?'+modelQuery),target);
        recommendationWitness??=found.items[0];
        report.modelSearchCases.push({query:model,total:found.total,matchedRows:found.items.length,
          identitySha256:hash(JSON.stringify(found.items.map(row=>[row.id,row.totalRub??null])))});
      }
      report.modelSearchPassed=europeModelSearchLiveProofPassed({...report,modelSearchPassed:true});
      need(report.modelSearchPassed,'model_search');
      phase='recommendations';
      // These four existing neighboring branches read saved catalogs. Japan's
      // ordinary supplier reader is deliberately not requested by this probe.
      const neighborMarkets=['china','korea','uae','georgia'];
      const relatedQuery=new URLSearchParams({kind:'related',id:recommendationWitness.id,
        markets:neighborMarkets.join(','),city:CITY,preparedCut:target.generationId});
      const related=await json('/api/catalog/recommendations?'+relatedQuery,{europe:false});
      need(related?.kind==='related'&&related.current?.id===recommendationWitness.id&&related.current?.market==='europe'
        &&related.marketTotal===first.total&&Array.isArray(related.sameModel)&&Array.isArray(related.marketRows)
        &&Array.isArray(related.crossMarketGroups)&&typeof related.partial==='boolean','recommendations');
      const own=[...related.sameModel,...related.marketRows],groups=related.crossMarketGroups;
      need(own.every(row=>row.market==='europe'&&row.preparedEuropeSelection?.generationId===target.generationId
          &&row.preparedEuropeSelection?.city===CITY)
        &&new Set(groups.map(group=>group.market)).size===groups.length
        &&groups.every(group=>neighborMarkets.includes(group.market)&&Array.isArray(group.items)
          &&group.items.length>=1&&group.items.length<=4&&group.items.every(row=>row.market===group.market)),'recommendations');
      const rows=[...own,...groups.flatMap(group=>group.items)];
      need(rows.every(row=>typeof row.id==='string'&&row.id.length>0&&row.id.length<=200
          &&!/[\x00-\x1f]/.test(row.id)&&row.id!==recommendationWitness.id&&row.operational===undefined)
        &&new Set(rows.map(row=>row.id)).size===rows.length,'recommendations');
      for(const [name,market] of [['Korea','korea'],['Uae','uae'],['Georgia','georgia']]){
        need(groups.filter(group=>group.market===market).every(group=>group.items.every(row=>
          row['prepared'+name+'Selection']?.generationId===preserved['preserved'+name+'Target'].generationId
          &&row['prepared'+name+'Selection']?.city===CITY)),'recommendations');
      }
      report.recommendationCounts={sameModel:related.sameModel.length,marketRows:related.marketRows.length,
        crossMarketGroups:groups.length,crossMarketRows:groups.reduce((total,group)=>total+group.items.length,0),
        marketTotal:related.marketTotal,partial:related.partial};
      report.recommendationsPassed=europeRecommendationsLiveProofPassed({...report,recommendationsPassed:true});
      need(report.recommendationsPassed,'recommendations');
    }
    const filterCar=selectEuropeLivePricedDetail([...first.items,...second.items]);
    need(filterCar,'priced_detail');query.set('page','1');query.set('make',filterCar.make);
    if(Number.isSafeInteger(filterCar.year)&&filterCar.year>=1886){query.set('yearFrom',String(filterCar.year));query.set('yearTo',String(filterCar.year));}
    phase='search_filter';const filtered=checkedEuropeLiveSearch(await json('/api/catalog/search?'+query),target);
    need(filtered.total<=first.total&&filtered.items.every(row=>row.make===filterCar.make
      &&(!query.has('yearFrom')||row.year===filterCar.year)),'filter');report.filterPassed=true;
    // Filtering can reorder the first page. Click a qualified row actually on
    // that page, or explicitly visit its already checked unfiltered source page.
    const filteredCar=selectEuropeLivePricedDetail(filtered.items),firstCar=filteredCar||filterCar;
    const baseQuery=new URLSearchParams({market:'europe',city:CITY,pageSize:'24',page:'1',preparedCut:target.generationId});
    const witnessResult=filteredCar?filtered:first.items.some(row=>row.id===firstCar.id)?first:second;
    const witnessQuery=new URLSearchParams(filteredCar?query:baseQuery);
    if(!filteredCar)witnessQuery.set('page',witnessResult===first?'1':'2');
    const candidates=savedDetailRequired?witnessResult.items.filter(row=>selectEuropeLivePricedDetail([row]))
      .slice(0,EUROPE_DETAIL_CANDIDATE_LIMIT):[firstCar];
    need(candidates[0]?.id===firstCar.id,'priced_detail');
    phase='browser_import';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright');
    const {chromium}=playwright.chromium?playwright:playwright.default;
    phase='browser_launch';browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,
      args:['--no-sandbox','--disable-dev-shm-usage']});
    viewport=390;phase='context';const context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);
    let pageErrors=0;page.on('pageerror',()=>{pageErrors++;});
    const detailResponses=new Set(),detailFailures=new Set();
    // Observe ordinary responses, including the link's legitimate prefetch.
    // Nothing fetches, replaces or fabricates the page response here.
    page.on('response',response=>{
      try {
        const url=new URL(response.url());
        if(response.request().method()==='GET'&&candidates.some(car=>europeLiveDetailUrlMatches(url,car.id,target,{allowRsc:true}))){
          if(response.status()===200&&/^(?:text\/html|text\/x-component)(?:;|$)/i.test(response.headers()['content-type']||'')){
            detailResponses.add(url.pathname);report.detailHttpResponses++;
          }else{detailFailures.add(url.pathname);report.detailHttpFailures++;}
        }
      }catch{}
    });
    await context.route('**/*',async route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'
          ||url.pathname.startsWith('/api/')&&url.pathname!=='/api/catalog/search'
          ||url.pathname==='/api/catalog/search'&&url.searchParams.get('market')!=='europe'){
          await route.abort('blockedbyclient');return;
        }
        const api=url.pathname.startsWith('/api/');
        if(!budget.admit({api,type:request.resourceType()})){await route.abort('blockedbyclient');return;}
        await route.continue();
    });
    const observeCatalog=async expected=>{
        budget.remaining();
        const list=page.locator('[data-catalog-loaded-count]').first();await list.waitFor({state:'attached'});
        need(Number(await list.getAttribute('data-catalog-total'))===expected.total,'catalog_dom');
        const ids=await list.locator('article a[href*="/cars/offer/"]').evaluateAll(links=>[...new Set(links.map(link=>{
          try{return new URL(link.href).pathname.match(/^\/cars\/offer\/([a-f0-9]{24})(?:\/|$)/)?.[1];}catch{return null;}
        }).filter(Boolean))]);
        need(same([...ids].sort(),expected.items.map(row=>row.id).sort()),'catalog_dom');
        need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');need(pageErrors===0,'page_error');
    };
    const catalogPage=async(params,expected,completedWidths)=>{
        budget.remaining();await page.setViewportSize({width:390,height:1000});viewport=390;
        const response=await page.goto(ORIGIN+'/cars/europe?'+params,{waitUntil:'domcontentloaded'});
        need(response?.status()===200,'catalog_dom');
        const current=new URL(page.url());
        need(current.origin===ORIGIN&&!current.username&&!current.password&&!current.hash
          &&(current.pathname==='/cars/europe'||current.pathname.startsWith('/cars/europe/'))
          &&current.searchParams.get('city')===CITY&&current.searchParams.get('preparedCut')===target.generationId,'catalog_dom');
        for(const width of [390,1440]){
          viewport=width;await page.setViewportSize({width,height:1000});await observeCatalog(expected);completedWidths?.push(width);
        }
        return current.href;
    };
    phase='catalog_navigation';await catalogPage(baseQuery,first,report.catalogViewports);
    phase='filtered_catalog_navigation';let catalogUrl=await catalogPage(query,filtered,report.filteredCatalogViewports);
    if(!filteredCar){phase='witness_catalog_navigation';catalogUrl=await catalogPage(witnessQuery,witnessResult);}
    let pristineFound=false;
    for(const car of candidates){
    let witness=null;const witnessViewports=[];
    viewport=390;await page.setViewportSize({width:390,height:1000});
    phase='detail_navigation';
    const prefix='[data-catalog-loaded-count] article a[data-intent-prefetch="true"]';
    const linkSelector=prefix+'[href^="/cars/offer/'+car.id+'/"],'+prefix+'[href^="/cars/offer/'+car.id+'?"]';
    const link=page.locator(linkSelector).first();await link.waitFor({state:'visible'});
    const href=await link.getAttribute('href');need(typeof href==='string'&&europeLiveDetailUrlMatches(href,car.id,target),'detail_url');
    const detailUrl=new URL(href,ORIGIN);
    // A genuine hydrated Next Link keeps this document and its loaded assets.
    // Clicking the server-only anchor would start another complete page load.
    await page.waitForFunction(selector=>{const node=document.querySelector(selector);return node&&Object.keys(node)
      .some(key=>key.startsWith('__reactProps$')&&typeof node[key]?.onClick==='function');},linkSelector,
      {timeout:Math.min(20000,budget.remaining())});
    report.detailClickAttempts++;await link.click();
    await page.waitForURL(url=>url.pathname===detailUrl.pathname&&europeLiveDetailUrlMatches(url,car.id,target),
      {waitUntil:'domcontentloaded',timeout:Math.min(20000,budget.remaining())});
    for(const width of [390,1440]){
      viewport=width;await page.setViewportSize({width,height:1000});budget.remaining();
      const current=new URL(page.url());need(current.pathname===detailUrl.pathname&&europeLiveDetailUrlMatches(current,car.id,target),'detail_url');
      phase='detail_identity';const main=page.locator('main[data-offer-id="'+car.id+'"]');await main.waitFor({state:'visible'});
      need((await main.locator('h1').innerText()).trim().length>0
        &&await main.getAttribute('data-prepared-europe-generation')===target.generationId,'detail_identity');
      need(detailResponses.has(detailUrl.pathname)&&!detailFailures.has(detailUrl.pathname),'detail_url');
      phase='detail_price';
      if(savedDetailRequired){
        await page.waitForFunction(id=>{const node=document.querySelector('main[data-offer-id="'+id+'"] .ac-inline-parameters[data-share-city]');
          return node&&Object.keys(node).some(key=>key.startsWith('__reactFiber$'));},car.id,
          {timeout:Math.min(20000,budget.remaining())});
        const observed=checkedEuropePublicDetailState(await main.evaluate(readEuropePublicDetailState),car,CITY);
        need(witness===null||same(witness,observed),'saved_detail');witness=observed;
      }
      if(!savedDetailRequired||witness.state==='pristine')need(await main.getAttribute('data-offer-price-rub')!==null
        &&Number(await main.getAttribute('data-offer-price-rub'))===car.totalRub
        &&digits(await main.locator('.ac-offer-price-panel').first().innerText()).includes(String(Math.round(car.totalRub))),'same_city_price');
      phase='gallery_count';need(Number(await main.getAttribute('data-offer-gallery-count'))===car.galleryImageCount,'gallery_count');
      const rails=await main.locator('[data-gallery-thumbnail-rail]').evaluateAll(nodes=>nodes.filter(node=>node.clientWidth>0&&node.clientHeight>0)
        .map(node=>node.querySelectorAll('button[aria-label^="Открыть фото "]').length));
      need(rails.length===1&&rails[0]===car.galleryImageCount,'gallery_count');
      const rail=main.locator('[data-gallery-thumbnail-rail]:visible').first();
      phase='gallery_selection';
      // Reset after resizing so the second width proves a new state change,
      // rather than accepting the last photo left selected on the first width.
      for(const selected of [1,car.galleryImageCount]){
        const thumbnail=rail.getByRole('button',{name:'Открыть фото '+selected,exact:true});
        const button=await thumbnail.elementHandle();need(button,'gallery_selection');
        try {
          await page.waitForFunction(node=>node?.isConnected&&!node.disabled&&Object.keys(node)
            .some(key=>key.startsWith('__reactProps$')&&typeof node[key]?.onClick==='function'),button,
            {timeout:Math.min(20000,budget.remaining())});
          // Blocked images can expose the nested "retry photo" control at a
          // thumbnail's center. Activate the focused native thumbnail button
          // with a real keypress, rather than accidentally pressing that retry.
          await thumbnail.focus();need(await thumbnail.evaluate(node=>document.activeElement===node),'gallery_selection');
          await thumbnail.press('Enter');
        }finally{await button.dispose();}
        await page.waitForFunction(({id,selected})=>[...document.querySelectorAll('main[data-offer-id="'+id+'"] [data-gallery-thumbnail-rail]')]
          .filter(node=>node.clientWidth>0&&node.clientHeight>0).some(node=>node.querySelector('button[aria-label="Открыть фото '+selected+'"]')
            ?.getAttribute('aria-pressed')==='true'),{id:car.id,selected});
        need(await thumbnail.getAttribute('aria-pressed')==='true','gallery_selection');
        need((await main.getByRole('button',{name:'Открыть фотографии автомобиля',exact:true}).innerText()).includes(selected+' / '+car.galleryImageCount),'gallery_selection');
      }
      witnessViewports.push(width);
      if(!savedDetailRequired||witness.state==='pristine'){report.galleryViewports.push(width);report.galleryImageCount=car.galleryImageCount;}
      phase='overflow';need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');
      need(pageErrors===0,'page_error');
    }
    phase='back';budget.remaining();await page.goBack({waitUntil:'domcontentloaded'});
    await page.waitForURL(url=>url.href===catalogUrl,{waitUntil:'domcontentloaded',timeout:Math.min(20000,budget.remaining())});
    need(page.url()===catalogUrl,'back');await observeCatalog(witnessResult);report.backNavigationPassed=true;
    if(savedDetailRequired)report.detailWitnesses.cases.push({...witness,galleryImageCount:car.galleryImageCount,
      viewports:witnessViewports,galleryPassed:true,navigationPassed:true,backPassed:true});
    if(!savedDetailRequired||witness.state==='pristine'){pristineFound=true;break;}
    }
    need(pristineFound,'priced_detail');
    if(savedDetailRequired)need(europeSavedDetailWitnessesPassed(report),'saved_detail');
    await context.close();need(detailFailures.size===0,'detail_url');
    report.identityPassed=true;phase='final_health';await health();budget.remaining();
    report.sameCityDetailPassed=true;report.generationPinnedPassed=true;report.readOnlyBrowserFence=true;report.allPhotosPassed=true;
    report.passed=true;report.timingObserved=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    phase='report_binding';need(europeLocalLiveAcceptancePassed(report,{runtimeSha,nonce,
      generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),europeTarget:target,...preserved,
      startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
    return report;
  }catch(error){
    const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;
    report.failureDiagnostic={version:1,kind:'europe-local-browser-failure-v1',phase,viewport,
      errorCode:report.budgetExceeded?'europe_local_live_budget':ERROR_CODES.has(message)?message:'europe_local_live_operation_failed',
      budgetExceeded:report.budgetExceeded,budgetReason:report.budgetReason};
    const savedDetailReason=europeSavedDetailFailureReason(error);
    if(savedDetailReason)report.failureDiagnostic.savedDetailReason=savedDetailReason;
    throw error;
  }finally{
    clearTimeout(totalTimer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await runEuropeLocalLive();}catch{process.exitCode=1;}
}
