import {isJapanDriveFamilyProfile as isJapanDriveProfile,isGeorgiaRecommendationsFamilyProfile as isGeorgiaRecommendationsProfile,
 isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,georgiaGalleryBindingReady,GEORGIA_GALLERY_EXACT_SOURCE_PROOF as galleryExact,
 GEORGIA_GALLERY_RETAINED_SERVING_PLAN as galleryRetained,GEORGIA_GALLERY_RETAINED_IMAGE as galleryRetainedImage,
 GEORGIA_GALLERY_CODE_PATHS as galleryFiles} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {japanDriveBindingReady,JAPAN_DRIVE_EXACT_SOURCE_PROOF as driveExact,JAPAN_DRIVE_RETAINED_SERVING_PLAN as driveRetained,
 JAPAN_DRIVE_RETAINED_IMAGE as driveRetainedImage,JAPAN_DRIVE_CODE_PATHS as driveFiles} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {japanDriveLiveAcceptancePassed,JAPAN_DRIVE_LIVE_FLAGS as driveFlags,japanDriveCatalogUrl}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {georgiaRecommendationsLiveAcceptancePassed,GEORGIA_RECOMMENDATIONS_LIVE_FLAGS as recommendationFlags} from '../scripts/catalog-next/georgia-recommendations-browser.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {checkedChinaDailyReleaseHealth} from '../scripts/catalog-next/daily-release.mjs';
import {validateChinaGenerationReference} from '../scripts/catalog-next/china-state.mjs';
import {georgiaLocalLiveAcceptancePassed} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE, GEORGIA_LOCAL_TIMING_POLICY} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF, GEORGIA_FILTER_RETAINED_IMAGE,
  GEORGIA_FILTER_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {japanCountAcceptance} from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {projectGeorgiaDailyRelease} from './helpers/georgia-daily-release-projection.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as japanExact,
  JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN as japanRetained,JAPAN_SHARED_LINKS_RETAINED_IMAGE as japanRetainedImage,
  JAPAN_SHARED_LINKS_CODE_PATHS as japanFiles} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {japanSharedLinksLiveAcceptancePassed,JAPAN_SHARED_LINKS_LIVE_FLAGS as japanFlags,
  JAPAN_SHARED_LINKS_LEGACY_URL as japanLegacyUrl,JAPAN_SHARED_LINKS_CANONICAL_URL as japanCanonicalUrl,
  JAPAN_SHARED_LINKS_MULTI_CHASSIS as japanChassisCodes,JAPAN_SHARED_LINKS_MULTI_LEGACY_URL as japanMultiLegacyUrl,
  JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL as japanMultiCanonicalUrl,JAPAN_SHARED_LINKS_MULTI_LIVE_FLAGS as japanMultiFlags,
  JAPAN_SHARED_LINKS_CITY as japanCity} from '../scripts/catalog-next/japan-shared-links-code-browser.mjs';


const CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const hash = value => createHash('sha256').update(value).digest('hex');
const runtimeSha = GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha;
const healthBody = releaseSha => ({ok: true, releaseSha, calculationVersion: CALCULATION});
// Valid one-row PNG transport fixtures; these never represent browser evidence.
function screenshotFixture(width) {
  const chunk=(type,body)=>{
    const bytes=Buffer.alloc(body.length+12);bytes.writeUInt32BE(body.length);bytes.write(type,4);body.copy(bytes,8);
    let crc=0xffffffff;for(const byte of bytes.subarray(4,-4)){crc^=byte;for(let i=0;i<8;i++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;}
    bytes.writeUInt32BE((crc^0xffffffff)>>>0,bytes.length-4);return bytes;
  };
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(1,4);header[8]=8;header[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(Buffer.alloc(1+width*4))),chunk('IEND',Buffer.alloc(0))]);
}
const source = await fs.readFile(new URL('../scripts/catalog-next/daily-release.mjs', import.meta.url), 'utf8');
const phases = ['code_georgia_browser_passed', 'code_post_browser_authority', 'code_post_browser_health',
  'code_browser_evidence', 'code_browser_accept', 'code_host_receipt_validation', 'code_host_receipt_validated'];

function healthFixture(t, {fetchError, jsonError, aborted = false, body = healthBody(runtimeSha), ok = true} = {}) {
  const controller = new AbortController();
  if (aborted) controller.abort();
  const calls = [];
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    assert.equal(milliseconds, 15000); calls.push('deadline'); return controller.signal;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://avtocena.com/api/health');
    assert.deepEqual(options, {cache: 'no-store', signal: controller.signal});
    calls.push('fetch');
    if (fetchError !== undefined) throw fetchError;
    return {ok, async json() { calls.push('json'); if (jsonError !== undefined) throw jsonError; return body; }};
  });
  return {calls, controller};
}

test('health retains its single no-store GET, owned 15 second deadline and exact release/calculation gates', async t => {
  const fixture = healthFixture(t);
  assert.equal(await checkedChinaDailyReleaseHealth(runtimeSha), undefined);
  assert.deepEqual(fixture.calls, ['deadline', 'fetch', 'json']);
});

