import assert from 'node:assert/strict';
import {projectJapanSuccessorDailyRelease} from './japan-successor-daily-release-projection.mjs';

// Reverse only the three reviewed preparation-transition hunks before the
// unchanged historical installer projections. Every original digest stays fixed.
const managementPreparationChanges=Object.freeze([
  {
    "before": "",
    "after": "import {chinaPreparationTransitionPassed} from './management-preparation-runtime.mjs';\n"
  },
  {
    "before": "export function createChinaDailyRelease({root, servingRoot, pricingPlan, servingPlan, controllerSha, runnerTemp,\n",
    "after": "export function createChinaDailyRelease({root, servingRoot, pricingPlan,preparationPlan = pricingPlan, servingPlan, controllerSha, runnerTemp,\n"
  },
  {
    "before": "    } else need(candidate.runtimeSha === prior.current.runtimeSha && candidate.imageId === prior.current.imageId\n        && candidate.pricingRuntimeSha === prior.current.pricingRuntimeSha && candidate.runtimeSha === servingPlan.runtimeSha\n        && candidate.pricingRuntimeSha === pricingPlan.runtimeSha && candidate.generationId !== prior.current.generationId, 'retained_image');\n",
    "after": "    } else need(candidate.runtimeSha === servingPlan.runtimeSha\n      && chinaPreparationTransitionPassed(prior.current,candidate,preparationPlan),'retained_image');\n"
  }
].map(Object.freeze));
// A code-only release now preserves the generation's accepted producer.
// Restore the four reviewed edits before running all earlier projections.
// Missing, duplicate and altered hunks must not be discarded by this step.
const producerChanges=Object.freeze([
  {
    "before": "",
    "after": "import {JAPAN_NATIONAL_RUNTIME,japanNationalCodeProducerPassed} from './japan-national-code-scope.mjs';\n"
  },
  {
    "before": "",
    "after": "    const national = codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;\n"
  },
  {
    "before": "        && candidate.pricingRuntimeSha === pricingPlan.runtimeSha, 'code_plan');\n",
    "after": "        && (national ? japanNationalCodeProducerPassed(servingPlan, prior.current)\n          && pricingPlan.runtimeSha === servingPlan.pricingRuntimeSha && pricingPlan.runtimeTree === servingPlan.pricingRuntimeTree\n          : candidate.pricingRuntimeSha === pricingPlan.runtimeSha), 'code_plan');\n"
  },
  {
    "before": "          && imageReceipt.pricingRuntimeSha === candidate.pricingRuntimeSha && imageReceipt.imageId === candidate.imageId\n",
    "after": "          && imageReceipt.pricingRuntimeSha === pricingPlan.runtimeSha && imageReceipt.imageId === candidate.imageId\n          && (!national || imageReceipt.pricingRuntimeTree === pricingPlan.runtimeTree)\n"
  }
].map(Object.freeze));
export function projectAcceptedChinaProducer(value){
 let source=projectJapanSuccessorDailyRelease(value);
 if(!source.includes('japanNationalCodeProducerPassed'))return source;
 for(const {before,after} of producerChanges){
  assert.equal(source.split(after).length,2,'reviewed code-only producer change must match exactly');
  source=source.replace(after,()=>before);
 }
 return source;
}

export function projectManagementPreparationDailyRelease(value){
 let source=projectAcceptedChinaProducer(value);
 if(!source.includes("from './management-preparation-runtime.mjs'"))return source;
 for(const {before,after} of managementPreparationChanges){
  assert.equal(source.split(after).length,2,'management preparation installer delta must match its exact reviewed bytes');
  source=source.replace(after,before);
 }
 return source;
}

