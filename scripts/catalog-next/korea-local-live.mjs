import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {KOREA_LOCAL_CODE_SCOPE,KOREA_LOCAL_TIMING_POLICY,checkedKoreaLocalTarget} from './korea-local-code-scope.mjs';
import {koreaLocalLiveAcceptancePassed} from './korea-local-code-browser.mjs';
import {createKoreaLiveDiagnostics,koreaLiveDetailPathMatches,koreaLiveReportTriggerReady} from './korea-local-live-diagnostics.mjs';
const ORIGIN='https://avtocena.com', CITY='Новокузнецк', MAX_BYTES=4*1024**2;
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('korea_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digits=value=>String(value).replace(/[^0-9]/g,'');
export function checkedKoreaLiveSearch(value,target) {
  const observedAt=value?.preparedKorea?.sourceObservedAt;
  need(typeof observedAt==='string' && Number.isFinite(Date.parse(observedAt))
    && value?.ok===true && value.generationId===target.generationId
    && value.preparedKorea?.generationId===target.generationId && value.preparedKorea?.manifestSha256===target.manifestSha256
    && Number.isSafeInteger(value.total) && value.total>0 && Array.isArray(value.items) && value.items.length>0
    && value.items.length<=24 && new Set(value.items.map(row=>row.id)).size===value.items.length
    && !['partial','stale','interrupted','countIncomplete'].some(key=>value[key]===true),'search');
  const maximumYear=new Date(observedAt).getUTCFullYear()+1;
  need(value.items.every(row=>/^[a-f0-9]{24}$/.test(row.id||'') && row.market==='korea' && row.paidEncar===true
    && (!Object.hasOwn(row,'sourceOfferId') || typeof row.sourceOfferId==='string' && /^[0-9]{6,10}$/.test(row.sourceOfferId)
      && hash('encar_direct:'+row.sourceOfferId).slice(0,24)===row.id)
    && Number.isSafeInteger(row.year) && row.year>=2015 && row.year<=maximumYear
    && row.preparedKoreaSelection?.generationId===target.generationId
    && row.preparedKoreaSelection?.city===CITY),'items');
  return value;
}
export function checkedKoreaLiveReport(value,{offerId,kind,expectedLot=null,target,requestUrl,headers}) {
  const url=new URL(requestUrl);
  need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&url.pathname==='/api/catalog/korea-report'
    && same([...url.searchParams.keys()].sort(),['id','kind','lot','preparedCut'])
    && url.searchParams.get('id')===offerId&&url.searchParams.get('kind')===kind
    && url.searchParams.get('preparedCut')===target.generationId,'report_request');
  need(headers.get('x-avtocena-korea-generation')===target.generationId
    && headers.get('x-avtocena-korea-manifest')===target.manifestSha256,'generation_headers');
  need(value?.version===3&&value.provider==='auto_api_encar'&&value.offerId===offerId&&value.kind===kind
    && typeof value.lot==='string'&&/^[0-9]{6,10}$/.test(value.lot)
    && hash('encar_direct:'+value.lot).slice(0,24)===offerId
    && (expectedLot===null||value.lot===expectedLot),'report_identity');
  need(url.searchParams.get('lot')===value.lot,'report_request');
  return value.lot;
}

/** A visible server-rendered button is not proof that React owns its click.
 * Bind readiness to the exact element subsequently clicked once. The existing
 * 20s action bound and the original overall deadline both remain in force. */
