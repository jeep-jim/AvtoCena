import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {checkedGeorgiaLocalTarget} from './georgia-local-code-scope.mjs';
import {checkedGeorgiaLiveSearch,georgiaLiveSourceId} from './georgia-local-live.mjs';
import {georgiaRecommendationsLiveAcceptancePassed} from './georgia-recommendations-browser.mjs';

const ORIGIN='https://avtocena.com',CITY='Владивосток',MAX_BYTES=4*1024**2;
const MARKETS=new Set(['china','japan','korea','uae','europe']);
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_recommendations_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const compact=value=>String(value??'').replace(/\s/gu,'');
const money=value=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER;
// Exact display category in the admitted runtime's retro-offer.ts. Its saved
// ledger may be positive while the public card deliberately says on request.
const retro=row=>{const year=Number(row?.year);return Number.isInteger(year)&&year>=1886&&year<1990;};
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(value);
const hasPrivate=row=>['operational','vin','frameNumber','sourceId'].some(key=>Object.hasOwn(row,key));
const prefix=market=>({georgia:'Georgia',china:'China',korea:'Korea',uae:'Uae'})[market];
export function relatedSavedSelection(row){return row?.['prepared'+prefix(row?.market)+'Selection'];}
export function relatedSavedRub(row,city=CITY){
 const selection=relatedSavedSelection(row),prices=row?.['prepared'+prefix(row?.market)+'CityPrices'];
 if(selection?.version!==1||prices?.version!==1||prices.generationId!==selection.generationId||!Object.hasOwn(prices.values||{},city))return undefined;
 return money(prices.values[city])?prices.values[city]:prices.values[city]===null?null:undefined;
}
export function relatedDetailUrlMatches(value,row,city=CITY){
 try{
  const url=new URL(value,ORIGIN),base='/cars/offer/'+encodeURIComponent(row.id),selection=relatedSavedSelection(row),keys=[...url.searchParams.keys()];
  return id(row.id)&&url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash
   &&(url.pathname===base||url.pathname.startsWith(base+'/')&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.pathname.slice(base.length+1)))
   &&url.searchParams.get('city')===city
   &&new Set(keys).size===keys.length&&keys.every(key=>['market','city','preparedCut'].includes(key))
   &&(!selection||url.searchParams.get('market')===row.market&&url.searchParams.get('preparedCut')===selection.generationId)
   &&(selection||!url.searchParams.has('preparedCut'))
   &&(!url.searchParams.has('market')||url.searchParams.get('market')===row.market)
   &&(row.market==='georgia'||!String(url.searchParams.get('preparedCut')||'').startsWith('gen_georgia_'));
 }catch{return false;}
}
export function checkedGeorgiaRelatedResponse(value,current,target,city=CITY){
 need(value?.kind==='related'&&value.current?.id===current.id&&value.current.market==='georgia'
  &&value.make===current.make&&typeof value.familyModel==='string'&&value.familyModel.length>0
  &&Number.isSafeInteger(value.marketTotal)&&value.marketTotal>0&&typeof value.partial==='boolean'
  &&Array.isArray(value.stockModels)&&value.stockModels.length===0
  &&Array.isArray(value.sameModel)&&value.sameModel.length>0&&value.sameModel.length<=4
  &&Array.isArray(value.marketRows)&&value.marketRows.length>0&&value.marketRows.length<=4
  &&Array.isArray(value.crossMarketGroups)&&value.crossMarketGroups.length<=MARKETS.size,'response');
 const seen=new Set([current.id]),seenMarkets=new Set();
 const check=(row,market)=>{
  need(row&&id(row.id)&&!seen.has(row.id)&&row.market===market&&!hasPrivate(row),'identity_or_private');seen.add(row.id);
  need(typeof row.make==='string'&&typeof row.model==='string'&&Array.isArray(row.images),'row');
  if(market==='georgia')need(georgiaLiveSourceId(row)!==null&&row.preparedGeorgiaSelection?.version===1
   &&row.preparedGeorgiaSelection.generationId===target.generationId&&row.preparedGeorgiaSelection.city===city
   &&relatedSavedRub(row,city)!==undefined,'own_cut');
  else need(!row.preparedGeorgiaSelection,'foreign_cut');
 };
 for(const row of [...value.sameModel,...value.marketRows])check(row,'georgia');
 for(const group of value.crossMarketGroups){
  need(MARKETS.has(group?.market)&&!seenMarkets.has(group.market)&&Array.isArray(group.items)&&group.items.length>0&&group.items.length<=4,'group');
  seenMarkets.add(group.market);for(const row of group.items)check(row,group.market);
 }
 return value;
}
export function sameGeorgiaRelatedOwnSnapshot(a,b){
 return ['current','make','familyModel','marketTotal','stockModels','sameModel','marketRows'].every(key=>same(a?.[key],b?.[key]));
}
export const relatedSavedForeignCandidates=value=>value.crossMarketGroups.flatMap(group=>group.items).filter(row=>['china','korea','uae'].includes(row.market)
 &&!retro(row)&&money(relatedSavedRub(row))&&relatedSavedSelection(row)?.city===CITY);
