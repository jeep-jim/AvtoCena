import {japanChassisPublicDtoPlan} from './helpers/japan-chassis-public-dto-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync, existsSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {preserveSharingRestorationLiveDiagnostic} from '../scripts/catalog-next/daily-release.mjs';
import {checkedSharingRestorationLiveDiagnostic, SHARING_RESTORATION_LIVE_DIAGNOSTIC_KIND,
  SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT} from '../scripts/catalog-next/sharing-restoration-live-adapter.mjs';
import {isRestoredSharingFamilyProfile, isSelectionUsabilityFamilyProfile,
  isJapanChassisReliabilityFamilyProfile as isJapanChassisReliabilityProfile,
  isSelectionSocialPreviewFamilyProfile as isSelectionSocialPreviewProfile,
  SELECTION_USABILITY_EXACT_SOURCE_PROOF, SELECTION_USABILITY_CODE_PATHS}
  from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {isJapanMiniRelatedCountProfile, JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
  JAPAN_MINI_RELATED_COUNT_CODE_PATHS} from '../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';
import {japanMiniRelatedCountLiveAcceptancePassed, JAPAN_MINI_RELATED_COUNT_CALCULATION}
  from '../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {SELECTION_USABILITY_LIVE_KIND, SELECTION_USABILITY_LIVE_SCOPE,
  checkedSelectionUsabilityDirectory, selectionUsabilityLiveAcceptancePassed}
  from '../scripts/catalog-next/selection-usability-live.mjs';
import {miniRelatedCountLiveReport} from './helpers/japan-mini-related-count-live-fixture.mjs';
import {sharingRestorationPlan} from './helpers/sharing-restoration-browser-fixture.mjs';
import {selectionCompatibilityPlan} from './helpers/selection-sharing-compatibility-fixture.mjs';
import {selectionPreviewPlan} from './helpers/selection-social-preview-fixture.mjs';
import {selectionEntryPlan} from './helpers/selection-entry-fixture.mjs';
import {JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,
  JAPAN_CHASSIS_RELIABILITY_CODE_PATHS} from '../scripts/catalog-next/japan-chassis-reliability-code-scope.mjs';
import {japanChassisReliabilityLiveAcceptancePassed, checkedJapanChassisReliabilityDirectory,
  JAPAN_CHASSIS_RELIABILITY_LIVE_KIND, JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE}
  from '../scripts/catalog-next/japan-chassis-reliability-live.mjs';
import {japanChassisSourceRecoveryPlan} from './helpers/japan-chassis-source-recovery-fixture.mjs';
import {japanChassisFixtureCompatibilityPlan} from './helpers/japan-chassis-fixture-compatibility-fixture.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const source = readFileSync(new URL('../scripts/catalog-next/daily-release.mjs', import.meta.url), 'utf8');
// Execute the actual publication block with offline capabilities, rather than a
// second implementation of its runner selection, binding or acceptance logic.
const startText = '          if (codeUpdate && (isJapanMiniRelatedCountProfile(servingPlan) || isSelectionSocialPreviewProfile(servingPlan))) {';
const endText = '          if (codeUpdate && !successor && JAPAN_BROWSER_CODE_SCOPES.has(plan.codeScope) && !isJapanMiniRelatedCountProfile(servingPlan)';
const start = source.indexOf(startText), end = source.indexOf(endText, start);
assert(start > 0 && end > start && source.indexOf(startText, start + 1) === -1);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const execute = new AsyncFunction('context', `
  const {codeUpdate, servingPlan, plan, candidate, nonce, browserEnv, browserDirectory, oraclePath, root,
    use, activeGuard, progress, fs, path, hash, need, isRestoredSharingFamilyProfile, isSelectionUsabilityFamilyProfile,
    isJapanMiniRelatedCountProfile, isSelectionSocialPreviewProfile, preserveSharingRestorationLiveDiagnostic,
    japanMiniRelatedCountLiveAcceptancePassed, selectionUsabilityLiveAcceptancePassed,
    isJapanChassisReliabilityProfile, japanChassisReliabilityLiveAcceptancePassed,
    JAPAN_BROWSER_REPORT_LIMIT, JAPAN_BROWSER_DETAILS_LIMIT} = context;
  let speedRaw = Buffer.from('preceding speed report');
  let detailsRaw = Buffer.from(JSON.stringify({previousDetailEvidence:true}));
  const detailsPath = path.join(browserDirectory, 'details.json');
  ${source.slice(start, end)}
  return {speedRaw, detailsRaw};
`);

