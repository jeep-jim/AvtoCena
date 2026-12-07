import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyGeorgiaCycleInvocation,readGeorgiaCyclePlans,GEORGIA_CYCLE_REPORT} from './georgia-cycle-entry.mjs';
import {readGeorgiaFieldInstallPlan,GEORGIA_FIELD_INSTALL_PLAN} from './georgia-field-install.mjs';
import {checkedGeorgiaLiveSearch,georgiaLiveDetailUrlMatches} from './georgia-local-live.mjs';

export const GEORGIA_FIELD_LIVE_REPORT='catalog-next-georgia-field-live-report.json';
export const GEORGIA_FIELD_LIVE_SCREENSHOTS='catalog-next-georgia-fields';
export const GEORGIA_FIELD_LIVE_ORIGIN='https://avtocena.com';
export const GEORGIA_FIELD_LIVE_CITY='Красноярск';
export const GEORGIA_FIELD_LIVE_LIMITS=Object.freeze({elapsedMs:300000,siteRequests:256,apiRequests:32,
 responseBytes:4*1024**2,apiResponseBytes:32*1024**2,screenshotBytes:2*1024**2});
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),ORIGIN=GEORGIA_FIELD_LIVE_ORIGIN,CITY=GEORGIA_FIELD_LIVE_CITY;
const EXPECTED_ROWS=14600,CALCULATION_VERSION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const BODY_LABELS=Object.freeze({suv:'Кроссовер',offroad:'Внедорожник',sedan:'Седан',hatchback:'Хэтчбек',
 wagon:'Универсал',minivan:'Минивэн',coupe:'Купе',convertible:'Кабриолет',pickup:'Пикап',van:'Фургон'});
const CHOICES=Object.freeze({transmission:['automatic','manual','cvt','dct'],drive:['fwd','rwd','awd']});
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_field_live_'+code);};
const canonical=value=>value&&typeof value==='object'?Array.isArray(value)?value.map(canonical):
 Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const knownMileage=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const compact=value=>typeof value==='string'?value.replace(/\s/gu,''):null;
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const ERRORS=new Set(['file','file_changed','sidecar','invocation','cycle_report','target','binding_changed',
 'request_scope','budget','http','response_size','generation_headers','json','health','search','count','facets','body',
 'mileage','sort','warm','sample','browser','catalog','card','card_link','card_mileage','card_body','control','navigation',
 'back','page_error','overflow','screenshot','output','arguments'].map(code=>'georgia_field_live_'+code));
const safeError=error=>{const message=Object.getOwnPropertyDescriptor(error||{},'message')?.value;
 return ERRORS.has(message)?message:'georgia_field_live_operation_failed';};

async function sealedFile(filename,maximum){
 const before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=maximum,'file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key])&&bytes.length===before.size,'file_changed');
 return bytes;
}
/** The supplied cycle report is the completed report from this very native
 * invocation. A prior accepted report, a different candidate or a pending
 * reconciliation can never authorize this observer. */
export function checkedGeorgiaFieldLiveCycle(value,{invocation,owner,replacement}){
 need(value?.version===1&&value.kind==='georgia-native-cycle-report-v1'&&value.market==='georgia'
  &&same(value.invocation,invocation)&&same(value.owner,owner)&&invocation?.action==='install-fields'
  &&value.completed===true&&value.leaseReleased===true&&['accepted','already_accepted'].includes(value.status)
  &&typeof value.published==='boolean'&&(value.status!=='accepted'||value.published===true)
  &&value.runtimeChanged===false&&value.rolledBack!==true&&value.reconciliationRequired!==true
  &&value.hostSessionClosed!==false&&value.preparedGenerations===0
  &&['sourceRequests','officialFxRequests','galleryRequests','historicalFxRequests'].every(key=>value[key]===0)
  &&value.generationId===replacement.candidate.generationId&&value.manifestSha256===replacement.candidate.manifestSha256
  &&value.servingRuntimeSha===replacement.servingRuntimeSha&&value.sourceObservedAt===replacement.candidate.sourceObservedAt
  &&value.pricingAsOf===replacement.candidate.pricingAsOf&&iso(value.finishedAt),'cycle_report');
 return value;
}
/** Eligibility is usable before the cycle step and performs no site, storage or
 * report read. The run path repeats it and then binds the actual accepted report. */
