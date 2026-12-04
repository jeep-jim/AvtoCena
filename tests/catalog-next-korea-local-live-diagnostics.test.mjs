import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createKoreaLiveDiagnostics,koreaLiveErrorDiagnostic,koreaLiveDetailPathMatches,readKoreaLiveDomSnapshot,KOREA_LIVE_DIAGNOSTIC_LIMITS as limits}
  from '../scripts/catalog-next/korea-local-live-diagnostics.mjs';
import {runKoreaLocalLive} from '../scripts/catalog-next/korea-local-live.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const privateText='PRIVATE_RECORD https://commercial.invalid/secret?token=DO_NOT_EXPORT';
const snapshot=()=>({readyState:'complete',counts:Object.fromEntries(['triggers','panels','historyButtons','inspectionButtons','cookieNotices']
  .map(name=>[name,{total:1,visible:1,truncated:false}]))});

test('Korea detail navigation diagnostic recognizes only the selected ID and its one canonical slug',()=>{
  const base='/cars/offer/'+'a'.repeat(24),foreign='/cars/offer/'+'b'.repeat(24);
  for(const pathname of [base,base+'/kia-sportage-2026',base+'/a',base+'/'+'a'.repeat(160)])
    assert.equal(koreaLiveDetailPathMatches(pathname,base),true);
  for(const pathname of [foreign,foreign+'/kia-sportage-2026',base+'/',base+'/one/two',base+'/../other',
    base+'/one%2Ftwo',base+'/UPPER',base+'/trailing-',base+'/'+'a'.repeat(161)])
    assert.equal(koreaLiveDetailPathMatches(pathname,base),false);
});

test('Korea failure diagnostics preserve only fixed error categories and bounded digests',()=>{
  const error=new Error(privateText+'x'.repeat(10000));error.stack=privateText;error.name='TimeoutError';
  const value=koreaLiveErrorDiagnostic(error),raw=JSON.stringify(value);
  assert.equal(value.category,'timeout');assert.equal(value.code,null);assert.equal(value.messageTruncated,true);
  assert.equal(value.messageSha256,hash(error.message.slice(0,limits.messageChars)));
  assert(!raw.includes('PRIVATE_RECORD'));assert(!raw.includes('commercial.invalid'));assert(!raw.includes('DO_NOT_EXPORT'));
  assert.equal(koreaLiveErrorDiagnostic(new Error('korea_local_live_same_city_price')).code,'korea_local_live_same_city_price');
  assert.equal(koreaLiveErrorDiagnostic(new Error('korea_local_live_'+privateText)).code,null);
  assert.equal(koreaLiveErrorDiagnostic(new Error('strict mode violation: '+privateText)).category,'selector_not_unique');
  assert.equal(koreaLiveErrorDiagnostic(new Error('Minified React error #418; '+privateText)).reactCode,418);
  let reads=0;const hostile={get message(){reads++;throw Error(privateText);},get name(){reads++;throw Error(privateText);}};
  assert.equal(koreaLiveErrorDiagnostic(hostile).category,'unavailable');assert.equal(reads,0);
});

test('Korea failure diagnostics bound event samples and reject unapproved diagnostic fields',async()=>{
  const diagnostic=createKoreaLiveDiagnostics();diagnostic.phase('detail_trigger',390);
  diagnostic.navigation({status:503,originMatches:true,pathMatches:false,cityMatches:true,cutMatches:true,url:privateText});
  for(let index=0;index<20;index++)diagnostic.pageError(new Error(privateText));
  for(const name of ['external','method','image','api','other_market_search','budget',privateText])diagnostic.blocked(name);
  let evaluations=0;const value=await diagnostic.failure(new Error('korea_local_live_detail_url'),{
    deadline:Date.now()+10000,page:{evaluate:async()=>{evaluations++;return {...snapshot(),url:privateText,body:privateText,
      counts:{...snapshot().counts,triggers:{total:100000,visible:90000,truncated:true,record:privateText}}};}}});
  assert.equal(evaluations,1);assert.equal(value.phase,'detail_trigger');assert.equal(value.viewport,390);
  assert.equal(value.navigation.status,503);assert.equal(value.navigation.pathMatches,false);
  assert.equal(value.pageErrors.count,20);assert.equal(value.pageErrors.samples.length,8);assert.equal(value.pageErrors.omitted,12);
  assert.deepEqual(Object.values(value.blockedRequests),[1,1,1,1,1,1]);
  assert.deepEqual(value.snapshot.counts.triggers,{total:64,visible:64,truncated:true});
  assert(!JSON.stringify(value).includes(privateText));assert(Buffer.byteLength(JSON.stringify(value))<=limits.bytes);
  diagnostic.phase('detail_navigation',1440);
  const next=await diagnostic.failure(new Error('failure'),{deadline:Date.now()+1000});
  assert.deepEqual(next.navigation,{status:null,originMatches:null,pathMatches:null,cityMatches:null,cutMatches:null});
});

