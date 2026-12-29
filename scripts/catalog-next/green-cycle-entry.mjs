import {m1Requested} from './m1-2027-pricing.mjs';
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
import {isGeorgiaFilterProfile,GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from './georgia-filter-code-scope.mjs';
import {isJapanSharedLinksProfile,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from './japan-shared-links-code-scope.mjs';
import {isJapanDriveProfile,JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {isGeorgiaUiProfile,GEORGIA_UI_EXACT_SOURCE_PROOF,georgiaUiBindingReady} from './georgia-ui-code-scope.mjs';
import {isGeorgiaPresentationProfile,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,georgiaPresentationBindingReady} from './georgia-presentation-code-scope.mjs';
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
import {runParserMarketCycle,createParserMarketLeaseManager,PARSER_INSTALL_FILES,
 checkedParserServingRuntimeChoices} from './parser-market-cycle.mjs';
import {isGreenLocalProfile} from './green-local-code-scope.mjs';
import {isGeorgiaLocalProfile,GEORGIA_LOCAL_RETAINED_SERVING_PLAN,
 GEORGIA_LOCAL_EXACT_SOURCE_PROOF} from './georgia-local-code-scope.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {openParserMarketDataSsh} from './parser-market-data-ssh.mjs';
import {collectGreenSavedSource,openGreenSavedSource,greenSavedSourceRoot} from './green-saved-source.mjs';
import {createGreenRuntimeReader} from './green-runtime-context.mjs';
import {checkoutGreenPricingRuntime,greenPricingRuntimeDirectory,readGreenPreparationPlan,
  prepareGreenPrivateGeneration,validateGreenSourceReference} from './green-native-prepare.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GREEN_CYCLE_PLAN='.github/operations/catalog-next/green-cycle-plan.json';
export const GREEN_CYCLE_MARKER='.github/market-runs/catalog-next-green-cycle.json';
export const GREEN_CYCLE_OPERATION='cycle-green-saved-catalog-v1';
export const GREEN_FINALIZE_OPERATION='finalize-green-saved-catalog-v1';
export const GREEN_CYCLE_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-green-cycle.yml@refs/heads/main';
export const GREEN_CYCLE_REPORT='catalog-next-green-cycle-report.json';
export const GREEN_SERVING_RUNTIME_SHA='b638952e1c32255b2aa44999894c4712532cdafb';
export const GREEN_SERVING_RUNTIME_TREE='04d2966ef769c9e959c46692ce09cc8836714e3d';
const RETAINED_RUNTIME='1d5bb7455c162a65bf06e1b20f392122badfad66';
const SOURCE_ENDPOINTS=new Set(['https://akebono.world/graphql/catalog/open','https://akebono.world/auto/calculator',
  'https://akebono.world/graphql/directory/exchange-rate/open']);
const need=(value,code)=>{if(!value)throw Error('green_cycle_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>parserMarketStateModel('green').digest(a)===parserMarketStateModel('green').digest(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const safe=error=>{
 let message;try{message=Object.getOwnPropertyDescriptor(error,'message')?.value;}catch{}
 return typeof message==='string'&&/^(?:green_(?:cycle_native|saved_source|native_prepare|prepare|source_inventory)|parser_(?:cycle|state|retention|storage|generation|private|immutable|ssh|host)|readonly_invocation)_[a-z0-9_]{1,120}$/.test(message)
  ?message:'green_cycle_native_failed';
};
const log=value=>process.stdout.write(JSON.stringify(value)+'\n');
const git=(root,args)=>{
 try{return execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:65536});}
 catch{throw Error('green_cycle_native_git_unverified');}
};

export function verifyGreenNativeHead({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&environment.GITHUB_REPOSITORY_ID==='1289722938'
  &&environment.GITHUB_REF==='refs/heads/main'&&environment.GITHUB_RUN_ATTEMPT==='1'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID))
  &&/^[a-f0-9]{40}$/.test(environment.GITHUB_SHA??''),'identity');
 need(git(root,['rev-parse','HEAD']).trim()===environment.GITHUB_SHA,'head');
 git(root,['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);
 return {version:1,event:environment.GITHUB_EVENT_NAME,sourceSha:environment.GITHUB_SHA,approvedSourceSha:environment.GITHUB_SHA};
}

/** One fixed marker path; its reviewed operation can only choose normal cycle
 * or finalization. No marker field selects code, URLs, storage or a generation. */
export function verifyGreenCycleInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GREEN_CYCLE_WORKFLOW&&environment.GITHUB_JOB==='cycle','workflow');
 const identity=verifyGreenNativeHead({root,environment});
 if(environment.GITHUB_EVENT_NAME==='schedule')return {...identity,action:'cycle'};
 if(environment.GITHUB_EVENT_NAME==='workflow_dispatch'){
  need(['cycle','finalize'].includes(environment.GREEN_CYCLE_ACTION),'action');
  return {...verifyReadonlyInvocation({root,env:environment,markerPath:GREEN_CYCLE_MARKER,operation:GREEN_CYCLE_OPERATION}),
   action:environment.GREEN_CYCLE_ACTION};
 }
 need(environment.GITHUB_EVENT_NAME==='push','event');
 let marker;try{marker=JSON.parse(git(root,['show',identity.sourceSha+':'+GREEN_CYCLE_MARKER]));}catch{throw Error('green_cycle_native_marker');}
 need([GREEN_CYCLE_OPERATION,GREEN_FINALIZE_OPERATION].includes(marker?.operation),'operation');
 return {...verifyReadonlyInvocation({root,env:environment,markerPath:GREEN_CYCLE_MARKER,operation:marker.operation}),
  action:marker.operation===GREEN_FINALIZE_OPERATION?'finalize':'cycle'};
}

