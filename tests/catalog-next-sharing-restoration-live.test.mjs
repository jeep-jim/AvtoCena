import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {runJapanMiniRelatedCountLive, japanMiniRelatedCountLiveAcceptancePassed,
  JAPAN_MINI_RELATED_COUNT_PATH, JAPAN_MINI_RELATED_COUNT_OFFER_ID,
  JAPAN_MINI_RELATED_COUNT_CALCULATION} from '../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {runSharingRestorationLive} from '../scripts/catalog-next/sharing-restoration-live.mjs';
import {checkedSharingRestorationLiveDiagnostic, SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT,
  beginSharingRestorationLiveDiagnostics, chromium as adaptedChromium} from '../scripts/catalog-next/sharing-restoration-live-adapter.mjs';
import {miniRelatedCountPayload, miniRelatedCountDomObservation} from './helpers/japan-mini-related-count-live-fixture.mjs';

const AT = '2026-11-28T12:00:00.000Z', NOW = Date.parse(AT), RELEASE = 'a'.repeat(40), NONCE = 'b'.repeat(32);
const hash = value => createHash('sha256').update(value).digest('hex');
const ORIGIN = 'https://avtocena.com', MAIN = 'main.ac-offer-page[data-offer-id="' + JAPAN_MINI_RELATED_COUNT_OFFER_ID + '"]';
const SECRET = 'private_customer_auth_nonce_do_not_export';

// A complete deterministic Playwright protocol fake exercises the unchanged
// observer and its real fence/API/DOM/acceptance helpers. No listener, request,
// browser action or response read here can contact a network.
function fakeModule(config) {
  return `
import {EventEmitter} from 'node:events';
const config = ${JSON.stringify(config)};
export const trace = [];
export const sentinel = Object.assign(new Error(config.secret), {name:'TimeoutError'});
const record = (name, args) => trace.push({name, args});
const fail = name => { if(config.fail === name) throw sentinel; };
const response = (body, request) => ({status:()=>200, request:()=>request,
  body:async()=>Buffer.from(JSON.stringify(body)), dispose:async()=>record('dispose', [])});
export const chromium = {async launch(...args) {
  if(this !== chromium) throw Error('launch_this');
  record('launch', args); fail('launch');
  const browser = {async newContext(...values) {
    if(this !== browser) throw Error('context_this');
    record('newContext', values);
    if(config.contextFailureWidth===values[0]?.viewport?.width)throw sentinel;
    let routeHandler, page, currentUrl='about:blank';
    const frame = {url:()=>currentUrl};
    const api = {async get(...inputs) {
      if(this !== api) throw Error('api_this');
      record('healthGet',inputs); fail('health');
      return response({ok:true,releaseSha:config.release,calculationVersion:config.calculation});
    }};
    const context = {request:api, async route(...inputs) {record('route',[inputs[0]]);routeHandler=inputs[1];},
      async newPage(...inputs) {
        if(this !== context) throw Error('new_page_this');record('newPage',inputs);
        page = new EventEmitter();
        page.mainFrame=()=>frame; page.url=()=>currentUrl;
        const request = (url,type,navigation=false) => ({url:()=>url,method:()=>'GET',resourceType:()=>type,
          frame:()=>frame,isNavigationRequest:()=>navigation});
        const send = async (req, body) => {
          const res=response(body,req);page.emit('request',req);
          await routeHandler({request:()=>req,fetch:async options=>{record('routeFetch',[options]);page.emit('response',res);return res;},
            fulfill:async options=>{record('routeFulfill',[options.response===res]);},abort:async reason=>record('routeAbort',[reason])});
          return res;
        };
        page.goto=async function(...inputs) {
          if(this!==page)throw Error('goto_this');record('goto',inputs);fail('navigation');currentUrl=inputs[0];
          const res=await send(request(currentUrl,'document',true),{});
          page.emit('request',request('https://private.invalid/'+config.secret+'?auth='+config.secret,'script'));
          return res;
        };
        page.locator=function(...inputs) {
          if(this!==page)throw Error('locator_this');record('locator',inputs);
          const selector=inputs[0],kind=selector.endsWith(' header h1')?'header':selector.includes('data-deferred-recommendations')?'scroll':'count';
          const locator = {async waitFor(...options) {
            if(this!==locator)throw Error('wait_this');record(kind,options);fail(kind);
          },async scrollIntoViewIfNeeded(...options) {
            if(this!==locator)throw Error('scroll_this');record('scroll',options);fail('scroll');
            await send(request(config.origin+'/api/catalog/recommendations?kind=related&id='+config.offerId,'fetch'),config.payload);
          }}; return locator;
        };
        page.evaluate=async function(...inputs) {
          if(this!==page)throw Error('evaluate_this');
          if(inputs[1]===config.main){record('observerDom',[inputs[1]]);fail('dom');return config.observed;}
          record('diagnosticDom',[]);
          if(config.snapshot==='reject')throw sentinel;
          if(config.snapshot==='hang')return new Promise(()=>{});
          return {exactLocation:true,exactMainCount:1,headerCount:1,headerVisible:config.fail!=='header',headerIsMini:true,
            relatedLoaderCount:1,relatedLoaderVisible:true,relatedMarketCount:0,countLabelCount:0,countLabelVisible:false,
            supplierUnavailable:false,offerUnavailable:false,busyLoadingCount:0,rawUrl:config.secret,rawBody:config.secret};
        };
        return page;
      }, async close(...inputs) {if(this!==context)throw Error('close_context_this');record('contextClose',inputs);}
    };
    return context;
  }, async close(...values){if(this!==browser)throw Error('close_browser_this');record('browserClose',values);}};
  return browser;
}};
`;
}

