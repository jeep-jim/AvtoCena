import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
/** Complete observer control-flow regression against the exact C5 SQLite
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
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF,georgiaUiBindingReady} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {runGeorgiaLocalLive} from '../scripts/catalog-next/georgia-local-live.mjs';
import {georgiaLocalLiveAcceptancePassed} from '../scripts/catalog-next/georgia-local-code-browser.mjs';

const runtimeRoot=path.resolve(process.argv[2]||''),controllerRoot=fileURLToPath(new URL('..',import.meta.url));
assert.equal(await fs.realpath(runtimeRoot),runtimeRoot);
const checkedIdentity=execFileSync('/usr/bin/git',['rev-parse','HEAD','HEAD^{tree}'],{cwd:runtimeRoot,encoding:'utf8'}).trim().split('\n');
const runtimeProof=[GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,...(georgiaUiBindingReady()?[GEORGIA_UI_EXACT_SOURCE_PROOF]:[]),
 ...(georgiaFilterBindingReady()?[GEORGIA_FILTER_EXACT_SOURCE_PROOF]:[]),
 ...(japanSharedLinksBindingReady()?[JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF]:[]),
 ...(georgiaRecommendationsBindingReady()?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF]:[]),
 ...(japanDriveBindingReady()?[JAPAN_DRIVE_EXACT_SOURCE_PROOF]:[]),
 ...(japanDriveCountBindingReady()?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF]:[]),
 ...(japanDrivePageFillBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF]:[])]
 .find(proof=>proof.runtimeSha===checkedIdentity[0]);
assert(runtimeProof,'exact reviewed Georgia runtime required');
assert.deepEqual(checkedIdentity,[runtimeProof.runtimeSha,runtimeProof.runtimeTree]);
execFileSync('/usr/bin/git',['diff','--quiet','HEAD','--'],{cwd:runtimeRoot});
const runtimeFile=name=>pathToFileURL(path.join(runtimeRoot,name)).href,hash=value=>createHash('sha256').update(value).digest('hex');
const ORIGIN='https://avtocena.com',CITY='Красноярск',KEY=Symbol.for('avtocena.georgia.live.offline-trace.v1');
const previousRoot=process.env.CATALOG_GEORGIA_LOCAL_ROOT,previousDirectory=process.cwd(),previousFetch=globalThis.fetch;
const cleanups=[],cases=[];let reader,storage,previousRead,previousReadMeta,mutableReads=0,networkRequests=0;
const directory=await fs.mkdtemp(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'georgia-live-runtime-flow-'));
await fs.chmod(directory,0o700);cleanups.push(()=>fs.rm(directory,{recursive:true,force:true}));
try{
 process.chdir(runtimeRoot);await import(runtimeFile('tests/helpers/server-only-hook.mjs'));
 const fixture=await import(runtimeFile('tests/helpers/georgia-local-reader-fixture.mjs'));
 reader=await import(runtimeFile('apps/web/lib/catalog/georgia-local-reader.ts'));
 const {publicOffer,resetCatalogReadCachesForTests}=await import(runtimeFile('apps/web/lib/catalog/storage.ts'));
 const {georgiaPreparedInitialScenario}=await import(runtimeFile('apps/web/lib/catalog/georgia-detail-presentation.ts'));
 const {isSellerPricedOffer}=await import(runtimeFile('apps/web/lib/catalog/seller-price-contract.ts'));
 const {offerCardPath}=await import(runtimeFile('apps/web/lib/catalog/offer-url.ts'));
 const {canonicalCatalogHref}=await import(runtimeFile('apps/web/lib/catalog/catalog-routes.ts'));
 const canonicalCatalogSourceSha256=hash(await fs.readFile(path.join(runtimeRoot,'apps/web/lib/catalog/catalog-routes.ts')));
 for(const page of ['1','2']){
  const params={city:CITY,preparedCut:'gen_georgia_20_1',page};
  const canonical='/cars/georgia?'+new URLSearchParams(params);
  assert.equal(canonicalCatalogHref(canonical),canonical,'the observer entry must not need a middleware redirect');
  assert.equal(canonicalCatalogHref('/cars/georgia?'+new URLSearchParams({market:'georgia',...params})),canonical,
   'the actual C5 helper removes the old redundant market before browser history');
 }
 const {dealerBrowsingHref}=await import(runtimeFile('apps/web/lib/dealers/browsing-context.ts'));
 cleanups.push(()=>resetCatalogReadCachesForTests());
 const {getJsonStorage}=await import(runtimeFile('apps/web/lib/data.ts'));
 storage=getJsonStorage();previousRead=storage.readJson;previousReadMeta=storage.readJsonWithMeta;
 storage.readJson=storage.readJsonWithMeta=async()=>{mutableReads++;throw Error('georgia_live_runtime_mutable_read_forbidden');};
 globalThis.fetch=async()=>{networkRequests++;throw Error('georgia_live_runtime_network_forbidden');};
 const full=await fixture.writeGeorgiaFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'full'),count:130,fractionalRub:0.4});
 const empty=await fixture.writeGeorgiaFixtureGeneration({after:fn=>cleanups.push(fn)},
  {root:path.join(directory,'empty'),count:0,generationId:'gen_georgia_20_1'});
 for(const value of [full,empty])await fixture.acceptGeorgiaFixture(value.root,value);
 const moduleFile=path.join(directory,'playwright-offline-trace.mjs');
 await fs.writeFile(moduleFile,"export const chromium={launch:options=>globalThis[Symbol.for('avtocena.georgia.live.offline-trace.v1')].launch(options)};\n");
 const oracle={runtimeSha:runtimeProof.runtimeSha,generationManifestSha256:'a'.repeat(64)};
 const oracleBytes=Buffer.from(JSON.stringify(oracle)+'\n'),oraclePath=path.join(directory,'oracle.json');await fs.writeFile(oraclePath,oracleBytes);

 async function api(url,scenario){
  const params=Object.fromEntries(url.searchParams);
  let result=await reader.searchLocalGeorgia({...params,market:'georgia'},{clampPage:false});
  assert(result);
  if(scenario==='page-two-priced'){
   // This branch is an explicit synthetic DTO pagination permutation. The
   // actual C4 writer sorts calculated rows first, so this order is not claimed
   // as current runtime behavior. Every row/price still comes from that reader;
   // the generation, query index and native ordering are never changed.
   const all=[];
   for(let page=1;all.length<result.total;page++){
    const chunk=await reader.searchLocalGeorgia({...params,market:'georgia',page,pageSize:48},{clampPage:false});
    assert(chunk.items.length>0);all.push(...chunk.items);
   }
   assert.equal(all.length,result.total);
   const unpriced=row=>row.preparedGeorgiaCityPrices.values[CITY]===null;
   const ordered=[...all.filter(unpriced),...all.filter(row=>!unpriced(row))];
   const offset=(result.page-1)*result.pageSize;result={...result,items:ordered.slice(offset,offset+result.pageSize)};
  }
  // Exact frozen C4 route transformation, including sourceId removal and the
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
  let pendingBackCommit=null,pendingBackTimer,pendingBackState=null,pendingBackStateTimer,lastDetailUrl,lastNavigationKind,lastNavigationWidth;
  let dialogOpen=false,overlayApplied=false,fieldValue='',appliedYear='',lastEmptyUrl;
  const emptyFault=name=>scenario===name||scenario==='desktop-'+name&&width===1440;
  const emptyStage=(name,kind)=>emptyFault(name)&&lastNavigationKind===kind&&lastNavigationWidth===width;
  const loadedDetails=new Set(),loadedEmpty=new Set();
  const witness=()=>{assert(view,'a real saved reader view must precede DOM observation');return view;};
  const selectedLink=selector=>{
   assert(selector.includes('[data-georgia-generation="'+target.generationId+'"] article a[data-intent-prefetch="true"]'));
   assert(!selector.includes('data-green-corner'));
   const id=selector.match(/\/cars\/offer\/([a-f0-9]{24})/)?.[1],offer=witness().result?.items.find(row=>row.id===id);
   assert(offer,'the selected actual card must exist on the opened catalog page');
   const url=new URL(offerCardPath(offer),ORIGIN);
   if(scenario==='link-wrong-cut')url.searchParams.set('preparedCut','gen_georgia_999_1');
   if(scenario==='link-wrong-city')url.searchParams.set('city','Москва');
   if(scenario==='link-wrong-market')url.searchParams.set('market','green');
   if(scenario==='link-foreign-origin')url.hostname='foreign.invalid';
   if(scenario==='link-duplicate-query')url.searchParams.append('preparedCut',target.generationId);
   if(scenario==='link-id-prefix')url.pathname=url.pathname.replace(id,id+'0');
   return url.origin===ORIGIN?url.pathname+url.search:url.href;
  };
  const locator=(kind,selector='')=>({
   first(){return this;},
   async waitFor({state}){if(kind==='empty-dialog'){assert.equal(state,'hidden');assert.equal(dialogOpen,false);return;}
    assert.equal(state,'visible');const value=witness();
    assert.equal(kind==='catalog'||kind==='link'?value.kind==='catalog':kind==='detail'?value.kind==='detail':true,true);
    if(kind==='catalog')assert(selector.includes(target.generationId));
    if(kind==='link')selectedLink(selector);
    if(kind==='detail')assert(selector.includes(value.offer.id));
    if(kind==='empty-open')assert.equal(width,390);
    if(kind==='empty-close'||kind==='empty-apply')assert.equal(dialogOpen,true);
    if(kind==='empty-field')assert.equal(width===390?dialogOpen:selector.startsWith('form.ac-catalog-filter-panel'),true);
    trace.push({kind:'visible',view:kind,width});
   },
   locator(next){return locator(next==='[data-catalog-result-count]'?'total':next==='h1'?'title':next==='.ac-offer-price-panel'?'price-panel':next==='.ac-price'?'primary-price':next.includes('article')?'articles':next,next);},
   getByRole(role,options){assert.equal(kind,'empty-dialog');assert.equal(role,'button');assert.deepEqual(options,{name:'Показать автомобили',exact:true});
    return locator('empty-apply',selector+' button[data-ac-react-close="1"]:not([data-ac-mobile-close])');},
   async getAttribute(name){const value=witness();trace.push({kind:'attribute',name,width});
    if(name==='href'){assert.equal(kind,'link');return selectedLink(selector);}
    if(name==='data-georgia-manifest')return scenario==='desktop-manifest'&&width===1440
     ||emptyStage('empty-filter-manifest','filter')||emptyStage('empty-back-manifest','back')?'f'.repeat(64):target.manifestSha256;
    if(name==='data-catalog-result-count')return String(value.result.total+(scenario==='desktop-total'&&width===1440
     ||emptyStage('empty-filter-total','filter')||emptyStage('empty-back-total','back')?1:0));
    if(name==='data-prepared-georgia-generation')return scenario==='desktop-detail-generation'&&width===1440?'gen_georgia_999_1':value.offer.preparedGeorgiaSelection.generationId;
    if(name==='data-offer-price-rub'){const price=priceWitness(value.offer);return price.rub===null?null:String(price.rub+(scenario==='desktop-price'&&width===1440?1:0));}
    assert.fail('unplanned DOM attribute '+name);
   },
   async innerText(){const value=witness();if(kind==='title')return value.offer.make+' '+value.offer.model;
    if(kind==='primary-price')return scenario==='desktop-price-text'&&width===1440?'1 ₽':priceWitness(value.offer).text;
    if(kind==='price-panel')return priceWitness(value.offer).panel+'\n'+priceWitness(value.offer).text;
    assert.fail('unplanned DOM text '+kind);
   },
   async count(){if(kind==='price-panel'||kind==='primary-price')return 1;assert.equal(kind,'articles');
    if(emptyStage('empty-filter-cards','filter')||emptyStage('empty-back-cards','back'))return 1;
    return witness().result.items.length;},
   async click(){if(kind==='empty-open'||kind==='empty-close'||kind==='empty-apply'){
     assert(trace.some(row=>row.kind==='hydrated-control'&&row.selector===selector&&row.width===width));
     if(kind==='empty-open'){
      assert.equal(dialogOpen,false);dialogOpen=true;history.push({url:current,document:false,overlay:true});trace.push({kind,width});return;
     }
     if(kind==='empty-apply')return commitFilter('pointer-blur-close');
     closeMobile();return;
    }
    assert.equal(kind,'link');assert(trace.some(row=>row.kind==='hydrated-link'&&row.width===width));
    const url=new URL(selectedLink(selector),ORIGIN).href;history.push({url,document:false});return navigate(url,'click',{document:false});},
   async fill(value){assert.equal(kind,'empty-field');assert.equal(value,'2025');fieldValue=value;trace.push({kind:'empty-fill',width,value});},
   async press(key){assert.equal(kind,'empty-field');assert.equal(key,'Tab');assert.equal(fieldValue,'2025');
    assert(trace.some(row=>row.kind==='hydrated-control'&&row.selector===selector&&row.width===width));
    return commitFilter('keyboard-tab');
   }
  });
  function closeMobile(){
   assert(dialogOpen);assert(history.at(-1)?.overlay);
   dialogOpen=false;
   // Exact C4 OverlayBackHistory retains an applied route on close. Before
   // any route change, closing consumes only the redundant overlay entry.
   if(overlayApplied)history.at(-1).overlay=false;else history.pop();
   overlayApplied=false;trace.push({kind:'empty-close',width,yearFrom:new URL(history.at(-1).url).searchParams.get('yearFrom')});
  }
  async function commitFilter(method){
   assert.equal(fieldValue,'2025');
   if(method==='pointer-blur-close'){
    assert.equal(width,390);assert(dialogOpen);
    trace.push({kind:'empty-apply',width,method});
    if(!emptyFault('empty-overlay-close-late'))closeMobile();
   }
   if(emptyFault('empty-input-no-commit'))return;
   const query=new URLSearchParams({market:'georgia',yearFrom:fieldValue,preparedCut:target.generationId,city:CITY});
   const url=new URL(dealerBrowsingHref('/cars?'+query,null),ORIGIN);
   assert.equal(url.pathname,'/cars/georgia');assert.equal(url.searchParams.has('market'),false);
   // Applying a query with the sheet still open replaces its previous entry
   // with that query, then pushes a new overlay entry above it. Closing after
   // this leaves two filtered routes; one Back cannot reach the original URL.
   if(dialogOpen){
    assert(history.at(-1)?.overlay);history[history.length-1]={url:url.href,document:false};overlayApplied=true;
   }
   history.push({url:url.href,document:false,...(dialogOpen?{overlay:true}:{})});
   trace.push({kind:'filter-commit',width,method,overlayOpen:dialogOpen});
   await navigate(url.href,'filter',{document:false});
   if(method==='pointer-blur-close'&&dialogOpen)closeMobile();
   const wrong=new URL(current);
   if(emptyFault('empty-filter-wrong-year'))wrong.searchParams.set('yearFrom','2024');
   if(emptyFault('empty-filter-wrong-cut'))wrong.searchParams.set('preparedCut','gen_georgia_999_1');
   if(emptyFault('empty-filter-wrong-city'))wrong.searchParams.set('city','Москва');
   if(emptyFault('empty-filter-wrong-market'))wrong.searchParams.set('market','green');
   if(emptyFault('empty-filter-duplicate-query'))wrong.searchParams.append('yearFrom','2025');
   if(emptyFault('empty-filter-duplicate-cut'))wrong.searchParams.append('preparedCut',target.generationId);
   if(emptyFault('empty-filter-unexpected-key'))wrong.searchParams.set('unreviewed','1');
   if(emptyFault('empty-filter-wrong-path'))wrong.pathname='/cars';
   if(emptyFault('empty-filter-foreign-origin'))wrong.hostname='foreign.invalid';
   current=wrong.href;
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
   if(scenario==='detail-http-wrong-cut')observed.searchParams.set('preparedCut','gen_georgia_999_1');
   if(scenario==='detail-http-wrong-path')observed.pathname+='-other';
   listeners.get('response')?.({url:()=>observed.href,status:()=>status,headers:()=>({'content-type':type}),request:()=>({method:()=>method})});
   trace.push({kind:'detail-response',width,status});
  }
  function emptyResponse(url,{late=false}={}){
   if(scenario==='empty-http-missing')return;
   const observed=new URL(url);observed.searchParams.set('_rsc','fixture-empty');
   let status=200,type='text/x-component',method='GET';
   if(late||scenario==='empty-http-status'||scenario==='empty-desktop-http-failure'&&width===1440)status=500;
   if(scenario==='empty-http-mime')type='application/json';
   if(scenario==='empty-http-head')method='HEAD';
   if(scenario==='empty-http-wrong-cut')observed.searchParams.set('preparedCut','gen_georgia_999_1');
   if(scenario==='empty-http-wrong-year')observed.searchParams.set('yearFrom','2024');
   listeners.get('response')?.({url:()=>observed.href,status:()=>status,headers:()=>({'content-type':type}),request:()=>({method:()=>method})});
   trace.push({kind:'empty-response',width,status});
  }
  async function navigate(url,kind,{document=true}={}){
   const parsed=new URL(url);trace.push({kind,width,path:parsed.pathname,yearFrom:parsed.searchParams.get('yearFrom')});
   if(scenario==='operation-error'&&kind==='back'&&width===1440)throw Error('PRIVATE_OTHER_PLAYWRIGHT_EXCEPTION');
   if(document){
    await request(url,{resourceType:'document'});
    for(let n=0;n<assetsPerNavigation;n++)await request(ORIGIN+'/_next/static/chunks/offline-'+n+'.js');
   }else if(kind==='click'&&(!loadedDetails.has(parsed.pathname)||scenario==='desktop-http-failure'&&width===1440)){
    await request(url+'&_rsc=fixture1',{resourceType:'fetch'});
    for(let n=0;n<8;n++)await request(ORIGIN+'/_next/static/chunks/detail-client-'+n+'.js');
   }else if(kind==='filter'&&(!loadedEmpty.has(parsed.href)||scenario==='empty-desktop-http-failure'&&width===1440)){
    await request(url+'&_rsc=fixture-empty',{resourceType:'fetch'});emptyResponse(url);loadedEmpty.add(parsed.href);
   }else if(kind==='back')await request(url+'&_rsc=fixture1',{resourceType:'fetch'});
   if(scenario==='site-budget'&&kind==='back'&&width===1440)
    for(let n=0;n<260;n++)await request(ORIGIN+'/_next/static/chunks/back-cascade-'+n+'.js');
   if(scenario==='late-detail-http-failure'&&kind==='back'&&width===1440)detailResponse(lastDetailUrl,{late:true});
   current=url;lastNavigationKind=kind;lastNavigationWidth=width;
   if(parsed.pathname==='/cars/georgia'){
    view={kind:'catalog',result:await api(parsed,scenario)};fieldValue=appliedYear=parsed.searchParams.get('yearFrom')||'';
    if(kind==='filter')lastEmptyUrl=url;
   }
   else{
    const id=parsed.pathname.match(/^\/cars\/offer\/([a-f0-9]{24})(?:\/|$)/)?.[1],result=await reader.readLocalGeorgiaOffer(id,parsed.searchParams.get('city'),parsed.searchParams.get('preparedCut'));
    assert(result?.offer);view={kind:'detail',offer:result.offer};
    lastDetailUrl=url;
    if(document||!loadedDetails.has(parsed.pathname)||scenario==='desktop-http-failure'&&width===1440)detailResponse(url,{document});
    loadedDetails.add(parsed.pathname);
   }
   return {status:()=>200};
  }
  const page={setDefaultTimeout(value){assert.equal(value,20000);},setDefaultNavigationTimeout(value){assert.equal(value,45000);},
   on(name,fn){assert(['pageerror','response'].includes(name));listeners.set(name,fn);},url:()=>current,
   locator(selector){return locator(selector.includes('a[data-intent-prefetch')?'link':selector.startsWith('[data-georgia-generation')?'catalog':selector.startsWith('main[')?'detail':
    selector.includes('ac-filter-more-button')?'empty-open':selector.includes('input[aria-label="Год: от"]')?'empty-field':
    selector.includes('button[aria-label="Свернуть фильтры"]')?'empty-close':selector.startsWith('form.ac-mobile-filter-sheet')?'empty-dialog':selector,selector);},
   async goto(url){
    const requested=new URL(url),canonical=new URL(canonicalCatalogHref(requested.pathname+requested.search),requested.origin).href;
    // The real middleware sends308, then Playwright goto resolves the final
    // document200. Its history entry contains that canonical destination.
    if(canonical!==url)trace.push({kind:'initial-canonical-redirect',width,status:308});
    history.push({url:canonical,document:true});return navigate(canonical,'goto');
   },
   async goBack(){
    assert(history.length>=2);const departure=history.pop(),previous=current,response=await navigate(history.at(-1).url,'back',{document:departure.document});
    // Model a traversal whose navigation promise settles before the browser
    // publishes its final URL. The commit is independent of any observer wait.
    const backScenario=scenario.replace(/^empty-/, '');
    if(backScenario===(width===390?'mobile-back-url-pending':'desktop-back-url-pending')){
     const destination=current;current=previous;
     pendingBackCommit=new Promise(resolve=>{pendingBackTimer=setTimeout(()=>{
      current=destination;trace.push({kind:'back-url-committed',width});resolve();
     },0);});
    }
    if(backScenario===(width===390?'mobile-back-state-pending':'desktop-back-state-pending')){
     appliedYear='2025';pendingBackState=new Promise(resolve=>{pendingBackStateTimer=setTimeout(()=>{
      appliedYear='';trace.push({kind:'back-state-committed',width});resolve();
     },0);});
    }
    if(emptyFault('empty-back-year-retained'))current=lastEmptyUrl;
    if(emptyFault('empty-back-extra-market')){const wrong=new URL(current);wrong.searchParams.set('market','georgia');current=wrong.href;}
    if(width===1440){
     if(scenario==='empty-back-filter')current=lastEmptyUrl;
     if(scenario==='desktop-back-detail')current=previous;
     if(scenario==='desktop-back-canonical-detail'){const wrong=new URL(previous);wrong.pathname+='/toyota-camry-2018';current=wrong.href;}
     if(scenario==='desktop-back-wrong-cut'){const wrong=new URL(current);wrong.searchParams.set('preparedCut','gen_georgia_999_1');current=wrong.href;}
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
   async waitForFunction(predicate,argument,{timeout}){
    assert(Number.isFinite(timeout)&&timeout>0&&timeout<=20000);
    const previous=globalThis.document;
    try{
     if(typeof argument==='string'){
      selectedLink(argument);
      globalThis.document={querySelector:value=>{assert.equal(value,argument);return {'__reactProps$fixture':scenario==='unhydrated-link'?{}:{onClick(){}}};}};
     }else if(argument.selector){
      assert.deepEqual(argument.events,argument.selector.includes('input')?['onChange','onBlur']:['onClick']);
      const unhydrated=emptyFault('empty-unhydrated-input')&&argument.selector.includes('input')
       ||emptyFault('empty-unhydrated-open')&&argument.selector.includes('ac-filter-more-button')
       ||emptyFault('empty-unhydrated-apply')&&argument.selector.includes('data-ac-react-close');
      globalThis.document={querySelector:value=>{assert.equal(value,argument.selector);return {'__reactProps$fixture':unhydrated?{}:{onClick(){},onChange(){},onBlur(){}}};}};
     }else{
      assert(['2025',''].includes(argument.year));assert.equal(argument.form,'form.ac-catalog-filter-panel');
      globalThis.document={querySelector:value=>{assert.equal(value,argument.form);return {getAttribute:name=>{assert.equal(name,'aria-busy');
       return scenario==='empty-unsettled'||emptyStage('empty-filter-unacknowledged','filter')||emptyStage('empty-back-unacknowledged','back')?'true':'false';},
       querySelector:selector=>{assert.equal(selector,'input[type="hidden"][name="yearFrom"]');
        return {value:emptyStage('empty-filter-stale-year','filter')?'':emptyStage('empty-back-stale-year','back')?'2025':appliedYear};}};}};
     }
     if(!predicate(argument)&&pendingBackState)await pendingBackState;
     if(!predicate(argument))throw Error('PRIVATE_CONTROL_WAIT_TIMEOUT');
    }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
    trace.push({kind:typeof argument==='string'?'hydrated-link':argument.selector?'hydrated-control':'filter-settled',selector:argument.selector,width,yearFrom:argument.year});
   },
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
   },async close(){if(scenario==='empty-late-http-failure')emptyResponse(lastEmptyUrl,{late:true});trace.push({kind:'context-close'});}};
  return {trace,denied,contexts:()=>contextCount,closed:()=>browserClosed,
   async launch(options){assert.equal(options.headless,true);assert.deepEqual(options.args,['--no-sandbox','--disable-dev-shm-usage']);
    return {async newContext(options){contextCount++;assert.equal(options.serviceWorkers,'block');assert.equal(options.viewport.height,1000);
      width=options.viewport.width;trace.push({kind:'context',width});return context;},
     async close(){clearTimeout(pendingBackTimer);clearTimeout(pendingBackStateTimer);browserClosed=true;trace.push({kind:'browser-close'});}};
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
   if(saved.manifest.rows===0&&url.searchParams.has('yearFrom'))assert.equal(url.searchParams.get('yearFrom'),'2025');
   const body=url.pathname==='/api/health'?{ok:true,releaseSha:oracle.runtimeSha,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}:await api(url,scenario);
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
  if(errorCode){assert.equal(report.passed,false);assert.equal(report.failureDiagnostic.errorCode,errorCode);
   if(scenario.startsWith('desktop-back-')||scenario.startsWith('desktop-empty-back-')||scenario==='empty-back-filter'){
    assert.equal(driver.trace.filter(row=>row.kind==='back').length,2,'wrong history never triggers an extra Back');
    assert.equal(report.backNavigationPassed,false);assert.equal(report.identityPassed,false);
   }
   if(scenario==='empty-overlay-close-late'||scenario.startsWith('empty-back-')&&scenario!=='empty-back-filter'){
    assert.equal(driver.trace.filter(row=>row.kind==='back').length,1,'a stale mobile return never triggers an extra Back');
    assert.equal(report.backNavigationPassed,false);assert.equal(report.identityPassed,false);
   }
   if(scenario.startsWith('link-')||scenario==='unhydrated-link')assert.equal(report.detailClickAttempts,0);
  }
  else{
   const populated=saved.manifest.rows!==0;
   assert.equal(report.passed,true);assert.equal(report.siteRequests,populated?assetsPerNavigation+18:assetsPerNavigation+10);assert.equal(report.apiRequests,6);
   assert.equal(driver.trace.filter(row=>row.kind==='initial-canonical-redirect').length,0,'the initial observer URL must already be canonical');
   assert.equal(report.browserRequests.document,1);
   assert.equal(report.detailClickAttempts,populated?2:0);assert.equal(report.detailHttpResponses,populated?1:0);
   assert.equal(report.detailHttpFailures,0);
   assert.equal(report.emptyFilterAttempts,populated?0:2);assert.equal(report.emptyFilterHttpResponses,populated?0:1);
   assert.equal(report.emptyFilterHttpFailures,0);
   assert.equal(report.catalogPage,scenario==='page-two-priced'?2:1);
   if(scenario==='page-two-priced')assert.equal(report.detailCase,'priced');
   const navigation=driver.trace.filter(row=>['goto','click','filter','back','resize'].includes(row.kind));
   assert.deepEqual(navigation.map(row=>[row.kind,row.width]),[['goto',390],[populated?'click':'filter',390],['back',390],['resize',1440],[populated?'click':'filter',1440],['back',1440]]);
   if(!populated){assert.deepEqual(driver.trace.filter(row=>row.kind==='empty-open'||row.kind==='empty-close').map(row=>[row.kind,row.width]),[['empty-open',390],['empty-close',390]]);
    assert.deepEqual(driver.trace.filter(row=>row.kind==='empty-fill').map(row=>[row.width,row.value]),[[390,'2025'],[1440,'2025']]);
    assert.deepEqual(driver.trace.filter(row=>row.kind==='filter-commit').map(row=>[row.width,row.method,row.overlayOpen]),[[390,'pointer-blur-close',false],[1440,'keyboard-tab',false]]);
    assert.deepEqual(driver.trace.filter(row=>row.kind==='filter-settled').map(row=>[row.width,row.yearFrom]),[[390,'2025'],[390,''],[1440,'2025'],[1440,'']]);
    assert.equal(driver.trace.find(row=>row.kind==='empty-close').yearFrom,null);
    assert.equal(navigation.filter(row=>row.kind==='back'&&row.yearFrom===null).length,2);
   }
   const observations=populated?[390,390,1440,1440]:[390,390,390,1440,1440,1440];
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-catalog-result-count').map(row=>row.width),observations);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='attribute'&&row.name==='data-georgia-manifest').map(row=>row.width),observations);
   assert.deepEqual(driver.trace.filter(row=>row.kind==='overflow').map(row=>row.width),[390,1440]);
   assert.equal(report.backNavigationPassed,true);assert.equal(report.generationPinnedPassed,true);assert.equal(report.emptyComplete,saved.manifest.rows===0);
   assert.equal(report.sameCityDetailPassed,saved.manifest.rows===0?null:true);
   if(scenario.endsWith('-back-url-pending'))assert.equal(driver.trace.filter(row=>row.kind==='back-url-committed').length,1);
   if(scenario.endsWith('-back-state-pending'))assert.equal(driver.trace.filter(row=>row.kind==='back-state-committed').length,1);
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
  cases.push({scenario,passed:true,rows:saved.manifest.rows,syntheticPaginationPermutation:scenario==='page-two-priced',syntheticAssetsPerDocument:assetsPerNavigation,apiRequests:report.apiRequests,siteRequests:report.siteRequests,
   initialCanonicalRedirects:driver.trace.filter(row=>row.kind==='initial-canonical-redirect').length,
   catalogPage:report.catalogPage,detailClickAttempts:report.detailClickAttempts,detailHttpResponses:report.detailHttpResponses,
   detailHttpFailures:report.detailHttpFailures,browserRequests:report.browserRequests,
   emptyFilterAttempts:report.emptyFilterAttempts,emptyFilterHttpResponses:report.emptyFilterHttpResponses,emptyFilterHttpFailures:report.emptyFilterHttpFailures,
   navigation:driver.trace.filter(row=>['goto','click','filter','back','resize','empty-open','empty-close','empty-fill','empty-apply','filter-commit','filter-settled','back-state-committed'].includes(row.kind)),failureDiagnostic:report.failureDiagnostic??null});
  return report;
 }
 // Explicit synthetic pressure: the former five full document navigations
 // exceed the unchanged site fence. This is not a production request count.
 await runCase('asset-pressure',{assetsPerNavigation:52});
 await runCase('empty-asset-pressure',{saved:empty,assetsPerNavigation:52});
 await runCase('priced');await runCase('empty',{saved:empty});await runCase('page-two-priced');
 await runCase('empty-mobile-back-url-pending',{saved:empty});await runCase('empty-desktop-back-url-pending',{saved:empty});
 await runCase('empty-mobile-back-state-pending',{saved:empty});await runCase('empty-desktop-back-state-pending',{saved:empty});
 for(const scenario of ['empty-filter-wrong-year','empty-filter-wrong-cut','empty-filter-wrong-city','empty-filter-wrong-market',
  'empty-filter-duplicate-query','empty-filter-wrong-path','empty-filter-foreign-origin','empty-http-missing','empty-http-status',
  'empty-http-mime','empty-http-head','empty-http-wrong-cut','empty-http-wrong-year','empty-desktop-http-failure','empty-late-http-failure'])
  await runCase(scenario,{saved:empty,errorCode:'georgia_local_live_filter'});
 for(const scenario of ['empty-unhydrated-open','empty-unhydrated-input','empty-unhydrated-apply'])
  await runCase(scenario,{saved:empty,errorCode:'georgia_local_live_operation_failed'});
 await runCase('empty-unsettled',{saved:empty,errorCode:'georgia_local_live_filter'});
 await runCase('empty-filter-manifest',{saved:empty,errorCode:'georgia_local_live_catalog_cut'});
 await runCase('empty-filter-total',{saved:empty,errorCode:'georgia_local_live_catalog_count'});
 await runCase('empty-back-filter',{saved:empty,errorCode:'georgia_local_live_back'});
 await runCase('empty-overlay-close-late',{saved:empty,errorCode:'georgia_local_live_back'});
 const emptyFailures=[
  ...['empty-input-no-commit','empty-filter-duplicate-cut','empty-filter-unexpected-key','empty-filter-unacknowledged','empty-filter-stale-year'].map(scenario=>[scenario,'georgia_local_live_filter']),
  ...['empty-back-year-retained','empty-back-extra-market','empty-back-unacknowledged','empty-back-stale-year'].map(scenario=>[scenario,'georgia_local_live_back']),
  ['empty-back-manifest','georgia_local_live_catalog_cut'],
  ...['empty-filter-cards','empty-back-total','empty-back-cards'].map(scenario=>[scenario,'georgia_local_live_catalog_count']),
 ];
 for(const [scenario,errorCode]of emptyFailures)for(const prefix of ['','desktop-'])await runCase(prefix+scenario,{saved:empty,errorCode});
 for(const [scenario,errorCode]of [['empty-unhydrated-input','georgia_local_live_operation_failed'],['empty-filter-manifest','georgia_local_live_catalog_cut'],['empty-filter-total','georgia_local_live_catalog_count'],
  ...['empty-filter-wrong-year','empty-filter-wrong-cut','empty-filter-wrong-city','empty-filter-duplicate-query','empty-filter-foreign-origin'].map(scenario=>[scenario,'georgia_local_live_filter'])])
  await runCase('desktop-'+scenario,{saved:empty,errorCode});
 await runCase('mobile-back-url-pending');await runCase('desktop-back-url-pending');
 for(const scenario of ['desktop-back-detail','desktop-back-canonical-detail','desktop-back-wrong-cut','desktop-back-foreign-origin','desktop-back-wrong-city','desktop-back-wrong-page'])
  await runCase(scenario,{errorCode:'georgia_local_live_back'});
 for(const scenario of ['link-wrong-cut','link-wrong-city','link-wrong-market','link-foreign-origin','link-duplicate-query','link-id-prefix',
  'detail-http-missing','detail-http-status','detail-http-mime','detail-http-head','detail-http-wrong-cut','detail-http-wrong-path','desktop-http-failure','late-detail-http-failure'])
  await runCase(scenario,{errorCode:'georgia_local_live_detail_url'});
 await runCase('unhydrated-link',{errorCode:'georgia_local_live_operation_failed'});
 for(const [scenario,errorCode]of [['desktop-manifest','georgia_local_live_catalog_cut'],['desktop-cut','georgia_local_live_catalog_cut'],
  ['desktop-total','georgia_local_live_catalog_count'],['desktop-detail-generation','georgia_local_live_detail_identity'],
  ['desktop-price','georgia_local_live_same_city_price'],['desktop-price-text','georgia_local_live_same_city_price'],
  ['page-error','georgia_local_live_page_error'],['operation-error','georgia_local_live_operation_failed']])
  await runCase(scenario,{errorCode});
 const bounded=await runCase('site-budget',{errorCode:'georgia_local_live_budget'});
 assert.equal(bounded.siteRequests,256);assert.equal(bounded.apiRequests,5);assert.equal(bounded.failureDiagnostic.phase,'back');assert.equal(bounded.failureDiagnostic.viewport,1440);
 const apiBounded=await runCase('api-budget',{errorCode:'georgia_local_live_budget'});assert.equal(apiBounded.apiRequests,32);
 assert.equal(mutableReads,0);assert.equal(networkRequests,0);
 const report={version:1,kind:'georgia-live-runtime-flow-v1',mode:'synthetic-offline-runtime-fixture',
  runtimeSha:runtimeProof.runtimeSha,runtimeTree:runtimeProof.runtimeTree,passed:true,
  actualSavedReader:true,actualPublicOffer:true,jsonBoundary:true,realBrowser:false,productionAcceptance:false,
  actualCanonicalCatalogHelper:true,canonicalCatalogSourceSha256,syntheticInitialMiddlewareRedirect:true,
  syntheticOverlayBackHistory:true,
  syntheticPaginationPermutationCases:['page-two-priced'],
  syntheticAssetsPerDocumentDefault:42,syntheticDetailChunks:8,siteBudget:256,apiBudget:32,elapsedBudgetMs:240000,mutableReads,networkRequests,cases};
 if(process.env.GEORGIA_LIVE_FLOW_RUNTIME_REPORT)await fs.writeFile(process.env.GEORGIA_LIVE_FLOW_RUNTIME_REPORT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report));
}finally{
 delete globalThis[KEY];await reader?.resetLocalGeorgiaReaderForTests();
 if(storage){storage.readJson=previousRead;storage.readJsonWithMeta=previousReadMeta;}globalThis.fetch=previousFetch;
 if(previousRoot===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=previousRoot;
 for(const cleanup of cleanups.reverse())await cleanup();process.chdir(previousDirectory);
}
