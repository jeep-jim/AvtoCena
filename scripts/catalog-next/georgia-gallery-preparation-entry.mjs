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
import {GEORGIA_GALLERY_CAPTURE_PARENT} from './georgia-gallery-capture-entry.mjs';
import {GEORGIA_FIELD_PARENT_FILES} from './georgia-field-entry.mjs';
import {validateGeorgiaGalleryPreparationCaptureReference,restoreGeorgiaGalleryPreparationCapture}
 from './georgia-gallery-preparation-capture.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_GALLERY_PREPARATION_PLAN='.github/operations/catalog-next/georgia-gallery-preparation-plan.json';
export const GEORGIA_GALLERY_PREPARATION_MARKER='.github/market-runs/catalog-next-georgia-gallery-preparation.json';
export const GEORGIA_GALLERY_PREPARATION_OPERATION='prepare-georgia-saved-galleries-preserve-fields-v1';
export const GEORGIA_GALLERY_PREPARATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-gallery-preparation.yml@refs/heads/main';
export const GEORGIA_GALLERY_PREPARATION_REPORT='catalog-next-georgia-gallery-preparation-report.json';
export const GEORGIA_GALLERY_PREPARATION_PARENT_FILES=Object.freeze([...GEORGIA_FIELD_PARENT_FILES,'FIELD_ENRICHMENT.json']);
export const GEORGIA_GALLERY_PREPARATION_FILES=Object.freeze([...GEORGIA_GALLERY_PREPARATION_PARENT_FILES,
 'GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson']);
const model=parserMarketStateModel('georgia');
const need=(ok,code)=>{if(!ok)throw Error('georgia_gallery_preparation_native_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,names)=>object(value)&&Object.keys(value).length===names.length&&names.every(name=>Object.hasOwn(value,name));
const same=(a,b)=>model.digest(a)===model.digest(b),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value)),natural=value=>Number.isSafeInteger(value)&&value>=0;
const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};
const safe=error=>/^(?:georgia_|parser_|readonly_invocation_)[a-z0-9_:-]{1,150}$/.test(error?.message??'')
 ?error.message:'georgia_gallery_preparation_native_failed';

export function validateGeorgiaGalleryPreparationPlan(value){
 need(exact(value,['version','kind','market','parent','capture'])&&value.version===1
  &&value.kind==='georgia-saved-gallery-preparation-v1'&&value.market==='georgia','plan');
 model.validateReference(value.parent);need(same(value.parent,GEORGIA_GALLERY_CAPTURE_PARENT),'parent');
 need(value.capture!==null,'unarmed');
 const capture=validateGeorgiaGalleryPreparationCaptureReference(value.capture);
 need(capture.owner.runId!==value.parent.owner.runId,'capture_owner');
 return freeze(structuredClone({...value,capture}));
}
export async function readGeorgiaGalleryPreparationPlan(root=ROOT){
 const filename=path.join(root,GEORGIA_GALLERY_PREPARATION_PLAN),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'plan_file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(bytes.length===before.size&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'plan_changed');
 return validateGeorgiaGalleryPreparationPlan(JSON.parse(bytes));
}
export function verifyGeorgiaGalleryPreparationInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_GALLERY_PREPARATION_WORKFLOW&&environment.GITHUB_JOB==='prepare'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_GALLERY_PREPARATION_MARKER,
  operation:GEORGIA_GALLERY_PREPARATION_OPERATION});
}
export async function readGeorgiaGalleryPreparationParent({restored,reference}){
 const receipt=restored?.receipt;
 need(object(receipt)&&digest(receipt)===reference.receiptSha256&&same(receipt.owner,reference.owner)
  &&receipt.kind==='georgia-private-generation-v1'&&receipt.market==='georgia'&&receipt.published===false
  &&receipt.liveCatalogWrites===0&&receipt.deletions===0
  &&same(receipt.files.map(file=>file.name).sort(),[...GEORGIA_GALLERY_PREPARATION_PARENT_FILES].sort())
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
  &&object(manifest.presentationEnrichment)&&manifest.galleryEnrichment===undefined,'parent_manifest');
 return {manifest,source};
}