for (const [name, change, code] of [
  ['HTTP status', {ok: false}, 'health_status'],
  ['false identity', {body: {...healthBody(runtimeSha), ok: false}}, 'health_identity'],
  ['other release', {body: healthBody('f'.repeat(40))}, 'health_identity'],
  ['other calculation', {body: {...healthBody(runtimeSha), calculationVersion: 'e'.repeat(64)}}, 'health_identity'],
  ['null JSON', {body: null}, 'health_identity'],
  ['array JSON', {body: []}, 'health_identity'],
  ['primitive JSON', {body: 'PRIVATE_HEALTH_BODY'}, 'health_identity'],
]) test('health rejects ' + name + ' without exposing the response', async t => {
  const fixture = healthFixture(t, change);
  await assert.rejects(checkedChinaDailyReleaseHealth(runtimeSha), {message: 'china_daily_release_' + code});
  if (change.ok === false) assert.deepEqual(fixture.calls, ['deadline', 'fetch']);
});

for (const [stage, aborted, expected] of [
  ['fetch', false, 'transport'], ['fetch', true, 'timeout'],
  ['json', false, 'json'], ['json', true, 'timeout'],
]) test('health maps ' + stage + ' failure using only its owned signal: ' + expected, async t => {
  let reads = 0;
  const error = new Proxy({}, {get() { reads++; throw Error('PRIVATE_EXCEPTION_ACCESS'); }});
  const fixture = healthFixture(t, {[stage + 'Error']: error, aborted});
  await assert.rejects(checkedChinaDailyReleaseHealth(runtimeSha), error => {
    assert.equal(error.message, 'china_daily_release_health_' + expected);
    assert.equal(Object.hasOwn(error, 'cause'), false);
    assert.doesNotMatch(String(error), /PRIVATE/);
    return true;
  });
  assert.equal(reads, 0, 'no arbitrary exception field, proxy trap or raw text is inspected');
  assert.equal(fixture.calls.filter(value => value === 'fetch').length, 1, 'no retry is introduced');
});

for (const stage of ['fetch', 'json']) test('an error named TimeoutError cannot impersonate the owned ' + stage + ' timeout', async t => {
  healthFixture(t, {[stage + 'Error']: Object.assign(Error('PRIVATE_ENDPOINT_TOKEN'), {name: 'TimeoutError'})});
  await assert.rejects(checkedChinaDailyReleaseHealth(runtimeSha),
    {message: 'china_daily_release_health_' + (stage === 'fetch' ? 'transport' : 'json')});
});

test('a real abort during response-body consumption retains the finite timeout code', async t => {
  const controller = new AbortController();
  t.mock.method(AbortSignal, 'timeout', ms => { assert.equal(ms, 15000); return controller.signal; });
  t.mock.method(globalThis, 'fetch', async (_, {signal}) => {
    assert.equal(signal, controller.signal);
    return {ok: true, async json() { controller.abort(); throw Error('PRIVATE_BODY_ABORT'); }};
  });
  await assert.rejects(checkedChinaDailyReleaseHealth(runtimeSha), {message: 'china_daily_release_health_timeout'});
});

function exactBlock(start, end) {
  assert.equal(source.split(start).length, 2, 'production block must have exactly one start');
  const offset = source.indexOf(start), finish = source.indexOf(end, offset);
  assert(finish > offset, 'production block must have its unchanged following boundary');
  return source.slice(offset, finish);
}
// Run the exact production Georgia browser block and final activation tail.
// The preceding stage/image/SSH startup is deliberately outside this unit fixture.
// Live report and accepted receipt validators below are real, unchanged imports;
// only the child/host transport and authority capabilities are local substitutes.
const browserBlock = exactBlock("          if (georgia) {\n            await activeGuard(); await progress('code_georgia_browser');",
  '          if (green) {');
const finalBlock = exactBlock("          if (georgia) await progress('code_post_browser_authority');",
  '        },\n        async afterCommit(');