async function setup(t, changes = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sharing-restoration-live-'));
  t.after(() => fs.rm(directory, {recursive:true, force:true}));
  const actualDate = globalThis.Date;
  globalThis.Date = class extends actualDate {
    constructor(...args) { super(...(args.length ? args : [NOW])); }
    static now() { return NOW; }
  };
  t.after(() => { globalThis.Date = actualDate; });
  const payload = miniRelatedCountPayload(AT);
  const config = {release:RELEASE, calculation:JAPAN_MINI_RELATED_COUNT_CALCULATION,
    origin:ORIGIN, offerId:JAPAN_MINI_RELATED_COUNT_OFFER_ID, main:MAIN,
    payload, observed:miniRelatedCountDomObservation(payload), secret:SECRET, ...changes};
  const oraclePath = path.join(directory, 'oracle.json');
  await fs.writeFile(oraclePath, JSON.stringify({version:1,runtimeSha:RELEASE,expectedGeneration:'gen_china_42_1',generationManifestSha256:'c'.repeat(64)}));
  async function invoke(name, adapted, extra = {}) {
    const modulePath = path.join(directory, name + '-playwright.mjs');
    await fs.writeFile(modulePath, fakeModule(config));
    const options = {oraclePath,releaseSha:RELEASE,nonce:NONCE,outputFile:path.join(directory,name+'.json'),
      diagnosticOutputFile:path.join(directory,name+'-diagnostic.json'),playwrightModule:pathToFileURL(modulePath).href,
      chromeBin:'/synthetic/chromium',codeScope:'catalog-japan-stability-v1',...extra};
    const report = await (adapted ? runSharingRestorationLive : runJapanMiniRelatedCountLive)(options);
    const module = await import(options.playwrightModule);
    const raw = await fs.readFile(options.outputFile);
    const diagnosticRaw = await fs.readFile(options.diagnosticOutputFile).catch(error => {if(error.code==='ENOENT')return null;throw error;});
    return {report,raw,trace:module.trace,options,module,diagnosticRaw,diagnostic:diagnosticRaw?JSON.parse(diagnosticRaw):null};
  }
  return {invoke,directory,config};
}

function expectedFor(result) {
  return {release:RELEASE,nonceSha256:hash(NONCE),oracleSha256:result.report.oracleSha256,
    generationManifestSha256:result.report.generationManifestSha256,mainReportSha256:hash(result.raw),
    mainReportBytes:result.raw.length,startedAt:NOW,finishedAt:NOW};
}

