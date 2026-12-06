/** The real controller observer against exact reviewed Next routes and Chromium.
 * All data is synthetic, all sockets are loopback-only, and only the public
 * origin is translated to the isolated local server. HTML/JSON/JS bodies and
 * the observer's request fence, counters, deadlines and predicates are intact.
 * Development is the default. The standalone production diagnostic builds
 * the exact runtime once and starts that same build with each synthetic generation.
 * Neither mode is production acceptance or a deployed request-count claim. */
import './helpers/korea-local-fullpage-network.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {createHash} from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {GREEN_LOCAL_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {runGreenLocalLive} from '../scripts/catalog-next/green-local-live.mjs';
import {fulfillGreenLocalBrowserRoute,createGreenBrowserRouteLifetime,greenBrowserTransportDiagnostic} from './helpers/green-live-browser-transport.mjs';
import {checkedGreenBrowserMode,greenBrowserRequestClass,readGreenProductionBuildFingerprint,verifyGreenSharedEngine,startGreenProductionStorageFixture} from './helpers/green-live-browser-production.mjs';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const runtimeRoot=path.resolve(process.argv[2]||'');
const outputRoot=path.resolve(process.argv[3]||'');
const mode=checkedGreenBrowserMode(process.env.GREEN_BROWSER_MODE);
const ORIGIN='https://avtocena.com',CITY='Красноярск';
const CALCULATION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('green_live_browser_'+code);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const git=args=>execFileSync('git',['-C',runtimeRoot,...args],{encoding:'utf8',timeout:30000,maxBuffer:4*1024**2});
const report={version:1,kind:'green-live-runtime-browser-v1',mode:'exact-runtime-next-'+mode,
  runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeTree,
  passed:false,sourceRequests:0,productionMutations:0,responseBodySubstitutions:0,
  serverNetwork:'loopback_only',transport:'public_origin_to_loopback',
  browserWebSockets:'denied_before_page_creation',browserRedirectAcceptance:false,
  redirectTransport:'bounded_same_green_detail_loopback_resolution',
  requestClassPolicy:'api path; Next static path; _rsc or RSC header; document; other',
  requestCountScope:'observer admissions and their loopback transport attempts; prewarm counted separately',
  prewarmLoopbackRequests:0,
  observerLimits:{siteRequests:256,apiRequests:32,elapsedMs:240000},
  build:null,syntheticObjectStorage:null,cases:[],stage:'initial'};
