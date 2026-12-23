import {catalogFilterControlsUiPlan} from './helpers/catalog-filter-controls-ui-fixture.mjs';
import {japanDetailFilterStabilityPlan} from './helpers/japan-detail-filter-stability-fixture.mjs';
import {japanChassisPublicDtoPlan} from './helpers/japan-chassis-public-dto-fixture.mjs';
import {japanChassisFixtureCompatibilityPlan} from './helpers/japan-chassis-fixture-compatibility-fixture.mjs';
import {japanChassisSourceRecoveryPlan} from './helpers/japan-chassis-source-recovery-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, JAPAN_MINI_RELATED_COUNT_CODE_PATHS}
  from '../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';

import {SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, SELECTION_SOCIAL_PREVIEW_CODE_PATHS}
  from '../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {selectionCompatibilityPlan} from './helpers/selection-sharing-compatibility-fixture.mjs';
import {sharingRestorationPlan} from './helpers/sharing-restoration-browser-fixture.mjs';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF, SELECTION_USABILITY_CODE_PATHS}
  from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {selectionEntryPlan} from './helpers/selection-entry-fixture.mjs';
import {japanChassisReliabilityPlan} from './helpers/japan-chassis-reliability-fixture.mjs';
import {KOREA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/korea-local-code-scope.mjs';

const entry = fileURLToPath(new URL('../scripts/catalog-next/code-entry.mjs', import.meta.url));
const names = ['china-plan.json', 'china-code-serving-plan.json', 'china-serving-plan.json'];
const actualPlans = Object.fromEntries(names.map(name => [name,
  JSON.parse(readFileSync(new URL('../.github/operations/catalog-next/' + name, import.meta.url)))]));
const publicDtoArchive = JSON.parse(readFileSync(new URL('../.github/operations/catalog-next/china-retained-public-dto-serving-plan.json',import.meta.url)));
const detailFilterArchive = JSON.parse(readFileSync(new URL('../.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json',import.meta.url)));
// Historical R2 cases stay anchored when the active serving plan advances.
const fixture = () => {
  const plans=structuredClone(actualPlans);
  plans['china-code-serving-plan.json']=structuredClone(KOREA_LOCAL_RETAINED_SERVING_PLAN);
  Object.assign(plans['china-code-serving-plan.json'],SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,
    {runtimeFiles:[...SELECTION_SOCIAL_PREVIEW_CODE_PATHS]});
  return {plans};
};
const successorFixture = () => {
  const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],selectionCompatibilityPlan());
  return input;
};
const usabilityFixture = () => {
  const input=fixture();
  Object.assign(input.plans['china-code-serving-plan.json'],SELECTION_USABILITY_EXACT_SOURCE_PROOF,
    {runtimeFiles:[...SELECTION_USABILITY_CODE_PATHS]});
  return input;
};