test('Korea failure DOM observation reads finite counts, without page text or request capability',()=>{
  let measured=0;const shown={getBoundingClientRect:()=>{measured++;return {width:10,height:20};}},hidden={getBoundingClientRect:()=>({width:0,height:0})};
  const lists={'[data-korea-report-trigger]':[shown,hidden], '[data-paid-korea-report-panel]':[],
    '[data-korea-report-section="history"] > button':[shown], '[data-korea-report-section="inspection"] > button':[hidden],
    '.ac-cookie-notice':Array.from({length:100},()=>shown)};
  const value=vm.runInNewContext('('+readKoreaLiveDomSnapshot.toString()+')()',{
    document:{readyState:'interactive',querySelectorAll:selector=>lists[selector],get body(){throw Error('must not read body text');}},
    getComputedStyle:()=>({display:'block',visibility:'visible'}),fetch:()=>{throw Error('no network');},
  });
  assert.deepEqual(JSON.parse(JSON.stringify(value.counts.triggers)),{total:2,visible:1,truncated:false});
  assert.deepEqual(JSON.parse(JSON.stringify(value.counts.cookieNotices)),{total:64,visible:64,truncated:true});
  assert.equal(measured,66);
});

test('Korea diagnostic snapshot uses the remaining original deadline and never retries',async()=>{
  const diagnostic=createKoreaLiveDiagnostics();let evaluations=0;
  const page={evaluate:()=>{evaluations++;return new Promise(()=>{});}};
  const skipped=await diagnostic.failure(new Error('failure'),{page,deadline:Date.now()-1});
  assert.deepEqual(skipped.snapshot,{status:'omitted',reason:'deadline'});assert.equal(evaluations,0);
  const started=Date.now(),value=await diagnostic.failure(new Error('failure'),{page,deadline:started+25});
  assert.equal(value.snapshot.status,'timed_out');assert.equal(evaluations,1);
  assert(Date.now()-started<1000,'a snapshot must not wait for the default 750ms when only 25ms remain');
});

test('Korea diagnostic snapshot has a fixed cap even with ample observer budget',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const diagnostic=createKoreaLiveDiagnostics();let evaluations=0,finished=false;
  const pending=diagnostic.failure(new Error('failure'),{deadline:Date.now()+10000,
    page:{evaluate:()=>{evaluations++;return new Promise(()=>{});}}}).then(value=>{finished=true;return value;});
  await Promise.resolve();t.mock.timers.tick(limits.snapshotMs-1);await Promise.resolve();
  assert.equal(finished,false);assert.equal(evaluations,1);
  t.mock.timers.tick(1);const value=await pending;
  assert.equal(value.snapshot.status,'timed_out');assert.equal(evaluations,1);
});

test('Korea diagnostic snapshot failures and hostile return values cannot leak or replace the original error',async()=>{
  const diagnostic=createKoreaLiveDiagnostics();const original=new Error('korea_local_live_same_city_price');
  const failed=await diagnostic.failure(original,{deadline:Date.now()+1000,page:{evaluate:async()=>{throw new Error(privateText);}}});
  assert.equal(failed.error.code,original.message);assert.equal(failed.snapshot.status,'failed');
  assert(!JSON.stringify(failed).includes(privateText));
  let reads=0;const value=await diagnostic.failure(original,{deadline:Date.now()+1000,page:{evaluate:async()=>({
    get readyState(){reads++;throw new Error(privateText);},get counts(){reads++;throw new Error(privateText);},raw:privateText,
  })}});
  assert.equal(reads,0);assert.equal(value.snapshot.status,'captured');assert.equal(value.snapshot.readyState,null);
  assert.equal(value.snapshot.counts.triggers.total,null);assert(!JSON.stringify(value).includes(privateText));
});