export function validateGreenCyclePlan(plan,preparationPlan){
 need(plan&&Object.keys(plan).sort().join(',')==='bootstrapReference,intervalHours,market,minimumYear,retainedRuntime,runtimeSha,runtimeTree,version'
  &&plan.version===1&&plan.market==='green'&&plan.minimumYear===null&&plan.intervalHours===72
  &&plan.runtimeSha===GREEN_SERVING_RUNTIME_SHA&&plan.runtimeTree===GREEN_SERVING_RUNTIME_TREE
  &&plan.retainedRuntime===RETAINED_RUNTIME&&preparationPlan?.runtimeSha===RETAINED_RUNTIME,'plan');
 if(plan.bootstrapReference!==null){
  const reference=parserMarketStateModel('green').validateReference(plan.bootstrapReference),source=preparationPlan.bootstrapSource;
  need(Object.keys(reference).sort().join(',')==='generationId,manifestSha256,owner,pricingAsOf,receiptSha256,runtimeSha,sourceObservedAt,sourceReceiptSha256,sourceRoot'
   &&reference.runtimeSha===preparationPlan.runtimeSha&&sha(reference.receiptSha256)&&iso(reference.pricingAsOf)
   &&reference.sourceRoot===greenSavedSourceRoot(source.identity)&&reference.sourceReceiptSha256===source.collectionSha256
   &&reference.sourceObservedAt===source.sourceObservedAt,'bootstrap_reference');
 }
 return plan;
}
export async function readGreenCyclePlans(root=ROOT){
 const preparationPlan=await readGreenPreparationPlan(root),filename=path.join(root,GREEN_CYCLE_PLAN),info=await fs.lstat(filename);
 need(info.isFile()&&!info.isSymbolicLink(),'plan_file');
 const plan=validateGreenCyclePlan(JSON.parse(await fs.readFile(filename,'utf8')),preparationPlan);
 const publishedServingCodePlan=await readDataServingPlan(root,'green');
 const {servingCodePlan,europeServingCodePlan,europeServingPlans}=unwrapEuropeServingPlan(publishedServingCodePlan);
 const gallerySuccessor=isGeorgiaGalleryProfile(servingCodePlan);
 const drivePageFillSuccessor=isJapanDrivePageFillProfile(servingCodePlan);
 const driveCountSuccessor=drivePageFillSuccessor||isJapanDriveCountProfile(servingCodePlan);
 const driveSuccessor=driveCountSuccessor||isJapanDriveProfile(servingCodePlan);
 const recommendationsSuccessor=gallerySuccessor||driveSuccessor||isGeorgiaRecommendationsProfile(servingCodePlan);
 const filterSuccessor=isGeorgiaFilterProfile(servingCodePlan),japanSuccessor=recommendationsSuccessor||isJapanSharedLinksProfile(servingCodePlan);
 const successor=japanSuccessor||filterSuccessor||isGeorgiaLocalProfile(servingCodePlan);
 const greenPlan=successor?GEORGIA_LOCAL_RETAINED_SERVING_PLAN:servingCodePlan;
 need(isGreenLocalProfile(greenPlan)&&greenPlan.version===1&&greenPlan.market==='china'&&greenPlan.minimumYear===2014
  &&greenPlan.runtimeSha===plan.runtimeSha&&greenPlan.runtimeTree===plan.runtimeTree
  &&greenPlan.pricingRuntimeSha===GEORGIA_LOCAL_RETAINED_SERVING_PLAN.pricingRuntimeSha
  &&greenPlan.pricingRuntimeTree===GEORGIA_LOCAL_RETAINED_SERVING_PLAN.pricingRuntimeTree
  &&same(greenPlan.encyclopedia,preparationPlan.encyclopedia),'serving_plan_binding');
 if(successor)need(servingCodePlan.version===1&&servingCodePlan.market==='china'&&servingCodePlan.minimumYear===2014
  &&servingCodePlan.pricingRuntimeSha===greenPlan.pricingRuntimeSha&&servingCodePlan.pricingRuntimeTree===greenPlan.pricingRuntimeTree
  &&same(servingCodePlan.encyclopedia,greenPlan.encyclopedia),'serving_plan_binding');
 const uiSuccessor=japanSuccessor||filterSuccessor||isGeorgiaUiProfile(servingCodePlan),presentationSuccessor=uiSuccessor||isGeorgiaPresentationProfile(servingCodePlan);
 const inheritedRuntimeShas=checkedParserServingRuntimeChoices('green',plan,successor?[plan.runtimeSha,
  ...(presentationSuccessor?[GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(uiSuccessor?[GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha]:[]),
  ...(japanSuccessor||filterSuccessor?[GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanSuccessor?[GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(recommendationsSuccessor?[JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...((driveSuccessor||gallerySuccessor)?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(driveCountSuccessor?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(drivePageFillSuccessor?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha]:[]),servingCodePlan.runtimeSha]:[plan.runtimeSha]);
 const servingRuntimeShas=checkedParserServingRuntimeChoices('green',plan,europeServingCodePlan?[...inheritedRuntimeShas,...(europeServingPlans??[europeServingCodePlan]).map(plan=>plan.runtimeSha)]:inheritedRuntimeShas);
 return {plan,preparationPlan,servingCodePlan:publishedServingCodePlan,servingRuntimeShas:catalogReaders(servingRuntimeShas)};
}

/** The legacy workflow may run only before the first durable native acceptance.
 * Corrupt, unreadable or noncanonical state is never interpreted as absence. */
export async function legacyGreenWriterAllowed({environment=process.env,createStorage=createParserMarketRegStorage}={}){
 const storage=createStorage({market:'green',environment});
 need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 return !(await parserMarketStateModel('green').createState({storage}).read('accepted')).found;
}

export async function assertGreenCollectionEnabled(storage){
 const [{marketSwitches},{collectionEnabled}]=await Promise.all([
  import('./market-switches.mjs'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
 const controls=marketSwitches(await storage.readControls(),'green');
 need(collectionEnabled(controls,'akebono_green'),'collection_disabled');
}

export async function restoreGreenCycleGeneration({reference,storage,runnerTemp,preparationPlan,assertAuthority=async()=>{},
 restore=restorePrivateParserGeneration}={}){
 parserMarketStateModel('green').validateReference(reference);
 need(reference.owner&&sha(reference.receiptSha256)&&reference.runtimeSha===preparationPlan.runtimeSha,'saved_candidate');
 await assertAuthority();
 const outputDirectory=path.join(runnerTemp,'green-recover-'+randomBytes(8).toString('hex'));
 const result=await restore({market:'green',storage:createPrivateParserGenerationStorage({market:'green',owner:reference.owner,storage}),
  owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory,names:[...PARSER_INSTALL_FILES,'SOURCE.json']});
 const receipt=result.receipt,binding=receipt?.binding;
 need(binding?.generationId===reference.generationId&&binding.generationManifestSha256===reference.manifestSha256
  &&binding.runtimeSha===reference.runtimeSha&&binding.market==='green'&&same(receipt.owner,reference.owner)
  &&receipt.files.some(file=>file.name==='PRICING_CONTEXT.tar.gz'),'restored_binding');
 const manifestBytes=await fs.readFile(result.paths['GENERATION.json']),sourceBytes=await fs.readFile(result.paths['SOURCE.json']);
 const manifest=JSON.parse(manifestBytes),source=JSON.parse(sourceBytes);
 need(hash(manifestBytes)===reference.manifestSha256&&hash(sourceBytes)===binding.sourceDescriptorSha256
  &&manifest.version===1&&manifest.kind==='green-local-generation-v1'&&manifest.market==='green'
  &&manifest.vehicleMarket==='japan'&&manifest.minimumYear===null&&manifest.generationId===reference.generationId
  &&manifest.pricingRuntimeSha===reference.runtimeSha&&manifest.sourceObservedAt===reference.sourceObservedAt
  &&manifest.pricingAsOf===reference.pricingAsOf&&natural(manifest.rows)&&natural(manifest.sourceRows)&&manifest.rows<=manifest.sourceRows
  &&source.version===1&&source.kind==='green-generation-source-v1'&&source.market==='green'&&source.captureComplete===true
  &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
  &&source.sourceObservedAt===reference.sourceObservedAt&&greenSavedSourceRoot(source.sourceIdentity)===source.sourceRoot
  &&same(manifest.source,source)&&manifest.files.source.sha256===hash(sourceBytes),'restored_manifest');
 await assertAuthority();return {...result,reference,sourceRows:manifest.sourceRows,rows:manifest.rows,manifest};
}

const progressFields=['sourceRows','rows','processedRows','admittedRows','excludedRows','pricedRows','sellerOnlyRows','unpricedRows',
 'unknownYearRows','missingPhotoRows','missingMakeModelRows','cityCount','cityPriceRows','receivedBytes','expectedBytes','bytes','parts','totalParts'];
export function greenCycleProgress(value){
 const phase=typeof value?.phase==='string'&&/^(?:green_|parser_host_|generation_)[a-z_]{1,80}$/.test(value.phase)?value.phase:'green_cycle_progress';
 return {phase,...Object.fromEntries(progressFields.filter(key=>natural(value?.[key])).map(key=>[key,value[key]])),
  ...(PARSER_INSTALL_FILES.includes(value?.file)?{file:value.file}:{})};
}

/** Native composition only. Bootstrap/recovery restore the pinned private
 * archive; source and official FX capabilities exist only inside a due refresh. */
export async function runGreenNativeCycle({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,createManager=createParserMarketLeaseManager,runCycle=runParserMarketCycle,
 openHost=openParserMarketDataSsh,restore=restorePrivateParserGeneration,prepare=prepareGreenPrivateGeneration,
 capture=collectGreenSavedSource,openSource=openGreenSavedSource,createInputReader=createGreenRuntimeReader,
 assertEnabled=assertGreenCollectionEnabled,request=globalThis.fetch,onProgress=async()=>{}}={}){
 const invocation=verifyGreenCycleInvocation({root,environment}),plans=await readGreenCyclePlans(root);
 const {plan,preparationPlan}=plans,owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const runnerTemp=await fs.realpath(environment.RUNNER_TEMP),scope=parserMarketScope('green'),storage=createStorage({market:'green',environment});
 const report={version:1,kind:'green-native-cycle-report-v1',market:'green',invocation,owner,minimumYear:null,intervalHours:plan.intervalHours,
  runtimeSha:plan.runtimeSha,pricingRuntimeSha:preparationPlan.runtimeSha,completed:false,published:false,status:'starting',
  sourceRequests:0,officialFxRequests:0,pricingInputReads:0,restoredGenerations:0,preparedGenerations:0,hostSessions:0,
  runtimeChanged:false,leaseReleased:false};
 const temporaryDirectories=[];let ownerFailure,leaseManager;
 // Wait for the ongoing lease read before suspending REG access for an ACL
 // check, and keep heartbeats queued until private access is verified again.
 const verifyPrivateBucket=(...args)=>leaseManager.run(()=>storage.assertPrivateBucket(...args));
 const unchanged=async()=>{
  need(same(invocation,verifyGreenCycleInvocation({root,environment})),'invocation_changed');
  need(same(plans,await readGreenCyclePlans(root)),'plan_changed');
 };
 const ownerGuard=async()=>{
  if(ownerFailure)throw ownerFailure;
  try{await assertEnabled(storage);return true;}catch(error){ownerFailure=error;throw error;}
 };
 const restoreSaved=async({reference,assertAuthority=ownerGuard})=>{
  const result=await restoreGreenCycleGeneration({reference,storage:{...storage,assertPrivateBucket:verifyPrivateBucket},
   runnerTemp,preparationPlan,assertAuthority,restore});
  temporaryDirectories.push(path.dirname(result.paths['GENERATION.json']));report.restoredGenerations++;return result;
 };
 try{
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');await ownerGuard();
  const guardedManager=async input=>{
   const manager=await createManager(input),state={...manager.state};leaseManager=manager;
   for(const method of ['reserve','commit','reconcile'])state[method]=async(...args)=>{
    await unchanged();await ownerGuard();return manager.state[method](...args);
   };
   return {...manager,state,assertAuthority:async()=>{await ownerGuard();return manager.assertAuthority();}};
  };
  const nativeHost=async()=>{
   await unchanged();await ownerGuard();
   const state=parserMarketStateModel('green').createState({storage}),[accepted,intent]=await Promise.all([state.read('accepted'),state.read('intent')]);
   need(accepted.found||intent.value?.status==='prepared'||plan.bootstrapReference!==null,'bootstrap_reference_missing');
   const directory=await fs.mkdtemp(path.join(runnerTemp,'green-cycle-ssh-'));temporaryDirectories.push(directory);
   const session=await openHost({market:'green',root,directory,privateKey:environment.SSH_PRIVATE_KEY});report.hostSessions++;
   return {get failure(){return session.failure;},close:()=>session.close(),upload:(...args)=>session.upload(...args),
    call:async(method,...args)=>{
     if(['init','finish','publish','verify','verify_reference'].includes(method)){await unchanged();await ownerGuard();}
     return session.call(method,...args);
    }};
  };
  const prepareGeneration=async({assertAuthority,onProgress:progress})=>{
   await unchanged();await assertAuthority();
   const accepted=await parserMarketStateModel('green').createState({storage}).read('accepted');
   await assertAuthority();
   if(!accepted.found){
    need(plan.bootstrapReference!==null,'bootstrap_reference_missing');
    const result=await restoreSaved({reference:plan.bootstrapReference,assertAuthority});
    need(result.sourceRows===preparationPlan.bootstrapSource.sourceCount,'bootstrap_source_count');return result;
   }
   const sourceRoot=greenSavedSourceRoot(owner),generationRoot=scope.generationRoot(owner)+'/';
   const sourceStorage={root:sourceRoot,assertPrivateBucket:verifyPrivateBucket,
    async read(key){need(key.startsWith(sourceRoot),'source_read_scope');await assertAuthority();return (await storage.read(key)).data;},
    async create(key,bytes,condition){need(key.startsWith(sourceRoot)&&condition?.ifNoneMatch==='*'&&Object.keys(condition).length===1,'source_write_scope');
     await assertAuthority();return storage.write(key,bytes,condition);}};
   const sourceRequest=async(url,options)=>{
    await assertAuthority();need(SOURCE_ENDPOINTS.has(url)&&options?.method==='POST','source_request_scope');
    const headers=new Headers(options.headers);need(!['authorization','cookie','proxy-authorization'].some(key=>headers.has(key)),'source_credentials');
    report.sourceRequests++;return request(url,{...options,redirect:'error',credentials:'omit'});
   };
   const saved=await capture({identity:owner,storage:sourceStorage,assertAuthority,request:sourceRequest,now:clock});
   need(saved?.captureComplete===true&&saved.collection?.key===sourceRoot+'collection.json'&&sha(saved.collection.sha256),'source_capture');
   const verified=await openSource({identity:owner,storage:sourceStorage,expectedCollectionSha256:saved.collection.sha256});
   need(verified?.captureComplete===true&&['sourceCount','pageCount','sourceObservedAt','sourceStartedAt','sourceFinishedAt'].every(key=>saved[key]===verified[key]),'source_readback');
   const sourceReference={identity:owner,collectionSha256:saved.collection.sha256,sourceObservedAt:verified.sourceObservedAt,
    sourceCount:verified.sourceCount,pageCount:verified.pageCount};validateGreenSourceReference(sourceReference);
   const generationStorage={market:'green',root:scope.root,assertPrivateBucket:verifyPrivateBucket,
    async read(key,...args){scope.key(key);need(key.startsWith(sourceRoot)||key.startsWith(generationRoot),'preparation_read_scope');
     await assertAuthority();return storage.read(key,...args);},
    async write(key,bytes,condition,...args){scope.immutable(key);need(key.startsWith(generationRoot)&&condition?.ifNoneMatch==='*'
     &&Object.keys(condition).length===1,'preparation_write_scope');await assertAuthority();return storage.write(key,bytes,condition,...args);}};
   const inputReader=createInputReader({environment});
   const readObject=async input=>{await assertAuthority();report.pricingInputReads++;return inputReader(input);};
   const requestFx=async(url,options)=>{
    await assertAuthority();need(url==='https://www.cbr.ru/scripts/XML_daily.asp'&&options?.method==='GET'&&report.officialFxRequests===0,'official_request_scope');
    const headers=new Headers(options.headers);need(!['authorization','cookie','proxy-authorization'].some(key=>headers.has(key)),'official_credentials');
    report.officialFxRequests++;return request(url,{...options,redirect:'error',credentials:'omit'});
   };
   const result=await prepare({root,runtimeRoot:greenPricingRuntimeDirectory(runnerTemp),runnerTemp,plan:preparationPlan,owner,
    storage:generationStorage,sourceReference,assertAuthority,onProgress:progress,environment,readObject,requestFx,now:clock});
   const reference=result?.reference;
   need(result?.prepared===true&&result.published===false&&result.sourceRequests===0&&result.officialFxRequests===1&&report.officialFxRequests===1
    &&reference?.generationId==='gen_green_'+owner.runId+'_'+owner.attempt&&same(reference.owner,owner)
    &&reference.runtimeSha===preparationPlan.runtimeSha&&reference.sourceRoot===sourceRoot&&reference.sourceReceiptSha256===sourceReference.collectionSha256
    &&reference.sourceObservedAt===sourceReference.sourceObservedAt&&result.sourceRows===sourceReference.sourceCount
    &&natural(result.rows)&&result.rows<=result.sourceRows&&sha(reference.receiptSha256)&&sha(reference.manifestSha256),'prepared_result');
   await unchanged();await assertAuthority();report.preparedGenerations++;return result;
  };
  const result=await runCycle({market:'green',storage,owner,plan,servingRuntimeShas:plans.servingRuntimeShas,
   createManager:guardedManager,prepareGeneration,
   restoreGeneration:restoreSaved,openHost:nativeHost,finalize:invocation.action==='finalize',scheduled:invocation.event==='schedule',m1Refresh:m1Requested('green',invocation,environment),
   onProgress:value=>onProgress(greenCycleProgress(value))});
  await unchanged();
  Object.assign(report,pickCycleResult(result));
 }catch(error){
  Object.assign(report,pickCycleResult(error?.report));report.completed=false;report.errorCode=safe(error);
  if(!['accepted_needs_reconciliation','accepted'].includes(report.status))report.status='failed';
 }finally{
  for(const directory of temporaryDirectories.reverse())await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});
  report.finishedAt=clock();
 }
 return report;
}
function pickCycleResult(value){
 if(!value||typeof value!=='object')return {};
 const result={};
 for(const key of ['completed','published','leaseReleased','rolledBack','reconciliationRequired','hostSessionClosed'])if(typeof value[key]==='boolean')result[key]=value[key];
 if(['not_due','awaiting_initial_publication','prepared_for_code_release','awaiting_initial_finalization','accepted','already_accepted','accepted_needs_reconciliation','failed'].includes(value.status))result.status=value.status;
 for(const key of ['sourceRows','rows'])if(natural(value[key]))result[key]=value[key];
 if([CATALOG_SEARCH_RUNTIME,GREEN_SERVING_RUNTIME_SHA,GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,...(georgiaUiBindingReady()?[GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(georgiaFilterBindingReady()?[GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanSharedLinksBindingReady()?[JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(georgiaRecommendationsBindingReady()?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveBindingReady()?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveCountBindingReady()?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDrivePageFillBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(europeLocalBindingReady()?[EUROPE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDrivePageFillEuropeBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(europeModelSearchBindingReady()?[EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(europeModelSearchSpeedBindingReady()?[EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogRecoveryBindingReady()?[CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogRailBindingReady()?[CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogBrandModelBindingReady()?[CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogAwdBindingReady()?[CATALOG_AWD_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveSpeedBindingReady()?[JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanDriveCompleteBindingReady()?[JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(catalogIdentityBindingReady()?[CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(initialNational.japanNationalBindingReady()?[initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanNationalBindingReady()?[JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(successorNational.japanNationalBindingReady()?[successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(lifecycleNational.japanNationalBindingReady()?[lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(recoveryNational.japanNationalBindingReady()?[recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(firstResults.japanNationalBindingReady()?[firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(georgiaGalleryBindingReady()?[GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha]:[])].includes(value.servingRuntimeSha))result.servingRuntimeSha=value.servingRuntimeSha;
 if(/^gen_green_[1-9]\d*_[1-9]\d*$/.test(value.generationId??''))result.generationId=value.generationId;
 if(sha(value.manifestSha256))result.manifestSha256=value.manifestSha256;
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
   const invocation=verifyGreenCycleInvocation(),{plan}=await readGreenCyclePlans();
   log({verified:true,invocation,runtimeSha:plan.runtimeSha,bootstrapPinned:plan.bootstrapReference!==null});
  }else if(process.argv[2]==='--checkout'){
   const invocation=verifyGreenCycleInvocation();
   if(invocation.action==='finalize')log({phase:'green_pricing_checkout_not_needed'});
   else{const result=await checkoutGreenPricingRuntime({root:ROOT,runnerTemp:process.env.RUNNER_TEMP});
    log({phase:'green_pricing_runtime_verified',runtimeSha:result.plan.runtimeSha});}
  }else{
   const report=await runGreenNativeCycle({onProgress:log}),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
   need(bytes.length<=32768,'report_size');await fs.writeFile(path.join(ROOT,GREEN_CYCLE_REPORT),bytes,{flag:'wx',mode:0o600});
   await fs.writeFile(path.join(ROOT,GREEN_CYCLE_REPORT+'.sha256'),hash(bytes)+'  '+GREEN_CYCLE_REPORT+'\n',{flag:'wx',mode:0o600});
   log(report);if(!report.completed)process.exitCode=1;
  }
 }catch(error){log({phase:'green_cycle_failed',errorCode:safe(error)});process.exitCode=1;}
}
