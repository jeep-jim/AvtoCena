import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {runJapanDriveLive,japanDriveApiUrl} from '../scripts/catalog-next/japan-drive-live.mjs';
import {JAPAN_NATIONAL_RUNTIME as runtimeSha} from '../scripts/catalog-next/japan-lifecycle-scope.mjs';

// Real loopback HTTP streaming and Chromium, with the actual verifier entry.
// Only the browser destination and deadlines are adapted. Its own URL check
// deliberately stops the visible-card case before any live acceptance. The
// source APIs below are fixed synthetic fixtures, never production evidence.
const playwrightPath=process.env.PLAYWRIGHT_MODULE||createRequire(import.meta.url).resolve('playwright');
const {chromium}=await import(pathToFileURL(playwrightPath).href);
const directory=await fs.mkdtemp(path.join(os.tmpdir(),'japan-drive-streaming-'));
const held=new Set(),requests=[];
const stamp=new Date().toISOString();
const receipt={version:1,requestId:'11111111-1111-4111-8111-111111111111',queryHash:'d'.repeat(64),table:'stats',kind:'list',
 page:1,pageSize:48,startedAt:stamp,finishedAt:stamp,stage:'storage',supplierAttempted:false,outcome:'fresh'};
const refusal={version:1,page:1,afterSha256:createHash('sha256').update('').digest('hex'),
 receipts:[{...receipt,stage:'cooldown',outcome:'stale',reason:'visitor_restricted'}],omitted:0};
