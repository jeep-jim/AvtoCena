import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createKoreaLiveDiagnostics,koreaLiveErrorDiagnostic,koreaLiveDetailPathMatches,koreaLiveReportTriggerReady,readKoreaLiveDomSnapshot,KOREA_LIVE_DIAGNOSTIC_LIMITS as limits}
  from '../scripts/catalog-next/korea-local-live-diagnostics.mjs';
import {runKoreaLocalLive,waitForKoreaReportTriggerReady} from '../scripts/catalog-next/korea-local-live.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const privateText='PRIVATE_RECORD https://commercial.invalid/secret?token=DO_NOT_EXPORT';
const triggerFlags=(handlerReady=true,expanded=false)=>({handlerReady,expanded,wrapperPresent:expanded,wrapperVisible:expanded,loadingStatusVisible:false});
const snapshot=()=>({readyState:'complete',trigger:triggerFlags(),counts:Object.fromEntries(['triggers','panels','historyButtons','inspectionButtons','cookieNotices']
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

const triggerNode=()=>({isConnected:true,tagName:'BUTTON',disabled:false,hasAttribute:name=>name==='data-korea-report-trigger',
  getAttribute:name=>name==='aria-expanded'?'false':null,getBoundingClientRect:()=>({width:100,height:48}),
  __reactProps$fixture:{type:'button','data-korea-report-trigger':true,onClick:()=>assert.fail('Readiness cannot invoke React'),privateRecord:privateText}});
test('trigger readiness requires its own React onClick, not a visible SSR button or React DOM noop',()=>{
  const node=triggerNode();assert.equal(koreaLiveReportTriggerReady(node),true);
  const props=node.__reactProps$fixture;delete node.__reactProps$fixture;node.onclick=()=>{};
  assert.equal(koreaLiveReportTriggerReady(node),false);
  node.__reactProps$fixture=props;
  for(const change of [value=>{value.isConnected=false;},value=>{value.disabled=true;},value=>{value.tagName='DIV';},
    value=>{value.hasAttribute=()=>false;},value=>{value.__reactProps$fixture.disabled=true;},
    value=>{delete value.__reactProps$fixture.onClick;},value=>{value.__reactProps$other=value.__reactProps$fixture;}]){
    const value=triggerNode();change(value);assert.equal(koreaLiveReportTriggerReady(value),false);
  }
  let getters=0;const hostile=triggerNode();
  Object.defineProperty(hostile.__reactProps$fixture,'onClick',{get(){getters++;throw Error(privateText);}});
  assert.equal(koreaLiveReportTriggerReady(hostile),false);assert.equal(getters,0);
});

test('readiness binds the single clicked element and shares one 20s/original-deadline budget',async()=>{
  for(const deadline of [125,100000]){
    let clock=100;const events=[],node=triggerNode();
    node.dispose=async()=>events.push('element_dispose');node.click=async(...args)=>{assert.deepEqual(args,[]);events.push('click');};
    const cap=Math.min(deadline,clock+20000);
    const trigger={async elementHandle(options){events.push('element');assert.equal(options.timeout,cap-clock);clock+=10;return node;},
      page:()=>({async waitForFunction(predicate,element,options){events.push('wait');
        assert.equal(predicate,koreaLiveReportTriggerReady);assert.equal(element,node);assert.equal(options.timeout,cap-clock);
        assert.equal(predicate(element),true);return {dispose:async()=>events.push('result_dispose')};}})};
    const ready=await waitForKoreaReportTriggerReady(trigger,{deadline,now:()=>clock});
    assert.equal(ready,node);try{await ready.click();}finally{await ready.dispose();}
    assert.deepEqual(events,['element','wait','result_dispose','click','element_dispose']);
  }
});

test('readiness deadline and unhydrated timeout preserve failure without any click or retry',async()=>{
  const calls=[];const timeout=new Error(privateText);timeout.name='TimeoutError';
  const trigger={async elementHandle(){calls.push('element');return {dispose:async()=>calls.push('dispose'),click:()=>assert.fail('No click before readiness')};},
    page:()=>({async waitForFunction(){calls.push('wait');throw timeout;}})};
  await assert.rejects(waitForKoreaReportTriggerReady(trigger,{deadline:100,now:()=>100}),/korea_local_live_budget/);
  assert.deepEqual(calls,[]);
  await assert.rejects(waitForKoreaReportTriggerReady(trigger,{deadline:125,now:()=>100}),error=>error===timeout);
  assert.deepEqual(calls,['element','wait','dispose']);
});

test('Korea failure diagnostics bound event samples and reject unapproved diagnostic fields',async()=>{
  const diagnostic=createKoreaLiveDiagnostics();diagnostic.phase('detail_trigger',390);
  diagnostic.navigation({status:503,originMatches:true,pathMatches:false,cityMatches:true,cutMatches:true,url:privateText});
  for(let index=0;index<20;index++)diagnostic.pageError(new Error(privateText));
  for(const name of ['external','method','image','api','other_market_search','budget',privateText])diagnostic.blocked(name);
  let evaluations=0;const value=await diagnostic.failure(new Error('korea_local_live_detail_url'),{
    deadline:Date.now()+10000,page:{evaluate:async()=>{evaluations++;return {...snapshot(),url:privateText,body:privateText,
      trigger:{...triggerFlags(),props:privateText},
      counts:{...snapshot().counts,triggers:{total:100000,visible:90000,truncated:true,record:privateText}}};}}});
  assert.equal(evaluations,1);assert.equal(value.phase,'detail_trigger');assert.equal(value.viewport,390);
  assert.equal(value.navigation.status,503);assert.equal(value.navigation.pathMatches,false);
  assert.equal(value.pageErrors.count,20);assert.equal(value.pageErrors.samples.length,8);assert.equal(value.pageErrors.omitted,12);
  assert.deepEqual(Object.values(value.blockedRequests),[1,1,1,1,1,1]);
  assert.deepEqual(value.snapshot.counts.triggers,{total:64,visible:64,truncated:true});
  assert.deepEqual(value.snapshot.trigger,triggerFlags());
  assert(!JSON.stringify(value).includes(privateText));assert(Buffer.byteLength(JSON.stringify(value))<=limits.bytes);
  diagnostic.phase('detail_navigation',1440);
  const next=await diagnostic.failure(new Error('failure'),{deadline:Date.now()+1000});
  assert.deepEqual(next.navigation,{status:null,originMatches:null,pathMatches:null,cityMatches:null,cutMatches:null});
});

test('same-origin script diagnostic counters keep only fixed categories for the failing viewport',async()=>{
  const diagnostic=createKoreaLiveDiagnostics();diagnostic.phase('context_create',390);
  for(const status of [200,302,404,503,100,600,privateText])diagnostic.scriptResponse(status);
  diagnostic.scriptFailed();diagnostic.scriptFailed();
  const first=await diagnostic.failure(new Error('failure'),{deadline:Date.now()+1000});
  assert.deepEqual(first.scriptRequests,{scope:'current_viewport',responseStatuses:{'2xx':1,'3xx':1,'4xx':1,'5xx':1},failed:2});
  assert(!JSON.stringify(first).includes(privateText));
  diagnostic.phase('context_create',1440);
  const second=await diagnostic.failure(new Error('failure'),{deadline:Date.now()+1000});
  assert.deepEqual(second.scriptRequests,{scope:'current_viewport',responseStatuses:{'2xx':0,'3xx':0,'4xx':0,'5xx':0},failed:0});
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

test('one bounded DOM snapshot distinguishes owned-but-unexpanded trigger from expanded missing panel',()=>{
  const node=triggerNode();let expanded='false';node.getAttribute=name=>name==='aria-expanded'?expanded:name==='aria-controls'?'PRIVATE_CONTROL_ID':null;
  const loading={getBoundingClientRect:()=>({width:100,height:48})};
  const wrapper={getBoundingClientRect:()=>({width:100,height:48}),querySelector:selector=>selector===':scope > [role="status"]'?loading:null};
  const observe=()=>vm.runInNewContext('('+readKoreaLiveDomSnapshot.toString()+')()',{
    document:{readyState:'complete',querySelectorAll:selector=>selector==='[data-korea-report-trigger]'?[node]:[],
      getElementById:identifier=>{assert.equal(identifier,'PRIVATE_CONTROL_ID');return expanded==='true'?wrapper:null;}},
    getComputedStyle:()=>({display:'block',visibility:'visible'}),fetch:()=>assert.fail('No snapshot network'),
  });
  let result=observe();assert.deepEqual(JSON.parse(JSON.stringify(result.trigger)),triggerFlags());
  assert.equal(result.counts.panels.visible,0);
  expanded='true';result=observe();assert.deepEqual(JSON.parse(JSON.stringify(result.trigger)),{...triggerFlags(true,true),loadingStatusVisible:true});
  assert.equal(result.counts.panels.visible,0);assert(!JSON.stringify(result).includes(privateText));
  assert(!JSON.stringify(result).includes('PRIVATE_CONTROL_ID'));
  delete node.__reactProps$fixture;result=observe();assert.equal(result.trigger.handlerReady,false);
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
  assert.equal(value.snapshot.counts.triggers.total,null);
  assert.deepEqual(value.snapshot.trigger,Object.fromEntries(Object.keys(triggerFlags()).map(key=>[key,null])));
  assert(!JSON.stringify(value).includes(privateText));
});

for(const scenario of ['trigger_wait','trigger_ready','detail_panel','report_button'])test('real Korea observer preserves '+scenario+' failure diagnostics before close and pending response rejection',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'korea-live-failure-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const modulePath=path.join(directory,'playwright.mjs'),oraclePath=path.join(directory,'oracle.json'),output=path.join(directory,'report.json');
  const target={generationId:'gen_korea_123_1',manifestSha256:'a'.repeat(64)},release='b'.repeat(40),nonce='c'.repeat(32);
  await fs.writeFile(oraclePath,JSON.stringify({runtimeSha:release,generationManifestSha256:'d'.repeat(64)}));
  await fs.writeFile(modulePath,`export const events=[];let location='about:blank',rejectResponse;const handlers={};
    const scenario=${JSON.stringify(scenario)};
    const failure=()=>{const error=new Error('PRIVATE_RECORD https://commercial.invalid/secret');error.name='TimeoutError';return error;};
    const trigger={isConnected:true,tagName:'BUTTON',disabled:false,hasAttribute:()=>true,
      __reactProps$fixture:{type:'button','data-korea-report-trigger':true,onClick(){throw new Error('Handler cannot be invoked by readiness');}},
      async click(...args){if(args.length)throw new Error('Normal click only');events.push('trigger_click');},async dispose(){events.push('trigger_dispose');}};
    const page={setDefaultTimeout(){},setDefaultNavigationTimeout(){},on(kind,callback){handlers[kind]=callback;},url:()=>location,
      async goto(url){events.push('goto');const canonical=new URL(url);canonical.pathname+='/synthetic-kia-2026';location=canonical.href;
        for(const [origin,type,status] of [['https://avtocena.com','script',200],['https://avtocena.com','script',503],
          ['https://private.invalid','script',404],['https://avtocena.com','image',404]]){
          const request={resourceType:()=>type,isNavigationRequest:()=>false,url:()=>origin+'/PRIVATE_SCRIPT_TOKEN'};
          handlers.response?.({request:()=>request,url:request.url,status:()=>status});handlers.requestfailed?.(request);
        }
        return {status:()=>200};},
      locator(selector){
        if(selector==='body')return {async innerText(){return '1000000';}};
        if(selector.includes('data-korea-report-trigger'))return {async waitFor(){if(scenario==='trigger_wait')throw failure();},
          async elementHandle(){events.push('ready_element');return trigger;},page:()=>page};
        return {async waitFor(){if(scenario==='detail_panel')throw failure();},locator(){return {getByRole(){return {async click(){events.push('click_failed');throw failure();}};}};}};
      },
      async waitForFunction(predicate,node){events.push('ready_wait');if(scenario==='trigger_ready')throw failure();
        if(!predicate(node))throw new Error('Readiness fixture mismatch');return {async dispose(){events.push('ready_result_dispose');}};},
      waitForResponse(){events.push('response_wait');return new Promise((resolve,reject)=>{rejectResponse=reject;});},
      async evaluate(){events.push('snapshot');if(rejectResponse){rejectResponse(new Error('synthetic_pending_response'));await new Promise(resolve=>setTimeout(resolve,0));}
        const expanded=scenario==='detail_panel'||scenario==='report_button';
        return {...${JSON.stringify(snapshot())},trigger:{handlerReady:scenario!=='trigger_ready',expanded,
          wrapperPresent:expanded,wrapperVisible:expanded,loadingStatusVisible:scenario==='detail_panel'}};}};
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
  const ready=['goto','ready_element','ready_wait','ready_result_dispose','trigger_click','trigger_dispose'];
  assert.deepEqual(fixture.events,scenario==='trigger_wait'?['goto','snapshot','close']
    :scenario==='trigger_ready'?['goto','ready_element','ready_wait','trigger_dispose','snapshot','close']
    :[...ready,...(scenario==='report_button'?['response_wait','click_failed']:[]),'snapshot','close']);
  assert.equal(fixture.events.filter(value=>value==='trigger_click').length,['trigger_wait','trigger_ready'].includes(scenario)?0:1);
  assert.equal(requests.length,5);assert.equal(report.apiRequests,5);
  assert.equal(report.passed,false);assert.equal(report.historyPassed,false);assert.equal(report.identityPassed,false);
  assert.equal(report.failureDiagnostic.phase,{trigger_wait:'detail_trigger',trigger_ready:'detail_trigger_ready',detail_panel:'detail_panel',report_button:'report_button'}[scenario]);
  assert.equal(report.failureDiagnostic.viewport,390);
  assert.deepEqual(report.failureDiagnostic.snapshot.trigger,{...triggerFlags(scenario!=='trigger_ready',scenario==='detail_panel'||scenario==='report_button'),
    loadingStatusVisible:scenario==='detail_panel'});
  assert.deepEqual(report.failureDiagnostic.scriptRequests,{scope:'current_viewport',responseStatuses:{'2xx':1,'3xx':0,'4xx':0,'5xx':1},failed:2});
  assert.equal(report.failureDiagnostic.error.category,'timeout');assert.equal(report.failureDiagnostic.snapshot.status,'captured');
  assert.deepEqual(report.failureDiagnostic.navigation,{status:200,originMatches:true,pathMatches:true,cityMatches:true,cutMatches:true});
  assert(!JSON.stringify(report.failureDiagnostic).includes('PRIVATE_RECORD'));
  assert(!JSON.stringify(report.failureDiagnostic).includes('commercial.invalid'));
  assert(!JSON.stringify(report.failureDiagnostic).includes('PRIVATE_SCRIPT_TOKEN'));
});