const catalogRecoveryChanges=Object.freeze([
  {
    "before": "",
    "after": "import {isCatalogRecoveryProfile,checkedCatalogRecoveryAcceptedPredecessor} from './catalog-recovery-code-scope.mjs';\n"
  },
  {
    "before": "    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan));\n",
    "after": "    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan)||isCatalogRecoveryProfile(servingPlan));\n"
  },
  {
    "before": "    if(codeUpdate&&isEuropeModelSearchSpeedProfile(servingPlan))checkedEuropeModelSearchSpeedAcceptedPredecessor(prior.current);\n",
    "after": "    if(codeUpdate&&isCatalogRecoveryProfile(servingPlan))checkedCatalogRecoveryAcceptedPredecessor(prior.current);\n    else if(codeUpdate&&isEuropeModelSearchSpeedProfile(servingPlan))checkedEuropeModelSearchSpeedAcceptedPredecessor(prior.current);\n"
  }
].map(Object.freeze));
export function projectCatalogRecoveryDailyRelease(value){
  let source=projectCatalogBrandModelDailyRelease(value);
  if(!source.includes("from './catalog-recovery-code-scope.mjs'"))return source;
  for(const {before,after} of catalogRecoveryChanges){
    assert.equal(source.split(after).length,2,'catalog recovery installer delta must match its exact reviewed bytes');
    source=source.replace(after,before);
  }
  return source;
}


const modelSearchSpeedChanges=Object.freeze([
  {
    "before": "",
    "after": "import {isEuropeModelSearchSpeedProfile,checkedEuropeModelSearchSpeedAcceptedPredecessor} from './europe-model-search-speed-code-scope.mjs';\n"
  },
  {
    "before": "    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan));\n",
    "after": "    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan));\n"
  },
  {
    "before": "    if(codeUpdate&&isEuropeModelSearchProfile(servingPlan))checkedEuropeModelSearchAcceptedPredecessor(prior.current);\n",
    "after": "    if(codeUpdate&&isEuropeModelSearchSpeedProfile(servingPlan))checkedEuropeModelSearchSpeedAcceptedPredecessor(prior.current);\n    else if(codeUpdate&&isEuropeModelSearchProfile(servingPlan))checkedEuropeModelSearchAcceptedPredecessor(prior.current);\n"
  }
].map(Object.freeze));
export function projectEuropeModelSearchSpeedDailyRelease(value){
  let source=projectCatalogRecoveryDailyRelease(value);
  if(!source.includes("from './europe-model-search-speed-code-scope.mjs'"))return source;
  for(const {before,after} of modelSearchSpeedChanges){
    assert.equal(source.split(after).length,2,'speed model-search installer delta must match its exact reviewed bytes');
    source=source.replace(after,before);
  }
  return source;
}


// Reverse only the reviewed model-search family extension before applying the
// older exact projections. The original installer hashes remain unchanged.
export const EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256 = '0be9b0789c2da6b3410faf8cd8957999822cbcaefcf685697c1ae1066e408006';
const modelSearchChanges=Object.freeze([
  {before:'',after:"import {isEuropeModelSearchProfile,checkedEuropeModelSearchAcceptedPredecessor} from './europe-model-search-code-scope.mjs';\n"},
  {before:'    const japanPageFillEurope=codeUpdate&&isJapanDrivePageFillEuropeProfile(servingPlan);\n',
    after:'    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan));\n'},
  {before:'    if(japanPageFillEurope)checkedJapanDrivePageFillEuropeAcceptedPredecessor(prior.current);\n',
    after:'    if(codeUpdate&&isEuropeModelSearchProfile(servingPlan))checkedEuropeModelSearchAcceptedPredecessor(prior.current);\n    else if(japanPageFillEurope)checkedJapanDrivePageFillEuropeAcceptedPredecessor(prior.current);\n'},
].map(Object.freeze));
export function projectEuropeModelSearchDailyRelease(value){
  let source=projectEuropeModelSearchSpeedDailyRelease(value);
  if(!source.includes("from './europe-model-search-code-scope.mjs'"))return source;
  for(const {before,after} of modelSearchChanges){
    assert.equal(source.split(after).length,2,'model-search installer delta must match its exact reviewed bytes');
    source=source.replace(after,before);
  }
  return source;
}

