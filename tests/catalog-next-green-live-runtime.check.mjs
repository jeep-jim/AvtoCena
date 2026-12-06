/** Complete observer control-flow regression against the exact pinned SQLite
 * reader and public Green API DTO. Browser transport/DOM witnesses below are
 * explicit offline traces, not Chromium or production acceptance evidence.
 * The separate real-component browser gate exercises rendering/hydration. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {GREEN_LOCAL_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {runGreenLocalLive} from '../scripts/catalog-next/green-local-live.mjs';

const runtimeRoot=path.resolve(process.argv[2]||''),controllerRoot=fileURLToPath(new URL('..',import.meta.url));
assert.equal(await fs.realpath(runtimeRoot),runtimeRoot);
assert.deepEqual(execFileSync('/usr/bin/git',['rev-parse','HEAD','HEAD^{tree}'],{cwd:runtimeRoot,encoding:'utf8'}).trim().split('\n'),
 [GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeTree]);
execFileSync('/usr/bin/git',['diff','--quiet','HEAD','--'],{cwd:runtimeRoot});
const runtimeFile=name=>pathToFileURL(path.join(runtimeRoot,name)).href,hash=value=>createHash('sha256').update(value).digest('hex');
const ORIGIN='https://avtocena.com',CITY='Красноярск',KEY=Symbol.for('avtocena.green.live.offline-trace.v1');
const previousRoot=process.env.CATALOG_GREEN_LOCAL_ROOT,previousDirectory=process.cwd(),previousFetch=globalThis.fetch;
const cleanups=[],cases=[];let reader,storage,previousRead,mutableReads=0,networkRequests=0;
const directory=await fs.mkdtemp(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'green-live-runtime-flow-'));
await fs.chmod(directory,0o700);cleanups.push(()=>fs.rm(directory,{recursive:true,force:true}));
try{
 process.chdir(runtimeRoot);await import(runtimeFile('tests/helpers/server-only-hook.mjs'));
 const fixture=await import(runtimeFile('tests/helpers/green-local-reader-fixture.mjs'));
 reader=await import(runtimeFile('apps/web/lib/catalog/green-local-reader.ts'));
 const {readGreenCornerSelection,publicGreenOffer}=await import(runtimeFile('apps/web/lib/catalog/green-corner.ts'));
 const {offerCardPath}=await import(runtimeFile('apps/web/lib/catalog/offer-url.ts'));
 const {getJsonStorage}=await import(runtimeFile('apps/web/lib/data.ts'));
 storage=getJsonStorage();previousRead=storage.readJson;
 storage.readJson=async()=>{mutableReads++;throw Error('green_live_runtime_mutable_read_forbidden');};
 globalThis.fetch=async()=>{networkRequests++;throw Error('green_live_runtime_network_forbidden');};
 const full=await fixture.writeGreenFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'full'),count:40,fractionalRub:0.4});
 const empty=await fixture.writeGreenFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'empty'),count:0,generationId:'gen_green_20_1'});
 for(const value of [full,empty])await fixture.acceptGreenFixture(value.root,value);
 // Keep the real reader ordering, but make its entire first page unpriced.
 // The selected priced detail must therefore be reached from the real page 2.
 process.env.CATALOG_GREEN_LOCAL_ROOT=full.root;
 const firstPage=await reader.searchLocalGreen({city:CITY,page:1,pageSize:24},{clampPage:false});
 const unpricedIds=new Set(firstPage.items.map(row=>row.id)),pageTwoArgs=fixture.greenFixtureInputs(40,{fractionalRub:0.4});
 for(const offer of pageTwoArgs.preparedBatch.offers)if(unpricedIds.has(offer.id)){
  delete offer.savedCalculationPreview;delete offer.japanDeliveredPreview;
  delete pageTwoArgs.preparedBatch.calculations[offer.id];
  const prices=pageTwoArgs.preparedBatch.cityPrices[offer.id];prices.baseRub=null;prices.patches={};
  for(const city of Object.keys(prices.values)){prices.values[city]=null;prices.legacyBudgetValues[city]=null;}
  const disposition=pageTwoArgs.preparedBatch.dispositions.find(row=>row.id===offer.id);
  Object.assign(disposition,{state:offer.sellerPriceRub?'seller_only':'unpriced',reason:'needs_data',missing:['power_hp']});
 }
 const {buildGreenGeneration}=await import(runtimeFile('scripts/catalog-next/green-generation.mjs'));
 const pageTwoRoot=path.join(directory,'page-two'),pageTwoOutput=path.join(pageTwoRoot,'generations','gen_green_21_1');
 await fs.mkdir(path.dirname(pageTwoOutput),{recursive:true});
 const pageTwo={...pageTwoArgs,...await buildGreenGeneration({...pageTwoArgs,generationId:'gen_green_21_1',outputDirectory:pageTwoOutput}),root:pageTwoRoot,outputDirectory:pageTwoOutput};
 await fixture.acceptGreenFixture(pageTwo.root,pageTwo);await reader.resetLocalGreenReaderForTests();
 const moduleFile=path.join(directory,'playwright-offline-trace.mjs');
 await fs.writeFile(moduleFile,"export const chromium={launch:options=>globalThis[Symbol.for('avtocena.green.live.offline-trace.v1')].launch(options)};\n");
 const oracle={runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,generationManifestSha256:'a'.repeat(64)};
 const oracleBytes=Buffer.from(JSON.stringify(oracle)+'\n'),oraclePath=path.join(directory,'oracle.json');await fs.writeFile(oraclePath,oracleBytes);

 async function api(url){
  const params=Object.fromEntries(url.searchParams),page=Number(params.page||1),pageSize=Math.min(48,Number(params.pageSize)||24);
  const result=await readGreenCornerSelection(params,false,pageSize);
  // Same route transformation and serialization as the pinned endpoint.
  // In particular this uses publicGreenOffer, not generic publicOffer.
  return JSON.parse(JSON.stringify({ok:true,items:result.items.map(publicGreenOffer),total:result.total,page,pageSize,
   hasMore:page*pageSize<result.total,generationId:result.preparedGreen.generationId,preparedGreen:result.preparedGreen}));
 }
 function transport({target,scenario,assetsPerNavigation=42}){
  const trace=[],denied=[],listeners=new Map(),history=[];let current=null,view=null,width=390,routeHandler,contextCount=0,browserClosed=false;
  let pendingBackCommit=null,pendingBackTimer,lastDetailUrl;
  let filterOpen=false,filterText='',committedYear='',lastNavigation=null,lastNavigationWidth=null;
  const loadedDetails=new Set();
  const fault=name=>scenario===name||scenario===name+'-'+width;
  // Pinned catalog-sidebar.css hides the desktop settings button, while the
  // unconditional AdvancedFields section exposes the year input directly.
  const yearInputVisible=()=>width===390?filterOpen:!fault('empty-hidden-desktop-input');
  const witness=()=>{assert(view,'a real saved reader view must precede DOM observation');return view;};
  const selectedLink=selector=>{
   const id=selector.match(/\/cars\/offer\/(green-\d+)/)?.[1],offer=witness().result?.items.find(row=>row.id===id);
   assert(offer,'the selected actual card must exist on the opened catalog page');
   const url=new URL(offerCardPath(offer),ORIGIN);
   if(scenario==='link-wrong-cut')url.searchParams.set('preparedCut','gen_green_999_1');
   if(scenario==='link-wrong-city')url.searchParams.set('city','Москва');
   if(scenario==='link-foreign-origin')url.hostname='foreign.invalid';
   if(scenario==='link-duplicate-query')url.searchParams.append('preparedCut',target.generationId);
   if(scenario==='link-id-prefix')url.pathname=url.pathname.replace(id,id+'0');
   return url.origin===ORIGIN?url.pathname+url.search:url.href;
  };
  const locator=(kind,selector='')=>({
   first(){return this;},
   async waitFor({state}){assert.equal(state,'visible');const value=witness();
    assert.equal(kind==='catalog'||kind==='link'?value.kind==='catalog':kind==='detail'?value.kind==='detail':true,true);
    if(kind==='catalog')assert(selector.includes(target.generationId));
    if(kind==='link')selectedLink(selector);
    if(kind==='detail')assert(selector.includes(value.offer.id));
    if(kind==='year-input')assert(yearInputVisible());
    trace.push({kind:'visible',view:kind,width});
   },
   locator(next){return locator(next==='[data-catalog-total]'?'total':next==='h1'?'title':next==='.ac-offer-price-panel'?'price':next.includes('article')?'articles':next,next);},
   getByRole(role,options){assert.equal(kind,'filter-form');assert.equal(role,'button');assert.deepEqual(options,{name:'Показать автомобили',exact:true});return locator('show-cars');},
   async getAttribute(name){const value=witness();trace.push({kind:'attribute',name,width});
    if(name==='href'){assert.equal(kind,'link');return selectedLink(selector);}
    if(name==='aria-expanded'){assert.equal(kind,'expand-filters');return 'false';}
    if(name==='data-green-manifest')return scenario==='desktop-manifest'&&width===1440||lastNavigationWidth===width&&fault('empty-'+lastNavigation+'-manifest')?'f'.repeat(64):target.manifestSha256;
    if(name==='data-catalog-total')return String(value.result.total+(scenario==='desktop-total'&&width===1440||lastNavigationWidth===width&&fault('empty-'+lastNavigation+'-total')?1:0));
    if(name==='data-offer-price-rub')return String(value.offer.preparedGreenCalculation.calculation.totalRub+(scenario==='desktop-price'&&width===1440?1:0));
    assert.fail('unplanned DOM attribute '+name);
   },
   async innerText(){const value=witness();if(kind==='title')return value.offer.make+' '+value.offer.model;
    if(kind==='price')return 'Под ключ '+Math.round(value.offer.preparedGreenCalculation.calculation.totalRub).toLocaleString('ru-RU')+' ₽';
    return 'Цена по запросу';
   },
   async count(){assert.equal(kind,'articles');return witness().result.items.length+(lastNavigationWidth===width&&fault('empty-'+lastNavigation+'-cards')?1:0);},
   async fill(value){assert.equal(kind,'year-input');assert.equal(value,'2007');assert(trace.some(row=>row.kind==='hydrated-input'&&row.width===width));
    assert(yearInputVisible());filterText=value;trace.push({kind:'filter-fill',width});},
   async press(key){assert.equal(kind,'year-input');assert.equal(width,1440,'mobile must close its actual overlay before applying the query');assert.equal(key,'Enter');return applyFilter();},
   async click(){
    if(kind==='open-filters'){assert.equal(width,390);assert.equal(filterOpen,false);filterOpen=true;
     history.push({url:current,document:false,overlay:true});trace.push({kind:'filter-open',width});return;}
    if(kind==='expand-filters')assert.fail('the pinned desktop settings button is hidden and cannot be clicked');
    if(kind==='show-cars'){assert.equal(width,390);assert.equal(filterOpen,true);assert.equal(history.at(-1).overlay,true);
     // Explicitly model the runtime's normal pointer-blur/close coalescing.
     // Only the separate Chromium gate can prove its actual event timing.
     filterOpen=false;history.pop();trace.push({kind:'filter-close',width});return applyFilter();}
    assert.equal(kind,'link');assert(trace.some(row=>row.kind==='hydrated-link'&&row.width===width));
    const url=new URL(selectedLink(selector),ORIGIN).href;history.push({url,document:false});return navigate(url,'click',{document:false});}
  });
  async function applyFilter(){
   assert.equal(filterText,'2007');assert.equal(filterOpen,false);assert(!history.at(-1).overlay);
   committedYear=fault('empty-filter-no-commit')?'':filterText;
   const url=new URL(current);url.searchParams.delete('page');if(committedYear)url.searchParams.set('yearTo',committedYear);
   if(fault('empty-filter-wrong-year'))url.searchParams.set('yearTo','2008');
   if(fault('empty-filter-wrong-cut'))url.searchParams.set('preparedCut','gen_green_999_1');
   if(fault('empty-filter-wrong-city'))url.searchParams.set('city','Москва');
   if(fault('empty-filter-duplicate-cut'))url.searchParams.append('preparedCut',target.generationId);
   if(fault('empty-filter-extra-query'))url.searchParams.set('unreviewed','1');
   if(fault('empty-filter-fragment'))url.hash='unreviewed';
   history.push({url:url.href,document:false});return navigate(url.href,'filter',{document:false});
  }
  async function request(url,{method='GET',resourceType='script',required=true}={}){
   let disposition=null;
   await routeHandler({request:()=>({url:()=>url,method:()=>method,resourceType:()=>resourceType}),
    abort:async()=>{disposition='aborted';denied.push({url,method,resourceType});},continue:async()=>{disposition='continued';}});
   assert(disposition);if(required&&disposition==='aborted')throw Error('PRIVATE_PLAYWRIGHT_ABORT_URL');return disposition;
  }
  function detailResponse(url,{document=false,late=false}={}){
   if(scenario==='detail-http-missing')return;
   const observed=new URL(url);let status=200,type=document?'text/html; charset=utf-8':'text/x-component',method='GET';
   if(!document)observed.searchParams.set('_rsc','fixture1');
   if(late||scenario==='detail-http-status'||scenario==='desktop-http-failure'&&width===1440)status=500;
   if(scenario==='detail-http-mime')type='application/json';
   if(scenario==='detail-http-head')method='HEAD';
   if(scenario==='detail-http-wrong-cut')observed.searchParams.set('preparedCut','gen_green_999_1');
   if(scenario==='detail-http-wrong-path')observed.pathname+='-other';
   listeners.get('response')?.({url:()=>observed.href,status:()=>status,headers:()=>({'content-type':type}),request:()=>({method:()=>method})});
   trace.push({kind:'detail-response',width,status});
  }
  async function navigate(url,kind,{document=true}={}){
   const parsed=new URL(url);lastNavigation=kind;lastNavigationWidth=width;trace.push({kind,width,path:parsed.pathname});
   if(scenario==='operation-error'&&kind==='back'&&width===1440)throw Error('PRIVATE_OTHER_PLAYWRIGHT_EXCEPTION');
   if(document){
    await request(url,{resourceType:'document'});
    for(let n=0;n<assetsPerNavigation;n++)await request(ORIGIN+'/_next/static/chunks/offline-'+n+'.js');
   }else if(kind==='click'&&(!loadedDetails.has(parsed.pathname)||scenario==='desktop-http-failure'&&width===1440)){
    await request(url+'&_rsc=fixture1',{resourceType:'fetch'});
    for(let n=0;n<8;n++)await request(ORIGIN+'/_next/static/chunks/detail-client-'+n+'.js');
   }else if(kind==='back'||kind==='filter')await request(url+'&_rsc=fixture1',{resourceType:'fetch'});
   // An unexpected asset cascade must still hit the unchanged site fence,
   // even when normal customer navigation avoids full document reloads.
   if(scenario==='site-budget'&&kind==='back'&&width===1440)
    for(let n=0;n<260;n++)await request(ORIGIN+'/_next/static/chunks/back-cascade-'+n+'.js');
   if(scenario==='late-detail-http-failure'&&kind==='back'&&width===1440)detailResponse(lastDetailUrl,{late:true});
   current=url;
   if(parsed.pathname==='/cars/green'){
    // Faulted URL ownership must reach the observer predicate; it cannot make
    // the real reader consume a foreign generation during this offline test.
    const readerUrl=new URL(parsed);readerUrl.searchParams.set('preparedCut',target.generationId);
    view={kind:'catalog',result:await api(readerUrl)};
   }
   else{
    const id=parsed.pathname.match(/^\/cars\/offer\/(green-\d+)(?:\/|$)/)?.[1],result=await reader.readLocalGreenOffer(id,parsed.searchParams.get('city'),parsed.searchParams.get('preparedCut'));
    assert(result?.offer);view={kind:'detail',offer:result.offer};
    lastDetailUrl=url;
    if(document||!loadedDetails.has(parsed.pathname)||scenario==='desktop-http-failure'&&width===1440)detailResponse(url,{document});
    loadedDetails.add(parsed.pathname);
   }
   return {status:()=>200};
  }
  const page={setDefaultTimeout(value){assert.equal(value,20000);},setDefaultNavigationTimeout(value){assert.equal(value,45000);},
   on(name,fn){assert(['pageerror','response'].includes(name));listeners.set(name,fn);},url:()=>current,
   locator(selector){return locator(selector.includes('a[data-intent-prefetch')?'link':selector.startsWith('[data-green-generation')?'catalog':selector.startsWith('main[')?'detail'
    :selector.includes('input[aria-label="Год: до"]')?'year-input':selector.includes('button[aria-label="Открыть фильтры"]')?'open-filters'
    :selector.includes('button[aria-label="Расширенные фильтры"]')?'expand-filters':selector.startsWith('form')?'filter-form':selector,selector);},
   async goto(url){assert.equal(history.length,0,'only the first catalog may use a full page.goto');history.push({url,document:true});return navigate(url,'goto');},
   async goBack(){
    assert(history.length>=2);const departure=history.pop(),previous=current,response=await navigate(history.at(-1).url,'back',{document:departure.document});
    committedYear='';filterText='';
    if(fault('empty-back-filter-stuck'))current=previous;
    // Model a traversal whose navigation promise settles before the browser
    // publishes its final URL. The commit is independent of any observer wait.
    if(scenario===(width===390?'mobile-back-url-pending':'desktop-back-url-pending')){
     const destination=current;current=previous;
     pendingBackCommit=new Promise(resolve=>{pendingBackTimer=setTimeout(()=>{
      current=destination;trace.push({kind:'back-url-committed',width});resolve();
     },0);});
    }
    if(width===1440){
     if(scenario==='desktop-back-detail')current=previous;
     if(scenario==='desktop-back-canonical-detail'){const wrong=new URL(previous);wrong.pathname+='/bmw-x5m-2025';current=wrong.href;}
     if(scenario==='desktop-back-wrong-cut'){const wrong=new URL(current);wrong.searchParams.set('preparedCut','gen_green_999_1');current=wrong.href;}
     if(scenario==='desktop-back-foreign-origin'){const wrong=new URL(current);wrong.hostname='foreign.invalid';current=wrong.href;}
     if(scenario==='desktop-back-wrong-city'){const wrong=new URL(current);wrong.searchParams.set('city','Москва');current=wrong.href;}
     if(scenario==='desktop-back-wrong-page'){const wrong=new URL(current);wrong.searchParams.set('page','2');current=wrong.href;}
    }
    return response;
   },
   async waitForURL(predicate,{waitUntil,timeout}){
    assert.equal(waitUntil,'domcontentloaded');assert(Number.isFinite(timeout)&&timeout>0&&timeout<=20000);
    trace.push({kind:'url-wait',width});
    if(!predicate(new URL(current))&&pendingBackCommit)await pendingBackCommit;
    if(!predicate(new URL(current)))throw Error('PRIVATE_WRONG_HISTORY_WAIT_TIMEOUT');
   },
   async waitForFunction(predicate,selector,{timeout}){
    assert(Number.isFinite(timeout)&&timeout>0&&timeout<=20000);
    const previous=globalThis.document;
    try{
     if(typeof selector==='object'){
      assert.deepEqual(selector,{selector:'form.ac-catalog-filter-panel',yearTo:lastNavigation==='filter'?'2007':''});
      globalThis.document={querySelector:value=>{assert.equal(value,selector.selector);return {
       getAttribute:name=>{assert.equal(name,'aria-busy');return fault('empty-'+lastNavigation+'-pending')?'true':'false';},
       querySelector:value=>{assert.equal(value,'input[name="yearTo"]');return {value:fault('empty-'+lastNavigation+'-stale-value')?'2008':committedYear};}
      };}};
      if(!predicate(selector))throw Error('PRIVATE_FILTER_ACK_TIMEOUT');
      trace.push({kind:'filter-ack',width,yearTo:selector.yearTo});
     }else if(selector.includes('input[aria-label="Год: до"]')){
      globalThis.document={querySelector:value=>{assert.equal(value,selector);return {'__reactProps$fixture':fault('empty-unhydrated-input')?{}:{onChange(){},onBlur(){}}};}};
      if(!predicate(selector))throw Error('PRIVATE_INPUT_HYDRATION_TIMEOUT');
      trace.push({kind:'hydrated-input',width});
     }else{
      selectedLink(selector);
      globalThis.document={querySelector:value=>{assert.equal(value,selector);return {'__reactProps$fixture':scenario==='unhydrated-link'?{}:{onClick(){}}};}};
      if(!predicate(selector))throw Error('PRIVATE_LINK_HYDRATION_TIMEOUT');
      trace.push({kind:'hydrated-link',width});
     }
    }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
   },
   async evaluate(){trace.push({kind:'overflow',width});return true;},
   async setViewportSize(value){assert.deepEqual(value,{width:1440,height:1000});assert.equal(witness().kind,'catalog');
    width=value.width;trace.push({kind:'resize',width});
    if(scenario==='page-error')listeners.get('pageerror')(Error('PRIVATE_PAGE_ERROR'));
    if(scenario==='api-budget')for(let n=0;n<28;n++)await request(ORIGIN+'/api/catalog/green?city='+encodeURIComponent(CITY)+'&page=1');
   }
  };
  const context={async newPage(){trace.push({kind:'page'});return page;},
   async route(pattern,fn){assert.equal(pattern,'**/*');routeHandler=fn;
    // The same read-only fence must reject these without spending the allowed
    // site/API request counters or ever contacting the external destinations.
    for(const [url,method,resourceType]of [[ORIGIN+'/api/catalog/green','POST','fetch'],['https://supplier.invalid/list','GET','fetch'],
     [ORIGIN+'/api/catalog/import','GET','fetch'],[ORIGIN+'/photo.jpg','GET','image']])
     assert.equal(await request(url,{method,resourceType,required:false}),'aborted');
   },async close(){trace.push({kind:'context-close'});}};
  return {trace,denied,contexts:()=>contextCount,closed:()=>browserClosed,
   async launch(options){assert.equal(options.headless,true);assert.deepEqual(options.args,['--no-sandbox','--disable-dev-shm-usage']);
    return {async newContext(options){contextCount++;assert.equal(options.serviceWorkers,'block');assert.equal(options.viewport.height,1000);
      width=options.viewport.width;trace.push({kind:'context',width});return context;},
     async close(){clearTimeout(pendingBackTimer);browserClosed=true;trace.push({kind:'browser-close'});}};
   }};
 }
 async function runCase(scenario,{saved=full,assetsPerNavigation=42,errorCode=null}={}){
  await reader.resetLocalGreenReaderForTests();process.env.CATALOG_GREEN_LOCAL_ROOT=saved.root;
  const target={generationId:saved.manifest.generationId,manifestSha256:saved.manifestSha256},driver=transport({target,scenario,assetsPerNavigation});
  globalThis[KEY]=driver;const output=path.join(directory,scenario+'.json');
  const environment={EXPECTED_RELEASE_SHA:oracle.runtimeSha,VERIFICATION_NONCE:'b'.repeat(32),GREEN_GENERATION_ID:target.generationId,
   GREEN_MANIFEST_SHA256:target.manifestSha256,GREEN_EXPECTED_ROWS:String(saved.manifest.rows),ORACLE_PATH:oraclePath,
   PLAYWRIGHT_MODULE:pathToFileURL(moduleFile).href,OUTPUT:output};
  const fetcher=async(url,options)=>{
   assert.equal(url.origin,ORIGIN);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
   assert.equal(options.cache,'no-store');assert(options.signal instanceof AbortSignal);
   const body=url.pathname==='/api/health'?{ok:true,releaseSha:oracle.runtimeSha,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}:await api(url);
   assert(['/api/health','/api/catalog/green'].includes(url.pathname));
   return new Response(JSON.stringify(body),{headers:{'content-type':'application/json','x-avtocena-green-generation':target.generationId,
    'x-avtocena-green-manifest':target.manifestSha256}});
  };
  if(errorCode)await assert.rejects(runGreenLocalLive({environment,fetcher}));else await runGreenLocalLive({environment,fetcher});
  const report=JSON.parse(await fs.readFile(output,'utf8'));
  assert.equal(driver.contexts(),1);assert.equal(driver.trace.filter(row=>row.kind==='page').length,1);assert.equal(driver.closed(),true);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|supplier\.invalid/);
  if(errorCode){assert.equal(report.passed,false);assert.equal(report.failureDiagnostic.errorCode,errorCode);
   if(scenario.startsWith('desktop-back-')){
    assert.equal(driver.trace.filter(row=>row.kind==='back').length,2,'wrong history never triggers an extra Back');
    assert.equal(report.backNavigationPassed,false);assert.equal(report.identityPassed,false);
   }
   if(scenario.startsWith('link-')||scenario==='unhydrated-link')assert.equal(report.detailClickAttempts,0);
   if(scenario.startsWith('empty-back-'))assert.equal(driver.trace.filter(row=>row.kind==='back').length,scenario.endsWith('-390')?1:2,'wrong empty history never triggers an extra Back');
   if(scenario.startsWith('empty-unhydrated-input'))assert.equal(driver.trace.filter(row=>row.kind==='filter-fill').length,scenario.endsWith('-390')?0:1);
   if(scenario==='empty-hidden-desktop-input'){
    assert.equal(report.failureDiagnostic.phase,'empty_filter_hydration');assert.equal(report.failureDiagnostic.viewport,1440);
    assert.equal(driver.trace.filter(row=>row.kind==='filter-fill').length,1);assert.equal(driver.trace.filter(row=>row.kind==='back').length,1);
   }
  }
  else{
   const populated=saved.manifest.rows!==0;
   assert.equal(report.passed,true);assert.equal(report.siteRequests,assetsPerNavigation+(populated?18:11));assert.equal(report.apiRequests,6);
   assert.equal(report.browserRequests.document,1);
   assert.equal(report.detailClickAttempts,populated?2:0);assert.equal(report.detailHttpResponses,populated?1:0);
   assert.equal(report.detailHttpFailures,0);
   assert.equal(report.catalogPage,scenario==='page-two-priced'?2:1);
   if(scenario==='page-two-priced')assert.equal(report.detailCase,'priced');
   const navigation=driver.trace.filter(row=>['goto','click','filter','back','resize'].includes(row.kind));
   assert.deepEqual(navigation.map(row=>[row.kind,row.width]),[['goto',390],[populated?'click':'filter',390],['back',390],['resize',1440],[populated?'click':'filter',1440],['back',1440]]);
   const catalogObservations=populated?[390,390,1440,1440]:[390,390,390,1440,1440,1440];
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-catalog-total').map(row=>row.width),catalogObservations);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-green-manifest').map(row=>row.width),catalogObservations);
   if(!populated){
    assert.deepEqual(driver.trace.filter(row=>row.kind==='filter-ack').map(row=>[row.width,row.yearTo]),[[390,'2007'],[390,''],[1440,'2007'],[1440,'']]);
    assert.deepEqual(driver.trace.filter(row=>['filter-open','filter-fill','filter-close','filter'].includes(row.kind)).map(row=>[row.kind,row.width]),
     [['filter-open',390],['filter-fill',390],['filter-close',390],['filter',390],['filter-fill',1440],['filter',1440]]);
   }
   assert.deepEqual(driver.trace.filter(row=>row.kind==='overflow').map(row=>row.width),[390,1440]);
   assert.equal(report.backNavigationPassed,true);assert.equal(report.generationPinnedPassed,true);assert.equal(report.emptyComplete,saved.manifest.rows===0);
   assert.equal(report.sameCityDetailPassed,saved.manifest.rows===0?null:true);
   if(scenario.endsWith('-back-url-pending'))assert.equal(driver.trace.filter(row=>row.kind==='back-url-committed').length,1);
  }
  const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
