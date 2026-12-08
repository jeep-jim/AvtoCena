import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration,savePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {GEORGIA_GALLERY_V2_SELECTION_SHA256,checkedGeorgiaGalleryV2ReplayPlan} from './inspect-georgia-gallery-v2-replay.mjs';
import {GEORGIA_FIELD_PARENT_FILES} from './georgia-field-entry.mjs';


const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_GALLERY_REPAIR_PREPARATION_PLAN='.github/operations/catalog-next/georgia-gallery-repair-preparation-plan.json';
export const GEORGIA_GALLERY_REPAIR_PREPARATION_MARKER='.github/market-runs/catalog-next-georgia-gallery-repair-preparation.json';
export const GEORGIA_GALLERY_REPAIR_PREPARATION_OPERATION='prepare-georgia-saved-gallery-repair-v2';
export const GEORGIA_GALLERY_REPAIR_PREPARATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-gallery-repair-preparation.yml@refs/heads/main';
export const GEORGIA_GALLERY_REPAIR_PREPARATION_REPORT='catalog-next-georgia-gallery-repair-preparation-report.json';
export const GEORGIA_GALLERY_REPAIR_PREPARATION_PARENT_FILES=Object.freeze([...GEORGIA_FIELD_PARENT_FILES,'FIELD_ENRICHMENT.json',
 'GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson']);
export const GEORGIA_GALLERY_REPAIR_PREPARATION_FILES=GEORGIA_GALLERY_REPAIR_PREPARATION_PARENT_FILES;
const model=parserMarketStateModel('georgia');
const need=(ok,code)=>{if(!ok)throw Error('georgia_gallery_repair_preparation_native_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,names)=>object(value)&&Object.keys(value).length===names.length&&names.every(name=>Object.hasOwn(value,name));
const same=(a,b)=>model.digest(a)===model.digest(b),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value)),natural=value=>Number.isSafeInteger(value)&&value>=0;
const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};
const safe=error=>/^(?:georgia_|parser_|readonly_invocation_)[a-z0-9_:-]{1,150}$/.test(error?.message??'')
 ?error.message:'georgia_gallery_repair_preparation_native_failed';

export const GEORGIA_GALLERY_REPAIR_PARENT=freeze({"generationId":"gen_georgia_48010990342_1","manifestSha256":"88666e2e2bbeaa37a0468e907d291f0fc6e34e17d93136809459d60c61d67171","sourceObservedAt":"2026-12-06T10:42:25.698Z","pricingAsOf":"2026-12-06T11:22:14.100Z","sourceRoot":"catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/","receiptSha256":"16c812470afed747041867124f55195afee38a792228b710f4c8cc2a0eceee32","runtimeSha":"1d5bb7455c162a65bf06e1b20f392122badfad66","sourceReceiptSha256":"529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a","owner":{"runId":"48010990342","attempt":"1","revision":"57ccc2d505d9423cff6b5e3b68da866279ff119b"}});

