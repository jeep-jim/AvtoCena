import assert from 'node:assert/strict';

// Exact additive Europe installer delta. Only these reviewed bytes are reversed;
// historical Japan/Georgia installer hashes and their predicates remain fixed.
export const EUROPE_DAILY_RETAINED_SHA256 = '657ee23fd2829479d45b513aee610ed1fac911eff9c89695942662d874f90127';
const changes = Object.freeze([
  {
    "before": "",
    "after": "import {EUROPE_LOCAL_CODE_SCOPE, EUROPE_LOCAL_TIMING_POLICY, isEuropeLocalProfile, europeLocalSourceProofPassed, checkedEuropeLocalTarget, checkedEuropeServerTimingObservation} from './europe-local-code-scope.mjs';\nimport {readEuropeLocalFixtures, europeLocalFixtureProofPassed, europeLocalLiveAcceptancePassed} from './europe-local-code-browser.mjs';\n"
  },
  {
    "before": "export function checkedChinaCodePreflight(value, previous, runtimeSha, {includeManifestBytes = false, includeKorea = false, includeUae = false, includeGreen = false, includeGeorgia = false} = {}) {\n",
    "after": "const europePreservedTargets = value => ({\n  preservedKoreaTarget:checkedKoreaLocalTarget(value.preservedKoreaTarget),\n  preservedUaeTarget:checkedUaeLocalTarget(value.preservedUaeTarget),\n  preservedGreenTarget:checkedGreenLocalTarget(value.preservedGreenTarget),\n  preservedGeorgiaTarget:checkedGeorgiaLocalTarget(value.preservedGeorgiaTarget),\n});\nconst europePreservedPassed = Object.freeze(['retainedKoreaPointerPassed','retainedUaePointerPassed',\n  'retainedGreenPointerPassed','retainedGeorgiaPointerPassed']);\nexport function checkedChinaCodePreflight(value, previous, runtimeSha, {includeManifestBytes = false, includeKorea = false, includeUae = false, includeEurope = false, includeGreen = false, includeGeorgia = false} = {}) {\n"
  },
  {
    "before": "",
    "after": "    ...(includeEurope ? {europeTarget:checkedEuropeLocalTarget(value.europeTarget),...europePreservedTargets(value)} : {}),\n"
  },
  {
    "before": "",
    "after": "    const europe = codeUpdate && isEuropeLocalProfile(servingPlan);\n"
  },
  {
    "before": "    const observedTiming = georgia || green || uae || korea || observedJapanTiming;\n    const timingPolicy = georgia ? GEORGIA_LOCAL_TIMING_POLICY : green ? GREEN_LOCAL_TIMING_POLICY : uae ? UAE_LOCAL_TIMING_POLICY : korea ? KOREA_LOCAL_TIMING_POLICY : JAPAN_OBSERVED_TIMING_POLICY;\n",
    "after": "    const observedTiming = europe || georgia || green || uae || korea || observedJapanTiming;\n    const timingPolicy = europe ? EUROPE_LOCAL_TIMING_POLICY : georgia ? GEORGIA_LOCAL_TIMING_POLICY : green ? GREEN_LOCAL_TIMING_POLICY : uae ? UAE_LOCAL_TIMING_POLICY : korea ? KOREA_LOCAL_TIMING_POLICY : JAPAN_OBSERVED_TIMING_POLICY;\n"
  },
  {
    "before": "",
    "after": "      if (europe) await readEuropeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n"
  },
  {
    "before": "          ...(korea?{koreaLocal:true}:{}),...(uae?{uaeLocal:true}:{}),...(green?{greenLocal:true}:{}),...(georgia?{georgiaLocal:true}:{})}),\n          prior.current, candidate.runtimeSha, {includeManifestBytes: crmCodeUpdate,includeKorea:korea,includeUae:uae,includeGreen:green,includeGeorgia:georgia});\n",
    "after": "          ...(europe?{europeLocal:true}:{}),...(korea?{koreaLocal:true}:{}),...(uae?{uaeLocal:true}:{}),...(green?{greenLocal:true}:{}),...(georgia?{georgiaLocal:true}:{})}),\n          prior.current, candidate.runtimeSha, {includeManifestBytes: crmCodeUpdate,includeKorea:korea,includeUae:uae,includeEurope:europe,includeGreen:green,includeGeorgia:georgia});\n"
  },
  {
    "before": "",
    "after": "        if (europe) {\n          need(europeLocalSourceProofPassed(imageReceipt.europeLocalReviewedSource,servingPlan)\n            && europeLocalFixtureProofPassed(imageReceipt.europeLocalFixtures,servingPlan), 'europe_image_scope');\n          need(equal(await readEuropeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.europeLocalFixtures), 'europe_fixture_binding');\n        } else need(!Object.hasOwn(imageReceipt,'europeLocalReviewedSource') && !Object.hasOwn(imageReceipt,'europeLocalFixtures'), 'europe_image_scope');\n"
  },
  {
    "before": "",
    "after": "          ...(europe?{europeTarget:codePreflight.europeTarget,...europePreservedTargets(codePreflight)}:{}),\n"
  },
  {
    "before": "",
    "after": "      if (europe) need(functional.europe?.generationId === plan.europeTarget.generationId\n        && functional.europe?.manifestSha256 === plan.europeTarget.manifestSha256\n        && ['catalogPassed','identityPassed',...europePreservedPassed].every(key=>functional.europe[key]===true)\n        && equal(europePreservedTargets(functional.europe),europePreservedTargets(plan)),'europe_candidate_functional');\n"
  },
  {
    "before": "",
    "after": "        : europe ? checkedEuropeServerTimingObservation(speed, {runtimeSha:candidate.runtimeSha,nonce})\n"
  },
  {
    "before": "            phase: georgia ? 'independent-georgia-functional' : green ? 'independent-green-functional' : uae ? 'independent-uae-functional' : korea ? 'independent-korea-functional' : observedJapanTiming ? 'independent-japan-functional' : 'independent-china-daily',\n",
    "after": "            phase: europe ? 'independent-europe-functional' : georgia ? 'independent-georgia-functional' : green ? 'independent-green-functional' : uae ? 'independent-uae-functional' : korea ? 'independent-korea-functional' : observedJapanTiming ? 'independent-japan-functional' : 'independent-china-daily',\n"
  },
  {
    "before": "            details = {version: 1, kind: georgia ? 'georgia-code-browser-details-v1' : green ? 'green-code-browser-details-v1' : uae ? 'uae-code-browser-details-v1' : korea ? 'korea-code-browser-details-v1' : 'japan-code-browser-details-v1', passed: false,\n",
    "after": "            details = {version: 1, kind: europe ? 'europe-code-browser-details-v1' : georgia ? 'georgia-code-browser-details-v1' : green ? 'green-code-browser-details-v1' : uae ? 'uae-code-browser-details-v1' : korea ? 'korea-code-browser-details-v1' : 'japan-code-browser-details-v1', passed: false,\n"
  },
  {
    "before": "",
    "after": "            need(detailsRaw.length <= 256*1024,'browser_details_size');\n            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});\n          }\n          if (europe) {\n            await activeGuard(); await progress('code_europe_browser');\n            const output=path.join(browserDirectory,'europe-local-browser.json');\n            const startedAt=new Date().toISOString(),oracleSha256=hash(await fs.readFile(oraclePath));\n            const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/europe-local-live.mjs'),\n              args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,\n                VERIFICATION_NONCE:nonce,EUROPE_GENERATION_ID:plan.europeTarget.generationId,\n                EUROPE_MANIFEST_SHA256:plan.europeTarget.manifestSha256,\n                ...Object.fromEntries(['Korea','Uae','Green','Georgia'].flatMap(name=>[\n                  ['PRESERVED_'+name.toUpperCase()+'_GENERATION_ID',plan['preserved'+name+'Target'].generationId],\n                  ['PRESERVED_'+name.toUpperCase()+'_MANIFEST_SHA256',plan['preserved'+name+'Target'].manifestSha256]])),OUTPUT:output}});\n            const raw=await fs.readFile(output); need(raw.length > 0 && raw.length <= 128*1024, 'europe_live_size');\n            await fs.writeFile(path.join(root,'catalog-next-europe-local-browser.json'),raw,{flag:'wx',mode:0o600});\n            need(exit === 0 && europeLocalLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce,\n              generationManifestSha256:candidate.generationManifestSha256,oracleSha256,europeTarget:plan.europeTarget,...europePreservedTargets(plan),\n              startedAt,finishedAt:new Date().toISOString()}), 'europe_live_binding');\n            speedRaw=raw;\n            detailsRaw=Buffer.from(JSON.stringify({...details,passed:true,timingObserved:true,europeTarget:plan.europeTarget,\n              ...europePreservedTargets(plan),...Object.fromEntries(europePreservedPassed.map(key=>[key,true])),\n              precedingSpeedReportSha256:hash(raw),europeReportBase64:raw.toString('base64'),europeReportSha256:hash(raw)})+'\\n');\n"
  }
].map(Object.freeze));

export function projectEuropeDailyRelease(value) {
  let source = Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
  if (!source.includes("from './europe-local-code-scope.mjs'")) return source;
  for (const {before, after} of changes) {
    assert.equal(source.split(after).length, 2, 'Europe installer delta must match its exact reviewed bytes');
    source = source.replace(after, before);
  }
  return source;
}