const cards=Array.from({length:24},(_,i)=>`<article class="ac-catalog-card" style="width:180px;height:80px"><a href="/cars/offer/ajes-stats-${i}">Synthetic ${i}</a></article>`).join('');
const server=createServer((request,response)=>{
 requests.push(request.url);
 const mode=request.url.slice(1);
 if(!['visible','refusal','empty','baseline'].includes(mode)){response.writeHead(404);response.end();return;}
 response.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
 response.write(`<!doctype html><html><head><meta charset="utf-8"></head><body><main class="ac-ajes-catalog"${mode==='refusal'?` data-japan-source-receipts='${JSON.stringify(refusal)}'`:''}><div data-catalog-loaded-count="${mode==='visible'||mode==='baseline'?24:0}">${mode==='visible'||mode==='baseline'?cards:''}</div></main>`);
 held.add(response);response.on('close',()=>held.delete(response));
 // Keep the unrelated trailing HTML stream open until browser disposal.
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext();let externalRequests=0;
 await context.route('**/*',route=>{
  if(new URL(route.request().url()).origin===origin)return route.continue();
  externalRequests++;return route.abort('blockedbyclient');
 });
 const page=await context.newPage();
 await assert.rejects(page.goto(origin+'/baseline',{waitUntil:'domcontentloaded',timeout:1500}),error=>error.name==='TimeoutError');
 assert.equal(await page.locator('article.ac-catalog-card').count(),24);
 assert.equal(await page.evaluate(()=>document.readyState),'loading');
 assert.equal(externalRequests,0);
 await browser.close();browser=null;

 const cases=[];
 for(const mode of ['visible','refusal','empty']){
  const modulePath=path.join(directory,mode+'-browser.mjs'),output=path.join(directory,mode+'.json');
  const fixtureUrl=origin+'/'+mode;
  // The adapter cannot contact the live site. The production entry still
  // executes its real goto, card predicate, SSR refusal and report handling.
  await fs.writeFile(modulePath,`
import {chromium as real} from ${JSON.stringify(pathToFileURL(playwrightPath).href)};
export const observations={externalRequests:0,localRequests:0,gotos:[],readyStates:[]};
const fixtureUrl=${JSON.stringify(fixtureUrl)},origin=${JSON.stringify(origin)};
const wrap=(target,overrides)=>new Proxy(target,{get(object,key){const value=overrides[key]??Reflect.get(object,key,object);return typeof value==='function'?value.bind(object):value;}});
export const chromium={async launch(options){
 const browser=await real.launch(options);
 return wrap(browser,{async newContext(options){
  const context=await browser.newContext(options);
  await context.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){observations.externalRequests++;return route.abort('blockedbyclient');}observations.localRequests++;return route.continue();});
  return wrap(context,{async route(pattern){if(pattern!=='**/*')throw Error('unexpected_fixture_route');},async newPage(){
   const page=await context.newPage();
   return wrap(page,{async goto(url,options){observations.gotos.push(options.waitUntil);return page.goto(fixtureUrl,{...options,timeout:1500});},
    async waitForFunction(predicate,arg,options){const result=await page.waitForFunction(predicate,arg,{...options,timeout:1500});observations.readyStates.push(await page.evaluate(()=>document.readyState));return result;}});
  }});
 }});
}};
`);
  const oracle=path.join(directory,mode+'-oracle.json');
  await fs.writeFile(oracle,JSON.stringify({runtimeSha,generationManifestSha256:'b'.repeat(64)}));
  const calls=[];
  const warm={ok:true,page:1,pageSize:24,total:98,countSummary:{total:98,observedAt:stamp,stale:false,upperBound:false},
   items:Array.from({length:24},(_,i)=>({id:'ajes-stats-'+i,market:'japan',drive:'awd'})),sourceScopeComplete:true,
   hasMore:true,nextCursor:'synthetic-bound-cursor',reads:1,partial:false,stale:false,interrupted:false,scanLimited:false,sourceReceipts:[receipt]};
  await assert.rejects(runJapanDriveLive({environment:{EXPECTED_RELEASE_SHA:runtimeSha,VERIFICATION_NONCE:'a'.repeat(32),
   ORACLE_PATH:oracle,OUTPUT:output,PLAYWRIGHT_MODULE:modulePath,CHROME_BIN:process.env.CHROME_BIN},fetcher:async(url,options)=>{
    calls.push(url.href);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');
    const health='https://avtocena.com/api/health',list='https://avtocena.com'+japanDriveApiUrl('awd',runtimeSha);
    assert.ok(calls.length<=2&&(calls.length===1?url.href===health:url.href===list));
    return new Response(JSON.stringify(calls.length===1?{ok:true,releaseSha:runtimeSha,
     calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}:warm),{headers:{'content-type':'application/json'}});
   }}));
  const report=JSON.parse(await fs.readFile(output,'utf8'));
  const {observations}=await import(pathToFileURL(modulePath).href);
  const expectedCode=mode==='visible'?'japan_drive_live_owner_initial_url':mode==='refusal'?'japan_drive_live_visitor_restricted':'japan_drive_live_browser_timeout';
  cases.push({mode,passed:report.failureDiagnostic?.phase==='owner_unfiltered_cards'&&report.failureDiagnostic.errorCode===expectedCode
   &&report.passed===false&&report.ownerScenarioPassed===false&&calls.length===2&&observations.localRequests===1
   &&observations.externalRequests===0&&observations.gotos.join()==='commit'
   &&(mode==='empty'?observations.readyStates.length===0:observations.readyStates.join()==='loading'),
   phase:report.failureDiagnostic?.phase,errorCode:report.failureDiagnostic?.errorCode,
   readyStates:observations.readyStates,localRequests:observations.localRequests,externalRequests:observations.externalRequests});
 }
 const result={kind:'japan-drive-streaming-offline-regression',passed:cases.every(row=>row.passed),baseline:{cards:24,readyState:'loading',domContentLoaded:'TimeoutError'},
  cases,loopbackRequests:requests.length,externalRequests:0,supplierRequests:0,liveAcceptance:false};
 console.log(JSON.stringify(result));assert.equal(result.passed,true);
}finally{
 await browser?.close();
 for(const response of held)response.end('</body></html>');
 server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 await fs.rm(directory,{recursive:true,force:true});
}
