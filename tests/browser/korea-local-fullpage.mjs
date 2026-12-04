import '../helpers/korea-local-fullpage-network.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {createHash} from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {checkedKoreaLiveSearch,checkedKoreaLiveReport,waitForKoreaReportTriggerReady} from '../../scripts/catalog-next/korea-local-live.mjs';
import {createKoreaLiveDiagnostics,koreaLiveDetailPathMatches,readKoreaLiveDomSnapshot,koreaLiveReportTriggerReady}
  from '../../scripts/catalog-next/korea-local-live-diagnostics.mjs';
import {koreaFullpageAsyncScripts,createKoreaFullpageScriptHold,koreaFullpageTwoFrames,koreaFullpageWithinDeadline}
  from '../helpers/korea-local-fullpage-delay.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const MAX_MS=420000, MAX_BYTES=4*1024**2, CITY='Новокузнецк';
const started=Date.now(),deadline=started+MAX_MS;
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('korea_fullpage_'+code);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const report={version:1,kind:'korea-local-fullpage-browser-v1',mode:'exact-runtime-next-development',passed:false,
  widths:[390,1440],sourceRows:0,sourceApiCalls:0,productionMutations:0,responseSubstitutions:0,
  serverNetwork:'loopback_only',apiRequests:0,siteRequests:0,viewportResults:[],stage:'initial'};
const diagnostics=createKoreaLiveDiagnostics();
let working,server,browser,page,reportDir,timeout=false,budgetExceeded=false,serverOutput=Buffer.alloc(0);
const children=new Set();
const scriptHolds=new Set();
const stage=value=>{report.stage=value;console.log(JSON.stringify({kind:report.kind,stage:value}));};
const stop=child=>{if(child?.pid){try{process.kill(-child.pid,'SIGTERM');}catch{}}};
const totalTimer=setTimeout(()=>{timeout=true;for(const child of children)stop(child);void browser?.close().catch(()=>{});},MAX_MS);
totalTimer.unref();
const admit=()=>need(!timeout&&Date.now()<deadline&&report.apiRequests<32&&report.siteRequests<256,'budget');
const cleanEnv=()=>Object.fromEntries(['PATH','HOME','LANG','TMPDIR'].filter(key=>process.env[key]).map(key=>[key,process.env[key]]));
const networkHelper=pathToFileURL(path.join(ROOT,'tests/helpers/korea-local-fullpage-network.mjs')).href;
const nodeEnv=()=>({...cleanEnv(),NODE_OPTIONS:'--import '+networkHelper,NEXT_TELEMETRY_DISABLED:'1'});

function childResult(command,args,options,maximumMs){
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{...options,detached:true,stdio:['ignore','pipe','pipe']});children.add(child);
    let output=Buffer.alloc(0),escalation,settled=false;
    const collect=chunk=>{output=Buffer.concat([output,chunk]).subarray(-32768);};
    child.stdout.on('data',collect);child.stderr.on('data',collect);
    const finish=result=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(escalation);resolve(result);};
    const timer=setTimeout(()=>{stop(child);escalation=setTimeout(()=>{
      try{process.kill(-child.pid,'SIGKILL');}catch{}
      finish({code:null,signal:'TIMEOUT',output});
    },1000);},Math.min(maximumMs,Math.max(1,deadline-Date.now())));
    child.once('error',error=>{clearTimeout(timer);children.delete(child);reject(error);});
    child.once('exit',(code,signal)=>{children.delete(child);finish({code,signal,output});});
  });
}
async function boundedBody(response){
  const chunks=[];let bytes=0;
  for await(const chunk of response.body||[]){bytes+=chunk.byteLength;need(bytes<=MAX_BYTES,'response_size');chunks.push(Buffer.from(chunk));}
  need(bytes>0,'response_size');return Buffer.concat(chunks,bytes);
}
async function availablePort(){
  const listener=net.createServer();await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});
  const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));return port;
}
async function copyExactRuntime(runtimeRoot,runtimeSha,runtimeTree){
  const git=args=>execFileSync('git',['-C',runtimeRoot,...args],{encoding:'utf8',timeout:30000,maxBuffer:8*1024**2});
  need(git(['rev-parse','HEAD']).trim()===runtimeSha,'runtime_head');
  need(git(['rev-parse','HEAD^{tree}']).trim()===runtimeTree,'runtime_tree');
  const roots=['apps','packages','scripts','services','package.json','package-lock.json','turbo.json'];
  git(['diff','--exit-code','HEAD','--',...roots]);
  const files=git(['ls-files','-z','--',...roots]).split('\0').filter(Boolean);
  need(files.length>100&&files.length<20000,'runtime_files');
  const destination=path.join(working,'runtime');await fs.mkdir(destination);
  for(const file of files){
    admit();
    need(!path.isAbsolute(file)&&!file.split('/').includes('..'),'runtime_path');
    if(file.split('/').some(part=>['node_modules','.next'].includes(part))||file.endsWith('.tsbuildinfo'))continue;
    const output=path.join(destination,file);await fs.mkdir(path.dirname(output),{recursive:true});
    await fs.copyFile(path.join(runtimeRoot,file),output);
  }
  await fs.symlink(path.join(runtimeRoot,'node_modules'),path.join(destination,'node_modules'),'dir');
  return destination;
}

