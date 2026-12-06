/** Complete observer control-flow regression against the exact B4 SQLite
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
 const {getJsonStorage}=await import(runtimeFile('apps/web/lib/data.ts'));
 storage=getJsonStorage();previousRead=storage.readJson;
 storage.readJson=async()=>{mutableReads++;throw Error('green_live_runtime_mutable_read_forbidden');};
 globalThis.fetch=async()=>{networkRequests++;throw Error('green_live_runtime_network_forbidden');};
 const full=await fixture.writeGreenFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'full'),count:40,fractionalRub:0.4});
 const empty=await fixture.writeGreenFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'empty'),count:0,generationId:'gen_green_20_1'});
 for(const value of [full,empty])await fixture.acceptGreenFixture(value.root,value);
 const moduleFile=path.join(directory,'playwright-offline-trace.mjs');
 await fs.writeFile(moduleFile,"export const chromium={launch:options=>globalThis[Symbol.for('avtocena.green.live.offline-trace.v1')].launch(options)};\n");
 const oracle={runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,generationManifestSha256:'a'.repeat(64)};
 const oracleBytes=Buffer.from(JSON.stringify(oracle)+'\n'),oraclePath=path.join(directory,'oracle.json');await fs.writeFile(oraclePath,oracleBytes);

 async function api(url){
  const params=Object.fromEntries(url.searchParams),page=Number(params.page||1),pageSize=Math.min(48,Number(params.pageSize)||24);
  const result=await readGreenCornerSelection(params,false,pageSize);
  // Same route transformation and serialization as the frozen B4 endpoint.
  // In particular this uses publicGreenOffer, not generic publicOffer.
  return JSON.parse(JSON.stringify({ok:true,items:result.items.map(publicGreenOffer),total:result.total,page,pageSize,
   hasMore:page*pageSize<result.total,generationId:result.preparedGreen.generationId,preparedGreen:result.preparedGreen}));
 }
 function transport({target,scenario,assetsPerNavigation=42}){
  const trace=[],denied=[],listeners=new Map(),history=[];let current=null,view=null,width=390,routeHandler,contextCount=0,browserClosed=false;
  let pendingBackCommit=null,pendingBackTimer;
  const witness=()=>{assert(view,'a real saved reader view must precede DOM observation');return view;};
  const locator=(kind,selector='')=>({
   first(){return this;},
   async waitFor({state}){assert.equal(state,'visible');const value=witness();
    assert.equal(kind==='catalog'?value.kind==='catalog':kind==='detail'?value.kind==='detail':true,true);
    if(kind==='catalog')assert(selector.includes(target.generationId));
    if(kind==='detail')assert(selector.includes(value.offer.id));
    trace.push({kind:'visible',view:kind,width});
   },
   locator(next){return locator(next==='[data-catalog-total]'?'total':next==='h1'?'title':next==='.ac-offer-price-panel'?'price':next.includes('article')?'articles':next,next);},
   async getAttribute(name){const value=witness();trace.push({kind:'attribute',name,width});
    if(name==='data-green-manifest')return scenario==='desktop-manifest'&&width===1440?'f'.repeat(64):target.manifestSha256;
    if(name==='data-catalog-total')return String(value.result.total+(scenario==='desktop-total'&&width===1440?1:0));
    if(name==='data-offer-price-rub')return String(value.offer.preparedGreenCalculation.calculation.totalRub+(scenario==='desktop-price'&&width===1440?1:0));
    assert.fail('unplanned DOM attribute '+name);
   },
   async innerText(){const value=witness();if(kind==='title')return value.offer.make+' '+value.offer.model;
    if(kind==='price')return 'Под ключ '+Math.round(value.offer.preparedGreenCalculation.calculation.totalRub).toLocaleString('ru-RU')+' ₽';
    return 'Цена по запросу';
   },
   async count(){assert.equal(kind,'articles');return witness().result.items.length;}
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
   if(parsed.pathname==='/cars/green')view={kind:'catalog',result:await api(parsed)};
   else{
    const id=parsed.pathname.split('/').at(-1),result=await reader.readLocalGreenOffer(id,parsed.searchParams.get('city'),parsed.searchParams.get('preparedCut'));
    assert(result?.offer);view={kind:'detail',offer:result.offer};
   }
   return {status:()=>200};
  }
  const page={setDefaultTimeout(value){assert.equal(value,20000);},setDefaultNavigationTimeout(value){assert.equal(value,45000);},
   on(name,fn){assert.equal(name,'pageerror');listeners.set(name,fn);},url:()=>current,
   locator(selector){return locator(selector.startsWith('[data-green-generation')?'catalog':selector.startsWith('main[')?'detail':selector,selector);},
   async goto(url){history.push(url);return navigate(url,'goto');},
   async goBack(){
    assert(history.length>=2);history.pop();const previous=current,response=await navigate(history.at(-1),'back');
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
    }
    return response;
   },
   async waitForURL(predicate,{waitUntil,timeout}){
    assert.equal(waitUntil,'domcontentloaded');assert(Number.isFinite(timeout)&&timeout>0&&timeout<=20000);
    trace.push({kind:'back-url-wait',width});
    if(!predicate(new URL(current))&&pendingBackCommit)await pendingBackCommit;
    if(!predicate(new URL(current)))throw Error('PRIVATE_WRONG_HISTORY_WAIT_TIMEOUT');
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
  }
  else{
   assert.equal(report.passed,true);assert.equal(report.siteRequests,6+5*(1+assetsPerNavigation));assert.equal(report.apiRequests,6);
   const navigation=driver.trace.filter(row=>['goto','back','resize'].includes(row.kind));
   assert.deepEqual(navigation.map(row=>[row.kind,row.width]),[['goto',390],['goto',390],['back',390],['resize',1440],['goto',1440],['back',1440]]);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-catalog-total').map(row=>row.width),[390,1440]);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-green-manifest').map(row=>row.width),[390,1440]);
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
  cases.push({scenario,passed:true,rows:saved.manifest.rows,apiRequests:report.apiRequests,siteRequests:report.siteRequests,
   navigation:driver.trace.filter(row=>['goto','back','resize'].includes(row.kind)),failureDiagnostic:report.failureDiagnostic??null});
  return report;
 }
 await runCase('priced');await runCase('empty',{saved:empty});
 await runCase('mobile-back-url-pending');await runCase('desktop-back-url-pending');
 for(const scenario of ['desktop-back-detail','desktop-back-canonical-detail','desktop-back-wrong-cut','desktop-back-foreign-origin'])
  await runCase(scenario,{errorCode:'green_local_live_back'});
 for(const [scenario,errorCode]of [['desktop-manifest','green_local_live_catalog_cut'],['desktop-total','green_local_live_catalog_count'],
  ['desktop-price','green_local_live_same_city_price'],['page-error','green_local_live_page_error'],['operation-error','green_local_live_operation_failed']])
  await runCase(scenario,{errorCode});
 const bounded=await runCase('site-budget',{assetsPerNavigation:52,errorCode:'green_local_live_budget'});
 assert.equal(bounded.siteRequests,256);assert.equal(bounded.apiRequests,5);assert.equal(bounded.failureDiagnostic.phase,'back');assert.equal(bounded.failureDiagnostic.viewport,1440);
 const apiBounded=await runCase('api-budget',{errorCode:'green_local_live_budget'});assert.equal(apiBounded.apiRequests,32);
 assert.equal(mutableReads,0);assert.equal(networkRequests,0);
 const report={version:1,kind:'green-live-runtime-flow-v1',mode:'synthetic-offline-runtime-fixture',
  runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeTree,passed:true,
  actualSavedReader:true,actualPublicGreenOffer:true,jsonBoundary:true,realBrowser:false,productionAcceptance:false,
  syntheticAssetsPerNavigation:42,siteBudget:256,apiBudget:32,elapsedBudgetMs:240000,mutableReads,networkRequests,cases};
 if(process.env.GREEN_LIVE_RUNTIME_REPORT)await fs.writeFile(process.env.GREEN_LIVE_RUNTIME_REPORT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report));
}finally{
 delete globalThis[KEY];await reader?.resetLocalGreenReaderForTests();
 if(storage)storage.readJson=previousRead;globalThis.fetch=previousFetch;
 if(previousRoot===undefined)delete process.env.CATALOG_GREEN_LOCAL_ROOT;else process.env.CATALOG_GREEN_LOCAL_ROOT=previousRoot;
 for(const cleanup of cleanups.reverse())await cleanup();process.chdir(previousDirectory);
}
