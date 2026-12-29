import {stageM1} from './m1-2027-pricing.mjs';
import {catalogReaders,CATALOG_SEARCH_RUNTIME} from './catalog-search-readers.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from './catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import {readDataServingPlan} from './data-serving-plan.mjs';
import * as lifecycleNational from './japan-lifecycle-scope.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import * as initialNational from './japan-national-initial-scope.mjs';
import {runtimeCheckoutExecutor} from './runtime-checkout-fetch.mjs';
import {isJapanNationalProfile,JAPAN_NATIONAL_EXACT_SOURCE_PROOF,japanNationalBindingReady,verifyJapanNationalPricingProjection} from './japan-national-code-scope.mjs';
import {isCatalogIdentityProfile,CATALOG_IDENTITY_RETAINED_SERVING_PLAN,CATALOG_IDENTITY_EXACT_SOURCE_PROOF,catalogIdentityBindingReady,verifyCatalogIdentityPricingProjection} from './catalog-identity-code-scope.mjs';
import {checkoutManagementPreparation,verifyManagementPreparationCheckout} from './management-preparation-runtime.mjs';
import {isJapanDriveCompleteProfile,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,japanDriveCompleteBindingReady,verifyJapanDriveCompletePricingProjection} from './japan-drive-complete-code-scope.mjs';
import {isJapanDriveSpeedProfile,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN,JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF,japanDriveSpeedBindingReady,verifyJapanDriveSpeedPricingProjection} from './japan-drive-speed-code-scope.mjs';
import {isCatalogAwdProfile,CATALOG_AWD_RETAINED_SERVING_PLAN,CATALOG_AWD_EXACT_SOURCE_PROOF,catalogAwdBindingReady,verifyCatalogAwdPricingProjection} from './catalog-brand-model-awd-code-scope.mjs';
import {isCatalogBrandModelProfile,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF,catalogBrandModelBindingReady,verifyCatalogBrandModelPricingProjection} from './catalog-brand-model-code-scope.mjs';
import {isCatalogRailProfile,CATALOG_RAIL_RETAINED_SERVING_PLAN,CATALOG_RAIL_EXACT_SOURCE_PROOF,catalogRailBindingReady,verifyCatalogRailPricingProjection} from './catalog-rail-code-scope.mjs';
import {isCatalogRecoveryProfile,CATALOG_RECOVERY_EUROPE_SERVING_PLAN,CATALOG_RECOVERY_RETAINED_SERVING_PLAN,CATALOG_RECOVERY_EXACT_SOURCE_PROOF,catalogRecoveryBindingReady,verifyCatalogRecoveryPricingProjection} from './catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile,EUROPE_MODEL_SEARCH_SPEED_EUROPE_SERVING_PLAN,EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN,EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF,europeModelSearchSpeedBindingReady,verifyEuropeModelSearchSpeedPricingProjection} from './europe-model-search-speed-code-scope.mjs';
import {unwrapEuropeServingPlan} from './europe-serving-continuity.mjs';
import {isEuropeModelSearchProfile,EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN,EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF,europeModelSearchBindingReady,verifyEuropeModelSearchPricingProjection} from './europe-model-search-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF,japanDrivePageFillEuropeBindingReady,verifyJapanDrivePageFillEuropePricingProjection} from './japan-drive-page-fill-europe-code-scope.mjs';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createEuropeSourceIdentity,EUROPE_SOURCE_SCOPE,europeSourceRoot} from './europe-contract.mjs';
import {collectEuropeSource} from './europe-intake.mjs';
import {createEuropePrefetchedPaidSourceAdapter} from './europe-source-adapter.mjs';
import {createEuropeCollectionGuard,europeStorageDiagnostic} from './europe-collection-guard.mjs';
import {createEuropeSourceDiskCapture} from './europe-source-disk.mjs';
import {saveEuropeSourceArchive} from './europe-source-archive.mjs';
import {validateEuropeCompleteSourceReference,restoreEuropeCompleteSource} from './europe-source-reuse.mjs';
import {safeEuropeImmutableDiagnostic} from './europe-immutable-write.mjs';
import {acceptsEuropeWebReader,isEuropeSourceReadFailureCode} from './europe-cycle-recovery.mjs';
import {materializeEuropeRuntimeContext,createEuropeRuntimeReader} from './europe-runtime-context.mjs';
import {managementArchiveInputs} from './runtime-management-context.mjs';
import {createPrivateEuropeGenerationStorage} from './europe-private-storage.mjs';
import {savePrivateEuropeGeneration} from './europe-private-generation.mjs';
import {isEuropeLocalProfile,verifyEuropeLocalReviewedSource,verifyEuropeLocalPricingProjection} from './europe-local-code-scope.mjs';