/** Photo-only preparation of an immutable FIELD successor. The source and
 * prices are already saved; only private reads and own create-only writes are
 * available. A distinct reviewed install operation owns later publication. */
export async function runGeorgiaGalleryPreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,
 readParent=readGeorgiaGalleryPreparationParent,restoreCapture=restoreGeorgiaGalleryPreparationCapture,
 build,resultProof,save=savePrivateParserGeneration,onProgress=async()=>{}}={}){
 const invocation=verifyGeorgiaGalleryPreparationInvocation({root,environment}),plan=await readGeorgiaGalleryPreparationPlan(root);
 const parent=plan.parent,owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const scope=parserMarketScope('georgia'),ownRoot=scope.generationRoot(owner),parentRoot=scope.generationRoot(parent.owner),
  captureRoot=scope.generationRoot(plan.capture.owner);
 need(new Set([ownRoot,parentRoot,captureRoot]).size===3,'owner_scope');
 const report={version:1,kind:'georgia-native-private-gallery-preparation-v1',market:'georgia',invocation,owner,parent,capture:plan.capture,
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
  },write:async()=>{throw Error('georgia_gallery_preparation_native_state_write_forbidden');}},now:clock});
  const guard=async()=>{
   if(ownerFailure)throw ownerFailure;
   try{
    need(same(invocation,verifyGeorgiaGalleryPreparationInvocation({root,environment})),'source_changed');
    need(same(plan,await readGeorgiaGalleryPreparationPlan(root)),'plan_changed');
    need(await enabled('autopapa_georgia_open')===true,'owner_disabled');
    const accepted=await state.read('accepted');need(accepted.found&&same(accepted.value.current,parent),'accepted_changed');
   }catch(error){ownerFailure=error;throw error;}
  };
  await guard();
  const storage={market:'georgia',root:scope.root,assertPrivateBucket:async()=>{await guard();return privacy();},
   read:async(key,options)=>{
    scope.key(key);need([parentRoot,captureRoot,ownRoot].some(base=>key.startsWith(base+'/')),'read_scope');
    await guard();report.storageReadCalls++;return original.read(key,options);
   },
   write:async(key,bytes,condition,options)=>{
    scope.immutable(key);need(key.startsWith(ownRoot+'/')&&exact(condition,['ifNoneMatch'])&&condition.ifNoneMatch==='*','write_scope');
    await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,options);
   }};
  directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-gallery-preparation-'));
  const progress=async value=>{
   if(typeof value?.phase==='string'&&/^[a-z_]{1,100}$/.test(value.phase))report.phase=value.phase;
   await onProgress({phase:report.phase,storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls,
    ...Object.fromEntries(['sourceRows','rows','processedRows','changedRows','attemptedRows','eligibleRows','parts','totalParts','processed','total']
     .filter(key=>natural(value?.[key])).map(key=>[key,value[key]])),sourceRequests:0,officialFxRequests:0});
  };
  report.phase='restore_field_parent';
  const restored=await restore({market:'georgia',owner:parent.owner,expectedReceiptSha256:parent.receiptSha256,
   storage:createPrivateParserGenerationStorage({market:'georgia',owner:parent.owner,storage}),
   outputDirectory:path.join(directory,'parent'),names:GEORGIA_GALLERY_PREPARATION_PARENT_FILES,onProgress:progress});
  await guard();const checked=await readParent({restored,reference:parent});
  report.phase='restore_gallery_capture';
  const captured=await restoreCapture({capture:plan.capture,parent,expectedRows:checked.manifest.sourceRows,
   storage:Object.freeze({read:storage.read,assertPrivateBucket:storage.assertPrivateBucket}),
   outputDirectory:path.join(directory,'capture'),assertAuthority:guard,onProgress:progress});
  if(!build||!resultProof){const implementation=await import('./georgia-gallery-derivative.mjs');
   build??=implementation.buildGeorgiaGalleryGeneration;resultProof??=implementation.georgiaGalleryGenerationProof;}
  await guard();report.phase='build_gallery_derivative';
  const generation=await build({parentDirectory:path.join(directory,'parent'),parentReceipt:restored.receipt,
   expectedParentReference:parent,generationId:'gen_georgia_'+owner.runId+'_'+owner.attempt,
   outputDirectory:path.join(directory,'generation'),...captured,assertAuthority:guard,onProgress:progress});
  const proof=resultProof(generation),manifest=generation.manifest,enrichment=manifest?.galleryEnrichment;
  need(proof?.version===1&&proof.kind==='georgia-gallery-generation-proof-v1'
   &&proof.generationId===manifest.generationId&&proof.directory===path.join(directory,'generation')
   &&proof.manifestSha256===generation.manifestSha256&&proof.galleryEvidenceSha256===manifest.files.galleryEnrichment.sha256
   &&same(proof.parent,parent)&&/^[a-f0-9]{64}$/.test(proof.resultSha256??''),'generation_proof');
  need(manifest.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt&&manifest.sourceRows===14600&&manifest.rows===14600
   &&manifest.sourceObservedAt===parent.sourceObservedAt&&manifest.pricingAsOf===parent.pricingAsOf
   &&manifest.pricingRuntimeSha===parent.runtimeSha&&same(manifest.source,checked.source)
   &&same(manifest.fieldEnrichment,checked.manifest.fieldEnrichment)
   &&same(manifest.presentationEnrichment,checked.manifest.presentationEnrichment)
   &&enrichment?.version===1&&enrichment.kind==='georgia-saved-gallery-derivative-v1'&&same(enrichment.parent,parent)
   &&same(enrichment.evidence,manifest.files.galleryEnrichment)&&same(enrichment.photoSource,manifest.files.photoGallerySource)
   &&enrichment.fieldGenerationId===parent.generationId&&same(enrichment.fieldEvidence,checked.manifest.files.fieldEnrichment)
   &&enrichment.inheritedFieldSha256===digest(checked.manifest.fieldEnrichment)
   &&enrichment.inheritedPresentationSha256===digest(checked.manifest.presentationEnrichment??null)
   &&['allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'].every(key=>enrichment[key]===true)
   &&same(Object.keys(generation.files).sort(),[...GEORGIA_GALLERY_PREPARATION_FILES].sort()),'generation_binding');
  for(const filename of Object.values(generation.files))need(typeof filename==='string'
   &&path.dirname(filename)===path.join(directory,'generation'),'generation_file_scope');
  await guard();report.phase='save_gallery_derivative';
  const saved=await save({market:'georgia',owner,storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage}),
   files:generation.files,binding:{market:'georgia',generationId:manifest.generationId,runtimeSha:parent.runtimeSha,
    sourceDescriptorSha256:restored.receipt.binding.sourceDescriptorSha256,generationManifestSha256:generation.manifestSha256},
   assertAuthority:guard,onProgress:progress});
  need(saved.receipt?.published===false&&saved.receipt.liveCatalogWrites===0&&saved.receipt.deletions===0
   &&same(saved.receipt.owner,owner)&&digest(saved.receipt)===saved.receiptSha256
   &&same(saved.receipt.files.map(file=>file.name).sort(),[...GEORGIA_GALLERY_PREPARATION_FILES].sort()),'saved_result');
  await guard();need((await privacy())?.verified===true,'final_privacy');
  const reference={...parent,generationId:manifest.generationId,manifestSha256:generation.manifestSha256,
   receiptSha256:saved.receiptSha256,owner};model.validateReference(reference);
  Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',reference,
   sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,
   galleryEnrichment:enrichment,galleryCoverage:structuredClone(generation.galleryEvidence.coverage),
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
  invocation:verifyGeorgiaGalleryPreparationInvocation(),plan:await readGeorgiaGalleryPreparationPlan()})+'\n');
 else{
  const report=await runGeorgiaGalleryPreparation({onProgress:row=>process.stdout.write(JSON.stringify(row)+'\n')});
  const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
  await fs.writeFile(GEORGIA_GALLERY_PREPARATION_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_GALLERY_PREPARATION_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_GALLERY_PREPARATION_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
