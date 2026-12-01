import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import * as scope from '../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';
import {japanMiniRelatedCountFixtureProofPassed} from '../scripts/catalog-next/japan-mini-related-count-browser.mjs';
import {selectionCitySharingSourceProofPassed, SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF}
  from '../scripts/catalog-next/selection-city-sharing-code-scope.mjs';

const root = new URL('../', import.meta.url);
const read = name => fs.readFile(new URL(name, root));
const json = async name => JSON.parse(await read(name));
const hash = value => createHash('sha256').update(value).digest('hex');
const frozen = await json('tests/fixtures/catalog-next/release83-serving-plans.json');
const accepted = frozen.servingPlans[1];
const plan = () => ({...accepted, retainedRuntime:scope.JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME,
  runtimeFiles:[...scope.JAPAN_MINI_RELATED_COUNT_CODE_PATHS],
  ...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256']
    .map(key => [key, scope.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF[key]]))});
const fixtureProof = () => ({version:1, kind:'japan-mini-related-count-fixture-proof-v1', passed:true,
  runtimeSha:plan().runtimeSha, runtimeTree:plan().runtimeTree, offlineFixtures:true, externalRequests:0,
  pageErrors:0, realMessengerDeliveryTested:false,
  reports:Object.fromEntries([
    ['city','prepared-china-detail-city-browser-v1',12,24],
    ['sharing','dealer-selection-sharing-browser-v1',4,0],
    ['sanctions','japan-sanctions-guide-successor-browser-v1',4,28],
    ['corrections','japan-mini-related-count-browser-v1',2,2],
  ].map(([name,contract,caseCount,screenshotCount]) => [name, {contract,caseCount,screenshotCount,
    bytes:100,sha256:hash('synthetic report:'+name),screenshotManifestSha256:hash('synthetic screenshots:'+name)}]))});

test('MINI/count starts from exact accepted R5 without repinning historical selection authority', async () => {
  assert.equal(hash(await read('tests/fixtures/catalog-next/release83-serving-plans.json')),
    'a657d3db7f5b9a34760f3156edde29fa4359b791267556a35dbe500f2b588888');
  assert.equal(hash(await read('scripts/catalog-next/selection-city-sharing-code-scope.mjs')),
    '232355c9306ca809b9e7b86a63ada14fe031d3116135706af94ca19ab0c6b64d');
  assert.equal(accepted.runtimeSha, '27558a99671fadc349669e9b4ad2e1010fbb6dd0');
  assert.equal(accepted.runtimeTree, '228bf40f83fe88edb0b623e9331e8604e2a7e04f');
  assert.equal(scope.JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME, accepted.runtimeSha);
  assert.equal(scope.JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE,
    'sha256:be0ce5d72a55eb2d19e656129547746e08f7bf953dd9de50db0b46b81ca6c887');
  assert(selectionCitySharingSourceProofPassed(SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, accepted));
  assert.deepEqual(await json('.github/operations/catalog-next/china-plan.json'), frozen.pricingPlan);
  assert.equal(scope.isJapanMiniRelatedCountProfile(accepted), false);
  assert.equal(scope.japanMiniRelatedCountSourceProofPassed(SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, plan()), false);
});

test('MINI/count retains the complete seventeen-gate vector and exact inherited compatibility files', () => {
  const names=Object.keys(gates).filter(name=>name.endsWith('Required'));
  assert.equal(names.length,17);
  const falseFlags=new Set(['japanExactCountRequired','japanSourceBoundedIncrementalRequired']);
  for (const name of names) assert.equal(gates[name](accepted),!falseFlags.has(name),name);
  if (scope.japanMiniRelatedCountBindingReady()) {
    assert.equal(gates.isExactJapanStabilityScope(plan()),true);
    for (const name of names) assert.equal(gates[name](plan()),gates[name](accepted),name);
    const compatibility=gates.japanStabilityCompatibilityPaths(plan());
    for (const path of [...gates.japanStabilityCompatibilityPaths(accepted),...plan().runtimeFiles])
      assert(compatibility.includes(path),path);
    assert(scope.japanMiniRelatedCountSourceProofPassed(scope.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,plan()));
    assert.equal(hash(JSON.stringify(scope.JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES)),
      scope.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.manifestSha256);
  } else {
    assert.equal(gates.isExactJapanStabilityScope(plan()),false);
    for (const name of names) assert.throws(()=>gates[name](plan()),/scope/);
    assert.equal(scope.japanMiniRelatedCountSourceProofPassed(scope.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,plan()),false);
  }
});

test('MINI/count rejects altered source identities, path sets and proof fields before any Git reads', async () => {
  let calls=0;
  const git=async()=>{calls++;throw Error('unexpected_git');};
  const mutations=[
    p=>p.runtimeSha='d'.repeat(40),p=>p.runtimeTree='e'.repeat(40),p=>p.runtimeDiffSha256='f'.repeat(64),
    p=>p.retainedRuntime=accepted.retainedRuntime,p=>p.acceptancePolicy='caller-selected',
    p=>delete p.countAcceptance,p=>p.runtimeFiles.push('apps/web/lib/engine.ts'),
    p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.pop(),
  ];
  for (const mutate of mutations) {
    const bad=structuredClone(plan());mutate(bad);
    assert.equal(scope.isJapanMiniRelatedCountProfile(bad),false);
    assert.equal(gates.isExactJapanStabilityScope(bad),false);
    await assert.rejects(scope.verifyJapanMiniRelatedCountReviewedSource({git,plan:bad}),/reviewed_release/);
  }
  for (const key of Object.keys(scope.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF))
    assert.equal(scope.japanMiniRelatedCountSourceProofPassed({...scope.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,[key]:undefined},plan()),false,key);
  assert.equal(calls,0);
});