// Exercise the real --verify entrypoint and real immutable profile/scope
// predicates. Only local filesystem and source-byte verification are replaced;
// all build, storage, release and host capabilities are forbidden. Actual Git
// verification is a separate required CI step, never synthesized by this test.
const harness = String.raw`
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import vm from 'node:vm';
const entry=process.argv[1],inputs=JSON.parse(readFileSync(0,'utf8'));
const checkedScope=(await import(new URL('./photo-code-scope.mjs',pathToFileURL(entry)))).checkedCatalogCodeScope;
const pure={};
for(const specifier of ['./japan-mini-related-count-code-scope.mjs','./selection-city-sharing-code-scope.mjs',
  './selection-social-preview-code-scope.mjs','./selection-sharing-compatibility-code-scope.mjs','./sharing-restoration-code-scope.mjs',
  './selection-usability-code-scope.mjs','./japan-chassis-reliability-code-scope.mjs',
  './japan-chassis-fixture-compatibility-code-scope.mjs','./japan-chassis-public-dto-code-scope.mjs',
  './japan-detail-filter-stability-code-scope.mjs','./catalog-filter-controls-ui-code-scope.mjs','./market-names-code-scope.mjs','./encyclopedia-domain-code-scope.mjs',
  './korea-local-code-scope.mjs','./uae-local-code-scope.mjs','./europe-code-family.mjs','./green-local-code-scope.mjs','./georgia-local-code-scope.mjs']) pure[specifier]=await import(new URL(specifier,pathToFileURL(entry)));
const forbidden=()=>assert.fail('release capability forbidden in source verification');
const results=[];
for(const input of inputs){
  const calls=[],logs=[];
  const mocks={...pure,
    'node:fs/promises':{default:{async realpath(value){return value;},async readFile(value){
      const name=path.basename(value);assert(Object.hasOwn(input.plans,name),'unexpected file read');
      return Buffer.from(JSON.stringify(input.plans[name]));
    },writeFile:forbidden}},
    'node:path':{default:path},'node:url':{fileURLToPath},
    '../lib/readonly-marker-invocation.mjs':{verifyReadonlyInvocation:forbidden},
    '../verify-frozen-speed-baselines.mjs':{verifyFrozenSpeedBaselines(){calls.push('baselines');}},
    './runtime-plan-history.mjs':{checkoutRuntimePlans:forbidden,validatedRuntimePlans:async()=>{
      assert(Array.isArray(input.archivedPlans),'unexpected plan archive read');calls.push('plans');
      return {servingPlans:input.archivedPlans};
    }},
    './build-release-image.mjs':{buildChinaReleaseImage:forbidden},
    './photo-code-scope.mjs':{async verifyChinaPhotoCodeRuntime({servingPlan}){
      calls.push('source');checkedScope(servingPlan);
      return {frozenHttpOracleReusable:true,retainedRuntime:servingPlan.retainedRuntime,...input.verified};
    }},
    './daily-release.mjs':{createChinaDailyRelease:forbidden},
    './china-state.mjs':{createChinaStateStorage:forbidden,checkedChinaStateStorageFailure:forbidden},
    './code-controller.mjs':{runChinaCodeCycle:forbidden},
  };
  const localProcess={argv:[process.execPath,entry,'--verify'],env:{RUNNER_TEMP:'/fixture-runner'},exitCode:0,
    stdout:{write:value=>logs.push(JSON.parse(value))}};
  const context=vm.createContext({process:localProcess,Buffer,URL});
  const module=new vm.SourceTextModule(readFileSync(entry,'utf8'),{context,identifier:pathToFileURL(entry).href,
    initializeImportMeta:meta=>{meta.url=pathToFileURL(entry).href;},importModuleDynamically:forbidden});
  await module.link(async specifier=>{
    assert(Object.hasOwn(mocks,specifier),'unmocked capability '+specifier);
    const exports=mocks[specifier];return new vm.SyntheticModule(Object.keys(exports),function(){
      for(const [name,value]of Object.entries(exports))this.setExport(name,value);
    },{context});
  });
  await module.evaluate();results.push({calls,logs,exitCode:localProcess.exitCode});
}
process.stdout.write(JSON.stringify(results));
`;

function run(inputs) {
  return JSON.parse(execFileSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '-e', harness, entry],
    {input: JSON.stringify(inputs), encoding: 'utf8', timeout: 15_000, maxBuffer: 256 * 1024,
      stdio: ['pipe', 'pipe', 'pipe']}));
}

function rejected(result, expected = /^china_code_entry_plan_predecessor$/, sourceReached = false) {
  assert.equal(result.exitCode, 1);
  assert.equal(result.logs.length, 1);
  assert.equal(result.logs[0].phase, 'photo_code_failed');
  assert.match(result.logs[0].errorCode, expected);
  if (!sourceReached) assert.deepEqual(result.calls, ['baselines']);
}


test('UI controls entry requires exact accepted7362 and the complete fixed pricing/predecessor chain before source or host',()=>{
  const make=()=>{
    const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],catalogFilterControlsUiPlan());
    input.archivedPlans=[structuredClone(detailFilterArchive)];return input;
  };
  const [accepted]=run([make()]);assert.equal(accepted.exitCode,0);
  assert.deepEqual(accepted.calls,['baselines','plans','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:catalogFilterControlsUiPlan().runtimeSha,
    retainedRuntime:japanDetailFilterStabilityPlan().runtimeSha,hostContacted:false}]);
  const invalid=[];
  for(const change of [p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=japanChassisPublicDtoPlan().runtimeSha,p=>p.runtimeFiles.pop(),
    p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>delete p.countAcceptance]){
    const input=make();change(input.plans['china-code-serving-plan.json']);invalid.push(input);
  }
  for(const result of run(invalid))rejected(result);
  const inputs=[];
  for(const mutate of [p=>p.runtimeSha='e'.repeat(40),p=>p.runtimeTree='e'.repeat(40),p=>p.retainedRuntime='e'.repeat(40)]){
    const input=make();mutate(input.archivedPlans[0]);inputs.push(input);
  }
  const absent=make();absent.archivedPlans=[];inputs.push(absent);
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const input=make();input.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(input);
  }
  for(const result of run(inputs)){
    assert.equal(result.exitCode,1);assert.deepEqual(result.calls,['baselines','plans']);
    assert.equal(result.logs[0].errorCode,'china_code_entry_plan_predecessor');
  }
  for(const verified of [{retainedRuntime:japanChassisPublicDtoPlan().runtimeSha},{frozenHttpOracleReusable:false}]){
    const result=run([{...make(),verified}])[0];assert.equal(result.exitCode,1);
    assert.deepEqual(result.calls,['baselines','plans','source']);assert.equal(result.logs[0].errorCode,'china_code_entry_scope');
  }
});

