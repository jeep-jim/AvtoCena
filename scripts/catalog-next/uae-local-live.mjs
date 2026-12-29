import {isManagementPreparationRuntime} from './management-preparation-runtime.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {UAE_LOCAL_CODE_SCOPE,UAE_LOCAL_TIMING_POLICY,checkedUaeLocalTarget} from './uae-local-code-scope.mjs';
import {uaeLocalLiveAcceptancePassed} from './uae-local-code-browser.mjs';

const ORIGIN='https://avtocena.com',CITY='Новокузнецк',MAX_BYTES=4*1024**2;
const hash=raw=>createHash('sha256').update(raw).digest('hex');
class UaeLiveCheckError extends Error {}
const need=(value,code)=>{if(!value)throw new UaeLiveCheckError('uae_local_live_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digits=value=>String(value).replace(/[^0-9]/g,'');
const ERROR_CODES=new Set(['binding','oracle_size','oracle','search','items','generation_headers','budget','origin','http',
  'response_size','health','warm','pagination','priced_detail','filter','detail_url','detail_identity','same_city_price',
  'overflow','page_error','report_binding'].map(code=>'uae_local_live_'+code));

export function checkedUaeLiveSearch(value,target,{allowEmpty=false,allowZeroPriced=false}={}) {
  const observedAt=value?.preparedUae?.sourceObservedAt;
  need(typeof observedAt==='string'&&Number.isFinite(Date.parse(observedAt))&&value?.ok===true
    &&value.generationId===target.generationId&&value.preparedUae?.generationId===target.generationId
    &&value.preparedUae?.manifestSha256===target.manifestSha256&&Number.isSafeInteger(value.total)
    &&(value.total>0||allowZeroPriced&&value.total===0&&value.items?.length===0)
    &&Array.isArray(value.items)&&(allowEmpty||value.items.length>0)&&value.items.length<=24
    &&new Set(value.items.map(row=>row.id)).size===value.items.length
    &&!['partial','stale','interrupted','countIncomplete'].some(key=>value[key]===true),'search');
  // The paid UAE snapshot has no year floor or ceiling. An unknown year stays
  // unknown; it is neither invented nor treated as a reason to hide a vehicle.
  need(value.items.every(row=>/^[a-f0-9]{24}$/.test(row.id||'')&&row.market==='uae'&&row.paidDubicars===true
    &&(!Object.hasOwn(row,'sourceOfferId')||typeof row.sourceOfferId==='string'&&/^[0-9]{1,32}$/.test(row.sourceOfferId)
      &&hash('dubicars_uae_exact:'+row.sourceOfferId).slice(0,24)===row.id)
    &&(row.year===undefined||row.year===null||Number.isSafeInteger(row.year)&&row.year>=0)
    &&row.preparedUaeSelection?.generationId===target.generationId&&row.preparedUaeSelection?.city===CITY),'items');
  return value;
}

export function uaeLiveDetailPathMatches(pathname,offerId) {
  if(!/^[a-f0-9]{24}$/.test(offerId||''))return false;
  const base='/cars/offer/'+offerId;
  return pathname===base||pathname.startsWith(base+'/')
    &&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname.slice(base.length+1))&&pathname.length<=base.length+161;
}

export function selectUaeLivePricedDetail(items) {
  return items.find(row=>Number.isFinite(row.totalRub)&&row.totalRub>0&&typeof row.make==='string'&&row.make
    // Retro cars remain in the inventory; their accepted UI says price on
    // request, so they cannot witness the displayed numeric-price equality.
    &&!(Number.isInteger(Number(row.year))&&Number(row.year)>=1886&&Number(row.year)<1990));
}

// Invoked only by the data cycle. A code release alone can still serve the
// earlier price generation. Its browser contract and receipts stay unchanged.
const FREIGHT_WORKER='782f8ad661f1f2ba383231acf6600a404f5340f8',PORT='Астрахань';
const customFreight=car=>car.vehicleCategory==='N1'&&Number.isFinite(car.transportToBorderRub)&&car.transportToBorderRub>=0;
const sameDetailCity=(value,city)=>value===city||(city===CITY&&value==='novokuznetsk')||(city===PORT&&value==='astrakhan');
function detailAddress(value,id,city,generationId) {
  const url=new URL(value,ORIGIN),p=url.searchParams;
  need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash&&uaeLiveDetailPathMatches(url.pathname,id)
    &&p.size===3&&p.get('market')==='uae'&&sameDetailCity(p.get('city'),city)&&p.get('preparedCut')===generationId,'detail_url');
  return url;
}

