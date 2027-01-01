import {m1Requested} from './m1-2027-pricing.mjs';
import {AUTOPAPA_CAPTURE_TRANSPORT_ERRORS} from './georgia-provider-capture.mjs';
import {catalogReaders,CATALOG_SEARCH_RUNTIME} from './catalog-search-readers.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import {readDataServingPlan} from './data-serving-plan.mjs';
import * as lifecycleNational from './japan-lifecycle-scope.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import * as initialNational from './japan-national-initial-scope.mjs';
import {japanNationalBindingReady,JAPAN_NATIONAL_EXACT_SOURCE_PROOF} from './japan-national-code-scope.mjs';
import {catalogIdentityBindingReady,CATALOG_IDENTITY_EXACT_SOURCE_PROOF} from './catalog-identity-code-scope.mjs';
import {japanDriveCompleteBindingReady,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF} from './japan-drive-complete-code-scope.mjs';
import {japanDriveSpeedBindingReady,JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF} from './japan-drive-speed-code-scope.mjs';
import {catalogAwdBindingReady,CATALOG_AWD_EXACT_SOURCE_PROOF} from './catalog-brand-model-awd-code-scope.mjs';
import {catalogBrandModelBindingReady,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF} from './catalog-brand-model-code-scope.mjs';
import {catalogRailBindingReady,CATALOG_RAIL_EXACT_SOURCE_PROOF} from './catalog-rail-code-scope.mjs';
import {catalogRecoveryBindingReady,CATALOG_RECOVERY_EXACT_SOURCE_PROOF} from './catalog-recovery-code-scope.mjs';
import {europeModelSearchSpeedBindingReady,EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF} from './europe-model-search-speed-code-scope.mjs';
import {europeModelSearchBindingReady,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF} from './europe-model-search-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,japanDrivePageFillEuropeBindingReady,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF} from './japan-drive-page-fill-europe-code-scope.mjs';
import {unwrapEuropeServingPlan} from './europe-serving-continuity.mjs';
import {EUROPE_LOCAL_EXACT_SOURCE_PROOF,europeLocalBindingReady} from './europe-local-code-scope.mjs';
import {isJapanDrivePageFillProfile,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from './japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from './japan-drive-count-code-scope.mjs';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from './georgia-gallery-code-scope.mjs';
import {isGeorgiaRecommendationsProfile,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from './georgia-recommendations-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from './georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from './japan-shared-links-code-scope.mjs';
import {isJapanDriveProfile,JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {isGeorgiaLocalProfile} from './georgia-local-code-scope.mjs';
import {isGeorgiaUiProfile,GEORGIA_UI_EXACT_SOURCE_PROOF,georgiaUiBindingReady} from './georgia-ui-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {safeParserStorageDiagnostic,safeParserImmutableDiagnostic} from './parser-market-immutable-write.mjs';
import {safeGeorgiaSourceStorageDiagnostic,safeGeorgiaSourceImmutableDiagnostic} from './georgia-source-immutable-write.mjs';
import {runParserMarketCycle,createParserMarketLeaseManager,checkedParserServingRuntimeChoices,PARSER_INSTALL_FILES} from './parser-market-cycle.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {RETAINED_GALLERY_READ_FILES,RETAINED_GALLERY_REPAIR_READ_FILES} from './georgia-retained-gallery.mjs';
import {GEORGIA_PRESENTATION_INSTALL_OPERATION,readGeorgiaPresentationInstallPlan,assertGeorgiaPresentationCandidate}
 from './georgia-presentation-install.mjs';
import {GEORGIA_FIELD_INSTALL_OPERATION,readGeorgiaFieldInstallPlan,assertGeorgiaFieldCandidate}
 from './georgia-field-install.mjs';
import {GEORGIA_GALLERY_INSTALL_OPERATION,readGeorgiaGalleryInstallPlan,restoreGeorgiaGalleryInstallEvidence}
 from './georgia-gallery-install.mjs';
import {GEORGIA_GALLERY_REPAIR_INSTALL_OPERATION,readGeorgiaGalleryRepairInstallPlan,restoreGeorgiaGalleryRepairInstallEvidence}
 from './georgia-gallery-repair-install.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,georgiaPresentationBindingReady} from './georgia-presentation-code-scope.mjs';
import {openParserMarketDataSsh} from './parser-market-data-ssh.mjs';
import {georgiaSavedSourceRoot} from './georgia-saved-source.mjs';
import {parserProviderSourceRoot} from './parser-source-storage.mjs';
import {validateGeorgiaOwnedCompleteSource} from './georgia-complete-source-entry.mjs';
import {validateGeorgiaHostAutoPapa,georgiaHostProgress} from './georgia-complete-source-host-contract.mjs';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingBaseline,enumerateGeorgiaProviderPreservingObjects}
 from './georgia-provider-preserving-source.mjs';
import {createGeorgiaRuntimeReader} from './georgia-runtime-context.mjs';
import {createGeorgiaPresentationRequest as createGeorgiaCyclePresentationRequest} from './georgia-presentation-request.mjs';
import {readGeorgiaCycleSavedSourcePlan,selectGeorgiaCycleSavedSource,replayGeorgiaCycleSavedSource}
 from './georgia-cycle-saved-source.mjs';
export {createGeorgiaCyclePresentationRequest};
import {checkoutGeorgiaPricingRuntime,georgiaPricingRuntimeDirectory,readGeorgiaPreparationPlan,
  prepareGeorgiaPrivateGeneration,validateGeorgiaSourceReference,georgiaSourceMatchesReference,
  GEORGIA_PREPARATION_SOURCE_IDS} from './georgia-native-prepare.mjs';

export const GEORGIA_CYCLE_ROOT=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
const ROOT=GEORGIA_CYCLE_ROOT;
export const GEORGIA_CYCLE_PLAN='.github/operations/catalog-next/georgia-cycle-plan.json';
export const GEORGIA_CYCLE_MARKER='.github/market-runs/catalog-next-georgia-cycle.json';
export const GEORGIA_CYCLE_OPERATION='cycle-georgia-saved-catalog-v1';
export const GEORGIA_FINALIZE_OPERATION='finalize-georgia-saved-catalog-v1';
export const GEORGIA_CYCLE_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-cycle.yml@refs/heads/main';
export const GEORGIA_CYCLE_REPORT='catalog-next-georgia-cycle-report.json';
export const GEORGIA_SERVING_RUNTIME_SHA='21abbc5081cfda6175d237fd3a3b11c0d6b7194b';
export const GEORGIA_SERVING_RUNTIME_TREE='6a5af28bd375e828c31255a207c0d2c5fd4419b2';
const RETAINED_RUNTIME='b638952e1c32255b2aa44999894c4712532cdafb';
const PRICING_RUNTIME='1d5bb7455c162a65bf06e1b20f392122badfad66';
const collectHostSource=async args=>{
 const host=await import('./georgia-complete-source-host-controller.mjs');
 need(host.GEORGIA_HOST_CYCLE_LEASE_PROTOCOL==='private-current-lease-read-v1','source_host_lease_protocol');
 return host.collectGeorgiaCompleteSourceOnHost(args);
};
const need=(value,code)=>{if(!value)throw Error('georgia_cycle_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>parserMarketStateModel('georgia').digest(a)===parserMarketStateModel('georgia').digest(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
// A provider and runtime input can fail independently. Export only fixed
// local codes. Neither the raw response nor text from the provider is a code.
const captureCodes=new Set([
 ...['encoding','challenge','canonical_identity_conflict','duplicate_article','empty_listing_unproven',
  'pager_unknown','pager_link_scope','current_page_binding','next_conflict','next_sequence','terminal_unproven']
  .map(code=>'georgia_autopapa_html_'+code),
 ...AUTOPAPA_CAPTURE_TRANSPORT_ERRORS,
 ...['request_failed','redirected','http_status','content_type','parse_failed',
  'terminal_before_advertised_page','analysis_changed','incomplete_receipt'].map(code=>'georgia_provider_capture_'+code),
 ...['source_ids','bundled_capability','bundled_inventory_scope','bundled_git_unavailable','bundled_blob',
  'bundled_inventory_binding','bundled_runtime_changed','read_scope','read_failed','required_object_missing',
  'object_metadata','transport_failed','fx_request_failed'].map(code=>'georgia_runtime_context_'+code),
 'georgia_context_bundled_receipt','georgia_context_bundled_files','georgia_context_bundled_file','georgia_context_bundled_digest',
]);
// Only local literal diagnostics may cross the publication log boundary.
const presentationFailures = new Map([
 ['georgia_gallery_capture_ssh_', new Set(['source_clock','source_expired','fresh_source','fresh_census','parent',
  'ready','start_timeout','worker_shutdown_unverified','response_binding','close_receipt','protocol','closed','timeout'])],
 ['georgia_presentation_capture_', new Set(['challenge','http_status','transport','source_deadline','transport_unavailable','redirect','incomplete','batch_result','prefix_changed','journal_hash','part_decoded_readback'])],
 ['georgia_retained_gallery_', new Set([
  'field_binding','field_detail_drive','field_detail_power','field_detail_schema',
  'field_details','field_evidence_binding','field_file_changed','field_gallery_binding',
  'field_inherited_binding','field_parent_binding','field_price_binding','field_records',
  'field_row_binding','field_source_binding',
  'manifest_binding','manifest_file','gallery_archive','gallery_missing','gallery_count','retained_missing','photo_file_changed','repair_file_changed','unverified_gallery_regression','unverified_gallery_regression_source','unverified_gallery_regression_old_cover','unverified_gallery_regression_new_cover','unverified_gallery_regression_changed_cover',
  'unverified_gallery_regression_changed_cover_unattempted',
  'unverified_gallery_regression_changed_cover_401',
  'unverified_gallery_regression_changed_cover_403',
  'unverified_gallery_regression_changed_cover_404',
  'unverified_gallery_regression_changed_cover_410','refusal_count'])],
 ['georgia_prepared_presentation_', new Set(['prepared_input_changed','source_snapshot','current_fx','gallery_census','capture_result','refusal_result','generation_result','completion_proof','gallery_refusal_result','gallery_result','gallery_pool','gallery_pool_close'])],
 ['georgia_presentation_generation_', new Set(['parent_rows','gallery_record','gallery_failure','gallery_census','retained_offer_binding','calculation_mutation','row_cardinality','details_integrity'])],
]);
// Run 49503296249 verified the saved bytes, but could not establish gallery
// continuity. Keep the archive intact and collect fresh provider data under
// the ordinary native lease. This exception applies only after plan validation.
export function eligibleGeorgiaReplay(selected){
 return selected?.sourceReference.collectionSha256==='8d481fe8756e244f68c1876506f86f907d68e38a01a49087caab9a4c6f214a45'?null:selected;
}
export function safeGeorgiaPresentationFailure(message) {
 if(typeof message!=='string')return null;
 for(const [prefix,allowed] of presentationFailures){
  if(message.startsWith(prefix))return allowed.has(message.slice(prefix.length))?message:prefix+'failed';
 }
 return null;
}
const safe=error=>{
 let message;try{message=Object.getOwnPropertyDescriptor(error,'message')?.value;}catch{}
 if(captureCodes.has(message))return message;
 const stageFailure=safeGeorgiaPresentationFailure(message);if(stageFailure)return stageFailure;
 return typeof message==='string'&&/^(?:georgia_(?:cycle_native|presentation_install|field_install|gallery_install|gallery_derivative|host_source|complete_native|complete_source|saved_source|native_prepare|prepare|source_inventory|autopapa_provider|myauto_source)|parser_(?:cycle|state|retention|storage|generation|private|immutable|ssh|host)|readonly_invocation)_[a-z0-9_]{1,120}$/.test(message)
  ?message:'georgia_cycle_native_failed';
};
const log=value=>process.stdout.write(JSON.stringify(value)+'\n');
const git=(root,args)=>{
 try{return execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:65536});}
 catch{throw Error('georgia_cycle_native_git_unverified');}
};

/** Only the compiled cycle profile and its private acquired lease reach the
 * immutable source worker. Broader runner storage and publication capabilities
 * remain in this process. The worker independently reads current lease/controls. */
export async function collectGeorgiaCycleSourceOnHost({root,directory,privateKey,identity,invocation,storageCredentials,
 cycleLease,assertNativeAuthority,onProgress,sourceMode,collect=collectHostSource}={}){
 need(invocation?.action==='cycle'&&invocation.sourceSha===identity?.revision,'source_host_action');
 need(sourceMode===undefined||sourceMode==='provider-preserving','source_host_mode');
 const preserving=sourceMode==='provider-preserving';
 const result=await collect({root,directory,privateKey,identity,invocation,profile:preserving?'autopapa-cycle':'cycle',storageCredentials,
  cycleLease,assertNativeAuthority,onProgress});
 need(result?.executionMode==='reg-host-worker-v1'&&result.sshSessions===1&&result.providerSessions===(preserving?1:2)
  &&result.hostCleanupConfirmed===true&&natural(result.cycleLeaseChecks)&&result.cycleLeaseChecks>0,'source_host_result');
 return result;
}

export function verifyGeorgiaNativeHead({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&environment.GITHUB_REPOSITORY_ID==='1289722938'
  &&environment.GITHUB_REF==='refs/heads/main'&&environment.GITHUB_RUN_ATTEMPT==='1'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID))
  &&/^[a-f0-9]{40}$/.test(environment.GITHUB_SHA??''),'identity');
 need(git(root,['rev-parse','HEAD']).trim()===environment.GITHUB_SHA,'head');
 git(root,['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);
 return {version:1,event:environment.GITHUB_EVENT_NAME,sourceSha:environment.GITHUB_SHA,approvedSourceSha:environment.GITHUB_SHA};
}

/** One fixed marker path. A saved replacement is push-only and obtains
 * its exact saved references from a separate reviewed plan, never marker data. */
export function verifyGeorgiaCycleInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_CYCLE_WORKFLOW&&environment.GITHUB_JOB==='cycle','workflow');
 const identity=verifyGeorgiaNativeHead({root,environment});
 if(environment.GITHUB_EVENT_NAME==='schedule')return {...identity,action:'cycle'};
 if(environment.GITHUB_EVENT_NAME==='workflow_dispatch'){
  need(['cycle','finalize'].includes(environment.GEORGIA_CYCLE_ACTION),'action');
  return {...verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_CYCLE_MARKER,operation:GEORGIA_CYCLE_OPERATION}),
   action:environment.GEORGIA_CYCLE_ACTION};
 }
 need(environment.GITHUB_EVENT_NAME==='push','event');
 let marker;try{marker=JSON.parse(git(root,['show',identity.sourceSha+':'+GEORGIA_CYCLE_MARKER]));}catch{throw Error('georgia_cycle_native_marker');}
 need([GEORGIA_CYCLE_OPERATION,GEORGIA_FINALIZE_OPERATION,GEORGIA_PRESENTATION_INSTALL_OPERATION,GEORGIA_FIELD_INSTALL_OPERATION,GEORGIA_GALLERY_INSTALL_OPERATION,GEORGIA_GALLERY_REPAIR_INSTALL_OPERATION].includes(marker?.operation),'operation');
 return {...verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_CYCLE_MARKER,operation:marker.operation}),
  action:marker.operation===GEORGIA_FINALIZE_OPERATION?'finalize'
   :marker.operation===GEORGIA_PRESENTATION_INSTALL_OPERATION?'install-presentation'
   :marker.operation===GEORGIA_FIELD_INSTALL_OPERATION?'install-fields'
   :marker.operation===GEORGIA_GALLERY_INSTALL_OPERATION?'install-galleries'
   :marker.operation===GEORGIA_GALLERY_REPAIR_INSTALL_OPERATION?'install-gallery-repair':'cycle'};
}