export async function readGeorgiaFieldLiveBinding({root=ROOT,environment=process.env,requireAccepted=true}={}){
 const invocation=verifyGeorgiaCycleInvocation({root,environment}),{plan,preparationPlan}=await readGeorgiaCyclePlans(root);
 if(invocation.action!=='install-fields'){
  need(!requireAccepted,'invocation');return freeze({eligible:false,action:invocation.action});
 }
 need(invocation.event==='push'&&environment.GITHUB_RUN_ATTEMPT==='1','invocation');
 const replacement=await readGeorgiaFieldInstallPlan({root,plan,preparationPlan});
 const planBytes=await sealedFile(path.join(root,GEORGIA_FIELD_INSTALL_PLAN),32768);
 need(same(JSON.parse(planBytes),replacement),'target');
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const target={generationId:replacement.candidate.generationId,manifestSha256:replacement.candidate.manifestSha256,
  sourceObservedAt:replacement.candidate.sourceObservedAt,pricingAsOf:replacement.candidate.pricingAsOf};
 const binding={eligible:true,action:invocation.action,invocation,owner,target,runtimeSha:replacement.servingRuntimeSha,
  installPlanSha256:hash(planBytes),expectedRows:EXPECTED_ROWS};
 if(requireAccepted){
  const bytes=await sealedFile(path.join(root,GEORGIA_CYCLE_REPORT),32768);
  const sidecar=await sealedFile(path.join(root,GEORGIA_CYCLE_REPORT+'.sha256'),256);
  need(sidecar.toString()===hash(bytes)+'  '+GEORGIA_CYCLE_REPORT+'\n','sidecar');
  checkedGeorgiaFieldLiveCycle(JSON.parse(bytes),{invocation,owner,replacement});
  binding.cycleReportSha256=hash(bytes);
 }
 return freeze(binding);
}

function parsed(value){try{const url=new URL(value,ORIGIN);return url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash
 &&url.href.length<=4096&&new Set(url.searchParams.keys()).size===[...url.searchParams.keys()].length?url:null;}catch{return null;}}
function checkedQuery(url,target,{api=false,rsc=false}={}){
 const keys=['city','preparedCut','page','bodyType','mileageFrom','mileageTo','sort',...(api?['market','pageSize','countOnly','includeFacets','transmission','drive']:[]),...(rsc?['_rsc']:[])];
 if(![...url.searchParams.keys()].every(key=>keys.includes(key))||url.searchParams.get('city')!==CITY
  ||url.searchParams.get('preparedCut')!==target?.generationId)return false;
 for(const key of ['page','pageSize'])if(url.searchParams.has(key)){
  const value=url.searchParams.get(key);if(!/^[1-9]\d*$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)>(key==='page'?2:48))return false;
 }
 for(const key of ['countOnly','includeFacets'])if(url.searchParams.has(key)&&url.searchParams.get(key)!=='1')return false;
 if(url.searchParams.has('market')&&url.searchParams.get('market')!=='georgia')return false;
 if(url.searchParams.has('bodyType')&&!Object.hasOwn(BODY_LABELS,url.searchParams.get('bodyType')))return false;
 for(const field of ['transmission','drive'])if(url.searchParams.has(field)&&!CHOICES[field].includes(url.searchParams.get(field)))return false;
 for(const key of ['mileageFrom','mileageTo'])if(url.searchParams.has(key)){
  const value=url.searchParams.get(key);if(!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)||!knownMileage(Number(value)))return false;
 }
 if(url.searchParams.has('sort')&&!['mileage','mileageDesc'].includes(url.searchParams.get('sort')))return false;
 return !url.searchParams.has('_rsc')||/^[a-zA-Z0-9_-]{1,128}$/.test(url.searchParams.get('_rsc'));
}
/** A closed read fence, including same-city and exact-generation queries.
 * Images, other APIs, supplier origins, form posts, detail prefetches and
 * navigation to unrelated public routes are refused before dispatch. */