test('successful adapter executes the original observer unchanged, without additional actions or sidecar', async t => {
  const {invoke} = await setup(t), direct = await invoke('direct',false), adapted = await invoke('adapted',true);
  assert.equal(direct.report.passed,true);assert.equal(japanMiniRelatedCountLiveAcceptancePassed(direct.report),true);
  assert.deepEqual(adapted.raw,direct.raw,'the original report serialization is not rewritten');
  assert.deepEqual(adapted.trace,direct.trace,'launch/context/frame/fence/health/navigation/waits/DOM/close calls are identical');
  assert.equal(adapted.trace.filter(row=>row.name==='healthGet').length,2);
  assert.equal(adapted.trace.filter(row=>row.name==='routeFetch').length,4);
  assert.equal(adapted.trace.filter(row=>row.name==='observerDom').length,2);
  assert.equal(adapted.trace.some(row=>row.name==='diagnosticDom'),false);
  assert.equal(adapted.diagnostic,null);
});

for (const failure of ['navigation','header','scroll','count','dom']) {
  test('failure at '+failure+' preserves original rejection and captures only safe bounded local evidence', async t => {
    const {invoke} = await setup(t,{fail:failure}), direct = await invoke('direct',false), adapted = await invoke('adapted',true);
    assert.equal(direct.report.passed,false);assert.equal(japanMiniRelatedCountLiveAcceptancePassed(adapted.report),false);
    assert.deepEqual(adapted.raw,direct.raw);
    assert.deepEqual(adapted.trace.filter(row=>row.name!=='diagnosticDom'),direct.trace);
    assert.equal(adapted.trace.filter(row=>row.name==='diagnosticDom').length,1);
    assert.ok(adapted.diagnosticRaw.length<SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT);
    assert.equal(adapted.diagnostic.failure.phase,failure);assert.equal(adapted.diagnostic.failure.phaseCompleted,false);
    assert.equal(adapted.diagnostic.failure.timeout,true);assert.equal(adapted.diagnostic.failure.viewportWidth,390);
    assert.equal(adapted.diagnostic.mainReportSha256,hash(adapted.raw));
    assert.equal(adapted.diagnostic.viewports[0].domCapture,'snapshot');
    assert.deepEqual(checkedSharingRestorationLiveDiagnostic(adapted.diagnostic,expectedFor(adapted)),adapted.diagnostic);
    assert.doesNotMatch(adapted.diagnosticRaw.toString(),new RegExp(SECRET+'|'+NONCE+'|https?://|'+JAPAN_MINI_RELATED_COUNT_OFFER_ID));
    assert.equal((await fs.stat(adapted.options.diagnosticOutputFile)).mode&0o777,0o600);
  });
}

test('a rejected or hung diagnostic DOM read cannot mask the original failure or repeat an action', async t => {
  const {invoke} = await setup(t,{fail:'header',snapshot:'hang'});
  const result = await invoke('hanging-diagnostic',true);
  assert.equal(result.report.error.timeout,true);assert.equal(result.report.passed,false);
  assert.equal(result.diagnostic.viewports[0].domCapture,'unavailable');assert.equal(result.diagnostic.viewports[0].dom,null);
  assert.equal(result.trace.filter(row=>row.name==='goto').length,1);
  assert.equal(result.trace.filter(row=>row.name==='header').length,1);
  assert.equal(result.trace.filter(row=>row.name==='contextClose').length,1);
  assert.equal(result.trace.filter(row=>row.name==='browserClose').length,1);
});