test('detail/filter entry requires the exact archived69 predecessor and unchanged full pricing/history chain before source or host',()=>{
  const make=()=>{
    const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],japanDetailFilterStabilityPlan());
    input.archivedPlans=[structuredClone(publicDtoArchive)];return input;
  };
  const [accepted]=run([make()]);assert.equal(accepted.exitCode,0);
  assert.deepEqual(accepted.calls,['baselines','plans','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:japanDetailFilterStabilityPlan().runtimeSha,
    retainedRuntime:japanChassisPublicDtoPlan().runtimeSha,hostContacted:false}]);
  for(const change of [p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=japanChassisFixtureCompatibilityPlan().runtimeSha,p=>p.runtimeFiles.pop(),
    p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>delete p.countAcceptance]){
    const input=make();change(input.plans['china-code-serving-plan.json']);rejected(run([input])[0]);
  }
  const inputs=[];
  for(const mutate of [p=>p.runtimeSha='e'.repeat(40),p=>p.runtimeTree='e'.repeat(40),p=>p.retainedRuntime='e'.repeat(40)]){
    const input=make();mutate(input.archivedPlans[0]);inputs.push(input);
  }
  const absent=make();absent.archivedPlans=[];inputs.push(absent);
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const input=make();input.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(input);
  }
  for(const result of run(inputs)){
    assert.equal(result.exitCode,1);assert.deepEqual(result.calls,['baselines','plans']);
    assert.equal(result.logs[0].errorCode,'china_code_entry_plan_predecessor');
  }
  for(const verified of [{retainedRuntime:japanChassisFixtureCompatibilityPlan().runtimeSha},{frozenHttpOracleReusable:false}]){
    const result=run([{...make(),verified}])[0];assert.equal(result.exitCode,1);
    assert.deepEqual(result.calls,['baselines','plans','source']);assert.equal(result.logs[0].errorCode,'china_code_entry_scope');
  }
});

test('historical R2 entry verification accepts only the exact social-to-MINI-to-daily bridge with fixed pricing', () => {
  const input = fixture(), [result] = run([input]);
  assert.equal(input.plans['china-code-serving-plan.json'].retainedRuntime, JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(input.plans['china-serving-plan.json'].runtimeSha, JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.retainedRuntime);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.calls, ['baselines', 'source']);
  assert.deepEqual(result.logs, [{phase: 'photo_exact_source_verified',
    runtimeSha: input.plans['china-code-serving-plan.json'].runtimeSha,
    retainedRuntime: JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha, hostContacted: false}]);
});

test('historical MINI verification preserves the original direct daily predecessor and pricing checks', () => {
  const input = fixture();
  Object.assign(input.plans['china-code-serving-plan.json'], JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
    {runtimeFiles: [...JAPAN_MINI_RELATED_COUNT_CODE_PATHS]});
  const changedBase = structuredClone(input); changedBase.plans['china-serving-plan.json'].runtimeSha = 'a'.repeat(40);
  const changedPricing = structuredClone(input); changedPricing.plans['china-code-serving-plan.json'].pricingRuntimeTree = 'b'.repeat(40);
  const [accepted, baseRejected, pricingRejected] = run([input, changedBase, changedPricing]);
  assert.equal(accepted.exitCode, 0);
  assert.equal(accepted.logs[0].retainedRuntime, input.plans['china-serving-plan.json'].runtimeSha);
  assert.deepEqual(accepted.calls, ['baselines', 'source']);
  rejected(baseRejected); rejected(pricingRejected);
});

