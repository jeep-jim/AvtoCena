/** Complete observer control-flow regression against the exact C2 SQLite
 * reader and public Georgia API DTO. Browser transport/DOM witnesses below are
 * explicit offline traces, not Chromium or production acceptance evidence.
 * The separate real-component browser gate exercises rendering/hydration. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {GEORGIA_LOCAL_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {runGeorgiaLocalLive} from '../scripts/catalog-next/georgia-local-live.mjs';
import {georgiaLocalLiveAcceptancePassed} from '../scripts/catalog-next/georgia-local-code-browser.mjs';

const runtimeRoot=path.resolve(process.argv[2]||''),controllerRoot=fileURLToPath(new URL('..',import.meta.url));
assert.equal(await fs.realpath(runtimeRoot),runtimeRoot);
assert.deepEqual(execFileSync('/usr/bin/git',['rev-parse','HEAD','HEAD^{tree}'],{cwd:runtimeRoot,encoding:'utf8'}).trim().split('\n'),
 [GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeTree]);
execFileSync('/usr/bin/git',['diff','--quiet','HEAD','--'],{cwd:runtimeRoot});
const runtimeFile=name=>pathToFileURL(path.join(runtimeRoot,name)).href,hash=value=>createHash('sha256').update(value).digest('hex');
const ORIGIN='https://avtocena.com',CITY='Красноярск',KEY=Symbol.for('avtocena.georgia.live.offline-trace.v1');
const previousRoot=process.env.CATALOG_GEORGIA_LOCAL_ROOT,previousDirectory=process.cwd(),previousFetch=globalThis.fetch;
const cleanups=[],cases=[];let reader,storage,previousRead,mutableReads=0,networkRequests=0;
const directory=await fs.mkdtemp(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'georgia-live-runtime-flow-'));
await fs.chmod(directory,0o700);cleanups.push(()=>fs.rm(directory,{recursive:true,force:true}));
try{
 process.chdir(runtimeRoot);await import(runtimeFile('tests/helpers/server-only-hook.mjs'));
 const fixture=await import(runtimeFile('tests/helpers/georgia-local-reader-fixture.mjs'));
 reader=await import(runtimeFile('apps/web/lib/catalog/georgia-local-reader.ts'));
 const {publicOffer,resetCatalogReadCachesForTests}=await import(runtimeFile('apps/web/lib/catalog/storage.ts'));
 const {georgiaPreparedInitialScenario}=await import(runtimeFile('apps/web/lib/catalog/georgia-detail-presentation.ts'));
 const {isSellerPricedOffer}=await import(runtimeFile('apps/web/lib/catalog/seller-price-contract.ts'));
 cleanups.push(()=>resetCatalogReadCachesForTests());
 const {getJsonStorage}=await import(runtimeFile('apps/web/lib/data.ts'));
 storage=getJsonStorage();previousRead=storage.readJson;
 storage.readJson=async()=>{mutableReads++;throw Error('georgia_live_runtime_mutable_read_forbidden');};
 globalThis.fetch=async()=>{networkRequests++;throw Error('georgia_live_runtime_network_forbidden');};
 const full=await fixture.writeGeorgiaFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'full'),count:40,fractionalRub:0.4});
 const empty=await fixture.writeGeorgiaFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'empty'),count:0,generationId:'gen_georgia_20_1'});
 for(const value of [full,empty])await fixture.acceptGeorgiaFixture(value.root,value);
 const moduleFile=path.join(directory,'playwright-offline-trace.mjs');
 await fs.writeFile(moduleFile,"export const chromium={launch:options=>globalThis[Symbol.for('avtocena.georgia.live.offline-trace.v1')].launch(options)};\n");
 const oracle={runtimeSha:GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,generationManifestSha256:'a'.repeat(64)};
 const oracleBytes=Buffer.from(JSON.stringify(oracle)+'\n'),oraclePath=path.join(directory,'oracle.json');await fs.writeFile(oraclePath,oracleBytes);

 async function api(url){
  const params=Object.fromEntries(url.searchParams);
  const result=await reader.searchLocalGeorgia({...params,market:'georgia'},{clampPage:false});
  assert(result);
  // Exact frozen C2 route transformation, including sourceId removal and the
  // JSON boundary. Identity must still pass the observer's stable-ID proof.
  const response=JSON.parse(JSON.stringify({ok:true,...result,items:result.items.map(publicOffer)}));
  assert(response.items.every(row=>!Object.hasOwn(row,'sourceId')&&!Object.hasOwn(row,'operational')));
  assert(!JSON.stringify(response).includes('PRIVATE-'));
  return response;
 }
 function priceWitness(offer){
  const initial=georgiaPreparedInitialScenario(offer);
  if(initial)return {rub:initial.calculation.totalRub,text:Math.round(initial.calculation.totalRub).toLocaleString('ru-RU')+' ₽',panel:'Стоимость под ключ'};
  if(isSellerPricedOffer(offer))return {rub:offer.sellerPriceRub,text:Math.round(offer.sellerPriceRub).toLocaleString('ru-RU')+' ₽',panel:'Цена продавца\nБез доставки и платежей'};
  return {rub:null,text:'Цена по запросу',panel:'Стоимость под ключ'};
 }
 function transport({target,scenario,assetsPerNavigation=42}){
  const trace=[],denied=[],listeners=new Map(),history=[];let current=null,view=null,width=390,routeHandler,contextCount=0,browserClosed=false;
  const witness=()=>{assert(view,'a real saved reader view must precede DOM observation');return view;};
  const locator=(kind,selector='')=>({
   first(){return this;},
   async waitFor({state}){assert.equal(state,'visible');const value=witness();
    assert.equal(kind==='catalog'?value.kind==='catalog':kind==='detail'?value.kind==='detail':true,true);
    if(kind==='catalog')assert(selector.includes(target.generationId));
    if(kind==='detail')assert(selector.includes(value.offer.id));
    trace.push({kind:'visible',view:kind,width});
   },
   locator(next){return locator(next==='[data-catalog-result-count]'?'total':next==='h1'?'title':next==='.ac-offer-price-panel'?'price-panel':next==='.ac-price'?'primary-price':next.includes('article')?'articles':next,next);},
   async getAttribute(name){const value=witness();trace.push({kind:'attribute',name,width});
    if(name==='data-georgia-manifest')return scenario==='desktop-manifest'&&width===1440?'f'.repeat(64):target.manifestSha256;
    if(name==='data-catalog-result-count')return String(value.result.total+(scenario==='desktop-total'&&width===1440?1:0));
    if(name==='data-prepared-georgia-generation')return scenario==='desktop-detail-generation'&&width===1440?'gen_georgia_999_1':value.offer.preparedGeorgiaSelection.generationId;
    if(name==='data-offer-price-rub'){const price=priceWitness(value.offer);return price.rub===null?null:String(price.rub+(scenario==='desktop-price'&&width===1440?1:0));}
    assert.fail('unplanned DOM attribute '+name);
   },
   async innerText(){const value=witness();if(kind==='title')return value.offer.make+' '+value.offer.model;
    if(kind==='primary-price')return scenario==='desktop-price-text'&&width===1440?'1 ₽':priceWitness(value.offer).text;
    if(kind==='price-panel')return priceWitness(value.offer).panel+'\n'+priceWitness(value.offer).text;
    assert.fail('unplanned DOM text '+kind);
   },
   async count(){if(kind==='price-panel'||kind==='primary-price')return 1;assert.equal(kind,'articles');return witness().result.items.length;}
  });
  async function request(url,{method='GET',resourceType='script',required=true}={}){
   let disposition=null;
   await routeHandler({request:()=>({url:()=>url,method:()=>method,resourceType:()=>resourceType}),
    abort:async()=>{disposition='aborted';denied.push({url,method,resourceType});},continue:async()=>{disposition='continued';}});
   assert(disposition);if(required&&disposition==='aborted')throw Error('PRIVATE_PLAYWRIGHT_ABORT_URL');return disposition;
  }
  async function navigate(url,kind){
   const parsed=new URL(url);trace.push({kind,width,path:parsed.pathname});
   if(scenario==='operation-error'&&kind==='back'&&width===1440)throw Error('PRIVATE_OTHER_PLAYWRIGHT_EXCEPTION');
   await request(url,{resourceType:'document'});
   for(let n=0;n<assetsPerNavigation;n++)await request(ORIGIN+'/_next/static/chunks/offline-'+n+'.js');
   current=url;
   if(parsed.pathname==='/cars/georgia')view={kind:'catalog',result:await api(parsed)};
   else{
    const id=parsed.pathname.split('/').at(-1),result=await reader.readLocalGeorgiaOffer(id,parsed.searchParams.get('city'),parsed.searchParams.get('preparedCut'));
    assert(result?.offer);view={kind:'detail',offer:result.offer};
   }
   return {status:()=>200};
  }
  const page={setDefaultTimeout(value){assert.equal(value,20000);},setDefaultNavigationTimeout(value){assert.equal(value,45000);},
   on(name,fn){assert.equal(name,'pageerror');listeners.set(name,fn);},url:()=>current,
   locator(selector){return locator(selector.startsWith('[data-georgia-generation')?'catalog':selector.startsWith('main[')?'detail':selector,selector);},
   async goto(url){history.push(url);return navigate(url,'goto');},
   async goBack(){assert(history.length>=2);history.pop();return navigate(history.at(-1),'back');},
   async evaluate(){trace.push({kind:'overflow',width});return true;},
   async setViewportSize(value){assert.deepEqual(value,{width:1440,height:1000});assert.equal(witness().kind,'catalog');
    width=value.width;trace.push({kind:'resize',width});
    if(scenario==='desktop-cut'){const changed=new URL(current);changed.searchParams.set('preparedCut','gen_georgia_999_1');current=changed.href;}
    if(scenario==='page-error')listeners.get('pageerror')(Error('PRIVATE_PAGE_ERROR'));
    if(scenario==='api-budget')for(let n=0;n<28;n++)await request(ORIGIN+'/api/catalog/georgia?city='+encodeURIComponent(CITY)+'&page=1');
   }
  };
  const context={async newPage(){trace.push({kind:'page'});return page;},
   async route(pattern,fn){assert.equal(pattern,'**/*');routeHandler=fn;
    // The same read-only fence must reject these without spending the allowed
    // site/API request counters or ever contacting the external destinations.
    for(const [url,method,resourceType]of [[ORIGIN+'/api/catalog/georgia','POST','fetch'],['https://supplier.invalid/list','GET','fetch'],
     [ORIGIN+'/api/catalog/import','GET','fetch'],[ORIGIN+'/photo.jpg','GET','image']])
     assert.equal(await request(url,{method,resourceType,required:false}),'aborted');
   },async close(){trace.push({kind:'context-close'});}};
  return {trace,denied,contexts:()=>contextCount,closed:()=>browserClosed,
   async launch(options){assert.equal(options.headless,true);assert.deepEqual(options.args,['--no-sandbox','--disable-dev-shm-usage']);
    return {async newContext(options){contextCount++;assert.equal(options.serviceWorkers,'block');assert.equal(options.viewport.height,1000);
      width=options.viewport.width;trace.push({kind:'context',width});return context;},
     async close(){browserClosed=true;trace.push({kind:'browser-close'});}};
   }};
 }
 async function runCase(scenario,{saved=full,assetsPerNavigation=42,errorCode=null}={}){
  await reader.resetLocalGeorgiaReaderForTests();process.env.CATALOG_GEORGIA_LOCAL_ROOT=saved.root;
  const target={generationId:saved.manifest.generationId,manifestSha256:saved.manifestSha256},driver=transport({target,scenario,assetsPerNavigation});
  globalThis[KEY]=driver;const output=path.join(directory,scenario+'.json');
  const environment={EXPECTED_RELEASE_SHA:oracle.runtimeSha,VERIFICATION_NONCE:'b'.repeat(32),GEORGIA_GENERATION_ID:target.generationId,
   GEORGIA_MANIFEST_SHA256:target.manifestSha256,GEORGIA_EXPECTED_ROWS:String(saved.manifest.rows),ORACLE_PATH:oraclePath,
   PLAYWRIGHT_MODULE:pathToFileURL(moduleFile).href,OUTPUT:output};
  const fetcher=async(url,options)=>{
   assert.equal(url.origin,ORIGIN);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
   assert.equal(options.cache,'no-store');assert(options.signal instanceof AbortSignal);
   const body=url.pathname==='/api/health'?{ok:true,releaseSha:oracle.runtimeSha,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}:await api(url);
   assert(['/api/health','/api/catalog/georgia'].includes(url.pathname));
   return new Response(JSON.stringify(body),{headers:{'content-type':'application/json','x-avtocena-georgia-generation':target.generationId,
    'x-avtocena-georgia-manifest':target.manifestSha256}});
  };
  const failure=await runGeorgiaLocalLive({environment,fetcher}).then(()=>null,error=>error);
  const report=JSON.parse(await fs.readFile(output,'utf8'));
  if(errorCode)assert(failure);else assert.equal(failure,null,JSON.stringify({scenario,
   failureDiagnostic:report.failureDiagnostic,apiRequests:report.apiRequests,siteRequests:report.siteRequests}));
  assert.equal(driver.contexts(),1);assert.equal(driver.trace.filter(row=>row.kind==='page').length,1);assert.equal(driver.closed(),true);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|supplier\.invalid/);
  if(errorCode){assert.equal(report.passed,false);assert.equal(report.failureDiagnostic.errorCode,errorCode);}
  else{
   assert.equal(report.passed,true);assert.equal(report.siteRequests,6+5*(1+assetsPerNavigation));assert.equal(report.apiRequests,6);
   const navigation=driver.trace.filter(row=>['goto','back','resize'].includes(row.kind));
   assert.deepEqual(navigation.map(row=>[row.kind,row.width]),[['goto',390],['goto',390],['back',390],['resize',1440],['goto',1440],['back',1440]]);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-catalog-result-count').map(row=>row.width),[390,1440]);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-georgia-manifest').map(row=>row.width),[390,1440]);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='overflow').map(row=>row.width),[390,1440]);
   assert.equal(report.backNavigationPassed,true);assert.equal(report.generationPinnedPassed,true);assert.equal(report.emptyComplete,saved.manifest.rows===0);
   assert.equal(report.sameCityDetailPassed,saved.manifest.rows===0?null:true);
  }
  assert.equal(georgiaLocalLiveAcceptancePassed(report,{runtimeSha:oracle.runtimeSha,nonce:environment.VERIFICATION_NONCE,
   generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleBytes),georgiaTarget:target}),!errorCode);
  const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