export function validateGeorgiaCyclePlan(plan,preparationPlan){
 need(plan&&Object.keys(plan).sort().join(',')==='bootstrapReference,intervalHours,market,minimumYear,retainedRuntime,runtimeSha,runtimeTree,version'
  &&plan.version===1&&plan.market==='georgia'&&plan.minimumYear===2015&&plan.intervalHours===48
  &&/^[a-f0-9]{40}$/.test(GEORGIA_SERVING_RUNTIME_SHA??'')&&/^[a-f0-9]{40}$/.test(GEORGIA_SERVING_RUNTIME_TREE??'')
  &&plan.runtimeSha===GEORGIA_SERVING_RUNTIME_SHA&&plan.runtimeTree===GEORGIA_SERVING_RUNTIME_TREE
  &&plan.retainedRuntime===RETAINED_RUNTIME&&preparationPlan?.runtimeSha===PRICING_RUNTIME,'plan');
 if(plan.bootstrapReference!==null){
  const reference=parserMarketStateModel('georgia').validateReference(plan.bootstrapReference),source=preparationPlan.bootstrapSource;
  need(Object.keys(reference).sort().join(',')==='generationId,manifestSha256,owner,pricingAsOf,receiptSha256,runtimeSha,sourceObservedAt,sourceReceiptSha256,sourceRoot'
   &&reference.runtimeSha===preparationPlan.runtimeSha&&sha(reference.receiptSha256)&&iso(reference.pricingAsOf)
   &&reference.sourceRoot===georgiaSavedSourceRoot(source.identity)&&reference.sourceReceiptSha256===source.collectionSha256
   &&reference.sourceObservedAt===source.sourceObservedAt,'bootstrap_reference');
 }
 return plan;
}
async function readGeorgiaPlanInputs(root){
 const preparationPlan=await readGeorgiaPreparationPlan(root),filename=path.join(root,GEORGIA_CYCLE_PLAN),info=await fs.lstat(filename);
 need(info.isFile()&&!info.isSymbolicLink(),'plan_file');
 const plan=validateGeorgiaCyclePlan(JSON.parse(await fs.readFile(filename,'utf8')),preparationPlan);
 const publishedServingCodePlan=await readDataServingPlan(root,'georgia');
 const savedSourcePlan=await readGeorgiaCycleSavedSourcePlan(root);
 need(savedSourcePlan===null||preparationPlan.sourceMode==='provider-preserving','saved_source_mode');
 return {plan,preparationPlan,publishedServingCodePlan,savedSourcePlan};
}