async function postBrowserFixture(t, {georgia = true, japan = false, drive = false, gallery = false, failure} = {}) {
  drive ||= gallery;
  japan ||= drive;
  assert(!japan||georgia,'Japan successor preserves the installed-market family');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'code-post-browser-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const browserDirectory = path.join(directory, 'browser'); await fs.mkdir(browserDirectory);
  const oraclePath = path.join(directory, 'oracle.json'), oracle = Buffer.from('{"syntheticExpectations":true}\n');
  await fs.writeFile(oraclePath, oracle);
  const candidate = validateChinaGenerationReference({market: 'china', generationId: 'gen_china_100_1',
    owner: {runId: '100', attempt: '1', revision: '9'.repeat(40)}, receiptSha256: hash('private receipt fixture'),
    sourceDescriptorSha256: hash('source fixture'), generationManifestSha256: hash('generation fixture'),
    sourceCursor: 100, sourceObservedAt: '2026-12-06T10:00:00.000Z',
    runtimeSha: gallery ? galleryExact.runtimeSha : drive ? driveExact.runtimeSha : japan ? japanExact.runtimeSha : georgia ? runtimeSha : '2'.repeat(40), pricingRuntimeSha: GEORGIA_FILTER_RETAINED_SERVING_PLAN.pricingRuntimeSha,
    imageId: 'sha256:' + '5'.repeat(64)});
  const plan = {...(gallery?{...galleryRetained,runtimeSha:galleryExact.runtimeSha,runtimeTree:galleryExact.runtimeTree,
    runtimeDiffSha256:galleryExact.runtimeDiffSha256,retainedRuntime:galleryExact.retainedRuntime,runtimeFiles:galleryFiles}:drive?{...driveRetained,runtimeSha:driveExact.runtimeSha,runtimeTree:driveExact.runtimeTree,
    runtimeDiffSha256:driveExact.runtimeDiffSha256,retainedRuntime:driveExact.retainedRuntime,runtimeFiles:driveFiles}:japan?{...japanRetained,runtimeSha:japanExact.runtimeSha,runtimeTree:japanExact.runtimeTree,
    runtimeDiffSha256:japanExact.runtimeDiffSha256,retainedRuntime:japanExact.retainedRuntime,runtimeFiles:japanFiles}:{}),
    codeScope: georgia ? GEORGIA_LOCAL_CODE_SCOPE : 'catalog-photo-recovery-v1',
    georgiaTarget: {generationId: 'gen_georgia_123_1', manifestSha256: 'a'.repeat(64)},
    preservedKoreaTarget: {generationId: 'gen_korea_123_1', manifestSha256: 'b'.repeat(64)},
    preservedUaeTarget: {generationId: 'gen_uae_123_1', manifestSha256: 'c'.repeat(64)},
    preservedGreenTarget: {generationId: 'gen_green_123_1', manifestSha256: 'd'.repeat(64)}};
  const nonce = 'a'.repeat(32), events = [], logs = [];
  let acceptedCalls = 0, authorityCalls = 0;
  const timingPolicy = GEORGIA_LOCAL_TIMING_POLICY;
  const healthOptions = failure?.startsWith('health_')
    ? failure === 'health_json' ? {jsonError: Error('PRIVATE_HEALTH_BODY')}
      : {fetchError: Error('PRIVATE_HEALTH_ENDPOINT'), aborted: failure === 'health_timeout'} : {};
  healthFixture(t, {...healthOptions, body: healthBody(candidate.runtimeSha)});
  const session = {async call(method, args) {
    events.push('host:' + method);
    if (method === 'browser_evidence') {
      const speed = Buffer.from(args.speedBase64, 'base64'), details = Buffer.from(args.detailsBase64, 'base64');
      if (failure === 'evidence_transport') throw Error('china_ssh_closed');
      return {saved: true, speedReportSha256: failure === 'persistence' ? 'f'.repeat(64) : hash(speed), detailsReportSha256: hash(details)};
    }
    assert.equal(method, 'accept'); acceptedCalls++;
    if (failure === 'accept') throw Error('china_host_browser_state');
    const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: candidate.runtimeSha,
      pricingRuntimeSha: candidate.pricingRuntimeSha, generationId: candidate.generationId,
      generationManifestSha256: candidate.generationManifestSha256, privateGenerationReceiptSha256: candidate.receiptSha256,
      sourceDescriptorSha256: candidate.sourceDescriptorSha256, imageId: candidate.imageId,
      sourceCursor: candidate.sourceCursor, sourceObservedAt: candidate.sourceObservedAt, nonce,
      acceptedAt: '2026-12-07T07:00:00.000Z', retainedContainerId: '7'.repeat(64), browser: args.verdict,
      transition: 'code-update', previousAcceptedETag: '"fixture-prior"', previousAcceptedStateSha256: hash('prior'),
      retainedRuntimeSha: gallery ? galleryExact.retainedRuntime : drive ? driveExact.retainedRuntime : japan ? japanExact.retainedRuntime : GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime,
      retainedImageId: gallery ? galleryRetainedImage : drive ? driveRetainedImage : japan ? japanRetainedImage : GEORGIA_FILTER_RETAINED_IMAGE,
      ...(georgia ? {codeScope: GEORGIA_LOCAL_CODE_SCOPE, acceptancePolicy: timingPolicy,
        georgiaTarget: plan.georgiaTarget, preservedKoreaTarget: plan.preservedKoreaTarget,
        preservedUaeTarget: plan.preservedUaeTarget, preservedGreenTarget: plan.preservedGreenTarget, georgiaRows: 14600,
        georgiaBundledKnowledge: {version: 1, kind: 'georgia-accepted-bundled-knowledge-v1',
          runtimeSha: '1d5bb7455c162a65bf06e1b20f392122badfad66', runtimeTree: '7cd6380a11f4daf812974b06b44cc3aa0cb81248',
          imageId: gallery ? galleryRetainedImage : drive ? driveRetainedImage : japan ? japanRetainedImage : GEORGIA_FILTER_RETAINED_IMAGE,
          gitInventorySha256: '1eddf3a52c8c65d9b608e3784389d025750da28123f49c1010d804080775c393',
          receiptSha256: hash('knowledge fixture'), files: 250, bytes: 10000, verifiedArchiveFiles: 270,
          verifiedArchiveBytes: 20000, archivesRead: 7, rootFilesystemReadOnly: false,
          mountOverridesPresent: false, filesystemEqualityVerified: true}} : {})};
    if (failure === 'receipt_identity') receipt.pricingRuntimeSha = 'f'.repeat(40);
    if (failure === 'receipt_browser') receipt.browser.nonce = receipt.nonce = 'e'.repeat(32);
    const raw = Buffer.from(JSON.stringify(receipt));
    return {accepted: true, hostReceiptBase64: raw.toString('base64'),
      hostReceiptSha256: failure === 'receipt_checksum' ? 'f'.repeat(64) : hash(raw)};
  }};
  const use = {async health(release) { events.push('health'); await checkedChinaDailyReleaseHealth(release); },
    async runChild({script, env}) {
      if(path.basename(script)==='georgia-recommendations-live.mjs'){
        assert.equal(drive,true);events.push('child:recommendations');
        const screenshots=[];
        for(const width of [390,1440]){
          const bytes=screenshotFixture(width),name=width+'-recommendations.png';
          screenshots.push({name,width,bytes:bytes.length,sha256:hash(bytes)});
          await fs.writeFile(path.join(browserDirectory,name),bytes);
        }
        const report={version:1,kind:'georgia-recommendations-live-v1',release:env.EXPECTED_RELEASE_SHA,nonce:env.VERIFICATION_NONCE,
          generationManifestSha256:candidate.generationManifestSha256,oracleSha256:hash(await fs.readFile(env.ORACLE_PATH)),
          georgiaTarget:{generationId:env.GEORGIA_GENERATION_ID,manifestSha256:env.GEORGIA_MANIFEST_SHA256},
          city:japanCity,viewports:[390,1440],passed:failure!=='recommendations_browser',
          ...Object.fromEntries(recommendationFlags.map(key=>[key,true])),
          timingObserved:true,speedGateRequired:false,speedPassed:null,productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,
          apiRequests:6,siteRequests:6,allowedRequests:Array.from({length:6},()=>({origin:'https://avtocena.com',method:'GET',path:'/api/health',api:true})),
          observations:[390,1440].map(width=>({width,currentId:'georgia-current',sameModelIds:['georgia-model'],marketIds:['georgia-other'],
            crossMarketGroups:[],pageErrors:0,browserResponses:1,savedCrossNavigationCandidates:0,crossMarketCase:'no_available_saved_offer',
            crossCardNavigationPassed:null,ownCardNavigationPassed:true,backPassed:true,pricePassed:true,cityPassed:true,identityPassed:true})),
          crossMarketCase:'no_available_saved_offer',otherMarketsPassed:null,screenshots,elapsedMs:1500,checkedAt:new Date().toISOString()};
        if(failure==='recommendations_source')report.release=japanExact.runtimeSha;
        if(failure==='recommendations_city')report.city='Москва';
        if(failure==='recommendations_generation')report.georgiaTarget.manifestSha256='f'.repeat(64);
        if(failure==='recommendations_budget')report.siteRequests=257;
        if(failure==='recommendations_screenshot')await fs.writeFile(path.join(browserDirectory,screenshots[0].name),Buffer.alloc(screenshots[0].bytes));
        await fs.writeFile(env.OUTPUT,JSON.stringify(report));return failure==='recommendations_exit'?1:0;
      }
      if(path.basename(script)==='japan-drive-live.mjs'){
        assert.equal(drive,true);events.push('child:drive');
        const report={version:1,kind:'japan-drive-live-v1',release:env.EXPECTED_RELEASE_SHA,nonce:env.VERIFICATION_NONCE,
          generationManifestSha256:candidate.generationManifestSha256,oracleSha256:hash(await fs.readFile(env.ORACLE_PATH)),
          city:japanCity,viewports:[390,1280],passed:failure!=='drive_browser',...Object.fromEntries(driveFlags.map(key=>[key,true])),
          queries:['awd','fwd'].map((selected,i)=>({drive:selected,url:japanDriveCatalogUrl(selected),passed:true,rows:24,
            idsSha256:['d','e'][i].repeat(64),total:null,hasMore:true,sourceState:'source_incomplete',sourceScopeComplete:false})),
          browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',
            rows:24,idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial'}))),
          productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:4,siteRequests:180,
          elapsedMs:1500,checkedAt:new Date().toISOString()};
        if(failure==='drive_source')report.release=japanExact.runtimeSha;
        if(failure==='drive_count')report.browserObservations[0].countStatus='exact';
        if(failure==='drive_budget')report.siteRequests=241;
        await fs.writeFile(env.OUTPUT,JSON.stringify(report));return failure==='drive_exit'?1:0;
      }
      if(path.basename(script)==='japan-shared-links-live.mjs'){
        assert.equal(japan,true);events.push('child:japan');
        const report={version:1,kind:'japan-shared-links-live-v1',release:env.EXPECTED_RELEASE_SHA,nonce:env.VERIFICATION_NONCE,
          generationManifestSha256:candidate.generationManifestSha256,oracleSha256:hash(await fs.readFile(env.ORACLE_PATH)),
          legacyUrl:japanLegacyUrl,canonicalUrl:japanCanonicalUrl,city:japanCity,grades:['3.5','4','4.5','5'],viewports:[390,1280],
          passed:failure!=='japan_browser',...Object.fromEntries(japanFlags.map(key=>[key,true])),
          firstPageRows:24,firstPageIdsSha256:hash('synthetic public Japan IDs'),sourceState:'source_incomplete',
          paginationCase:'source_incomplete',nextPagePassed:null,secondPageRows:null,
          multiChassis:{chassisCodes:[...japanChassisCodes],legacyUrl:japanMultiLegacyUrl,canonicalUrl:japanMultiCanonicalUrl,
            ...Object.fromEntries(japanMultiFlags.map(key=>[key,true])),firstPageRows:24,firstPageIdsSha256:hash('synthetic multiple chassis IDs'),
            sourceState:'source_incomplete',countCase:'unknown_preserved',total:null,
            browserObservations:[390,1280].map(width=>({width,rows:24,idsSha256:hash('synthetic multiple chassis IDs'),countStatus:'partial',displayValue:'RP6, RP7'}))},
          productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:10,siteRequests:80,
          elapsedMs:1500,checkedAt:new Date().toISOString()};
        await fs.writeFile(env.OUTPUT,JSON.stringify(report));return failure==='japan_exit'?1:0;
      }
      assert.equal(path.basename(script), 'georgia-local-live.mjs'); events.push('child:georgia');
      const report = {version: 1, kind: 'georgia-local-browser-v1', codeScope: GEORGIA_LOCAL_CODE_SCOPE,
        release: env.EXPECTED_RELEASE_SHA, nonce: env.VERIFICATION_NONCE,
        generationManifestSha256: candidate.generationManifestSha256, oracleSha256: hash(await fs.readFile(env.ORACLE_PATH)),
        georgiaTarget: {generationId: env.GEORGIA_GENERATION_ID, manifestSha256: env.GEORGIA_MANIFEST_SHA256},
        timingPolicy, speedGateRequired: false, speedPassed: null, timingObserved: true, passed: true,
        catalogPassed: true, filterPassed: failure !== 'browser', paginationPassed: true, sameCityDetailPassed: true,
        backNavigationPassed: true, emptyComplete: false, detailCase: 'priced', identityPassed: true,
        readOnlyBrowserFence: true, generationPinnedPassed: true, productionMutations: 0, directSupplierApiRequests: 0,
        unexpectedRequests: 0, apiRequests: 6, siteRequests: 50, elapsedMs: 1500, checkedAt: new Date().toISOString()};
      await fs.writeFile(env.OUTPUT, JSON.stringify(report)); return 0;
    }};
  const fixture = {fs, path, Buffer, Date, hash, georgia, use, session, plan, servingPlan: plan,
    root: directory, browserDirectory, browserEnv: {}, oraclePath, candidate, nonce,
    detailsPath: path.join(browserDirectory, 'details.json'), details: {version: 1, kind: 'georgia-code-browser-details-v1',
      passed: false, release: candidate.runtimeSha, nonce, generationManifestSha256: candidate.generationManifestSha256,
      timingPolicy, speedGateRequired: false, speedPassed: null, timingObserved: false,
      retainedChinaOraclePassed: true, unrelatedBrowserBenchmarksExecuted: false, oracleSha256: hash(oracle)},
    speedRaw: Buffer.from('existing non-Georgia speed fixture'), detailsRaw: Buffer.from('existing non-Georgia details fixture'),
    observedTiming: georgia, codeUpdate: true, timingPolicy, acceptedReceiptSha256: undefined,
    HASH: /^[a-f0-9]{64}$/, georgiaLocalLiveAcceptancePassed, isJapanSharedLinksProfile, japanSharedLinksLiveAcceptancePassed, isJapanDriveProfile, japanDriveLiveAcceptancePassed,
    isGeorgiaRecommendationsProfile,georgiaRecommendationsLiveAcceptancePassed,
    japanCountAcceptance, validateChinaGenerationReference,
    need(value, code) { if (!value) throw Error('china_daily_release_' + code); },
    decode(value) {
      assert.equal(typeof value, 'string'); assert(value.length <= 350000);
      const raw = Buffer.from(value, 'base64'); assert(raw.length > 0 && raw.length <= 256 * 1024);
      assert.equal(raw.toString('base64'), value); return raw;
    },
    async activeGuard() {
      authorityCalls++; events.push('guard');
      if (failure === 'authority' && authorityCalls === (drive ? 5 : japan ? 3 : 2)) throw Error('china_fixture_authority_lost');
    },
    async progress(phase) { events.push('phase:' + phase); logs.push({phase, market: 'china', applicationBuilds: 0}); },
  };
  const execute = new Function(...Object.keys(fixture), 'return async function() {\n' + browserBlock + finalBlock + '\n};')(...Object.values(fixture));
  return {execute, events, logs, candidate, acceptedCalls: () => acceptedCalls};
}

