import {isJapanSharedLinksFamilyProfile,galleryJapanSharedLinksExactSourceProof as japanSharedLinksFamilyExactSourceProof} from './georgia-gallery-code-scope.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync,readFileSync} from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const PUBLIC_ORIGIN='https://avtocena.com';
const BASELINE_BLOB='31aeb8330355ba77549d0437bf1887ec06a03be3';
const SHA=raw=>createHash('sha256').update(raw).digest('hex');
const blob=raw=>createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
const plain=error=>typeof error?.message==='string'&&/^[a-z_]+$/.test(error.message)?error.message:'fixture_failed';
const stateKey=Symbol.for('avtocena.japan.shared.links.pressure');

async function prepareNativeFixture(runtime,temporary){
 const require=createRequire(path.join(runtime,'package.json'));
 const {build}=require('esbuild'),postcss=require('postcss'),tailwindcss=require('tailwindcss'),autoprefixer=require('autoprefixer');
 const source=path.join(ROOT,'tests/helpers/japan-shared-links-live-runtime-fixture.tsx');
 const next={name:'controlled-native-next',setup(builder){
  builder.onResolve({filter:/^next\/(navigation|link|image)$/},args=>({path:args.path,namespace:'pressure-next'}));
  builder.onLoad({filter:/.*/,namespace:'pressure-next'},args=>({loader:'js',resolveDir:runtime,contents:args.path.endsWith('navigation')
   ?`const router={push(href){location.assign(href)},replace(href){location.replace(href)},prefetch(){}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?null:location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
   :args.path.endsWith('image')?`import React from 'react';export default function Image({fill,priority,unoptimized,loader,...props}){return React.createElement('img',props)}`
   :`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
 }};
 const common={bundle:true,jsx:'automatic',absWorkingDir:runtime,tsconfig:path.join(runtime,'apps/web/tsconfig.json'),
  // Next supplies the client process.env shim. Keep fixture configuration empty
  // and deterministic; never inject the executor's environment into a bundle.
  nodePaths:[path.join(runtime,'node_modules')],define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[next],logLevel:'silent'};
 await build({...common,entryPoints:[source],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
 await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {JapanLiveRuntimeFixture,payloadFor,resultFor,canonical} from ${JSON.stringify(source)};export {payloadFor,resultFor,canonical};export const render=payload=>renderToString(React.createElement(JapanLiveRuntimeFixture,payload));`,resolveDir:runtime,loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
 const native=require(path.join(temporary,'server.cjs'));
 const read=file=>readFileSync(path.join(runtime,file),'utf8');
 const layouts=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:read(file)}));
 const imports=layouts.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(runtime,path.dirname(file),match[1])));
 const inlineStyle=text=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicVisualFixes) = `([\s\S]*?)`;/g)].map(match=>match[1]);
 const headerStyles=[...read('apps/web/components/layout/PublicHeader.tsx').matchAll(/<style jsx global>\{`([\s\S]*?)`\}<\/style>/g)].map(match=>match[1]);
 assert.equal(headerStyles.length,1,'fixture_actual_header_styles');
 const inline=[...inlineStyle(layouts[0].text),...headerStyles,...inlineStyle(read('apps/web/app/(public)/template.tsx')),...inlineStyle(layouts[1].text)].join('\n');
 const content=[path.join(runtime,'apps/web/components/catalog/**/*.{ts,tsx}'),path.join(runtime,'apps/web/components/ui/PublicSheet.tsx'),path.join(runtime,'apps/web/components/home/CitySelector.tsx'),source];
 const css=await postcss([tailwindcss({content}),autoprefixer]).process(imports.map(file=>readFileSync(file,'utf8')).join('\n')+'\n'+inline,{from:path.join(runtime,'apps/web/app/globals.css')});
 await fs.writeFile(path.join(temporary,'app.css'),css.css);
 return native;
}

function createHandler(native,temporary,configuration,runtimeSha){
 const assets=new Map(['fixture.js','fixture.css','app.css'].map(name=>[name,readFileSync(path.join(temporary,name))]));
 return (request,response)=>{
  const url=new URL(request.url,PUBLIC_ORIGIN),stats=configuration.stats;
  stats.loopbackRequests++;if(request.socket.encrypted)stats.browserLoopbackRequests++;else stats.directApiRequests++;
  response.setHeader('Cache-Control','no-store');
  if(!['GET','HEAD'].includes(request.method)){
   stats.rejectedMethods++;response.statusCode=403;return response.end();
  }
  if(url.pathname==='/__transport/legacy'){
   stats.redirects++;response.statusCode=308;response.setHeader('Location','/__transport/canonical');return response.end();
  }
  if(['/__transport/start','/__transport/canonical'].includes(url.pathname)){
   stats.documents++;response.setHeader('Content-Type','text/html; charset=utf-8');return response.end('<!doctype html><html><head><title>Loopback transport</title></head><body><p>Local transport probe</p></body></html>');
  }
  const json=value=>{response.setHeader('Content-Type','application/json');response.end(JSON.stringify(value));};
  if(url.pathname==='/api/health')return json({ok:true,releaseSha:runtimeSha,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});
  if(url.pathname==='/api/catalog/search')return json(url.searchParams.get('countOnly')==='1'
   ?{ok:true,total:null,countIncomplete:true,countSummary:null}:native.resultFor(url.href));
  if(url.pathname==='/api/catalog/source-chassis')return json({version:1,codes:['RP6','RP7'],observedAt:new Date().toISOString(),stale:false,complete:true});
  if(['/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors','/api/catalog/source-models'].includes(url.pathname))
   return json({ok:true,counts:{Honda:48},modelCounts:{'STEP WAGON':48},models:[{make:'Honda',model:'STEP WAGON',total:48}],items:[],colors:[]});
  if(url.pathname==='/favicon.ico'){response.statusCode=204;return response.end();}
  if(url.pathname.startsWith('/_pressure/')){
   const name=path.basename(url.pathname),extension=path.extname(name),number=Number(name.split('.')[0]);
   if(!Number.isInteger(number)||number<0||number>=configuration.assetCount||!['.js','.css'].includes(extension)){response.statusCode=404;return response.end();}
   stats.pressureAssetRequests++;stats.distinctPressureAssets.add(url.pathname);
   response.setHeader('Cache-Control','public, max-age=31536000, immutable');
   response.setHeader('Content-Type',extension==='.js'?'application/javascript':'text/css');
   return response.end(extension==='.js'?'window.__pressureScripts=(window.__pressureScripts||0)+1;':`:root{--pressure-${number}:${number}}`);
  }
  if(assets.has(url.pathname.slice(1))){
   stats.nativeAssetRequests++;response.setHeader('Cache-Control','public, max-age=31536000, immutable');
   response.setHeader('Content-Type',url.pathname.endsWith('.js')?'application/javascript':'text/css');return response.end(assets.get(url.pathname.slice(1)));
  }
  if(!url.pathname.startsWith('/cars')){stats.unexpectedPaths++;response.statusCode=404;return response.end();}
  const original=url.pathname+url.search,canonical=native.canonical(original);
  if(canonical!==original){stats.redirects++;response.statusCode=308;response.setHeader('Location',canonical);return response.end();}
  stats.documents++;
  const payload=native.payloadFor(url.href),markup=native.render(payload).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,
   (_all,open,css,close)=>open+css.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
  const pressure=Array.from({length:configuration.assetCount},(_,i)=>i%2?`<script defer src="/_pressure/${i}.js"></script>`:`<link rel="stylesheet" href="/_pressure/${i}.css">`).join('');
  response.setHeader('Content-Type','text/html; charset=utf-8');
  response.end(`<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>document.documentElement.dataset.theme=localStorage.getItem('avtocena_theme')==='dark'?'dark':'light'</script><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css">${pressure}</head><body><div id="root">${markup}</div><script>window.__japanPressurePayload=${JSON.stringify(payload).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`);
 };
}

function counters(){return {browserRequests:0,forwarded:0,denied:0,pressureDenied:0,nativeDenied:0,unhandledRequests:0,networkViolations:0,transportFailures:0,loopbackRequests:0,
 browserLoopbackRequests:0,directApiRequests:0,proxyConnections:0,proxyDeniedConnections:0,proxyDeniedPlainRequests:0,
 rejectedMethods:0,
 pressureAssetRequests:0,nativeAssetRequests:0,distinctPressureAssets:new Set(),documents:0,redirects:0,unexpectedPaths:0,
 requestTypes:{},forwardedTypes:{},deniedTypes:{}};}

async function loopbackJson(input,options,origin){
 const original=new URL(input);assert.equal(original.origin,PUBLIC_ORIGIN,'fixture_api_origin');assert.equal(options.method,'GET','fixture_api_method');
 const target=new URL(original.pathname+original.search,origin);assert.equal(target.hostname,'127.0.0.1','fixture_api_loopback');
 return new Promise((resolve,reject)=>{
  const request=http.request(target,{method:'GET',signal:options.signal},response=>{
   const chunks=[];let bytes=0;response.on('data',chunk=>{
    bytes+=chunk.length;if(bytes>4*1024**2){response.destroy(Error('fixture_api_response_limit'));return;}chunks.push(chunk);
   });
   response.on('error',reject);response.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:response.statusCode,headers:response.headers})));
  });
  request.on('error',reject);request.end();
 });
}

