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
import {isSharingRestorationProfile, isSelectionSocialPreviewFamilyProfile as isSelectionSocialPreviewProfile}
  from '../scripts/catalog-next/sharing-restoration-code-scope.mjs';
import {isJapanMiniRelatedCountProfile, JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
  JAPAN_MINI_RELATED_COUNT_CODE_PATHS} from '../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';
import {japanMiniRelatedCountLiveAcceptancePassed} from '../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {miniRelatedCountLiveReport} from './helpers/japan-mini-related-count-live-fixture.mjs';
import {sharingRestorationPlan} from './helpers/sharing-restoration-browser-fixture.mjs';
import {selectionCompatibilityPlan} from './helpers/selection-sharing-compatibility-fixture.mjs';
import {selectionPreviewPlan} from './helpers/selection-social-preview-fixture.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const source = readFileSync(new URL('../scripts/catalog-next/daily-release.mjs', import.meta.url), 'utf8');
// Execute the actual publication block with offline capabilities, rather than a
// second implementation of its runner selection, binding or acceptance logic.
const startText = '          if (codeUpdate && (isJapanMiniRelatedCountProfile(servingPlan) || isSelectionSocialPreviewProfile(servingPlan))) {';
const endText = '          if (codeUpdate && JAPAN_BROWSER_CODE_SCOPES.has(plan.codeScope) && !isJapanMiniRelatedCountProfile(servingPlan)';
const start = source.indexOf(startText), end = source.indexOf(endText, start);
assert(start > 0 && end > start && source.indexOf(startText, start + 1) === -1);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const execute = new AsyncFunction('context', `
  const {codeUpdate, servingPlan, plan, candidate, nonce, browserEnv, browserDirectory, oraclePath, root,
    use, activeGuard, progress, fs, path, hash, need, isSharingRestorationProfile,
    isJapanMiniRelatedCountProfile, isSelectionSocialPreviewProfile, preserveSharingRestorationLiveDiagnostic,
    japanMiniRelatedCountLiveAcceptancePassed, JAPAN_BROWSER_REPORT_LIMIT, JAPAN_BROWSER_DETAILS_LIMIT} = context;
  let speedRaw = Buffer.from('preceding speed report');
  let detailsRaw = Buffer.from(JSON.stringify({previousDetailEvidence:true}));
  const detailsPath = path.join(browserDirectory, 'details.json');
  ${source.slice(start, end)}
  return {speedRaw, detailsRaw};
`);

const miniPlan = () => ({...JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
  runtimeFiles:[...JAPAN_MINI_RELATED_COUNT_CODE_PATHS], codeScope:'catalog-japan-stability-v1',
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});

async function fixture(t, {plan=sharingRestorationPlan(), exit=1, passed=false, sidecar='valid',
  childError, mainMutation, codeUpdate=true, guardError, existingExport} = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sharing-restoration-live-release-'));
  t.after(() => fs.rm(directory, {recursive:true, force:true}));
  const root = path.join(directory, 'controller'), browserDirectory = path.join(directory, 'browser');
  await fs.mkdir(root); await fs.mkdir(browserDirectory);
  const oraclePath = path.join(browserDirectory, 'oracle.json'), oracle = Buffer.from('{"synthetic":true}\n');
  await fs.writeFile(oraclePath, oracle);
  const nonce = 'b'.repeat(32), candidate = {runtimeSha:plan.runtimeSha, generationManifestSha256:hash('synthetic-manifest')};
  const exportPath = path.join(root, 'catalog-next-sharing-restoration-live-diagnostic.json');
  const mainExportPath = path.join(root, 'catalog-next-japan-mini-related-count-live.json');
  if (existingExport !== undefined) await fs.writeFile(exportPath, existingExport);
  const calls = [], events = [];
  let writtenMain, writtenSidecar;
  const context = {codeUpdate, servingPlan:plan, plan, candidate, nonce, root, browserDirectory, oraclePath,
    browserEnv:{CHROME_BIN:'/synthetic/chrome', PLAYWRIGHT_MODULE:'/synthetic/playwright.mjs'},
    fs, path, hash, need(value, code) { if (!value) throw Error('china_daily_release_' + code); },
    isSharingRestorationProfile, isJapanMiniRelatedCountProfile, isSelectionSocialPreviewProfile,
    JAPAN_BROWSER_REPORT_LIMIT:256*1024, JAPAN_BROWSER_DETAILS_LIMIT:512*1024,
    async activeGuard() { events.push('guard'); if (guardError) throw guardError; },
    async progress(phase) { events.push(phase); },
    async preserveSharingRestorationLiveDiagnostic(options) {
      events.push('diagnostic'); return preserveSharingRestorationLiveDiagnostic(options);
    },
    japanMiniRelatedCountLiveAcceptancePassed(report) {
      events.push('acceptance'); return japanMiniRelatedCountLiveAcceptancePassed(report);
    },
    use:{async runChild(options) {
      calls.push(options); events.push('child');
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
  return {root, calls, events, exportPath, mainExportPath, context,
    run:() => execute(context), main:() => writtenMain, sidecar:() => writtenSidecar};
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