test('exact Georgia post-browser source emits bounded phases in authority, health, evidence, acceptance and receipt order', async t => {
  const fixture = await postBrowserFixture(t), result = await fixture.execute();
  assert.equal(result.kind, 'accepted');
  validateChinaGenerationReference({...fixture.candidate, proof: {
    kind: result.evidence.kind, hostReceiptBase64: result.evidence.hostReceiptBase64,
    hostReceiptSha256: result.evidence.hostReceiptSha256}}, {requireAccepted: true});
  assert.deepEqual(fixture.events, ['guard', 'phase:code_georgia_browser', 'child:georgia',
    'phase:code_georgia_browser_passed', 'phase:code_post_browser_authority', 'guard',
    'phase:code_post_browser_health', 'health', 'phase:code_browser_evidence', 'host:browser_evidence',
    'phase:code_browser_accept', 'host:accept', 'phase:code_host_receipt_validation', 'phase:code_host_receipt_validated']);
  assert.deepEqual(fixture.logs.map(row => row.phase), ['code_georgia_browser', ...phases]);
  for (const row of fixture.logs) assert.deepEqual(Object.keys(row).sort(), ['applicationBuilds', 'market', 'phase']);
  assert.doesNotMatch(JSON.stringify(fixture.logs), /PRIVATE|nonce|https:|receiptSha|sourceDescriptor/);
});
test('drive successor requires both Japanese and inherited recommendations live proofs before Georgia post-browser acceptance',
 {skip:!japanDriveBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{drive:true}),result=await fixture.execute();
  assert.equal(result.kind,'accepted');assert.equal(fixture.acceptedCalls(),1);
  const speed=JSON.parse(result.evidence.browserSpeedBytes),details=JSON.parse(result.evidence.browserDetailsBytes);
  assert.equal(speed.kind,'georgia-local-browser-v1');assert.equal(details.georgiaReportSha256,hash(result.evidence.browserSpeedBytes));
  assert.equal(details.japanSharedLinksRequired,true);assert.equal(details.japanDriveRequired,true);assert.equal(details.georgiaRecommendationsRequired,true);
  const binding={runtimeSha:driveExact.runtimeSha,nonce:details.nonce,generationManifestSha256:details.generationManifestSha256,
    oracleSha256:details.oracleSha256,georgiaTarget:details.georgiaTarget};
  for(const [name,check]of [['japanSharedLinks',japanSharedLinksLiveAcceptancePassed],['georgiaRecommendations',georgiaRecommendationsLiveAcceptancePassed],['japanDrive',japanDriveLiveAcceptancePassed]]){
    const raw=Buffer.from(details[name+'Report'],'base64');assert.equal(hash(raw),details[name+'ReportSha256']);
    assert.equal(check(JSON.parse(raw),binding),true);
  }
  assert.deepEqual(fixture.events,['guard','phase:code_georgia_browser','child:georgia','phase:code_georgia_browser_passed',
    'guard','phase:code_japan_shared_links_browser','child:japan','guard','phase:code_georgia_recommendations_browser','child:recommendations',
    'guard','phase:code_japan_drive_browser','child:drive',
    'phase:code_post_browser_authority','guard','phase:code_post_browser_health','health','phase:code_browser_evidence',
    'host:browser_evidence','phase:code_browser_accept','host:accept','phase:code_host_receipt_validation','phase:code_host_receipt_validated']);
  assert.doesNotMatch(JSON.stringify(fixture.logs),/PRIVATE|nonce|https:|receiptSha|sourceDescriptor/);
});
for(const failure of ['drive_browser','drive_exit','drive_source','drive_count','drive_budget'])
 test('drive-specific failure cannot reach host acceptance: '+failure,{skip:!japanDriveBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{drive:true,failure});
  await assert.rejects(fixture.execute(),{message:'china_daily_release_japan_drive_live_binding'});
  assert.equal(fixture.logs.at(-1).phase,'code_japan_drive_browser');assert.equal(fixture.acceptedCalls(),0);
  assert.equal(fixture.events.includes('child:japan'),true);assert.equal(fixture.events.includes('host:browser_evidence'),false);
 });
