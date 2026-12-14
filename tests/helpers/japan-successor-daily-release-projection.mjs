import assert from 'node:assert/strict';
import {projectJapanCandidateDailyRelease} from './japan-candidate-daily-release-projection.mjs';

// Reverse only the exact reviewed Japan combined-count successor delta.
// Static byte hunks preserve every earlier installer projection and digest.
export const JAPAN_SUCCESSOR_DAILY_RETAINED_SHA256 = '69dbf3412f647fbac6a8d5f914c6c4ea149f6bc18950dab58cff9d71f779ea82';
const changes = Object.freeze([
  {
    "before": "",
    "after": "import * as successorNational from './japan-national-successor-scope.mjs';\n"
  },
  {
    "before": "    const national = codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;\n",
    "after": "    const successor = codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;\n    const national = successor || codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;\n"
  },
  {
    "before": "    const europe = codeUpdate && isEuropeLocalProfile(servingPlan);\n    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan)||isCatalogRecoveryProfile(servingPlan)||isCatalogBrandModelProfile(servingPlan));\n",
    "after": "    const europe = codeUpdate && !successor && isEuropeLocalProfile(servingPlan);\n    const japanPageFillEurope=codeUpdate&&!successor&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan)||isCatalogRecoveryProfile(servingPlan)||isCatalogBrandModelProfile(servingPlan));\n    const japanPageFillFixtures = successor || japanPageFillEurope;\n"
  },
  {
    "before": "    const observedJapanTiming = codeUpdate && japanObservedTimingRequired(servingPlan);\n",
    "after": "    const observedJapanTiming = successor || codeUpdate && japanObservedTimingRequired(servingPlan);\n"
  },
  {
    "before": "    const stabilityCodeUpdate = codeUpdate && servingPlan.codeScope === JAPAN_STABILITY_CODE_SCOPE;\n",
    "after": "    // This exact modern successor retains its reviewed source/fixture lineage\n    // and uses the current drive/shared-link functional checks below. Older\n    // stability profiles retain their original browser contract unchanged.\n    const stabilityCodeUpdate = codeUpdate && !successor && servingPlan.codeScope === JAPAN_STABILITY_CODE_SCOPE;\n"
  },
  {
    "before": "        && (national ? japanNationalCodeProducerPassed(servingPlan, prior.current)\n",
    "after": "        && (national ? (successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : japanNationalCodeProducerPassed(servingPlan, prior.current))\n"
  },
  {
    "before": "      if (europe) await readEuropeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n      if (japanPageFillEurope) await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n",
    "after": "      if (europe || successor) await readEuropeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n      if (japanPageFillFixtures) await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n"
  },
  {
    "before": "          ...(europe?{europeLocal:true}:{}),...(korea?{koreaLocal:true}:{}),...(uae?{uaeLocal:true}:{}),...(green?{greenLocal:true}:{}),...(georgia?{georgiaLocal:true}:{})}),\n          prior.current, candidate.runtimeSha, {includeManifestBytes: crmCodeUpdate,includeKorea:korea,includeUae:uae,includeEurope:europe,includeGreen:green,includeGeorgia:georgia});\n",
    "after": "          ...(europe||successor?{europeLocal:true}:{}),...(korea?{koreaLocal:true}:{}),...(uae?{uaeLocal:true}:{}),...(green?{greenLocal:true}:{}),...(georgia?{georgiaLocal:true}:{})}),\n          prior.current, candidate.runtimeSha, {includeManifestBytes: crmCodeUpdate,includeKorea:korea,includeUae:uae,includeEurope:europe||successor,includeGreen:green,includeGeorgia:georgia});\n"
  },
  {
    "before": "        if (europe) {\n",
    "after": "        if (europe || successor) {\n"
  },
  {
    "before": "        if(japanPageFillEurope){\n",
    "after": "        if(japanPageFillFixtures){\n"
  },
  {
    "before": "          ...(europe?{europeTarget:codePreflight.europeTarget,...europePreservedTargets(codePreflight)}:{}),\n",
    "after": "          ...(europe||successor?{europeTarget:codePreflight.europeTarget,...europePreservedTargets(codePreflight)}:{}),\n"
  },
  {
    "before": "",
    "after": "      if (successor) need(functional.japanPreserved?.retainedEuropePointerPassed === true\n        && europePreservedPassed.every(key => functional.japanPreserved[key] === true)\n        && equal(checkedEuropeLocalTarget(functional.japanPreserved.europeTarget), plan.europeTarget)\n        && equal(europePreservedTargets(functional.japanPreserved), europePreservedTargets(plan)), 'japan_successor_preserved_targets');\n"
  },
  {
    "before": "",
    "after": "          }\n          if (successor) {\n            // Exact Japan-only successor: retain all reviewed image/fixture\n            // proofs above and require fresh own-market functionality. The\n            // drive report includes the combined count/DOM/continuation gate.\n            need(observedJapanTiming && !europe && timingPolicy === JAPAN_OBSERVED_TIMING_POLICY\n              && successorNational.isJapanNationalProfile(servingPlan)\n              && successorNational.japanNationalReleaseBindingReady(), 'japan_successor_live_profile');\n            const oracleSha256 = hash(await fs.readFile(oraclePath)), japanEvidence = {};\n            for (const [label, script, outputName, validate] of [\n              ['japanSharedLinks','japan-shared-links-live.mjs','catalog-next-japan-shared-links-browser.json',japanSharedLinksLiveAcceptancePassed],\n              ['japanDrive','japan-drive-live.mjs','catalog-next-japan-drive-browser.json',japanDriveLiveAcceptancePassed],\n            ]) {\n              await activeGuard(); await progress(label === 'japanDrive' ? 'code_japan_drive_browser' : 'code_japan_shared_links_browser');\n              const output = path.join(browserDirectory, outputName), startedAt = new Date().toISOString();\n              const exit = await use.runChild({root, script:path.join(root,'scripts/catalog-next',script), args:[], cwd:browserDirectory,\n                env:{...browserEnv, ORACLE_PATH:oraclePath, EXPECTED_RELEASE_SHA:candidate.runtimeSha, VERIFICATION_NONCE:nonce, OUTPUT:output}});\n              const raw = await fs.readFile(output);\n              need(raw.length > 0 && raw.length <= 128 * 1024, 'japan_successor_live_size');\n              await fs.writeFile(path.join(root,outputName), raw, {flag:'wx',mode:0o600});\n              need(exit === 0 && validate(JSON.parse(raw), {runtimeSha:candidate.runtimeSha,nonce,\n                generationManifestSha256:candidate.generationManifestSha256,oracleSha256,\n                startedAt,finishedAt:new Date().toISOString()}), 'japan_successor_live_binding');\n              Object.assign(japanEvidence, {[label+'Required']:true,[label+'Report']:raw.toString('base64'),[label+'ReportSha256']:hash(raw)});\n              if (label === 'japanDrive') speedRaw = raw;\n            }\n            need(Buffer.isBuffer(speedRaw) && japanEvidence.japanDriveReportSha256 === hash(speedRaw), 'japan_successor_timing_report');\n            detailsRaw = Buffer.from(JSON.stringify({...details,...japanEvidence,passed:true,timingObserved:true,\n              europeTarget:plan.europeTarget,...europePreservedTargets(plan),\n              retainedEuropePointerPassed:functional.japanPreserved.retainedEuropePointerPassed,\n              ...Object.fromEntries(europePreservedPassed.map(key => [key,functional.japanPreserved[key]])),\n              precedingSpeedReportSha256:hash(speedRaw)})+'\\n');\n            need(detailsRaw.length <= JAPAN_BROWSER_DETAILS_LIMIT, 'browser_details_size');\n            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});\n"
  },
  {
    "before": "          if (codeUpdate && JAPAN_BROWSER_CODE_SCOPES.has(plan.codeScope) && !isJapanMiniRelatedCountProfile(servingPlan)\n",
    "after": "          if (codeUpdate && !successor && JAPAN_BROWSER_CODE_SCOPES.has(plan.codeScope) && !isJapanMiniRelatedCountProfile(servingPlan)\n"
  }
].map(Object.freeze));
export function projectJapanSuccessorDailyRelease(value) {
  let source = projectJapanCandidateDailyRelease(value);
  if (!source.includes('successorNational') && !source.includes('japan_successor_')) return source;
  for (const {before, after} of changes) {
    assert.equal(source.split(after).length, 2, 'Japan successor installer delta must match its exact reviewed bytes');
    source = source.replace(after, () => before);
  }
  return source;
}