try{
  const runtimeRoot=process.env.KOREA_TEST_RUNTIME_ROOT;
  reportDir=process.env.KOREA_FULLPAGE_REPORT_DIR;
  need(path.isAbsolute(runtimeRoot||'')&&path.isAbsolute(reportDir||''),'paths');
  await fs.mkdir(reportDir,{recursive:true,mode:0o700});
  const plan=JSON.parse(await fs.readFile(path.join(ROOT,'.github/operations/catalog-next/china-code-serving-plan.json')));
  need(plan.codeScope==='catalog-korea-local-v1'&&/^[a-f0-9]{40}$/.test(plan.runtimeSha),'plan');
  report.runtimeSha=plan.runtimeSha;report.runtimeTree=plan.runtimeTree;
  working=await fs.mkdtemp(path.join(os.tmpdir(),'korea-fullpage-'));
  stage('fixture_prepare');
  const fixtureRoot=path.join(working,'fixture');
  const prepared=await childResult(process.execPath,['--import','tsx','--import','./tests/helpers/offline-fetch.mjs','--test',
    'tests/helpers/korea-local-fullpage-fixture.mjs'],{cwd:ROOT,env:{...nodeEnv(),KOREA_TEST_RUNTIME_ROOT:runtimeRoot,
      KOREA_FULLPAGE_FIXTURE_ROOT:fixtureRoot}},90000);
  report.fixtureTest={exitCode:prepared.code,outputSha256:hash(prepared.output)};
  need(prepared.code===0,'fixture_prepare');
  const fixture=JSON.parse(await fs.readFile(path.join(fixtureRoot,'fixture.json')));
  need(fixture.rows===40&&fixture.providerRequests===0&&fixture.mutableWrites===0&&fixture.sourceApiCalls===0,'fixture_contract');
  report.sourceRows=fixture.rows;report.koreaTarget=fixture.target;
  stage('runtime_copy');const runtime=await copyExactRuntime(runtimeRoot,plan.runtimeSha,plan.runtimeTree);
  const staticFiles=['data/catalog/power-reference/reported-power30-precedents.json','data/catalog/refresh-policy-v1.json',
    'data/catalog/source-gallery-review-v1.json','data/catalog/research/public-quote-quarantine-20260916.json','data/catalog/korea-official-power/snapshot.json'];
  for(const file of staticFiles){
    const raw=execFileSync('git',['-C',runtimeRoot,'show',plan.runtimeSha+':'+file],{timeout:30000,maxBuffer:8*1024**2});
    const output=path.join(fixture.contextDirectory,file);await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(output,raw);
  }
  await fs.symlink(path.join(fixture.contextDirectory,'data'),path.join(runtime,'data'),'dir');
  const port=await availablePort(),origin='http://127.0.0.1:'+port;
  stage('next_start');
  server=spawn(process.execPath,[path.join(runtime,'node_modules/next/dist/bin/next'),'dev',path.join(runtime,'apps/web'),
    '-p',String(port),'-H','127.0.0.1'],{cwd:path.join(runtime,'apps/web'),detached:true,stdio:['ignore','pipe','pipe'],env:{...nodeEnv(),
    NODE_ENV:'development',JSON_STORAGE_DRIVER:'local',CATALOG_LIVE_RATE_DISABLED:'1',
    AUTH_SECRET:'synthetic-korea-photo-integration-secret',CATALOG_PHOTO_PROXY:'1',
    CATALOG_KOREA_LOCAL_ROOT:fixture.localRoot,AVTOCENA_RELEASE_SHA:plan.runtimeSha,
    AVTOCENA_CALCULATION_VERSION:fixture.calculationVersion}});
  children.add(server);server.once('exit',()=>children.delete(server));
  const collect=chunk=>{serverOutput=Buffer.concat([serverOutput,chunk]).subarray(-32768);};server.stdout.on('data',collect);server.stderr.on('data',collect);
  let ready=false;
  for(let attempt=0;attempt<120;attempt++){
    admit();ready=await new Promise(resolve=>{const socket=net.createConnection({host:'127.0.0.1',port});
      socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>{socket.destroy();resolve(false);});});
    if(ready)break;need(server.exitCode===null,'next_exit');await wait(500);
  }
  need(ready,'next_ready');
  const pinned=headers=>need(headers.get('x-avtocena-korea-generation')===fixture.target.generationId
    &&headers.get('x-avtocena-korea-manifest')===fixture.target.manifestSha256,'generation_headers');
  async function json(relative,{korea=true}={}){
    admit();report.apiRequests++;report.siteRequests++;
    const response=await fetch(new URL(relative,origin),{cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(Math.min(90000,Math.max(1,deadline-Date.now())))});
    report.lastApiStatus=response.status;
    need(response.status===200,'http');if(korea)pinned(response.headers);
    return JSON.parse(await boundedBody(response));
  }
  diagnostics.phase('health');stage('health');const health=await json('/api/health',{korea:false});
  need(health.ok===true&&health.releaseSha===plan.runtimeSha&&health.calculationVersion===fixture.calculationVersion,'health');
  const query=new URLSearchParams({market:'korea',city:CITY,pageSize:'24',page:'1'});
  diagnostics.phase('search_first');stage('search_first');const first=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),fixture.target);
  diagnostics.phase('search_warm');const warm=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),fixture.target);
  assert.deepEqual(first.items.map(row=>[row.id,row.totalRub]),warm.items.map(row=>[row.id,row.totalRub]));
  need(first.total===40&&first.items.length===24,'pagination_coverage');
  diagnostics.phase('search_page2');query.set('page','2');query.set('preparedCut',fixture.target.generationId);
  const second=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),fixture.target);
  need(second.total===40&&second.items.length===16&&second.items.every(row=>!first.items.some(old=>old.id===row.id)),'pagination');
  const car=first.items.find(row=>Number.isFinite(row.totalRub)&&row.totalRub>0&&typeof row.make==='string'&&row.make);need(car,'priced_detail');
  diagnostics.phase('search_filter');query.set('page','1');query.set('make',car.make);query.set('yearFrom','2015');query.set('yearTo',String(car.year));
  const filtered=checkedKoreaLiveSearch(await json('/api/catalog/search?'+query),fixture.target);
  need(filtered.total<=first.total&&filtered.items.every(row=>row.make===car.make&&row.year<=car.year),'filter');
  report.catalogPassed=true;report.filterPassed=true;report.paginationPassed=true;
  const detail=origin+'/cars/offer/'+car.id+'?'+new URLSearchParams({market:'korea',city:CITY,preparedCut:fixture.target.generationId});
  // Compile the complete route before starting the fresh browser context. This
  // does not load browser JavaScript, set a cookie, or hydrate any component.
  stage('compile_detail');let htmlResponse,compilationUrl=new URL(detail);report.ssrPreparationRequests=0;
  for(let redirects=0;redirects<4;redirects++){
    admit();need(compilationUrl.origin===origin,'detail_origin');report.siteRequests++;report.ssrPreparationRequests++;
    htmlResponse=await fetch(compilationUrl,{redirect:'manual',signal:AbortSignal.timeout(Math.min(90000,Math.max(1,deadline-Date.now())))});
    if(![301,302,303,307,308].includes(htmlResponse.status))break;
    const location=htmlResponse.headers.get('location');need(typeof location==='string','detail_redirect');
    await htmlResponse.body?.cancel();compilationUrl=new URL(location,compilationUrl);
  }
  need(htmlResponse.status===200,'detail_ssr');const html=await boundedBody(htmlResponse);
  report.ssr={status:htmlResponse.status,bytes:html.length,sha256:hash(html)};
  const asyncScripts=koreaFullpageAsyncScripts(html.toString('utf8'),origin);
  diagnostics.phase('browser_import');stage('browser_import');
  const playwright=await import(process.env.PLAYWRIGHT_MODULE||'playwright');const {chromium}=playwright.chromium?playwright:playwright.default;
  diagnostics.phase('browser_launch');stage('browser_launch');
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  async function openContext(width,{holdScripts=false}={}){
    const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
    const currentPage=await context.newPage();currentPage.setDefaultTimeout(20000);currentPage.setDefaultNavigationTimeout(45000);
    let hadPageError=false;currentPage.on('pageerror',error=>{hadPageError=true;diagnostics.pageError(error);});
    const hold=holdScripts?createKoreaFullpageScriptHold(asyncScripts,origin,{deadline}):null;if(hold)scriptHolds.add(hold);
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());let blocked;
      if(url.origin!==origin)blocked='external';else if(!['GET','HEAD'].includes(request.method()))blocked='method';
      else if(request.resourceType()==='image')blocked='image';
      else if(url.pathname.startsWith('/api/')&&!['/api/catalog/korea-report','/api/catalog/search'].includes(url.pathname))blocked='api';
      else if(url.pathname==='/api/catalog/search'&&url.searchParams.get('market')!=='korea')blocked='other_market_search';
      if(blocked){diagnostics.blocked(blocked);await route.abort('blockedbyclient');return;}
      const api=url.pathname.startsWith('/api/');
      if(timeout||Date.now()>=deadline||report.siteRequests>=256||api&&report.apiRequests>=32){budgetExceeded=true;diagnostics.blocked('budget');await route.abort('blockedbyclient');return;}
      report.siteRequests++;if(api)report.apiRequests++;
      if(hold)await hold.forward(route);else await route.continue();
    });
    return {context,page:currentPage,hold,hadPageError:()=>hadPageError};
  }
  // Demonstrate the old observer's race on a real SSR page: with both actual
  // Next bootstrap scripts held, a normal click cannot reach React. Releasing
  // unchanged JS then installing the handler must not invent a past click.
  stage('fault_old_context');diagnostics.phase('context_create',390);
  const old=await openContext(390,{holdScripts:true});page=old.page;
  const oldProof={kind:'korea-delayed-script-old-click-proof-v1',width:390,triggerClicks:0,passed:false,
    productionCauseEstablished:false};report.oldClickFaultProof=oldProof;
  const oldBefore={api:report.apiRequests,site:report.siteRequests};
  diagnostics.phase('detail_navigation',390);await page.goto(detail,{waitUntil:'domcontentloaded'});
  const oldTrigger=page.locator('[data-korea-report-trigger]:visible');await oldTrigger.waitFor();
  oldProof.before=await page.evaluate(readKoreaLiveDomSnapshot);
  need(old.hold.snapshot().bootstrapHeld&&oldProof.before.trigger.handlerReady===false
    &&oldProof.before.trigger.expanded===false&&oldProof.before.counts.panels.total===0,'fault_before');
  diagnostics.phase('detail_trigger_click');stage('fault_old_click');oldProof.triggerClicks++;await oldTrigger.click();
  await old.hold.release();diagnostics.phase('detail_trigger_ready');stage('fault_old_hydration');
  const oldReady=await waitForKoreaReportTriggerReady(oldTrigger,{deadline});
  try{need(await oldReady.evaluate(koreaLiveReportTriggerReady),'fault_hydrated');await koreaFullpageTwoFrames(page,{deadline});}
  finally{await oldReady.dispose().catch(()=>{});}
  oldProof.after=await page.evaluate(readKoreaLiveDomSnapshot);Object.assign(oldProof,old.hold.snapshot());
  need(oldProof.triggerClicks===1&&oldProof.after.trigger.handlerReady===true&&oldProof.after.trigger.expanded===false
    &&oldProof.after.counts.panels.total===0&&!old.hadPageError(),'fault_old_click_replayed');
  oldProof.apiRequests=report.apiRequests-oldBefore.api;oldProof.siteRequests=report.siteRequests-oldBefore.site;oldProof.passed=true;
  await old.context.close();scriptHolds.delete(old.hold);page=null;
  let verifiedLot=null;
  for(const width of [390,1440]){
    diagnostics.phase('context_create',width);const current=await openContext(width,{holdScripts:width===390});
    const {context,hold}=current;page=current.page;
    const observed={width,historyPassed:false,inspectionPassed:false,triggerClicks:0};report.viewportResults.push(observed);
    diagnostics.phase('detail_navigation',width);stage('detail_navigation_'+width);
    const response=await page.goto(detail,{waitUntil:'domcontentloaded'});
    const url=new URL(page.url());diagnostics.navigation({status:response?.status(),originMatches:url.origin===origin,
      pathMatches:koreaLiveDetailPathMatches(url.pathname,'/cars/offer/'+car.id),cityMatches:url.searchParams.get('city')===CITY,
      cutMatches:url.searchParams.get('preparedCut')===fixture.target.generationId});
    diagnostics.phase('detail_url');need(url.searchParams.get('city')===CITY&&url.searchParams.get('preparedCut')===fixture.target.generationId,'detail_url');
    diagnostics.phase('detail_trigger');stage('detail_trigger_'+width);const trigger=page.locator('[data-korea-report-trigger]:visible');await trigger.waitFor();
    diagnostics.phase('detail_trigger_ready');stage('detail_trigger_ready_'+width);
    let ready;
    if(hold){
      need(hold.snapshot().bootstrapHeld&&await trigger.evaluate(koreaLiveReportTriggerReady)===false,'fault_before');
      let settled=false;const pending=waitForKoreaReportTriggerReady(trigger,{deadline});
      void pending.then(()=>{settled=true;},()=>{settled=true;});
      await koreaFullpageTwoFrames(page,{deadline});need(!settled,'fault_readiness_early');
      observed.readinessWaitedWhileScriptsHeld=true;
      await hold.release();ready=await pending;Object.assign(observed,hold.snapshot());
    }else ready=await waitForKoreaReportTriggerReady(trigger,{deadline});
    try{
      observed.handlerReadyBeforeClick=await ready.evaluate(koreaLiveReportTriggerReady);need(observed.handlerReadyBeforeClick,'fault_hydrated');
      diagnostics.phase('detail_price');const body=await page.locator('body').innerText();
      need(body.replace(/[^0-9]/g,'').includes(String(Math.round(car.totalRub))),'same_city_price');
      diagnostics.phase('detail_trigger_click');stage('detail_trigger_click_'+width);observed.triggerClicks++;await ready.click();
    }finally{await ready.dispose().catch(()=>{});}
    diagnostics.phase('detail_panel');stage('detail_panel_'+width);const panel=page.locator('[data-paid-korea-report-panel]:visible');await panel.waitFor();
    for(const kind of ['history','inspection']){
      admit();diagnostics.phase('report_button',width,kind);stage('report_'+kind+'_'+width);
      const section=panel.locator('[data-korea-report-section="'+kind+'"]');
      const responsePromise=page.waitForResponse(value=>{const u=new URL(value.url());return u.origin===origin&&u.pathname==='/api/catalog/korea-report'&&u.searchParams.get('kind')===kind;});
      void responsePromise.catch(()=>{});
      await section.getByRole('button',{name:kind==='history'?'Страховая история':'Осмотр автомобиля',exact:true}).click();
      diagnostics.phase('report_response',width,kind);const response=await responsePromise;
      need(response.status()===200,'report_http');const headers=new Headers(await response.allHeaders());pinned(headers);
      const raw=await response.body();need(raw.length>0&&raw.length<=MAX_BYTES,'report_size');const value=JSON.parse(raw);
      const actual=new URL(response.url());need(actual.origin===origin,'report_origin');
      // The production pure validator has a fixed public origin. Translate only
      // that origin after validating the actual loopback response; bytes and
      // every request path/query parameter remain untouched.
      const validationUrl=new URL(actual.pathname+actual.search,'https://avtocena.com').href;
      diagnostics.phase('report_identity',width,kind);verifiedLot=checkedKoreaLiveReport(value,{offerId:car.id,kind,expectedLot:verifiedLot,
        target:fixture.target,requestUrl:validationUrl,headers});
      diagnostics.phase('report_render',width,kind);
      if(kind==='history'){
        await section.locator('[data-paid-korea-history]').waitFor();
        need(value.history?.own_damage_count===0&&value.history?.other_damage_count===2,'history_fixture');
        for(const key of ['own','other'])need((await section.locator('[data-paid-korea-count="'+key+'"]').innerText()).replace(/[^0-9]/g,'')===String(value.history[key+'_damage_count']),'history_count');
        observed.historyPassed=true;
      }else{await section.locator('[data-paid-korea-inspection], [role="status"]').first().waitFor();observed.inspectionPassed=true;}
      need(await section.getByText('Не удалось загрузить отчёт. Попробуйте ещё раз позже.',{exact:true}).count()===0,'report_render');
    }
    diagnostics.phase('viewport_overflow');need(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow');
    diagnostics.phase('viewport_page_errors');need(!current.hadPageError()&&observed.triggerClicks===1,'page_error');
    observed.dom=await page.evaluate(readKoreaLiveDomSnapshot);observed.sameCityPricePassed=true;
    await context.close();if(hold)scriptHolds.delete(hold);page=null;
  }
  diagnostics.phase('final_health');stage('final_health');admit();
  const finalHealth=await json('/api/health',{korea:false});
  need(finalHealth.ok===true&&finalHealth.releaseSha===plan.runtimeSha
    &&finalHealth.calculationVersion===fixture.calculationVersion,'health');
  diagnostics.phase('final_budget');need(!timeout&&!budgetExceeded,'budget');report.passed=true;stage('complete');
}catch(error){
  const allowedCodes=new Set(['paths','plan','runtime_head','runtime_tree','runtime_files','runtime_path','fixture_prepare','fixture_contract',
    'next_exit','next_ready','http','generation_headers','response_size','health','pagination_coverage','pagination','priced_detail',
    'filter','detail_ssr','detail_origin','detail_redirect','detail_url','same_city_price','report_http','report_size','report_origin','history_fixture','history_count',
    'report_render','overflow','page_error','deadline','budget','async_scripts','fault_before','fault_hydrated',
    'fault_old_click_replayed','fault_readiness_early'].map(code=>'korea_fullpage_'+code));
  report.errorCode=allowedCodes.has(error?.message)?error.message:null;
  report.failureDiagnostic=await diagnostics.failure(error,{page,deadline});
  if(page&&reportDir)await page.screenshot({path:path.join(reportDir,'failure.png'),fullPage:false,timeout:2000}).catch(()=>{});
  process.exitCode=1;
}finally{
  // Close the browser concurrently so a pending route continuation cannot
  // prevent cleanup. Keep the original overall timer active through cleanup;
  // none of these waits can renew the original deadline.
  for(const child of children)stop(child);
  let browserClosed=!browser;
  const closingBrowser=Promise.resolve().then(()=>browser?.close()).then(()=>{browserClosed=true;});
  void closingBrowser.catch(()=>{});
  const cleanup=await Promise.allSettled([
    ...[...scriptHolds].map(hold=>hold.release({cancel:true})),
    koreaFullpageWithinDeadline(()=>closingBrowser,{deadline}),
  ]);
  if(cleanup.some(result=>result.status==='rejected')){
    report.passed=false;report.cleanupCompleted=false;process.exitCode=1;
    report.errorCode??='korea_fullpage_deadline';
  }else report.cleanupCompleted=true;
  if(children.size)await wait(Math.min(500,Math.max(0,deadline-Date.now())));
  for(const child of children){try{process.kill(-child.pid,'SIGKILL');}catch{}}
  if(timeout||Date.now()>=deadline){
    report.passed=false;report.cleanupCompleted=false;report.errorCode??='korea_fullpage_deadline';process.exitCode=1;
  }
  if(browserClosed)clearTimeout(totalTimer);
  report.elapsedMs=Date.now()-started;report.serverOutputSha256=hash(serverOutput);
  if(reportDir)await fs.writeFile(path.join(reportDir,'next.log'),serverOutput,{mode:0o600,flag:'wx'});
  if(reportDir)await fs.writeFile(path.join(reportDir,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
  if(working)await fs.rm(working,{recursive:true,force:true});
  console.log(JSON.stringify(report));
}