for(const failure of ['recommendations_browser','recommendations_exit','recommendations_source','recommendations_city',
 'recommendations_generation','recommendations_budget','recommendations_screenshot'])
 test('inherited recommendations failure cannot reach drive or host acceptance: '+failure,{skip:!japanDriveBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{drive:true,failure});
  await assert.rejects(fixture.execute(),{message:'china_daily_release_georgia_recommendations_'+
    (failure==='recommendations_screenshot'?'screenshot_bytes':'live_binding')});
  assert.equal(fixture.logs.at(-1).phase,'code_georgia_recommendations_browser');assert.equal(fixture.acceptedCalls(),0);
  assert.equal(fixture.events.includes('child:japan'),true);assert.equal(fixture.events.includes('child:drive'),false);
  assert.equal(fixture.events.includes('host:browser_evidence'),false);
 });

test('gallery successor preserves all Japanese and recommendations live proofs before Georgia post-browser acceptance',
 {skip:!georgiaGalleryBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{gallery:true}),result=await fixture.execute();
  assert.equal(result.kind,'accepted');assert.equal(fixture.acceptedCalls(),1);
  const speed=JSON.parse(result.evidence.browserSpeedBytes),details=JSON.parse(result.evidence.browserDetailsBytes);
  assert.equal(speed.kind,'georgia-local-browser-v1');assert.equal(details.georgiaReportSha256,hash(result.evidence.browserSpeedBytes));
  assert.equal(details.japanSharedLinksRequired,true);assert.equal(details.japanDriveRequired,true);assert.equal(details.georgiaRecommendationsRequired,true);
  const binding={runtimeSha:galleryExact.runtimeSha,nonce:details.nonce,generationManifestSha256:details.generationManifestSha256,
    oracleSha256:details.oracleSha256,georgiaTarget:details.georgiaTarget};
  for(const [name,check]of [['japanSharedLinks',japanSharedLinksLiveAcceptancePassed],['georgiaRecommendations',georgiaRecommendationsLiveAcceptancePassed],['japanDrive',japanDriveLiveAcceptancePassed]]){
    const raw=Buffer.from(details[name+'Report'],'base64');assert.equal(hash(raw),details[name+'ReportSha256']);
    assert.equal(check(JSON.parse(raw),binding),true);
  }
  assert.deepEqual(fixture.events,['guard','phase:code_georgia_browser','child:georgia','phase:code_georgia_browser_passed',
    'guard','phase:code_japan_shared_links_browser','child:japan','guard','phase:code_georgia_recommendations_browser','child:recommendations',
    'guard','phase:code_japan_drive_browser','child:drive',
    'phase:code_post_browser_authority','guard','phase:code_post_browser_health','health','phase:code_browser_evidence',
    'host:browser_evidence','phase:code_browser_accept','host:accept','phase:code_host_receipt_validation','phase:code_host_receipt_validated']);
  assert.doesNotMatch(JSON.stringify(fixture.logs),/PRIVATE|nonce|https:|receiptSha|sourceDescriptor/);
});
for(const failure of ['drive_browser','drive_exit','drive_source','drive_count','drive_budget'])
 test('gallery inherited drive failure cannot reach host acceptance: '+failure,{skip:!georgiaGalleryBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{gallery:true,failure});
  await assert.rejects(fixture.execute(),{message:'china_daily_release_japan_drive_live_binding'});
  assert.equal(fixture.logs.at(-1).phase,'code_japan_drive_browser');assert.equal(fixture.acceptedCalls(),0);
  assert.equal(fixture.events.includes('child:japan'),true);assert.equal(fixture.events.includes('host:browser_evidence'),false);
 });
