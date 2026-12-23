import {conflictFields,conflictPolicy} from './georgia-conflict-price.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {safeParserStorageDiagnostic} from './parser-market-immutable-write.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration,savePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {openVerifiedGeorgiaSavedFields} from './georgia-saved-fields.mjs';
import {buildGeorgiaFieldGeneration,georgiaFieldGenerationProof} from './georgia-field-generation.mjs';
import {createGeorgiaFieldSourceRecovery} from './georgia-field-source-read.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_FIELD_PLAN='.github/operations/catalog-next/georgia-field-plan.json';
export const GEORGIA_FIELD_MARKER='.github/market-runs/catalog-next-georgia-fields.json';
export const GEORGIA_FIELD_OPERATION='prepare-georgia-saved-fields-v1';
export const GEORGIA_FIELD_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-fields.yml@refs/heads/main';
export const GEORGIA_FIELD_REPORT='catalog-next-georgia-field-report.json';
export const GEORGIA_FIELD_PARENT_FILES=Object.freeze(['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json',
 'GENERATION.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json',
 'details.sqlite','query.sqlite','PRESENTATION.json','GALLERY_SOURCE.ndjson']);
export const GEORGIA_FIELD_ACCEPTED_PARENT_FILES=Object.freeze([...GEORGIA_FIELD_PARENT_FILES,'RETAINED_GALLERY_SOURCE.ndjson']);
const need=(value,code)=>{if(!value)throw Error('georgia_field_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const same=(a,b)=>model.digest(a)===model.digest(b),object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const SHA=/^[a-f0-9]{64}$/;
const fieldNames=['mileageKm','bodyType','transmission','drive','powerHp'];
const fieldStatuses=['exact','missing','ambiguous','conflict'];
const keys=(value,names)=>object(value)&&same(Object.keys(value).sort(),[...names].sort());
const exactOrMissing=(fact,value)=>fact?.status==='missing'
 ?fact.value===null&&fact.witness===null
 :fact?.status==='exact'&&fact.value===value&&object(fact.witness);
function checkedAppliedDecision(decision,code,row,evidence){
 if(evidence.policy===conflictPolicy&&Array.isArray(row.conflictParameters)&&row.conflictParameters.length===2
   &&['retained_preview_conflict','retained_existing_conflict','retained_index_conflict','source_conflict'].includes(decision?.outcome))
  return 'seller_only';

 need(object(decision)&&['filled','already_equal'].includes(decision.outcome)
  &&['fullChanged','projectionChanged','indexChanged'].every(key=>typeof decision[key]==='boolean')
  &&(decision.outcome==='filled'
   ?decision.fullChanged||decision.projectionChanged||decision.indexChanged
   :!decision.fullChanged&&!decision.projectionChanged&&!decision.indexChanged),code);
 return decision.outcome;
}
const safe=error=>/^(?:georgia_|parser_|readonly_invocation_)[a-z0-9_:-]{1,150}$/.test(error?.message??'')?error.message:'georgia_field_native_failed';
const model=parserMarketStateModel('georgia');
const freeze=value=>{if(object(value)||Array.isArray(value)){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
export const GEORGIA_FIELD_SOURCE_ROWS=14183;
export const GEORGIA_FIELD_ROWS=14147;
export const GEORGIA_FIELD_REQUIRED_DRIVE=freeze({sourceId:'autopapa_georgia_open',sourceOfferId:'900410',
 offerId:hash('autopapa_georgia_open:900410').slice(0,24),value:'awd'});
export const GEORGIA_FIELD_REQUIRED_MAZDA=freeze({sourceId:'autopapa_georgia_open',sourceOfferId:'951653',
 offerId:hash('autopapa_georgia_open:951653').slice(0,24),drive:'awd',powerHp:156});
export const GEORGIA_FIELD_PARENT=freeze({"generationId":"gen_georgia_50884504705_1","manifestSha256":"0b951cc815040151cbde0e553f77cccfa410cde3f7f1b00cde55abac314b72d1","sourceObservedAt":"2026-12-21T23:53:11.760Z","pricingAsOf":"2026-12-22T00:17:32.368Z","sourceRoot":"catalog/market-rebuild/v1/georgia/runs/50884504705/1/source/","receiptSha256":"08298d5d70db568f7cb34e9ace03e805298267acafc3e25c7f3f3144e12f696b","runtimeSha":"1d5bb7455c162a65bf06e1b20f392122badfad66","sourceReceiptSha256":"1d0edd50a5c66e6b3fddb8fde333ffb6ceb5b4a96384a39f07adf54e41070adc","owner":{"runId":"50884504705","attempt":"1","revision":"b97159c7eb674bf7c04f5e0dc3da0251cf8dcb26"}});

export function checkedGeorgiaFieldRequiredDrive(evidence){
 const records=evidence?.records;need(Array.isArray(records),'required_drive_records');
 const matches=records.filter(row=>row?.record?.sourceId===GEORGIA_FIELD_REQUIRED_DRIVE.sourceId
  &&row.record.sourceOfferId===GEORGIA_FIELD_REQUIRED_DRIVE.sourceOfferId&&row.record.id===GEORGIA_FIELD_REQUIRED_DRIVE.offerId);
 need(matches.length===1,'required_drive_census');const row=matches[0],fact=row.record.fields?.drive,detail=row.detailDrive,decision=row.decisions?.drive;
 need(exactOrMissing(fact,GEORGIA_FIELD_REQUIRED_DRIVE.value),'required_drive_fact');
 need(detail?.version===1&&detail.kind==='georgia-autopapa-saved-drive-v1'
  &&detail.offerId===GEORGIA_FIELD_REQUIRED_DRIVE.offerId
  &&detail.sourceOfferId===GEORGIA_FIELD_REQUIRED_DRIVE.sourceOfferId,'required_drive_detail_identity');
 need(detail.value===GEORGIA_FIELD_REQUIRED_DRIVE.value&&detail.source==='autopapa_detail_spec_v1','required_drive_detail_value');
 need(/^[a-f0-9]{64}$/.test(detail.journalLineSha256??'')&&/^[a-f0-9]{64}$/.test(detail.body?.sha256??'')
  &&natural(detail.body?.bytes)&&detail.body.bytes>0,'required_drive_detail_body');
 const outcome=checkedAppliedDecision(decision,'required_drive_decision',row,evidence);
 return freeze({sourceOfferId:row.record.sourceOfferId,offerId:row.record.id,value:detail.value,outcome,
  savedBodySha256:detail.body.sha256,journalLineSha256:detail.journalLineSha256});
}
export function checkedGeorgiaFieldRequiredMazda(evidence){
 const records=evidence?.records;need(Array.isArray(records),'required_mazda_records');
 const matches=records.filter(row=>row?.record?.sourceId===GEORGIA_FIELD_REQUIRED_MAZDA.sourceId
  &&row.record.sourceOfferId===GEORGIA_FIELD_REQUIRED_MAZDA.sourceOfferId&&row.record.id===GEORGIA_FIELD_REQUIRED_MAZDA.offerId);
 need(matches.length===1,'required_mazda_census');const row=matches[0],drive=row.detailDrive,power=row.detailPowerHp;
 const driveFact=row.record.fields?.drive,powerFact=row.record.fields?.powerHp,driveDecision=row.decisions?.drive,powerDecision=row.decisions?.powerHp;
 // Report only bounded classifications, never supplier payloads or raw values.
 const classify=(fact,detail,decision,kind,value)=>{
  const input=exactOrMissing(fact,value)?'ok':'mismatch';
  const proof=!detail?'absent':detail.kind!==kind?'kind':detail.value!==value?'value'
   :detail.source!=='autopapa_detail_spec_v1'?'source'
   :!SHA.test(detail.journalLineSha256??'')||!SHA.test(detail.body?.sha256??'')||!natural(detail.body?.bytes)||detail.body.bytes===0?'integrity':'ok';
  const outcome=['filled','already_equal','retained_preview_conflict','retained_existing_conflict','retained_index_conflict',
   'source_missing','source_ambiguous','source_conflict'].includes(decision?.outcome)?decision.outcome:'other';
  return {valid:input==='ok'&&proof==='ok',label:[input,proof,outcome].join('_')};
 };
 const d=classify(driveFact,drive,driveDecision,'georgia-autopapa-saved-drive-v1',GEORGIA_FIELD_REQUIRED_MAZDA.drive);
 const h=classify(powerFact,power,powerDecision,'georgia-autopapa-saved-power-hp-v1',GEORGIA_FIELD_REQUIRED_MAZDA.powerHp);
 const code='required_mazda_drive_'+d.label+'_hp_'+h.label;
 need(d.valid&&h.valid,code);
 const driveOutcome=checkedAppliedDecision(driveDecision,code,row,evidence),
  powerOutcome=checkedAppliedDecision(powerDecision,code,row,evidence);
 return freeze({sourceOfferId:row.record.sourceOfferId,offerId:row.record.id,drive:drive.value,powerHp:power.value,
  driveOutcome,powerOutcome,savedBodySha256:power.body.sha256,
  journalLineSha256:power.journalLineSha256});
}

export function validateGeorgiaFieldPlan(value){
 need(object(value)&&Object.keys(value).sort().join(',')==='kind,market,parent,version'&&value.version===1
  &&value.kind==='georgia-saved-field-plan-v1'&&value.market==='georgia','plan');
 model.validateReference(value.parent);need(same(value.parent,GEORGIA_FIELD_PARENT),'parent_reference');
 return freeze(structuredClone(value));
}
export async function readGeorgiaFieldPlan(root=ROOT){
 const filename=path.join(root,GEORGIA_FIELD_PLAN),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'plan_file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(before.dev===after.dev&&before.ino===after.ino&&before.size===after.size&&before.mtimeMs===after.mtimeMs
  &&before.ctimeMs===after.ctimeMs&&bytes.length===before.size,'plan_changed');
 return validateGeorgiaFieldPlan(JSON.parse(bytes));
}
export function verifyGeorgiaFieldInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_FIELD_WORKFLOW&&environment.GITHUB_JOB==='prepare'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_FIELD_MARKER,operation:GEORGIA_FIELD_OPERATION});
}
export async function readGeorgiaFieldParent({restored,reference}){
 const receipt=restored?.receipt;
 need(object(receipt)&&digest(receipt)===reference.receiptSha256&&same(receipt.owner,reference.owner)
  &&receipt.kind==='georgia-private-generation-v1'&&receipt.market==='georgia'&&receipt.published===false
  &&receipt.liveCatalogWrites===0&&receipt.deletions===0
  &&same(receipt.files.map(row=>row.name).sort(),[...GEORGIA_FIELD_ACCEPTED_PARENT_FILES].sort())
  &&receipt.binding?.generationId===reference.generationId&&receipt.binding.generationManifestSha256===reference.manifestSha256
  &&receipt.binding.runtimeSha===reference.runtimeSha,'parent_receipt');
 const manifestBytes=await fs.readFile(restored.paths['GENERATION.json']),sourceBytes=await fs.readFile(restored.paths['SOURCE.json']);
 need(hash(manifestBytes)===reference.manifestSha256&&hash(sourceBytes)===receipt.binding.sourceDescriptorSha256,'parent_checksums');
 const manifest=JSON.parse(manifestBytes),source=georgiaProviderPreservingDescriptor(JSON.parse(sourceBytes));
 need(manifest.kind==='georgia-local-generation-v1'&&manifest.market==='georgia'&&manifest.minimumYear===2015
  &&manifest.generationId===reference.generationId&&manifest.sourceRows===GEORGIA_FIELD_SOURCE_ROWS&&manifest.rows===GEORGIA_FIELD_ROWS
  &&manifest.sourceObservedAt===reference.sourceObservedAt&&manifest.pricingAsOf===reference.pricingAsOf
  &&manifest.pricingRuntimeSha===reference.runtimeSha&&same(manifest.source,source)
  &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
  &&source.sourceCount===manifest.sourceRows&&source.sourceObservedAt===reference.sourceObservedAt
  &&manifest.files.source.sha256===hash(sourceBytes)&&manifest.files.source.bytes===sourceBytes.length
  &&manifest.fieldEnrichment===undefined&&object(manifest.presentationEnrichment),'parent_manifest');
 return {manifest,source};
}

