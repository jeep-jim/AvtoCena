import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY,checkedEuropeLocalTarget} from './europe-local-code-scope.mjs';
import {checkedEuropePreservedTargets,europeLocalLiveAcceptancePassed} from './europe-local-code-browser.mjs';

const ORIGIN='https://avtocena.com',CITY='Новокузнецк',MAX_BYTES=4*1024**2;
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('europe_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digits=value=>String(value).replace(/[^0-9]/g,'');
const ERROR_CODES=new Set(['binding','oracle_size','oracle','search','items','generation_headers','budget','origin','http',
  'response_size','health','warm','pagination','priced_detail','filter','detail_url','detail_identity','same_city_price',
  'overflow','page_error','report_binding','catalog_dom','gallery','gallery_count','gallery_selection'].map(code=>'europe_local_live_'+code));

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
    galleryImageCount:0,galleryViewports:[],
    productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,
    elapsedMs:0,checkedAt:new Date().toISOString()};
  let browser,budgetExceeded=false,phase='initial',viewport=null;
  const admit=()=>need(Date.now()<deadline&&report.apiRequests<32&&report.siteRequests<256,'budget');
  const totalTimer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},240000);totalTimer.unref();
  async function json(relative,{europe=true}={}) {
    admit();report.apiRequests++;report.siteRequests++;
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
    const car=selectEuropeLivePricedDetail([...first.items,...second.items]);
    need(car,'priced_detail');query.set('page','1');query.set('make',car.make);
    if(Number.isSafeInteger(car.year)&&car.year>=1886){query.set('yearFrom',String(car.year));query.set('yearTo',String(car.year));}
    phase='search_filter';const filtered=checkedEuropeLiveSearch(await json('/api/catalog/search?'+query),target);
    need(filtered.total<=first.total&&filtered.items.every(row=>row.make===car.make
      &&(!query.has('yearFrom')||row.year===car.year)),'filter');report.filterPassed=true;
    phase='browser_import';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright');
    const {chromium}=playwright.chromium?playwright:playwright.default;
    phase='browser_launch';browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,
      args:['--no-sandbox','--disable-dev-shm-usage']});
    for(const width of [390,1440]){
      viewport=width;phase='context';const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
      const page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);
      let pageErrors=0;page.on('pageerror',()=>{pageErrors++;});
      await context.route('**/*',async route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'
          ||url.pathname.startsWith('/api/')&&url.pathname!=='/api/catalog/search'
          ||url.pathname==='/api/catalog/search'&&url.searchParams.get('market')!=='europe'){
          await route.abort('blockedbyclient');return;
        }
        const api=url.pathname.startsWith('/api/');
        if(Date.now()>=deadline||report.siteRequests>=256||api&&report.apiRequests>=32){
          budgetExceeded=true;await route.abort('blockedbyclient');return;
        }
        report.siteRequests++;if(api)report.apiRequests++;await route.continue();
      });
      const catalogPage=async(params,expected)=>{
        const response=await page.goto(ORIGIN+'/cars/europe?'+params,{waitUntil:'domcontentloaded'});
        need(response?.status()===200,'catalog_dom');
        const list=page.locator('[data-catalog-loaded-count]').first();await list.waitFor({state:'attached'});
        need(Number(await list.getAttribute('data-catalog-total'))===expected.total,'catalog_dom');
        const ids=await list.locator('article a[href*="/cars/offer/"]').evaluateAll(links=>[...new Set(links.map(link=>{
          try{return new URL(link.href).pathname.match(/^\/cars\/offer\/([a-f0-9]{24})(?:\/|$)/)?.[1];}catch{return null;}
        }).filter(Boolean))]);
        need(same([...ids].sort(),expected.items.map(row=>row.id).sort()),'catalog_dom');
      };
      phase='catalog_navigation';await catalogPage(new URLSearchParams({market:'europe',city:CITY,pageSize:'24',page:'1',preparedCut:target.generationId}),first);
      phase='filtered_catalog_navigation';await catalogPage(query,filtered);
      phase='detail_navigation';const navigation=await page.goto(ORIGIN+'/cars/offer/'+car.id+'?'
        +new URLSearchParams({market:'europe',city:CITY,preparedCut:target.generationId}),{waitUntil:'domcontentloaded'});
      const current=new URL(page.url());need(navigation?.status()===200&&current.origin===ORIGIN
        &&europeLiveDetailPathMatches(current.pathname,car.id)&&current.searchParams.get('city')===CITY
        &&current.searchParams.get('preparedCut')===target.generationId,'detail_url');
      phase='detail_identity';const main=page.locator('main[data-offer-id="'+car.id+'"]');await main.waitFor({state:'visible'});
      need((await main.locator('h1').innerText()).trim().length>0
        &&await main.getAttribute('data-prepared-europe-generation')===target.generationId,'detail_identity');
      phase='detail_price';need(Number(await main.getAttribute('data-offer-price-rub'))===car.totalRub
        &&digits(await main.locator('.ac-offer-price-panel').first().innerText()).includes(String(Math.round(car.totalRub))),'same_city_price');
      phase='gallery_count';need(Number(await main.getAttribute('data-offer-gallery-count'))===car.galleryImageCount,'gallery_count');
      const rails=await main.locator('[data-gallery-thumbnail-rail]').evaluateAll(nodes=>nodes.filter(node=>node.clientWidth>0&&node.clientHeight>0)
        .map(node=>node.querySelectorAll('button[aria-label^="Открыть фото "]').length));
      need(rails.length===1&&rails[0]===car.galleryImageCount,'gallery_count');
      const rail=main.locator('[data-gallery-thumbnail-rail]:visible').first();
      const last=rail.getByRole('button',{name:'Открыть фото '+car.galleryImageCount,exact:true});
      phase='gallery_selection';await last.click();
      await page.waitForFunction(({id,count})=>document.querySelector('main[data-offer-id="'+id+'"] [data-gallery-thumbnail-rail] button[aria-label="Открыть фото '+count+'"]')
        ?.getAttribute('aria-pressed')==='true',{id:car.id,count:car.galleryImageCount});
      need(await last.getAttribute('aria-pressed')==='true','gallery_selection');
      need((await main.getByRole('button',{name:'Открыть фотографии автомобиля',exact:true}).innerText()).includes(car.galleryImageCount+' / '+car.galleryImageCount),'gallery_selection');
      report.galleryViewports.push(width);report.galleryImageCount=car.galleryImageCount;
      phase='overflow';need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');
      need(pageErrors===0,'page_error');await context.close();
    }
    report.identityPassed=true;phase='final_health';await health();need(!budgetExceeded,'budget');
    report.sameCityDetailPassed=true;report.generationPinnedPassed=true;report.readOnlyBrowserFence=true;report.allPhotosPassed=true;
    report.passed=true;report.timingObserved=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    phase='report_binding';need(europeLocalLiveAcceptancePassed(report,{runtimeSha,nonce,
      generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),europeTarget:target,...preserved,
      startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
    return report;
  }catch(error){
    const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;
    report.failureDiagnostic={version:1,kind:'europe-local-browser-failure-v1',phase,viewport,
      errorCode:ERROR_CODES.has(message)?message:'europe_local_live_operation_failed'};
    throw error;
  }finally{
    clearTimeout(totalTimer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await runEuropeLocalLive();}catch{process.exitCode=1;}
}