for(const failure of ['recommendations_browser','recommendations_exit','recommendations_source','recommendations_city',
 'recommendations_generation','recommendations_budget','recommendations_screenshot'])
 test('gallery inherited recommendations failure cannot reach drive or host acceptance: '+failure,{skip:!georgiaGalleryBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{gallery:true,failure});
  await assert.rejects(fixture.execute(),{message:'china_daily_release_georgia_recommendations_'+
    (failure==='recommendations_screenshot'?'screenshot_bytes':'live_binding')});
  assert.equal(fixture.logs.at(-1).phase,'code_georgia_recommendations_browser');assert.equal(fixture.acceptedCalls(),0);
  assert.equal(fixture.events.includes('child:japan'),true);assert.equal(fixture.events.includes('child:drive'),false);
  assert.equal(fixture.events.includes('host:browser_evidence'),false);
 });

for(const failure of ['japan_browser','japan_exit'])
 test('gallery inherited shared-links failure cannot reach host acceptance: '+failure,{skip:!georgiaGalleryBindingReady()},async t=>{
  const fixture=await postBrowserFixture(t,{gallery:true,failure});
  await assert.rejects(fixture.execute(),{message:'china_daily_release_japan_shared_links_live_binding'});
  assert.equal(fixture.logs.at(-1).phase,'code_japan_shared_links_browser');assert.equal(fixture.acceptedCalls(),0);
  assert.equal(fixture.events.includes('child:recommendations'),false);assert.equal(fixture.events.includes('host:browser_evidence'),false);
 });

