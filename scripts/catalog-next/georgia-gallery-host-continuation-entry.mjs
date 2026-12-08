import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {createAndVerifyParserImmutable,safeParserStorageDiagnostic} from './parser-market-immutable-write.mjs';
import {readGeorgiaPresentationParent} from './georgia-presentation-entry.mjs';
import {AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {captureGeorgiaGallerySources,georgiaGalleryCaptureFailure,checkedGeorgiaGalleryTarget,
  verifiedGeorgiaGalleryRecords,GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY} from './georgia-presentation-capture.mjs';

import {openGeorgiaGalleryHostCaptureSsh} from './georgia-gallery-host-capture-ssh.mjs';
import {restoreGeorgiaGalleryCapturePrefix,isVerifiedGeorgiaGalleryCapturePrefix} from './georgia-gallery-capture-prefix.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_GALLERY_HOST_CONTINUATION_PLAN='.github/operations/catalog-next/georgia-gallery-host-continuation-plan.json';
export const GEORGIA_GALLERY_HOST_CONTINUATION_MARKER='.github/market-runs/catalog-next-georgia-gallery-host-continuation.json';
export const GEORGIA_GALLERY_HOST_CONTINUATION_OPERATION='continue-georgia-saved-gallery-census-from-host-v1';
export const GEORGIA_GALLERY_HOST_CONTINUATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-gallery-host-continuation.yml@refs/heads/main';
export const GEORGIA_GALLERY_HOST_CONTINUATION_REPORT='catalog-next-georgia-gallery-host-continuation-report.json';
export const GEORGIA_GALLERY_HOST_CONTINUATION_PARENT_FILES=Object.freeze(['GENERATION.json','details.sqlite','SOURCE.json','FX_RECEIPT.json']);
export const GEORGIA_GALLERY_HOST_CONTINUATION_PRIORITY_IDS=Object.freeze(['50439415c87c1577babe20ab','e9d3c1484e17b816f8a8be2a']);
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_host_continuation_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const model=parserMarketStateModel('georgia'),same=(a,b)=>model.digest(a)===model.digest(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const freeze=value=>{if(object(value)||Array.isArray(value)){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const safe=error=>/^(?:georgia_|parser_|readonly_invocation_)[a-z0-9_:-]{1,150}$/.test(error?.message??'')?error.message:'georgia_gallery_host_continuation_native_failed';
export const GEORGIA_GALLERY_HOST_CONTINUATION_PARENT=freeze({
  generationId:'gen_georgia_47780624586_1',manifestSha256:'017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910',
  sourceObservedAt:'2026-12-06T10:42:25.698Z',pricingAsOf:'2026-12-06T11:22:14.100Z',
  sourceRoot:'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/',
  receiptSha256:'f87b1f973bfd140335a44738f4a3992e86efb6dfdc3aee1b150c4d71e1e2e837',
  runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  sourceReceiptSha256:'529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a',
  owner:{runId:'47780624586',attempt:'1',revision:'b35cc2540896c611a73b2a8648cdbd39cf2761cf'},
});

export const GEORGIA_GALLERY_HOST_CONTINUATION_CAPTURE=freeze({
  owner:{runId:'47981168741',attempt:'1',revision:'b69fabe7d2c15b3320513ab06f26f7a0f7aed3d2'},
  manifestSha256:'696b91859fc7f3a93a47cedb9020c90b042e5ebe8a6282e62e796439d1ad5438',
  rawJournalSha256:'55c10b8c99466c02b4d4adbe26bd6f365f899344e980b599e99f0b919256cc67',
  rawBytes:57363102,storedBytes:15152023,parts:7,
});
export const GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS=828;
export const GEORGIA_GALLERY_HOST_CONTINUATION_SOURCE_BUDGET_MS=330*60*1000;

export function validateGeorgiaGalleryHostContinuationPlan(plan){
  need(object(plan)&&Object.keys(plan).sort().join(',')==='capture,kind,market,parent,priorityOfferIds,scope,version'
    &&plan.version===1&&plan.kind==='georgia-gallery-host-continuation-plan-v1'&&plan.market==='georgia'
    &&plan.scope==='saved_autopapa_full_census_photos_only'
    &&same(plan.priorityOfferIds,GEORGIA_GALLERY_HOST_CONTINUATION_PRIORITY_IDS)
    &&same(plan.capture,GEORGIA_GALLERY_HOST_CONTINUATION_CAPTURE),'plan');
  model.validateReference(plan.parent);need(same(plan.parent,GEORGIA_GALLERY_HOST_CONTINUATION_PARENT),'parent_reference');
  return freeze(structuredClone(plan));
}
export async function readGeorgiaGalleryHostContinuationPlan(root=ROOT){
  const filename=path.join(root,GEORGIA_GALLERY_HOST_CONTINUATION_PLAN),before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'plan_file');
  const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
  need(['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key])&&bytes.length===before.size,'plan_changed');
  return validateGeorgiaGalleryHostContinuationPlan(JSON.parse(bytes));
}
export function verifyGeorgiaGalleryHostContinuationInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===GEORGIA_GALLERY_HOST_CONTINUATION_WORKFLOW&&environment.GITHUB_JOB==='capture'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_GALLERY_HOST_CONTINUATION_MARKER,
    operation:GEORGIA_GALLERY_HOST_CONTINUATION_OPERATION});
}

function journalDescriptor(file,ownRoot){
  need(file?.name==='GALLERY_SOURCE.ndjson'&&file.durableReadbackVerified===true&&natural(file.bytes)&&file.bytes>0
    &&/^[a-f0-9]{64}$/.test(file.sha256??'')&&Array.isArray(file.parts)&&file.parts.length>0,'journal');
  let bytes=0;
  const parts=file.parts.map((part,index)=>{
    need(object(part)&&Object.keys(part).sort().join(',')==='bytes,encoding,key,rawBytes,rawSha256,sha256'
      &&part.key===`${ownRoot}/files/GALLERY_SOURCE.ndjson/${index}-${part.sha256}`
      &&/^[a-f0-9]{64}$/.test(part.sha256??'')&&/^[a-f0-9]{64}$/.test(part.rawSha256??'')
      &&['gzip','identity'].includes(part.encoding)&&natural(part.bytes)&&part.bytes>0&&part.bytes<=8*1024**2
      &&part.rawBytes===Math.min(8*1024**2,file.bytes-index*8*1024**2),'journal_part');
    bytes+=part.rawBytes;return {...part};
  });
  need(bytes===file.bytes,'journal_bytes');
  return {name:file.name,bytes:file.bytes,sha256:file.sha256,parts};
}

/** Source capture only. No generation builder, pricing engine, state writer,
 * host catalog, publication or deletion capability is exposed. The complete.json here
 * deliberately has a different kind from a private generation receipt: neither
 * a complete census nor a failed partial journal can authorize publication. */
export async function runGeorgiaGalleryHostContinuation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
  createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,
  readParent=readGeorgiaPresentationParent,restorePrefix=restoreGeorgiaGalleryCapturePrefix,
  capture=captureGeorgiaGallerySources,openSsh=openGeorgiaGalleryHostCaptureSsh,
  onProgress=async()=>{}}={}){
  const invocation=verifyGeorgiaGalleryHostContinuationInvocation({root,environment}),plan=await readGeorgiaGalleryHostContinuationPlan(root);
  const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const scope=parserMarketScope('georgia'),ownRoot=scope.generationRoot(owner),parentRoot=scope.generationRoot(plan.parent.owner),
    captureRoot=scope.generationRoot(plan.capture.owner);
  need(new Set([ownRoot,parentRoot,captureRoot]).size===3,'owner_scope');
  const report={version:1,kind:'georgia-native-private-gallery-host-capture-v1',market:'georgia',invocation,owner,parent:plan.parent,
    scope:plan.scope,sourceTransport:'pinned_reg_host',hostSessions:0,hostSourceRequests:0,
    passed:false,completed:false,captureComplete:false,fullCensus:false,galleryCoverageComplete:false,status:'starting',phase:'owner_controls',
    sourceRequests:0,currentSourceRequests:0,inheritedSourceRequests:0,totalSourceRequests:0,
    outcomePolicy:GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,historicalFxRequests:0,officialFxRequests:0,pricingCalculations:0,generationWrites:0,
    storageReadCalls:0,storageWriteCalls:0,privacyChecks:0,marketStateWrites:0,hostCatalogRequests:0,otherMarketWrites:0,
    encyclopediaWrites:0,deletions:0,published:false,activated:false,runtimeChanged:false,publicationAuthority:false};
  let directory,ownerFailure,authorityPending,transport,transportClose;
  const closeTransport=async()=>{
    if(!transport)return null;
    if(transportClose)return transportClose;
    const result=await transport.close();
    need(result?.workersSettled===true&&typeof result.transportCloseVerified==='boolean'
      &&(result.transportCloseVerified||/^georgia_gallery_capture_(?:ssh|host)_[a-z_]+$/.test(result.transportCloseErrorCode??'')),
      'worker_shutdown_unverified');
    transportClose=result;report.transportCloseVerified=result.transportCloseVerified;
    if(!result.transportCloseVerified)report.transportCloseErrorCode=result.transportCloseErrorCode;
    return result;
  };
  try{
    need(path.isAbsolute(environment.RUNNER_TEMP)&&await fs.realpath(environment.RUNNER_TEMP)===environment.RUNNER_TEMP,'workspace');
    const original=createStorage({market:'georgia',environment});
    const privacy=async()=>{report.privacyChecks++;return original.assertPrivateBucket();};
    need((await privacy())?.verified===true,'private_bucket');
    let enabled;
    if(assertEnabled)enabled=()=>assertEnabled('autopapa_georgia_open');
    else{
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      enabled=async()=>collectionEnabled(validateCollectionControls(await original.readControls()),'autopapa_georgia_open');
    }
    const state=model.createState({storage:{read:async key=>{
      need(key===model.keys.accepted,'state_read_scope');report.storageReadCalls++;return original.read(key);
    },write:async()=>{throw Error('georgia_gallery_host_continuation_native_state_write_forbidden');}},now:clock});
    // Concurrent members of one capture batch share only an in-flight read.
    // Completed observations are never cached for later requests or PUTs.
    const guard=async()=>{
      if(ownerFailure)throw ownerFailure;
      if(authorityPending)return authorityPending;
      authorityPending=(async()=>{
        need(same(invocation,verifyGeorgiaGalleryHostContinuationInvocation({root,environment})),'source_changed');
        need(same(plan,await readGeorgiaGalleryHostContinuationPlan(root)),'plan_changed');
        need(await enabled()===true,'owner_disabled');
        const accepted=await state.read('accepted');need(accepted.found&&same(accepted.value.current,plan.parent),'accepted_changed');
      })();
      try{return await authorityPending;}catch(error){ownerFailure=error;throw error;}finally{authorityPending=undefined;}
    };
    await guard();
    const storage={market:'georgia',root:scope.root,
      assertPrivateBucket:async()=>{await guard();return privacy();},
      read:async(key,options)=>{
        scope.key(key);need([parentRoot,captureRoot,ownRoot].some(base=>key.startsWith(base+'/')),'storage_read_scope');
        await guard();report.storageReadCalls++;return original.read(key,options);
      },
      write:async(key,bytes,condition,options)=>{
        scope.immutable(key);
        need((key===ownRoot+'/complete.json'||key.startsWith(ownRoot+'/files/GALLERY_SOURCE.ndjson/'))
          &&condition?.ifNoneMatch==='*'&&Object.keys(condition).length===1,'storage_write_scope');
        await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,options);
      }};
    const privateStorage=createPrivateParserGenerationStorage({market:'georgia',owner,storage});
    directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-gallery-host-continuation-'));
    let lastProgressAt=Date.now();
    const progress=async value=>{
      if(typeof value?.phase==='string'&&/^[a-z_]+$/.test(value.phase))report.phase=value.phase;
      const counts=Object.fromEntries(Object.entries(value??{}).filter(([key,value])=>
        ['requests','completed','http200','unavailable','httpUnverified','transportFailed','inheritedRows','total','processed'].includes(key)&&natural(value)));
      await onProgress({phase:report.phase,...counts,sourceRequests:report.sourceRequests,inheritedSourceRequests:report.inheritedSourceRequests,
        totalSourceRequests:report.totalSourceRequests,historicalFxRequests:0});
      lastProgressAt=Date.now();
    };
    report.phase='restore_parent';
    const restored=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:plan.parent.owner,storage}),
      owner:plan.parent.owner,expectedReceiptSha256:plan.parent.receiptSha256,outputDirectory:path.join(directory,'parent'),
      names:GEORGIA_GALLERY_HOST_CONTINUATION_PARENT_FILES,onProgress:progress});
    await guard();
    const parent=await readParent({paths:restored.paths,reference:plan.parent,receipt:restored.receipt});
    need(Array.isArray(parent.offers)&&parent.offers.length===parent.manifest.sourceRows,'parent_rows');
    const targets=parent.offers.filter(row=>row.sourceId==='autopapa_georgia_open').map(checkedGeorgiaGalleryTarget);
    const byUrl=new Map(targets.map(row=>[row.sourceUrl,row])),byId=new Map(targets.map(row=>[row.offerId,row]));
    need(targets.length>0&&byUrl.size===targets.length&&byId.size===targets.length,'census');
    const priorities=new Set(plan.priorityOfferIds),byOffer=new Map(parent.offers.map(row=>[row.id,row]));
    need(priorities.size===plan.priorityOfferIds.length&&plan.priorityOfferIds.every(id=>byId.has(id)),'priority_targets');
    // Only change request order. Every URL still comes from the verified saved
    // identity; all remaining rows retain their original relative order.
    const captureOffers=[...plan.priorityOfferIds.map(id=>byOffer.get(id)),...parent.offers.filter(row=>!priorities.has(row.id))];
    report.parentRows=parent.offers.length;report.census=targets.length;report.nonTargetRows=parent.offers.length-targets.length;
    report.priorityOfferIds=[...plan.priorityOfferIds];
    const captureTargets=captureOffers.filter(row=>row.sourceId==='autopapa_georgia_open').map(checkedGeorgiaGalleryTarget);
    const targetBindingsSha256=hash(JSON.stringify(captureTargets));
    report.phase='restore_origin_capture';
    const prefix=await restorePrefix({capture:plan.capture,parent:plan.parent,targets:captureTargets,
      storage:Object.freeze({read:storage.read,assertPrivateBucket:storage.assertPrivateBucket}),
      outputDirectory:path.join(directory,'origin-capture'),assertAuthority:guard,onProgress:progress});
    need(isVerifiedGeorgiaGalleryCapturePrefix(prefix)&&prefix.prefixRecords===GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS
      &&prefix.inheritedSourceRequests===GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS
      &&prefix.originCapture?.receiptSha256===plan.capture.manifestSha256
      &&prefix.originCapture.prefixRawBytes===plan.capture.rawBytes&&prefix.originCapture.prefixRawSha256===plan.capture.rawJournalSha256
      &&same(prefix.originCapture.receipt.owner,plan.capture.owner)&&same(prefix.originCapture.receipt.parent,plan.parent)
      &&prefix.originCapture.receipt.targetBindingsSha256===targetBindingsSha256,'origin_binding');
    const remainingTargets=captureTargets.slice(prefix.prefixRecords),remainingByUrl=new Map(remainingTargets.map(row=>[row.sourceUrl,row]));
    need(remainingTargets.length>0,'remaining_census');
    const remainingTargetBindingsSha256=hash(JSON.stringify(remainingTargets));
    report.inheritedSourceRequests=prefix.inheritedSourceRequests;report.totalSourceRequests=prefix.inheritedSourceRequests;
    report.inheritedRows=prefix.prefixRecords;report.remainingRows=remainingTargets.length;report.inheritedCapture=structuredClone(plan.capture);
    report.phase='open_pinned_source_transport';await guard();
    transport=await openSsh({root,directory,targets:remainingTargets,privateKey:environment.SSH_PRIVATE_KEY,
      onSessionStarted:()=>{report.hostSessions++;},onSourceRequest:()=>{report.hostSourceRequests++;}});
    await guard();
    const headers=JSON.stringify([...new Headers(AUTOPAPA_HEADERS)].sort()),counts=new Map(),
      sourceDeadline=Date.now()+GEORGIA_GALLERY_HOST_CONTINUATION_SOURCE_BUDGET_MS;
    const withinBudget=()=>Date.now()<sourceDeadline;
    const scopedRequestBatch=async requests=>{
      need(Array.isArray(requests)&&requests.length>0&&requests.length<=4
        &&new Set(requests.map(value=>value?.url)).size===requests.length,'request_batch');
      for(const {url,options}of requests){
        need(typeof url==='string'&&remainingByUrl.has(url)&&options?.method==='GET'&&options.redirect==='error'
          &&options.credentials==='omit'&&options.body===undefined
          &&JSON.stringify([...new Headers(options.headers)].sort())===headers,'request_scope');
        options.signal?.throwIfAborted();
      }
      need(withinBudget(),'source_deadline');await guard();
      need(withinBudget(),'source_deadline');need(transport.operational===true,'transport_unavailable');
      for(const {url,options}of requests){options.signal?.throwIfAborted();need((counts.get(url)??0)<5,'request_count');}
      // No await between this boundary and the whole finite fanout: a pool
      // that stopped during the guard cannot create synthetic failed rows.
      const pending=requests.map(({url,options})=>{
        counts.set(url,(counts.get(url)??0)+1);report.sourceRequests++;report.currentSourceRequests=report.sourceRequests;
        report.totalSourceRequests=report.inheritedSourceRequests+report.sourceRequests;
        try{return Promise.resolve(transport.request(url,options));}catch(error){return Promise.reject(error);}
      });
      if(Date.now()-lastProgressAt>=30000){
        const observation=progress({phase:'georgia_gallery_capture',requests:report.sourceRequests,total:targets.length});
        // The progress callback has no authority over already-issued GETs.
        // Observe its completion without placing an await inside fanout.
        observation.catch(()=>{});
      }
      return pending;
    };
    const saveManifest=async({gallerySourceFile,complete,coverage,errorCode=null})=>{
      await guard();need((await privacy())?.verified===true,'final_privacy');
      need(report.hostSessions===4&&report.hostSourceRequests===report.sourceRequests,'transport_counts');
      need(transportClose?.workersSettled===true&&(!complete||transportClose.transportCloseVerified),'transport_completion');
      const file=journalDescriptor(gallerySourceFile,ownRoot);
      const manifest={version:1,kind:'georgia-private-gallery-capture-v1',market:'georgia',scope:plan.scope,owner,parent:plan.parent,
        targetBindingsSha256,remainingTargetBindingsSha256,outcomePolicy:GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,
        originCapture:prefix.originCapture,inheritedSourceRequests:report.inheritedSourceRequests,
        totalSourceRequests:report.totalSourceRequests,priorityOfferIds:[...plan.priorityOfferIds],parentRows:report.parentRows,census:report.census,nonTargetRows:report.nonTargetRows,
        sourceTransport:'pinned_reg_host',hostSessions:report.hostSessions,hostSourceRequests:report.hostSourceRequests,
        transportCloseVerified:transportClose.transportCloseVerified,
        ...(transportClose.transportCloseVerified?{}:{transportCloseErrorCode:transportClose.transportCloseErrorCode}),
        completed:complete,captureComplete:complete,fullCensus:complete,galleryCoverageComplete:complete&&coverage.verifiedGalleryRows===targets.length,
        sourceRequests:report.sourceRequests,currentSourceRequests:report.sourceRequests,historicalFxRequests:0,officialFxRequests:0,coverage,files:[file],
        observedAt:clock(),published:false,publicationAuthority:false,liveCatalogWrites:0,pricingCalculations:0,
        generationWrites:0,marketStateWrites:0,hostCatalogRequests:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,
        ...(errorCode===null?{}:{errorCode})};
      const bytes=Buffer.from(JSON.stringify(manifest));need(bytes.length<=8*1024**2,'manifest_size');
      const result=await createAndVerifyParserImmutable({market:'georgia',key:ownRoot+'/complete.json',bytes,assertAuthority:guard,
        storage:{read:async(key,options)=>{try{return (await privateStorage.getBinary(key,options)).data;}
          catch(error){if(error.message==='parser_private_read_missing')return null;throw error;}},
        create:(key,body,condition,options)=>privateStorage.putBinary(key,body,'application/json',condition,options)}});
      need(Buffer.isBuffer(result.data)&&result.data.equals(bytes),'manifest_readback');
      await guard();need((await privacy())?.verified===true,'completion_privacy');
      report.privateCapture={owner,manifestSha256:hash(bytes),manifestBytes:bytes.length,completed:complete,
        rawJournalSha256:file.sha256,rawBytes:file.bytes,storedBytes:file.parts.reduce((sum,part)=>sum+part.bytes,0),parts:file.parts.length,
        durableReadbackVerified:true};
      report.coverage=coverage;report.captureComplete=complete;report.fullCensus=complete;report.galleryCoverageComplete=manifest.galleryCoverageComplete;
    };
    report.phase='capture_galleries';let captured;
    try{
      captured=await capture({offers:captureOffers,directory,storage:privateStorage,assertAuthority:guard,
        request:()=>{throw Error('georgia_gallery_host_continuation_native_single_request_forbidden');},
        requestBatch:scopedRequestBatch,canContinueCapture:withinBudget,now:clock,onProgress:progress,outcomePolicy:GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,
        inheritedPrefix:prefix,transportIsOperational:()=>transport.operational===true});
    }catch(error){
      const proof=georgiaGalleryCaptureFailure(error);
      if(proof){
        need(proof.kind==='georgia-incomplete-gallery-capture-v1'&&proof.completed===false&&proof.census===targets.length
          &&proof.historicalFxRequests===0&&proof.sourceRequests===report.sourceRequests
          &&proof.prefixRecords===prefix.prefixRecords&&proof.inheritedSourceRequests===report.inheritedSourceRequests
          &&proof.totalSourceRequests===report.totalSourceRequests&&proof.outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
          &&natural(proof.attemptedRows)&&natural(proof.unattemptedRows)
          &&proof.attemptedRows+proof.unattemptedRows===targets.length,'partial_result');
        report.phase='close_source_transport';await closeTransport();await guard();report.phase='save_incomplete_capture';
        await saveManifest({gallerySourceFile:proof.gallerySourceFile,complete:false,errorCode:safe(error),coverage:{
          attemptedRows:proof.attemptedRows,unattemptedRows:proof.unattemptedRows,refusedRows:proof.refusedRows,
          challengeRows:proof.challengeRows,httpStatuses:proof.httpStatuses,http200Rows:proof.httpStatuses[200]??0,
          unavailableRows:proof.progress.unavailable,httpFailureRows:Object.entries(proof.httpStatuses).filter(([status])=>![200,404,410].includes(Number(status))).reduce((sum,[_status,count])=>sum+count,0),
          transportFailureRows:proof.progress.transportFailed,verifiedGalleryRows:null,verifiedImages:null,unverifiedGalleryRows:null}});
      }
      throw error;
    }
    report.phase='close_source_transport';await closeTransport();await guard();
    need(captured?.census===targets.length&&captured.sourceRequests===report.sourceRequests&&captured.historicalFxRequests===0
      &&captured.historicalFx===null&&captured.progress?.completed===targets.length&&counts.size===remainingTargets.length
      &&captured.prefixRecords===prefix.prefixRecords&&captured.inheritedSourceRequests===report.inheritedSourceRequests
      &&captured.totalSourceRequests===report.totalSourceRequests&&captured.outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
      &&report.hostSourceRequests===report.sourceRequests&&report.hostSessions===4,'capture_result');
    const seen=new Set(),httpStatuses={},coverage={attemptedRows:targets.length,unattemptedRows:0,refusedRows:0,challengeRows:0,
      httpStatuses,http200Rows:0,unavailableRows:0,httpFailureRows:0,transportFailureRows:0,verifiedGalleryRows:0,verifiedImages:0,unverifiedGalleryRows:0};
    report.phase='verify_galleries';
    for await(const row of verifiedGeorgiaGalleryRecords(captured.gallerySourceFile,{outcomePolicy:GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY})){
      const target=byId.get(row.offerId);
      need(target&&!seen.has(row.offerId)&&row.sourceOfferId===target.sourceOfferId&&row.sourceUrl===target.sourceUrl,'record_identity');
      seen.add(row.offerId);
      if(Number.isInteger(row.httpStatus))httpStatuses[row.httpStatus]=(httpStatuses[row.httpStatus]??0)+1;
      if(row.httpStatus===200)coverage.http200Rows++;
      else if([404,410].includes(row.httpStatus))coverage.unavailableRows++;
      else if(row.errorCode==='gallery_transport_failed')coverage.transportFailureRows++;
      else coverage.httpFailureRows++;
      if(row.gallery){
        need(isVerifiedAutoPapaGallery(row.gallery)&&row.gallery.galleryComplete===true&&row.errorCode===null,'gallery_authority');
        coverage.verifiedGalleryRows++;coverage.verifiedImages+=row.gallery.images.length;
      }else if(row.httpStatus===200)coverage.unverifiedGalleryRows++;
      if(seen.size%100===0){await guard();await progress({phase:'verify_galleries',processed:seen.size,total:targets.length});}
    }
    need(seen.size===targets.length&&coverage.verifiedGalleryRows+coverage.unverifiedGalleryRows+coverage.unavailableRows+coverage.httpFailureRows+coverage.transportFailureRows===targets.length,'record_census');
    const complete=transportClose.transportCloseVerified;
    report.phase='save_capture_manifest';await saveManifest({gallerySourceFile:captured.gallerySourceFile,complete,coverage,
      errorCode:complete?null:transportClose.transportCloseErrorCode});
    Object.assign(report,{passed:complete,completed:complete,status:complete?'captured':'failed',phase:'complete',
      ...(complete?{}:{errorCode:transportClose.transportCloseErrorCode})});
  }catch(error){
    report.status='failed';report.errorCode=safe(error);
    try{
      const descriptor=error&&typeof error==='object'&&!types.isProxy(error)?Object.getOwnPropertyDescriptor(error,'storageDiagnostic'):undefined;
      const diagnostic=descriptor&&Object.hasOwn(descriptor,'value')&&!types.isProxy(descriptor.value)
        ?safeParserStorageDiagnostic(descriptor.value):null;
      if(diagnostic)report.storageDiagnostic=diagnostic;
    }catch{}
   }finally{
    try{await closeTransport();}catch(error){
      report.passed=false;report.completed=false;report.status='failed';report.transportCloseVerified=false;
      report.transportCloseErrorCode=safe(error);report.errorCode??=report.transportCloseErrorCode;
    }
    if(directory)await fs.rm(directory,{recursive:true,force:true});
  }
  report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--capture'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify'){
    const invocation=verifyGeorgiaGalleryHostContinuationInvocation(),plan=await readGeorgiaGalleryHostContinuationPlan();
    process.stdout.write(JSON.stringify({verified:true,invocation,parentGenerationId:plan.parent.generationId})+'\n');
  }else{
    const report=await runGeorgiaGalleryHostContinuation({onProgress:value=>process.stdout.write(JSON.stringify(value)+'\n')});
    const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
    await fs.writeFile(GEORGIA_GALLERY_HOST_CONTINUATION_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GEORGIA_GALLERY_HOST_CONTINUATION_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_GALLERY_HOST_CONTINUATION_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
  }
}