/** Immutable preparation from the accepted saved source. This entry has no
 * supplier/FX request, host, activation, state writer or deletion capability.
 * Every candidate PUT is create-only and rechecks the exact accepted parent.
 * The independent install marker is the only path that may later publish it. */
export async function runGeorgiaFieldPreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,readParent=readGeorgiaFieldParent,
 openFields=openVerifiedGeorgiaSavedFields,build=buildGeorgiaFieldGeneration,resultProof=georgiaFieldGenerationProof,
 save=savePrivateParserGeneration,onProgress=async()=>{}}={}){
 const invocation=verifyGeorgiaFieldInvocation({root,environment}),plan=await readGeorgiaFieldPlan(root),parent=plan.parent;
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const scope=parserMarketScope('georgia'),ownRoot=scope.generationRoot(owner),parentRoot=scope.generationRoot(parent.owner);
 need(owner.runId!==parent.owner.runId,'owner_scope');
 const report={version:1,kind:'georgia-native-private-field-preparation-v1',market:'georgia',invocation,owner,parent,
  passed:false,completed:false,status:'starting',phase:'owner_controls',sourceRequests:0,officialFxRequests:0,
  pricingCalculations:0,storageReadCalls:0,storageWriteCalls:0,privacyChecks:0,marketStateWrites:0,hostRequests:0,
  sourceReadRetries:0,sourceReadsRecovered:0,
  deletions:0,published:false,activated:false,runtimeChanged:false,power160Changed:false};
 let ownerFailure,directory,sourceRecovery;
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
  const state=model.createState({storage:{read:async key=>{need(key===model.keys.accepted,'state_read_scope');
   report.storageReadCalls++;return original.read(key);},
   write:async()=>{throw Error('georgia_field_native_state_write_forbidden');}},now:clock});
  const guard=async()=>{
   if(ownerFailure)throw ownerFailure;
   try{
    need(same(invocation,verifyGeorgiaFieldInvocation({root,environment})),'source_changed');
    need(same(plan,await readGeorgiaFieldPlan(root)),'plan_changed');
    need(await enabled()!==false,'owner_disabled');
    const accepted=await state.read('accepted');need(accepted.found&&same(accepted.value.current,parent),'accepted_changed');
   }catch(error){ownerFailure=error;throw error;}
  };
  await guard();
  const allowedSourceRoots=new Set([parent.sourceRoot]);
  const storage={market:'georgia',root:scope.root,assertPrivateBucket:privacy,
   read:async(key,options)=>{
    scope.key(key);need([parentRoot,ownRoot].some(base=>key.startsWith(base+'/'))
     ||[...allowedSourceRoots].some(base=>key.startsWith(base)),'storage_read_scope');
    report.storageReadCalls++;return original.read(key,options);
   },
   write:async(key,bytes,condition,options)=>{
    scope.immutable(key);need(key.startsWith(ownRoot+'/')&&condition?.ifNoneMatch==='*'
     &&Object.keys(condition).length===1,'storage_write_scope');
    await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,options);
   }};
  directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-fields-'));
  const progress=async value=>{
   if(typeof value?.phase==='string'&&/^[a-z_]{1,100}$/.test(value.phase))report.phase=value.phase;
   await onProgress({phase:report.phase,storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls,
    ...Object.fromEntries(['sourceRows','rows','processedRows','changedRows','sequence','pageNumber','parts','totalParts']
     .filter(key=>natural(value?.[key])).map(key=>[key,value[key]])),sourceRequests:0,officialFxRequests:0});
  };
  report.phase='restore_parent';
  const restored=await restore({market:'georgia',owner:parent.owner,expectedReceiptSha256:parent.receiptSha256,
   storage:createPrivateParserGenerationStorage({market:'georgia',owner:parent.owner,storage}),
   outputDirectory:path.join(directory,'parent'),names:GEORGIA_FIELD_ACCEPTED_PARENT_FILES,onProgress:progress});
  await guard();const checked=await readParent({restored,reference:parent}),source=checked.source;
  need(source.market==='georgia'&&source.sourceCount===GEORGIA_FIELD_SOURCE_ROWS&&source.sourceRoot===parent.sourceRoot
   &&source.sourceCollectionSha===parent.sourceReceiptSha256&&source.providerReferences.length===1,'source_scope');
  const provider=source.providerReferences[0];need(provider.sourceId==='autopapa_georgia_open'
   &&provider.sourceRoot.startsWith(scope.root+'runs/')&&provider.sourceRoot.endsWith('/source/providers/autopapa_georgia_open/'),'provider_scope');
  allowedSourceRoots.add(provider.sourceRoot);
  sourceRecovery=createGeorgiaFieldSourceRecovery({sourceRoots:[source.sourceRoot,provider.sourceRoot],
   read:(key,options)=>storage.read(key,options),assertAuthority:guard,onProgress:async value=>{
    Object.assign(report,sourceRecovery.getCounters());
    await onProgress({phase:value.phase,readAttempt:value.readAttempt,...sourceRecovery.getCounters(),
     storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls,sourceRequests:0,officialFxRequests:0});
   }});
  const sourceReader=sourceRoot=>Object.freeze({root:sourceRoot,assertPrivateBucket:privacy,
   read:async key=>{need(typeof key==='string'&&key.startsWith(sourceRoot),'source_read_scope');
    const result=await sourceRecovery.read(key);return result.found?result.data:null;}});
  report.phase='replay_saved_source';
  const fields=await openFields({source,storage:sourceReader(source.sourceRoot),
   openProviderStorage:async ref=>{need(same(ref,provider),'provider_reference');return sourceReader(ref.sourceRoot);},
   assertAuthority:guard,onProgress:progress});
  report.phase='build_field_derivative';
  const generation=await build({parentDirectory:path.join(directory,'parent'),parentReceipt:restored.receipt,
   expectedParentReference:parent,generationId:'gen_georgia_'+owner.runId+'_'+owner.attempt,
   outputDirectory:path.join(directory,'generation'),fieldRecords:fields.records,isolateConflicts:true,assertAuthority:guard,onProgress:progress});
  const proof=resultProof(generation),completion=fields.getCompletion(),manifest=generation.manifest,enrichment=manifest?.fieldEnrichment;
  need(proof?.version===1&&proof.kind==='georgia-field-generation-proof-v1'
   &&proof.generationId===generation.manifest.generationId&&proof.directory===path.join(directory,'generation')
   &&proof.manifestSha256===generation.manifestSha256&&proof.fieldEvidenceSha256===manifest.files.fieldEnrichment.sha256
   &&same(proof.parent,parent)&&completion!==null&&completion!==undefined,'complete_proof');
  need(keys(completion,['version','kind','replayComplete','sourceRows','rows','retainedRows','sourceCollectionSha256',
    'providerCollectionSha256','recordsSha256','fields','publicationAuthority'])
   &&completion.version===1&&completion.kind==='georgia-saved-fields-completion-v1'&&completion.replayComplete===true
   &&completion.sourceRows===source.sourceCount&&completion.rows===GEORGIA_FIELD_SOURCE_ROWS&&completion.retainedRows===0
   &&completion.sourceRows===completion.rows+completion.retainedRows
   &&completion.sourceCollectionSha256===source.sourceCollectionSha
   &&completion.providerCollectionSha256===provider.collectionSha256
   &&/^[a-f0-9]{64}$/.test(completion.recordsSha256??'')&&completion.publicationAuthority===false
   &&keys(completion.fields,fieldNames),'replay_completion');
  const coverage=generation.fieldEvidence?.coverage,evidenceSource=generation.fieldEvidence?.source;
  need(coverage?.eligibleRows===completion.rows&&coverage.verifiedRows===completion.rows
   &&natural(coverage.changedRows)&&natural(coverage.unchangedRows)
   &&coverage.changedRows+coverage.unchangedRows===completion.rows&&keys(coverage.fields,fieldNames)
   &&evidenceSource?.sourceDescriptorSha256===restored.receipt.binding.sourceDescriptorSha256
   &&evidenceSource.sourceCollectionSha256===completion.sourceCollectionSha256
   &&evidenceSource.providerCollectionSha256===completion.providerCollectionSha256
   &&evidenceSource.sourceObservedAt===parent.sourceObservedAt,'replay_coverage');
  for(const field of fieldNames){const counts=completion.fields[field],savedCounts=coverage.fields[field];
   need(keys(counts,fieldStatuses)&&fieldStatuses.every(status=>natural(counts[status]))
    &&fieldStatuses.reduce((sum,status)=>sum+counts[status],0)===completion.rows
    &&object(savedCounts)&&fieldStatuses.every(status=>savedCounts[status]===counts[status]),'replay_field_counts');
  }
  const requiredDrive=checkedGeorgiaFieldRequiredDrive(generation.fieldEvidence),
   requiredMazda=checkedGeorgiaFieldRequiredMazda(generation.fieldEvidence);
  need(manifest.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt&&manifest.rows===GEORGIA_FIELD_ROWS&&manifest.sourceRows===GEORGIA_FIELD_SOURCE_ROWS
   &&manifest.sourceObservedAt===parent.sourceObservedAt&&manifest.pricingAsOf===parent.pricingAsOf
   &&manifest.pricingRuntimeSha===parent.runtimeSha&&same(manifest.source,source)
   &&enrichment?.version===1&&enrichment.kind==='georgia-saved-field-derivative-v1'
   &&same(enrichment.parent,{generationId:parent.generationId,manifestSha256:parent.manifestSha256,receiptSha256:parent.receiptSha256})
   &&[conflictPolicy,'fill_missing_preserve_existing_v1'].includes(enrichment.policy)
   &&['monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved','galleriesPreserved','pricingInputsPreserved']
     .every(key=>enrichment[key]===!(enrichment.policy===conflictPolicy&&['monetaryFieldsPreserved','cityLedgersPreserved'].includes(key)))
   &&same(Object.keys(generation.files).sort(),[...GEORGIA_FIELD_ACCEPTED_PARENT_FILES,'FIELD_ENRICHMENT.json'].sort()),'derivative_result');
  await guard();report.phase='save_derivative';
  const saved=await save({market:'georgia',owner,storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage}),
   files:generation.files,binding:{market:'georgia',generationId:manifest.generationId,runtimeSha:parent.runtimeSha,
    sourceDescriptorSha256:restored.receipt.binding.sourceDescriptorSha256,generationManifestSha256:generation.manifestSha256},
   assertAuthority:guard,onProgress:progress});
  need(saved.receipt?.published===false&&saved.receipt.liveCatalogWrites===0&&saved.receipt.deletions===0
   &&same(saved.receipt.owner,owner)&&digest(saved.receipt)===saved.receiptSha256
   &&same(saved.receipt.files.map(file=>file.name).sort(),[...GEORGIA_FIELD_ACCEPTED_PARENT_FILES,'FIELD_ENRICHMENT.json'].sort()),'private_result');
  await guard();need((await privacy())?.verified===true,'final_privacy');
  const reference={...parent,generationId:manifest.generationId,manifestSha256:generation.manifestSha256,
   receiptSha256:saved.receiptSha256,owner};model.validateReference(reference);
  Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',reference,
   sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,
   manualReviewRows:enrichment.policy===conflictPolicy?generation.fieldEvidence.records.filter(row=>conflictFields(row.decisions).length).length:0,
   fieldEnrichment:enrichment,fieldCoverage:structuredClone(generation.fieldEvidence.coverage),requiredDrive,requiredMazda,
   privateFiles:saved.receipt.files.length,
   privateParts:saved.receipt.files.reduce((sum,file)=>sum+file.parts.length,0),
   privateRawBytes:saved.receipt.totalBytes,privateStoredBytes:saved.receipt.storedBytes});
 }catch(error){
  report.status='failed';report.errorCode=safe(error);
  // Preserve only the existing bounded transport schema. Observing an error
  // must not evaluate arbitrary diagnostic accessors or change its outcome.
  try{
   const descriptor=error&&typeof error==='object'&&!types.isProxy(error)
    ?Object.getOwnPropertyDescriptor(error,'storageDiagnostic'):undefined;
   const storageDiagnostic=descriptor&&Object.hasOwn(descriptor,'value')&&!types.isProxy(descriptor.value)
    ?safeParserStorageDiagnostic(descriptor.value):null;
   if(storageDiagnostic)report.storageDiagnostic=storageDiagnostic;
  }catch{}
 }
 finally{if(sourceRecovery)Object.assign(report,sourceRecovery.getCounters());if(directory)await fs.rm(directory,{recursive:true,force:true});}
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--prepare'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify'){
  const invocation=verifyGeorgiaFieldInvocation(),plan=await readGeorgiaFieldPlan();
  process.stdout.write(JSON.stringify({verified:true,invocation,parent:plan.parent})+'\n');
 }else{
  const report=await runGeorgiaFieldPreparation({onProgress:value=>process.stdout.write(JSON.stringify(value)+'\n')});
  const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
  await fs.writeFile(GEORGIA_FIELD_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_FIELD_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_FIELD_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