for (const [failure, lastPhase, code, acceptCalls] of [
  ['browser', 'code_georgia_browser', 'china_daily_release_georgia_live_binding', 0],
  ['authority', 'code_post_browser_authority', 'china_fixture_authority_lost', 0],
  ['health_transport', 'code_post_browser_health', 'china_daily_release_health_transport', 0],
  ['health_timeout', 'code_post_browser_health', 'china_daily_release_health_timeout', 0],
  ['health_json', 'code_post_browser_health', 'china_daily_release_health_json', 0],
  ['evidence_transport', 'code_browser_evidence', 'china_ssh_closed', 0],
  ['persistence', 'code_browser_evidence', 'china_daily_release_browser_persistence', 0],
  ['accept', 'code_browser_accept', 'china_host_browser_state', 1],
  ['receipt_checksum', 'code_host_receipt_validation', 'china_daily_release_host_acceptance', 1],
  ['receipt_identity', 'code_host_receipt_validation', 'china_state_host_binding', 1],
  ['receipt_browser', 'code_host_receipt_validation', 'china_daily_release_host_browser_binding', 1],
]) test('post-browser diagnostic stops at the original failed gate: ' + failure, async t => {
  const fixture = await postBrowserFixture(t, {failure});
  await assert.rejects(fixture.execute(), {message: code});
  assert.equal(fixture.logs.at(-1).phase, lastPhase);
  assert.equal(fixture.acceptedCalls(), acceptCalls);
  assert.equal(fixture.logs.some(row => row.phase === 'code_host_receipt_validated'), false);
  assert.doesNotMatch(JSON.stringify(fixture.logs), /PRIVATE|nonce|https:|receiptSha|sourceDescriptor/);
});

