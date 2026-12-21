import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {japanLifecycleFor} from '../scripts/catalog-next/japan-first-results-select.mjs';
import * as recovery from '../scripts/catalog-next/catalog-recovery-scope.mjs';
import * as acceptedRecovery from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as prior from '../scripts/catalog-next/japan-first-results-scope.mjs';
import * as legacy from '../scripts/catalog-next/japan-lifecycle-scope.mjs';
const plan=JSON.parse(readFileSync(new URL('../scripts/catalog-next/recovery/candidate.json',import.meta.url)));
test('catalog candidate is isolated from the current and historical serving plans',()=>{
  assert.equal(japanLifecycleFor(plan.runtimeSha),recovery);
  assert.equal(japanLifecycleFor(plan.retainedRuntime),acceptedRecovery);
  assert.equal(japanLifecycleFor(legacy.JAPAN_NATIONAL_RUNTIME),legacy);
  assert.equal(japanLifecycleFor(undefined),legacy);
  assert(prior.japanNationalReleaseBindingReady());
  assert(acceptedRecovery.isJapanNationalProfile(recovery.JAPAN_NATIONAL_RETAINED_SERVING_PLAN));
  assert(!prior.isJapanNationalProfile(plan));
  assert(!recovery.isJapanNationalProfile(recovery.JAPAN_NATIONAL_RETAINED_SERVING_PLAN));
  assert(recovery.japanNationalReleaseBindingReady());
  const receipt={release:plan.runtimeSha, transition:'code-update',codeScope:plan.codeScope,
    acceptancePolicy:plan.acceptancePolicy, retainedRuntimeSha:plan.retainedRuntime,
    retainedImageId:recovery.JAPAN_NATIONAL_RETAINED_IMAGE};
  assert(recovery.japanNationalReceipt(receipt));
  for(const patch of [{release:plan.retainedRuntime},{retainedRuntimeSha:plan.runtimeSha},
    {retainedImageId:'sha256:'+'0'.repeat(64)},{countAcceptance:'partial'},{transition:'data-update'}])
    assert(!recovery.japanNationalReceipt({...receipt,...patch}));
});
test('catalog candidate rejects substituted source, timings, files and replay counts',()=>{
  assert(recovery.japanNationalBindingReady());
  assert(recovery.isJapanNationalProfile(plan));
  for(const patch of [{runtimeSha:plan.retainedRuntime},{runtimeTree:plan.pricingRuntimeTree},
    {runtimeFiles:plan.runtimeFiles.slice(1)},{acceptancePolicy:'other'},{runtimeDiffSha256:'0'.repeat(64)}])
    assert(!recovery.isJapanNationalProfile({...plan,...patch}));
  const w=recovery.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
  assert(recovery.japanNationalKnowledgeWitnessPassed(w,plan));
  assert(!recovery.japanNationalKnowledgeWitnessPassed({...w,cases:398},plan));
});
