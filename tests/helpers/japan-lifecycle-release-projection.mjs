import assert from 'node:assert/strict';
// Only the additive lifecycle registration is reversed. Accepted M6 and older
// installer digests remain unchanged; each hunk must occur exactly once.
export const JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256 = "2f418a15176c7d88a2547a09b6fa142e85cf1a3734086d87203da96ba4caa058";
export const JAPAN_LIFECYCLE_WORKFLOW_RETAINED_SHA256 = "920a135a5ec3e6ba2c6feb57b659c6875b29728a2bbbc27ed082753ba2e9d716";
const daily = Object.freeze([
  {
    "before": "import * as successorNational from './japan-national-successor-scope.mjs';\nimport {JAPAN_CANDIDATE_WARMUP_POLICY, runJapanCandidateWarmup, checkedJapanCandidateWarmupProof,\n  japanCandidateWarmupProofSha256} from './japan-candidate-warmup.mjs';\n",
    "after": "import * as lifecycleNational from './japan-lifecycle-scope.mjs';\nimport * as successorNational from './japan-national-successor-scope.mjs';\nimport {JAPAN_CANDIDATE_WARMUP_POLICY, runJapanCandidateWarmup, checkedJapanCandidateWarmupProof,\n  japanCandidateWarmupProofSha256} from './japan-candidate-warmup.mjs';\n"
  },
  {
    "before": "\n  async function stage(mode, {candidate, previous, nonce, assertAuthority}) {\n    const codeUpdate = mode === 'code-update';\n    const successor = codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;\n    const national = successor || codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;\n    const korea = codeUpdate && isKoreaLocalProfile(servingPlan);\n    const uae = codeUpdate && isUaeLocalProfile(servingPlan);\n",
    "after": "\n  async function stage(mode, {candidate, previous, nonce, assertAuthority}) {\n    const codeUpdate = mode === 'code-update';\n    const lifecycle = codeUpdate && servingPlan.runtimeSha === lifecycleNational.JAPAN_NATIONAL_RUNTIME;\n    const successor = lifecycle || codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;\n    const national = successor || codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;\n    const korea = codeUpdate && isKoreaLocalProfile(servingPlan);\n    const uae = codeUpdate && isUaeLocalProfile(servingPlan);\n"
  },
  {
    "before": "    if (codeUpdate) {\n      validateChinaCodeTransition(candidate, prior.current);\n      need(candidate.runtimeSha === servingPlan.runtimeSha && prior.current.runtimeSha === servingPlan.retainedRuntime\n        && (national ? (successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : japanNationalCodeProducerPassed(servingPlan, prior.current))\n          && pricingPlan.runtimeSha === servingPlan.pricingRuntimeSha && pricingPlan.runtimeTree === servingPlan.pricingRuntimeTree\n          : candidate.pricingRuntimeSha === pricingPlan.runtimeSha), 'code_plan');\n      const checked = await use.verifyCodeCompatibility({runtimeRoot: servingRoot, servingPlan, pricingPlan});\n",
    "after": "    if (codeUpdate) {\n      validateChinaCodeTransition(candidate, prior.current);\n      need(candidate.runtimeSha === servingPlan.runtimeSha && prior.current.runtimeSha === servingPlan.retainedRuntime\n        && (national ? (lifecycle ? lifecycleNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : japanNationalCodeProducerPassed(servingPlan, prior.current))\n          && pricingPlan.runtimeSha === servingPlan.pricingRuntimeSha && pricingPlan.runtimeTree === servingPlan.pricingRuntimeTree\n          : candidate.pricingRuntimeSha === pricingPlan.runtimeSha), 'code_plan');\n      const checked = await use.verifyCodeCompatibility({runtimeRoot: servingRoot, servingPlan, pricingPlan});\n"
  },
  {
    "before": "            // proofs above and require fresh own-market functionality. The\n            // drive report includes the combined count/DOM/continuation gate.\n            need(observedJapanTiming && !europe && timingPolicy === JAPAN_OBSERVED_TIMING_POLICY\n              && successorNational.isJapanNationalProfile(servingPlan)\n              && successorNational.japanNationalReleaseBindingReady(), 'japan_successor_live_profile');\n            const oracleSha256 = hash(await fs.readFile(oraclePath)), japanEvidence = {};\n            for (const [label, script, outputName, validate] of [\n              ['japanSharedLinks','japan-shared-links-live.mjs','catalog-next-japan-shared-links-browser.json',japanSharedLinksLiveAcceptancePassed],\n",
    "after": "            // proofs above and require fresh own-market functionality. The\n            // drive report includes the combined count/DOM/continuation gate.\n            need(observedJapanTiming && !europe && timingPolicy === JAPAN_OBSERVED_TIMING_POLICY\n              && (lifecycle ? lifecycleNational.isJapanNationalProfile(servingPlan) && lifecycleNational.japanNationalReleaseBindingReady()\n                : successorNational.isJapanNationalProfile(servingPlan) && successorNational.japanNationalReleaseBindingReady()), 'japan_successor_live_profile');\n            const oracleSha256 = hash(await fs.readFile(oraclePath)), japanEvidence = {};\n            for (const [label, script, outputName, validate] of [\n              ['japanSharedLinks','japan-shared-links-live.mjs','catalog-next-japan-shared-links-browser.json',japanSharedLinksLiveAcceptancePassed],\n"
  }
].map(Object.freeze));
const workflow = Object.freeze([
  {
    "before": "          git --no-optional-locks cat-file -e 864f1795c127a3d6b95d7b9b673228b3093f4338^{tree}\n",
    "after": "          git --no-optional-locks cat-file -e 864f1795c127a3d6b95d7b9b673228b3093f4338^{tree}\n          # Completed queue/cancellation fixtures retain their exact historical reader.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git 78c3604cd90bf4120a1e3abc3fc99a67448c396e\n          git --no-optional-locks cat-file -e 78c3604cd90bf4120a1e3abc3fc99a67448c396e^{tree}\n"
  },
  {
    "before": "          import {checkedCatalogCodeScope} from './scripts/catalog-next/photo-code-scope.mjs';\n          import {isJapanDriveCompleteProfile,JAPAN_DRIVE_COMPLETE_MODE} from './scripts/catalog-next/japan-drive-complete-code-scope.mjs';\n          import {isJapanNationalProfile,JAPAN_NATIONAL_MODE} from './scripts/catalog-next/japan-national-code-scope.mjs';\n          import * as successorNational from './scripts/catalog-next/japan-national-successor-scope.mjs';\n          import {isCatalogIdentityProfile,CATALOG_IDENTITY_MODE} from './scripts/catalog-next/catalog-identity-code-scope.mjs';\n          import {isGeorgiaGalleryProfile,isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,isJapanDriveFamilyProfile as isJapanDriveProfile,isGeorgiaRecommendationsFamilyProfile} from './scripts/catalog-next/georgia-gallery-code-scope.mjs';\n",
    "after": "          import {checkedCatalogCodeScope} from './scripts/catalog-next/photo-code-scope.mjs';\n          import {isJapanDriveCompleteProfile,JAPAN_DRIVE_COMPLETE_MODE} from './scripts/catalog-next/japan-drive-complete-code-scope.mjs';\n          import {isJapanNationalProfile,JAPAN_NATIONAL_MODE} from './scripts/catalog-next/japan-national-code-scope.mjs';\n          import * as lifecycleNational from './scripts/catalog-next/japan-lifecycle-scope.mjs';\n          import * as successorNational from './scripts/catalog-next/japan-national-successor-scope.mjs';\n          import {isCatalogIdentityProfile,CATALOG_IDENTITY_MODE} from './scripts/catalog-next/catalog-identity-code-scope.mjs';\n          import {isGeorgiaGalleryProfile,isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,isJapanDriveFamilyProfile as isJapanDriveProfile,isGeorgiaRecommendationsFamilyProfile} from './scripts/catalog-next/georgia-gallery-code-scope.mjs';\n"
  },
  {
    "before": "          const plan = JSON.parse(fs.readFileSync('.github/operations/catalog-next/china-code-serving-plan.json', 'utf8'));\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'scope=' + checkedCatalogCodeScope(plan) + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'knowledge_required=' + (isJapanDriveCompleteProfile(plan)&&JAPAN_DRIVE_COMPLETE_MODE==='knowledge-only') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_required=' + (successorNational.isJapanNationalProfile(plan) || isJapanNationalProfile(plan)&&JAPAN_NATIONAL_MODE==='japan-national-drive') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_producer=' + (successorNational.isJapanNationalProfile(plan) ? 'japan-national-successor-runtime-evidence.mjs' : 'japan-national-runtime-evidence.mjs') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'successor_required=' + successorNational.isJapanNationalProfile(plan) + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'identity_required=' + (isCatalogIdentityProfile(plan)&&CATALOG_IDENTITY_MODE==='chassis-and-japan-drive') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'japan_shared_links_required=' + isJapanSharedLinksProfile(plan) + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'japan_drive_required=' + isJapanDriveProfile(plan) + '\\n');\n",
    "after": "          const plan = JSON.parse(fs.readFileSync('.github/operations/catalog-next/china-code-serving-plan.json', 'utf8'));\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'scope=' + checkedCatalogCodeScope(plan) + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'knowledge_required=' + (isJapanDriveCompleteProfile(plan)&&JAPAN_DRIVE_COMPLETE_MODE==='knowledge-only') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_required=' + (lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan) || isJapanNationalProfile(plan)&&JAPAN_NATIONAL_MODE==='japan-national-drive') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_producer=' + (lifecycleNational.isJapanNationalProfile(plan) ? 'japan-lifecycle-runtime-evidence.mjs' : successorNational.isJapanNationalProfile(plan) ? 'japan-national-successor-runtime-evidence.mjs' : 'japan-national-runtime-evidence.mjs') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'successor_required=' + (lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan)) + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'identity_required=' + (isCatalogIdentityProfile(plan)&&CATALOG_IDENTITY_MODE==='chassis-and-japan-drive') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'japan_shared_links_required=' + isJapanSharedLinksProfile(plan) + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'japan_drive_required=' + isJapanDriveProfile(plan) + '\\n');\n"
  },
  {
    "before": "      - name: Replay the reviewed national Japan AWD, chassis and knowledge evidence\n        if: steps.photo_scope.outputs.national_required == 'true'\n        timeout-minutes: 25\n        run: |\n          NATIONAL_RUNTIME_SHA=$(node -p \"JSON.parse(require('fs').readFileSync('.github/operations/catalog-next/china-code-serving-plan.json')).runtimeSha\")\n          if [[ '${{ steps.photo_scope.outputs.successor_required }}' == 'true' ]]; then\n            node scripts/catalog-next/japan-national-successor-runtime-evidence.mjs --plan .github/operations/catalog-next/china-code-serving-plan.json --runtime-root \"$RUNNER_TEMP/china-serving-runtime-$NATIONAL_RUNTIME_SHA\" --output \"$RUNNER_TEMP/japan-national-fixture-report.json\"\n          else\n            node scripts/catalog-next/japan-national-runtime-evidence.mjs --plan .github/operations/catalog-next/china-code-serving-plan.json --runtime-root \"$RUNNER_TEMP/china-serving-runtime-$NATIONAL_RUNTIME_SHA\" --output \"$RUNNER_TEMP/japan-national-fixture-report.json\"\n          fi\n      - name: Preserve the real national Japan AWD, chassis and knowledge report\n        if: always() && steps.photo_scope.outputs.national_required == 'true'\n        uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02\n",
    "after": "      - name: Replay the reviewed national Japan AWD, chassis and knowledge evidence\n        if: steps.photo_scope.outputs.national_required == 'true'\n        timeout-minutes: 25\n        env:\n          NATIONAL_PRODUCER: ${{ steps.photo_scope.outputs.national_producer }}\n          NATIONAL_SUCCESSOR_REQUIRED: ${{ steps.photo_scope.outputs.successor_required }}\n        run: |\n          NATIONAL_RUNTIME_SHA=$(node -p \"JSON.parse(require('fs').readFileSync('.github/operations/catalog-next/china-code-serving-plan.json')).runtimeSha\")\n          case \"$NATIONAL_PRODUCER\" in\n            japan-lifecycle-runtime-evidence.mjs|japan-national-successor-runtime-evidence.mjs)\n              [[ \"$NATIONAL_SUCCESSOR_REQUIRED\" == 'true' ]] ;;\n            japan-national-runtime-evidence.mjs)\n              [[ \"$NATIONAL_SUCCESSOR_REQUIRED\" == 'false' ]] ;;\n            *) exit 1 ;;\n          esac\n          node \"scripts/catalog-next/$NATIONAL_PRODUCER\" --plan .github/operations/catalog-next/china-code-serving-plan.json --runtime-root \"$RUNNER_TEMP/china-serving-runtime-$NATIONAL_RUNTIME_SHA\" --output \"$RUNNER_TEMP/japan-national-fixture-report.json\"\n      - name: Preserve the real national Japan AWD, chassis and knowledge report\n        if: always() && steps.photo_scope.outputs.national_required == 'true'\n        uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02\n"
  }
].map(Object.freeze));
function reverse(value, changes) {
  let source=Buffer.isBuffer(value)?value.toString('utf8'):String(value);
  if(!source.includes('japan-lifecycle-scope.mjs')&&!source.includes('lifecycleNational'))return source;
  for(const {before,after} of changes){
    assert.equal(source.split(after).length,2,'Japan lifecycle installer delta must match its exact reviewed bytes');
    source=source.replace(after,()=>before);
  }
  return source;
}
// Reverse only the reviewed local SSH shutdown call before older projections.
// Preserve every historical digest; unrelated edits remain visible to them.
export function projectPriorRemoval163(source) {
  if (!source.includes('prior-removal163.mjs') && !source.includes('requireAbsent163')) return source;
  for (const [after,before] of [
  [
    "import {priorRemoval163,verificationRoot163,requireAbsent163} from './prior-removal163.mjs';\n",
    ""
  ],
  [
    "      const historical = priorRemoval163(witnessSha256, intent);\n      const verificationRoot = historical ? await verificationRoot163(root, directory) : root;\n      session = await use.openSession({root: verificationRoot, directory, privateKey});\n",
    "      session = await use.openSession({root, directory, privateKey});\n"
  ],
  [
    "      if (historical) requireAbsent163(value);\n",
    ""
  ]
]) {
    assert.equal(source.split(after).length,2,'Release 163 delta must match its exact reviewed bytes');
    source=source.replace(after,()=>before);
  }
  return source;
}