test('the non-Georgia tail keeps the prior operation order and emits no new phases', async t => {
  const fixture = await postBrowserFixture(t, {georgia: false}), result = await fixture.execute();
  assert.equal(result.kind, 'accepted');
  assert.deepEqual(fixture.events, ['guard', 'health', 'host:browser_evidence', 'host:accept']);
  assert.deepEqual(fixture.logs, []);
});

test('reviewed diagnostics reverse exactly while the historical installer and original acceptance gates remain frozen', () => {
  const expected = '66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9';
  assert.equal(hash(projectGeorgiaDailyRelease(source)), expected);
  assert.throws(() => projectGeorgiaDailyRelease(source.replace('isJapanDriveFamilyProfile as isJapanDriveProfile',
    'isUnreviewedDriveFamilyProfile as isJapanDriveProfile')), /Georgia gallery installer delta/);
  for (const phase of phases) assert.throws(() => projectGeorgiaDailyRelease(source.replace(phase, phase + '_unreviewed')),
    /Georgia diagnostics delta must match/);
  assert.throws(() => projectGeorgiaDailyRelease(source.replace('const signal = AbortSignal.timeout(15000)',
    'const signal = AbortSignal.timeout(15001)')), /Georgia diagnostics delta must match/);
  assert.throws(() => projectGeorgiaDailyRelease(source.replace("if (georgia) await progress('code_browser_accept')",
    "if (true) await progress('code_browser_accept')")), /Georgia diagnostics delta must match/);
  assert.notEqual(hash(projectGeorgiaDailyRelease(source.replace('need(saved?.saved === true', 'need(true || saved?.saved === true'))), expected);
  assert.notEqual(hash(projectGeorgiaDailyRelease(source.replace('validateChinaGenerationReference({...candidate, proof}, {requireAccepted: true});',
    'validateChinaGenerationReference({...candidate, proof});'))), expected);
});


test('Japan successor seals its own live proof while preserving every Georgia post-browser diagnostic and speed report',async t=>{
  const fixture=await postBrowserFixture(t,{japan:true}),result=await fixture.execute();
  assert.equal(result.kind,'accepted');assert.equal(fixture.acceptedCalls(),1);
  const speed=JSON.parse(result.evidence.browserSpeedBytes),details=JSON.parse(result.evidence.browserDetailsBytes);
  assert.equal(speed.kind,'georgia-local-browser-v1');assert.equal(details.georgiaReportSha256,hash(result.evidence.browserSpeedBytes));
  assert.equal(details.japanSharedLinksRequired,true);
  const raw=Buffer.from(details.japanSharedLinksReport,'base64'),report=JSON.parse(raw);
  assert.equal(raw.toString('base64'),details.japanSharedLinksReport);assert.equal(hash(raw),details.japanSharedLinksReportSha256);
  assert.equal(japanSharedLinksLiveAcceptancePassed(report,{runtimeSha:japanExact.runtimeSha,nonce:details.nonce,
    generationManifestSha256:details.generationManifestSha256,oracleSha256:details.oracleSha256}),true);
  assert.deepEqual(fixture.events,['guard','phase:code_georgia_browser','child:georgia','phase:code_georgia_browser_passed',
    'guard','phase:code_japan_shared_links_browser','child:japan','phase:code_post_browser_authority','guard',
    'phase:code_post_browser_health','health','phase:code_browser_evidence','host:browser_evidence',
    'phase:code_browser_accept','host:accept','phase:code_host_receipt_validation','phase:code_host_receipt_validated']);
  for(const row of fixture.logs)assert.deepEqual(Object.keys(row).sort(),['applicationBuilds','market','phase']);
  assert.doesNotMatch(JSON.stringify(fixture.logs),/PRIVATE|nonce|https:|receiptSha|sourceDescriptor/);
});
for(const [failure,lastPhase,code]of [
  ['japan_browser','code_japan_shared_links_browser','china_daily_release_japan_shared_links_live_binding'],
  ['japan_exit','code_japan_shared_links_browser','china_daily_release_japan_shared_links_live_binding'],
  ['authority','code_post_browser_authority','china_fixture_authority_lost'],
  ['health_timeout','code_post_browser_health','china_daily_release_health_timeout'],
  ['evidence_transport','code_browser_evidence','china_ssh_closed'],
])test('Japan live and inherited post-browser failures cannot reach host acceptance: '+failure,async t=>{
  const fixture=await postBrowserFixture(t,{japan:true,failure});
  await assert.rejects(fixture.execute(),{message:code});assert.equal(fixture.logs.at(-1).phase,lastPhase);
  assert.equal(fixture.acceptedCalls(),0);assert.equal(fixture.logs.some(row=>row.phase==='code_host_receipt_validated'),false);
  assert.doesNotMatch(JSON.stringify(fixture.logs),/PRIVATE|nonce|https:|receiptSha|sourceDescriptor/);
});