test('MINI/count fixture aggregate requires new corrections and every retained R5 browser proof', () => {
  const valid=fixtureProof();
  assert.equal(japanMiniRelatedCountFixtureProofPassed(valid,plan()),scope.japanMiniRelatedCountBindingReady());
  for (const mutate of [p=>delete p.reports.corrections,p=>delete p.reports.city,p=>delete p.reports.sharing,
    p=>delete p.reports.sanctions,p=>p.reports.corrections.screenshotCount=1,
    p=>p.reports.corrections.contract='dealer-selection-sharing-browser-v1',p=>p.offlineFixtures=false,
    p=>p.externalRequests=1,p=>p.externalRequests=false,p=>p.pageErrors=1,p=>p.realMessengerDeliveryTested=true,
    p=>p.runtimeSha=accepted.runtimeSha,p=>p.reports.city.bytes=0,p=>p.reports.sharing.sha256='invalid']) {
    const bad=fixtureProof();mutate(bad);
    assert.equal(japanMiniRelatedCountFixtureProofPassed(bad,plan()),false);
  }
});

test('Python independently agrees on the new source and aggregate fixture authority and preserves R5', () => {
  const source=`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('mini_host',sys.argv[1]);h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof']
assert h.selection_city_sharing_source_proof_passed(h.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF,d['accepted'])
assert h.japan_mini_related_count_binding_ready()==d['bound']
assert h.japan_mini_related_count_source_proof_passed(h.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,p)==d['bound']
assert h.japan_mini_related_count_fixture_proof_passed(proof,p)==d['bound']
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','countAcceptance','acceptancePolicy'):
 bad=dict(p);bad[key]='changed'
 assert not h.japan_mini_related_count_source_proof_passed(h.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,bad)
for name in ('corrections','city','sharing','sanctions'):
 bad=json.loads(json.dumps(proof));del bad['reports'][name]
 assert not h.japan_mini_related_count_fixture_proof_passed(bad,p)
for key,value in [('externalRequests',False),('pageErrors',1),('offlineFixtures',False),('realMessengerDeliveryTested',True)]:
 bad=dict(proof);bad[key]=value
 assert not h.japan_mini_related_count_fixture_proof_passed(bad,p)
print(json.dumps({'preservedR5':True,'bound':d['bound'],'negativeCasesPassed':True}))
`;
  const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('scripts/catalog-next/release-host.py',root))],
    {input:JSON.stringify({plan:plan(),accepted,proof:fixtureProof(),bound:scope.japanMiniRelatedCountBindingReady()}),encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),{preservedR5:true,bound:scope.japanMiniRelatedCountBindingReady(),negativeCasesPassed:true});
});

test('MINI/count workflows run its exact offline UI matrix and preserve all existing gates before build', async () => {
  for (const filename of ['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']) {
    const text=String(await read('.github/workflows/'+filename));
    assert(text.includes("'japan_mini_related_count_required=' + isJapanMiniRelatedCountProfile(plan)"));
    assert(text.includes("if: steps.photo_scope.outputs.japan_mini_related_count_required == 'true'"));
    assert(text.includes('node tests/browser/japan-mini-related-count.mjs'));
    assert(text.includes('node scripts/catalog-next/japan-mini-related-count-browser.mjs '));
    assert(text.includes('node tests/browser/prepared-china-detail-city.mjs'));
    assert(text.includes('node tests/browser/dealer-selection.mjs'));
    for (const name of ['japan-sanctions-guide','catalog-load-more','catalog-navigation-recovery','home-count',
      'mobile-filter-overlays','sticky-catalog','catalog-sidebar-check','crm-mobile-layout','qr-gallery-preview',
      'review-management','site-chat','cookie-notice']) assert(text.includes('node tests/browser/'+name+'.mjs'),name);
    if (filename.startsWith('catalog-next')) assert(text.indexOf('node scripts/catalog-next/japan-mini-related-count-browser.mjs ')
      < text.indexOf('name: Build the verified source and check its image roundtrip'));
  }
  const native=String(await read('scripts/catalog-next/check-photo-runtime-tests.mjs'));
  for (const name of ['catalog-presentation','catalog-display-identity','catalog-encyclopedia-identity-master','offer-share'])
    assert(native.includes("'tests/"+name+".test.ts'"),name);
  const daily=String(await read('scripts/catalog-next/daily-release.mjs'));
  assert(daily.includes("'scripts/catalog-next/japan-mini-related-count-live.mjs'"));
  assert(daily.includes('JAPAN_BROWSER_CODE_SCOPES.has(plan.codeScope) && !isJapanMiniRelatedCountProfile(servingPlan)'));
});