// CONNECT hands the raw socket to this fixture after removing Node's HTTP
// error listener. Only this deliberately rejected local tunnel may finish
// with ECONNRESET; other failures remain owned by the fixture result.
export function endRejectedJapanSharedLinksConnect(client,onUnexpected){
 client.on('error',error=>{
  if(error?.code==='ECONNRESET'&&client.writableEnded){client.destroy();return;}
  onUnexpected(error);client.destroy();
 });
 client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
}

// The probe has already received its status. Own errors until close, so an
// unexpected failure cannot disappear behind an already resolved promise.
export function closeJapanSharedLinksProbeSocket(socket){
 return new Promise((resolve,reject)=>{
  socket.on('error',error=>{if(!(error?.code==='ECONNRESET'&&socket.destroyed))reject(error);});
  socket.once('close',resolve);socket.destroy();
 });
}

// Server.close can precede socket close, and does not own outbound CONNECT
// peers. Register every close listener before any teardown, including sockets
// already marked destroyed whose close/error events have not been emitted.
export async function drainJapanSharedLinksSockets(sockets,servers){
 const owned=[...sockets],closed=owned.map(socket=>new Promise(resolve=>socket.once('close',resolve)));
 const stopped=servers.map(server=>new Promise(resolve=>server.close(resolve)));
 for(const socket of owned)socket.destroy();
 await Promise.all([...closed,...stopped]);
}