test('changed social identity, source paths, policy or retained bridge cannot borrow the predecessor exception', () => {
  const changes = [p => p.runtimeSha = 'a'.repeat(40), p => p.runtimeTree = 'b'.repeat(40),
    p => p.runtimeDiffSha256 = 'c'.repeat(64), p => p.retainedRuntime = 'd'.repeat(40),
    p => p.retainedRuntime = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.retainedRuntime,
    p => p.codeScope = 'catalog-photo-recovery-v1', p => p.acceptancePolicy = 'changed', p => delete p.countAcceptance,
    p => p.runtimeFiles.push('packages/engine/src/index.ts'), p => p.runtimeFiles.push(p.runtimeFiles[0]), p => p.runtimeFiles.pop()];
  const inputs = changes.map(change => {const input = fixture(); change(input.plans['china-code-serving-plan.json']); return input;});
  for (const result of run(inputs)) rejected(result, /^(?:china_code_entry_plan_predecessor|china_photo_scope_)/, true);
});

test('the social exception rejects any changed daily profile including a fabricated direct retained match', () => {
  const changes = [p => p.runtimeSha = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha,
    p => p.runtimeTree = 'a'.repeat(40), p => p.runtimeDiffSha256 = 'b'.repeat(64), p => p.retainedRuntime = 'c'.repeat(40),
    p => p.codeScope = 'changed', p => p.acceptancePolicy = 'changed', p => delete p.countAcceptance,
    p => p.runtimeFiles.push('packages/engine/src/index.ts'), p => p.runtimeFiles.pop()];
  const inputs = changes.map(change => {const input = fixture(); change(input.plans['china-serving-plan.json']); return input;});
  for (const result of run(inputs)) rejected(result);
});

test('serving, daily and pricing identities must agree with both fixed pricing anchors', () => {
  const inputs = [];
  for (const name of names) for (const suffix of ['Sha', 'Tree']) {
    const input = fixture(), key = (name === 'china-plan.json' ? 'runtime' : 'pricingRuntime') + suffix;
    input.plans[name][key] = 'e'.repeat(40); inputs.push(input);
  }
  for (const suffix of ['Sha', 'Tree']) {
    const input = fixture();
    for (const name of names) input.plans[name][(name === 'china-plan.json' ? 'runtime' : 'pricingRuntime') + suffix] = 'f'.repeat(40);
    inputs.push(input);
  }
  for (const result of run(inputs)) rejected(result);
});

test('returned source proof must bind the resolved retained runtime and preserve the frozen oracle requirement', () => {
  const inputs = [{retainedRuntime: JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.retainedRuntime},
    {retainedRuntime: 'a'.repeat(40)}, {frozenHttpOracleReusable: false}, {frozenHttpOracleReusable: null}]
    .map(verified => ({...fixture(), verified}));
  const old = fixture();
  Object.assign(old.plans['china-code-serving-plan.json'], JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
    {runtimeFiles: [...JAPAN_MINI_RELATED_COUNT_CODE_PATHS]});
  old.verified = {retainedRuntime: JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha}; inputs.push(old);
  for (const result of run(inputs)) {
    rejected(result, /^china_code_entry_scope$/, true);
    assert.deepEqual(result.calls, ['baselines', 'source']);
  }
});


test('sharing compatibility entry preserves the exact R2-to-MINI-to-daily bridge and fixed pricing', () => {
  const input=successorFixture(),[accepted]=run([input]);
  assert.equal(accepted.exitCode,0);
  assert.deepEqual(accepted.calls,['baselines','source']);
  assert.equal(accepted.logs[0].retainedRuntime,SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha);
  const mutations=[
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeTree='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeDiffSha256='c'.repeat(64),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/index.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-code-serving-plan.json'].pricingRuntimeTree='d'.repeat(40),
    p=>p['china-code-serving-plan.json'].countAcceptance='changed',
    p=>p['china-serving-plan.json'].runtimeSha=SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-serving-plan.json'].runtimeTree='e'.repeat(40),
    p=>p['china-serving-plan.json'].runtimeFiles.pop(),
    p=>p['china-plan.json'].runtimeSha='f'.repeat(40),
  ];
  for(const result of run(mutations.map(change=>{const value=successorFixture();change(value.plans);return value;})))
    rejected(result,/^(?:china_code_entry_plan_predecessor|china_photo_scope_)/,true);
  const bad=successorFixture();bad.verified={retainedRuntime:JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha};
  rejected(run([bad])[0],/^china_code_entry_scope$/,true);
});