export function projectBoundedSshExitDailyRelease(source) {
  if(source.includes('retryHealthRead')) {
    for (const [after,before] of [["import {retryHealthRead} from './retry-health-read.mjs';\n",""],["    openSession: openChinaSshSession, runChild, health: sha => retryHealthRead(checkedChinaDailyReleaseHealth, sha), verifyCrmAccess: verifyCrmChinaUnauthorizedAccess,","    openSession: openChinaSshSession, runChild, health: checkedChinaDailyReleaseHealth, verifyCrmAccess: verifyCrmChinaUnauthorizedAccess,"]]) {
      assert.equal(source.split(after).length,2,'Health transport delta must match its exact reviewed bytes');
      source=source.replace(after,()=>before);
    }
  }
  source=projectPriorRemoval163(source);
  const before = '  async function stop(session) { if (!session) return; session.abort(); await session.exited; }\n';
  const after = '  async function stop(session) { if (session) await session.abort(); }\n';
  if (!source.includes(after)) return source;
  assert.equal(source.split(after).length, 2, 'Bounded SSH exit delta must match its exact reviewed bytes');
  return source.replace(after, () => before);
}
export const projectJapanLifecycleDailyRelease=value=>reverse(projectBoundedSshExitDailyRelease(value),daily);
export const projectJapanLifecycleWorkflow=value=>reverse(value,workflow);