export async function waitForKoreaReportTriggerReady(trigger,{deadline,now=Date.now}={}){
  need(Number.isFinite(deadline)&&typeof now==='function','trigger_readiness');
  const until=Math.min(deadline,now()+20000);
  const remaining=()=>{const value=until-now();need(value>0,'budget');return value;};
  let handle,ready;
  try{
    handle=await trigger.elementHandle({timeout:remaining()});need(handle,'trigger_readiness');
    ready=await trigger.page().waitForFunction(koreaLiveReportTriggerReady,handle,{timeout:remaining()});
    return handle;
  }catch(error){await handle?.dispose().catch(()=>{});throw error;}
  finally{await ready?.dispose().catch(()=>{});}
}
export async function runKoreaLocalLive({environment=process.env,fetcher=globalThis.fetch}={}) {
  const started=Date.now(),deadline=started+240000;
  const runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
  need(/^[a-f0-9]{40}$/.test(runtimeSha||'') && /^[a-f0-9]{32}$/.test(nonce||''),'binding');
  const target=checkedKoreaLocalTarget({generationId:environment.KOREA_GENERATION_ID,manifestSha256:environment.KOREA_MANIFEST_SHA256});
  const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
  const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
  const report={version:1,kind:'korea-local-browser-v1',codeScope:KOREA_LOCAL_CODE_SCOPE,release:runtimeSha,nonce,
    generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),koreaTarget:target,
    timingPolicy:KOREA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:false,
    passed:false,catalogPassed:false,filterPassed:false,paginationPassed:false,sameCityDetailPassed:false,
    historyPassed:false,inspectionPassed:false,identityPassed:false,readOnlyBrowserFence:false,generationPinnedPassed:false,
    productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,elapsedMs:0,checkedAt:new Date().toISOString()};
  let browser,budgetExceeded=false,currentPage,currentDetailPath;
  const diagnostics=createKoreaLiveDiagnostics();
  const observeNavigation=()=>{
    if(!currentPage||!currentDetailPath)return;
    try{
      const url=new URL(currentPage.url());
      diagnostics.navigation({originMatches:url.origin===ORIGIN,pathMatches:koreaLiveDetailPathMatches(url.pathname,currentDetailPath),
        cityMatches:url.searchParams.get('city')===CITY,cutMatches:url.searchParams.get('preparedCut')===target.generationId});
    }catch{/* Diagnostics never replace the original browser failure. */}
  };
  const admit=()=>need(Date.now()<deadline&&report.apiRequests<32&&report.siteRequests<256,'budget');
  const totalTimer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},240000);
  totalTimer.unref();
  const pinned=headers=>need(headers.get('x-avtocena-korea-generation')===target.generationId
    && headers.get('x-avtocena-korea-manifest')===target.manifestSha256,'generation_headers');
  async function json(relative,{korea=true}={}) {
    admit();report.apiRequests++;report.siteRequests++;
    const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password,'origin');
    const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',
      signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
    need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
    if(korea)pinned(response.headers);
    const chunks=[];let bytes=0;
    for await(const chunk of response.body||[]){bytes+=chunk.byteLength;need(bytes<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
    return JSON.parse(Buffer.concat(chunks,bytes));
  }
  async function health(){const value=await json('/api/health',{korea:false});need(value.ok===true&&value.releaseSha===runtimeSha
    &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');}
  const query=new URLSearchParams({market:'korea',city:CITY,pageSize:'24',page:'1'});
  try {
    diagnostics.phase('health');
    await health();
    diagnostics.phase('search_first');
    const first=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),target);
    diagnostics.phase('search_warm');
    const warm=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),target);
    need(first.total===warm.total&&same(first.items.map(x=>[x.id,x.totalRub]),warm.items.map(x=>[x.id,x.totalRub])),'warm');
    need(first.total>24&&first.items.length===24,'pagination_coverage');
    query.set('page','2');query.set('preparedCut',target.generationId);
    diagnostics.phase('search_page2');
    const second=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),target);
    need(second.total===first.total&&second.page===2&&second.items.every(row=>!first.items.some(old=>old.id===row.id)),'pagination');
    report.catalogPassed=true;report.paginationPassed=true;
    const car=first.items.find(row=>Number.isFinite(row.totalRub)&&row.totalRub>0&&typeof row.make==='string'&&row.make);
    need(car,'priced_detail');
    query.set('page','1');query.set('make',car.make);query.set('yearFrom','2015');query.set('yearTo',String(car.year));
    diagnostics.phase('search_filter');
    const filtered=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),target);
    need(filtered.total<=first.total&&filtered.items.every(row=>row.make===car.make&&row.year<=car.year),'filter');
    report.filterPassed=true;
    diagnostics.phase('browser_import');
    const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright');const {chromium}=playwright.chromium?playwright:playwright.default;
    diagnostics.phase('browser_launch');
    browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
    let verifiedLot=null;
    for(const width of [390,1440]){
      diagnostics.phase('context_create',width);currentPage=undefined;currentDetailPath=undefined;
      const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
      const page=await context.newPage();currentPage=page;page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);
      const errors=[];page.on('pageerror',error=>{if(errors.length===0)errors.push('page_error');diagnostics.pageError(error);});
      page.on('response',response=>{
        try{
          const request=response.request();
          if(request.resourceType()==='script'&&new URL(response.url()).origin===ORIGIN)diagnostics.scriptResponse(response.status());
          if(request.isNavigationRequest()&&response.frame()===page.mainFrame())diagnostics.navigation({status:response.status()});
        }
        catch{/* A diagnostic event cannot affect acceptance or request handling. */}
      });
      page.on('requestfailed',request=>{
        try{if(request.resourceType()==='script'&&new URL(request.url()).origin===ORIGIN)diagnostics.scriptFailed();}
        catch{/* Do not inspect/export a failure message, URL or response body. */}
      });
      await context.route('**/*',async route=>{
        const request=route.request(),url=new URL(request.url());
        // Block telemetry, images, other-market APIs and all writes. There is
        // no cookie/auth/provider capability and no response substitution.
        if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'
          ||url.pathname.startsWith('/api/')&&!['/api/catalog/korea-report','/api/catalog/search'].includes(url.pathname)){
          diagnostics.blocked(url.origin!==ORIGIN?'external':!['GET','HEAD'].includes(request.method())?'method':request.resourceType()==='image'?'image':'api');
          await route.abort('blockedbyclient');return;
        }
        if(url.pathname==='/api/catalog/search'&&url.searchParams.get('market')!=='korea'){diagnostics.blocked('other_market_search');await route.abort('blockedbyclient');return;}
        const api=url.pathname.startsWith('/api/');
        if(Date.now()>=deadline||report.siteRequests>=256||api&&report.apiRequests>=32){
          diagnostics.blocked('budget');
          budgetExceeded=true;await route.abort('blockedbyclient');return;
        }
        report.siteRequests++;if(api)report.apiRequests++;
        await route.continue();
      });
      currentDetailPath='/cars/offer/'+car.id;
      const detail='/cars/offer/'+car.id+'?'+new URLSearchParams({market:'korea',city:CITY,preparedCut:target.generationId});
      diagnostics.phase('detail_navigation',width);
      const navigation=await page.goto(ORIGIN+detail,{waitUntil:'domcontentloaded'});
      diagnostics.navigation({status:navigation?.status()});observeNavigation();
      diagnostics.phase('detail_url',width);
      need(new URL(page.url()).searchParams.get('city')===CITY&&new URL(page.url()).searchParams.get('preparedCut')===target.generationId,'detail_url');
      diagnostics.phase('detail_trigger',width);
      const trigger=page.locator('[data-korea-report-trigger]:visible');await trigger.waitFor();
      diagnostics.phase('detail_trigger_ready',width);
      const readyTrigger=await waitForKoreaReportTriggerReady(trigger,{deadline});
      try{
        diagnostics.phase('detail_price',width);
        const body=await page.locator('body').innerText();need(digits(body).includes(String(Math.round(car.totalRub))),'same_city_price');
        diagnostics.phase('detail_trigger_click',width);
        await readyTrigger.click();
      }finally{await readyTrigger.dispose().catch(()=>{});}
      const panel=page.locator('[data-paid-korea-report-panel]:visible');
      diagnostics.phase('detail_panel',width);await panel.waitFor();
      for(const kind of ['history','inspection']){
        diagnostics.phase('report_button',width,kind);
        admit();
        const section=panel.locator('[data-korea-report-section="'+kind+'"]');
        const responsePromise=page.waitForResponse(response=>{const url=new URL(response.url());return url.origin===ORIGIN&&url.pathname==='/api/catalog/korea-report'&&url.searchParams.get('kind')===kind;});
        // A failed click must still reach bounded failure capture if the
        // already-started response wait rejects while the browser is closing.
        void responsePromise.catch(()=>{});
        await section.getByRole('button',{name:kind==='history'?'Страховая история':'Осмотр автомобиля',exact:true}).click();
        diagnostics.phase('report_response',width,kind);
        const response=await responsePromise;
        need(response.status()===200,'report_http');const headers=new Headers(await response.allHeaders());pinned(headers);
        const raw=await response.body();need(raw.length>0&&raw.length<=MAX_BYTES,'report_size');const value=JSON.parse(raw);
        diagnostics.phase('report_identity',width,kind);
        verifiedLot=checkedKoreaLiveReport(value,{offerId:car.id,kind,expectedLot:verifiedLot,target,
          requestUrl:response.url(),headers});
        diagnostics.phase('report_render',width,kind);
        if(kind==='history'){
          if(value.history===null)await section.getByText('Сведения о страховой истории не предоставлены.',{exact:true}).waitFor();
          else {await section.locator('[data-paid-korea-history]').waitFor();for(const key of ['own','other']){
            const number=value.history[key+'_damage_count'];const rendered=await section.locator('[data-paid-korea-count="'+key+'"]').innerText();
            need(number===null?rendered==='Нет данных':digits(rendered)===String(number),'history_counts');
          }}
          report.historyPassed=true;
        }else{
          await section.locator('[data-paid-korea-inspection], [role="status"]').first().waitFor();report.inspectionPassed=true;
        }
        need(await section.getByText('Не удалось загрузить отчёт. Попробуйте ещё раз позже.',{exact:true}).count()===0,'report_render');
      }
      diagnostics.phase('viewport_overflow',width);
      need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');
      diagnostics.phase('viewport_page_errors',width);
      need(errors.length===0,'page_error');await context.close();
    }
    report.identityPassed=true;
    diagnostics.phase('final_health');await health();diagnostics.phase('final_budget');need(!budgetExceeded,'budget');
    report.sameCityDetailPassed=true;report.generationPinnedPassed=true;report.readOnlyBrowserFence=true;
    report.passed=true;report.timingObserved=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    diagnostics.phase('report_binding');
    need(koreaLocalLiveAcceptancePassed(report,{runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,
      oracleSha256:hash(oracleRaw),koreaTarget:target,startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
    return report;
  }catch(error){
    observeNavigation();
    try{report.failureDiagnostic=await diagnostics.failure(error,{page:currentPage,deadline});}
    catch{report.failureDiagnostic={version:1,kind:'korea-local-browser-failure-v1',snapshot:{status:'failed',reason:'capture_unavailable'}};}
    throw error;
  }finally{
    clearTimeout(totalTimer);await browser?.close();report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await runKoreaLocalLive();}catch{process.exitCode=1;}
}