test('historical sharing restoration requires exact R4 predecessor and fixed pricing without runtime or host work', () => {
  const input=fixture(); Object.assign(input.plans['china-code-serving-plan.json'], sharingRestorationPlan());
  const accepted=run([input])[0];
  assert.equal(accepted.exitCode,0); assert.deepEqual(accepted.calls,['baselines','source']);
  assert.equal(accepted.logs[0].retainedRuntime,selectionCompatibilityPlan().runtimeSha);
  for(const edit of [
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/index.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-serving-plan.json'].runtimeSha='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].pricingRuntimeTree='c'.repeat(40),
    p=>p['china-plan.json'].runtimeSha='d'.repeat(40),
  ]){const bad=structuredClone(input); edit(bad.plans); rejected(run([bad])[0]);}
});

test('selection usability entry retains the accepted restoration through the unchanged daily and pricing chain', () => {
  const input=usabilityFixture(),[accepted]=run([input]);
  assert.equal(input.plans['china-code-serving-plan.json'].retainedRuntime,sharingRestorationPlan().runtimeSha);
  assert.equal(input.plans['china-serving-plan.json'].runtimeSha,JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.retainedRuntime);
  assert.equal(accepted.exitCode,0);
  assert.deepEqual(accepted.calls,['baselines','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',
    runtimeSha:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,
    retainedRuntime:sharingRestorationPlan().runtimeSha,hostContacted:false}]);
});

test('selection usability rejects an altered release, scope, policy or predecessor before source verification', () => {
  const edits=[
    p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=selectionCompatibilityPlan().runtimeSha,
    p=>p.retainedRuntime=SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p.codeScope='catalog-photo-recovery-v1',p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.runtimeFiles.push('packages/engine/src/index.ts'),p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.pop(),
  ];
  const inputs=edits.map(edit=>{const input=usabilityFixture();edit(input.plans['china-code-serving-plan.json']);return input;});
  for(const result of run(inputs))rejected(result);
  // A fabricated direct daily predecessor must not fall through as a valid
  // generic code release when it carries the new successor's identity/files.
  const direct=usabilityFixture();direct.plans['china-code-serving-plan.json'].retainedRuntime=direct.plans['china-serving-plan.json'].runtimeSha;
  const [result]=run([direct]);rejected(result,/^china_photo_scope_/,true);
  assert.deepEqual(result.calls,['baselines','source']);
});

test('selection usability cannot borrow an altered daily profile or replace the fixed pricing anchors', () => {
  const edits=[
    p=>p.runtimeSha=sharingRestorationPlan().runtimeSha,p=>p.runtimeTree='a'.repeat(40),
    p=>p.runtimeDiffSha256='b'.repeat(64),p=>p.retainedRuntime='c'.repeat(40),p=>p.codeScope='changed',
    p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.runtimeFiles.push('packages/engine/src/index.ts'),p=>p.runtimeFiles.pop(),
  ];
  const inputs=edits.map(edit=>{const input=usabilityFixture();edit(input.plans['china-serving-plan.json']);return input;});
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const input=usabilityFixture();input.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(input);
  }
  // Even mutually agreeing fake pricing revisions must fail the frozen anchor.
  for(const suffix of ['Sha','Tree']){
    const input=usabilityFixture();
    for(const name of names)input.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='f'.repeat(40);
    inputs.push(input);
  }
  for(const result of run(inputs))rejected(result);
});

test('selection usability requires the source verifier to return its exact retained restoration and frozen oracle', () => {
  const inputs=[{retainedRuntime:selectionCompatibilityPlan().runtimeSha},{retainedRuntime:'a'.repeat(40)},
    {frozenHttpOracleReusable:false},{frozenHttpOracleReusable:null}]
    .map(verified=>({...usabilityFixture(),verified}));
  for(const result of run(inputs)){
    rejected(result,/^china_code_entry_scope$/,true);
    assert.deepEqual(result.calls,['baselines','source']);
  }
});

