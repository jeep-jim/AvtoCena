/** Diagnostic production-mode replay of the unchanged Green observer.
 * The exact pinned tracked runtime and its installed matching-lock dependencies are
 * copied privately, built with the Dockerfile's ordinary npm prebuild/build,
 * and served with the standalone server and static/public/data layout.
 * Only synthetic reader generations and loopback transport are used. No
 * collector, storage authority, deployment, production state or acceptance is
 * available here. Observer budgets and request/identity/Back predicates remain
 * unchanged; a failure is useful diagnostic evidence, never an acceptance.
 * The local build is not asserted to equal a previously deployed image. */
import './helpers/korea-local-fullpage-network.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {constants as FS} from 'node:fs';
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
import {createGreenProductionObjectStore} from './helpers/green-production-object-store.mjs';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const runtimeRoot=path.resolve(process.argv[2]||'');
const outputRoot=path.resolve(process.argv[3]||'');
const ORIGIN='https://avtocena.com',CITY='Красноярск';
const CALCULATION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('green_live_browser_'+code);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const git=args=>execFileSync('git',['-C',runtimeRoot,...args],{encoding:'utf8',timeout:30000,maxBuffer:4*1024**2});
const report={version:1,kind:'green-production-runtime-browser-v1',mode:'exact-runtime-next-production',
  productionAcceptance:false,publicationAuthority:false,buildNode:process.version,
  runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeTree,
  passed:false,sourceRequests:0,productionMutations:0,responseBodySubstitutions:0,
  serverNetwork:'loopback_only',transport:'public_origin_to_loopback',
  browserWebSockets:'denied_before_page_creation',browserRedirectAcceptance:false,
  redirectTransport:'bounded_same_green_detail_loopback_resolution',cases:[],prewarm:[],stage:'initial'};