// Called only after every owned socket and server has closed. Keep unexpected
// late failures outside scenario counters and write a failed report before
// rejecting; an existing scenario failure retains priority.
export async function finalizeJapanSharedLinksSocketOutcome({report,configuration,primaryFailure,write}){
 const socketFailure=configuration?.socketFailure;
 if(socketFailure){report.passed=false;report.failure??=plain(socketFailure);}
 await write();
 if(socketFailure&&!primaryFailure)throw socketFailure;
}

async function startLoopbackServers(native,temporary,configuration,sockets,runtimeSha){
 const key=path.join(temporary,'loopback.key'),cert=path.join(temporary,'loopback.crt');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=avtocena.com',
  '-addext','subjectAltName=DNS:avtocena.com','-keyout',key,'-out',cert],{stdio:'ignore',timeout:15000});
 const handler=createHandler(native,temporary,configuration,runtimeSha),plainServer=http.createServer(handler);
 const tlsServer=https.createServer({key:await fs.readFile(key),cert:await fs.readFile(cert)},handler);
 const proxy=http.createServer((_request,response)=>{configuration.stats.proxyDeniedPlainRequests++;response.writeHead(403);response.end();});
 const servers=[plainServer,tlsServer,proxy];
 for(const server of servers)server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
 await new Promise(resolve=>plainServer.listen(0,'127.0.0.1',resolve));
 await new Promise(resolve=>tlsServer.listen(0,'127.0.0.1',resolve));
 proxy.on('connect',(request,client,head)=>{
  if(request.url!=='avtocena.com:443'){
   configuration.stats.proxyDeniedConnections++;
   endRejectedJapanSharedLinksConnect(client,error=>{configuration.socketFailure??=error;});return;
  }
  configuration.stats.proxyConnections++;
  // The remote name is never resolved or contacted: every tunnel has this
  // literal loopback endpoint, including redirects that bypass Playwright.
  const upstream=net.connect(tlsServer.address().port,'127.0.0.1',()=>{
   client.write('HTTP/1.1 200 Connection Established\r\n\r\n');if(head.length)upstream.write(head);
   client.pipe(upstream);upstream.pipe(client);
  });
  sockets.add(upstream);upstream.on('close',()=>sockets.delete(upstream));
  upstream.on('error',()=>client.destroy());client.on('error',()=>upstream.destroy());client.on('close',()=>upstream.destroy());
 });
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
 configuration.origin='http://127.0.0.1:'+plainServer.address().port;
 configuration.proxyOrigin='http://127.0.0.1:'+proxy.address().port;
 return servers;
}