test('staff entry admits only the exact usability predecessor through the unchanged daily/pricing chain',()=>{
  const make=()=>{const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],selectionEntryPlan());return input;};
  const input=make(),[accepted]=run([input]);
  assert.equal(accepted.exitCode,0);assert.deepEqual(accepted.calls,['baselines','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:selectionEntryPlan().runtimeSha,
    retainedRuntime:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,hostContacted:false}]);
  const mutations=[
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeTree='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeDiffSha256='c'.repeat(64),
    p=>p['china-code-serving-plan.json'].runtimeFiles.pop(),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push(p['china-code-serving-plan.json'].runtimeFiles[0]),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=sharingRestorationPlan().runtimeSha,
    p=>delete p['china-code-serving-plan.json'].countAcceptance,
    p=>p['china-serving-plan.json'].runtimeSha=SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-serving-plan.json'].runtimeTree='d'.repeat(40),
    p=>p['china-serving-plan.json'].runtimeFiles.pop(),
  ];
  const inputs=mutations.map(change=>{const value=make();change(value.plans);return value;});
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const value=make();value.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(value);
  }
  for(const result of run(inputs))rejected(result);
  const direct=make();direct.plans['china-code-serving-plan.json'].retainedRuntime=direct.plans['china-serving-plan.json'].runtimeSha;
  rejected(run([direct])[0],/^china_photo_scope_/,true);
  for(const verified of [{retainedRuntime:sharingRestorationPlan().runtimeSha},{frozenHttpOracleReusable:false}])
    rejected(run([{...make(),verified}])[0],/^china_code_entry_scope$/,true);
});

test('chassis reliability retains exact cf1a through the immutable staff/usability/daily/pricing chain',()=>{
  const make=()=>{const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],japanChassisReliabilityPlan());return input;};
  const input=make(),[accepted]=run([input]);
  assert.equal(accepted.exitCode,0);assert.deepEqual(accepted.calls,['baselines','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:japanChassisReliabilityPlan().runtimeSha,
    retainedRuntime:selectionEntryPlan().runtimeSha,hostContacted:false}]);
  const changes=[
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeTree='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeDiffSha256='c'.repeat(64),
    p=>p['china-code-serving-plan.json'].runtimeFiles.pop(),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push(p['china-code-serving-plan.json'].runtimeFiles[0]),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,
    p=>delete p['china-code-serving-plan.json'].countAcceptance,
    p=>p['china-serving-plan.json'].runtimeSha=selectionEntryPlan().runtimeSha,
    p=>p['china-serving-plan.json'].runtimeFiles.pop(),
  ];
  const inputs=changes.map(change=>{const value=make();change(value.plans);return value;});
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const value=make();value.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(value);
  }
  for(const result of run(inputs))rejected(result);
  const direct=make();direct.plans['china-code-serving-plan.json'].retainedRuntime=direct.plans['china-serving-plan.json'].runtimeSha;
  rejected(run([direct])[0],/^china_photo_scope_/,true);
  for(const verified of [{retainedRuntime:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha},{frozenHttpOracleReusable:false}])
    rejected(run([{...make(),verified}])[0],/^china_code_entry_scope$/,true);
});

test('source recovery retains exact cf1a through the immutable staff/usability/daily/pricing chain',()=>{
  const make=()=>{const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],japanChassisSourceRecoveryPlan());return input;};
  const input=make(),[accepted]=run([input]);
  assert.equal(accepted.exitCode,0);assert.deepEqual(accepted.calls,['baselines','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:japanChassisSourceRecoveryPlan().runtimeSha,
    retainedRuntime:selectionEntryPlan().runtimeSha,hostContacted:false}]);
  const changes=[
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeTree='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeDiffSha256='c'.repeat(64),
    p=>p['china-code-serving-plan.json'].runtimeFiles.pop(),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push(p['china-code-serving-plan.json'].runtimeFiles[0]),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-code-serving-plan.json'].retainedRuntime=japanChassisReliabilityPlan().runtimeSha,
    p=>delete p['china-code-serving-plan.json'].countAcceptance,
    p=>p['china-serving-plan.json'].runtimeSha=selectionEntryPlan().runtimeSha,
    p=>p['china-serving-plan.json'].runtimeFiles.pop(),
  ];
  const inputs=changes.map(change=>{const value=make();change(value.plans);return value;});
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const value=make();value.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(value);
  }
  for(const result of run(inputs))rejected(result);
  const direct=make();direct.plans['china-code-serving-plan.json'].retainedRuntime=direct.plans['china-serving-plan.json'].runtimeSha;
  rejected(run([direct])[0],/^china_photo_scope_/,true);
  for(const verified of [{retainedRuntime:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha},{frozenHttpOracleReusable:false}])
    rejected(run([{...make(),verified}])[0],/^china_code_entry_scope$/,true);
});