const stage=value=>{report.stage=value;console.log(JSON.stringify({kind:report.kind,stage:value}));};
const buildTimeoutMs=10*60*1000,totalTimeoutMs=(mode==='production'?18:8)*60*1000;
const deadline=Date.now()+totalTimeoutMs;
let working,server,browser,serverOutput=Buffer.alloc(0),fixtureModule,reader,objectFixture;
const children=new Set(),cleanups=[];
const kill=(child,signal='SIGTERM')=>{if(child?.pid)try{process.kill(-child.pid,signal);}catch{}};
const totalTimer=setTimeout(()=>{for(const child of children)kill(child);void browser?.close().catch(()=>{});},totalTimeoutMs);
totalTimer.unref();
const cleanEnv=()=>Object.fromEntries(['PATH','HOME','LANG','TMPDIR','NODE_PATH'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
const networkHook=pathToFileURL(path.join(ROOT,'tests/helpers/korea-local-fullpage-network.mjs')).href;
const runtimeEnv=localRoot=>{
  need(mode!=='production'||objectFixture,'storage_fixture_required');
  return {...cleanEnv(),NODE_OPTIONS:'--import '+networkHook,NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:mode,
    JSON_STORAGE_DRIVER:'local',...(mode==='production'?objectFixture.environment:{}),
    CATALOG_LIVE_RATE_DISABLED:'1',AUTH_SECRET:'synthetic-green-fullpage-fixture',
    CATALOG_GREEN_LOCAL_ROOT:localRoot,AVTOCENA_RELEASE_SHA:report.runtimeSha,AVTOCENA_CALCULATION_VERSION:CALCULATION};
};
async function stop(child){
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  kill(child);let ended=false;const done=new Promise(resolve=>child.once('exit',()=>{ended=true;resolve();}));
  await Promise.race([done,wait(2000)]);if(!ended){kill(child,'SIGKILL');await Promise.race([done,wait(2000)]);}
  need(ended||child.exitCode!==null,'child_reap');
}
async function port(){
  const listener=net.createServer();await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});
  const value=listener.address().port;await new Promise(resolve=>listener.close(resolve));return value;
}
async function body(response){
  const chunks=[];let size=0;for await(const chunk of response.body||[]){size+=chunk.byteLength;need(size<=4*1024**2,'response_size');chunks.push(Buffer.from(chunk));}
  return Buffer.concat(chunks,size);
}
async function localGet(origin,relative){
  need(Date.now()<deadline,'deadline');const url=new URL(relative,origin);need(url.origin===origin,'local_origin');
  report.prewarmLoopbackRequests++;
  return fetch(url,{redirect:'manual',signal:AbortSignal.timeout(Math.min(90000,Math.max(1,deadline-Date.now())))});
}
async function copyRuntime(){
  const roots=['apps','packages','scripts','services','data','package.json','package-lock.json','turbo.json'];
  git(['diff','--quiet','HEAD','--',...roots]);
  const files=git(['ls-files','-z','--',...roots]).split('\0').filter(Boolean);
  need(files.length>100&&files.length<20000,'runtime_files');
  const target=path.join(working,'runtime');await fs.mkdir(target);
  for(const file of files){
    need(Date.now()<deadline&&!path.isAbsolute(file)&&!file.split('/').includes('..'),'runtime_path');
    const from=path.join(runtimeRoot,file),to=path.join(target,file),stat=await fs.lstat(from);
    need(stat.isFile()&&!stat.isSymbolicLink(),'runtime_file');
    await fs.mkdir(path.dirname(to),{recursive:true});await fs.copyFile(from,to);
  }
  await fs.symlink(path.join(runtimeRoot,'node_modules'),path.join(target,'node_modules'),'dir');return target;
}
async function buildProduction(runtime,localRoot){
  need(mode==='production'&&report.build===null,'build_once');
  const require=createRequire(path.join(runtime,'package.json')),started=Date.now();
  const nextVersion=require('next/package.json').version;
  const expectedNext=JSON.parse(await fs.readFile(path.join(runtime,'apps/web/package.json'),'utf8')).dependencies.next;
  need(typeof nextVersion==='string'&&nextVersion===expectedNext,'build_next_version');
  const dependencyManifests=[];
  for(const file of ['package.json','package-lock.json','apps/web/package.json']){
    const digest=hash(await fs.readFile(path.join(runtime,file)));
    need(hash(await fs.readFile(path.join(ROOT,file)))===digest,'build_dependency_lock');dependencyManifests.push({file,sha256:digest});
  }
  const engineFiles=git(['ls-files','-z','--','packages/engine']).split('\0').filter(Boolean);
  const engineDependency=await verifyGreenSharedEngine({runtime,trackedFiles:engineFiles,
    installedRoot:path.dirname(require.resolve('@avtocena/engine/package.json'))});
  report.build={command:['npm','run','build'],serverCommand:['next','start'],
    nodeVersion:process.version,nextVersion,startedAt:new Date(started).toISOString(),
    dependencyManifests:{files:dependencyManifests.length,sha256:hash(JSON.stringify(dependencyManifests))},engineDependency,
    timeoutMs:buildTimeoutMs,executions:1,completed:false,reusedAcrossCases:false,unchangedAfterCases:[]};
  let output=Buffer.alloc(0),outputBytes=0,timedOut=false,timer;
  const child=spawn('npm',['run','build'],{cwd:runtime,detached:true,stdio:['ignore','pipe','pipe'],env:runtimeEnv(localRoot)});
  children.add(child);child.once('exit',()=>children.delete(child));
  const collect=chunk=>{outputBytes+=chunk.length;output=Buffer.concat([output,chunk]).subarray(-128*1024);};
  child.stdout.on('data',collect);child.stderr.on('data',collect);
  const completion=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>resolve({code,signal}));});
  timer=setTimeout(()=>{timedOut=true;kill(child,'SIGKILL');},Math.min(buildTimeoutMs,Math.max(1,deadline-Date.now())));
  try{
    const result=await completion;report.build.exitCode=result.code;report.build.exitSignal=result.signal;
    need(!timedOut&&Date.now()<deadline,'build_deadline');need(result.code===0&&!result.signal,'build_exit');
    objectFixture.assertClean();
    report.build.fingerprint=await readGreenProductionBuildFingerprint(runtime);
    report.build.completed=true;report.build.finishedAt=new Date().toISOString();report.build.elapsedMs=Date.now()-started;
  }finally{
    clearTimeout(timer);await stop(child);
    report.build.logBytes=outputBytes;report.build.logTailBytes=output.length;
    await fs.writeFile(path.join(outputRoot,'production-build.log'),output,{flag:'wx',mode:0o600});
  }
}
async function startServer(runtime,localRoot){
  const selected=await port(),origin='http://127.0.0.1:'+selected;
  serverOutput=Buffer.alloc(0);
  server=spawn(process.execPath,[path.join(runtime,'node_modules/next/dist/bin/next'),mode==='production'?'start':'dev',path.join(runtime,'apps/web'),'-H','127.0.0.1','-p',String(selected)],
    {cwd:path.join(runtime,'apps/web'),detached:true,stdio:['ignore','pipe','pipe'],env:runtimeEnv(localRoot)});
  children.add(server);server.once('exit',()=>children.delete(server));
  const collect=chunk=>{serverOutput=Buffer.concat([serverOutput,chunk]).subarray(-128*1024);};
  server.stdout.on('data',collect);server.stderr.on('data',collect);
  let ready=false;
  for(let i=0;i<120;i++){
    need(server.exitCode===null&&Date.now()<deadline,'server_exit');
    ready=await new Promise(resolve=>{const socket=net.createConnection({host:'127.0.0.1',port:selected});
      socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>{socket.destroy();resolve(false);});});
    if(ready)break;await wait(250);
  }
  need(ready,'server_ready');return origin;
}
async function prewarm(origin,target){
  const query=new URLSearchParams({market:'japan',stock:'green',city:CITY,pageSize:'24',page:'1',preparedCut:target.generationId});
  const health=await localGet(origin,'/api/health');need(health.status===200,'health');await body(health);
  const api=await localGet(origin,'/api/catalog/green?'+query);need(api.status===200,'api');const rows=JSON.parse(await body(api));
  const catalog=await localGet(origin,'/cars/green?'+query);need(catalog.status===200,'catalog');await body(catalog);
  if(rows.items[0]){
    let relative='/cars/offer/'+rows.items[0].id+'?'+new URLSearchParams({market:'green',city:CITY,preparedCut:target.generationId});
    for(let i=0;i<4;i++){
      const response=await localGet(origin,relative);await body(response);
      if(response.status===200)return;
      need([301,302,303,307,308].includes(response.status),'detail');
      const location=response.headers.get('location');need(location,'detail_location');
      const url=new URL(location,origin);need([origin,ORIGIN].includes(url.origin),'detail_origin');relative=url.pathname+url.search;
    }
    throw Error('green_live_browser_detail_redirects');
  }
}
async function observe(origin,target,name){
  const navStarted=Date.now(),navigation=[];
  const observedUrl=value=>{try{const url=new URL(value),city=url.searchParams.get('city'),cut=url.searchParams.get('preparedCut');return {
    origin:url.origin===ORIGIN?'public':'other',
    path:/^\/cars\/(?:green|offer\/green-[0-9]+(?:\/[a-z0-9-]{1,160})?)$/.test(url.pathname)?url.pathname:'other',
    city:city===null?null:city===CITY?'expected':'other',preparedCut:cut===null?null:cut===target.generationId?'expected':'other',
    market:['japan','green'].includes(url.searchParams.get('market'))?url.searchParams.get('market'):null,
    stock:url.searchParams.get('stock')==='green'?'green':null,
    yearTo:url.searchParams.get('yearTo')===null?null:url.searchParams.get('yearTo')==='2007'?'2007':'other',
    page:url.searchParams.get('page')===null?null:['1','2'].includes(url.searchParams.get('page'))?url.searchParams.get('page'):'other'};}catch{return {path:'invalid'};}};
  const trace={contexts:0,pages:0,initialViewport:null,resizes:[],goto:[],backs:0,continued:0,documents:0,assets:0,apis:0,
    observerJsonRequests:0,logicalRequestBreakdown:{document:0,static:0,rsc:0,api:0,other:0},
    loopbackRequests:0,loopbackRequestBreakdown:{document:0,static:0,rsc:0,api:0,other:0},
    webSocketFences:0,webSocketsBlocked:0,canonicalRedirectsResolved:0,transportFailure:null,transportDiagnostic:null,lifetimes:[],navigation,backResults:[]};
  const require=createRequire(import.meta.url),actual=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const shim=path.join(working,'playwright-'+name+'.mjs');
  const key='avtocena.green.browser.gate.'+name;
  await fs.writeFile(shim,'export const chromium=globalThis[Symbol.for('+JSON.stringify(key)+')];\n',{flag:'wx',mode:0o600});
  globalThis[Symbol.for(key)]={launch:async options=>{
    browser=await actual.chromium.launch(options);const newContext=browser.newContext.bind(browser),closeBrowser=browser.close.bind(browser),contexts=[];
    browser.close=async options=>{
      let failure;for(const context of contexts)try{await context.close();}catch(error){failure??=error;}
      try{await closeBrowser(options);}catch(error){failure??=error;}if(failure)throw failure;
    };
    browser.newContext=async options=>{
      trace.contexts++;trace.initialViewport=options.viewport;const context=await newContext(options);
      const lifetime=createGreenBrowserRouteLifetime(),closeContext=context.close.bind(context);
      context.close=()=>lifetime.close(async()=>{
        for(const [index,page]of context.pages().entries()){
          trace.beforeClose={at:Date.now()-navStarted,url:observedUrl(page.url())};
          try{trace.beforeClose.dom=await page.evaluate(expected=>({readyState:document.readyState,greenMatches:document.querySelector('[data-green-generation]')?.getAttribute('data-green-generation')===expected,offerPresent:Boolean(document.querySelector('main[data-offer-id]')),historyLength:history.length}),target.generationId);}catch{}
          try{await page.screenshot({path:path.join(outputRoot,name+'-before-close-'+index+'.png'),timeout:5000});}catch{}
        }
        return closeContext();
      }).finally(()=>{trace.lifetimes[0]=lifetime.snapshot();});contexts.push(context);
      // HTTP routing does not cover Next development's HMR WebSocket. A routed
      // WebSocket never connects to its server unless connectToServer is called;
      // this handler only closes it. Install the fence before creating any page.
      need(typeof context.routeWebSocket==='function','websocket_fence_unavailable');
      await context.routeWebSocket('**/*',async socket=>{trace.webSocketsBlocked++;await socket.close();});
      trace.webSocketFences++;
      const install=context.route.bind(context),newPage=context.newPage.bind(context);
      context.route=(pattern,handler)=>install(pattern,route=>lifetime.run(route,()=>handler(new Proxy(route,{get(target,property){
        if(property==='continue')return async options=>{
          need(options===undefined,'route_override');const request=route.request(),url=new URL(request.url());
          need(url.origin===ORIGIN&&['GET','HEAD'].includes(request.method()),'route_origin');
          const kind=greenBrowserRequestClass({url:url.href,resourceType:request.resourceType(),headers:request.headers()});
          trace.logicalRequestBreakdown[kind]++;
          const measured=new Proxy(route,{get(target,property){
            if(property==='fetch')return options=>{
              trace.loopbackRequests++;trace.loopbackRequestBreakdown[kind]++;return target.fetch(options);
            };
            const value=Reflect.get(target,property);return typeof value==='function'?value.bind(target):value;
          }});
          const resolved=await fulfillGreenLocalBrowserRoute({route:measured,origin});trace.canonicalRedirectsResolved+=resolved.redirects;
          trace.continued++;if(request.isNavigationRequest())trace.documents++;else if(url.pathname.startsWith('/api/'))trace.apis++;else trace.assets++;
        };
        const value=Reflect.get(target,property);return typeof value==='function'?value.bind(target):value;
      }}))).catch(async error=>{
        if(trace.transportFailure===null){trace.transportDiagnostic=greenBrowserTransportDiagnostic(error);trace.transportFailure=trace.transportDiagnostic.errorCode;}
        await route.abort('blockedbyclient').catch(()=>{});
      }));
      context.newPage=async()=>{
        trace.pages++;const page=await newPage();const resize=page.setViewportSize.bind(page),go=page.goto.bind(page),back=page.goBack.bind(page);
        page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigation.push({at:Date.now()-navStarted,...observedUrl(frame.url())});});
        page.setViewportSize=async size=>{await resize(size);trace.resizes.push(size);};
        page.goto=async(url,options)=>{const parsed=new URL(url);trace.goto.push({path:parsed.pathname,width:page.viewportSize().width});return go(url,options);};
        page.goBack=async options=>{const before=observedUrl(page.url()),at=Date.now()-navStarted;const result=await back(options);trace.backs++;trace.backResults.push({at,before,after:observedUrl(page.url()),finishedAt:Date.now()-navStarted,status:result?.status()??null});return result;};return page;
      };return context;
    };return browser;
  }};
  const oracle=path.join(working,'oracle-'+name+'.json');
  await fs.writeFile(oracle,JSON.stringify({runtimeSha:report.runtimeSha,generationManifestSha256:'b'.repeat(64)})+'\n',{flag:'wx',mode:0o600});
  const observerPath=path.join(outputRoot,name+'-observer.json');
  try{
    const result=await runGreenLocalLive({environment:{EXPECTED_RELEASE_SHA:report.runtimeSha,VERIFICATION_NONCE:'1'.repeat(32),
      GREEN_GENERATION_ID:target.generationId,GREEN_MANIFEST_SHA256:target.manifestSha256,ORACLE_PATH:oracle,
      OUTPUT:observerPath,PLAYWRIGHT_MODULE:pathToFileURL(shim).href,CHROME_BIN:process.env.CHROME_BIN||'/usr/bin/chromium'},
      fetcher:async(url,options)=>{const parsed=new URL(url);need(parsed.origin===ORIGIN&&options.method==='GET','api_origin');
        const kind=greenBrowserRequestClass({url:parsed.href,resourceType:'fetch'});need(kind==='api','api_class');
        trace.observerJsonRequests++;trace.logicalRequestBreakdown.api++;
        trace.loopbackRequests++;trace.loopbackRequestBreakdown.api++;
        return fetch(new URL(parsed.pathname+parsed.search,origin),options);}});
    need(trace.transportFailure===null,'transport');assert.equal(result.passed,true);assert.equal(result.emptyComplete,name==='empty');
    assert.equal(trace.contexts,1);assert.equal(trace.pages,1);assert.equal(trace.backs,2);assert.equal(trace.webSocketFences,1);
    assert.deepEqual(trace.initialViewport,{width:390,height:1000});assert.deepEqual(trace.resizes,[{width:1440,height:1000}]);
    const populated=name!=='empty';
    assert.equal(trace.goto.length,1);assert.deepEqual(trace.goto.map(row=>row.width),[390]);
    assert.equal(trace.documents,1,'hydrated controls, links and Back preserve the document');
    assert.equal(result.emptyFilterChanges,populated?0:2);assert.equal(result.emptyFilterHttpFailures,0);
    if(!populated)need(result.emptyFilterHttpResponses>=1,'empty_filter_http_evidence');
    assert.equal(result.detailClickAttempts,populated?2:0);assert.equal(result.detailHttpFailures,0);
    if(populated){need(result.detailHttpResponses>=1,'detail_http_evidence');assert.equal(trace.documents,1,'real Next Link and Back must preserve the document');}
    need(result.siteRequests<=256&&result.apiRequests<=32&&result.elapsedMs<=240000,'observer_bounds');
    assert.equal(Object.values(trace.logicalRequestBreakdown).reduce((sum,value)=>sum+value,0),result.siteRequests);
    assert.equal(trace.logicalRequestBreakdown.api,result.apiRequests);
    assert.equal(trace.loopbackRequests,result.siteRequests+trace.canonicalRedirectsResolved);
    assert.equal(Object.values(trace.loopbackRequestBreakdown).reduce((sum,value)=>sum+value,0),trace.loopbackRequests);
    return {name,passed:true,emptyComplete:result.emptyComplete,detailCase:result.detailCase,siteRequests:result.siteRequests,
      apiRequests:result.apiRequests,elapsedMs:result.elapsedMs,catalogPage:result.catalogPage,
      detailClickAttempts:result.detailClickAttempts,detailHttpResponses:result.detailHttpResponses,
      detailHttpFailures:result.detailHttpFailures,emptyFilterChanges:result.emptyFilterChanges,
      emptyFilterHttpResponses:result.emptyFilterHttpResponses,emptyFilterHttpFailures:result.emptyFilterHttpFailures,browserRequests:result.browserRequests,trace};
  }catch(error){report.failedCase={name,trace};throw error;}
  finally{delete globalThis[Symbol.for(key)];await browser?.close().catch(()=>{});browser=null;}
}
try{
  need(process.argv[2]&&process.argv[3]&&runtimeRoot!==outputRoot,'arguments');
  assert.equal(await fs.realpath(runtimeRoot),runtimeRoot);
  assert.deepEqual(git(['rev-parse','HEAD','HEAD^{tree}']).trim().split('\n'),[report.runtimeSha,report.runtimeTree]);
  git(['diff','--quiet','HEAD','--']);
  await fs.mkdir(outputRoot,{recursive:true,mode:0o700});
  working=await fs.mkdtemp(path.join(os.tmpdir(),'green-live-browser-'));await fs.chmod(working,0o700);
  stage('copy_exact_runtime');const runtime=await copyRuntime();
  await import(pathToFileURL(path.join(runtimeRoot,'tests/helpers/server-only-hook.mjs')).href);
  fixtureModule=await import(pathToFileURL(path.join(runtimeRoot,'tests/helpers/green-local-reader-fixture.mjs')).href);
  reader=await import(pathToFileURL(path.join(runtimeRoot,'apps/web/lib/catalog/green-local-reader.ts')).href);
  for(const [name,count,run] of [['populated',40,'48100000041'],['empty',0,'48100000042']]){
    stage(name+'_fixture');
    const fixture=await fixtureModule.writeGreenFixtureGeneration({after:fn=>cleanups.push(fn)},
      {count,fractionalRub:0.4,generationId:'gen_green_'+run+'_1',root:path.join(working,name)});
    await fixtureModule.acceptGreenFixture(fixture.root,fixture);
    const sourceFiles=[path.join(fixture.root,'accepted.json'),...Object.values(fixture.paths)];
    const before=await Promise.all(sourceFiles.map(async file=>hash(await fs.readFile(file))));
    const target={generationId:fixture.manifest.generationId,manifestSha256:fixture.manifestSha256};
    if(mode==='production'&&report.build===null){
      objectFixture=await startGreenProductionStorageFixture();
      stage('production_build');await buildProduction(runtime,fixture.root);
    }
    const objectReadsBefore=objectFixture?.snapshot().get??0;
    stage(name+'_next_start');const origin=await startServer(runtime,fixture.root);
    try{
      const prewarmBefore=report.prewarmLoopbackRequests;
      stage(name+(mode==='production'?'_warm_built_routes':'_compile_routes'));await prewarm(origin,target);
      stage(name+'_observe');report.cases.push({...await observe(origin,target,name),prewarmLoopbackRequests:report.prewarmLoopbackRequests-prewarmBefore});
      assert.deepEqual(await Promise.all(sourceFiles.map(async file=>hash(await fs.readFile(file)))),before);
    }finally{await stop(server);await fs.writeFile(path.join(outputRoot,name+'-server.log'),serverOutput,{flag:'wx',mode:0o600});server=null;}
    if(mode==='production'){
      objectFixture.assertClean();need(objectFixture.snapshot().get>objectReadsBefore,'storage_fixture_unobserved');
      assert.deepEqual(await readGreenProductionBuildFingerprint(runtime),report.build.fingerprint);
      report.build.unchangedAfterCases.push(name);
    }
  }
  if(mode==='production'){
    assert.deepEqual(report.build.unchangedAfterCases,['populated','empty']);
    report.build.reusedAcrossCases=true;
  }
  git(['diff','--quiet','HEAD','--']);report.passed=true;stage('complete');
}catch(error){
  const message=String(error?.message||'');
  report.errorCode=/^green_[a-z_]+$/.test(message)?message:'green_live_browser_operation_failed';
  if(process.argv[3])await fs.writeFile(path.join(outputRoot,'failure.log'),String(error?.stack||error).slice(0,32768),{flag:'wx',mode:0o600});
  process.exitCode=1;
}
finally{
  clearTimeout(totalTimer);await browser?.close().catch(()=>{});for(const child of children)await stop(child);
  if(objectFixture){
    await objectFixture.close();report.syntheticObjectStorage=objectFixture.snapshot();
    try{objectFixture.assertClean();}catch{
      report.passed=false;report.errorCode??='green_live_browser_storage_fixture_scope';process.exitCode=1;
    }
  }
  await reader?.resetLocalGreenReaderForTests();for(const cleanup of cleanups.reverse())await cleanup();
  if(working)await fs.rm(working,{recursive:true,force:true});
  report.finishedAt=new Date().toISOString();
  if(process.argv[3])await fs.writeFile(path.join(outputRoot,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(report));
}
