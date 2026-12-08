import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {JAPAN_DRIVE_CITY as CITY,JAPAN_DRIVE_LIVE_FLAGS,japanDriveCatalogUrl,japanDriveLiveAcceptancePassed} from './japan-drive-code-browser.mjs';
import {checkedJapanSharedLinksCardHref,waitForJapanSharedLinksCityAdoption,initializeJapanSharedLinksTheme} from './japan-shared-links-live.mjs';
const ORIGIN='https://avtocena.com',MAX_BYTES=4*1024**2;
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('japan_drive_live_'+code);};
const ids=value=>value.items.map(row=>row.id);
export function japanDriveApiUrl(drive){const query=new URL(japanDriveCatalogUrl(drive)).searchParams;
 query.set('market','japan');query.set('pageSize','24');query.set('page','1');return '/api/catalog/search?'+query;}
export function checkedJapanDriveSearch(value,drive){
 need(['awd','fwd'].includes(drive),'drive');
 need(value?.ok===true&&value.page===1&&value.pageSize===24&&Array.isArray(value.items)&&value.items.length>0&&value.items.length<=24
  &&typeof value.hasMore==='boolean'&&(value.nextCursor===null||typeof value.nextCursor==='string'&&value.nextCursor.length>0)
  &&(!value.hasMore||typeof value.nextCursor==='string'&&value.nextCursor.length>0)
  &&new Set(ids(value)).size===value.items.length,'search');
 need(value.total===null&&value.sourceScopeComplete===false
  &&(value.countSummary==null||typeof value.countSummary==='object'&&value.countSummary.upperBound===true),'count_scope');
 need(value.items.every(row=>typeof row?.id==='string'&&/^ajes-[a-z0-9]+-[a-zA-Z0-9_-]+$/.test(row.id)&&row.market==='japan'&&row.drive===drive),'classification');
 return value;
}
export function japanDriveFilterUrlMatches(value,drive,{page=1}={}){
 try{const url=new URL(value,ORIGIN),p=url.searchParams;return ['awd','fwd'].includes(drive)&&url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash
  &&[...p.keys()].every(key=>['market','drive','sort','city','page','after'].includes(key))
  &&(url.pathname==='/cars/japan'||url.pathname==='/cars'&&p.get('market')==='japan')
  &&(!p.has('market')||p.getAll('market').length===1&&p.get('market')==='japan')
  &&p.getAll('drive').length===1&&p.get('drive')===drive&&p.getAll('city').length===1&&p.get('city')===CITY
  &&p.getAll('sort').length===1&&p.get('sort')==='totalRub'
  &&['make','model','chassis'].every(k=>p.getAll(k).every(value=>!value))&&p.getAll('page').length<=1&&(p.get('page')||'1')===String(page);
 }catch{return false;}
}
export function japanDriveFailureDiagnostic(error,{phase,viewport,budgetExceeded=false}){
 const descriptor=error&&['object','function'].includes(typeof error)&&!types.isProxy(error)
  ?Object.getOwnPropertyDescriptor(error,'message'):undefined;
 const message=descriptor&&Object.hasOwn(descriptor,'value')?descriptor.value:undefined;
 return {phase,viewport,errorCode:budgetExceeded?'japan_drive_live_budget':typeof message==='string'&&/^japan_drive_live_[a-z_]+$/.test(message)?message:'japan_drive_live_operation_failed'};
}
/** Two bounded public drive selections, both actual viewports, and real Back.
 * No source export, authentication, mutation, image download or inventory sweep. */