async function transportPreflight(real,transport,configuration,chrome){
 const browser=await transport.controlledPlaywright(real,configuration).chromium.launch({headless:true,executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const context=await browser.newContext({serviceWorkers:'block'});await context.route('**/*',route=>route.continue());
  const page=await context.newPage();page.setDefaultNavigationTimeout(10000);
  const first=PUBLIC_ORIGIN+'/__transport/start?page=1';
  assert.equal((await page.goto(first,{waitUntil:'domcontentloaded'})).status(),200,'fixture_transport_start');
  assert.equal((await page.goto(PUBLIC_ORIGIN+'/__transport/legacy',{waitUntil:'domcontentloaded'})).status(),200,'fixture_transport_redirect');
  assert.equal(page.url(),PUBLIC_ORIGIN+'/__transport/canonical','fixture_transport_real_redirect_url');
  await page.goBack({waitUntil:'domcontentloaded'});assert.equal(page.url(),first,'fixture_transport_real_back');
  assert.deepEqual(configuration.pageErrors,[],'fixture_transport_page_errors');await context.close();
 }finally{await browser.close();}
 const probe=(origin,method,requestPath)=>new Promise((resolve,reject)=>{
  const request=http.request(origin,{method,path:requestPath,timeout:5000},response=>{response.resume();resolve(response.statusCode);});
  request.on('connect',(response,socket)=>{closeJapanSharedLinksProbeSocket(socket).then(()=>resolve(response.statusCode),reject);});
  request.on('timeout',()=>request.destroy(Error('fixture_probe_timeout')));request.on('error',reject);request.end();
 });
 assert.equal(await probe(configuration.proxyOrigin,'CONNECT','not-approved.invalid:443'),403,'fixture_proxy_rejects_other_authority');
 assert.equal(await probe(configuration.origin,'POST','/__transport/start'),403,'fixture_http_rejects_mutation');
 assert.ok(configuration.stats.redirects>=1);assert.ok(configuration.stats.browserLoopbackRequests>=3);
 return {passed:true,realRedirectPassed:true,realBackPassed:true,otherAuthorityRejected:true,postRejected:true,
  browserLoopbackRequests:configuration.stats.browserLoopbackRequests,proxyDeniedConnections:configuration.stats.proxyDeniedConnections};
}

export async function runJapanSharedLinksLiveRuntimeFixture({environment=process.env}={}){
 const startedAt=new Date().toISOString(),runtime=await fs.realpath(environment.PHOTO_RUNTIME_ROOT||'');
 const plan=JSON.parse(await fs.readFile(path.join(ROOT,'.github/operations/catalog-next/china-code-serving-plan.json')));
 assert.ok(isJapanSharedLinksFamilyProfile(plan),'fixture_exact_profile');
 const {runtimeSha:RUNTIME,runtimeTree:TREE}=japanSharedLinksFamilyExactSourceProof(plan);
 const git=(...args)=>execFileSync('git',['-C',runtime,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assert.equal(git('rev-parse','HEAD'),RUNTIME,'fixture_runtime_sha');assert.equal(git('rev-parse','HEAD^{tree}'),TREE,'fixture_runtime_tree');
 assert.equal(git('status','--porcelain','--untracked-files=no'),'','fixture_runtime_clean');
 assert.ok(environment.CHROME_BIN&&existsSync(environment.CHROME_BIN),'fixture_chromium_required');
 assert.ok(environment.PLAYWRIGHT_MODULE,'fixture_playwright_required');
 const playwrightModule=path.isAbsolute(environment.PLAYWRIGHT_MODULE)?pathToFileURL(environment.PLAYWRIGHT_MODULE).href:environment.PLAYWRIGHT_MODULE;
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'japan-live-pressure-'));
 const report={version:1,kind:'japan-shared-links-live-runtime-pressure-v1',mode:'controlled-native-components-loopback',runtimeSha:RUNTIME,runtimeTree:TREE,
  baselineSourceBlob:BASELINE_BLOB,startedAt,passed:false,externalRequests:0,productionMutations:0,scenarios:[]};
 let servers=[],configuration,primaryFailure;const sockets=new Set();
 try{
  const baselineRaw=await fs.readFile(path.join(ROOT,'tests/helpers/japan-shared-links-live-runtime-baseline.mjs'));
  assert.equal(blob(baselineRaw),BASELINE_BLOB,'fixture_exact_baseline_blob');
  report.baselineSourceSha256=SHA(baselineRaw);
  const currentPath=path.join(ROOT,'scripts/catalog-next/japan-shared-links-live.mjs'),currentRaw=await fs.readFile(currentPath);
  report.observerSourceBlob=blob(currentRaw);report.observerSourceSha256=SHA(currentRaw);
  await fs.writeFile(path.join(temporary,'baseline.mjs'),baselineRaw);
  await fs.writeFile(path.join(temporary,'japan-shared-links-code-browser.mjs'),`export * from ${JSON.stringify(pathToFileURL(path.join(ROOT,'scripts/catalog-next/japan-shared-links-code-browser.mjs')).href)};\n`);
  const shim=path.join(temporary,'playwright.mjs');
  const transport=pathToFileURL(path.join(ROOT,'tests/helpers/japan-shared-links-live-runtime-transport.mjs')).href;
  await fs.writeFile(shim,`import * as real from ${JSON.stringify(playwrightModule)};import {controlledPlaywright} from ${JSON.stringify(transport)};export const {chromium}=controlledPlaywright(real,globalThis[Symbol.for('avtocena.japan.shared.links.pressure')]);\n`);
  const oracle=path.join(temporary,'oracle.json');
  await fs.writeFile(oracle,JSON.stringify({runtimeSha:RUNTIME,generationManifestSha256:'2'.repeat(64)}));
  configuration={assetCount:52,stats:counters(),pageErrors:[],origin:null,proxyOrigin:null};
  const native=await prepareNativeFixture(runtime,temporary);
  servers=await startLoopbackServers(native,temporary,configuration,sockets,RUNTIME);
  report.loopbackProxyRequired=true;report.directDnsBlocked=true;
  globalThis[stateKey]=configuration;
  report.transportPreflight=await transportPreflight(await import(playwrightModule),await import(transport),configuration,environment.CHROME_BIN);
  if(configuration.socketFailure)throw configuration.socketFailure;
  const before=await import(pathToFileURL(path.join(temporary,'baseline.mjs')).href),after=await import(pathToFileURL(currentPath).href);
  for(const scenario of [{name:'baseline_exhausts_existing_budget',runner:before,assetCount:52,expected:false},
   {name:'paired_viewports_preserve_all_checks',runner:after,assetCount:52,expected:true},
   {name:'overload_fails_with_explicit_budget',runner:after,assetCount:90,expected:false}]){
   configuration.assetCount=scenario.assetCount;configuration.stats=counters();configuration.pageErrors=[];
   const output=path.join(temporary,scenario.name+'.json');let thrown;
   try{await scenario.runner.runJapanSharedLinksLive({environment:{...environment,EXPECTED_RELEASE_SHA:RUNTIME,VERIFICATION_NONCE:'1'.repeat(32),ORACLE_PATH:oracle,OUTPUT:output,PLAYWRIGHT_MODULE:shim},
    fetcher:(input,options)=>loopbackJson(input,options,configuration.origin)});}catch(error){thrown=error;}
   const actual=JSON.parse(await fs.readFile(output,'utf8')),stats={...configuration.stats,distinctPressureAssets:configuration.stats.distinctPressureAssets.size};
   const evidence={name:scenario.name,passed:false,observerPassed:actual.passed,assetsPerDocument:scenario.assetCount+3,
    apiRequests:actual.apiRequests,siteRequests:actual.siteRequests,elapsedMs:actual.elapsedMs,
    observations:actual.browserObservations.map(({label,width,rows,displayValue})=>({label,width,rows,...(displayValue?{displayValue}:{})})),
    lightThemePassed:actual.lightThemePassed,backNavigationPassed:actual.backNavigationPassed,
    failureDiagnostic:actual.failureDiagnostic??null,transport:stats,pageErrorCount:configuration.pageErrors.length};
   report.scenarios.push(evidence);
   if(configuration.socketFailure)throw configuration.socketFailure;
   if(environment.JAPAN_LIVE_PRESSURE_DEBUG==='1'&&actual.siteRequests<320&&!actual.passed)
    console.error({scenario:scenario.name,pageErrors:configuration.pageErrors,observerError:thrown?.message});
   assert.equal(stats.unhandledRequests,0,'fixture_all_transport_intercepted');assert.equal(stats.unexpectedPaths,0,'fixture_expected_routes');
   assert.equal(stats.networkViolations,0,'fixture_loopback_only');
   assert.equal(stats.rejectedMethods,0,'fixture_no_mutation_attempt');
   assert.equal(actual.passed,scenario.expected,scenario.name);
   assert.equal(actual.productionMutations,0);assert.equal(actual.directSupplierApiRequests,0);assert.equal(actual.unexpectedRequests,0);
   assert.ok(stats.pressureAssetRequests>scenario.assetCount,'fixture_repeated_real_asset_requests');
   if(scenario.expected){
    assert.equal(thrown,undefined);assert.equal(actual.browserObservations.length,10,'fixture_ten_real_observations');
    assert.equal(actual.multiChassis.browserObservations.length,2,'fixture_both_multi_chassis_observations');
    for(const width of [390,1280])assert.deepEqual(actual.browserObservations.filter(row=>row.width===width).map(row=>row.label),['explicit_first_page','legacy','back','canonical','multi_chassis']);
    assert.ok(actual.siteRequests<320);assert.ok(actual.apiRequests<=40);assert.ok(actual.elapsedMs<=180000);
    assert.equal(actual.lightThemePassed,true);assert.equal(actual.backNavigationPassed,true);assert.equal(actual.readOnlyBrowserFence,true);
    assert.deepEqual(configuration.pageErrors,[],'fixture_unfiltered_page_errors');assert.equal(stats.pressureDenied+stats.nativeDenied,0,'fixture_no_asset_budget_abort');
    assert.equal(stats.transportFailures,0,'fixture_transport_complete');
   }else{
    assert.ok(thrown);assert.equal(actual.siteRequests,320,'fixture_unchanged_cap_reproduced');assert.ok(stats.pressureDenied+stats.nativeDenied>0,'fixture_real_asset_budget_abort');
    assert.ok(actual.browserObservations.length<10,'fixture_did_not_claim_full_observation');
    if(scenario.name==='baseline_exhausts_existing_budget')assert.ok(actual.browserObservations.filter(row=>row.width===390).length===5,'fixture_baseline_mobile_completed');
    else assert.equal(actual.failureDiagnostic?.errorCode,'japan_shared_links_live_budget','fixture_explicit_budget_failure');
   }
   evidence.passed=true;
   console.log(JSON.stringify({kind:report.kind,scenario:scenario.name,passed:true,siteRequests:actual.siteRequests,observations:actual.browserObservations.length}));
  }
  report.passed=true;return report;
 }catch(error){primaryFailure=error;report.passed=false;report.failure=plain(error);throw error;}
 finally{
  await drainJapanSharedLinksSockets(sockets,servers);delete globalThis[stateKey];
  await fs.rm(temporary,{recursive:true,force:true});report.finishedAt=new Date().toISOString();
  await finalizeJapanSharedLinksSocketOutcome({report,configuration,primaryFailure,write:async()=>{
   const output=environment.JAPAN_LIVE_PRESSURE_REPORT;
   if(output){await fs.mkdir(path.dirname(path.resolve(output)),{recursive:true});await fs.writeFile(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});}
  }});
 }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify({kind:'japan-shared-links-live-runtime-pressure-v1',phase:'start'}));
 try{const report=await runJapanSharedLinksLiveRuntimeFixture();console.log(JSON.stringify({kind:report.kind,passed:report.passed,scenarios:report.scenarios.length}));}
 catch(error){console.error(error);process.exitCode=1;}
}