d=json.load(sys.stdin)
assert h.georgia_live_passed(d['report'],d['plan'],d['oracleSha256'],d['rows']) is d['expected']
print('passed')
`;
  assert.equal(execFileSync('python3',['-I','-B','-c',python,path.join(controllerRoot,'scripts/catalog-next/release-host.py')],
   {input:JSON.stringify({report,plan:{runtimeSha:oracle.runtimeSha,nonce:environment.VERIFICATION_NONCE,
    generationManifestSha256:oracle.generationManifestSha256,georgiaTarget:target},oracleSha256:hash(oracleBytes),rows:saved.manifest.rows,expected:!errorCode}),
   encoding:'utf8',timeout:30000}).trim(),'passed');
  cases.push({scenario,passed:true,rows:saved.manifest.rows,apiRequests:report.apiRequests,siteRequests:report.siteRequests,
   navigation:driver.trace.filter(row=>['goto','back','resize'].includes(row.kind)),failureDiagnostic:report.failureDiagnostic??null});
  return report;
 }
 await runCase('priced');await runCase('empty',{saved:empty});
 for(const [scenario,errorCode]of [['desktop-manifest','georgia_local_live_catalog_cut'],['desktop-cut','georgia_local_live_catalog_cut'],
  ['desktop-total','georgia_local_live_catalog_count'],['desktop-detail-generation','georgia_local_live_detail_identity'],
  ['desktop-price','georgia_local_live_same_city_price'],['desktop-price-text','georgia_local_live_same_city_price'],
  ['page-error','georgia_local_live_page_error'],['operation-error','georgia_local_live_operation_failed']])
  await runCase(scenario,{errorCode});
 const bounded=await runCase('site-budget',{assetsPerNavigation:52,errorCode:'georgia_local_live_budget'});
 assert.equal(bounded.siteRequests,256);assert.equal(bounded.apiRequests,5);assert.equal(bounded.failureDiagnostic.phase,'back');assert.equal(bounded.failureDiagnostic.viewport,1440);
 const apiBounded=await runCase('api-budget',{errorCode:'georgia_local_live_budget'});assert.equal(apiBounded.apiRequests,32);
 assert.equal(mutableReads,0);assert.equal(networkRequests,0);
 const report={version:1,kind:'georgia-live-runtime-flow-v1',mode:'synthetic-offline-runtime-fixture',
  runtimeSha:GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeTree,passed:true,
  actualSavedReader:true,actualPublicOffer:true,jsonBoundary:true,realBrowser:false,productionAcceptance:false,
  syntheticAssetsPerNavigation:42,siteBudget:256,apiBudget:32,elapsedBudgetMs:240000,mutableReads,networkRequests,cases};
 if(process.env.GEORGIA_LIVE_FLOW_RUNTIME_REPORT)await fs.writeFile(process.env.GEORGIA_LIVE_FLOW_RUNTIME_REPORT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report));
}finally{
 delete globalThis[KEY];await reader?.resetLocalGeorgiaReaderForTests();
 if(storage)storage.readJson=previousRead;globalThis.fetch=previousFetch;
 if(previousRoot===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=previousRoot;
 for(const cleanup of cleanups.reverse())await cleanup();process.chdir(previousDirectory);
}