d=json.load(sys.stdin)
assert h.green_live_passed(d['report'],d['plan'],d['oracleSha256'],d['rows']) is d['expected']
print('passed')
`;
  assert.equal(execFileSync('python3',['-I','-B','-c',python,path.join(controllerRoot,'scripts/catalog-next/release-host.py')],
   {input:JSON.stringify({report,plan:{runtimeSha:oracle.runtimeSha,nonce:environment.VERIFICATION_NONCE,
    generationManifestSha256:oracle.generationManifestSha256,greenTarget:target},oracleSha256:hash(oracleBytes),rows:saved.manifest.rows,expected:!errorCode}),
   encoding:'utf8',timeout:30000}).trim(),'passed');
  cases.push({scenario,passed:true,rows:saved.manifest.rows,syntheticAssetsPerDocument:assetsPerNavigation,apiRequests:report.apiRequests,siteRequests:report.siteRequests,
   catalogPage:report.catalogPage,detailClickAttempts:report.detailClickAttempts,detailHttpResponses:report.detailHttpResponses,
   detailHttpFailures:report.detailHttpFailures,browserRequests:report.browserRequests,
   navigation:driver.trace.filter(row=>['goto','click','filter','back','resize'].includes(row.kind)),failureDiagnostic:report.failureDiagnostic??null});
  return report;
 }
 // Synthetic asset pressure, not a measurement of production asset count:
 // the former five full document loads exceed the existing 256-site fence.
 await runCase('asset-pressure',{assetsPerNavigation:52});
 await runCase('priced');await runCase('empty',{saved:empty});await runCase('page-two-priced',{saved:pageTwo});
 await runCase('empty-asset-pressure',{saved:empty,assetsPerNavigation:52});
 await runCase('empty-desktop-visible-field',{saved:empty});
 await runCase('empty-hidden-desktop-input',{saved:empty,errorCode:'green_local_live_operation_failed'});
 for(const width of [390,1440]){
  await runCase('empty-unhydrated-input-'+width,{saved:empty,errorCode:'green_local_live_operation_failed'});
  for(const failure of ['no-commit','wrong-year','wrong-cut','wrong-city','duplicate-cut','extra-query','fragment','pending','stale-value'])
   await runCase('empty-filter-'+failure+'-'+width,{saved:empty,errorCode:'green_local_live_filter'});
  for(const stage of ['filter','back'])for(const [failure,errorCode]of [['manifest','green_local_live_catalog_cut'],['total','green_local_live_catalog_count'],['cards','green_local_live_catalog_count']])
   await runCase('empty-'+stage+'-'+failure+'-'+width,{saved:empty,errorCode});
  for(const failure of ['filter-stuck','pending','stale-value'])
   await runCase('empty-back-'+failure+'-'+width,{saved:empty,errorCode:'green_local_live_back'});
 }
 await runCase('mobile-back-url-pending');await runCase('desktop-back-url-pending');
 for(const scenario of ['desktop-back-detail','desktop-back-canonical-detail','desktop-back-wrong-cut','desktop-back-foreign-origin','desktop-back-wrong-city','desktop-back-wrong-page'])
  await runCase(scenario,{errorCode:'green_local_live_back'});
 for(const scenario of ['link-wrong-cut','link-wrong-city','link-foreign-origin','link-duplicate-query','link-id-prefix',
  'detail-http-missing','detail-http-status','detail-http-mime','detail-http-head','detail-http-wrong-cut','detail-http-wrong-path','desktop-http-failure','late-detail-http-failure'])
  await runCase(scenario,{errorCode:'green_local_live_detail_url'});
 await runCase('unhydrated-link',{errorCode:'green_local_live_operation_failed'});
 for(const [scenario,errorCode]of [['desktop-manifest','green_local_live_catalog_cut'],['desktop-total','green_local_live_catalog_count'],
  ['desktop-price','green_local_live_same_city_price'],['page-error','green_local_live_page_error'],['operation-error','green_local_live_operation_failed']])
  await runCase(scenario,{errorCode});
 const bounded=await runCase('site-budget',{errorCode:'green_local_live_budget'});
 assert.equal(bounded.siteRequests,256);assert.equal(bounded.apiRequests,5);assert.equal(bounded.failureDiagnostic.phase,'back');assert.equal(bounded.failureDiagnostic.viewport,1440);
 const apiBounded=await runCase('api-budget',{errorCode:'green_local_live_budget'});assert.equal(apiBounded.apiRequests,32);
 assert.equal(mutableReads,0);assert.equal(networkRequests,0);
 const report={version:1,kind:'green-live-runtime-flow-v1',mode:'synthetic-offline-runtime-fixture',
  runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeTree,passed:true,
  actualSavedReader:true,actualPublicGreenOffer:true,jsonBoundary:true,realBrowser:false,productionAcceptance:false,
  syntheticAssetsPerDocumentDefault:42,syntheticDetailChunks:8,siteBudget:256,apiBudget:32,elapsedBudgetMs:240000,mutableReads,networkRequests,cases};
 if(process.env.GREEN_LIVE_RUNTIME_REPORT)await fs.writeFile(process.env.GREEN_LIVE_RUNTIME_REPORT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report));
}finally{
 delete globalThis[KEY];await reader?.resetLocalGreenReaderForTests();
 if(storage)storage.readJson=previousRead;globalThis.fetch=previousFetch;
 if(previousRoot===undefined)delete process.env.CATALOG_GREEN_LOCAL_ROOT;else process.env.CATALOG_GREEN_LOCAL_ROOT=previousRoot;
 for(const cleanup of cleanups.reverse())await cleanup();process.chdir(previousDirectory);
}
