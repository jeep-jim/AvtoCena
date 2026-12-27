import {createHash} from 'node:crypto';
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
export function projectPriorRemovalB493(source) {
  if (source.includes('prior-removalB493') || source.includes('searchRollback')) {
    for (const [after,before] of [
    [
        "import {priorRemovalB493,verificationRootB493} from './prior-removalB493.mjs';\n",
        ""
    ],
    [
        "      const searchRollback = priorRemovalB493(witnessSha256, intent);\n      const historical = searchRollback || priorRemoval163(witnessSha256, intent);\n      const verificationRoot = searchRollback ? await verificationRootB493(root, directory)\n        : historical ? await verificationRoot163(root, directory) : root;\n",
        "      const historical = priorRemoval163(witnessSha256, intent);\n      const verificationRoot = historical ? await verificationRoot163(root, directory) : root;\n"
    ]
]) {
      assert.equal(source.split(after).length,2,'B493 delta must match its exact reviewed bytes');
      source=source.replace(after,()=>before);
    }
  }
  return source;
}
export function projectPriorRemoval163(source) {
  source=projectPriorRemovalB493(source);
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

// Only the two exact additions for the failed China browser child are
// reversible. No historical installer digest or admission rule changes.
export function projectChinaBrowserDiagnostic(source) {
  source=projectPriorRemovalB493(source);
  // Restore the exact prior code path for historical installer digest tests.
  if(source.includes('china-generation-health-v1')) {
    for(const [current,prior] of [
  [
    "        : observedJapanTiming ? checkedJapanServerTimingObservation(speed, {runtimeSha: candidate.runtimeSha, nonce}) : null;\n      if (!codeUpdate) {\n        need(speed?.kind === 'china-generation-health-v1' && speed.passed === true && speed.release === candidate.runtimeSha\n          && speed.nonce === nonce && speed.generationManifestSha256 === candidate.generationManifestSha256\n          && Number.isFinite(speed.healthSeconds) && speed.healthSeconds >= 0, 'generation_health');\n      } else if (!observedTiming) need(speed?.speedPassed === true, 'server_speed');\n      await guard(); await progress('daily_candidate_checked');\n",
    "        : observedJapanTiming ? checkedJapanServerTimingObservation(speed, {runtimeSha: candidate.runtimeSha, nonce}) : null;\n      if (!observedTiming) need(speed?.speedPassed === true, 'server_speed');\n      await guard(); await progress('daily_candidate_checked');\n"
  ],
  [
    "          await use.health(candidate.runtimeSha);\n          // Keep the two existing evidence slots for recovery. Only code releases run UI checks.\n          let speedRaw, detailsRaw;\n          if (!codeUpdate) {\n            speedRaw = Buffer.from(JSON.stringify(speed));\n            detailsRaw = Buffer.from(JSON.stringify({kind:'china-generation-functional-v1', passed:true,\n              release:candidate.runtimeSha, nonce, generationManifestSha256:candidate.generationManifestSha256,\n              cases: functional.cases.length, precedingSpeedReportSha256:hash(speedRaw)}));\n          } else {\n          const browserDirectory = path.join(directory, 'browser'); await fs.mkdir(path.join(browserDirectory, 'docs/operations'), {recursive: true, mode: 0o700});\n",
    "          await use.health(candidate.runtimeSha);\n          const browserDirectory = path.join(directory, 'browser'); await fs.mkdir(path.join(browserDirectory, 'docs/operations'), {recursive: true, mode: 0o700});\n"
  ],
  [
    "          const detailsPath = path.join(browserDirectory, 'china-browser-details-report.json');\n          let details;\n          if (!observedTiming) {\n",
    "          const detailsPath = path.join(browserDirectory, 'china-browser-details-report.json');\n          let speedRaw, detailsRaw, details;\n          if (!observedTiming) {\n"
  ],
  [
    "          }\n          }\n          if (georgia) await progress('code_post_browser_authority');\n",
    "          }\n          if (georgia) await progress('code_post_browser_authority');\n"
  ],
  [
    "          const outcome = await session.call('accept', {verdict: {release: candidate.runtimeSha, nonce, passed: true,\n            functionalPassed: true, speedPassed: !codeUpdate || observedTiming ? null : true,\n            ...(!codeUpdate ? {verification:'china-generation-http-v1', browserExecuted:false} : {}),\n            ...(codeUpdate && japanCountAcceptance(servingPlan) !== undefined ? {countAcceptance: japanCountAcceptance(servingPlan)} : {}),\n",
    "          const outcome = await session.call('accept', {verdict: {release: candidate.runtimeSha, nonce, passed: true,\n            functionalPassed: true, speedPassed: observedTiming ? null : true,\n            ...(codeUpdate && japanCountAcceptance(servingPlan) !== undefined ? {countAcceptance: japanCountAcceptance(servingPlan)} : {}),\n"
  ]
]) {
      assert.equal(source.split(current).length,2,'Generation verification must match its exact reviewed bytes');
      source=source.replace(current,()=>prior);
    }
  }
  const marker='// A failed child never supplies acceptance evidence.';
  if (!source.includes(marker) && !source.includes('observeChinaBrowserFailure') && !source.includes('const detailsExit =')) return source;
  const message='China browser diagnostic must match its exact reviewed bytes';
  assert.equal(source.split(marker).length,2,message);
  const start=source.indexOf(marker), end=source.indexOf('async function readBoundedRegularFile(',start);
  assert.ok(end>start,message);
  assert.equal(createHash('sha256').update(source.slice(start,end)).digest('hex'),'324ab9e89cd5d1d39b53898ee519251e8ba00f167ea3fe1d23896263e1b86658',message);
  const after="          const detailsExit = await use.runChild({root, script: path.join(root, 'scripts/catalog-next/browser-acceptance.mjs'), args: [], cwd: browserDirectory,\n            env: {...browserEnv, ORACLE_PATH: oraclePath, CHINA_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce,\n              OWNER_FILTER_BROWSER_REPORT: speedPath, CHINA_BROWSER_DETAILS_OUTPUT: detailsPath}});\n          if (detailsExit !== 0) await observeChinaBrowserFailure(detailsPath, candidate, nonce, speedRaw, progress);\n          need(detailsExit === 0, 'browser_details_failed');\n";
  const before="          need(await use.runChild({root, script: path.join(root, 'scripts/catalog-next/browser-acceptance.mjs'), args: [], cwd: browserDirectory,\n            env: {...browserEnv, ORACLE_PATH: oraclePath, CHINA_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce,\n              OWNER_FILTER_BROWSER_REPORT: speedPath, CHINA_BROWSER_DETAILS_OUTPUT: detailsPath}}) === 0, 'browser_details_failed');\n";
  assert.equal(source.split(after).length,2,message);
  return (source.slice(0,start)+source.slice(end)).replace(after,()=>before);
}

export function projectBoundedSshExitDailyRelease(source) {
  source=projectChinaBrowserDiagnostic(source);
  source=priorResults(source,firstDaily);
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
const encyclopediaWorkflow = [
  [
    "  push:\n    branches: [main]\n    paths:\n      - .github/market-runs/catalog-next-china-photo-release.json\n      - .github/market-runs/encyclopedia-domain-release.json\n",
    "  push:\n    branches: [main]\n    paths: [.github/market-runs/catalog-next-china-photo-release.json]\n"
  ],
  [
    "          node --import tsx --input-type=module -e \"import {verifyChinaCodeInvocation,prepareSelectedCodePlan} from './scripts/catalog-next/code-entry.mjs'; const invocation=verifyChinaCodeInvocation(); await prepareSelectedCodePlan({invocation});\"\n",
    "          node --import tsx --input-type=module -e \"import {verifyChinaCodeInvocation} from './scripts/catalog-next/code-entry.mjs'; verifyChinaCodeInvocation();\"\n"
  ],
  [
    " || steps.photo_scope.outputs.scope == 'catalog-encyclopedia-domain-v1'",
    ""
  ]
];
function projectEncyclopediaWorkflow(value){
  let source=String(value);
  if(source.includes('market-names-release.json')){
    const namesStep="          import {isJapanNationalProfile as isMarketNames} from './scripts/catalog-next/market-names-code-scope.mjs';\n          const scope=checkedCatalogCodeScope(plan);\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'scope=' + (isMarketNames(plan)?'catalog-market-names-v1':scope) + '\\n');";
    assert.equal(source.split(namesStep).length,2);
    source=source.replace(namesStep,"          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'scope=' + checkedCatalogCodeScope(plan) + '\\n');");
    for(const [delta,count] of [
    ["\"$PAGINATION_SHA\" == '0b4841bcc6ce0642f4617a3fd075040e8cf48b30' || ", 1],
    [
        "      - .github/market-runs/market-names-release.json\n",
        1
    ],
    [
        " || steps.photo_scope.outputs.scope == 'catalog-market-names-v1'",
        1
    ],
    [
        "steps.photo_scope.outputs.scope == 'catalog-market-names-v1' || ",
        3
    ],
    [
        "      - name: Restore the controller after verifying the exact temporary catalog plan\n        if: steps.photo_scope.outputs.scope == 'catalog-market-names-v1'\n        run: |\n          node --input-type=module <<'JS'\n          import {MARKET_NAMES_SERVING_PLAN} from './scripts/catalog-next/market-names-code-scope.mjs';\n          import {readFileSync} from 'node:fs';\n          import assert from 'node:assert/strict';\n          assert.equal(readFileSync('.github/operations/catalog-next/china-code-serving-plan.json','utf8'),JSON.stringify(MARKET_NAMES_SERVING_PLAN,null,2)+'\\n');\n          JS\n          git restore --source=HEAD --worktree -- .github/operations/catalog-next/china-code-serving-plan.json\n          git diff --exit-code HEAD --stat\n",
        1
    ]
]){
      assert.equal(source.split(delta).length,count+1,'Exact catalog release workflow delta');
      source=source.replaceAll(delta,'');
    }
  }
  if(!source.includes('encyclopedia-domain-release.json'))return source;
  for(const [after,before] of encyclopediaWorkflow){
    assert.equal(source.split(after).length,2,'Encyclopedia workflow delta must match its exact reviewed bytes');
    source=source.replace(after,()=>before);
  }
  return source;
}
// The release keeps the same runtime fixture and five-second assertion. Reverse
// only the exact bounded offline retry wrapper before checking every historical
// release digest; any broader retry or changed command remains visible.
function projectJapanDriveCountRetryWorkflow(value){
  const before='          node --import tsx tests/browser/japan-drive-count.mjs\n';
  const after='          JAPAN_DRIVE_COUNT_RUNTIME_ROOT="$PWD" node "$GITHUB_WORKSPACE/scripts/catalog-next/japan-drive-count-browser-retry.mjs"\n';
  let source=String(value);
  if(!source.includes(after))return source;
  assert.equal(source.split(after).length,2,'Japan drive count retry must match its exact reviewed bytes');
  return source.replace(after,()=>before);
}
// Recover the full original job header only for the exact split-job delta.
// All previous digest checks and artifact path assertions are still required.
const siteQueueDelta = {
  "before": "concurrency:\n  group: catalog-next-china\n  cancel-in-progress: false\n  queue: max\njobs:\n  release:\n    if: github.repository_id == '1289722938' && github.ref == 'refs/heads/main' && github.run_attempt == '1'\n    runs-on: ubuntu-24.04\n    timeout-minutes: 360\n    environment: regcloud-staging\n    env:\n      EXPECTED_CONTROLLER_SHA: ${{ inputs.controller_sha }}\n    steps:\n      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683\n        with:\n          fetch-depth: 2\n          persist-credentials: false\n      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020\n        with:\n          node-version: '24.22.3'\n          cache: npm\n      - run: npm ci --no-audit --no-fund\n      - name: Verify exact invocation and all publication contracts before host contact\n        run: |\n          node --import tsx --input-type=module -e \"import {verifyChinaCodeInvocation} from './scripts/catalog-next/code-entry.mjs'; verifyChinaCodeInvocation();\"\n          node scripts/verify-frozen-speed-baselines.mjs\n          # The unchanged Acty reader test reconstructs this exact historical tree.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git 864f1795c127a3d6b95d7b9b673228b3093f4338\n          git --no-optional-locks cat-file -e 864f1795c127a3d6b95d7b9b673228b3093f4338^{tree}\n          # Completed queue/cancellation fixtures retain their exact historical reader.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git 78c3604cd90bf4120a1e3abc3fc99a67448c396e\n          git --no-optional-locks cat-file -e 78c3604cd90bf4120a1e3abc3fc99a67448c396e^{tree}\n          # Completed cleanup tests replay only these immutable reviewed dependencies.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git fe536c785b4e373cacc6785cb2dcdf8ca16052d3\n          git --no-optional-locks cat-file -e fe536c785b4e373cacc6785cb2dcdf8ca16052d3^{tree}\n          node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-*.test.mjs tests/release-speed-guard-contract.test.mjs\n          python3 -I -B tests/catalog-next-green-release-host.test.py\n          python3 -I -B tests/catalog-next-georgia-release-host.test.py\n          python3 -I -B tests/catalog-next-georgia-gallery-host.test.py\n          python3 -I -B tests/catalog-next-japan-drive-page-fill-host.test.py\n          python3 -I -B tests/catalog-next-europe-release-host.test.py\n          python3 -I -B tests/catalog-next-europe-model-search-release-host.test.py\n          python3 -I -B tests/catalog-next-catalog-brand-model-host.test.py\n",
  "after": "concurrency:\n  group: catalog-next-site-code\n  cancel-in-progress: false\n  queue: max\njobs:\n  contracts:\n    env:\n      EXPECTED_CONTROLLER_SHA: ${{ inputs.controller_sha }}\n    if: github.repository_id == '1289722938' && github.ref == 'refs/heads/main' && github.run_attempt == '1'\n    runs-on: ubuntu-24.04\n    timeout-minutes: 360\n    steps:\n      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683\n        with:\n          fetch-depth: 2\n          persist-credentials: false\n      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020\n        with:\n          node-version: '24.22.3'\n          cache: npm\n      - run: npm ci --no-audit --no-fund\n      - name: Verify publication contracts without production access\n        run: |\n          node --import tsx --input-type=module -e \"import {verifySiteContractInvocation} from './scripts/catalog-next/code-entry.mjs'; verifySiteContractInvocation();\"\n          node scripts/verify-frozen-speed-baselines.mjs\n          # The unchanged Acty reader test reconstructs this exact historical tree.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git 864f1795c127a3d6b95d7b9b673228b3093f4338\n          git --no-optional-locks cat-file -e 864f1795c127a3d6b95d7b9b673228b3093f4338^{tree}\n          # Completed queue/cancellation fixtures retain their exact historical reader.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git 78c3604cd90bf4120a1e3abc3fc99a67448c396e\n          git --no-optional-locks cat-file -e 78c3604cd90bf4120a1e3abc3fc99a67448c396e^{tree}\n          # Completed cleanup tests replay only these immutable reviewed dependencies.\n          GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git fe536c785b4e373cacc6785cb2dcdf8ca16052d3\n          git --no-optional-locks cat-file -e fe536c785b4e373cacc6785cb2dcdf8ca16052d3^{tree}\n          node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-*.test.mjs tests/release-speed-guard-contract.test.mjs\n          python3 -I -B tests/catalog-next-green-release-host.test.py\n          python3 -I -B tests/catalog-next-georgia-release-host.test.py\n          python3 -I -B tests/catalog-next-georgia-gallery-host.test.py\n          python3 -I -B tests/catalog-next-japan-drive-page-fill-host.test.py\n          python3 -I -B tests/catalog-next-europe-release-host.test.py\n          python3 -I -B tests/catalog-next-europe-model-search-release-host.test.py\n          python3 -I -B tests/catalog-next-catalog-brand-model-host.test.py\n  release:\n    needs: contracts\n    concurrency:\n      group: catalog-next-site-install\n      cancel-in-progress: false\n      queue: max\n    if: github.repository_id == '1289722938' && github.ref == 'refs/heads/main' && github.run_attempt == '1'\n    runs-on: ubuntu-24.04\n    timeout-minutes: 360\n    environment: regcloud-staging\n    env:\n      EXPECTED_CONTROLLER_SHA: ${{ inputs.controller_sha }}\n    steps:\n      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683\n        with:\n          fetch-depth: 2\n          persist-credentials: false\n      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020\n        with:\n          node-version: '24.22.3'\n          cache: npm\n      - run: npm ci --no-audit --no-fund\n      - name: Verify exact invocation and source before host contact\n        run: |\n          node --import tsx --input-type=module -e \"import {verifyChinaCodeInvocation} from './scripts/catalog-next/code-entry.mjs'; verifyChinaCodeInvocation();\"\n          node scripts/verify-frozen-speed-baselines.mjs\n"
};
function projectSiteQueueLoadMeasurement(source) {
  const action = '      - uses: ./scripts/operations/load-action\n';
  if (!source.includes(action)) return source;

  const checkout = '          persist-credentials: false\n';
  const start = `${action}        with:\n          phase: start\n`;
  const finish = `${action}        if: always()\n        with:\n          phase: finish\n`;
  const releaseHeader = '  release:\n    needs: contracts\n';
  const measuredHeader = siteQueueDelta.after
    .replaceAll(checkout, checkout + start)
    .replace(releaseHeader, finish + releaseHeader);
  const lastArtifact = '            catalog-next-uae-local-browser.json\n          if-no-files-found: error\n          retention-days: 14\n';

  assert.equal(source.split(measuredHeader).length, 2,
    'Site queue load measurement header must match its exact reviewed bytes');
  assert.ok(source.endsWith(lastArtifact + finish),
    'Site queue load measurement footer must match its exact reviewed bytes');
  return source.replace(measuredHeader, () => siteQueueDelta.after).slice(0, -finish.length);
}

export function projectJapanLifecycleWorkflow(value){
  let source=priorResults(projectEncyclopediaWorkflow(projectJapanDriveCountRetryWorkflow(value)),firstWorkflow);
  if(source.includes('catalog-next-site-code')){
    source=projectSiteQueueLoadMeasurement(source);
    assert.equal(source.split(siteQueueDelta.after).length,2,'Site queue delta must match its exact reviewed bytes');
    source=source.replace(siteQueueDelta.after,()=>siteQueueDelta.before);
  }
  return reverse(source,workflow);
}

// Apply the exact reviewed first-results registration in reverse before
// checking the existing lifecycle, SSH and workflow byte contracts.
const recoveryWorkflow = [
  [
    "          import * as recoveryNational from './scripts/catalog-next/catalog-recovery-scope.mjs';\n          import * as acceptedRecoveryNational from './scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';\n",
    ""
  ],
  [
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_required=' + (recoveryNational.isJapanNationalProfile(plan) || acceptedRecoveryNational.isJapanNationalProfile(plan) || firstResults.isJapanNationalProfile(plan) || lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan) || isJapanNationalProfile(plan)&&JAPAN_NATIONAL_MODE==='japan-national-drive') + '\\n');\n",
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_required=' + (firstResults.isJapanNationalProfile(plan) || lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan) || isJapanNationalProfile(plan)&&JAPAN_NATIONAL_MODE==='japan-national-drive') + '\\n');\n"
  ],
  [
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_producer=' + (recoveryNational.isJapanNationalProfile(plan) ? 'recovery/japan-lifecycle-runtime-evidence.mjs' : acceptedRecoveryNational.isJapanNationalProfile(plan) ? 'recovery-accepted/japan-lifecycle-runtime-evidence.mjs' : firstResults.isJapanNationalProfile(plan) ? 'first-results/japan-lifecycle-runtime-evidence.mjs' : lifecycleNational.isJapanNationalProfile(plan) ? 'japan-lifecycle-runtime-evidence.mjs' : successorNational.isJapanNationalProfile(plan) ? 'japan-national-successor-runtime-evidence.mjs' : 'japan-national-runtime-evidence.mjs') + '\\n');\n",
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_producer=' + (firstResults.isJapanNationalProfile(plan) ? 'first-results/japan-lifecycle-runtime-evidence.mjs' : lifecycleNational.isJapanNationalProfile(plan) ? 'japan-lifecycle-runtime-evidence.mjs' : successorNational.isJapanNationalProfile(plan) ? 'japan-national-successor-runtime-evidence.mjs' : 'japan-national-runtime-evidence.mjs') + '\\n');\n"
  ],
  [
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'successor_required=' + (recoveryNational.isJapanNationalProfile(plan) || acceptedRecoveryNational.isJapanNationalProfile(plan) || firstResults.isJapanNationalProfile(plan) || lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan)) + '\\n');\n",
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'successor_required=' + (firstResults.isJapanNationalProfile(plan) || lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan)) + '\\n');\n"
  ],
  [
    "            recovery/japan-lifecycle-runtime-evidence.mjs|recovery-accepted/japan-lifecycle-runtime-evidence.mjs|first-results/japan-lifecycle-runtime-evidence.mjs|japan-lifecycle-runtime-evidence.mjs|japan-national-successor-runtime-evidence.mjs)\n",
    "            first-results/japan-lifecycle-runtime-evidence.mjs|japan-lifecycle-runtime-evidence.mjs|japan-national-successor-runtime-evidence.mjs)\n"
  ],
  [
    "        if: steps.photo_scope.outputs.scope == 'catalog-japan-pagination24-v1' || (steps.photo_scope.outputs.scope == 'catalog-japan-stability-v1' && (steps.photo_scope.outputs.successor_required != 'true' || steps.photo_scope.outputs.national_producer == 'recovery/japan-lifecycle-runtime-evidence.mjs')) || steps.photo_scope.outputs.japan_drive_page_fill_required == 'true'\n",
    "        if: steps.photo_scope.outputs.scope == 'catalog-japan-pagination24-v1' || (steps.photo_scope.outputs.scope == 'catalog-japan-stability-v1' && steps.photo_scope.outputs.successor_required != 'true') || steps.photo_scope.outputs.japan_drive_page_fill_required == 'true'\n"
  ],
  [
    "          if [[ \"$PAGINATION_SHA\" == 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296' || \"$PAGINATION_SHA\" == '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' || \"$PAGINATION_SHA\" == '9c045ef7a64c26c87da07f2534c66087c259b57d' ]]; then\n",
    "          if [[ \"$PAGINATION_SHA\" == '9c045ef7a64c26c87da07f2534c66087c259b57d' ]]; then\n"
  ]
];
function priorResults(value, changes) {
 if(value.includes("import * as recoveryNational from './scripts/catalog-next/catalog-recovery-scope.mjs';")){
  for(const [after,before] of recoveryWorkflow){
   assert.equal(value.split(after).length,2,'Catalog recovery must match its exact reviewed bytes');
   value=value.replace(after,()=>before);
  }
 }
 let source=String(value);
 if(!source.includes('japan-first-results-')&&!source.includes('japanLifecycleFor')&&!source.includes('firstResults.'))return source;
 for(const [after,before] of changes){
  assert.equal(source.split(after).length,2,'Japan first results must match its exact reviewed bytes');
  source=source.replace(after,()=>before);
 }
 return source;
}
const firstDaily = [
  [
    "import {japanLifecycleFor} from './japan-first-results-select.mjs';\n",
    "import * as lifecycleNational from './japan-lifecycle-scope.mjs';\n"
  ],
  [
    "    const lifecycle = codeUpdate && servingPlan.runtimeSha === japanLifecycleFor(servingPlan?.runtimeSha).JAPAN_NATIONAL_RUNTIME;\n",
    "    const lifecycle = codeUpdate && servingPlan.runtimeSha === lifecycleNational.JAPAN_NATIONAL_RUNTIME;\n"
  ],
  [
    "        && (national ? (lifecycle ? japanLifecycleFor(servingPlan?.runtimeSha).japanNationalCodeProducerPassed(servingPlan, prior.current) : successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : japanNationalCodeProducerPassed(servingPlan, prior.current))\n",
    "        && (national ? (lifecycle ? lifecycleNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : japanNationalCodeProducerPassed(servingPlan, prior.current))\n"
  ],
  [
    "              && (lifecycle ? japanLifecycleFor(servingPlan?.runtimeSha).isJapanNationalProfile(servingPlan) && japanLifecycleFor(servingPlan?.runtimeSha).japanNationalReleaseBindingReady()\n",
    "              && (lifecycle ? lifecycleNational.isJapanNationalProfile(servingPlan) && lifecycleNational.japanNationalReleaseBindingReady()\n"
  ]
];
const firstWorkflow = [
  ["          if [[ \"$PAGINATION_SHA\" == '9c045ef7a64c26c87da07f2534c66087c259b57d' ]]; then\n            JAPAN_PAGINATION24_REPORT=\"$RUNNER_TEMP/japan-pagination24-browser-report.json\" node --import tsx \"$GITHUB_WORKSPACE/tests/browser/ajes-first-results.mjs\"\n          elif [[ \"${{ steps.photo_scope.outputs.numeric_count_ui_required }}\" == 'true' || \"${{ steps.photo_scope.outputs.japan_drive_page_fill_required }}\" == 'true' ]]; then", "          if [[ \"${{ steps.photo_scope.outputs.numeric_count_ui_required }}\" == 'true' || \"${{ steps.photo_scope.outputs.japan_drive_page_fill_required }}\" == 'true' ]]; then"],
  [
    "          import * as firstResults from './scripts/catalog-next/japan-first-results-scope.mjs';\n",
    ""
  ],
  [
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_required=' + (firstResults.isJapanNationalProfile(plan) || lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan) || isJapanNationalProfile(plan)&&JAPAN_NATIONAL_MODE==='japan-national-drive') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_producer=' + (firstResults.isJapanNationalProfile(plan) ? 'first-results/japan-lifecycle-runtime-evidence.mjs' : lifecycleNational.isJapanNationalProfile(plan) ? 'japan-lifecycle-runtime-evidence.mjs' : successorNational.isJapanNationalProfile(plan) ? 'japan-national-successor-runtime-evidence.mjs' : 'japan-national-runtime-evidence.mjs') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'successor_required=' + (firstResults.isJapanNationalProfile(plan) || lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan)) + '\\n');\n",
    "          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_required=' + (lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan) || isJapanNationalProfile(plan)&&JAPAN_NATIONAL_MODE==='japan-national-drive') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'national_producer=' + (lifecycleNational.isJapanNationalProfile(plan) ? 'japan-lifecycle-runtime-evidence.mjs' : successorNational.isJapanNationalProfile(plan) ? 'japan-national-successor-runtime-evidence.mjs' : 'japan-national-runtime-evidence.mjs') + '\\n');\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, 'successor_required=' + (lifecycleNational.isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan)) + '\\n');\n"
  ],
  [
    "            first-results/japan-lifecycle-runtime-evidence.mjs|japan-lifecycle-runtime-evidence.mjs|japan-national-successor-runtime-evidence.mjs)\n",
    "            japan-lifecycle-runtime-evidence.mjs|japan-national-successor-runtime-evidence.mjs)\n"
  ]
];