test('a second-context failure is attributed to1440 without reusing the completed390 stage', async t => {
  const {invoke}=await setup(t,{contextFailureWidth:1440}),direct=await invoke('direct',false),adapted=await invoke('adapted',true);
  assert.deepEqual(adapted.raw,direct.raw);assert.deepEqual(adapted.trace,direct.trace);
  assert.equal(adapted.report.checks.cases.length,1);assert.equal(adapted.report.error.stage,'mini_related_1440');
  assert.deepEqual(adapted.diagnostic.failure,{stage:'mini_related_1440',phase:'context',phaseCompleted:false,viewportWidth:1440,timeout:true});
  assert.equal(adapted.diagnostic.viewports.length,2);assert.equal(adapted.diagnostic.viewports[1].domCapture,'not-attempted');
  assert.equal(adapted.trace.some(row=>row.name==='diagnosticDom'),false);
  checkedSharingRestorationLiveDiagnostic(adapted.diagnostic,expectedFor(adapted));
});

test('diagnostic evaluation rejection and existing sidecar leave original report and failure intact', async t => {
  const {invoke,directory} = await setup(t,{fail:'count',snapshot:'reject'});
  const blockedOutput=path.join(directory,'existing-sidecar.json');await fs.writeFile(blockedOutput,'{"sentinel":true}');
  const result=await invoke('rejected-snapshot',true);
  assert.equal(result.diagnostic.viewports[0].domCapture,'unavailable');assert.equal(result.report.error.timeout,true);
  const blocked=await invoke('blocked-write',true,{diagnosticOutputFile:blockedOutput});
  assert.equal(blocked.report.passed,false);assert.equal(blocked.report.error.timeout,true);
  assert.equal(await fs.readFile(blockedOutput,'utf8'),'{"sentinel":true}');
  const original=JSON.parse(await fs.readFile(path.join(directory,'blocked-write.json')));
  assert.equal(original.passed,false);assert.equal(original.error.timeout,true);
});

test('diagnostics reject foreign bindings, unknown fields, private strings and unbounded collections', async t => {
  const {invoke}=await setup(t,{fail:'count'}),result=await invoke('failure',true),expected=expectedFor(result);
  const changes=[r=>r.runtimeSha='d'.repeat(40),r=>r.nonceSha256='d'.repeat(64),r=>r.oracleSha256='d'.repeat(64),
    r=>r.generationManifestSha256='d'.repeat(64),r=>r.mainReportSha256='d'.repeat(64),r=>r.mainReportBytes++,
    r=>r.startedAt='2026-11-28T11:59:59.999Z',r=>r.finishedAt='2026-11-28T12:00:00.001Z',
    r=>r.rawUrl=SECRET,r=>r.failure.message=SECRET,r=>r.failure.phase=SECRET,
    r=>r.viewports.push(r.viewports[0],r.viewports[0]),r=>r.viewports[0].dom.headerIsMini=SECRET,
    r=>r.viewports[0].network.requests.script=100001,r=>r.viewports[0].network.requests.extra=1];
  for(const mutate of changes){const wrong=structuredClone(result.diagnostic);mutate(wrong);
    assert.throws(()=>checkedSharingRestorationLiveDiagnostic(wrong,expected),/diagnostic_binding/);}
});

test('adapter delegates the original error object and refuses a recursive module without importing itself', async t => {
  const {directory,config}=await setup(t,{fail:'launch'}),modulePath=path.join(directory,'throwing-playwright.mjs');
  await fs.writeFile(modulePath,fakeModule(config));const moduleUrl=pathToFileURL(modulePath).href,module=await import(moduleUrl);
  let session=beginSharingRestorationLiveDiagnostics(moduleUrl);
  try{await assert.rejects(()=>adaptedChromium.launch({headless:true}),error=>error===module.sentinel);}finally{session.close();}
  session=beginSharingRestorationLiveDiagnostics(new URL('../scripts/catalog-next/sharing-restoration-live-adapter.mjs',import.meta.url).href);
  try{await assert.rejects(()=>adaptedChromium.launch({headless:true}),/adapter_recursion/);}finally{session.close();}
  session=beginSharingRestorationLiveDiagnostics(new URL('../scripts/catalog-next/sharing-restoration-live.mjs',import.meta.url).href);
  try{await assert.rejects(()=>adaptedChromium.launch({headless:true}),/adapter_recursion/);}finally{session.close();}
});