// A streamed React child is emitted outside <main> in a hidden segment.
// Resolve only the exact server-issued $RS(S,P) pair reachable from this
// card. Never execute scripts or accept an unrelated hidden price panel.
function joinOfferSegments(root,main) {
  const slots=root.querySelectorAll('template[id]'),parts=root.querySelectorAll('div[hidden][id]');
  const links=new Map();
  for(const script of root.querySelectorAll('script:not([src])')){
    const move=/(?:^|;)\$RS\("(S:[0-9a-f]+)","(P:[0-9a-f]+)"\);?\s*$/.exec(script.rawText);
    if(!move)continue;
    need(!links.has(move[2])&&links.size<256,'segment_links');
    links.set(move[2],move[1]);
  }
  const used=new Set();
  function join(node) {
    for(const slot of node.querySelectorAll('template[id]')){
      const id=slot.getAttribute('id'),key=links.get(id);
      if(!key)continue;
      const matches=parts.filter(part=>part.getAttribute('id')===key);
      need(!used.has(key)&&matches.length===1&&slots.filter(s=>s.getAttribute('id')===id).length===1,'segment_identity');
      used.add(key);
      const part=matches[0];
      need(!part.querySelector('main[data-offer-id]'),'segment_scope');
      join(part);
      part.remove();slot.replaceWith(...part.childNodes);
    }
  }
  join(main);
}

// Read server-rendered markup only. Next may canonicalize the legacy ID URL
// with a permanent HTTP redirect or a streamed meta refresh. Neither is
// followed automatically, and an issued slug must still identify this card.
async function freightDetail(get,car,city,generationId,freight,domestic) {
  const {parse}=createRequire(import.meta.url)('next/dist/compiled/node-html-parser');
  let path='/cars/offer/'+car.id+'?'+new URLSearchParams({market:'uae',city,preparedCut:generationId});
  // A Cyrillic city redirect may precede the vehicle slug redirect. Validate every hop.
  for(let hop=0;hop<3;hop++){
    const response=await get(detailAddress(path,car.id,city,generationId),true);
    const root=response.body&&parse(response.body);
    const redirect=response.location||root?.querySelector('meta#__next-page-redirect')?.getAttribute('content')?.match(/^[01];url=(.+)$/)?.[1];
    if(redirect){path=redirect;continue;}
    const [main,...others]=root.querySelectorAll('main[data-offer-id]');
    need(main?.getAttribute('data-offer-id')===car.id&&!others.length,'detail_identity');
    joinOfferSegments(root,main);
    // A saved private scenario may intentionally replace the public quote.
    if(main.querySelector('.ac-inline-parameters.ac-personal-parameters'))return false;
    const total=car.preparedUaeCityPrices.values[city];
    const schema=JSON.parse(main.querySelector('script[type="application/ld+json"]')?.rawText||'null');
    need(schema?.['@type']==='Car'&&schema.offers?.priceCurrency==='RUB'&&schema.offers.price===total
      &&schema.offers.url===schema.url&&main.getAttribute('data-offer-price-rub')===String(total),'same_city_price');
    detailAddress(schema.url,car.id,city,generationId);
    const [block,...extra]=main.querySelectorAll('.ac-original-calculation details.ac-offer-breakdown');
    need(block&&!extra.length,'breakdown');
    const lines=block.querySelectorAll('[data-price-line]').map(row=>({
      id:row.getAttribute('data-price-line'), amount:Number(row.getAttribute('data-price-amount-rub')),
      text:digits(row.querySelector('.ac-cost-amount')?.text||'')}));
    need(lines.every(row=>Number.isSafeInteger(row.amount))&&lines.reduce((sum,row)=>sum+row.amount,0)===total,'breakdown_sum');
    for(const [id,expected] of [['logistics',freight],['rf-delivery',domestic]]){
      const matches=lines.filter(row=>row.id===id);
      need(expected===0?matches.length===0:matches.length===1&&matches[0].amount===expected
        &&matches[0].text===String(expected),'breakdown_'+id);
    }
    return true;
  }
  need(false,'detail_redirect');
}