for(const scenario of ['trigger_wait','report_button'])test('real Korea observer preserves '+scenario+' failure diagnostics before close and pending response rejection',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'korea-live-failure-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const modulePath=path.join(directory,'playwright.mjs'),oraclePath=path.join(directory,'oracle.json'),output=path.join(directory,'report.json');
  const target={generationId:'gen_korea_123_1',manifestSha256:'a'.repeat(64)},release='b'.repeat(40),nonce='c'.repeat(32);
  await fs.writeFile(oraclePath,JSON.stringify({runtimeSha:release,generationManifestSha256:'d'.repeat(64)}));
  await fs.writeFile(modulePath,`export const events=[];let location='about:blank',rejectResponse;
    const scenario=${JSON.stringify(scenario)};
    const failure=()=>{const error=new Error('PRIVATE_RECORD https://commercial.invalid/secret');error.name='TimeoutError';return error;};
    const page={setDefaultTimeout(){},setDefaultNavigationTimeout(){},on(){},url:()=>location,
      async goto(url){events.push('goto');const canonical=new URL(url);canonical.pathname+='/synthetic-kia-2026';location=canonical.href;return {status:()=>200};},
      locator(selector){
        if(selector==='body')return {async innerText(){return '1000000';}};
        if(selector.includes('data-korea-report-trigger'))return {async waitFor(){if(scenario==='trigger_wait')throw failure();},async click(){}};
        return {async waitFor(){},locator(){return {getByRole(){return {async click(){events.push('click_failed');throw failure();}};}};}};
      },
      waitForResponse(){events.push('response_wait');return new Promise((resolve,reject)=>{rejectResponse=reject;});},
      async evaluate(){events.push('snapshot');if(rejectResponse){rejectResponse(new Error('synthetic_pending_response'));await new Promise(resolve=>setTimeout(resolve,0));}
        return ${JSON.stringify(snapshot())};}};
    export const chromium={async launch(){return {async newContext(){return {async newPage(){return page;},async route(){}};},
      async close(){events.push('close');}};}};`);
  const items=Array.from({length:48},(_,index)=>({id:hash('encar_direct:'+String(41000000+index)).slice(0,24),market:'korea',
    paidEncar:true,year:2026,totalRub:1000000+index,make:'Synthetic',preparedKoreaSelection:{generationId:target.generationId,city:'Новокузнецк'}}));
  const requests=[];
  const fetcher=async input=>{
    const url=new URL(input);requests.push(url.pathname);
    const value=url.pathname==='/api/health'?{ok:true,releaseSha:release,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}
      :{ok:true,generationId:target.generationId,preparedKorea:{...target,sourceObservedAt:'2026-12-03T00:00:00.000Z'},total:48,
        page:Number(url.searchParams.get('page')),items:url.searchParams.get('page')==='2'?items.slice(24):items.slice(0,24)};
    return new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json',
      'x-avtocena-korea-generation':target.generationId,'x-avtocena-korea-manifest':target.manifestSha256}});
  };
  await assert.rejects(runKoreaLocalLive({fetcher,environment:{EXPECTED_RELEASE_SHA:release,VERIFICATION_NONCE:nonce,
    KOREA_GENERATION_ID:target.generationId,KOREA_MANIFEST_SHA256:target.manifestSha256,ORACLE_PATH:oraclePath,
    OUTPUT:output,PLAYWRIGHT_MODULE:pathToFileURL(modulePath).href}}),error=>error.name==='TimeoutError');
  const report=JSON.parse(await fs.readFile(output,'utf8')),fixture=await import(pathToFileURL(modulePath).href);
  assert.deepEqual(fixture.events,scenario==='trigger_wait'?['goto','snapshot','close']:['goto','response_wait','click_failed','snapshot','close']);
  assert.equal(requests.length,5);assert.equal(report.apiRequests,5);
  assert.equal(report.passed,false);assert.equal(report.historyPassed,false);assert.equal(report.identityPassed,false);
  assert.equal(report.failureDiagnostic.phase,scenario==='trigger_wait'?'detail_trigger':'report_button');assert.equal(report.failureDiagnostic.viewport,390);
  assert.equal(report.failureDiagnostic.error.category,'timeout');assert.equal(report.failureDiagnostic.snapshot.status,'captured');
  assert.deepEqual(report.failureDiagnostic.navigation,{status:200,originMatches:true,pathMatches:true,cityMatches:true,cutMatches:true});
  assert(!JSON.stringify(report.failureDiagnostic).includes('PRIVATE_RECORD'));
  assert(!JSON.stringify(report.failureDiagnostic).includes('commercial.invalid'));
});