export function georgiaFieldLiveRequestAllowed(value,{method='GET',resourceType='fetch',target,browser=false}={}){
 const url=parsed(value);if(!url||!['GET','HEAD'].includes(method)||resourceType==='image')return false;
 if(url.pathname==='/api/health')return !browser&&url.search==='';
 if(url.pathname==='/api/catalog/georgia')return checkedQuery(url,target,{api:true});
 if(!browser)return false;
 if(url.pathname==='/cars/georgia')return checkedQuery(url,target,{rsc:true});
 return ['script','stylesheet','font'].includes(resourceType)&&/^\/_next\/static\/[a-zA-Z0-9_./%()\[\]@-]+$/.test(url.pathname)
  &&!/%2f|%5c|%2e/i.test(url.pathname)&&url.searchParams.size<=1
  &&(!url.searchParams.size||url.searchParams.has('dpl')&&/^[a-zA-Z0-9_-]{1,128}$/.test(url.searchParams.get('dpl')));
}
export function georgiaFieldLiveCatalogUrlMatches(value,target,{bodyType=''}={}){
 const url=parsed(value);return Boolean(url&&url.pathname==='/cars/georgia'&&checkedQuery(url,target)
  &&(url.searchParams.get('page')||'1')==='1'&&(url.searchParams.get('bodyType')||'')===bodyType
  &&!['sort','mileageFrom','mileageTo'].some(key=>url.searchParams.has(key)));
}
export function checkedGeorgiaFieldLiveSearch(value,target,{countOnly=false,expectedTotal,bodyType,transmission,drive,mileageFrom,mileageTo,sort,facets=false}={}){
 try{checkedGeorgiaLiveSearch(value,target,{allowEmpty:countOnly,city:CITY});}catch{need(false,'search');}
 need(value.page===1&&value.pageSize===24&&value.preparedGeorgia.sourceObservedAt===target.sourceObservedAt
  &&value.preparedGeorgia.pricingAsOf===target.pricingAsOf,'search');
 need((expectedTotal===undefined||value.total===expectedTotal)
  &&value.items.length===(countOnly?0:Math.min(value.total,24)),'count');
 if(facets){
  const bodies=value.facets?.bodyTypes;
  need(Array.isArray(bodies)&&bodies.length<=Object.keys(BODY_LABELS).length&&new Set(bodies).size===bodies.length
   &&bodies.every(body=>Object.hasOwn(BODY_LABELS,body)),'facets');
  if(bodyType)need(value.total===0?bodies.length===0:same(bodies,[bodyType]),'facets');
  for(const [field,selected] of [['transmission',transmission],['drive',drive]]){
   const values=value.facets[field==='drive'?'drives':'transmissions'];
   need(Array.isArray(values)&&values.length<=CHOICES[field].length&&new Set(values).size===values.length
    &&values.every(value=>CHOICES[field].includes(value)),'facets');
   if(selected)need(value.total===0?values.length===0:same(values,[selected]),'facets');
  }
 }
 if(bodyType)need(value.items.every(row=>String(row.bodyType??'').toLowerCase()===bodyType),'body');
 for(const [field,selected] of [['transmission',transmission],['drive',drive]])if(selected)
  need(value.items.every(row=>String(row[field]??'').toLowerCase()===selected),'facets');
 if(mileageFrom!==undefined||mileageTo!==undefined)need(value.items.every(row=>knownMileage(row.mileageKm)&&row.mileageKm>0
  &&(mileageFrom===undefined||row.mileageKm>=mileageFrom)&&(mileageTo===undefined||row.mileageKm<=mileageTo)),'mileage');
 if(sort){
  need(['mileage','mileageDesc'].includes(sort),'sort');let previous=null,unknown=false;
  for(const row of value.items){
   if(!knownMileage(row.mileageKm)){need(row.mileageKm===null||row.mileageKm===undefined,'mileage');unknown=true;continue;}
   need(!unknown,'sort');
   if(previous)need((sort==='mileage'?previous.mileageKm<=row.mileageKm:previous.mileageKm>=row.mileageKm)
    &&(previous.mileageKm!==row.mileageKm||previous.id<row.id),'sort');
   previous=row;
  }
 }
 return value;
}
export function checkedGeorgiaFieldLiveCard(value,row,target,{bodyType}={}){
 need(value&&georgiaLiveDetailUrlMatches(value.href,row.id,target),'card_link');
 const known=knownMileage(row.mileageKm),formatted=known?new Intl.NumberFormat('ru-RU').format(row.mileageKm)+' км':'—';
 need(compact(value.mileageText)===compact(formatted)
  &&compact(value.mileageAria)===compact(known?'Пробег: '+formatted:'Пробег не указан')
  &&value.mileageTitle===(known?'Пробег':'Пробег не указан'),'card_mileage');
 // Existing C7 may classify a pickup from model evidence independently of
 // row.bodyType. The selected body query supplies the exact comparison;
 // an unfiltered card is checked only for a canonical public attribute.
 const expected=bodyType??null;
 if(expected)need(value.bodyType===expected,'card_body');
 else need(value.bodyType===null||Object.hasOwn(BODY_LABELS,value.bodyType),'card_body');
 return {mileageKnown:known,bodyChecked:expected!==null};
}
/** Serialized by Playwright without importing application code. A cold zero
 * or old matching count alone is insufficient: all committed witnesses and
 * the actual ordered card identities must agree at the same observation. */