/** Bounded aggregate evidence only, no card identifiers or raw responses.
 * The first search deliberately omits preparedCut: a retained rollback can
 * also answer pinned queries. Bind the public rates to the active manifest. */
export async function verifyUaePublishedLogistics(options) {
  let phase='input';
  try {return await checkPublishedLogistics(options,next=>{phase=next;});}
  catch(error){
    if(error instanceof UaeLiveCheckError)throw error;
    // Do not forward parser errors, URL fragments, card identities or response data.
    need(false,'freight_'+phase+'_failed');
  }
}
async function checkPublishedLogistics({generationId,manifestSha256,pricingRuntimeSha,pricingAsOf,
  ledger,fetcher=globalThis.fetch},mark) {
  if(pricingRuntimeSha!==FREIGHT_WORKER&&!isManagementPreparationRuntime(pricingRuntimeSha))return null;
  const target=checkedUaeLocalTarget({generationId,manifestSha256});
  // The first unpinned search opens the new immutable SQLite files and
  // checks them. Give only this read another minute. Keep the same 13 GETs
  // maximum, detail deadlines and a single deadline for the entire probe.
  const signal=AbortSignal.timeout(150000);
  let requests=0;
  async function get(url,html=false) {
    need(++requests<=13&&url.origin===ORIGIN,'budget');
    const phase=!html?'search':sameDetailCity(url.searchParams.get('city'),PORT)?'port':'city';
    mark(phase);
    const deadline=AbortSignal.timeout(html?30000:90000);
    const request=AbortSignal.any([signal,deadline]);
    const read=async (operation,step)=>{
      try {return await operation();}
      catch(error){
        if(error instanceof UaeLiveCheckError)throw error;
        need(false,'freight_'+phase+'_'+(signal.aborted?'deadline':deadline.aborted?'timeout':step));
      }
    };
    const response=await read(()=>fetcher(url,{method:'GET',cache:'no-store',credentials:'omit',redirect:'manual',
      signal:request}),'fetch');
    need(!response.redirected&&(!response.url||response.url===url.href),'origin');
    if(html&&[307,308].includes(response.status)){
      const location=response.headers.get('location');await response.body?.cancel();
      need(location,'detail_url');return {location};
    }
    need(response.status===200&&(html?/^text\/html(?:;|$)/i:/^application\/json(?:;|$)/i).test(response.headers.get('content-type')),'http');
    if(!html)need(response.headers.get('x-avtocena-uae-generation')===generationId
      &&response.headers.get('x-avtocena-uae-manifest')===manifestSha256,'generation_headers');
    const chunks=[];let size=0;
    await read(async()=>{
      for await(const chunk of response.body){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(chunk);}
    },'body');
    need(size>0,'response_size');return {body:Buffer.concat(chunks,size).toString('utf8')};
  }
  const query=new URLSearchParams({market:'uae',city:CITY,page:'1',pageSize:'24',hasPrice:'yes',includeRates:'1'});
  const response=await get(new URL('/api/catalog/search?'+query,ORIGIN));
  let data;
  try {data=JSON.parse(response.body);} catch {need(false,'freight_search_json');}
  const first=checkedUaeLiveSearch(data,target,{allowEmpty:true,allowZeroPriced:true});
  need(first.page===1&&first.items.length===Math.min(24,first.total)
    &&first.items.every(car=>Number.isSafeInteger(car.totalRub)&&car.totalRub>0),'priced_detail');
  const [usd,...duplicates]=first.rates?.filter(rate=>rate.currency==='USD')||[];
  need(usd&&!duplicates.length&&Number.isFinite(usd.effectiveRate)&&usd.effectiveRate>0&&Number.isFinite(Date.parse(usd.rateDate))
    &&(!first.total||Math.abs(Date.parse(pricingAsOf)-Date.parse(usd.rateDate))<=4*86400000)
    &&Number.isFinite(Date.parse(pricingAsOf))&&first.preparedUae.pricingAsOf===pricingAsOf&&first.ratesUpdatedAt===pricingAsOf,'generation_fx');
  const logisticsRub=Math.round(4000*usd.effectiveRate);
  need(Number.isSafeInteger(logisticsRub)&&logisticsRub>0,'generation_fx');
  if(ledger)need(ledger.rateDate===usd.rateDate&&ledger.rateRub===usd.effectiveRate&&ledger.logisticsUsd===4000
    &&ledger.logisticsRub===logisticsRub&&first.total<=ledger.pricedRows&&(!ledger.pricedRows||first.total>0),'ledger');
  const result={pricingRuntimeSha,generationId,manifestSha256,pricingAsOf,rateRub:usd.effectiveRate,rateDate:usd.rateDate,
    logisticsUsd:4000,logisticsRub,pricedCount:first.total,checkedCities:0,tariffVerified:false};
  const candidates=first.items.filter(car=>selectUaeLivePricedDetail([car]))
    // Saved previews can replace the original public calculation on the card.
    // Keep standard freight first and prefer an unchanged quote within it.
    .sort((a,b)=>Number(customFreight(a))-Number(customFreight(b))
      ||Number(Boolean(a.savedCalculationPreview))-Number(Boolean(b.savedCalculationPreview)));
  for(const car of candidates.slice(0,3)){
    const prices=car.preparedUaeCityPrices,quote=car.calculationSnapshot?.deliveryQuote;
    need(prices?.generationId===generationId&&prices.values?.[CITY]===car.totalRub
      &&Number.isSafeInteger(prices.values[PORT])&&prices.values[PORT]>0&&prices.values[PORT]<car.totalRub
      &&quote?.status==='estimated'&&quote.city===CITY&&quote.origin===PORT
      &&Number.isSafeInteger(quote.amountRub)&&quote.amountRub>0,'city_index');
    const custom=customFreight(car),freight=custom?car.transportToBorderRub:logisticsRub;
    mark('city');
    if(!await freightDetail(get,car,CITY,generationId,freight,quote.amountRub))continue;
    mark('port');
    if(!await freightDetail(get,car,PORT,generationId,freight,0))continue;
    return {...result,status:'verified',checkedCities:2,tariffVerified:!custom,customTransport:custom,requests};
  }
  return {...result,status:'no_eligible_card',requests};
}