test('fixture compatibility retains exact cf1a through the immutable staff/usability/daily/pricing chain',()=>{
  const make=()=>{const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],japanChassisFixtureCompatibilityPlan());return input;};
  const input=make(),[accepted]=run([input]);
  assert.equal(accepted.exitCode,0);assert.deepEqual(accepted.calls,['baselines','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:japanChassisFixtureCompatibilityPlan().runtimeSha,
    retainedRuntime:selectionEntryPlan().runtimeSha,hostContacted:false}]);
  const changes=[
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeTree='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeDiffSha256='c'.repeat(64),
    p=>p['china-code-serving-plan.json'].runtimeFiles.pop(),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push(p['china-code-serving-plan.json'].runtimeFiles[0]),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-code-serving-plan.json'].retainedRuntime=japanChassisReliabilityPlan().runtimeSha,
    p=>p['china-code-serving-plan.json'].retainedRuntime=japanChassisSourceRecoveryPlan().runtimeSha,
    p=>delete p['china-code-serving-plan.json'].countAcceptance,
    p=>p['china-serving-plan.json'].runtimeSha=selectionEntryPlan().runtimeSha,
    p=>p['china-serving-plan.json'].runtimeFiles.pop(),
  ];
  const inputs=changes.map(change=>{const value=make();change(value.plans);return value;});
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const value=make();value.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(value);
  }
  for(const result of run(inputs))rejected(result);
  const direct=make();direct.plans['china-code-serving-plan.json'].retainedRuntime=direct.plans['china-serving-plan.json'].runtimeSha;
  rejected(run([direct])[0],/^china_photo_scope_/,true);
  for(const verified of [{retainedRuntime:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha},{frozenHttpOracleReusable:false}])
    rejected(run([{...make(),verified}])[0],/^china_code_entry_scope$/,true);
});

test('public DTO successor retains exact accepted 1b7 through the immutable staff/usability/daily/pricing chain',()=>{
  const make=()=>{const input=fixture();Object.assign(input.plans['china-code-serving-plan.json'],japanChassisPublicDtoPlan());return input;};
  const input=make(),[accepted]=run([input]);
  assert.equal(accepted.exitCode,0);assert.deepEqual(accepted.calls,['baselines','source']);
  assert.deepEqual(accepted.logs,[{phase:'photo_exact_source_verified',runtimeSha:japanChassisPublicDtoPlan().runtimeSha,
    retainedRuntime:japanChassisFixtureCompatibilityPlan().runtimeSha,hostContacted:false}]);
  const changes=[
    p=>p['china-code-serving-plan.json'].runtimeSha='a'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeTree='b'.repeat(40),
    p=>p['china-code-serving-plan.json'].runtimeDiffSha256='c'.repeat(64),
    p=>p['china-code-serving-plan.json'].runtimeFiles.pop(),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push(p['china-code-serving-plan.json'].runtimeFiles[0]),
    p=>p['china-code-serving-plan.json'].runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p['china-code-serving-plan.json'].retainedRuntime=selectionEntryPlan().runtimeSha,
    p=>p['china-code-serving-plan.json'].retainedRuntime=SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,
    p=>p['china-code-serving-plan.json'].retainedRuntime=japanChassisReliabilityPlan().runtimeSha,
    p=>p['china-code-serving-plan.json'].retainedRuntime=japanChassisSourceRecoveryPlan().runtimeSha,
    p=>delete p['china-code-serving-plan.json'].countAcceptance,
    p=>p['china-serving-plan.json'].runtimeSha=selectionEntryPlan().runtimeSha,
    p=>p['china-serving-plan.json'].runtimeFiles.pop(),
  ];
  const inputs=changes.map(change=>{const value=make();change(value.plans);return value;});
  for(const name of names)for(const suffix of ['Sha','Tree']){
    const value=make();value.plans[name][(name==='china-plan.json'?'runtime':'pricingRuntime')+suffix]='e'.repeat(40);inputs.push(value);
  }
  for(const result of run(inputs))rejected(result);
  const direct=make();direct.plans['china-code-serving-plan.json'].retainedRuntime=direct.plans['china-serving-plan.json'].runtimeSha;
  rejected(run([direct])[0],/^china_photo_scope_/,true);
  for(const verified of [{retainedRuntime:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha},{frozenHttpOracleReusable:false}])
    rejected(run([{...make(),verified}])[0],/^china_code_entry_scope$/,true);
});