const savedForeign=value=>relatedSavedForeignCandidates(value)[0];
export function relatedCardPriceMatches(row,visible,city=CITY){
 if(retro(row))return compact(visible)==='Ценапозапросу';
 const rub=relatedSavedRub(row,city);
 if(money(rub))return compact(visible)===compact(Math.round(rub).toLocaleString('ru-RU')+'₽');
 if(rub===null&&row.catalogPricingMode==='seller'&&row.calculationStatus==='needs_data'&&money(row.sellerPriceRub))
  return compact(visible)===compact(Math.round(row.sellerPriceRub).toLocaleString('ru-RU')+'₽');
 if(rub===null&&row.modificationSelection?.status==='selection_required')return compact(visible)==='Выбратьмодификацию';
 if(rub===null)return compact(visible)==='Ценапозапросу';
 return null;
}

/** Actual public observations only. All data comes from the accepted local
 * catalogues; this observer cannot refresh a source, calculate a quote or write.
 * The two model searches are bounded discovery, not a promise of global stock. */
export async function runGeorgiaRecommendationsLive({environment=process.env,fetcher=globalThis.fetch}={}){
 const started=Date.now(),deadline=started+240000,release=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
 need(/^[a-f0-9]{40}$/.test(release||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
 const target=checkedGeorgiaLocalTarget({generationId:environment.GEORGIA_GENERATION_ID,manifestSha256:environment.GEORGIA_MANIFEST_SHA256});
 const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
 const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===release&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
 const report={version:1,kind:'georgia-recommendations-live-v1',release,nonce,
  generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),georgiaTarget:target,
  city:CITY,viewports:[390,1440],passed:false,apiPassed:false,sameMarketPassed:false,otherMarketsPassed:null,crossMarketCase:null,
  cityPassed:false,pricePassed:false,publicDtoPassed:false,identityPassed:false,navigationPassed:false,
  backNavigationPassed:false,generationPinnedPassed:false,readOnlyFencePassed:false,healthBeforePassed:false,healthAfterPassed:false,
  timingObserved:false,speedGateRequired:false,speedPassed:null,productionMutations:0,directSupplierApiRequests:0,
  unexpectedRequests:0,apiRequests:0,siteRequests:0,elapsedMs:0,checkedAt:new Date().toISOString(),
  observations:[],discovery:[],blocked:{images:0,api:0,external:0,method:0,websocket:0},screenshots:[],requests:[],allowedRequests:[]};
 let browser,phase='health_before',width=null,budgetExceeded=false;
 const timer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},240000);timer.unref();
 const remaining=()=>{need(!budgetExceeded&&Date.now()<deadline,'budget');return Math.min(30000,deadline-Date.now());};
 const admit=api=>{remaining();need(report.siteRequests<256&&(!api||report.apiRequests<32),'budget');report.siteRequests++;if(api)report.apiRequests++;};
 const readJson=async(relative,{georgia=false}={})=>{
  const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');admit(true);
  report.allowedRequests.push({method:'GET',origin:url.origin,path:url.pathname,api:true});
  const began=Date.now(),response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(remaining())});
  need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
  if(georgia)need(response.headers.get('x-avtocena-georgia-generation')===target.generationId&&response.headers.get('x-avtocena-georgia-manifest')===target.manifestSha256,'headers');
  const chunks=[];let size=0;for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'size');chunks.push(Buffer.from(chunk));}
  const bytes=Buffer.concat(chunks,size);report.requests.push({kind:georgia?'catalog':url.pathname==='/api/health'?'health':'recommendations',status:response.status,bytes:size,sha256:hash(bytes),elapsedMs:Date.now()-began});
  return JSON.parse(bytes);
 };
 const health=async()=>{const data=await readJson('/api/health');need(data.ok===true&&data.releaseSha===release&&data.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');};
 const recommendationQuery=row=>'/api/catalog/recommendations?'+new URLSearchParams({kind:'related',id:row.id,city:CITY,preparedCut:target.generationId});
 try{
  await health();report.healthBeforePassed=true;
  let current,data;
  for(const [make,model] of [['Chevrolet','Trail Blazer'],['Toyota','Camry']]){
   phase='discover_'+make;
   const listing=checkedGeorgiaLiveSearch(await readJson('/api/catalog/georgia?'+new URLSearchParams({market:'georgia',make,model,city:CITY,preparedCut:target.generationId,page:'1',pageSize:'24'}),{georgia:true}),target,{allowEmpty:true,city:CITY});
   const row=listing.items.find(item=>money(relatedSavedRub(item)))||listing.items[0];
   if(!row){report.discovery.push({make,model,total:listing.total,available:false});continue;}
   const related=checkedGeorgiaRelatedResponse(await readJson(recommendationQuery(row)),row,target);
   const candidate=savedForeign(related);
   report.discovery.push({make,model,total:listing.total,currentId:row.id,sameModel:related.sameModel.length,marketRows:related.marketRows.length,crossMarkets:related.crossMarketGroups.map(group=>({market:group.market,count:group.items.length})),partial:related.partial,available:Boolean(candidate)});
   current=row;data=related;if(candidate)break;
  }
  need(current&&data,'available_own_market');
  phase='warm';const warm=checkedGeorgiaRelatedResponse(await readJson(recommendationQuery(current)),current,target);
  // Pin only this market. A neighbour may independently publish while this
  // check runs; its actual browser response is validated separately below.
  need(sameGeorgiaRelatedOwnSnapshot(data,warm),'warm');data=warm;report.apiPassed=true;report.publicDtoPassed=true;
  phase='browser_import';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright'),{chromium}=playwright.chromium?playwright:playwright.default;
  browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const detail='/cars/offer/'+current.id+'?'+new URLSearchParams({market:'georgia',city:CITY,preparedCut:target.generationId});
  for(width of report.viewports){
   phase='context_'+width;
   const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
   // A stale visitor city must not replace the quote bound to the detail URL.
   await context.addCookies([{name:'avtocena_city',value:encodeURIComponent('Москва'),url:ORIGIN}]);
   await context.addInitScript(()=>{try{localStorage.setItem('avtocena_city','Москва');}catch{}});
   if(typeof context.routeWebSocket==='function')await context.routeWebSocket('**/*',socket=>{report.blocked.websocket++;socket.close();});
   await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),api=url.pathname.startsWith('/api/');
    if(!['GET','HEAD'].includes(request.method())){report.blocked.method++;await route.abort('blockedbyclient');return;}
    if(url.origin!==ORIGIN){report.blocked.external++;await route.abort('blockedbyclient');return;}
    if(request.resourceType()==='image'){report.blocked.images++;await route.abort('blockedbyclient');return;}
    const ownRec=url.pathname==='/api/catalog/recommendations'&&url.searchParams.get('kind')==='related'&&url.searchParams.get('id')===current.id&&url.searchParams.get('city')===CITY&&url.searchParams.get('preparedCut')===target.generationId;
    const ownCatalog=url.pathname==='/api/catalog/georgia'&&url.searchParams.get('city')===CITY&&url.searchParams.get('preparedCut')===target.generationId;
    if(api&&!ownRec&&!ownCatalog){report.blocked.api++;await route.abort('blockedbyclient');return;}
    try{admit(api);report.allowedRequests.push({method:request.method(),origin:url.origin,path:url.pathname,api});await route.continue();}catch{budgetExceeded=true;await route.abort('blockedbyclient');}
   });
   const page=await context.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
   let pageErrors=0,browserResponses=0,browserResponseFailure=false,browserData=null;const responses=[];page.on('pageerror',()=>pageErrors++);
   page.on('response',response=>{
    const url=new URL(response.url());if(url.origin!==ORIGIN||url.pathname!=='/api/catalog/recommendations'||url.searchParams.get('id')!==current.id)return;
    responses.push((async()=>{
     need(response.status()===200&&response.request().method()==='GET','browser_api_http');
     const raw=await response.body();need(raw.length>0&&raw.length<=MAX_BYTES,'browser_api_size');
     const body=checkedGeorgiaRelatedResponse(JSON.parse(raw),current,target);need(sameGeorgiaRelatedOwnSnapshot(body,data),'browser_api_binding');browserData=body;browserResponses++;
    })().catch(()=>{browserResponseFailure=true;}));
   });
   phase='detail_'+width;const navigation=await page.goto(ORIGIN+detail,{waitUntil:'domcontentloaded',timeout:remaining()});need(navigation?.status()===200,'detail_http');
   const main=page.locator('main[data-offer-id="'+current.id+'"]');await main.waitFor({state:'visible',timeout:remaining()});
   need(await main.getAttribute('data-prepared-georgia-generation')===target.generationId,'detail_cut');
   const startUrl=page.url();
   const observe=async()=>{
    phase='recommendations_'+width;
    const deferred=page.locator('[data-deferred-recommendations="related"]').first();await deferred.scrollIntoViewIfNeeded({timeout:remaining()});
    await page.waitForFunction(()=>document.querySelector('[data-deferred-recommendations="related"]')?.getAttribute('aria-busy')==='false'&&Boolean(document.querySelector('[data-related-offers]')),null,{timeout:remaining()});
    await Promise.all(responses);need(browserResponses>0&&!browserResponseFailure,'browser_api_binding');
    const shown=browserData;need(shown,'browser_api_binding');
    const root=page.locator('[data-related-offers]').first();await root.waitFor({state:'visible',timeout:remaining()});
    const groups=[{selector:'[data-related-section="market-model"]',rows:shown.sameModel},{selector:'[data-related-section="market"]',rows:shown.marketRows},...shown.crossMarketGroups.map(group=>({selector:'[data-related-market="'+group.market+'"]',rows:group.items}))];
    let pricesChecked=0,mileageChecked=0;
    for(const group of groups){
     const section=root.locator(group.selector);need(await section.count()===1,'section');const cards=section.locator('article.ac-catalog-card');need(await cards.count()===group.rows.length,'card_count');
     for(let index=0;index<group.rows.length;index++){
      const row=group.rows[index],card=cards.nth(index),href=await card.locator('a[data-intent-prefetch]').first().getAttribute('href');
      need(relatedDetailUrlMatches(href,row),'card_url');
      const mileage=card.locator('[data-catalog-mileage]');need(await mileage.count()===1,'mileage');
      if(typeof row.mileageKm==='number'&&Number.isFinite(row.mileageKm)&&row.mileageKm>=0){need(compact(await mileage.innerText())===compact(row.mileageKm.toLocaleString('ru-RU')+'км'),'mileage');mileageChecked++;}
      else need((await mileage.getAttribute('aria-label'))==='Пробег не указан','mileage_unknown');
      const price=card.locator('.ac-price, [data-price-on-request] > p:last-child, [data-retro-price] > p:last-child');
      const text=await price.count()===1?await price.innerText():(await card.innerText()).includes('Выбрать модификацию')?'Выбрать модификацию':'';
      const matches=relatedCardPriceMatches(row,text);if(matches!==null){need(matches,'price');pricesChecked++;}
     }
     const all=new URL(await section.locator('a.ac-market-all-link').first().getAttribute('href'),ORIGIN);
     need(all.origin===ORIGIN&&all.searchParams.get('city')===CITY,'all_city');
     if(group.rows[0].market==='georgia')need(all.searchParams.get('preparedCut')===target.generationId,'all_cut');
     else need(all.searchParams.get('preparedCut')!==target.generationId,'all_foreign_cut');
    }
    need(pricesChecked>=shown.sameModel.length+shown.marketRows.length+(savedForeign(shown)?1:0),'price_coverage');
    return {data:shown,pricesChecked,mileageChecked};
   };
   let observed=await observe(),navigationSnapshot=observed.data,crossCardNavigationPassed=null;
   phase='screenshot_'+width;
   const screen=path.join(path.dirname(environment.OUTPUT||'georgia-recommendations-live.json'),width+'-recommendations.png');
   await fs.mkdir(path.dirname(screen),{recursive:true});await page.screenshot({path:screen,fullPage:false});
   const screenBytes=await fs.readFile(screen);report.screenshots.push({name:path.basename(screen),bytes:screenBytes.length,sha256:hash(screenBytes),width,
    snapshotRole:'initial_before_navigation',relatedResponseSha256:hash(JSON.stringify(observed.data)),
    currentId:current.id,sameModelIds:observed.data.sameModel.map(row=>row.id),marketIds:observed.data.marketRows.map(row=>row.id),
    crossMarketGroups:observed.data.crossMarketGroups.map(group=>({market:group.market,itemsIds:group.items.map(row=>row.id)}))});
   for(const name of ['own','cross']){
    navigationSnapshot=observed.data;
    const row=name==='own'
     ?navigationSnapshot.marketRows.find(row=>money(relatedSavedRub(row)))||navigationSnapshot.sameModel.find(row=>money(relatedSavedRub(row)))||navigationSnapshot.marketRows[0]
     :savedForeign(navigationSnapshot);
    if(!row)continue;
    phase=name+'_navigation_'+width;
    const selector='[data-related-offers] article a[data-intent-prefetch][href^="/cars/offer/'+row.id+'"]';
    const link=page.locator(selector).first();await link.scrollIntoViewIfNeeded({timeout:remaining()});const href=await link.getAttribute('href');need(relatedDetailUrlMatches(href,row),'click_url');
    await page.waitForFunction(selector=>{const node=document.querySelector(selector);return node&&Object.keys(node).some(key=>key.startsWith('__reactProps$')&&typeof node[key]?.onClick==='function');},selector,{timeout:remaining()});
    await link.click({timeout:remaining()});await page.waitForURL(url=>relatedDetailUrlMatches(url.href,row),{waitUntil:'domcontentloaded',timeout:remaining()});
    const child=page.locator('main[data-offer-id="'+row.id+'"]');await child.waitFor({state:'visible',timeout:remaining()});
    const selection=relatedSavedSelection(row);
    if(row.market==='georgia')need(await child.getAttribute('data-prepared-georgia-generation')===selection.generationId,'navigation_cut');
    if(money(relatedSavedRub(row))){
     // Foreign detail pages expose identity and the saved price, but do not
     // advertise a data-prepared-<market>-generation HTML attribute.
     const price=child.locator('.ac-offer-price-panel .ac-price');await price.waitFor({state:'visible',timeout:remaining()});
     need(await child.getAttribute('data-offer-price-rub')===String(relatedSavedRub(row))&&relatedCardPriceMatches(row,await price.innerText())===true,'navigation_price');
    }
    phase=name+'_back_'+width;await page.goBack({waitUntil:'domcontentloaded',timeout:remaining()});
    await page.waitForURL(url=>url.href===startUrl,{waitUntil:'domcontentloaded',timeout:remaining()});need(page.url()===startUrl,'back_url');observed=await observe();
    if(name==='cross')crossCardNavigationPassed=true;
   }
   need(pageErrors===0,'page_error');
   report.observations.push({width,currentId:current.id,sameModelIds:navigationSnapshot.sameModel.map(row=>row.id),marketIds:navigationSnapshot.marketRows.map(row=>row.id),
    crossMarketGroups:navigationSnapshot.crossMarketGroups.map(group=>({market:group.market,itemsIds:group.items.map(row=>row.id)})),
    crossMarketCase:crossCardNavigationPassed===true?'available_saved':'no_available_saved_offer',crossCardNavigationPassed,
    savedCrossNavigationCandidates:relatedSavedForeignCandidates(navigationSnapshot).length,
    navigationResponseSha256:hash(JSON.stringify(navigationSnapshot)),finalResponseSha256:hash(JSON.stringify(observed.data)),
    pricesChecked:observed.pricesChecked,mileageChecked:observed.mileageChecked,browserResponses,
    ownCardNavigationPassed:true,backPassed:true,pricePassed:true,cityPassed:true,identityPassed:true,pageErrors});
   await context.close();
  }
  await browser.close();browser=null;phase='health_after';await health();report.healthAfterPassed=true;
  need(report.allowedRequests.length===report.siteRequests&&report.allowedRequests.every(request=>request.origin===ORIGIN&&['GET','HEAD'].includes(request.method)
   &&(!request.api||['/api/health','/api/catalog/georgia','/api/catalog/recommendations'].includes(request.path))),'request_fence');
  for(const key of ['sameMarketPassed','cityPassed','pricePassed','identityPassed','navigationPassed','backNavigationPassed','generationPinnedPassed','readOnlyFencePassed'])report[key]=true;
  const crossPassed=report.observations.filter(row=>row.crossCardNavigationPassed===true).length;
  report.otherMarketsPassed=crossPassed===2?true:null;
  report.crossMarketCase=crossPassed===2?'available_saved':crossPassed===1?'partially_available_saved':'no_available_saved_offer';
  report.timingObserved=true;report.passed=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  need(georgiaRecommendationsLiveAcceptancePassed(report,{runtimeSha:release,nonce,georgiaTarget:target,
   generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
 }catch(error){report.passed=false;report.failure={phase,width,code:/^georgia_recommendations_live_[a-z_]+$/.test(error?.message||'')?error.message:'georgia_recommendations_live_observation_failed'};}
 finally{
  clearTimeout(timer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  if(budgetExceeded||report.elapsedMs>240000)report.passed=false;
  if(environment.OUTPUT){await fs.mkdir(path.dirname(environment.OUTPUT),{recursive:true});await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});}
 }
 return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const report=await runGeorgiaRecommendationsLive();process.stdout.write(JSON.stringify({passed:report.passed,report:process.env.OUTPUT})+'\n');if(!report.passed)process.exitCode=1;
}