// Exact six-hunk 76621e0 additive family delta over 6d6f667. Reverse this
// layer before the existing Europe projection; no historical digest is repinned.
export const JAPAN_DRIVE_PAGE_FILL_EUROPE_DAILY_RETAINED_SHA256 = '44e747f3e55ae9f2bfe862e0880ab948f876bba8663184b47f48c2fb0386ddcf';
const familyChanges = Object.freeze([
  {
    "before": "import {EUROPE_LOCAL_CODE_SCOPE, EUROPE_LOCAL_TIMING_POLICY, isEuropeLocalProfile, europeLocalSourceProofPassed, checkedEuropeLocalTarget, checkedEuropeServerTimingObservation} from './europe-local-code-scope.mjs';\n",
    "after": "import {isJapanDrivePageFillEuropeProfile,checkedJapanDrivePageFillEuropeAcceptedPredecessor} from './japan-drive-page-fill-europe-code-scope.mjs';\nimport {readJapanDrivePageFillEuropeFixtures,japanDrivePageFillEuropeFixtureProofPassed,japanDrivePageFillEuropeLiveEvidencePassed} from './japan-drive-page-fill-europe-code-browser.mjs';\nimport {EUROPE_LOCAL_CODE_SCOPE, EUROPE_LOCAL_TIMING_POLICY, isEuropeLocalProfile, europeLocalSourceProofPassed, checkedEuropeLocalTarget, checkedEuropeServerTimingObservation} from './europe-code-family.mjs';\n"
  },
  {
    "before": "",
    "after": "    const japanPageFillEurope=codeUpdate&&isJapanDrivePageFillEuropeProfile(servingPlan);\n"
  },
  {
    "before": "",
    "after": "    if(japanPageFillEurope)checkedJapanDrivePageFillEuropeAcceptedPredecessor(prior.current);\n"
  },
  {
    "before": "",
    "after": "      if (japanPageFillEurope) await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n"
  },
  {
    "before": "",
    "after": "        if(japanPageFillEurope){\n          need(japanDrivePageFillEuropeFixtureProofPassed(imageReceipt.japanDrivePageFillEuropeFixtures,servingPlan),'japan_page_fill_europe_image_scope');\n          need(equal(await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.japanDrivePageFillEuropeFixtures),'japan_page_fill_europe_fixture_binding');\n        }else need(!Object.hasOwn(imageReceipt,'japanDrivePageFillEuropeFixtures'),'japan_page_fill_europe_image_scope');\n"
  },
  {
    "before": "            detailsRaw=Buffer.from(JSON.stringify({...details,passed:true,timingObserved:true,europeTarget:plan.europeTarget,\n",
    "after": "            let japanEvidence={};\n            if(japanPageFillEurope){\n              // A code-only successor preserves the existing Europe cut and\n              // independently exercises the owner's unsorted Japan route.\n              for(const [label,script,outputName,validate] of [\n                ['japanSharedLinks','japan-shared-links-live.mjs','catalog-next-japan-shared-links-browser.json',japanSharedLinksLiveAcceptancePassed],\n                ['japanDrive','japan-drive-live.mjs','catalog-next-japan-drive-browser.json',japanDriveLiveAcceptancePassed],\n              ]){\n                await activeGuard();await progress(label==='japanDrive'?'code_japan_drive_browser':'code_japan_shared_links_browser');\n                const output=path.join(browserDirectory,outputName),startedAt=new Date().toISOString();\n                const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next',script),args:[],cwd:browserDirectory,\n                  env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,VERIFICATION_NONCE:nonce,OUTPUT:output}});\n                const bytes=await fs.readFile(output);need(bytes.length>0&&bytes.length<=128*1024,'japan_page_fill_europe_live_size');\n                await fs.writeFile(path.join(root,outputName),bytes,{flag:'wx',mode:0o600});\n                need(exit===0&&validate(JSON.parse(bytes),{runtimeSha:candidate.runtimeSha,nonce,\n                  generationManifestSha256:candidate.generationManifestSha256,oracleSha256,\n                  startedAt,finishedAt:new Date().toISOString()}),'japan_page_fill_europe_live_binding');\n                Object.assign(japanEvidence,{[label+'Required']:true,[label+'Report']:bytes.toString('base64'),[label+'ReportSha256']:hash(bytes)});\n              }\n              need(japanDrivePageFillEuropeLiveEvidencePassed(japanEvidence,{runtimeSha:candidate.runtimeSha,nonce,\n                generationManifestSha256:candidate.generationManifestSha256,oracleSha256}),'japan_page_fill_europe_live_evidence');\n            }\n            detailsRaw=Buffer.from(JSON.stringify({...details,...japanEvidence,passed:true,timingObserved:true,europeTarget:plan.europeTarget,\n"
  }
].map(Object.freeze));