export async function runJapanDriveLive({environment=process.env,fetcher=globalThis.fetch}={}){
 const started=Date.now(),deadline=started+180000,runtimeSha=environment.EXPECTED_RELEASE_SHA,nonce=environment.VERIFICATION_NONCE;
 need(/^[a-f0-9]{40}$/.test(runtimeSha||'')&&/^[a-f0-9]{32}$/.test(nonce||''),'binding');
 const oracleRaw=await fs.readFile(environment.ORACLE_PATH);need(oracleRaw.length>0&&oracleRaw.length<=2*1024**2,'oracle_size');
 const oracle=JSON.parse(oracleRaw);need(oracle.runtimeSha===runtimeSha&&/^[a-f0-9]{64}$/.test(oracle.generationManifestSha256||''),'oracle');
 const report={version:1,kind:'japan-drive-live-v1',release:runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,
  oracleSha256:hash(oracleRaw),city:CITY,viewports:[390,1280],passed:false,...Object.fromEntries(JAPAN_DRIVE_LIVE_FLAGS.map(k=>[k,false])),
  queries:[],browserObservations:[],productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:0,siteRequests:0,elapsedMs:0,checkedAt:new Date().toISOString()};
 let browser,budgetExceeded=false,phase='initial',viewport=null;
 const timer=setTimeout(()=>{budgetExceeded=true;void browser?.close().catch(()=>{});},180000);timer.unref();
 const admit=()=>need(!budgetExceeded&&Date.now()<deadline&&report.apiRequests<20&&report.siteRequests<240,'budget');
 async function json(relative){admit();const url=new URL(relative,ORIGIN);need(url.origin===ORIGIN&&!url.username&&!url.password&&!url.hash,'origin');
  report.apiRequests++;report.siteRequests++;
  const response=await fetcher(url,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(Math.min(30000,deadline-Date.now()))});
  need(response.status===200&&/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''),'http');
  const chunks=[];let size=0;for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
  return JSON.parse(Buffer.concat(chunks,size));
 }
 const health=async()=>{const value=await json('/api/health');need(value.ok===true&&value.releaseSha===runtimeSha
  &&value.calculationVersion==='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90','health');};
 try{
  phase='health';await health();const selections={};
  for(const drive of ['awd','fwd']){phase=drive+'_api';const value=checkedJapanDriveSearch(await json(japanDriveApiUrl(drive)),drive);selections[drive]=value;
   report.queries.push({drive,url:japanDriveCatalogUrl(drive),passed:true,rows:value.items.length,idsSha256:hash(JSON.stringify(ids(value))),total:value.total,
    hasMore:value.hasMore,sourceState:'source_incomplete',sourceScopeComplete:false});report[drive+'ApiPassed']=true;
  }
  need(ids(selections.awd).every(id=>!ids(selections.fwd).includes(id)),'disjoint_drive');report.classificationPassed=true;
  phase='browser';const playwright=await import(environment.PLAYWRIGHT_MODULE||'playwright'),{chromium}=playwright.chromium?playwright:playwright.default;
  browser=await chromium.launch({headless:true,executablePath:environment.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block',colorScheme:'light'});await context.addInitScript(initializeJapanSharedLinksTheme);
  await context.route('**/*',async route=>{const request=route.request(),url=new URL(request.url()),api=url.pathname.startsWith('/api/');
   const permittedApi=['/api/catalog/search','/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors','/api/catalog/source-models','/api/catalog/source-chassis'].includes(url.pathname)&&url.searchParams.get('market')==='japan';
   if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||request.resourceType()==='image'||api&&!permittedApi){await route.abort('blockedbyclient');return;}
   if(Date.now()>=deadline||report.siteRequests>=240||api&&report.apiRequests>=20){budgetExceeded=true;await route.abort('blockedbyclient');return;}
   report.siteRequests++;if(api)report.apiRequests++;await route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(45000);let pageErrors=0;page.on('pageerror',()=>pageErrors++);
  async function observe(label,drive){
   phase=label+'_browser';need(japanDriveFilterUrlMatches(page.url(),drive),'catalog_url');
   await page.waitForFunction(()=>document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false);
   const list=page.locator('main.ac-ajes-catalog [data-catalog-loaded-count]').first();await list.waitFor({state:'visible'});
   const expected=selections[drive],hrefs=await list.locator('article.ac-catalog-card').evaluateAll(nodes=>nodes.map(node=>node.querySelector('a[href*="/cars/offer/"]')?.getAttribute('href')));
   need(hrefs.length===expected.items.length&&Number(await list.getAttribute('data-catalog-loaded-count'))===hrefs.length,'cards');
   const observedIds=hrefs.map((href,i)=>checkedJapanSharedLinksCardHref(href,expected.items[i].id));need(same(observedIds,ids(expected)),'cards');
   need(Date.now()<deadline,'budget');await waitForJapanSharedLinksCityAdoption(page,{timeoutMs:Math.min(10000,deadline-Date.now())});
   if(viewport===390)await page.locator('button[aria-label="Открыть фильтры"]').first().click();
   const form=page.locator(viewport===390?'form.ac-mobile-filter-sheet':'form.ac-catalog-filter-panel');await form.waitFor({state:'visible'});
   const values=await form.evaluate(form=>Object.fromEntries(new FormData(form)));
   need(values.market==='japan'&&values.drive===drive&&['make','model','chassis'].every(k=>!values[k]),'filter_state');
   const city=form.locator('.ac-catalog-city-filter button').first();need(await city.getAttribute('aria-label')==='Выбрать город. Сейчас: '+CITY&&(await city.innerText()).trim()===CITY,'city_control');
   if(viewport===390)await form.locator('button[data-ac-mobile-close]').first().click();
   const count=page.locator('[data-japan-count-status]').first();await count.waitFor({state:'attached'});const status=await count.getAttribute('data-japan-count-status');
   need(['stale','bounded','source','partial','pending'].includes(status)&&Number(await count.getAttribute('data-japan-loaded-count'))===hrefs.length,'count_ui');
   const more=page.locator('a.ac-catalog-more[href]');if(expected.hasMore)need(await more.count()>0,'pagination_missing');
   for(const href of await more.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))))need(japanDriveFilterUrlMatches(href,drive,{page:2}),'pagination_query');
   need(pageErrors===0&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page');
   report.browserObservations.push({label,width:viewport,drive,rows:hrefs.length,idsSha256:hash(JSON.stringify(observedIds)),countStatus:status});
  }
  async function both(label,drive){for(const width of [390,1280]){viewport=width;await page.setViewportSize({width,height:1000});await observe(label,drive);}}
  viewport=390;phase='awd_navigation';await page.goto(japanDriveCatalogUrl('awd'),{waitUntil:'domcontentloaded'});await both('awd','awd');const previous=page.url();
  viewport=1280;phase='fwd_navigation';await page.setViewportSize({width:1280,height:1000});await page.goto(japanDriveCatalogUrl('fwd'),{waitUntil:'domcontentloaded'});
  need(page.url()!==previous,'navigation');await both('fwd','fwd');phase='back_navigation';await page.goBack({waitUntil:'domcontentloaded'});need(page.url()===previous,'back');await both('back','awd');
  await context.close();phase='final_health';await health();need(!budgetExceeded,'budget');
  for(const key of JAPAN_DRIVE_LIVE_FLAGS)report[key]=true;report.passed=true;report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  need(japanDriveLiveAcceptancePassed(report,{runtimeSha,nonce,generationManifestSha256:oracle.generationManifestSha256,oracleSha256:hash(oracleRaw),startedAt:new Date(started).toISOString(),finishedAt:report.checkedAt}),'report');return report;
 }catch(error){report.failureDiagnostic=japanDriveFailureDiagnostic(error,{phase,viewport,budgetExceeded});throw error;
 }finally{clearTimeout(timer);await browser?.close().catch(()=>{});report.elapsedMs=Date.now()-started;report.checkedAt=new Date().toISOString();
  if(environment.OUTPUT)await fs.writeFile(environment.OUTPUT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await runJapanDriveLive();}catch{process.exitCode=1;}}