function verifyGeorgiaPlanInputs({plan,preparationPlan,publishedServingCodePlan,savedSourcePlan}){
 const {servingCodePlan,europeServingCodePlan,europeServingPlans}=unwrapEuropeServingPlan(publishedServingCodePlan);
 need(isGeorgiaLocalProfile(servingCodePlan),'serving_plan_profile');
 const inheritedRuntimeShas=checkedParserServingRuntimeChoices('georgia',plan,
  isJapanDrivePageFillProfile(servingCodePlan)?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha]
   :isJapanDriveCountProfile(servingCodePlan)?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha]
   :isGeorgiaGalleryProfile(servingCodePlan)?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha]
   :isJapanDriveProfile(servingCodePlan)?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]
   :georgiaRecommendationsBindingReady()?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]
   :japanSharedLinksBindingReady()?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha]
   :georgiaFilterBindingReady()?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha]
   :georgiaUiBindingReady()?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]
   :georgiaPresentationBindingReady()?[plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha]:[plan.runtimeSha]);
 const servingRuntimeShas=checkedParserServingRuntimeChoices('georgia',plan,europeServingCodePlan?[...inheritedRuntimeShas,...(europeServingPlans??[europeServingCodePlan]).map(plan=>plan.runtimeSha)]:inheritedRuntimeShas);
 return {plan,preparationPlan,servingRuntimeShas:catalogReaders(servingRuntimeShas),savedSourcePlan};
}

export async function readGeorgiaCyclePlans(root=ROOT){
 return verifyGeorgiaPlanInputs(await readGeorgiaPlanInputs(root));
}

// A proof is private to this invocation. A source ACK or gallery read still
// opens all four plans. Only the pure serving-history derivation is reused for
// identical inputs. Never cache Git, control, lease, host or provider state.
export async function openGeorgiaPlanGuard(root=ROOT){
 const inputs=await readGeorgiaPlanInputs(root);
 const sealedInputs=JSON.stringify(inputs);
 const plans=verifyGeorgiaPlanInputs(inputs);
 const sealedPlans=JSON.stringify(plans);
 const verify=async()=>{
  const current=await readGeorgiaPlanInputs(root);
  need(JSON.stringify(current)===sealedInputs&&JSON.stringify(plans)===sealedPlans,'plan_changed');
 };
 return Object.freeze({plans,verify});
}

/** Legacy publication is retired before staging the native pointer. Keeping an
 * accepted-state fallback would race the first native acceptance. No IO grants
 * permission to resume a writer that does not own the native Georgia lease. */
export async function legacyGeorgiaWriterAllowed(){return false;}