const miniPlan = () => ({...JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
  runtimeFiles:[...JAPAN_MINI_RELATED_COUNT_CODE_PATHS], codeScope:'catalog-japan-stability-v1',
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
const usabilityPlan = () => ({...SELECTION_USABILITY_EXACT_SOURCE_PROOF,
  runtimeFiles:[...SELECTION_USABILITY_CODE_PATHS], codeScope:'catalog-japan-stability-v1',
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
const chassisPlan = () => ({...JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,
  runtimeFiles:[...JAPAN_CHASSIS_RELIABILITY_CODE_PATHS], codeScope:'catalog-japan-stability-v1',
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});

async function fixture(t, {plan=sharingRestorationPlan(), exit=1, passed=false, sidecar='valid',
  childError, mainMutation, codeUpdate=true, guardError, existingExport, usabilityExit=0, usabilityMutation,
  chassisExit=0, chassisMutation} = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sharing-restoration-live-release-'));
  t.after(() => fs.rm(directory, {recursive:true, force:true}));
  const root = path.join(directory, 'controller'), browserDirectory = path.join(directory, 'browser');
  await fs.mkdir(root); await fs.mkdir(browserDirectory);
  const oraclePath = path.join(browserDirectory, 'oracle.json'), oracle = Buffer.from('{"synthetic":true}\n');
  await fs.writeFile(oraclePath, oracle);
  const nonce = 'b'.repeat(32), candidate = {runtimeSha:plan.runtimeSha, generationManifestSha256:hash('synthetic-manifest')};
  const exportPath = path.join(root, 'catalog-next-sharing-restoration-live-diagnostic.json');
  const mainExportPath = path.join(root, 'catalog-next-japan-mini-related-count-live.json');
  const usabilityExportPath = path.join(root, 'catalog-next-selection-usability-live.json');
  const chassisExportPath = path.join(root, 'catalog-next-japan-chassis-reliability-live.json');
  if (existingExport !== undefined) await fs.writeFile(exportPath, existingExport);
  const calls = [], events = [];
  let writtenMain, writtenSidecar, writtenUsability, writtenChassis;
  const context = {codeUpdate, servingPlan:plan, plan, candidate, nonce, root, browserDirectory, oraclePath,
    browserEnv:{CHROME_BIN:'/synthetic/chrome', PLAYWRIGHT_MODULE:'/synthetic/playwright.mjs'},
    fs, path, hash, need(value, code) { if (!value) throw Error('china_daily_release_' + code); },
    isRestoredSharingFamilyProfile, isSelectionUsabilityFamilyProfile, isJapanMiniRelatedCountProfile, isSelectionSocialPreviewProfile,
    isJapanChassisReliabilityProfile,
    JAPAN_BROWSER_REPORT_LIMIT:256*1024, JAPAN_BROWSER_DETAILS_LIMIT:512*1024,
    async activeGuard() { events.push('guard'); if (guardError) throw guardError; },
    async progress(phase) { events.push(phase); },
    async preserveSharingRestorationLiveDiagnostic(options) {
      events.push('diagnostic'); return preserveSharingRestorationLiveDiagnostic(options);
    },
    japanMiniRelatedCountLiveAcceptancePassed(report) {
      events.push('acceptance'); return japanMiniRelatedCountLiveAcceptancePassed(report);
    },
    selectionUsabilityLiveAcceptancePassed(report, binding) {
      events.push('usability-acceptance'); return selectionUsabilityLiveAcceptancePassed(report, binding);
    },
    japanChassisReliabilityLiveAcceptancePassed(report, binding) {
      events.push('chassis-acceptance'); return japanChassisReliabilityLiveAcceptancePassed(report, binding);
    },
    use:{async runChild(options) {
      calls.push(options); events.push('child');
      if (path.basename(options.script) === 'japan-chassis-reliability-live.mjs') {
        const at = new Date().toISOString(), payload = {version:1, codes:['GK5', 'GS6'],
          observedAt:at, stale:false, complete:true}, body = JSON.stringify(payload);
        const report = {version:1, kind:JAPAN_CHASSIS_RELIABILITY_LIVE_KIND, codeScope:'catalog-japan-stability-v1',
          runtimeSha:candidate.runtimeSha, nonceSha256:hash(nonce), oracleSha256:hash(oracle),
          generationManifestSha256:candidate.generationManifestSha256, startedAt:at, finishedAt:at, passed:true,
          readOnly:true, responseSubstitution:false, productionMutations:0, directSupplierApiRequests:0,
          publicRequests:4, redirectResponses:0,
          checks:{scope:JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE, warmMatches:true,
            health:['before','after'].map(phase=>({phase, status:200, releaseSha:candidate.runtimeSha,
              calculationVersion:JAPAN_MINI_RELATED_COUNT_CALCULATION, capturedAt:at, bodySha256:hash('synthetic-health')})),
            directory:['first','warm'].map(phase=>checkedJapanChassisReliabilityDirectory(payload,
              {phase, status:200, bodySha256:hash(body), responseBytes:Buffer.byteLength(body), capturedAt:at}))}};
        if (chassisMutation) chassisMutation(report);
        writtenChassis = Buffer.from(JSON.stringify(report) + '\n');
        await fs.writeFile(options.env.OUTPUT, writtenChassis);
        return chassisExit;
      }
      if (path.basename(options.script) === 'selection-usability-live.mjs') {
        const at = new Date().toISOString(), payload = {version:1, codes:['JF1', 'JF2'],
          observedAt:at, stale:false, complete:true}, body = JSON.stringify(payload);
        const report = {version:1, kind:SELECTION_USABILITY_LIVE_KIND, codeScope:'catalog-japan-stability-v1',
          runtimeSha:candidate.runtimeSha, nonceSha256:hash(nonce), oracleSha256:hash(oracle),
          generationManifestSha256:candidate.generationManifestSha256, startedAt:at, finishedAt:at, passed:true,
          readOnly:true, responseSubstitution:false, productionMutations:0, directSupplierApiRequests:0,
          publicRequests:4, redirectResponses:0,
          checks:{scope:SELECTION_USABILITY_LIVE_SCOPE, warmMatches:true,
            health:['before','after'].map(phase=>({phase, status:200, releaseSha:candidate.runtimeSha,
              calculationVersion:JAPAN_MINI_RELATED_COUNT_CALCULATION, capturedAt:at, bodySha256:hash('synthetic-health')})),
            directory:['first','warm'].map(phase=>checkedSelectionUsabilityDirectory(payload,
              {phase, status:200, bodySha256:hash(body), responseBytes:Buffer.byteLength(body), capturedAt:at}))}};
        if (usabilityMutation) usabilityMutation(report);
        writtenUsability = Buffer.from(JSON.stringify(report) + '\n');
        await fs.writeFile(options.env.OUTPUT, writtenUsability);
        return usabilityExit;
      }
      const at = new Date().toISOString(), report = miniRelatedCountLiveReport(at);
      Object.assign(report, {release:candidate.runtimeSha, nonce, oracleSha256:hash(oracle), passed});
      for (const row of report.checks.health) row.releaseSha = candidate.runtimeSha;
      if (!passed) report.error = {stage:'preconditions', code:'japan_mini_live_check_failed', timeout:false};
      if (mainMutation) mainMutation(report);
      writtenMain = Buffer.from(JSON.stringify(report) + '\n');
      await fs.writeFile(options.env.OUTPUT, writtenMain);
      const diagnostic = {version:1, kind:SHARING_RESTORATION_LIVE_DIAGNOSTIC_KIND,
        runtimeSha:candidate.runtimeSha, nonceSha256:hash(nonce), oracleSha256:hash(oracle),
        generationManifestSha256:candidate.generationManifestSha256,
        mainReportSha256:hash(writtenMain), mainReportBytes:writtenMain.length,
        mainReportCheckedAt:at, startedAt:at, finishedAt:at,
        failure:{stage:'preconditions', phase:'launch', phaseCompleted:false, viewportWidth:null, timeout:false},
        viewports:[]};
      if (sidecar === 'extra') diagnostic.privateBody = 'PRIVATE_CONTENT';
      if (sidecar === 'wrong-main-hash') diagnostic.mainReportSha256 = '0'.repeat(64);
      if (sidecar === 'wrong-main-bytes') diagnostic.mainReportBytes++;
      if (sidecar === 'wrong-nonce') diagnostic.nonceSha256 = '0'.repeat(64);
      if (sidecar === 'wrong-runtime') diagnostic.runtimeSha = '0'.repeat(40);
      if (sidecar === 'stale') diagnostic.startedAt = '2000-01-01T00:00:00.000Z';
      writtenSidecar = sidecar === 'malformed' ? Buffer.from('{')
        : sidecar === 'oversized' ? Buffer.alloc(SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT + 1, 32)
        : Buffer.from(JSON.stringify(diagnostic));
      const target = options.env.SHARING_RESTORATION_LIVE_DIAGNOSTIC_OUTPUT;
      if (target && sidecar !== 'none') {
        if (sidecar === 'directory') await fs.mkdir(target);
        else if (sidecar === 'symlink') {
          const privateFile = path.join(directory, 'private-sidecar.json');
          await fs.writeFile(privateFile, writtenSidecar); await fs.symlink(privateFile, target);
        } else await fs.writeFile(target, writtenSidecar);
      }
      if (childError) throw childError;
      return exit;
    }},
  };
  return {root, calls, events, exportPath, mainExportPath, usabilityExportPath, chassisExportPath, context,
    run:() => execute(context), main:() => writtenMain, sidecar:() => writtenSidecar,
    usability:() => writtenUsability, chassis:() => writtenChassis};
}

for(const [profileName,profilePlan] of [['c07 chassis',chassisPlan],['4aa source recovery',japanChassisSourceRecoveryPlan],['1b7 fixture compatibility',japanChassisFixtureCompatibilityPlan],['public DTO',japanChassisPublicDtoPlan]]) {
test(profileName+' requires the ordered MINI, N BOX and FIT reports without replacing earlier evidence', async t => {
  const f = await fixture(t, {plan:profilePlan(), passed:true, exit:0});
  const result = await f.run(), details = JSON.parse(result.detailsRaw);
  assert.deepEqual(f.calls.map(call=>path.basename(call.script)),
    ['sharing-restoration-live.mjs', 'selection-usability-live.mjs', 'japan-chassis-reliability-live.mjs']);
  assert.deepEqual(f.events, ['guard', 'code_japan_mini_related_count_browser', 'child', 'diagnostic', 'acceptance',
    'guard', 'code_selection_chassis_live', 'child', 'usability-acceptance',
    'guard', 'code_japan_fit_chassis_live', 'child', 'chassis-acceptance']);
  assert.deepEqual(f.calls[2].env, {...f.context.browserEnv, ORACLE_PATH:f.context.oraclePath,
    EXPECTED_RELEASE_SHA:f.context.candidate.runtimeSha, VERIFICATION_NONCE:f.context.nonce,
    OUTPUT:path.join(f.context.browserDirectory, 'japan-chassis-reliability-live.json')});
  assert.deepEqual(result.speedRaw, f.main());
  assert.equal(details.previousDetailEvidence, true);
  for (const [prefix, raw, file] of [['japan', f.main(), f.mainExportPath],
    ['selectionUsability', f.usability(), f.usabilityExportPath],
    ['japanChassisReliability', f.chassis(), f.chassisExportPath]]) {
    assert.equal(details[prefix+'ReportBase64'], raw.toString('base64'));
    assert.equal(details[prefix+'ReportSha256'], hash(raw));
    assert.deepEqual(await fs.readFile(file), raw);
    assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
  }
  assert.equal(JSON.parse(await fs.readFile(f.exportPath)).mainReportSha256, hash(f.main()));
});

for (const [name, options, error, count] of [
  ['MINI', {passed:false}, 'japan_mini_related_count_live', 1],
  ['N BOX', {usabilityMutation:r=>{r.passed=false;}}, 'selection_usability_live', 2],
  ['FIT exit', {chassisExit:1}, 'japan_chassis_reliability_live', 3],
  ['FIT pass flag', {chassisMutation:r=>{r.passed=false;}}, 'japan_chassis_reliability_live', 3],
  ['FIT GS6 proof', {chassisMutation:r=>{r.checks.directory[0].requiredCodePresent=false;}}, 'japan_chassis_reliability_live', 3],
  ['FIT binding', {chassisMutation:r=>{r.runtimeSha='0'.repeat(40);}}, 'japan_chassis_reliability_live', 3],
  ['FIT failure metadata cannot coexist with acceptance', {chassisMutation:r=>{r.error={stage:'directory_first',code:'response_status',timeout:false,
    response:{siteStatus:503,bodyState:'complete',reason:'invalid_response'}};}}, 'japan_chassis_reliability_live', 3],
]) test(profileName+' stops when required evidence fails: '+name, async t => {
  const f = await fixture(t, {plan:profilePlan(), exit:0, passed:true, ...options});
  await assert.rejects(f.run(), {message:'china_daily_release_'+error});
  assert.equal(f.calls.length, count);
  if (count<3) assert.equal(existsSync(f.chassisExportPath), false);
  else {
    const details=JSON.parse(await fs.readFile(path.join(f.context.browserDirectory,'details.json')));
    assert.equal(details.japanReportSha256, hash(f.main()));
    assert.equal(details.selectionUsabilityReportSha256, hash(f.usability()));
    assert.equal(Object.hasOwn(details,'japanChassisReliabilityReportBase64'), false);
  }
});
}

test('only the exact restoration selects the additive runner and hashed bounded sidecar', async t => {
  const f = await fixture(t);
  await assert.rejects(f.run(), {message:'china_daily_release_japan_mini_related_count_live'});
  assert.equal(f.calls.length, 1);
  assert.equal(path.basename(f.calls[0].script), 'sharing-restoration-live.mjs');
  assert.deepEqual(f.calls[0].args, []);
  assert.equal(f.calls[0].env.SHARING_RESTORATION_LIVE_DIAGNOSTIC_OUTPUT,
    path.join(f.context.browserDirectory, 'sharing-restoration-live-diagnostic.json'));
  assert.deepEqual(f.events, ['guard', 'code_japan_mini_related_count_browser', 'child', 'diagnostic']);
  const raw = await fs.readFile(f.exportPath), diagnostic = JSON.parse(raw);
  assert.equal(raw.toString(), JSON.stringify(diagnostic) + '\n');
  assert.equal((await fs.stat(f.exportPath)).mode & 0o777, 0o600);
  assert.equal(diagnostic.mainReportSha256, hash(f.main()));
  assert.equal(diagnostic.mainReportBytes, f.main().length);
  assert.equal(diagnostic.nonceSha256, hash(f.context.nonce));
  assert(!raw.includes(f.context.nonce)); assert(!raw.includes('PRIVATE_CONTENT'));
  assert.deepEqual(await fs.readFile(f.mainExportPath), f.main());
  checkedSharingRestorationLiveDiagnostic(diagnostic, {release:f.context.candidate.runtimeSha,
    nonceSha256:hash(f.context.nonce), oracleSha256:hash(await fs.readFile(f.context.oraclePath)),
    generationManifestSha256:f.context.candidate.generationManifestSha256,
    mainReportSha256:hash(f.main()), mainReportBytes:f.main().length,
    startedAt:Date.parse(diagnostic.startedAt), finishedAt:Date.now()});
});

for (const makePlan of [miniPlan, selectionPreviewPlan, selectionCompatibilityPlan])
test('accepted predecessor keeps the original live runner, environment and acceptance: ' + makePlan.name, async t => {
  const f = await fixture(t, {plan:makePlan(), exit:0, passed:true});
  const result = await f.run();
  assert.equal(path.basename(f.calls[0].script), 'japan-mini-related-count-live.mjs');
  assert.deepEqual(f.calls[0].args, []);
  assert.equal(Object.hasOwn(f.calls[0].env, 'SHARING_RESTORATION_LIVE_DIAGNOSTIC_OUTPUT'), false);
  assert.equal(f.events.includes('diagnostic'), false); assert.equal(existsSync(f.exportPath), false);
  assert.deepEqual(result.speedRaw, f.main());
  assert.equal(JSON.parse(result.detailsRaw).japanReportBase64, f.main().toString('base64'));
});

test('near matches and non-code cycles cannot select the restoration diagnostic runner', async t => {
  const mutations = [p=>p.runtimeSha='0'.repeat(40), p=>p.runtimeTree='0'.repeat(40),
    p=>p.runtimeDiffSha256='0'.repeat(64), p=>p.runtimeFiles.pop(),
    p=>p.acceptancePolicy='other', p=>p.countAcceptance='other'];
  for (const mutate of mutations) {
    const plan=sharingRestorationPlan(); mutate(plan);
    const f = await fixture(t, {plan}); await f.run();
    assert.deepEqual(f.calls, []); assert.equal(existsSync(f.exportPath), false);
  }
  const f = await fixture(t, {codeUpdate:false}); await f.run(); assert.deepEqual(f.calls, []);
});

test('the existing foreground guard still prevents the child and all diagnostic work', async t => {
  const guardError=Error('synthetic guard failure'), f=await fixture(t, {guardError});
  await assert.rejects(f.run(), error=>error===guardError);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.events, ['guard']);
});

for (const [exit, passed] of [[0,false], [1,true]])
test(`the unchanged exit plus live-acceptance gate rejects exit=${exit}, passed=${passed}`, async t => {
  const f=await fixture(t, {exit, passed});
  await assert.rejects(f.run(), {message:'china_daily_release_japan_mini_related_count_live'});
  assert.deepEqual(await fs.readFile(f.mainExportPath), f.main());
});

for (const [key, value] of [['release','0'.repeat(40)], ['nonce','0'.repeat(32)],
  ['generationManifestSha256','0'.repeat(64)], ['oracleSha256','0'.repeat(64)],
  ['countAcceptance','other'], ['codeScope','other'], ['checkedAt','2000-01-01T00:00:00.000Z']])
test('a diagnostic cannot waive the original main report binding: ' + key, async t => {
  const f=await fixture(t, {mainMutation:report=>report[key]=value});
  await assert.rejects(f.run(), {message:'china_daily_release_japan_mini_related_count_live_binding'});
  assert.equal(existsSync(f.mainExportPath), false);
});

for (const sidecar of ['none', 'malformed', 'extra', 'oversized', 'wrong-main-hash', 'wrong-main-bytes',
  'wrong-nonce', 'wrong-runtime', 'stale', 'symlink', 'directory'])
test('invalid or unavailable sidecar cannot change either main outcome: ' + sidecar, async t => {
  const failure=await fixture(t, {sidecar});
  await assert.rejects(failure.run(), {message:'china_daily_release_japan_mini_related_count_live'});
  assert.equal(existsSync(failure.exportPath), false);
  const success=await fixture(t, {sidecar, passed:true, exit:0});
  const result=await success.run();
  assert.equal(existsSync(success.exportPath), false);
  assert.deepEqual(result.speedRaw, success.main());
});

test('existing export bytes and original thrown child error are preserved', async t => {
  const childError=Error('synthetic child failure'), previous=Buffer.from('existing report');
  const f=await fixture(t, {childError, existingExport:previous});
  await assert.rejects(f.run(), error=>error===childError);
  assert.deepEqual(await fs.readFile(f.exportPath), previous);
  assert.equal(existsSync(f.mainExportPath), false);
});

for (const [profileName,profilePlan] of [['usability',usabilityPlan],['staff entry',selectionEntryPlan]]) {
test(profileName+' keeps restoration evidence and adds the bound chassis report', async t => {
  const f = await fixture(t, {plan:profilePlan(), passed:true, exit:0});
  const result = await f.run(), details = JSON.parse(result.detailsRaw);
  assert.deepEqual(f.calls.map(call=>path.basename(call.script)), ['sharing-restoration-live.mjs', 'selection-usability-live.mjs']);
  assert.deepEqual(f.events, ['guard', 'code_japan_mini_related_count_browser', 'child', 'diagnostic', 'acceptance',
    'guard', 'code_selection_chassis_live', 'child', 'usability-acceptance']);
  assert.deepEqual(f.calls[1].args, []);
  assert.deepEqual(f.calls[1].env, {...f.context.browserEnv, ORACLE_PATH:f.context.oraclePath,
    EXPECTED_RELEASE_SHA:f.context.candidate.runtimeSha, VERIFICATION_NONCE:f.context.nonce,
    OUTPUT:path.join(f.context.browserDirectory, 'selection-usability-live.json')});
  assert.deepEqual(result.speedRaw, f.main());
  assert.equal(details.previousDetailEvidence, true);
  assert.equal(details.japanReportBase64, f.main().toString('base64'));
  assert.equal(details.japanReportSha256, hash(f.main()));
  assert.equal(details.selectionUsabilityReportBase64, f.usability().toString('base64'));
  assert.equal(details.selectionUsabilityReportSha256, hash(f.usability()));
  assert.equal(JSON.parse(await fs.readFile(f.exportPath)).mainReportSha256, hash(f.main()));
  assert.deepEqual(await fs.readFile(f.mainExportPath), f.main());
  assert.deepEqual(await fs.readFile(f.usabilityExportPath), f.usability());
  assert.equal((await fs.stat(f.usabilityExportPath)).mode & 0o777, 0o600);
});

for (const [exit, passed] of [[0,false], [1,true]])
test(`${profileName} still stops at the original main gate for exit=${exit}, passed=${passed}`, async t => {
  const f = await fixture(t, {plan:profilePlan(), exit, passed});
  await assert.rejects(f.run(), {message:'china_daily_release_japan_mini_related_count_live'});
  assert.deepEqual(f.calls.map(call=>path.basename(call.script)), ['sharing-restoration-live.mjs']);
  assert.deepEqual(await fs.readFile(f.mainExportPath), f.main());
  assert.equal(existsSync(f.exportPath), true);
  assert.equal(existsSync(f.usabilityExportPath), false);
});

for (const [name, options] of [
  ['exit', {usabilityExit:1}],
  ['passed', {usabilityMutation:report=>{report.passed=false;}}],
  ...['runtimeSha','nonceSha256','oracleSha256','generationManifestSha256'].map(key=>[key,
    {usabilityMutation:report=>{report[key]='0'.repeat(key==='runtimeSha'?40:64);}}]),
  ['warm mismatch', {usabilityMutation:report=>{report.checks.directory[1].codesCount++;}}],
  ['incomplete directory', {usabilityMutation:report=>{report.checks.directory[0].complete=false;}}],
])
test(profileName+' cannot publish when additional chassis evidence fails: ' + name, async t => {
  const f = await fixture(t, {plan:profilePlan(), passed:true, exit:0, ...options});
  await assert.rejects(f.run(), {message:'china_daily_release_selection_usability_live'});
  assert.equal(f.calls.length, 2);
  assert.deepEqual(await fs.readFile(f.mainExportPath), f.main());
  assert.deepEqual(await fs.readFile(f.usabilityExportPath), f.usability());
  const persisted = JSON.parse(await fs.readFile(path.join(f.context.browserDirectory, 'details.json')));
  assert.equal(persisted.japanReportBase64, f.main().toString('base64'));
  assert.equal(Object.hasOwn(persisted, 'selectionUsabilityReportBase64'), false);
});

test(profileName+' near identities and non-code cycles cannot reach either additive runner', async t => {
  for (const mutate of [p=>p.runtimeSha='0'.repeat(40), p=>p.runtimeTree='0'.repeat(40),
    p=>p.retainedRuntime='0'.repeat(40), p=>p.runtimeDiffSha256='0'.repeat(64),
    p=>p.runtimeFiles.pop(), p=>p.runtimeFiles.push(p.runtimeFiles[0]),
    p=>p.acceptancePolicy='other', p=>p.countAcceptance='other']) {
    const plan=profilePlan(); mutate(plan);
    const f=await fixture(t, {plan, passed:true, exit:0}); await f.run();
    assert.deepEqual(f.calls, []);
    assert.equal(existsSync(f.mainExportPath), false);
    assert.equal(existsSync(f.usabilityExportPath), false);
  }
  const f=await fixture(t, {plan:profilePlan(), codeUpdate:false});
  await f.run(); assert.deepEqual(f.calls, []);
});

}