const stage=value=>{report.stage=value;console.log(JSON.stringify({kind:report.kind,stage:value}));};
// This includes the build; the observer retains its own unchanged 240s bound.
const deadline=Date.now()+20*60*1000;
let working,server,browser,objectStore,serverOutput=Buffer.alloc(0),fixtureModule,reader;
const children=new Set(),cleanups=[];
const kill=(child,signal='SIGTERM')=>{if(child?.pid)try{process.kill(-child.pid,signal);}catch{}};
const totalTimer=setTimeout(()=>{for(const child of children)kill(child);void browser?.close().catch(()=>{});},20*60*1000);
totalTimer.unref();
const cleanEnv=()=>Object.fromEntries(['PATH','HOME','LANG','TMPDIR','NODE_PATH'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
const networkHook=pathToFileURL(path.join(ROOT,'tests/helpers/korea-local-fullpage-network.mjs')).href;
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
  return fetch(url,{redirect:'manual',signal:AbortSignal.timeout(Math.min(90000,Math.max(1,deadline-Date.now())))});
}
async function prerequisites(){
  const packagePaths=['package.json','package-lock.json','apps/web/package.json','apps/bot/package.json','packages/engine/package.json','packages/ui/package.json'];
  const pins=[];
  for(const relative of packagePaths){
    const [controller,pinned]=await Promise.all([fs.readFile(path.join(ROOT,relative)),fs.readFile(path.join(runtimeRoot,relative))]);
    need(controller.equals(pinned),'dependency_lock_mismatch');pins.push({path:relative,sha256:hash(pinned)});
  }
  const installed=createRequire(path.join(runtimeRoot,'package.json'));
  const versions={};
  for(const name of ['next','react','react-dom'])versions[name]=installed(name+'/package.json').version;
  need(versions.next==='15.5.28'&&versions.react==='18.3.1'&&versions['react-dom']==='18.3.1','dependency_version');
  await fs.access(environmentChrome(),FS.X_OK);
  const playwright=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
  need(typeof (playwright.chromium||playwright.default?.chromium)?.launch==='function','playwright');
  report.dependencies={matchingControllerAndRuntimeManifests:pins,versions};
  report.observerSha256=hash(await fs.readFile(path.join(ROOT,'scripts/catalog-next/green-local-live.mjs')));
  report.loopbackTransportSha256=hash(await fs.readFile(path.join(ROOT,'tests/helpers/green-live-browser-transport.mjs')));
}
function environmentChrome(){return process.env.CHROME_BIN||'/usr/bin/chromium';}
async function buildCommand(runtime,command,args,logName){
  let output=Buffer.alloc(0),timer;
  const child=spawn(command,args,{cwd:runtime,detached:true,stdio:['ignore','pipe','pipe'],env:{...cleanEnv(),
    NODE_OPTIONS:'--import '+networkHook,NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:'production',
    JSON_STORAGE_DRIVER:'local',CATALOG_LIVE_RATE_DISABLED:'1',AUTH_SECRET:'synthetic-green-fullpage-fixture'}});
  children.add(child);child.once('exit',()=>children.delete(child));
  const collect=chunk=>{output=Buffer.concat([output,chunk]).subarray(-256*1024);};
  child.stdout.on('data',collect);child.stderr.on('data',collect);
  try{
    const exit=await Promise.race([
      new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>resolve({code,signal}));}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('green_live_browser_build_deadline')),Math.max(1,deadline-Date.now()));})
    ]);
    need(exit.code===0&&!exit.signal,'production_build');
  }finally{
    clearTimeout(timer);await stop(child);
    await fs.writeFile(path.join(outputRoot,logName),output,{flag:'wx',mode:0o600});
  }
}
function selectGreenProductionAssetPages(manifest){
  const pages={};
  // Next's app-build-manifest keeps route-group segments in its original keys.
  // Remove only those segments for comparison; preserve every original key and
  // asset list in the proof, including dynamic segments and page/layout leaves.
  const comparisonPath=name=>name.split('/').filter(segment=>!(segment[0]==='('&&segment.endsWith(')'))).join('/');
  for(const [name,files]of Object.entries(manifest.pages||{})){
    const comparable=comparisonPath(name);
    if(name==='/layout'||name==='/(public)/layout'||comparable.startsWith('/cars/green/')||comparable.startsWith('/cars/offer/')){
      need(Array.isArray(files)&&files.every(file=>typeof file==='string'&&file.length<=512&&!file.split('/').includes('..')),'asset_manifest');
      pages[name]=files;
    }
  }
  need(Object.keys(pages).some(name=>comparisonPath(name).startsWith('/cars/green/')),'asset_manifest');
  return pages;
}
async function buildProduction(runtime){
  // These are the two builder commands in the pinned Dockerfile. npm run build
  // invokes the pinned web prebuild too; there is no dependency installation.
  await buildCommand(runtime,process.execPath,['scripts/check-runtime-streams.mjs'],'production-stream-check.log');
  await buildCommand(runtime,'npm',['run','build'],'production-build.log');
  const nextRoot=path.join(runtime,'apps/web/.next'),manifestFile=path.join(nextRoot,'app-build-manifest.json');
  const raw=await fs.readFile(manifestFile),pages=selectGreenProductionAssetPages(JSON.parse(raw));
  const proof={version:1,kind:'green-production-build-assets-v1',runtimeSha:report.runtimeSha,
    runtimeTree:report.runtimeTree,buildNode:process.version,manifestSha256:hash(raw),pages,
    uniqueSelectedAssets:new Set(Object.values(pages).flat()).size,productionAcceptance:false};
  await fs.writeFile(path.join(outputRoot,'production-assets.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx',mode:0o600});
  report.buildAssets={manifestSha256:proof.manifestSha256,uniqueSelectedAssets:proof.uniqueSelectedAssets};
}
async function standaloneLayout(runtime){
  const standalone=path.join(runtime,'apps/web/.next/standalone');
  // Match only the Dockerfile's documented removal of historical source-input
  // directories, inside this disposable build copy. The exact input stays intact.
  for(const root of [path.join(runtime,'data'),path.join(standalone,'data')])
    for(const name of ['denominator','generated'])await fs.rm(path.join(root,'catalog/knowledge-source-snapshots',name),{recursive:true,force:true});
  await fs.cp(path.join(runtime,'apps/web/.next/static'),path.join(standalone,'apps/web/.next/static'),{recursive:true});
  await fs.cp(path.join(runtime,'apps/web/public'),path.join(standalone,'apps/web/public'),{recursive:true});
  await fs.cp(path.join(runtime,'data'),path.join(standalone,'data'),{recursive:true});
  await fs.access(path.join(standalone,'apps/web/server.js'));
  await buildCommand(standalone,process.execPath,[path.join(runtime,'scripts/check-runtime-streams.mjs')],'production-standalone-stream-check.log');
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
  // A symlink to the controller's dependency tree would let standalone tracing
  // escape the copied runtime and could resolve a current workspace package.
  const dependencies=await fs.realpath(path.join(runtimeRoot,'node_modules'));
  await fs.cp(dependencies,path.join(target,'node_modules'),{recursive:true,dereference:false,verbatimSymlinks:true});
  const workspaces=JSON.parse(await fs.readFile(path.join(target,'package.json'),'utf8')).workspaces;
  need(Array.isArray(workspaces),'workspaces');
  for(const workspace of workspaces){
    need(typeof workspace==='string'&&!path.isAbsolute(workspace)&&!workspace.split('/').includes('..'),'workspace_path');
    const packageJson=JSON.parse(await fs.readFile(path.join(target,workspace,'package.json'),'utf8'));
    need(await fs.realpath(path.join(target,'node_modules',packageJson.name))===path.join(target,workspace),'workspace_dependency');
  }
  return target;
}
async function startServer(runtime,localRoot){
  const selected=await port(),origin='http://127.0.0.1:'+selected;
  serverOutput=Buffer.alloc(0);
  const standalone=path.join(runtime,'apps/web/.next/standalone');
  server=spawn(process.execPath,[path.join(standalone,'apps/web/server.js')],
    {cwd:standalone,detached:true,stdio:['ignore','pipe','pipe'],env:{...cleanEnv(),
      NODE_OPTIONS:'--import '+networkHook,NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:'production',PORT:String(selected),HOSTNAME:'127.0.0.1',
      ...objectStore.environment,CATALOG_LIVE_RATE_DISABLED:'1',AUTH_SECRET:'synthetic-green-fullpage-fixture',
      CATALOG_GREEN_LOCAL_ROOT:localRoot,AVTOCENA_RELEASE_SHA:report.runtimeSha,AVTOCENA_CALCULATION_VERSION:CALCULATION}});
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
async function prewarm(origin,target,name){
  const request=async(kind,relative)=>{
    const response=await localGet(origin,relative);
    need(report.prewarm.length<14&&Number.isSafeInteger(response.status)&&response.status>=100&&response.status<=599,'prewarm_status');
    report.prewarm.push({case:name,route:kind,status:response.status});return response;
  };
  const query=new URLSearchParams({market:'japan',stock:'green',city:CITY,pageSize:'24',page:'1',preparedCut:target.generationId});
  const health=await request('health','/api/health');need(health.status===200,'health');await body(health);
  const api=await request('green_api','/api/catalog/green?'+query);need(api.status===200,'api');const rows=JSON.parse(await body(api));
  const catalog=await request('green_catalog','/cars/green?'+query);need(catalog.status===200,'catalog');await body(catalog);
  if(rows.items[0]){
    let relative='/cars/offer/'+rows.items[0].id+'?'+new URLSearchParams({market:'green',city:CITY,preparedCut:target.generationId});
    for(let i=0;i<4;i++){
      const response=await request('green_detail',relative);await body(response);
      if(response.status===200)return;
      need([301,302,303,307,308].includes(response.status),'detail');
      const location=response.headers.get('location');need(location,'detail_location');
      const url=new URL(location,origin);need([origin,ORIGIN].includes(url.origin),'detail_origin');relative=url.pathname+url.search;
    }
    throw Error('green_live_browser_detail_redirects');
  }
}
function requestBucket(url,type){
  const pathname=url.pathname;
  if(url.origin!==ORIGIN)return 'foreign_origin';
  if(pathname==='/cars/green')return 'green_catalog';
  if(/^\/cars\/offer\/green-\d+(?:\/|$)/.test(pathname))return 'green_detail';
  if(pathname.startsWith('/api/catalog/'))return 'catalog_api';
  if(pathname.startsWith('/api/'))return 'other_api';
  if(pathname.startsWith('/_next/static/'))return type==='script'?'next_script':type==='stylesheet'?'next_stylesheet':type==='font'?'next_font':'next_other_static';
  if(pathname.startsWith('/_next/'))return 'next_other';
  if(/^\/cars\/(?:korea|china|japan|uae|europe|georgia)(?:\/|$)/.test(pathname))return 'other_market_catalog';
  if(pathname.startsWith('/cars/offer/'))return 'other_offer';
  if(pathname==='/cars'||pathname.startsWith('/cars/'))return 'other_catalog_route';
  if(pathname==='/')return 'home';
  if(pathname==='/favorites')return 'favorites';
  if(/^\/(?:cookies|privacy|terms|consent|requisites)$/.test(pathname))return 'legal';
  return type==='image'?'other_image':type==='font'?'other_font':'other_same_origin';
}
function createRequestTrace(trace,started){
  const rows=[],urls=new Set(),paths=new Set(),staticPaths=new Set(),admittedPaths=new Set(),admittedStaticPaths=new Set();
  const totals={seen:0,recorded:0,omitted:0,admitted:0,blocked:0,abortedAfterAdmission:0,
    navigation:0,rsc:0,prefetchSignaled:0,staticRequests:0,uniqueRequestUrls:0,uniquePathnames:0,
    uniqueStaticPaths:0,repeatedPaths:0,repeatedStaticPaths:0,uniqueCountsTruncated:false,
    admittedRsc:0,admittedPrefetchSignaled:0,blockedRsc:0,blockedPrefetchSignaled:0,
    admittedUniquePathnames:0,admittedRepeatedPaths:0,admittedStaticRequests:0,admittedUniqueStaticPaths:0,admittedRepeatedStaticPaths:0,
    byBucket:{},byResourceType:{},admittedByBucket:{},blockedByBucket:{},admittedByNavigationStep:{}};
  trace.requests=rows;trace.requestTotals=totals;
  const increment=(map,key)=>{map[key]=(map[key]||0)+1;};
  const addUnique=(set,value)=>{if(set.has(value))return false;if(set.size>=4096){totals.uniqueCountsTruncated=true;return null;}set.add(value);return true;};
  return request=>{
    const url=new URL(request.url()),headers=request.headers();
    const type=['document','stylesheet','image','media','font','script','texttrack','xhr','fetch','eventsource','websocket','manifest','other'].includes(request.resourceType())?request.resourceType():'other';
    const prefetch={purpose:/\bprefetch\b/i.test(headers.purpose||''),secPurpose:/\bprefetch\b/i.test(headers['sec-purpose']||''),
      nextRouter:headers['next-router-prefetch']!==undefined,middleware:headers['x-middleware-prefetch']!==undefined};
    const row={ordinal:++totals.seen,atMs:Date.now()-started,navigationStep:trace.activeNavigation||'initial',
      type,navigation:request.isNavigationRequest(),bucket:requestBucket(url,type),
      pathnameSha256:hash(url.pathname),requestUrlSha256:hash(url.href),rsc:url.searchParams.has('_rsc')||headers.rsc==='1',
      prefetch,decision:null,responseStatus:null,abortedAfterAdmission:false};
    if(rows.length<512){rows.push(row);totals.recorded++;}else totals.omitted++;
    increment(totals.byBucket,row.bucket);increment(totals.byResourceType,type);
    if(row.navigation)totals.navigation++;if(row.rsc)totals.rsc++;
    const speculative=Object.values(prefetch).some(Boolean),staticAsset=url.pathname.startsWith('/_next/static/');
    if(speculative)totals.prefetchSignaled++;
    if(addUnique(paths,url.pathname)===false)totals.repeatedPaths++;
    addUnique(urls,url.href);totals.uniqueRequestUrls=urls.size;totals.uniquePathnames=paths.size;
    if(row.bucket.startsWith('next_')&&staticAsset){
      totals.staticRequests++;if(addUnique(staticPaths,url.pathname)===false)totals.repeatedStaticPaths++;totals.uniqueStaticPaths=staticPaths.size;
    }
    return {
      admit(){if(row.decision===null){
        row.decision='admitted';totals.admitted++;increment(totals.admittedByBucket,row.bucket);increment(totals.admittedByNavigationStep,row.navigationStep);
        if(row.rsc)totals.admittedRsc++;if(speculative)totals.admittedPrefetchSignaled++;
        if(addUnique(admittedPaths,url.pathname)===false)totals.admittedRepeatedPaths++;
        totals.admittedUniquePathnames=admittedPaths.size;
        if(staticAsset){
          totals.admittedStaticRequests++;if(addUnique(admittedStaticPaths,url.pathname)===false)totals.admittedRepeatedStaticPaths++;
          totals.admittedUniqueStaticPaths=admittedStaticPaths.size;
        }
      }},
      abort(){
        if(row.decision===null){
          row.decision='blocked';totals.blocked++;increment(totals.blockedByBucket,row.bucket);
          if(row.rsc)totals.blockedRsc++;if(speculative)totals.blockedPrefetchSignaled++;
        }
        else if(row.decision==='admitted'&&!row.abortedAfterAdmission){row.abortedAfterAdmission=true;totals.abortedAfterAdmission++;}
      },
      respond(status){row.responseStatus=Number.isSafeInteger(status)&&status>=100&&status<=599?status:null;}
    };
  };
}
async function observe(origin,target,name){
  const navStarted=Date.now(),navigation=[];
  const observedUrl=value=>{try{const url=new URL(value),city=url.searchParams.get('city'),cut=url.searchParams.get('preparedCut');return {
    origin:url.origin===ORIGIN?'public':'other',
    path:url.pathname.length<=240&&/^\/cars\/(?:green|offer\/green-[0-9]+(?:\/[a-z0-9-]{1,160})?)$/.test(url.pathname)?url.pathname:'other',
    city:city===null?null:city===CITY?'expected':'other',preparedCut:cut===null?null:cut===target.generationId?'expected':'other',
    market:['japan','green'].includes(url.searchParams.get('market'))?url.searchParams.get('market'):null,
    stock:url.searchParams.get('stock')==='green'?'green':null,
    yearTo:url.searchParams.get('yearTo')===null?null:url.searchParams.get('yearTo')==='2007'?'2007':'other'};}catch{return {path:'invalid'};}};
  const trace={contexts:0,pages:0,initialViewport:null,resizes:[],goto:[],backs:0,continued:0,documents:0,assets:0,apis:0,
    webSocketFences:0,webSocketsBlocked:0,canonicalRedirectsResolved:0,transportFailure:null,transportDiagnostic:null,lifetimes:[],navigation,navigationOmitted:0,backResults:[]};
  const recordRequest=createRequestTrace(trace,navStarted);
  const require=createRequire(import.meta.url),actual=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const shim=path.join(working,'playwright-'+name+'.mjs');
  const key='avtocena.green.browser.gate.'+name;
  await fs.writeFile(shim,'export const chromium=globalThis[Symbol.for('+JSON.stringify(key)+')];\n',{flag:'wx',mode:0o600});
  globalThis[Symbol.for(key)]={launch:async options=>{
    browser=await actual.chromium.launch(options);const version=browser.version();trace.browserVersion=/^\d+(?:\.\d+){1,4}$/.test(version)?version:'other';
    const newContext=browser.newContext.bind(browser),closeBrowser=browser.close.bind(browser),contexts=[];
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
      context.route=(pattern,handler)=>install(pattern,route=>{
        // Synchronous observation only. The original observer chooses whether
        // to continue or abort, using its unchanged counters and allowlist.
        const recorded=recordRequest(route.request());
        const observedRoute=new Proxy(route,{get(target,property){
        if(property==='continue')return async options=>{
          need(options===undefined,'route_override');const request=route.request(),url=new URL(request.url());
          need(url.origin===ORIGIN&&['GET','HEAD'].includes(request.method()),'route_origin');
          recorded.admit();
          const resolved=await fulfillGreenLocalBrowserRoute({route,origin});trace.canonicalRedirectsResolved+=resolved.redirects;
          recorded.respond(resolved.status);
          trace.continued++;if(request.isNavigationRequest())trace.documents++;else if(url.pathname.startsWith('/api/'))trace.apis++;else trace.assets++;
        };
        if(property==='abort')return (...args)=>{recorded.abort();return route.abort(...args);};
        const value=Reflect.get(target,property);return typeof value==='function'?value.bind(target):value;
      }});
      return lifetime.run(observedRoute,()=>handler(observedRoute)).catch(async error=>{
        if(trace.transportFailure===null){trace.transportDiagnostic=greenBrowserTransportDiagnostic(error);trace.transportFailure=trace.transportDiagnostic.errorCode;}
        await observedRoute.abort('blockedbyclient').catch(()=>{});
      });});
      context.newPage=async()=>{
        trace.pages++;const page=await newPage();const resize=page.setViewportSize.bind(page),go=page.goto.bind(page),back=page.goBack.bind(page);
        page.on('framenavigated',frame=>{if(frame===page.mainFrame()){
          if(navigation.length<128)navigation.push({at:Date.now()-navStarted,...observedUrl(frame.url())});else trace.navigationOmitted++;
        }});
        page.setViewportSize=async size=>{await resize(size);trace.resizes.push(size);};
        page.goto=async(url,options)=>{const parsed=new URL(url);trace.goto.push({path:parsed.pathname,width:page.viewportSize().width});trace.activeNavigation='goto_'+trace.goto.length;return go(url,options);};
        page.goBack=async options=>{const before=observedUrl(page.url()),at=Date.now()-navStarted;trace.activeNavigation='back_'+(trace.backs+1);const result=await back(options);trace.backs++;trace.backResults.push({at,before,after:observedUrl(page.url()),finishedAt:Date.now()-navStarted,status:result?.status()??null});return result;};return page;
      };return context;
    };return browser;
  }};
  const oracle=path.join(working,'oracle-'+name+'.json');
  await fs.writeFile(oracle,JSON.stringify({runtimeSha:report.runtimeSha,generationManifestSha256:'b'.repeat(64)})+'\n',{flag:'wx',mode:0o600});
  const observerPath=path.join(outputRoot,name+'-observer.json');
  try{
    const result=await runGreenLocalLive({environment:{EXPECTED_RELEASE_SHA:report.runtimeSha,VERIFICATION_NONCE:'1'.repeat(32),
      GREEN_GENERATION_ID:target.generationId,GREEN_MANIFEST_SHA256:target.manifestSha256,ORACLE_PATH:oracle,
      OUTPUT:observerPath,PLAYWRIGHT_MODULE:pathToFileURL(shim).href,CHROME_BIN:environmentChrome()},
      fetcher:async(url,options)=>{const parsed=new URL(url);need(parsed.origin===ORIGIN&&options.method==='GET','api_origin');
        return fetch(new URL(parsed.pathname+parsed.search,origin),options);}});
    need(trace.transportFailure===null,'transport');assert.equal(result.passed,true);assert.equal(result.emptyComplete,name==='empty');
    assert.equal(trace.contexts,1);assert.equal(trace.pages,1);assert.equal(trace.backs,2);assert.equal(trace.webSocketFences,1);
    assert.deepEqual(trace.initialViewport,{width:390,height:1000});assert.deepEqual(trace.resizes,[{width:1440,height:1000}]);
    // Actual hydrated card links or year controls preserve one document.
    // Both viewports still traverse Back exactly once.
    assert.equal(trace.goto.length,1);
    assert.equal(trace.documents,1,'hydrated controls, links and Back preserve the document');
    assert.equal(result.emptyFilterChanges,name==='empty'?2:0);assert.equal(result.emptyFilterHttpFailures,0);
    if(name==='empty')need(result.emptyFilterHttpResponses>=1,'empty_filter_http_evidence');
    assert.deepEqual(trace.goto.map(row=>row.width),[390]);
    assert.equal(result.detailClickAttempts,name==='empty'?0:2);
    assert.equal(result.detailNavigation,name==='empty'?'not_applicable_complete_empty':'catalog_link');
    assert.equal(result.detailHttpFailures,0);
    need(name==='empty'?result.detailHttpResponses===0:result.detailHttpResponses>=1,'detail_http_evidence');
    need(result.siteRequests<=256&&result.apiRequests<=32&&result.elapsedMs<=240000,'observer_bounds');
    return {name,passed:true,emptyComplete:result.emptyComplete,detailCase:result.detailCase,siteRequests:result.siteRequests,
      apiRequests:result.apiRequests,elapsedMs:result.elapsedMs,emptyFilterChanges:result.emptyFilterChanges,
      emptyFilterHttpResponses:result.emptyFilterHttpResponses,emptyFilterHttpFailures:result.emptyFilterHttpFailures,trace};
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
  stage('prerequisites');await prerequisites();
  stage('copy_exact_runtime');const runtime=await copyRuntime();
  stage('production_build');await buildProduction(runtime);
  stage('production_standalone_layout');await standaloneLayout(runtime);
  stage('loopback_public_object_store');objectStore=await createGreenProductionObjectStore({dataRoot:path.join(runtime,'apps/web/.next/standalone/data')});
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
    stage(name+'_next_start');const origin=await startServer(runtime,fixture.root);
    try{
      stage(name+'_warm_production_routes');await prewarm(origin,target,name);objectStore.assertClean();await objectStore.assertUnchanged();
      stage(name+'_observe');report.cases.push(await observe(origin,target,name));
      objectStore.assertClean();await objectStore.assertUnchanged();
      assert.deepEqual(await Promise.all(sourceFiles.map(async file=>hash(await fs.readFile(file)))),before);
    }finally{await stop(server);await fs.writeFile(path.join(outputRoot,name+'-server.log'),serverOutput,{flag:'wx',mode:0o600});server=null;}
  }
  objectStore.assertClean();await objectStore.assertUnchanged();git(['diff','--quiet','HEAD','--']);report.passed=true;stage('complete');
}catch(error){
  const message=String(error?.message||'');
  report.errorCode=/^green_[a-z_]+$/.test(message)?message:'green_live_browser_operation_failed';
  if(process.argv[3])await fs.writeFile(path.join(outputRoot,'failure.log'),String(error?.stack||error).slice(0,32768),{flag:'wx',mode:0o600});
  process.exitCode=1;
}
finally{
  clearTimeout(totalTimer);await browser?.close().catch(()=>{});for(const child of children)await stop(child);
  if(objectStore){await objectStore.close();report.objectStore=objectStore.snapshot();}
  await reader?.resetLocalGreenReaderForTests();for(const cleanup of cleanups.reverse())await cleanup();
  if(working)await fs.rm(working,{recursive:true,force:true});
  report.finishedAt=new Date().toISOString();
  if(process.argv[3])await fs.writeFile(path.join(outputRoot,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(report));
}