const execute = runtimeCheckoutExecutor('europe', promisify(execFile)), hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (v,c) => { if (!v) throw Error('europe_prepare_' + c); };
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'europe_prepare_failed';
const systemPath = path.dirname(process.execPath) + ':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';

export async function readEuropePlans(root) {
  const [plan,publishedServingCodePlan] = await Promise.all([
    fs.readFile(path.join(root,'.github/operations/catalog-next/europe-serving-plan.json'),'utf8').then(JSON.parse),
    readDataServingPlan(root,'europe')
  ]);
  const nationalDriveSuccessor=recoveryNational.isJapanNationalProfile(publishedServingCodePlan)||acceptedRecoveryNational.isJapanNationalProfile(publishedServingCodePlan)||firstResults.isJapanNationalProfile(publishedServingCodePlan)||lifecycleNational.isJapanNationalProfile(publishedServingCodePlan)||successorNational.isJapanNationalProfile(publishedServingCodePlan)||isJapanNationalProfile(publishedServingCodePlan)||initialNational.isJapanNationalProfile(publishedServingCodePlan);
  const identityTitleSuccessor=isCatalogIdentityProfile(publishedServingCodePlan);
  const driveCompleteSuccessor=isJapanDriveCompleteProfile(publishedServingCodePlan);
  const driveSpeedSuccessor=isJapanDriveSpeedProfile(publishedServingCodePlan);
  const awdSuccessor=isCatalogAwdProfile(publishedServingCodePlan);
  const brandModelSuccessor=!nationalDriveSuccessor&&!identityTitleSuccessor&&!driveCompleteSuccessor&&!driveSpeedSuccessor&&!awdSuccessor&&isCatalogBrandModelProfile(publishedServingCodePlan);
  const railSuccessor=isCatalogRailProfile(publishedServingCodePlan);
  const recoverySuccessor=isCatalogRecoveryProfile(publishedServingCodePlan);
  const speedSuccessor=isEuropeModelSearchSpeedProfile(publishedServingCodePlan);
  const searchSuccessor=isEuropeModelSearchProfile(publishedServingCodePlan);
  const successor=nationalDriveSuccessor||identityTitleSuccessor||driveCompleteSuccessor||driveSpeedSuccessor||awdSuccessor||brandModelSuccessor||railSuccessor||recoverySuccessor||speedSuccessor||searchSuccessor||isJapanDrivePageFillEuropeProfile(publishedServingCodePlan);
  const continuity=successor?unwrapEuropeServingPlan(publishedServingCodePlan):null;
  const codePlan=nationalDriveSuccessor||identityTitleSuccessor||driveCompleteSuccessor||driveSpeedSuccessor||awdSuccessor||brandModelSuccessor||railSuccessor||recoverySuccessor?CATALOG_RECOVERY_EUROPE_SERVING_PLAN:speedSuccessor?EUROPE_MODEL_SEARCH_SPEED_EUROPE_SERVING_PLAN:searchSuccessor?EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN:successor?JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN:publishedServingCodePlan;
  need(plan?.version === 1 && plan.market === 'europe' && plan.minimumYear === null && plan.intervalHours === 48
    && isEuropeLocalProfile(codePlan) && plan.runtimeSha === codePlan.runtimeSha && plan.runtimeTree === codePlan.runtimeTree
    && plan.retainedRuntime === codePlan.retainedRuntime
    && JSON.stringify(plan.encyclopedia) === JSON.stringify(codePlan.encyclopedia),'plan_binding');
  if (Object.hasOwn(plan,'bootstrapSourceArchive')) validateEuropeCompleteSourceReference(plan.bootstrapSourceArchive);
  // Europe starts with this exact reviewed runtime. Previous unrelated market
  // profiles are neither source authority nor compatible Europe readers.
  return {plan,codePlan,servingCodePlan:publishedServingCodePlan,servingRuntimeShas:nationalDriveSuccessor
    ?catalogReaders(continuity.europeServingPlans.map(entry=>entry.runtimeSha))
    :identityTitleSuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_RAIL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_AWD_RETAINED_SERVING_PLAN.runtimeSha,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN.runtimeSha,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_IDENTITY_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :driveCompleteSuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_RAIL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_AWD_RETAINED_SERVING_PLAN.runtimeSha,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN.runtimeSha,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :driveSpeedSuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_RAIL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_AWD_RETAINED_SERVING_PLAN.runtimeSha,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :awdSuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_RAIL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_AWD_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :brandModelSuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_RAIL_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :railSuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,CATALOG_RAIL_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :recoverySuccessor
    ?[plan.runtimeSha,CATALOG_RECOVERY_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :speedSuccessor
    ?[plan.runtimeSha,EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :searchSuccessor
    ?[plan.runtimeSha,EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha]
    :successor?[plan.runtimeSha,publishedServingCodePlan.runtimeSha]:[plan.runtimeSha]};
}

export function europeServingObservationParameters(runtimeShas) {
  if(Array.isArray(runtimeShas)&&runtimeShas.length===17&&runtimeShas.at(-1)===CATALOG_SEARCH_RUNTIME){
    need(runtimeShas.at(-2)===recoveryNational.JAPAN_NATIONAL_RUNTIME,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));
    return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===16&&runtimeShas[15]===recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(recoveryNational.japanNationalBindingReady()&&runtimeShas[14]===recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===15&&runtimeShas[14]===acceptedRecoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(acceptedRecoveryNational.japanNationalBindingReady()&&runtimeShas[13]===acceptedRecoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===14&&runtimeShas[13]===firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(firstResults.japanNationalBindingReady()&&runtimeShas[12]===firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===13&&runtimeShas[12]===lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(lifecycleNational.japanNationalBindingReady()&&runtimeShas[11]===lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===12&&runtimeShas[11]===successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(successorNational.japanNationalBindingReady()&&runtimeShas[10]===successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===11&&runtimeShas[10]===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanNationalBindingReady()&&runtimeShas[9]===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===10&&runtimeShas[9]===initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(initialNational.japanNationalBindingReady()&&runtimeShas[8]===initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===9&&runtimeShas[8]===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogIdentityBindingReady()&&runtimeShas[7]===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===8&&runtimeShas[7]===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanDriveCompleteBindingReady()&&runtimeShas[6]===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===7&&runtimeShas[6]===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanDriveSpeedBindingReady()&&runtimeShas[5]===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===6&&runtimeShas[5]===CATALOG_AWD_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogAwdBindingReady()&&runtimeShas[4]===CATALOG_AWD_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===5&&runtimeShas[4]===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogBrandModelBindingReady()&&runtimeShas[3]===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===4&&runtimeShas[3]===CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogRailBindingReady()&&runtimeShas[2]===CATALOG_RAIL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    europeServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===3&&runtimeShas[2]===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogRecoveryBindingReady()&&runtimeShas[0]===CATALOG_RECOVERY_EUROPE_SERVING_PLAN.runtimeSha
      &&runtimeShas[1]===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.retainedRuntime
      &&runtimeShas[2]===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
    return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===3&&runtimeShas[2]===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha){
    need(europeModelSearchSpeedBindingReady()&&runtimeShas[0]===EUROPE_MODEL_SEARCH_SPEED_EUROPE_SERVING_PLAN.runtimeSha
      &&runtimeShas[1]===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.retainedRuntime
      &&runtimeShas[2]===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
    return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===3){
    need(europeModelSearchBindingReady()&&runtimeShas[0]===EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN.runtimeSha
      &&runtimeShas[1]===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.retainedRuntime
      &&runtimeShas[2]===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
    return {runtimeShas:[...runtimeShas]};
  }
  if(Array.isArray(runtimeShas)&&runtimeShas.length===2){
    need(japanDrivePageFillEuropeBindingReady()&&runtimeShas[0]===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.retainedRuntime
      &&runtimeShas[1]===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
    return {runtimeShas:[...runtimeShas]};
  }
  need(Array.isArray(runtimeShas) && runtimeShas.length === 1
    && typeof runtimeShas[0] === 'string' && /^[a-f0-9]{40}$/.test(runtimeShas[0]),'serving_runtime_choices');
  return {runtimeSha:runtimeShas[0]};
}

export function checkedEuropeServingRuntimeObservation(observed,runtimeShas) {
  europeServingObservationParameters(runtimeShas);
  need(observed?.version === 1 && observed.kind === 'europe-host-observation-v1'
    && acceptsEuropeWebReader(runtimeShas,observed.runtimeSha),'serving_runtime_observation');
  return observed.runtimeSha;
}

export async function checkoutEuropeRuntime({root,runnerTemp,install = true}) {
  const {plan,codePlan,servingCodePlan} = await readEuropePlans(root);
  const directory = path.join(runnerTemp,'europe-runtime-' + plan.runtimeSha);
  await fs.mkdir(directory,{mode:0o700});
  const git = async args => (await execute('/usr/bin/git',args,{cwd:directory,env:{PATH:systemPath,GIT_TERMINAL_PROMPT:'0'},
    maxBuffer:32*1024**2,timeout:180000})).stdout;
  await git(['init','--quiet']);
  await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
    '--depth=2','https://github.com/jeep-jim/AvtoCena.git',plan.runtimeSha]);
  await git(['checkout','--quiet','--detach',plan.runtimeSha]);
  need(String(await git(['rev-parse','HEAD^{tree}'])).trim() === plan.runtimeTree,'runtime_tree');
  await verifyEuropeLocalReviewedSource({git,plan:codePlan});
  await verifyEuropeLocalPricingProjection({git,plan:codePlan});
  if(isJapanDrivePageFillEuropeProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=6','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyJapanDrivePageFillEuropePricingProjection({git,plan:servingCodePlan});
  }
  if(isEuropeModelSearchProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=7','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyEuropeModelSearchPricingProjection({git,plan:servingCodePlan});
  }
  if(recoveryNational.isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=20','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await recoveryNational.verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(acceptedRecoveryNational.isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=19','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await acceptedRecoveryNational.verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(firstResults.isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=18','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await firstResults.verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(lifecycleNational.isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=17','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await lifecycleNational.verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(successorNational.isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=16','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await successorNational.verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=15','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(initialNational.isJapanNationalProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=14','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await initialNational.verifyJapanNationalPricingProjection({git,plan:servingCodePlan});
  } else if(isCatalogIdentityProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=13','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyCatalogIdentityPricingProjection({git,plan:servingCodePlan});
  } else if(isJapanDriveCompleteProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=12','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyJapanDriveCompletePricingProjection({git,plan:servingCodePlan});
  } else if(isJapanDriveSpeedProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=11','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyJapanDriveSpeedPricingProjection({git,plan:servingCodePlan});
  } else if(isCatalogAwdProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=10','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyCatalogAwdPricingProjection({git,plan:servingCodePlan});
  } else if(isCatalogBrandModelProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=9','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyCatalogBrandModelPricingProjection({git,plan:servingCodePlan});
  }
  if(isCatalogRailProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=8','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyCatalogRailPricingProjection({git,plan:servingCodePlan});
  }
  if(isCatalogRecoveryProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=7','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyCatalogRecoveryPricingProjection({git,plan:servingCodePlan});
  }
  if(isEuropeModelSearchSpeedProfile(servingCodePlan)){
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=7','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyEuropeModelSearchSpeedPricingProjection({git,plan:servingCodePlan});
  }
  need(String(await git(['rev-parse','HEAD'])).trim() === plan.runtimeSha,'pricing_runtime_changed');
  await git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  const preparation = await checkoutManagementPreparation({git,runnerTemp,plan,servingPlan:servingCodePlan});
  for (const cwd of [directory,...(preparation?.directories ?? [])])
    if (install) await execute('npm',['ci','--no-audit','--no-fund'],{cwd,env:{PATH:systemPath},maxBuffer:2*1024**2,timeout:300000});
  return {directory,plan,codePlan,preparation};
}

export async function sealEuropeFile(filename) {
  const before = await fs.lstat(filename); need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1,'file_type');
  const sum = createHash('sha256'); let bytes = 0;
  for await (const part of createReadStream(filename)) { bytes += part.length; sum.update(part); }
  const after = await fs.lstat(filename);
  need(before.dev === after.dev && before.ino === after.ino && before.size === bytes && after.size === bytes
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}

/** One complete, offline-priced source generation. No live pointer changes or
 * deletion are available until every source page, report and city is ready. */
export async function prepareEuropeGeneration({root,runtimeRoot,runnerTemp,plan,owner,storage,environment = process.env,
  assertAuthority,onProgress = () => {},deadlineAt,sourceReference}) {
  let recoveryScope = 'source';
  try {
    need(typeof assertAuthority === 'function' && plan.market === 'europe' && plan.minimumYear === null,'arguments');
    if (Object.hasOwn(plan,'preparationBinding')) await verifyManagementPreparationCheckout(runtimeRoot,plan);
    let identity = createEuropeSourceIdentity({runId:owner.runId,attempt:owner.attempt,producerSha:owner.revision,scope:EUROPE_SOURCE_SCOPE});
    const directory = path.join(runnerTemp,'europe-work-' + owner.runId + '-' + owner.attempt);
    try { await fs.mkdir(directory,{mode:0o700}); } catch (error) { if (error?.code !== 'EEXIST') throw error; }
    const directoryStat = await fs.lstat(directory);
    need(directoryStat.isDirectory() && !directoryStat.isSymbolicLink() && (directoryStat.mode & 0o077) === 0
      && directoryStat.uid === process.getuid() && await fs.realpath(directory) === directory,'work_directory');
    const policy = JSON.parse(await fs.readFile(path.join(root,'data/catalog/refresh-policy-v1.json')));
    let controlFailure;
    const {checkOwner,assertEnabled} = createEuropeCollectionGuard({assertAuthority,
      readControls:() => storage.readControls(),policy,onFailure:detail => {controlFailure=detail;onProgress(detail);}});
    await assertEnabled(true);
    let summary,local;
    if (sourceReference !== undefined) {
      onProgress({phase:'europe_source_reuse_started',minimumYear:null});
      const restored = await restoreEuropeCompleteSource({reference:sourceReference,storage:storage.source,
        outputDirectory:path.join(directory,'source'),assertAuthority:assertEnabled,onProgress,deadlineAt});
      ({identity,summary,local} = restored);
    } else {
      const capture = await createEuropeSourceDiskCapture({identity,directory:path.join(directory,'source')});
      const prefetched = createEuropePrefetchedPaidSourceAdapter({apiKey:environment.AUTO_API_MOBILEDE_KEY,fetchImpl:fetch,
        assertEnabled,deadlineAt,requestDelayMs:200,startPage:capture.progress.nextPage ?? capture.progress.pages + 1});
      let pages = capture.progress.pages,providerRows = capture.progress.count,providerErrorCode;
      onProgress(pages > 0 ? {phase:'europe_source_resumed',minimumYear:null,pages,rows:providerRows,
        nextPage:capture.progress.nextPage,sourceComplete:capture.progress.sourceComplete}
        : {phase:'europe_source_started',minimumYear:null});
      let captureError;
      try { summary = await collectEuropeSource({identity,storage:capture.storage,assertEnabled:checkOwner,deadlineAt,
        now:() => new Date().toISOString(),request:async descriptor => {
          let value;
          try { value = await prefetched.request(descriptor); }
          catch (error) { providerErrorCode = /^auto_api_[a-z0-9_]{1,120}$/.test(error?.message ?? '') ? error.message : undefined; throw error; }
          pages++;
          if (Array.isArray(value?.result)) providerRows += value.result.length;
          if (pages === 1 || pages % 10 === 0) onProgress({phase:'europe_source_pages',pages,providerRows});
          return value;
        }}); } catch (error) { captureError = error; }
      finally { try { await prefetched.close(); } catch (error) { captureError ??= error; } }
      if (captureError) {
        const primaryControlFailure = isEuropeSourceReadFailureCode(captureError.message)
          && (providerErrorCode === undefined || providerErrorCode === 'auto_api_transport_failed') ? controlFailure : null;
        captureError.europePreparation = {...(primaryControlFailure ?? {phase:'source_capture'}),providerPages:pages,providerRows,
          ...(providerErrorCode ? {providerErrorCode} : {})}; throw captureError;
      }
      need(summary.sourceComplete === true,'source_incomplete');
      local = await capture.seal(summary);
      onProgress({phase:'europe_source_complete',pages:summary.pages,rows:summary.count});
      await assertEnabled(true);
      try {
        const archived = await saveEuropeSourceArchive({identity,local,storage:storage.source,
          assertAuthority:assertEnabled,onProgress,deadlineAt});
        need(archived.sourceReceiptSha256 === summary.completeSha256,'source_archive_binding');
        onProgress({phase:'europe_source_archived',pages:summary.pages,rows:summary.count,
          receiptSha256:archived.receiptSha256,physicalObjects:archived.physicalObjects.length});
      } catch (error) {
        const primaryControlFailure = isEuropeSourceReadFailureCode(error.message) ? controlFailure : null;
        error.europePreparation = {...(primaryControlFailure ?? {phase:'source_archive'}),providerPages:pages,providerRows};
        const diagnostic=europeStorageDiagnostic(error);if(diagnostic)error.europePreparation.storageDiagnostic=diagnostic;
        const immutable=safeEuropeImmutableDiagnostic(error?.immutableDiagnostic);if(immutable)error.europePreparation.immutableDiagnostic=immutable;
        throw error;
      }
    }
    await assertEnabled(true);
    recoveryScope = 'post_source';
    const calculator = stageM1(runtimeRoot,plan.runtimeSha,directory);
    const context = await materializeEuropeRuntimeContext({runtimeRoot,runtimeSha:plan.runtimeSha,m1:calculator.proof,
      encyclopedia:plan.encyclopedia,outputDirectory:path.join(directory,'context'),
      readObject:createEuropeRuntimeReader({credentials:{accessKeyId:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
        secretAccessKey:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY}})});
    const generationId = `gen_europe_${owner.runId}_${owner.attempt}`,outputDirectory = path.join(directory,'generation');
    const config = {version:1,runtimeRoot:calculator.target,runtimeSha:plan.runtimeSha,contextDirectory:context.paths.directory,
      contextReceiptSha256:context.receiptSha256,sourceInput:local.filename,sourceInputSha256:local.sha256,
      generationId,outputDirectory};
    const input = Buffer.from(JSON.stringify(config)),filename = path.join(directory,'PRICING_INPUT.json');
    await fs.writeFile(filename,input,{flag:'wx',mode:0o600});
    const status = await new Promise((resolve,reject) => {
      const child = spawn(process.execPath,[path.join(root,'scripts/run-node-with-resources.mjs'),'--import',
        pathToFileURL(path.join(root,'node_modules/tsx/dist/loader.mjs')).href,path.join(root,'scripts/catalog-next/europe-pricing-entry.mjs'),filename],
      {cwd:context.paths.directory,env:{PATH:systemPath,NODE_ENV:'production',JSON_STORAGE_DRIVER:'local',TZ:'Asia/Krasnoyarsk',
        EUROPE_PRICING_INPUT_SHA256:hash(input),AVTOCENA_CALCULATION_VERSION:context.receipt.calculationVersion},stdio:['ignore','inherit','pipe']});
      child.stderr.on('data',() => {});
      child.once('error',() => reject(Error('europe_prepare_worker_start')));
      child.once('close',resolve);
    });
    const result = JSON.parse(await fs.readFile(path.join(outputDirectory,'PRICING_RESULT.json')));
    need(status === 0 && result.completed === true && result.runtimeSha === plan.runtimeSha && result.generationId === generationId,
      /^[a-z][a-z0-9_:-]{2,160}$/.test(result.errorCode ?? '') ? result.errorCode : 'pricing_failed');
    await assertEnabled(true);
    const manifestRaw = await fs.readFile(path.join(outputDirectory,'GENERATION.json')),manifest = JSON.parse(manifestRaw);
    need(hash(manifestRaw) === result.manifestSha256 && manifest.minimumYear === null
      && manifest.rows > 0 && manifest.prepared === true,'manifest');
    const files = Object.fromEntries([...Object.values(manifest.files).map(row => row.name),'query.sqlite','GENERATION.json']
      .map(name => [name,path.join(outputDirectory,name)]));
    for (const [name,contextPath] of [['europe-market.json','markets/markets.json'],['exchange-rates.json','fees/exchange-rates.json'],
      ['editorial.json','catalog-editorial/current.json'],['encyclopedia.json','knowledge/encyclopedia/calculation-v1.json']])
      files[name] = path.join(context.paths.data,contextPath);
    const managementArchive = await managementArchiveInputs(context);
    Object.assign(files,managementArchive.files);
    const sourceDescriptor = await sealEuropeFile(files['SOURCE.json']);
    const saved = await savePrivateEuropeGeneration({storage:createPrivateEuropeGenerationStorage({owner,storage}),owner,files,
      binding:{market:'europe',generationId,runtimeSha:plan.runtimeSha,sourceDescriptorSha256:sourceDescriptor.sha256,
        generationManifestSha256:result.manifestSha256},assertAuthority:assertEnabled,onProgress,deadlineAt});
    managementArchive.verify(saved.receipt);
    const reference = {generationId,manifestSha256:result.manifestSha256,sourceObservedAt:manifest.sourceObservedAt,
      pricingAsOf:manifest.pricingAsOf,sourceRoot:europeSourceRoot(identity),sourceReceiptSha256:summary.completeSha256,
      receiptSha256:saved.receiptSha256,runtimeSha:plan.runtimeSha,owner};
    return {reference,manifest,paths:files,receipt:saved.receipt,receiptSha256:saved.receiptSha256,
      sourceRows:summary.count,rows:manifest.rows,directory};
  } catch (error) {
    if (error?.europePreparation) error.europePreparation = {...error.europePreparation,recoveryScope};
    throw error;
  }
}