export async function assertGeorgiaCollectionEnabled(storage,sourceIds=GEORGIA_PREPARATION_SOURCE_IDS){
 need(same(sourceIds,GEORGIA_PREPARATION_SOURCE_IDS)||same(sourceIds,[GEORGIA_PREPARATION_SOURCE_IDS[0]]),'collection_scope');
 const [{marketSwitches},{collectionEnabled}]=await Promise.all([
  import('./market-switches.mjs'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
 const controls=marketSwitches(await storage.readControls(),'georgia');
 need(sourceIds.every(id=>collectionEnabled(controls,id)),'collection_disabled');
}

export async function restoreGeorgiaCycleGeneration({reference,storage,runnerTemp,preparationPlan,assertAuthority=async()=>{},
 restore=restorePrivateParserGeneration,galleryReplacement,assertGalleryCandidate,assertGalleryRepairCandidate}={}){
 parserMarketStateModel('georgia').validateReference(reference);
 need(reference.owner&&sha(reference.receiptSha256)&&reference.runtimeSha===preparationPlan.runtimeSha,'saved_candidate');
 await assertAuthority();
 const outputDirectory=path.join(runnerTemp,'georgia-recover-'+randomBytes(8).toString('hex'));
 const cleanupDirectories=[outputDirectory];
 try{
 const result=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:reference.owner,storage}),
  owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory,names:[...PARSER_INSTALL_FILES,'SOURCE.json']});
 const receipt=result.receipt,binding=receipt?.binding;
 need(binding?.generationId===reference.generationId&&binding.generationManifestSha256===reference.manifestSha256
  &&binding.runtimeSha===reference.runtimeSha&&binding.market==='georgia'&&same(receipt.owner,reference.owner)
  &&receipt.files.some(file=>file.name==='PRICING_CONTEXT.tar.gz'),'restored_binding');
 const manifestBytes=await fs.readFile(result.paths['GENERATION.json']),sourceBytes=await fs.readFile(result.paths['SOURCE.json']);
 const manifest=JSON.parse(manifestBytes),source=JSON.parse(sourceBytes);
 const preserving=preparationPlan.sourceMode==='provider-preserving';
 if(preserving)georgiaProviderPreservingDescriptor(source);
 need(hash(manifestBytes)===reference.manifestSha256&&hash(sourceBytes)===binding.sourceDescriptorSha256
  &&manifest.version===1&&manifest.kind==='georgia-local-generation-v1'&&manifest.market==='georgia'
  &&manifest.vehicleMarket==='georgia'&&manifest.minimumYear===2015&&manifest.generationId===reference.generationId
  &&manifest.pricingRuntimeSha===reference.runtimeSha&&manifest.sourceObservedAt===reference.sourceObservedAt
  &&manifest.pricingAsOf===reference.pricingAsOf&&natural(manifest.rows)&&natural(manifest.sourceRows)&&manifest.rows<=manifest.sourceRows
  &&(preserving?isGeorgiaProviderPreservingSource(source):source.version===1&&source.kind==='georgia-generation-source-v1'
   &&source.captureComplete===true&&source.marketCoverageComplete===true)
  &&source.market==='georgia'&&same(source.requiredSourceIds,GEORGIA_PREPARATION_SOURCE_IDS)
  &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
  &&source.sourceObservedAt===reference.sourceObservedAt&&georgiaSavedSourceRoot(source.sourceIdentity)===source.sourceRoot
  &&same(manifest.source,source)&&manifest.files.source.sha256===hash(sourceBytes),'restored_manifest');
 need(Array.isArray(source.providerReferences)&&source.providerReferences.length===(preserving?1:2)
  &&source.providerReferences.every((row,index)=>row.sourceId===GEORGIA_PREPARATION_SOURCE_IDS[index]
   &&(preserving||same(row.identity,source.sourceIdentity))&&row.sourceRoot===parserProviderSourceRoot('georgia',row.identity,row.sourceId)
   &&sha(row.collectionSha256)),'restored_provider_roots');
 const galleryPin=manifest.files.galleryEnrichment,hasGallery=manifest.galleryEnrichment!==undefined;
 need(hasGallery===(galleryPin!==undefined)&&hasGallery===receipt.files.some(file=>file.name==='GALLERY_ENRICHMENT.json')
  &&hasGallery===(manifest.files.photoGallerySource!==undefined)
  &&hasGallery===receipt.files.some(file=>file.name==='PHOTO_GALLERY_SOURCE.ndjson'),'restored_gallery_presence');
 if(hasGallery){
  const repairing=manifest.galleryEnrichment?.version===2&&manifest.galleryEnrichment?.kind==='georgia-saved-gallery-repair-v2';
  const restoreEvidence=repairing?restoreGeorgiaGalleryRepairInstallEvidence:restoreGeorgiaGalleryInstallEvidence;
  return await restoreEvidence({saved:{...result,reference,manifest,
   sourceRows:manifest.sourceRows,rows:manifest.rows,cleanupDirectories},storage,runnerTemp,
   replacement:galleryReplacement,assertAuthority,restore,
   assertCandidate:repairing?assertGalleryRepairCandidate:assertGalleryCandidate});
 }
 const fieldPin=manifest.files.fieldEnrichment,hasField=manifest.fieldEnrichment!==undefined;
 need(hasField===(fieldPin!==undefined)&&hasField===receipt.files.some(file=>file.name==='FIELD_ENRICHMENT.json'),'restored_field_presence');
 const fieldGalleries=[[manifest.files.gallerySource,'GALLERY_SOURCE.ndjson'],
  [manifest.files.retainedGallerySource,'RETAINED_GALLERY_SOURCE.ndjson']];
 for(const [pin,name] of fieldGalleries)
  need(!hasField||Boolean(pin)===receipt.files.some(file=>file.name===name),'restored_field_gallery_presence');
 let fieldEvidence;
 if(hasField){
  await assertAuthority();
  const fieldDirectory=path.join(runnerTemp,'georgia-fields-recover-'+randomBytes(8).toString('hex'));cleanupDirectories.push(fieldDirectory);
  const fieldNames=['FIELD_ENRICHMENT.json',...fieldGalleries.filter(([pin])=>pin).map(([,name])=>name)];
  const fieldResult=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:reference.owner,storage}),
   owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory:fieldDirectory,names:fieldNames});
  need(same(fieldResult.receipt,receipt)&&fieldPin?.name==='FIELD_ENRICHMENT.json'&&sha(fieldPin.sha256)
   &&Number.isSafeInteger(fieldPin.bytes)&&fieldPin.bytes>0,'restored_field_binding');
  const bytes=await fs.readFile(fieldResult.paths['FIELD_ENRICHMENT.json']);
  need(bytes.length===fieldPin.bytes&&hash(bytes)===fieldPin.sha256,'restored_field_checksum');
  for(const [fieldGalleryPin,name] of fieldGalleries)if(fieldGalleryPin){const galleryBytes=await fs.readFile(fieldResult.paths[name]);
   need(fieldGalleryPin.name===name&&Number.isSafeInteger(fieldGalleryPin.bytes)&&fieldGalleryPin.bytes>0
    &&sha(fieldGalleryPin.sha256)&&galleryBytes.length===fieldGalleryPin.bytes&&hash(galleryBytes)===fieldGalleryPin.sha256,
   'restored_field_gallery_checksum');}
  fieldEvidence=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  result.paths={...result.paths,...Object.fromEntries(fieldNames.map(name=>[name,fieldResult.paths[name]]))};
 }
 await assertAuthority();return {...result,reference,sourceRows:manifest.sourceRows,rows:manifest.rows,manifest,cleanupDirectories,
  ...(hasField?{fieldEvidence}:{})};
 }catch(error){for(const directory of cleanupDirectories.reverse())await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});throw error;}
}

// Keep only bounded counters from validated host progress. Transport loss
// can occur before a final report exists. Never infer publication from progress.
export function georgiaCaptureCounters(){
 const seen={sourceRequests:0,providerSessions:0,cycleLeaseChecks:0,sshSessions:0};
 let last;
 return {
  observe(row){
   if(row?.phase!=='georgia_source_progress'&&row?.phase!=='georgia_source_verification')return;
   if(row.executionMode!=='reg-host-worker-v1')return;
   for(const key of Object.keys(seen))if(natural(row[key]))seen[key]=Math.max(seen[key],row[key]);
   seen.sshSessions=Math.max(1,seen.sshSessions);
   if(row.phase==='georgia_source_progress'&&natural(row.pageNumber)){
    const timing=row.timing;
    last={pageNumber:row.pageNumber};
    if(GEORGIA_PREPARATION_SOURCE_IDS.includes(row.sourceId))last.sourceId=row.sourceId;
    for(const [name,value] of Object.entries({elapsedMs:timing?.elapsedMs,nativeMs:timing?.nativeChecks?.totalMs,
     storageMs:timing?.reg?.totalMs,providerMs:timing?.source?.[last.sourceId]?.totalMs}))
     if(natural(value))last[name]=value;
   }
  },
  apply(report,final){
   const count=key=>Math.max(seen[key],natural(final?.[key])?final[key]:0);
   report.sourceRequests+=count('sourceRequests');
   report.sourceSshSessions+=count('sshSessions');
   report.hostSessions+=Math.max(count('sshSessions'),natural(final?.hostSessions)?final.hostSessions:0);
   report.sourceProviderSessions+=count('providerSessions');
   report.sourceLeaseChecks+=count('cycleLeaseChecks');
   if(last)report.lastSourceProgress={...last};
  }
 };
}

const progressFields=['sourceRows','rows','processedRows','admittedRows','excludedRows','pricedRows','sellerOnlyRows','unpricedRows',
 'unknownYearRows','missingPhotoRows','missingMakeModelRows','cityCount','cityPriceRows','receivedBytes','expectedBytes','bytes','parts','totalParts',
 'sourceRequests','galleryRequests','historicalFxRequests','sourceCount','providerSessions','cycleLeaseChecks','sequence','pageNumber','pageCount','rawRows','canonicalRows'];
const galleryStopFields=['attemptedRows','refusedRows','unattemptedRows','challengeRows','http401','http403','http429'];
export function georgiaCycleProgress(value){
 const phase=typeof value?.phase==='string'&&/^(?:georgia_|parser_host_|generation_)[a-z_]{1,80}$/.test(value.phase)?value.phase:'georgia_cycle_progress';
 if(phase==='georgia_gallery_stopped')
  return {phase,...Object.fromEntries(galleryStopFields.filter(key=>natural(value?.[key])).map(key=>[key,value[key]]))};
 const source=phase==='georgia_source_progress'?georgiaHostProgress(value):{};
 return {phase,...Object.fromEntries(progressFields.filter(key=>natural(value?.[key])).map(key=>[key,value[key]])),
  ...(source.httpStatus>=100&&source.httpStatus<=599?{httpStatus:source.httpStatus}:{}),
  ...(source.attemptNumber>=1&&source.attemptNumber<=5?{attemptNumber:source.attemptNumber}:{}),
  ...(source.retry?{retryReason:source.retry.reason}:{}),
  ...(GEORGIA_PREPARATION_SOURCE_IDS.includes(value?.sourceId)?{sourceId:value.sourceId}:{}),
  ...([...PARSER_INSTALL_FILES,'SOURCE.json'].includes(value?.file)?{file:value.file}:{})};
}