/** One bounded live acceptance of the exact prepared UAE generation. Ordinary
 * API and browser reads only; no supplier, authentication, response replacement
 * or mutation capability. Timing is recorded, never converted to a speed pass. */
export async function runUaeLocalLive({environment=process.env,fetcher=globalThis.fetch}={}) {
  const started=Date.now(),deadline=started+240000;
  const runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
  need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
  const target=checkedUaeLocalTarget({generationId:environment.UAE_GENERATION_ID,manifestSha256:environment.UAE_MANIFEST_SHA256});
  const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
  const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
  const report={version:1,kind:'uae-local-browser-v1',codeScope:UAE_LOCAL_CODE_SCOPE,release:runtimeSha,nonce,
    generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),uaeTarget:target,
    timingPolicy:UAE_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:false,
    passed:false,catalogPassed:false,filterPassed:false,paginationPassed:false,sameCityDetailPassed:false,
    identityPassed:false,readOnlyBrowserFence:false,generationPinnedPassed:false,
    productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,
    elapsedMs:0,checkedAt:new Date().toISOString()};
  let browser,budgetExceeded=false,phase='initial',viewport=null;
  const admit=()=>need(Date.now()<deadline&&report.apiRequests<32&&report.siteRequests<256,'budget');
  const totalTimer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},240000);totalTimer.unref();
  async function json(relative,{uae=true}={}) {
    admit();report.apiRequests++;report.siteRequests++;
    const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
    const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',
      signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
    need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
    if(uae)need(response.headers.get('x-avtocena-uae-generation')===target.generationId
      &&response.headers.get('x-avtocena-uae-manifest')===target.manifestSha256,'generation_headers');
    const chunks=[];let size=0;
    for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
    return JSON.parse(Buffer.concat(chunks,size));
  }
  async function health(){const value=await json('/api/health',{uae:false});need(value.ok===true&&value.releaseSha===runtimeSha
    &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');}
  const query=new URLSearchParams({market:'uae',city:CITY,pageSize:'24',page:'1'});
  try {
    phase='health';await health();
    phase='search_first';const first=checkedUaeLiveSearch(await json('/api/catalog/search?'+query),target);
    phase='search_warm';const warm=checkedUaeLiveSearch(await json('/api/catalog/search?'+query),target);
    need(first.total===warm.total&&same(first.items.map(x=>[x.id,x.totalRub]),warm.items.map(x=>[x.id,x.totalRub])),'warm');
    query.set('page','2');query.set('preparedCut',target.generationId);
    phase='search_page2';const second=checkedUaeLiveSearch(await json('/api/catalog/search?'+query),target,{allowEmpty:true});
    need(second.total===first.total&&second.page===2&&second.items.every(row=>!first.items.some(old=>old.id===row.id))
      &&second.items.length===Math.min(24,Math.max(0,first.total-24)),'pagination');
    report.catalogPassed=true;report.paginationPassed=true;
    const car=selectUaeLivePricedDetail([...first.items,...second.items]);
    need(car,'priced_detail');query.set('page','1');query.set('make',car.make);
    if(Number.isSafeInteger(car.year)&&car.year>=1886){query.set('yearFrom',String(car.year));query.set('yearTo',String(car.year));}
    phase='search_filter';const filtered=checkedUaeLiveSearch(await json('/api/catalog/search?'+query),target);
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
          ||url.pathname==='/api/catalog/search'&&url.searchParams.get('market')!=='uae'){
          await route.abort('blockedbyclient');return;
        }
        const api=url.pathname.startsWith('/api/');
        if(Date.now()>=deadline||report.siteRequests>=256||api&&report.apiRequests>=32){
          budgetExceeded=true;await route.abort('blockedbyclient');return;
        }
        report.siteRequests++;if(api)report.apiRequests++;await route.continue();
      });
      phase='detail_navigation';const navigation=await page.goto(ORIGIN+'/cars/offer/'+car.id+'?'
        +new URLSearchParams({market:'uae',city:CITY,preparedCut:target.generationId}),{waitUntil:'domcontentloaded'});
      const current=new URL(page.url());need(navigation?.status()===200&&current.origin===ORIGIN
        &&uaeLiveDetailPathMatches(current.pathname,car.id)&&sameDetailCity(current.searchParams.get('city'),CITY)
        &&current.searchParams.get('preparedCut')===target.generationId,'detail_url');
      phase='detail_identity';const main=page.locator('main[data-offer-id="'+car.id+'"]');await main.waitFor({state:'visible'});
      need((await main.locator('h1').innerText()).trim().length>0,'detail_identity');
      phase='detail_price';need(Number(await main.getAttribute('data-offer-price-rub'))===car.totalRub
        &&digits(await main.locator('.ac-offer-price-panel').first().innerText()).includes(String(Math.round(car.totalRub))),'same_city_price');
      phase='overflow';need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');
      need(pageErrors===0,'page_error');await context.close();
    }
    report.identityPassed=true;phase='final_health';await health();need(!budgetExceeded,'budget');
    report.sameCityDetailPassed=true;report.generationPinnedPassed=true;report.readOnlyBrowserFence=true;
    report.passed=true;report.timingObserved=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    phase='report_binding';need(uaeLocalLiveAcceptancePassed(report,{runtimeSha,nonce,
      generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),uaeTarget:target,
      startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report_binding');
    return report;
  }catch(error){
    const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;
    report.failureDiagnostic={version:1,kind:'uae-local-browser-failure-v1',phase,viewport,
      errorCode:ERROR_CODES.has(message)?message:'uae_local_live_operation_failed'};
    throw error;
  }finally{
    clearTimeout(totalTimer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
    if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await runUaeLocalLive();}catch{process.exitCode=1;}
}