export function projectJapanDrivePageFillEuropeDailyRelease(value) {
  let source = projectEuropeModelSearchDailyRelease(value);
  if (!source.includes("from './europe-code-family.mjs'")) return source;
  for (const {before, after} of familyChanges) {
    assert.equal(source.split(after).length, 2, 'combined Japan/Europe installer delta must match its exact reviewed bytes');
    source = source.replace(after, before);
  }
  return source;
}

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
  let source = projectJapanDrivePageFillEuropeDailyRelease(value);
  if (!source.includes("from './europe-local-code-scope.mjs'")) return source;
  for (const {before, after} of changes) {
    assert.equal(source.split(after).length, 2, 'Europe installer delta must match its exact reviewed bytes');
    source = source.replace(after, before);
  }
  return source;
}

// Reverse the exact additive child before applying historical installer hashes.
export const CATALOG_BRAND_MODEL_DAILY_RETAINED_SHA256="6b08d12dfa020fa2f44868ba17304803279abb8a5f1743d86ec80fc70c714c3c";
const brandModelChanges=Object.freeze([{"before":"","after":"import {isCatalogBrandModelProfile,checkedCatalogBrandModelAcceptedPredecessor} from './catalog-brand-model-code-scope.mjs';\nimport {readCatalogBrandModelFixtures,catalogBrandModelFixtureProofPassed} from './catalog-brand-model-code-browser.mjs';\n"},{"before":"    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan)||isCatalogRecoveryProfile(servingPlan));\n","after":"    const japanPageFillEurope=codeUpdate&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan)||isCatalogRecoveryProfile(servingPlan)||isCatalogBrandModelProfile(servingPlan));\n"},{"before":"    if(codeUpdate&&isCatalogRecoveryProfile(servingPlan))checkedCatalogRecoveryAcceptedPredecessor(prior.current);\n","after":"    if(codeUpdate&&isCatalogBrandModelProfile(servingPlan))checkedCatalogBrandModelAcceptedPredecessor(prior.current);\n    else if(codeUpdate&&isCatalogRecoveryProfile(servingPlan))checkedCatalogRecoveryAcceptedPredecessor(prior.current);\n"},{"before":"    await verifyRuntime(); await guard(); await use.health(prior.current.runtimeSha);\n","after":"    await verifyRuntime();\n    if(codeUpdate&&isCatalogBrandModelProfile(servingPlan))await readCatalogBrandModelFixtures({runtimeRoot:servingRoot,plan:servingPlan});\n    await guard(); await use.health(prior.current.runtimeSha);\n"},{"before":"","after":"        if(isCatalogBrandModelProfile(servingPlan)){\n          need(catalogBrandModelFixtureProofPassed(imageReceipt.catalogBrandModelFixtures,servingPlan),'catalog_brand_model_image_scope');\n          need(equal(await readCatalogBrandModelFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.catalogBrandModelFixtures),'catalog_brand_model_fixture_binding');\n        }else need(!Object.hasOwn(imageReceipt,'catalogBrandModelFixtures'),'catalog_brand_model_image_scope');\n"}].map(Object.freeze));
export function projectCatalogBrandModelDailyRelease(value){
 let source=projectManagementPreparationDailyRelease(value);
 if(!source.includes("from './catalog-brand-model-code-scope.mjs'"))return source;
 for(const {before,after} of brandModelChanges){
  assert.equal(source.split(after).length,2,'brand/model installer delta must match its exact reviewed bytes');
  source=source.replace(after,before);
 }
 return source;
}