/** Native composition only. Bootstrap/recovery restore the pinned private
 * archive; source and official FX capabilities exist only inside a due refresh. */
export async function runGeorgiaNativeCycle({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,createManager=createParserMarketLeaseManager,runCycle=runParserMarketCycle,
 openHost=openParserMarketDataSsh,restore=restorePrivateParserGeneration,prepare=prepareGeorgiaPrivateGeneration,
 capture=collectGeorgiaCycleSourceOnHost,createInputReader=createGeorgiaRuntimeReader,
 assertEnabled=assertGeorgiaCollectionEnabled,request=globalThis.fetch,onProgress=async()=>{}}={}){
 const invocation=verifyGeorgiaCycleInvocation({root,environment}),guard=await openGeorgiaPlanGuard(root),{plans}=guard;
 const {plan,preparationPlan,servingRuntimeShas}=plans,owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const readReplacement=invocation.action==='install-presentation'?readGeorgiaPresentationInstallPlan
  :invocation.action==='install-fields'?readGeorgiaFieldInstallPlan
  :invocation.action==='install-galleries'?readGeorgiaGalleryInstallPlan
  :invocation.action==='install-gallery-repair'?readGeorgiaGalleryRepairInstallPlan:null;
 const replacement=readReplacement?await readReplacement({root,plan,preparationPlan}):null;
 const preserving=preparationPlan.sourceMode==='provider-preserving',enabledSourceIds=preserving?[GEORGIA_PREPARATION_SOURCE_IDS[0]]:GEORGIA_PREPARATION_SOURCE_IDS;
 const runnerTemp=await fs.realpath(environment.RUNNER_TEMP),scope=parserMarketScope('georgia'),storage=createStorage({market:'georgia',environment});
 const report={version:1,kind:'georgia-native-cycle-report-v1',market:'georgia',invocation,owner,minimumYear:2015,intervalHours:48,
  runtimeSha:plan.runtimeSha,pricingRuntimeSha:preparationPlan.runtimeSha,completed:false,published:false,status:'starting',
  sourceRequests:0,officialFxRequests:0,galleryRequests:0,historicalFxRequests:0,presentationPrepared:false,presentationStatus:'not_requested',
  pricingInputReads:0,restoredGenerations:0,preparedGenerations:0,hostSessions:0,
  sourceSshSessions:0,sourceProviderSessions:0,sourceLeaseChecks:0,
  runtimeChanged:false,leaseReleased:false};
 const temporaryDirectories=[];let ownerFailure,sourceLeaseManager,checkFreshSource,acceptedForReceipt;
 // REG suspends object reads while it verifies the bucket ACL and policy.
 // Queue each fresh verification with the lease heartbeat so a concurrent
 // lease read never mistakes that temporary closure for loss of authority.
 const verifyPrivateBucket=(...args)=>sourceLeaseManager.run(()=>storage.assertPrivateBucket(...args));
 const unchangedForRead=async()=>{
  need(invocation.action==='cycle'&&!replacement,'read_scope');
  need(same(invocation,verifyGeorgiaCycleInvocation({root,environment})),'invocation_changed');
  await guard.verify();
 };
 const unchanged=async()=>{
  need(same(invocation,verifyGeorgiaCycleInvocation({root,environment})),'invocation_changed');
  need(same(plans,await readGeorgiaCyclePlans(root)),'plan_changed');
  if(replacement)need(same(replacement,await readReplacement({root,plan,preparationPlan})),'saved_replacement_plan_changed');
 };
 const ownerGuard=async()=>{
  if(ownerFailure)throw ownerFailure;
  try{await assertEnabled(storage,enabledSourceIds);return true;}catch(error){ownerFailure=error;throw error;}
 };
 const restoreSaved=async({reference,assertAuthority=ownerGuard})=>{
  const result=await restoreGeorgiaCycleGeneration({reference,storage:{...storage,assertPrivateBucket:verifyPrivateBucket},
   runnerTemp,preparationPlan,assertAuthority,restore,
   ...(['install-galleries','install-gallery-repair'].includes(invocation.action)?{galleryReplacement:replacement}:{})});
  temporaryDirectories.push(...(result.cleanupDirectories??[path.dirname(result.paths['GENERATION.json'])]));
  if(invocation.action==='install-fields')await assertGeorgiaFieldCandidate(result,replacement,{assertAuthority});
  else if(invocation.action==='install-presentation')assertGeorgiaPresentationCandidate(result,replacement);
  if(['install-galleries','install-gallery-repair'].includes(invocation.action)){
   const expectedKind=invocation.action==='install-gallery-repair'?'georgia-saved-gallery-repair-v2':'georgia-saved-gallery-derivative-v1';
   need(result.manifest.galleryEnrichment?.kind===expectedKind,'saved_gallery_missing');
   report.galleryEvidenceVerified=true;report.galleryCoverage=structuredClone(result.manifest.galleryEnrichment.coverage);
  }
  report.restoredGenerations++;return result;
 };
 try{
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');await ownerGuard();
  const guardedManager=async input=>{
   const manager=await createManager(input),state={...manager.state};
   sourceLeaseManager=manager;
   state.read=async(kind,...args)=>{
    const row=await manager.state.read(kind,...args);
    if(kind==='accepted')acceptedForReceipt=row.found?row.value.current:undefined;
    return row;
   };
   for(const method of ['reserve','commit','reconcile'])state[method]=async(...args)=>{
    await unchanged();await ownerGuard();
    // Check after the last asynchronous guard, before creating a new intent.
    // Never strand an existing intent or obstruct rollback/reconciliation.
    if(method==='reserve')checkFreshSource?.();
    const result=await manager.state[method](...args);
    if(method!=='reserve')acceptedForReceipt=result.accepted?.value?.current;
    return result;
   };
   return {...manager,state,get failure(){return manager.failure??null;},
    assertAuthority:async()=>{await ownerGuard();return manager.assertAuthority();}};
  };
  const nativeHost=async()=>{
   await unchanged();await ownerGuard();
   const state=parserMarketStateModel('georgia').createState({storage}),[accepted,intent]=await Promise.all([state.read('accepted'),state.read('intent')]);
   need(accepted.found||intent.value?.status==='prepared'||plan.bootstrapReference!==null,'bootstrap_reference_missing');
   const directory=await fs.mkdtemp(path.join(runnerTemp,'georgia-cycle-ssh-'));temporaryDirectories.push(directory);
   const session=await openHost({market:'georgia',root,directory,privateKey:environment.SSH_PRIVATE_KEY});report.hostSessions++;
   return {get failure(){return session.failure;},close:()=>session.close(),upload:(...args)=>session.upload(...args),
    call:async(method,...args)=>{
     if(['init','finish','publish','verify','verify_reference','complete_bootstrap_source'].includes(method)){await unchanged();await ownerGuard();}
     return session.call(method,...args);
    }};
  };
  const prepareGeneration=async({assertAuthority,onProgress:progress})=>{
   need(invocation.action==='cycle','presentation_preparation_forbidden');
   await unchanged();await assertAuthority();
   const accepted=await parserMarketStateModel('georgia').createState({storage}).read('accepted');
   await assertAuthority();
   if(!accepted.found){
    need(plan.bootstrapReference!==null,'bootstrap_reference_missing');
    const result=await restoreSaved({reference:plan.bootstrapReference,assertAuthority});
    need(result.sourceRows===preparationPlan.bootstrapSource.sourceCount,'bootstrap_source_count');return result;
   }
   const selected=selectGeorgiaCycleSavedSource(plans.savedSourcePlan,accepted.value.current,clock());
   const savedSourcePlan=eligibleGeorgiaReplay(selected);
   const sourceRoot=georgiaSavedSourceRoot(savedSourcePlan?.sourceReference.identity??owner),generationRoot=scope.generationRoot(owner)+'/';
   let sourceReference,freshIds;
   if(savedSourcePlan){
    report.sourceExecutionMode='saved-source-replay-v1';
    const replay=await replayGeorgiaCycleSavedSource({plan:savedSourcePlan,
     storage:{market:'georgia',assertPrivateBucket:verifyPrivateBucket,read:(...args)=>storage.read(...args)},
     assertAuthority,onProgress:progress});
    sourceReference=replay.sourceReference;report.sourceReplay=replay.report;
    await unchanged();await assertAuthority();
   }else{
   const scopedSource=(root,sourceId)=>{
    const createAuthorized=async(key,bytes,condition,options)=>{options?.signal?.throwIfAborted();scope.immutable(key);need(key.startsWith(root)&&condition?.ifNoneMatch==='*'&&Object.keys(condition).length===1,'source_write_scope');
     if(sourceId){const route=sourceId==='autopapa_georgia_open'?'autopapa':'myauto',tail=key.slice(root.length);
      need(['invocation.json','collection.json'].includes(tail)||new RegExp('^(?:raw|response-receipts)/'+route+'-(?:list|detail)/[1-9]\\d*\\.(?:bin|json)$').test(tail),'provider_write_scope');
     }else {const tail=key.slice(root.length);need(['invocation.json','collection.json'].includes(tail)
      ||preserving&&/^(?:raw\/retained-myauto\/[1-9]\d*\.bin|response-receipts\/retained-myauto\/[1-9]\d*\.json)$/.test(tail),'aggregate_write_scope');}
     await assertAuthority();options?.signal?.throwIfAborted();return storage.write(key,bytes,condition,options);};
    return {root,assertPrivateBucket:verifyPrivateBucket,
     async read(key,options){options?.signal?.throwIfAborted();scope.key(key);need(key.startsWith(root),'source_read_scope');return (await storage.read(key,options)).data;},
     create:createAuthorized,createAuthorized};
   };
   const sourceStorage=scopedSource(sourceRoot,null),providerStores=new Map();
   const createProviderStorage=async({sourceId,identity,sourceRoot:root})=>{
    need(enabledSourceIds.includes(sourceId)&&same(identity,owner)
     &&root===parserProviderSourceRoot('georgia',owner,sourceId)&&!providerStores.has(sourceId),'provider_storage_scope');
    await assertAuthority();const selected=scopedSource(root,sourceId);providerStores.set(sourceId,selected);return selected;
   };
   const sourceDirectory=await fs.mkdtemp(path.join(runnerTemp,'georgia-cycle-source-'));temporaryDirectories.push(sourceDirectory);
   // Full runner authority brackets the host operation. Per-operation authority
   // is a fresh private host lease/control read; nonce ACKs validate actual Git
   // invocation/plans and a latched heartbeat failure, without a stale lease cache.
   await unchanged();await assertAuthority();
   const held=sourceLeaseManager?.lease?.value;
   need(held?.status==='held'&&same(held.owner,owner)&&natural(held.epoch)&&held.epoch>0
    &&/^[a-f0-9]{32}$/.test(held.nonce??''),'source_lease');
   const cycleLease=Object.freeze({owner:Object.freeze(structuredClone(held.owner)),epoch:held.epoch,nonce:held.nonce});
   const assertNativeAuthority=async()=>{
    await unchangedForRead();need(sourceLeaseManager&&sourceLeaseManager.failure===null,'source_lease_failed');
    const live=sourceLeaseManager.lease.value;
    need(live.status==='held'&&same(live.owner,cycleLease.owner)&&live.epoch===cycleLease.epoch&&live.nonce===cycleLease.nonce,'source_lease_changed');
    return invocation;
   };
   let retainedCapture;
   if(preserving){
    const prior=accepted.value.current,oldRoot=prior.sourceRoot;
    need(typeof oldRoot==='string'&&sha(prior.sourceReceiptSha256),'retained_reference');scope.key(oldRoot+'collection.json');
    const oldStorage={root:oldRoot,assertPrivateBucket:verifyPrivateBucket,read:async key=>{
     need(typeof key==='string'&&key.startsWith(oldRoot),'retained_read_scope');scope.key(key);
     const found=await storage.read(key);return found.found?found.data:null;}};
    const oldCollectionBytes=await oldStorage.read(oldRoot+'collection.json');
    need(oldCollectionBytes instanceof Uint8Array&&hash(oldCollectionBytes)===prior.sourceReceiptSha256,'retained_collection_hash');
    const oldCollection=JSON.parse(oldCollectionBytes);need(georgiaSavedSourceRoot(oldCollection.identity)===oldRoot,'retained_owner');
    retainedCapture=await openGeorgiaProviderPreservingBaseline({identity:oldCollection.identity,storage:oldStorage,
     expectedCollectionSha256:prior.sourceReceiptSha256});
    await unchanged();await assertAuthority();
   }
   const counters=georgiaCaptureCounters();
   let captured;
   try{captured=await capture({root,directory:sourceDirectory,privateKey:environment.SSH_PRIVATE_KEY,identity:owner,
    invocation,cycleLease,...(preserving?{sourceMode:'provider-preserving'}:{}),storageCredentials:{accessKeyId:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
     secretAccessKey:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY},assertNativeAuthority,
    storage:sourceStorage,createProviderStorage,assertAuthority,now:clock,onProgress:async row=>{counters.observe(row);return progress(row);}});}catch(error){
    counters.apply(report,error?.report);
    const storageDiagnostic=safeGeorgiaSourceStorageDiagnostic(error?.storageDiagnostic)
      ??safeGeorgiaSourceStorageDiagnostic(error?.report?.storageDiagnostic);
    const immutableDiagnostic=safeGeorgiaSourceImmutableDiagnostic(error?.immutableDiagnostic)
      ??safeGeorgiaSourceImmutableDiagnostic(error?.report?.immutableDiagnostic);
    if(storageDiagnostic)report.storageDiagnostic=storageDiagnostic;
    if(immutableDiagnostic)report.immutableDiagnostic=immutableDiagnostic;
    // The source controller owns a read-only error.report. The outer cycle
    // attaches its own report, including the real lease close result in finally.
    // Keep the two reports distinct and retain the original error as the cause.
    throw Error(safe(error),{cause:error});
   }
   let saved;
   const providerSource=preserving?validateGeorgiaHostAutoPapa(captured?.source,captured?.inventory,owner):null;
   if(!preserving)saved=validateGeorgiaOwnedCompleteSource(captured?.source,owner);
   need(natural(captured.providerRequests)&&captured.providerRequests>=(preserving?providerSource.pageCount:saved.totalPageCount),'source_transport_result');
   if(captured.executionMode!==undefined){
    need(captured.executionMode==='reg-host-worker-v1'&&captured.sshSessions===1&&captured.providerSessions===(preserving?1:2)
     &&captured.hostCleanupConfirmed===true&&natural(captured.cycleLeaseChecks)&&captured.cycleLeaseChecks>0,'source_transport_result');
    report.sourceExecutionMode=captured.executionMode;report.sourceSshSessions+=captured.sshSessions;
    report.sourceProviderSessions+=captured.providerSessions;report.sourceLeaseChecks+=captured.cycleLeaseChecks;
    report.hostSessions+=captured.sshSessions;
   }else{
    // Explicit dependency fixtures retain the original two-provider transport.
    // The production default above accepts only the sealed single-SSH worker.
    need(!preserving&&capture!==collectGeorgiaCycleSourceOnHost&&captured.hostSessions===2,'source_transport_result');report.hostSessions+=captured.hostSessions;
    report.sourceSshSessions+=captured.hostSessions;report.sourceProviderSessions+=2;
   }
   report.sourceRequests+=captured.providerRequests;
   await unchanged();await assertAuthority();
   if(preserving){
    const autoPapaReference=providerSource.sourceReference,autoRoot=parserProviderSourceRoot('georgia',owner,GEORGIA_PREPARATION_SOURCE_IDS[0]);
    const openProviderStorage=async ref=>{need(same(ref,autoPapaReference)&&ref.sourceRoot===autoRoot,'fresh_provider_reference');return scopedSource(autoRoot,ref.sourceId);};
    saved=await assembleGeorgiaProviderPreservingSource({identity:owner,storage:sourceStorage,autoPapaReference,openProviderStorage,
     retainedCapture,assertAuthority,now:clock});
    const inventory=await enumerateGeorgiaProviderPreservingObjects({identity:owner,storage:sourceStorage,
     expectedCollectionSha256:saved.collection.sha256,openProviderStorage,onVerifiedAutoPapaIds:ids=>{freshIds=ids;}});
    need(inventory.assemblyComplete===true&&inventory.captureComplete===false&&inventory.marketCoverageComplete===false
     &&inventory.sourceDescriptorSha256===hash(JSON.stringify(saved))
     &&inventory.sourceCount===saved.sourceCount&&inventory.sourceObservedAt===saved.sourceObservedAt
     &&same(inventory.providerReferences,saved.providerReferences),'source_readback');
   }
   // Native capture already performs a complete immutable inventory replay.
   if(!preserving)need(captured.inventory?.sourceRoot===sourceRoot&&captured.inventory.collectionSha256===saved.collection.sha256
    &&captured.inventory.captureComplete===true&&captured.inventory.marketCoverageComplete===true
    &&captured.inventory.sourceCount===saved.sourceCount&&captured.inventory.sourceObservedAt===saved.sourceObservedAt
    &&same(captured.inventory.providerReferences,saved.providerReferences),'source_readback');
   sourceReference={...(preserving?{version:2,kind:'georgia-provider-preserving-reference-v2'}:{}),identity:owner,collectionSha256:saved.collection.sha256,sourceObservedAt:saved.sourceObservedAt,
    sourceCount:saved.sourceCount,providerReferences:saved.providerReferences};validateGeorgiaSourceReference(sourceReference);
   }
   const generationStorage={market:'georgia',root:scope.root,assertPrivateBucket:verifyPrivateBucket,
    async read(key,...args){scope.key(key);need(key.startsWith(sourceRoot)||key.startsWith(generationRoot),'preparation_read_scope');
     return storage.read(key,...args);},
    async write(key,bytes,condition,...args){scope.immutable(key);need(key.startsWith(generationRoot)&&condition?.ifNoneMatch==='*'
     &&Object.keys(condition).length===1,'preparation_write_scope');await assertAuthority();return storage.write(key,bytes,condition,...args);}};
   const inputReader=createInputReader({environment});
   const readObject=async input=>{await assertAuthority();report.pricingInputReads++;return inputReader(input);};
   const requestFx=async(url,options)=>{
    need(url==='https://www.cbr.ru/scripts/XML_daily.asp'&&options?.method==='GET'&&report.officialFxRequests===0,'official_request_scope');
    const headers=new Headers(options.headers);need(!['authorization','cookie','proxy-authorization'].some(key=>headers.has(key)),'official_credentials');
    await assertAuthority();report.officialFxRequests++;return request(url,{...options,redirect:'error',credentials:'omit'});
   };
   const requestPresentation=createGeorgiaCyclePresentationRequest({request,unchanged:unchangedForRead,assertAuthority,report,sourceCount:sourceReference.sourceCount});
   // The optional predecessor capability is read-only and fixed to the actual
   // accepted reference observed under this cycle's lease. It cannot read old
   // source roots, other generations, settings or state, and has no PUT API.
   const previousReference=Object.freeze(structuredClone(accepted.value.current));
   // Bind the reviewed native transport before any gallery requests.
   // Never retry a refusal via another route. FX stays on its own capability.
   const freshReg=preserving&&!savedSourcePlan&&capture===collectGeorgiaCycleSourceOnHost;
   const replayReg=preserving&&savedSourcePlan!==null&&report.sourceExecutionMode==='saved-source-replay-v1';
   const openRegGalleries=freshReg||replayReg?async targets=>{
    await unchanged();await assertAuthority();
    const live=await parserMarketStateModel('georgia').createState({storage}).read('accepted');
    await assertAuthority();
    need(live.found&&same(live.value,accepted.value)&&report.galleryRequests===0,'gallery_parent_changed');
    const {openGeorgiaGalleryHostCaptureSsh,bindFreshGeorgiaGallery,bindReplayedGeorgiaGallery,georgiaGallerySourceGuard}=await import('./georgia-gallery-host-capture-ssh.mjs');
    const parent=replayReg?await bindReplayedGeorgiaGallery({owner,previous:previousReference,source:sourceReference,
     targets,now:clock(),mode:report.sourceExecutionMode,plan:savedSourcePlan})
     :bindFreshGeorgiaGallery({owner,previous:previousReference,source:sourceReference,
     ids:freshIds,targets,now:clock(),mode:report.sourceExecutionMode});
    const directory=await fs.mkdtemp(path.join(runnerTemp,'georgia-native-gallery-'));temporaryDirectories.push(directory);
    const checkSource=georgiaGallerySourceGuard(sourceReference.sourceObservedAt,clock);
    checkSource();checkFreshSource=checkSource;
    const pool=await openGeorgiaGalleryHostCaptureSsh({root,directory,targets,parent,privateKey:environment.SSH_PRIVATE_KEY,
     checkSource,onSessionStarted:()=>{report.hostSessions++;}});
    try{
     checkSource();
     return {request:createGeorgiaCyclePresentationRequest({request:pool.request,unchanged:unchangedForRead,assertAuthority,report,
      sourceCount:targets.length}),close:pool.close};
    }catch(error){
     const closed=await pool.close();
     need(closed?.workersSettled===true&&closed.transportCloseVerified===true,'gallery_pool_close');
     throw error;
    }
   }:undefined;
   if(previousReference.owner)Object.freeze(previousReference.owner);
   const previousRoot=parserMarketStateModel('georgia').generationRoot(previousReference).slice(0,-1);
   const readPrevious=files=>async(key,...args)=>{
    scope.key(key);need(key===previousRoot+'/complete.json'
     ||files.some(name=>key.startsWith(previousRoot+'/files/'+name+'/')),'presentation_previous_read_scope');
    await unchangedForRead();await assertAuthority();return storage.read(key,...args);
   };
   const previousGeneration=previousReference.owner===undefined&&previousReference.receiptSha256===undefined?undefined:
    Object.freeze({reference:previousReference,prioritizeChangedCovers:true,excludeUnverifiedGalleries:true,reuseVerifiedGalleries:true,storage:Object.freeze({market:'georgia',
    assertPrivateBucket:async()=>{await unchanged();await assertAuthority();return verifyPrivateBucket();},
    read:readPrevious(RETAINED_GALLERY_READ_FILES),
    readGalleryRepair:readPrevious(RETAINED_GALLERY_REPAIR_READ_FILES)})});
   const result=await prepare({root,runtimeRoot:georgiaPricingRuntimeDirectory(runnerTemp),runnerTemp,plan:preparationPlan,owner,
    storage:generationStorage,sourceReference,previousGeneration,assertAuthority,onProgress:progress,environment,readObject,requestFx,requestPresentation,openRegGalleries,now:clock});
   const reference=result?.reference;
   const emptyPresentation=result?.sourceRows===0&&result?.rows===0&&sourceReference.sourceCount===0;
   need(natural(result?.galleryRequests)&&result.galleryRequests===report.galleryRequests
    &&result.historicalFxRequests===report.historicalFxRequests
    &&(emptyPresentation?result.presentationPrepared===false&&result.presentationStatus==='not_applicable_empty_source'
      &&result.galleryRequests===0&&result.historicalFxRequests===0
     :result.presentationPrepared===true&&result.galleryRequests>0&&result.historicalFxRequests===1),'prepared_presentation_result');
   need(result?.prepared===true&&result.published===false&&result.sourceRequests===0&&result.officialFxRequests===1&&report.officialFxRequests===1
    &&reference?.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt&&same(reference.owner,owner)
    &&reference.runtimeSha===preparationPlan.runtimeSha&&reference.sourceRoot===sourceRoot&&reference.sourceReceiptSha256===sourceReference.collectionSha256
    &&reference.sourceObservedAt===sourceReference.sourceObservedAt&&result.sourceRows===sourceReference.sourceCount
    &&(preserving?georgiaSourceMatchesReference(result.manifest?.source,sourceReference):result.manifest?.source?.marketCoverageComplete===true)
    &&result.manifest.minimumYear===2015
    &&natural(result.rows)&&result.rows<=result.sourceRows&&sha(reference.receiptSha256)&&sha(reference.manifestSha256),'prepared_result');
   await unchanged();await assertAuthority();checkFreshSource?.();report.preparedGenerations++;
   report.galleryExcludedRows=result.manifest.reconciliation?.exclusions?.awaiting_verified_gallery??0;
   report.presentationPrepared=result.presentationPrepared;report.presentationStatus=emptyPresentation?'not_applicable_empty_source':'prepared';return result;
  };
  const result=await runCycle({market:'georgia',storage,owner,plan,createManager:guardedManager,prepareGeneration,servingRuntimeShas,
   restoreGeneration:restoreSaved,openHost:nativeHost,finalize:invocation.action==='finalize',scheduled:invocation.event==='schedule',m1Refresh:m1Requested('georgia',invocation,environment),
   ...(replacement?{savedReplacement:replacement}:{}),
   onProgress:value=>onProgress(georgiaCycleProgress(value))});
  await unchanged();
  Object.assign(report,pickGeorgiaCycleResult(result,replacement));
  const acceptedReference=georgiaCycleAcceptedReference(report,acceptedForReceipt);
  if(acceptedReference)report.acceptedReference=acceptedReference;
 }catch(error){
  Object.assign(report,pickGeorgiaCycleResult(error?.report,replacement));report.completed=false;report.errorCode=safe(error);
  if(!['accepted_needs_reconciliation','accepted'].includes(report.status))report.status='failed';
 }finally{
  for(const directory of temporaryDirectories.reverse())await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});
  report.finishedAt=clock();
 }
 return report;
}
function georgiaCycleAcceptedReference(report,reference){
 if(report.completed!==true||report.leaseReleased!==true||!['not_due','accepted','already_accepted'].includes(report.status)
  ||!reference?.owner||!reference.pricingAsOf||!reference.sourceRoot||!reference.runtimeSha
  ||!reference.receiptSha256||!reference.sourceReceiptSha256)return;
 if(report.status!=='not_due'&&(reference.generationId!==report.generationId||reference.manifestSha256!==report.manifestSha256))return;
 try{return parserMarketStateModel('georgia').validateReference(reference);}catch{return;}
}
export function pickGeorgiaCycleResult(value,replacement=null){
 if(!value||typeof value!=='object')return {};
 const result={};
 for(const key of ['completed','published','leaseReleased','rolledBack','reconciliationRequired','hostSessionClosed',
  'sourceFileVerified','sourceFileAdded','sourceFileAlreadyPresent'])if(typeof value[key]==='boolean')result[key]=value[key];
 if(['not_due','awaiting_initial_publication','prepared_for_code_release','awaiting_initial_finalization','accepted','already_accepted','accepted_needs_reconciliation','failed'].includes(value.status))result.status=value.status;
 for(const key of ['sourceRows','rows','sourceFileBytes'])if(natural(value[key]))result[key]=value[key];
 if(/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(value.generationId??''))result.generationId=value.generationId;
 if(sha(value.manifestSha256))result.manifestSha256=value.manifestSha256;
 if(sha(value.sourceFileSha256))result.sourceFileSha256=value.sourceFileSha256;
 if([CATALOG_SEARCH_RUNTIME,GEORGIA_SERVING_RUNTIME_SHA,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,...(georgiaUiBindingReady()?[GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(georgiaFilterBindingReady()?[GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanSharedLinksBindingReady()?[JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(georgiaRecommendationsBindingReady()?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveBindingReady()?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveCountBindingReady()?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDrivePageFillBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(europeLocalBindingReady()?[EUROPE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDrivePageFillEuropeBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(europeModelSearchBindingReady()?[EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(europeModelSearchSpeedBindingReady()?[EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogRecoveryBindingReady()?[CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogRailBindingReady()?[CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogBrandModelBindingReady()?[CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogAwdBindingReady()?[CATALOG_AWD_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveSpeedBindingReady()?[JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveCompleteBindingReady()?[JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogIdentityBindingReady()?[CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(initialNational.japanNationalBindingReady()?[initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanNationalBindingReady()?[JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(successorNational.japanNationalBindingReady()?[successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(lifecycleNational.japanNationalBindingReady()?[lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(recoveryNational.japanNationalBindingReady()?[recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(firstResults.japanNationalBindingReady()?[firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(georgiaGalleryBindingReady()?[GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha]:[])].includes(value.servingRuntimeSha))result.servingRuntimeSha=value.servingRuntimeSha;
 if(replacement!==null&&value.completed===true&&['accepted','already_accepted'].includes(value.status)){
  need(replacement?.market==='georgia'&&/^[a-f0-9]{40}$/.test(replacement.servingRuntimeSha??'')
   &&value.servingRuntimeSha===replacement.servingRuntimeSha
   &&value.generationId===replacement.candidate?.generationId
   &&value.manifestSha256===replacement.candidate?.manifestSha256,'saved_replacement_result');
  // runParserMarketCycle already observed this exact runtime and refused any
  // other saved replacement. Preserve that sealed binding even after the
  // historical serving allowlist has advanced beyond this accepted runtime.
  result.servingRuntimeSha=value.servingRuntimeSha;
 }
 for(const key of ['sourceObservedAt','pricingAsOf','nextDueAt'])if(iso(value[key]))result[key]=value[key];
 const storageDiagnostic=safeParserStorageDiagnostic(value.storageDiagnostic),immutableDiagnostic=safeParserImmutableDiagnostic(value.immutableDiagnostic);
 if(storageDiagnostic)result.storageDiagnostic=storageDiagnostic;if(immutableDiagnostic)result.immutableDiagnostic=immutableDiagnostic;
 if(value.retention){result.retention={};for(const key of ['completed','cleanupPending'])if(typeof value.retention[key]==='boolean')result.retention[key]=value.retention[key];
  for(const key of ['enqueued','pending','completedReceiptsSkipped'])if(natural(value.retention[key]))result.retention[key]=value.retention[key];}
 return result;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--verify','--checkout','--run'].includes(process.argv[2]),'arguments');
  if(process.argv[2]==='--verify'){
   const invocation=verifyGeorgiaCycleInvocation(),{plan,preparationPlan}=await readGeorgiaCyclePlans();
   if(invocation.action==='install-presentation')await readGeorgiaPresentationInstallPlan({root:ROOT,plan,preparationPlan});
   if(invocation.action==='install-fields')await readGeorgiaFieldInstallPlan({root:ROOT,plan,preparationPlan});
   if(invocation.action==='install-galleries')await readGeorgiaGalleryInstallPlan({root:ROOT,plan,preparationPlan});
   if(invocation.action==='install-gallery-repair')await readGeorgiaGalleryRepairInstallPlan({root:ROOT,plan,preparationPlan});
   log({verified:true,invocation,runtimeSha:plan.runtimeSha,bootstrapPinned:plan.bootstrapReference!==null});
  }else if(process.argv[2]==='--checkout'){
   const invocation=verifyGeorgiaCycleInvocation();
   if(['finalize','install-presentation','install-fields','install-galleries'].includes(invocation.action))log({phase:'georgia_pricing_checkout_not_needed'});
   else{const result=await checkoutGeorgiaPricingRuntime({root:ROOT,runnerTemp:process.env.RUNNER_TEMP});
    log({phase:'georgia_pricing_runtime_verified',runtimeSha:result.plan.runtimeSha});}
  }else{
   const report=await runGeorgiaNativeCycle({onProgress:log}),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
   need(bytes.length<=32768,'report_size');await fs.writeFile(path.join(ROOT,GEORGIA_CYCLE_REPORT),bytes,{flag:'wx',mode:0o600});
   await fs.writeFile(path.join(ROOT,GEORGIA_CYCLE_REPORT+'.sha256'),hash(bytes)+'  '+GEORGIA_CYCLE_REPORT+'\n',{flag:'wx',mode:0o600});
   // Keep the exact reference in the artifact and out of the console log.
   const {acceptedReference,...summary}=report;
   log(summary);if(!report.completed)process.exitCode=1;
  }
 }catch(error){log({phase:'georgia_cycle_failed',errorCode:safe(error)});process.exitCode=1;}
}
