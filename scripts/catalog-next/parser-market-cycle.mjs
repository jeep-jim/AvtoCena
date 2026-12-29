import {acceptsInvoiceWebReader,CATALOG_SEARCH_RUNTIME} from './catalog-search-readers.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from './catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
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
import {isJapanDrivePageFillEuropeProfile,japanDrivePageFillEuropeBindingReady,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF} from './japan-drive-page-fill-europe-code-scope.mjs';
import {europeModelSearchBindingReady,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF} from './europe-model-search-code-scope.mjs';
import {EUROPE_LOCAL_EXACT_SOURCE_PROOF,europeLocalBindingReady} from './europe-local-code-scope.mjs';
import {isJapanDrivePageFillProfile,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from './japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from './japan-drive-count-code-scope.mjs';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from './georgia-gallery-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from './georgia-recommendations-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from './georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from './japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {isGeorgiaUiProfile,GEORGIA_UI_EXACT_SOURCE_PROOF,georgiaUiBindingReady} from './georgia-ui-code-scope.mjs';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {parserMarketStateModel,PARSER_LEASE_MS} from './parser-market-state.mjs';
import {parserMarketRefreshDecision,PARSER_REFRESH_HOURS} from './parser-market-cadence.mjs';
import {parserMarketRetentionModel} from './parser-market-retention.mjs';
import {safeParserStorageDiagnostic,safeParserImmutableDiagnostic} from './parser-market-immutable-write.mjs';
import {GREEN_LOCAL_EXACT_SOURCE_PROOF} from './green-local-code-scope.mjs';
import {GEORGIA_LOCAL_EXACT_SOURCE_PROOF,GEORGIA_LOCAL_RETAINED_SERVING_PLAN,
  georgiaLocalBindingReady} from './georgia-local-code-scope.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,georgiaPresentationBindingReady} from './georgia-presentation-code-scope.mjs';
const need=(value,code)=>{if(!value)throw Error('parser_cycle_'+code);};
const safe=error=>/^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message??'')?error.message:'parser_cycle_failed';
const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
const samePair=(a,b)=>JSON.stringify(pair(a))===JSON.stringify(pair(b));
export const PARSER_INSTALL_FILES=Object.freeze(['GENERATION.json','details.sqlite','query.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson']);
const GEORGIA_INSTALL_FILES=Object.freeze([...PARSER_INSTALL_FILES,'SOURCE.json']);
export function parserMarketInstallFiles(market){
 need(market==='green'||market==='georgia','install_market');
 return market==='georgia'?GEORGIA_INSTALL_FILES:PARSER_INSTALL_FILES;
}
export function checkedParserServingRuntimeChoices(market,plan,choices=[plan?.runtimeSha]) {
 if(Array.isArray(choices)&&choices.length===(market==='georgia'?25:26)&&choices.at(-1)===CATALOG_SEARCH_RUNTIME){
  need(choices.at(-2)===recoveryNational.JAPAN_NATIONAL_RUNTIME,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 need((market==='green'||market==='georgia')&&Array.isArray(choices)&&choices.length>=1&&choices.length<=(market==='georgia'?24:25)&&choices[0]===plan?.runtimeSha
  &&choices.every(value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value))
  &&new Set(choices).size===choices.length,'serving_runtime_choices');
 if(choices.at(-1)===recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
  need(recoveryNational.japanNationalBindingReady()&&choices.length===(market==='georgia'?24:25)
   &&choices.at(-2)===recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===acceptedRecoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
  need(acceptedRecoveryNational.japanNationalBindingReady()&&choices.length===(market==='georgia'?23:24)
   &&choices.at(-2)===acceptedRecoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
  need(firstResults.japanNationalBindingReady()&&choices.length===(market==='georgia'?22:23)
   &&choices.at(-2)===firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
  need(lifecycleNational.japanNationalBindingReady()&&choices.length===(market==='georgia'?21:22)
   &&choices.at(-2)===lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
  need(successorNational.japanNationalBindingReady()&&choices.length===(market==='georgia'?20:21)
   &&choices.at(-2)===successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
  need(japanNationalBindingReady()&&choices.length===(market==='georgia'?19:20)
   &&choices.at(-2)===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
  need(initialNational.japanNationalBindingReady()&&choices.length===(market==='georgia'?18:19)
   &&choices.at(-2)===initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha){
  need(catalogIdentityBindingReady()&&choices.length===(market==='georgia'?17:18)
   &&choices.at(-2)===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha){
  need(japanDriveCompleteBindingReady()&&choices.length===(market==='georgia'?16:17)
   &&choices.at(-2)===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.runtimeSha){
  need(japanDriveSpeedBindingReady()&&choices.length===(market==='georgia'?15:16)
   &&choices.at(-2)===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===CATALOG_AWD_EXACT_SOURCE_PROOF.runtimeSha){
  need(catalogAwdBindingReady()&&choices.length===(market==='georgia'?14:15)
   &&choices.at(-2)===CATALOG_AWD_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha){
  need(catalogBrandModelBindingReady()&&choices.length===(market==='georgia'?13:14)
   &&choices.at(-2)===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha){
  need(catalogRailBindingReady()&&choices.length===(market==='georgia'?12:13)
   &&choices.at(-2)===CATALOG_RAIL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha){
  need(catalogRecoveryBindingReady()&&choices.length===(market==='georgia'?11:12)
   &&choices.at(-2)===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha){
  need(europeModelSearchSpeedBindingReady()&&choices.length===(market==='georgia'?11:12)
   &&choices.at(-2)===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.runtimeSha){
  need(europeModelSearchBindingReady()&&choices.length===(market==='georgia'?11:12)
   &&choices.at(-2)===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(choices.at(-1)===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha){
  need(japanDrivePageFillEuropeBindingReady()&&choices.length===(market==='georgia'?10:11)
   &&choices.at(-2)===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 need(choices.length <= (market==='georgia'?9:10),'serving_runtime_choices');
 if(choices.at(-1)===EUROPE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha){
  need(europeLocalBindingReady()&&choices.length===(market==='georgia'?9:10)
   &&choices.at(-2)===EUROPE_LOCAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===9)||(market==='green'&&choices.length===10)){
  need(japanDrivePageFillBindingReady()&&choices.at(-1)===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===8)||(market==='green'&&choices.length===9)){
  need(japanDriveCountBindingReady()&&choices.at(-1)===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(((market==='georgia'&&choices.length===7)||(market==='green'&&choices.length===8))
  &&choices.at(-1)===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha){
  need(georgiaGalleryBindingReady()&&choices.at(-1)===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===7)||(market==='green'&&choices.length===8)){
  need(japanDriveBindingReady()&&choices.at(-1)===JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===JAPAN_DRIVE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===6)||(market==='green'&&choices.length===7)){
   need(georgiaRecommendationsBindingReady()&&choices.at(-1)===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha
    &&choices.at(-2)===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
   checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===5)||(market==='green'&&choices.length===6)){
  need(japanSharedLinksBindingReady()&&choices.at(-1)===JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===4)||(market==='green'&&choices.length===5)){
  need(georgiaFilterBindingReady()&&choices.at(-1)===GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if((market==='georgia'&&choices.length===3)||(market==='green'&&choices.length===4)){
  need(georgiaUiBindingReady()&&choices.at(-1)===GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha
   &&choices.at(-2)===GEORGIA_UI_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1));return [...choices];
 }
 if(market==='georgia'&&choices.length>1){
  need(choices.length===2&&georgiaPresentationBindingReady()
   &&choices[0]===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.retainedRuntime
   &&choices[1]===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
  return [...choices];
 }
 if(choices.length===3){
  need(market==='green'&&georgiaPresentationBindingReady()&&choices[1]===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.retainedRuntime
   &&choices[2]===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
  checkedParserServingRuntimeChoices(market,plan,choices.slice(0,2));return [...choices];
 }
 if(choices.length===2)need(market==='green'&&georgiaLocalBindingReady()
  &&choices[0]===GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
  &&choices[0]===GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
  &&choices[1]===GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,'serving_runtime_choices');
 return [...choices];
}
export async function sealParserInstallFile(filename){
 const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
 const hash=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(filename)){hash.update(chunk);bytes+=chunk.length;}
 const after=await fs.lstat(filename);need(before.dev===after.dev&&before.ino===after.ino&&before.size===bytes&&after.size===bytes
  &&before.mtimeMs===after.mtimeMs&&before.ctimeMs===after.ctimeMs,'file_changed');
 return {name:path.basename(filename),bytes,sha256:hash.digest('hex')};
}

/** Renewal and publication operations share one serial lane, so a heartbeat
 * cannot invalidate the operation's own ETag while a conditional write runs. */
export async function createParserMarketLeaseManager({market,storage,owner}) {
  const state = parserMarketStateModel(market).createState({storage}), nonce = randomBytes(16).toString('hex');
  const lease = await state.acquireLease({previous:await state.read('lease'),owner,nonce,
    expiresAt:new Date(Date.now() + PARSER_LEASE_MS).toISOString()});
  let pending = Promise.resolve(),failure;
  const run = fn => {
    const result = pending.then(fn); pending = result.catch(() => {}); return result;
  };
  const assertAuthority = () => run(async () => {
    if (failure) throw failure;
    await state.assertLease(lease);
    if (Date.parse(lease.value.expiresAt) - Date.now() < 5 * 60000) {
      const next = await state.renewLease({lease,expiresAt:new Date(Date.now() + PARSER_LEASE_MS).toISOString()});
      Object.assign(lease,next);
    }
    return lease;
  });
  const timer = setInterval(() => assertAuthority().catch(error => { failure ??= error; }),60000);
  timer.unref();
  return {state,lease,run,assertAuthority,get failure(){return failure??null;},
    retentionState:{...state,assertLease:() => assertAuthority()},
    async close() { clearInterval(timer); return run(async () => { Object.assign(lease,await state.releaseLease({lease})); return true; }); },
  };
}

export async function installParserGeneration({market,session,reference,paths,previous,plan,nonce,bootstrap,assertAuthority,onProgress}) {
  const files = await Promise.all(parserMarketInstallFiles(market).map(name => sealParserInstallFile(paths[name])));
  const observed = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha});
  need(samePair(observed.pointer?.current,previous?.current),'host_predecessor');
  const stage = await session.call('init',{version:1,kind:market+'-data-install-v1',market,
    runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha,nonce,generation:pair(reference),
    previousPointerSha256:observed.pointerSha256,files,bootstrap});
  need(stage.kind === market+'-data-stage-ready-v1' && samePair(stage.generation,reference),'host_stage');
  if (!stage.ready) {
    for (const descriptor of files) if (stage.received?.[descriptor.name] !== descriptor.bytes)
      await session.upload(descriptor.name,paths[descriptor.name],descriptor,{assertAuthority,onProgress});
    await assertAuthority();
    const prepared = await session.call('finish'); need(prepared.verified === true && samePair(prepared.generation,reference),'host_prepared');
  }
  await assertAuthority();
  const published = await session.call('publish'); need(samePair(published.generation,reference),'host_publication');
  return published;
}

export async function runParserMarketCycle({market,storage,owner,plan,prepareGeneration,restoreGeneration,openHost,
  servingRuntimeShas,savedReplacement=null,finalize=false,scheduled=false,m1Refresh=false,createManager=createParserMarketLeaseManager,onProgress=()=>{}}={}) {
  const model=parserMarketStateModel(market),retention=parserMarketRetentionModel(market);
  need(storage?.market===market&&plan?.market===market&&plan.intervalHours===PARSER_REFRESH_HOURS[market]
    &&plan.minimumYear===(market==='green'?null:2015)
    &&/^[a-f0-9]{40}$/.test(plan.runtimeSha??'')&&/^[a-f0-9]{40}$/.test(plan.retainedRuntime??'')
    &&typeof prepareGeneration==='function'&&typeof restoreGeneration==='function'&&typeof openHost==='function','arguments');
  const servingChoices=checkedParserServingRuntimeChoices(market,plan,servingRuntimeShas);
  if(savedReplacement!==null){
    need(market==='georgia'&&!finalize&&!scheduled
      &&(savedReplacement.version===1&&['georgia-saved-presentation-install-v1','georgia-saved-field-install-v1','georgia-saved-gallery-install-v1'].includes(savedReplacement.kind)
        ||savedReplacement.version===2&&savedReplacement.kind==='georgia-saved-gallery-repair-install-v2')
      &&savedReplacement.market===market
      &&acceptsInvoiceWebReader(servingChoices,savedReplacement.servingRuntimeSha),'saved_replacement');
    const previous=model.validateReference(savedReplacement.previous),candidate=model.validateReference(savedReplacement.candidate);
    need(previous.generationId!==candidate.generationId&&previous.manifestSha256!==candidate.manifestSha256
      &&['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'].every(key=>
        previous[key]!==undefined&&candidate[key]===previous[key]),'saved_replacement_reference');
  }
  const report={version:1,kind:market+'-cycle-report-v1',market,minimumYear:plan.minimumYear,intervalHours:plan.intervalHours,
    completed:false,published:false,status:'starting',runtimeSha:plan.runtimeSha,leaseReleased:false};
  const log=onProgress;
  let manager,session,pointerPublished = false,intent,accepted,remoteCommitted = false;
  let servingRuntimeSha=plan.runtimeSha;
  const hostPlan=()=>({...plan,runtimeSha:servingRuntimeSha});
  try {
    await storage.assertPrivateBucket();
    manager = await createManager({market,storage,owner});
    const {state,lease,run,assertAuthority} = manager;
    [accepted,intent] = await Promise.all([state.read('accepted'),state.read('intent')]);
    if(savedReplacement){
      need(accepted.found&&(model.digest(accepted.value.current)===model.digest(savedReplacement.previous)
        ||model.digest(accepted.value.current)===model.digest(savedReplacement.candidate)),'saved_replacement_predecessor');
      if(intent.value?.status==='prepared')need(model.digest(intent.value.candidate)===model.digest(savedReplacement.candidate)
        &&intent.value.previous.found&&model.digest(intent.value.previous.value.current)===model.digest(savedReplacement.previous),
      'saved_replacement_pending');
    }
    if(servingChoices.length>1&&(market!=='georgia'||accepted.found&&(intent.value?.status==='prepared'||finalize||savedReplacement||m1Refresh
      ||parserMarketRefreshDecision({market,accepted:accepted.value,intent:intent.value}).due))){
      need(accepted.found,'serving_successor_before_bootstrap');
      session=await openHost();
      const observed=await session.call('observe',{runtimeShas:servingChoices});
      need(observed?.version===1&&observed.kind===market+'-host-observation-v1'
        &&acceptsInvoiceWebReader(servingChoices,observed.runtimeSha),'serving_runtime_observation');
      servingRuntimeSha=observed.runtimeSha;report.servingRuntimeSha=servingRuntimeSha;
      await session.close();session=null;
    }
    if(savedReplacement)need(servingRuntimeSha===savedReplacement.servingRuntimeSha,'saved_replacement_runtime');
    if (intent.value?.status === 'prepared') {
      const bootstrap = !intent.value.previous.found;
      session = await openHost();
      let observed = await session.call('observe',bootstrap
        ? {runtimeShas:[...new Set([plan.retainedRuntime,servingRuntimeSha])]}
        : {runtimeSha:servingRuntimeSha});
      if (bootstrap && observed.runtimeSha === plan.retainedRuntime) {
        need(!finalize,'finalize_runtime_pending');
        report.status = 'prepared_for_code_release';
        report.generationId = intent.value.candidate.generationId;
        report.manifestSha256 = intent.value.candidate.manifestSha256;
        // The release workflow consumes the already-published dormant mirror.
        // An interrupted initial host stage requires the same saved candidate,
        // never a second source download.
        if (!samePair(observed.pointer?.current,intent.value.candidate)) {
          need(observed.pointer === null,'bootstrap_host_state');
          const saved = await restoreGeneration({reference:intent.value.candidate,storage});
          await installParserGeneration({market,session,reference:intent.value.candidate,paths:saved.paths,
            previous:observed.pointer,plan:hostPlan(),nonce:intent.value.nonce,bootstrap:true,
            assertAuthority,onProgress:log});
        } else if(market==='georgia') {
          // Legacy dormant Georgia installations uploaded seven files, although
          // the pinned runtime also needs the SOURCE descriptor. Complete only
          // that exact immutable file before any code release can read it.
          await assertAuthority();
          const completed=await session.call('complete_bootstrap_source',{runtimeSha:plan.retainedRuntime,
            generation:pair(intent.value.candidate),pointerSha256:observed.pointerSha256,nonce:intent.value.nonce});
          need(completed?.version===1&&completed.kind==='georgia-bootstrap-source-completion-v1'
            &&completed.verified===true&&samePair(completed.generation,intent.value.candidate)
            &&completed.pointerSha256===observed.pointerSha256
            &&typeof completed.added==='boolean'&&completed.alreadyPresent===!completed.added
            &&Number.isSafeInteger(completed.bytes)&&completed.bytes>0
            &&/^[a-f0-9]{64}$/.test(completed.sha256??''),'bootstrap_source_completion');
          await assertAuthority();
          report.sourceFileVerified=true;report.sourceFileAdded=completed.added;
          report.sourceFileAlreadyPresent=completed.alreadyPresent;report.sourceFileBytes=completed.bytes;
          report.sourceFileSha256=completed.sha256;
        }
        report.completed = true;
        return report;
      }
      need(observed.runtimeSha === servingRuntimeSha,'pending_runtime_changed');
      if (bootstrap && !finalize) {
        // A visible candidate runtime can still be awaiting code-release
        // acceptance and roll back. First data acceptance is explicit only.
        report.completed = true; report.status = 'awaiting_initial_finalization';
        report.generationId = intent.value.candidate.generationId;
        report.manifestSha256 = intent.value.candidate.manifestSha256;
        return report;
      }
      if (!samePair(observed.pointer?.current,intent.value.candidate)) {
        need(!finalize && samePair(observed.pointer?.current,intent.value.previous.value?.current),'pending_host_state');
        const saved = await restoreGeneration({reference:intent.value.candidate,storage});
        await installParserGeneration({market,session,reference:intent.value.candidate,paths:saved.paths,
          previous:intent.value.previous.value,plan:hostPlan(),nonce:intent.value.nonce,bootstrap:false,assertAuthority,onProgress:log});
        pointerPublished = true;
        observed = await session.call('observe',{runtimeSha:servingRuntimeSha});
      }
      const resolved = await run(() => state.reconcile({lease,intent,readPublished:async () => observed.pointer,
        verifyPublished:async ({reference}) => session.call('verify_reference',{
          runtimeSha:servingRuntimeSha,generation:pair(reference),nonce:intent.value.nonce})}));
      need(resolved.completed === true && resolved.published === true,'reconciliation_pending');
      accepted = resolved.accepted; intent = resolved.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    } else if (finalize || savedReplacement&&samePair(accepted.value?.current,savedReplacement.candidate)) {
      need(accepted.found,'finalize_missing');
      session = await openHost();
      await session.call('verify_reference',{runtimeSha:servingRuntimeSha,generation:pair(accepted.value.current),nonce:accepted.value.publicationNonce});
      report.status = 'already_accepted'; remoteCommitted = true;
    } else {
      const decision = parserMarketRefreshDecision({market,accepted:accepted.value,intent:intent.value});
      if (!savedReplacement&&!decision.due&&!(m1Refresh&&decision.reason==='not_due')) { report.completed = true; report.status = 'not_due'; report.nextDueAt = decision.dueAt; return report; }
      const bootstrap = !accepted.found;
      if (bootstrap && scheduled) {
        report.completed = true; report.status = 'awaiting_initial_publication'; return report;
      }
      if (intent.value?.status === 'committed') {
        const preserved = await retention.enqueue({state:manager.retentionState,lease,storage,intent,accepted});
        need(preserved.completed === true,'retention_witness_not_durable');
      }
      session = await openHost();
      const before = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : servingRuntimeSha});
      need(samePair(before.pointer?.current,accepted.value?.current),'host_state');
      await session.close(); session = null;
      const prepared = savedReplacement
        ?await restoreGeneration({reference:savedReplacement.candidate,storage,assertAuthority})
        :await prepareGeneration({plan,owner,storage,assertAuthority,onProgress:log});
      if(savedReplacement)need(model.digest(prepared.reference)===model.digest(savedReplacement.candidate),'saved_replacement_candidate');
      report.sourceRows = prepared.sourceRows; report.rows = prepared.rows;
      report.generationId = prepared.reference.generationId; report.manifestSha256 = prepared.reference.manifestSha256;
      const nonce = randomBytes(16).toString('hex');
      await assertAuthority();
      intent = await run(() => state.reserve({lease,previousAccepted:accepted,candidate:prepared.reference,nonce}));
      session = await openHost();
      await installParserGeneration({market,session,reference:prepared.reference,paths:prepared.paths,previous:accepted.value,
        plan:hostPlan(),nonce,bootstrap,assertAuthority,onProgress:log});
      pointerPublished = true;
      if (bootstrap) {
        report.completed = true; report.status = 'prepared_for_code_release'; return report;
      }
      const verification = await session.call('verify');
      const committed = await run(() => state.commit({lease,intent,verification}));
      accepted = committed.accepted; intent = committed.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    }
    report.generationId = accepted.value.current.generationId;
    report.manifestSha256 = accepted.value.current.manifestSha256;
    report.sourceObservedAt = accepted.value.current.sourceObservedAt;
    report.pricingAsOf = accepted.value.current.pricingAsOf;
    report.retention = await retention.enqueue({state:manager.retentionState,lease,storage,intent,accepted});
    report.completed = true;
    return report;
  } catch (error) {
    report.status = 'failed'; report.errorCode = safe(error);
    const storageDiagnostic = safeParserStorageDiagnostic(error?.storageDiagnostic);
    const immutableDiagnostic = safeParserImmutableDiagnostic(error?.immutableDiagnostic);
    if (storageDiagnostic) report.storageDiagnostic = storageDiagnostic;
    if (immutableDiagnostic) report.immutableDiagnostic = immutableDiagnostic;
    if (pointerPublished && !remoteCommitted && manager && intent?.value?.candidate) {
      try {
        const current = await manager.state.read('accepted');
        if (current.value?.publicationNonce === intent.value.nonce && samePair(current.value.current,intent.value.candidate)) {
          report.published = true; report.status = 'accepted_needs_reconciliation';
        } else if (current.sha256 === intent.value.previous.sha256 && session && !session.failure) {
          await manager.assertAuthority(); await session.call('rollback'); report.rolledBack = true;
        }
      } catch { report.reconciliationRequired = true; }
    }
    error.report = report; throw error;
  } finally {
    if (session) try { await session.close(); } catch { report.hostSessionClosed = false; }
    if (manager) try { report.leaseReleased = await manager.close(); } catch { report.leaseReleased = false; }
    report.finishedAt = new Date().toISOString();
    log(report);
  }
}