export function validateGeorgiaGalleryRepairPreparationPlan(value){
 need(exact(value,['version','kind','market','parent','selectionPlan','selectionPlanSha256'])&&value.version===2
  &&value.kind==='georgia-saved-gallery-repair-preparation-v2'&&value.market==='georgia','plan');
 model.validateReference(value.parent);need(same(value.parent,GEORGIA_GALLERY_REPAIR_PARENT),'parent');
 need(value.selectionPlanSha256===GEORGIA_GALLERY_V2_SELECTION_SHA256
  &&same(value.parent,value.selectionPlan?.generation),'selection_parent');
 checkedGeorgiaGalleryV2ReplayPlan(value.selectionPlan);
 need(model.digest(value.selectionPlan)===value.selectionPlanSha256,'selection_sha256');
 return freeze(structuredClone(value));
}
export async function readGeorgiaGalleryRepairPreparationPlan(root=ROOT){
 const filename=path.join(root,GEORGIA_GALLERY_REPAIR_PREPARATION_PLAN),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=131072,'plan_file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(bytes.length===before.size&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'plan_changed');
 return validateGeorgiaGalleryRepairPreparationPlan(JSON.parse(bytes));
}
export function verifyGeorgiaGalleryRepairPreparationInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_GALLERY_REPAIR_PREPARATION_WORKFLOW&&environment.GITHUB_JOB==='prepare'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_GALLERY_REPAIR_PREPARATION_MARKER,
  operation:GEORGIA_GALLERY_REPAIR_PREPARATION_OPERATION});
}
export async function readGeorgiaGalleryRepairPreparationParent({restored,reference}){
 const receipt=restored?.receipt;
 need(object(receipt)&&digest(receipt)===reference.receiptSha256&&same(receipt.owner,reference.owner)
  &&receipt.kind==='georgia-private-generation-v1'&&receipt.market==='georgia'&&receipt.published===false
  &&receipt.liveCatalogWrites===0&&receipt.deletions===0
  &&same(receipt.files.map(file=>file.name).sort(),[...GEORGIA_GALLERY_REPAIR_PREPARATION_PARENT_FILES].sort())
  &&receipt.binding?.generationId===reference.generationId&&receipt.binding.generationManifestSha256===reference.manifestSha256
  &&receipt.binding.runtimeSha===reference.runtimeSha,'parent_receipt');
 const raw=await fs.readFile(restored.paths['GENERATION.json']),sourceRaw=await fs.readFile(restored.paths['SOURCE.json']);
 need(hash(raw)===reference.manifestSha256&&hash(sourceRaw)===receipt.binding.sourceDescriptorSha256,'parent_checksum');
 const manifest=JSON.parse(raw),source=JSON.parse(sourceRaw);
 need(manifest.kind==='georgia-local-generation-v1'&&manifest.market==='georgia'&&manifest.minimumYear===2015
  &&manifest.generationId===reference.generationId&&manifest.sourceRows===14600&&manifest.rows===14600
  &&manifest.sourceObservedAt===reference.sourceObservedAt&&manifest.pricingAsOf===reference.pricingAsOf
  &&manifest.pricingRuntimeSha===reference.runtimeSha&&same(manifest.source,source)
  &&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
  &&source.sourceCount===manifest.sourceRows&&source.sourceObservedAt===reference.sourceObservedAt
  &&manifest.files.source.sha256===hash(sourceRaw)&&manifest.files.source.bytes===sourceRaw.length
  &&manifest.fieldEnrichment?.kind==='georgia-saved-field-derivative-v1'
  &&object(manifest.presentationEnrichment)&&manifest.galleryEnrichment?.version===1
  &&manifest.galleryEnrichment.kind==='georgia-saved-gallery-derivative-v1'
  &&manifest.files.galleryEnrichment?.sha256==='54622d771aa006e25f96596522b639c31166e7eee96e162a3d2ecf342fe8b1fa'
  &&manifest.files.photoGallerySource?.sha256==='d4d0fa8af957256c12d7103f71551769f40fad4b54d6cc43fa29876d25c0f26a','parent_manifest');
 return {manifest,source};
}

/** Prepare one reviewed repair of the accepted gallery generation. Reuse its
 * exact source bytes, prices and FIELD evidence. This entry has only private
 * reads and own create-only writes; installation has a separate reviewed plan. */
export async function runGeorgiaGalleryRepairPreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,
 readParent=readGeorgiaGalleryRepairPreparationParent,
 build,resultProof,save=savePrivateParserGeneration,onProgress=async()=>{}}={}){
 const invocation=verifyGeorgiaGalleryRepairPreparationInvocation({root,environment}),plan=await readGeorgiaGalleryRepairPreparationPlan(root);
 const parent=plan.parent,owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const scope=parserMarketScope('georgia'),ownRoot=scope.generationRoot(owner),parentRoot=scope.generationRoot(parent.owner);
 need(ownRoot!==parentRoot,'owner_scope');
 const report={version:2,kind:'georgia-native-private-gallery-repair-preparation-v2',market:'georgia',invocation,owner,parent,
  selectionPlanSha256:plan.selectionPlanSha256,
  passed:false,completed:false,status:'starting',phase:'owner_controls',sourceRequests:0,historicalFxRequests:0,officialFxRequests:0,
  pricingCalculations:0,storageReadCalls:0,storageWriteCalls:0,privacyChecks:0,marketStateWrites:0,hostRequests:0,
  otherMarketWrites:0,encyclopediaWrites:0,deletions:0,published:false,activated:false,runtimeChanged:false,power160Changed:false};
 let directory,ownerFailure;
 try{
  need(path.isAbsolute(environment.RUNNER_TEMP)&&await fs.realpath(environment.RUNNER_TEMP)===environment.RUNNER_TEMP,'workspace');
  const original=createStorage({market:'georgia',environment});
  const privacy=async()=>{report.privacyChecks++;return original.assertPrivateBucket();};
  need((await privacy())?.verified===true,'private_bucket');
  let enabled=assertEnabled;
  if(!enabled){
   const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
    import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
   enabled=async sourceId=>collectionEnabled(validateCollectionControls(await original.readControls()),sourceId);
  }
  const state=model.createState({storage:{read:async key=>{
   need(key===model.keys.accepted,'state_read_scope');report.storageReadCalls++;return original.read(key);
  },write:async()=>{throw Error('georgia_gallery_repair_preparation_native_state_write_forbidden');}},now:clock});
  const guard=async()=>{
   if(ownerFailure)throw ownerFailure;
   try{
    need(same(invocation,verifyGeorgiaGalleryRepairPreparationInvocation({root,environment})),'source_changed');
    need(same(plan,await readGeorgiaGalleryRepairPreparationPlan(root)),'plan_changed');
    need(await enabled('autopapa_georgia_open')===true,'owner_disabled');
    const accepted=await state.read('accepted');need(accepted.found&&same(accepted.value.current,parent),'accepted_changed');
   }catch(error){ownerFailure=error;throw error;}
  };
  await guard();
  const storage={market:'georgia',root:scope.root,assertPrivateBucket:async()=>{await guard();return privacy();},
   read:async(key,options)=>{
    scope.key(key);need([parentRoot,ownRoot].some(base=>key.startsWith(base+'/')),'read_scope');
    await guard();report.storageReadCalls++;return original.read(key,options);
   },
   write:async(key,bytes,condition,options)=>{
    scope.immutable(key);need(key.startsWith(ownRoot+'/')&&exact(condition,['ifNoneMatch'])&&condition.ifNoneMatch==='*','write_scope');
    await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,options);
   }};
  directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-gallery-repair-preparation-'));
  const progress=async value=>{
   if(typeof value?.phase==='string'&&/^[a-z_]{1,100}$/.test(value.phase))report.phase=value.phase;
   await onProgress({phase:report.phase,storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls,
    ...Object.fromEntries(['sourceRows','rows','processedRows','changedRows','attemptedRows','eligibleRows','parts','totalParts','processed','total']
     .filter(key=>natural(value?.[key])).map(key=>[key,value[key]])),sourceRequests:0,officialFxRequests:0});
  };
  report.phase='restore_gallery_parent';
  const restored=await restore({market:'georgia',owner:parent.owner,expectedReceiptSha256:parent.receiptSha256,
   storage:createPrivateParserGenerationStorage({market:'georgia',owner:parent.owner,storage}),
   outputDirectory:path.join(directory,'parent'),names:GEORGIA_GALLERY_REPAIR_PREPARATION_PARENT_FILES,onProgress:progress});
  await guard();const checked=await readParent({restored,reference:parent});
  if(!build||!resultProof){const implementation=await import('./georgia-gallery-repair.mjs');
   build??=implementation.buildGeorgiaGalleryRepairGeneration;resultProof??=implementation.georgiaGalleryRepairGenerationProof;}
  await guard();report.phase='build_gallery_repair';
  const generation=await build({parentDirectory:path.join(directory,'parent'),parentReceipt:restored.receipt,
   expectedParentReference:parent,selectionPlan:plan.selectionPlan,selectionPlanSha256:plan.selectionPlanSha256,
   generationId:'gen_georgia_'+owner.runId+'_'+owner.attempt,
   outputDirectory:path.join(directory,'generation'),assertAuthority:guard,onProgress:progress});
  const proof=resultProof(generation),manifest=generation.manifest,enrichment=manifest?.galleryEnrichment;
  need(proof?.version===2&&proof.kind==='georgia-gallery-repair-generation-proof-v2'
   &&proof.selectionPlanSha256===plan.selectionPlanSha256
   &&proof.generationId===manifest.generationId&&proof.directory===path.join(directory,'generation')
   &&proof.manifestSha256===generation.manifestSha256&&proof.galleryEvidenceSha256===manifest.files.galleryEnrichment.sha256
   &&same(proof.parent,parent)&&/^[a-f0-9]{64}$/.test(proof.resultSha256??''),'generation_proof');
  need(manifest.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt&&manifest.sourceRows===14600&&manifest.rows===14600
   &&manifest.sourceObservedAt===parent.sourceObservedAt&&manifest.pricingAsOf===parent.pricingAsOf
   &&manifest.pricingRuntimeSha===parent.runtimeSha&&same(manifest.source,checked.source)
   &&same(manifest.fieldEnrichment,checked.manifest.fieldEnrichment)
   &&same(manifest.presentationEnrichment,checked.manifest.presentationEnrichment)
   &&enrichment?.version===2&&enrichment.kind==='georgia-saved-gallery-repair-v2'&&same(enrichment.parent,parent)
   &&same(enrichment.evidence,manifest.files.galleryEnrichment)&&same(enrichment.photoSource,manifest.files.photoGallerySource)
   &&same(enrichment.fieldParent,checked.manifest.galleryEnrichment.parent)
   &&enrichment.fieldGenerationId===checked.manifest.galleryEnrichment.fieldGenerationId
   &&same(enrichment.fieldEvidence,checked.manifest.files.fieldEnrichment)
   &&enrichment.parentGalleryEvidenceSha256===checked.manifest.files.galleryEnrichment.sha256
   &&enrichment.selectionPlanSha256===plan.selectionPlanSha256
   &&same(enrichment.photoSource,checked.manifest.files.photoGallerySource)
   &&enrichment.inheritedFieldSha256===digest(checked.manifest.fieldEnrichment)
   &&enrichment.inheritedPresentationSha256===digest(checked.manifest.presentationEnrichment??null)
   &&['allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'].every(key=>enrichment[key]===true)
   &&same(Object.keys(generation.files).sort(),[...GEORGIA_GALLERY_REPAIR_PREPARATION_FILES].sort()),'generation_binding');
  for(const filename of Object.values(generation.files))need(typeof filename==='string'
   &&path.dirname(filename)===path.join(directory,'generation'),'generation_file_scope');
  await guard();report.phase='save_gallery_repair';
  const saved=await save({market:'georgia',owner,storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage}),
   files:generation.files,binding:{market:'georgia',generationId:manifest.generationId,runtimeSha:parent.runtimeSha,
    sourceDescriptorSha256:restored.receipt.binding.sourceDescriptorSha256,generationManifestSha256:generation.manifestSha256},
   assertAuthority:guard,onProgress:progress});
  need(saved.receipt?.published===false&&saved.receipt.liveCatalogWrites===0&&saved.receipt.deletions===0
   &&same(saved.receipt.owner,owner)&&digest(saved.receipt)===saved.receiptSha256
   &&same(saved.receipt.files.map(file=>file.name).sort(),[...GEORGIA_GALLERY_REPAIR_PREPARATION_FILES].sort()),'saved_result');
  await guard();need((await privacy())?.verified===true,'final_privacy');
  const reference={...parent,generationId:manifest.generationId,manifestSha256:generation.manifestSha256,
   receiptSha256:saved.receiptSha256,owner};model.validateReference(reference);
  Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',reference,
   sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,
   galleryEnrichment:enrichment,galleryCoverage:structuredClone(generation.galleryEvidence.coverage),
   repairCoverage:structuredClone(generation.galleryEvidence.repairCoverage??null),
   gallerySamples:structuredClone(generation.galleryEvidence.gallerySamples??null),
   privateFiles:saved.receipt.files.length,privateParts:saved.receipt.files.reduce((sum,file)=>sum+file.parts.length,0),
   privateRawBytes:saved.receipt.totalBytes,privateStoredBytes:saved.receipt.storedBytes});
 }catch(error){report.status='failed';report.errorCode=safe(error);}
 finally{if(directory)await fs.rm(directory,{recursive:true,force:true});}
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--prepare'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,
  invocation:verifyGeorgiaGalleryRepairPreparationInvocation(),plan:await readGeorgiaGalleryRepairPreparationPlan()})+'\n');
 else{
  const report=await runGeorgiaGalleryRepairPreparation({onProgress:row=>process.stdout.write(JSON.stringify(row)+'\n')});
  const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
  await fs.writeFile(GEORGIA_GALLERY_REPAIR_PREPARATION_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_GALLERY_REPAIR_PREPARATION_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_GALLERY_REPAIR_PREPARATION_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