export function georgiaFieldLiveCatalogSettled({generationId,manifestSha256,total,ids,bodyType}){
 const main=document.querySelector('main[data-georgia-generation="'+generationId+'"]'),form=document.querySelector('form.ac-catalog-filter-panel');
 const count=main?.querySelector('[data-catalog-result-count]')?.getAttribute('data-catalog-result-count');
 if(!main||main.getAttribute('data-georgia-manifest')!==manifestSha256||!form||form.getAttribute('aria-busy')!=='false'
  ||form.querySelector('input[name="bodyType"]')?.value!==bodyType||typeof count!=='string'||!/^\d+$/.test(count)||Number(count)!==total)return false;
 const cards=[...main.querySelectorAll('article.ac-catalog-card')];
 return cards.length===ids.length&&cards.every((node,i)=>node.querySelector('a[href]')?.getAttribute('href')
  ?.match(/^\/cars\/offer\/([a-f0-9]{24})(?:\/|\?)/)?.[1]===ids[i]);
}

/** A separately testable transport with hard GET/count/bytes/deadline bounds.
 * Its caller cannot select an origin, add credentials or supply a mutation. */
export function createGeorgiaFieldLiveReader({target,fetcher,started=Date.now(),clock=Date.now,assertAuthority=async()=>{}}){
 const counts={siteRequests:0,apiRequests:0,apiResponseBytes:0};
 const remaining=()=>GEORGIA_FIELD_LIVE_LIMITS.elapsedMs-(clock()-started);
 const admit=api=>{need(remaining()>0&&counts.siteRequests<GEORGIA_FIELD_LIVE_LIMITS.siteRequests
  &&(!api||counts.apiRequests<GEORGIA_FIELD_LIVE_LIMITS.apiRequests),'budget');
  counts.siteRequests++;if(api)counts.apiRequests++;};
 async function json(relative){
  need(georgiaFieldLiveRequestAllowed(relative,{target}),'request_scope');await assertAuthority();admit(true);
  const begin=clock(),response=await fetcher(new URL(relative,ORIGIN),{method:'GET',cache:'no-store',credentials:'omit',
   redirect:'error',signal:AbortSignal.timeout(Math.max(1,Math.min(45000,remaining())))});
  need(response.status===200&&!response.redirected&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
  if(new URL(relative,ORIGIN).pathname!=='/api/health')need(response.headers.get('x-avtocena-georgia-generation')===target.generationId
   &&response.headers.get('x-avtocena-georgia-manifest')===target.manifestSha256,'generation_headers');
  const chunks=[];let size=0;for await(const chunk of response.body||[]){
   size+=chunk.byteLength;counts.apiResponseBytes+=chunk.byteLength;
   need(size<=GEORGIA_FIELD_LIVE_LIMITS.responseBytes&&counts.apiResponseBytes<=GEORGIA_FIELD_LIVE_LIMITS.apiResponseBytes,'response_size');
   need(remaining()>0,'budget');chunks.push(Buffer.from(chunk));
  }
  const bytes=Buffer.concat(chunks,size);let value;try{value=JSON.parse(bytes);}catch{need(false,'json');}
  return {value,bytes:size,sha256:hash(bytes),elapsedMs:clock()-begin};
 }
 return {json,admit,remaining,counts};
}
export async function loadGeorgiaFieldLiveChromium(environment=process.env){
 const loaded=await import(environment.PLAYWRIGHT_MODULE||'playwright'),chromium=(loaded.chromium?loaded:loaded.default)?.chromium;
 need(chromium&&typeof chromium.launch==='function','browser');return chromium;
}

/** Post-install observation only. It never runs as part of an ordinary cycle,
 * touches power controls, visits a supplier, or possesses a production writer. */
export async function runGeorgiaFieldLive({root=ROOT,environment=process.env,fetcher=globalThis.fetch}={}){
 const started=Date.now(),binding=await readGeorgiaFieldLiveBinding({root,environment}),{target}=binding;
 const report={version:1,kind:'georgia-saved-field-live-v1',invocation:binding.invocation,owner:binding.owner,target,
  runtimeSha:binding.runtimeSha,installPlanSha256:binding.installPlanSha256,cycleReportSha256:binding.cycleReportSha256,
  expectedRows:binding.expectedRows,city:CITY,passed:false,acceptedCycleBound:true,apiPassed:false,browserPassed:false,
  bodyControlPassed:false,backNavigationPassed:false,readOnlyFencePassed:false,power160Changed:false,
  productionMutations:0,directSupplierRequests:0,officialFxRequests:0,privateStorageRequests:0,
  speedGateRequired:false,speedPassed:null,timingObserved:false,limits:GEORGIA_FIELD_LIVE_LIMITS,
  checks:[],views:[],screenshots:[],blocked:{method:0,external:0,image:0,api:0,other:0,websocket:0},
  siteRequests:0,apiRequests:0,apiResponseBytes:0,startedAt:new Date(started).toISOString()};
 const authority=async()=>need(same(binding,await readGeorgiaFieldLiveBinding({root,environment})),'binding_changed');
 const reader=createGeorgiaFieldLiveReader({target,fetcher,started,assertAuthority:authority});
 let browser,phase='health',width=null,budgetExceeded=false;
 const timer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},GEORGIA_FIELD_LIVE_LIMITS.elapsedMs);timer.unref();
 const remaining=()=>{need(!budgetExceeded&&reader.remaining()>0,'budget');return Math.min(45000,reader.remaining());};
 const query=extra=>'/api/catalog/georgia?'+new URLSearchParams({city:CITY,preparedCut:target.generationId,page:'1',pageSize:'24',...extra});
 async function read(name,extra={},options={}){
  phase=name;const response=await reader.json(query(extra));
  const value=checkedGeorgiaFieldLiveSearch(response.value,target,options);
  report.checks.push({name,total:value.total,items:value.items.length,bytes:response.bytes,sha256:response.sha256,elapsedMs:response.elapsedMs});
  return value;
 }
 async function health(name){
  phase=name;const response=await reader.json('/api/health');
  need(response.value?.ok===true&&response.value.releaseSha===binding.runtimeSha&&response.value.calculationVersion===CALCULATION_VERSION,'health');
  report.checks.push({name,bytes:response.bytes,sha256:response.sha256,elapsedMs:response.elapsedMs});
 }
 try{
  await health('health_before');
  const census=await read('cold_count',{countOnly:'1',includeFacets:'1'},{countOnly:true,facets:true,expectedTotal:binding.expectedRows});
  const first=await read('first_page',{}, {expectedTotal:census.total});
  const warm=await read('warm_page',{}, {expectedTotal:census.total});
  const facts=row=>[row.id,row.mileageKm??null,row.bodyType??null];
  need(same(first.items.map(facts),warm.items.map(facts)),'warm');
  const ascending=await read('mileage_ascending',{sort:'mileage'},{sort:'mileage',expectedTotal:census.total});
  const descending=await read('mileage_descending',{sort:'mileageDesc'},{sort:'mileageDesc',expectedTotal:census.total});
  const sample=[...ascending.items,...descending.items].find(row=>knownMileage(row.mileageKm)&&row.mileageKm>0);
  need(sample,'sample');
  const range={mileageFrom:String(sample.mileageKm),mileageTo:String(sample.mileageKm)};
  const rangeCount=await read('mileage_range_count',{...range,countOnly:'1'},{countOnly:true});
  need(rangeCount.total>0&&rangeCount.total<=census.total,'count');
  await read('mileage_range_items',range,{mileageFrom:sample.mileageKm,mileageTo:sample.mileageKm,expectedTotal:rangeCount.total});
  const bodyType=['sedan','hatchback','suv','wagon','minivan','coupe','convertible','van'].find(value=>census.facets.bodyTypes.includes(value));
  need(bodyType,'sample');
  const bodyCount=await read('body_count',{bodyType,countOnly:'1',includeFacets:'1'},{bodyType,countOnly:true,facets:true});
  need(bodyCount.total>0&&bodyCount.total<=census.total,'count');
  const body=await read('body_items',{bodyType,includeFacets:'1'},{bodyType,facets:true,expectedTotal:bodyCount.total});
  const selectedFilters={bodyType,mileageFrom:sample.mileageKm,mileageTo:sample.mileageKm};
  for(const [field,facet] of [['transmission','transmissions'],['drive','drives']]){
   const selected=CHOICES[field].find(value=>census.facets[facet].includes(value));
   if(!selected){report.checks.push({name:field,status:'not_applicable_no_known_facet'});continue;}
   selectedFilters[field]=selected;
   const extra={[field]:selected},counts=await read(field+'_count',{...extra,countOnly:'1',includeFacets:'1'},
    {...extra,countOnly:true,facets:true});
   need(counts.total>0&&counts.total<=census.total,'count');
   await read(field+'_items',{...extra,includeFacets:'1'},{...extra,facets:true,expectedTotal:counts.total});
  }
  report.selection=selectedFilters;report.apiPassed=true;
  phase='browser_launch';
  const chromium=await loadGeorgiaFieldLiveChromium(environment);browser=await chromium.launch({headless:true,
   executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'});
  await context.routeWebSocket('**/*',socket=>{report.blocked.websocket++;socket.close();});
  await context.route('**/*',async route=>{
   const request=route.request(),url=parsed(request.url()),method=request.method(),resourceType=request.resourceType();
   if(!georgiaFieldLiveRequestAllowed(request.url(),{method,resourceType,target,browser:true})){
    const reason=!['GET','HEAD'].includes(method)?'method':!url?'external':resourceType==='image'?'image':url.pathname.startsWith('/api/')?'api':'other';
    report.blocked[reason]++;await route.abort('blockedbyclient');return;
   }
   try{reader.admit(url.pathname.startsWith('/api/'));}catch{budgetExceeded=true;await route.abort('blockedbyclient');return;}
   await route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(45000);
  let pageErrors=0;page.on('pageerror',()=>pageErrors++);
  const catalogUrl=ORIGIN+'/cars/georgia?'+new URLSearchParams({city:CITY,preparedCut:target.generationId});
  const desktop='form.ac-catalog-filter-panel',mobile='form.ac-mobile-filter-sheet[aria-label="Фильтры каталога"]';
  async function hydrated(selector){
   await page.waitForFunction(selector=>{const node=document.querySelector(selector);return node&&!node.disabled
    &&node.getAttribute('aria-busy')!=='true'&&Object.keys(node).some(key=>key.startsWith('__reactProps$')
     &&typeof node[key]?.onClick==='function');},selector,{timeout:remaining()});
  }
  async function settled(expected,selectedBody){
   await page.waitForURL(url=>georgiaFieldLiveCatalogUrlMatches(url,target,{bodyType:selectedBody}),{timeout:remaining()});
   // A streamed/cold zero or the previous query is not a settled result.
   // Require the committed form, generation, count and expected card IDs
   // together before reading any card value or declaring a mismatch.
   const args={generationId:target.generationId,manifestSha256:target.manifestSha256,total:expected.total,
    ids:expected.items.map(row=>row.id),bodyType:selectedBody};
   await page.waitForFunction(georgiaFieldLiveCatalogSettled,args,{timeout:remaining()});
   const cards=await page.locator('main[data-georgia-generation="'+target.generationId+'"] article.ac-catalog-card').evaluateAll(nodes=>nodes.slice(0,24).map(node=>{
    const mileage=node.querySelector('[data-catalog-mileage]');
    return {href:node.querySelector('a[href]')?.getAttribute('href'),bodyType:node.getAttribute('data-catalog-body-type'),
     mileageText:mileage?.textContent,mileageAria:mileage?.getAttribute('aria-label'),mileageTitle:mileage?.getAttribute('title')};
   }));
   need(cards.length===expected.items.length,'card');
   let known=0,unknown=0,checkedBodies=0;
   cards.forEach((card,index)=>{const result=checkedGeorgiaFieldLiveCard(card,expected.items[index],target,{bodyType:selectedBody||undefined});
    if(result.mileageKnown)known++;else unknown++;if(result.bodyChecked)checkedBodies++;});
   return {cards:cards.length,mileageKnown:known,mileageUnknown:unknown,bodyChecked:checkedBodies};
  }
  const screenshotRoot=path.join(root,GEORGIA_FIELD_LIVE_SCREENSHOTS);await fs.mkdir(screenshotRoot,{mode:0o700});
  need(await fs.realpath(screenshotRoot)===screenshotRoot,'output');
  for(width of [390,1440]){
   await authority();const viewStarted=Date.now();phase='catalog_'+width;
   if(width===390){const navigation=await page.goto(catalogUrl,{waitUntil:'domcontentloaded',timeout:remaining()});need(navigation?.status()===200,'catalog');}
   else await page.setViewportSize({width,height:1000});
   const form=width===390?mobile:desktop,select=form+' input[name="bodyType"] + button';
   const opening=width===390?'button.ac-filter-more-button[aria-label="Открыть фильтры"]':select;
   await page.locator(opening).waitFor({state:'visible',timeout:remaining()});await hydrated(opening);const before=await settled(first,'');
   phase='body_control_'+width;
   if(width===390)await page.locator(opening).click();
   phase='body_dropdown_'+width;
   await page.locator(select).waitFor({state:'visible',timeout:remaining()});await hydrated(select);await page.locator(select).click();
   const option=form+' button.ac-filter-option[aria-label="'+BODY_LABELS[bodyType]+'"]';
   const apply=form+' button[data-ac-react-close="1"]:not([data-ac-mobile-close])';
   if(width===390)await hydrated(apply);
   phase='body_option_'+width;
   await hydrated(option);await page.locator(option).click();
   phase='body_commit_'+width;
   if(width===390){
    await page.locator(apply).click();await page.locator(mobile).waitFor({state:'hidden',timeout:remaining()});
   }else await page.locator(select).click();
   phase='body_settlement_'+width;
   const filtered=await settled(body,bodyType);
   need(filtered.mileageKnown>0&&filtered.bodyChecked===filtered.cards,'card');
   phase='screenshot_'+width;await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   const filename=String(width)+'-catalog.png',destination=path.join(screenshotRoot,filename);
   await page.screenshot({path:destination,fullPage:false,timeout:remaining()});
   const png=await sealedFile(destination,GEORGIA_FIELD_LIVE_LIMITS.screenshotBytes);
   need(png.length>=24&&png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    &&png.readUInt32BE(16)===width&&png.readUInt32BE(20)===1000,'screenshot');
   report.screenshots.push({path:GEORGIA_FIELD_LIVE_SCREENSHOTS+'/'+filename,bytes:png.length,sha256:hash(png),width,height:1000});
   phase='back_'+width;await page.goBack({waitUntil:'domcontentloaded',timeout:remaining()});const restored=await settled(first,'');
   need(same(before,restored),'back');
   need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');
   need(pageErrors===0,'page_error');
   report.views.push({width,height:1000,bodyType,bodyTotal:body.total,before,filtered,restored,
    hydratedControl:true,committedBody:true,backPassed:true,elapsedMs:Date.now()-viewStarted});
  }
  await context.close();await health('health_after');await authority();remaining();
  report.browserPassed=true;report.bodyControlPassed=true;report.backNavigationPassed=true;report.readOnlyFencePassed=true;
  report.passed=true;report.timingObserved=true;
 }catch(error){report.failure={phase,width,errorCode:budgetExceeded?'georgia_field_live_budget':safeError(error)};}
 finally{
  clearTimeout(timer);await browser?.close().catch(()=>{});Object.assign(report,reader.counts);
  report.elapsedMs=Date.now()-started;report.finishedAt=new Date().toISOString();
  const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=32768,'output');
  await fs.writeFile(path.join(root,GEORGIA_FIELD_LIVE_REPORT),bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(path.join(root,GEORGIA_FIELD_LIVE_REPORT+'.sha256'),hash(bytes)+'  '+GEORGIA_FIELD_LIVE_REPORT+'\n',{flag:'wx',mode:0o600});
 }
 return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--eligible','--run'].includes(process.argv[2]),'arguments');
  if(process.argv[2]==='--eligible'){const binding=await readGeorgiaFieldLiveBinding({requireAccepted:false});process.stdout.write(JSON.stringify({eligible:binding.eligible,action:binding.action})+'\n');}
  else{const report=await runGeorgiaFieldLive();process.stdout.write(JSON.stringify({passed:report.passed,report:GEORGIA_FIELD_LIVE_REPORT})+'\n');if(!report.passed)process.exitCode=1;}
 }catch(error){process.stderr.write(JSON.stringify({passed:false,errorCode:safeError(error)})+'\n');process.exitCode=1;}
}
