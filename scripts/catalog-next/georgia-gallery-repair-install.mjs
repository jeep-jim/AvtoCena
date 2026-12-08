import fs from 'node:fs/promises';
import path from 'node:path';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {GEORGIA_GALLERY_REPAIR_PARENT,readGeorgiaGalleryRepairPreparationPlan} from './georgia-gallery-repair-preparation-entry.mjs';
import {GEORGIA_GALLERY_V2_SELECTION_SHA256} from './inspect-georgia-gallery-v2-replay.mjs';
import {GEORGIA_FIELD_PARENT_FILES} from './georgia-field-entry.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from './georgia-recommendations-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from './georgia-gallery-code-scope.mjs';

export const GEORGIA_GALLERY_REPAIR_INSTALL_OPERATION='install-georgia-saved-gallery-repair-v2';
export const GEORGIA_GALLERY_REPAIR_INSTALL_PLAN='.github/operations/catalog-next/georgia-gallery-repair-install-plan.json';
export const GEORGIA_GALLERY_REPAIR_INSTALL_PREVIOUS=GEORGIA_GALLERY_REPAIR_PARENT;
export const GEORGIA_GALLERY_REPAIR_INSTALL_FILES=Object.freeze([...GEORGIA_FIELD_PARENT_FILES,'FIELD_ENRICHMENT.json',
 'GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson']);
export const GEORGIA_GALLERY_REPAIR_INSTALL_SERVING_RUNTIME='d4a2064681ffa25f49c88b4b7464fea1a3025604';
export const GEORGIA_GALLERY_REPAIR_INSTALL_JAPAN_RUNTIME='5788e08b3ac622c5eca4344fe0d2e17834ace2a1';
export const GEORGIA_GALLERY_REPAIR_INSTALL_BASE_RUNTIME='f0dfda7c45d5e42ee3d3656a00c7f45272753b93';
const model=parserMarketStateModel('georgia'),need=(value,code)=>{if(!value)throw Error('georgia_gallery_repair_install_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,names)=>object(value)&&Object.keys(value).length===names.length&&names.every(name=>Object.hasOwn(value,name));
const same=(a,b)=>model.digest(a)===model.digest(b);
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const referenceFields=['generationId','manifestSha256','owner','pricingAsOf','receiptSha256','runtimeSha','sourceObservedAt',
 'sourceReceiptSha256','sourceRoot'];
const retainedFields=['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'];
/** The exact f0 and Japan readers were independently exercised against a real
 * repair-v2 generation using only eight serving files. All 37 reader modules
 * are byte-identical; the gallery successor preserves them.
 * These are source compatibility checks, not deployment acceptance: the native
 * cycle must observe the plan's exact accepted runtime before any restore. */
export function georgiaGalleryRepairInstallServingRuntimeShas(){
 const values=[],base=GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,japan=JAPAN_DRIVE_EXACT_SOURCE_PROOF,proof=GEORGIA_GALLERY_EXACT_SOURCE_PROOF;
 if(georgiaRecommendationsBindingReady()&&base.runtimeSha===GEORGIA_GALLERY_REPAIR_INSTALL_BASE_RUNTIME
  &&base.runtimeTree==='736ed4f93b5c83ab9b0fb52d5ff7008bef7b8cd3')values.push(GEORGIA_GALLERY_REPAIR_INSTALL_BASE_RUNTIME);
 if(values.length&&japanDriveBindingReady()&&japan.runtimeSha===GEORGIA_GALLERY_REPAIR_INSTALL_JAPAN_RUNTIME
  &&japan.runtimeTree==='b771612d47889b815d51305fc8407ddc882ea42f'
  &&japan.retainedRuntime==='f0dfda7c45d5e42ee3d3656a00c7f45272753b93')
  values.push(GEORGIA_GALLERY_REPAIR_INSTALL_JAPAN_RUNTIME);
 if(values.includes(GEORGIA_GALLERY_REPAIR_INSTALL_JAPAN_RUNTIME)&&georgiaGalleryBindingReady()
  &&proof.runtimeSha===GEORGIA_GALLERY_REPAIR_INSTALL_SERVING_RUNTIME
  &&proof.runtimeTree==='7c3b031905b98d50a6766e0bb25a87cf3d2dbba5'
  &&proof.retainedRuntime===GEORGIA_GALLERY_REPAIR_INSTALL_JAPAN_RUNTIME)
  values.push(GEORGIA_GALLERY_REPAIR_INSTALL_SERVING_RUNTIME);
 return Object.freeze(values);
}

/** The only installable predecessor is the accepted first gallery generation.
 * The candidate is armed separately with a native preparation receipt. Neither
 * a marker nor an environment variable can select private data or a runtime. */
export function validateGeorgiaGalleryRepairInstallPlan(value,{plan,preparationPlan}={}){
 need(exact(value,['version','kind','market','previous','candidate','servingRuntimeSha','selectionPlanSha256'])&&value.version===2
  &&value.kind==='georgia-saved-gallery-repair-install-v2'
  &&value.selectionPlanSha256===GEORGIA_GALLERY_V2_SELECTION_SHA256&&value.market==='georgia'
  &&georgiaGalleryRepairInstallServingRuntimeShas().includes(value.servingRuntimeSha)
  &&plan?.market==='georgia'&&plan.runtimeSha==='21abbc5081cfda6175d237fd3a3b11c0d6b7194b'
  &&preparationPlan?.runtimeSha===GEORGIA_GALLERY_REPAIR_INSTALL_PREVIOUS.runtimeSha,'plan');
 need(value.previous!==null&&value.candidate!==null,'unarmed');
 const previous=model.validateReference(value.previous),candidate=model.validateReference(value.candidate);
 need(exact(previous,referenceFields)&&exact(candidate,referenceFields)&&retainedFields.every(key=>candidate[key]===previous[key])
  &&candidate.generationId!==previous.generationId&&candidate.manifestSha256!==previous.manifestSha256
  &&candidate.receiptSha256!==previous.receiptSha256&&candidate.owner.runId!==previous.owner.runId,'reference');
 need(same(previous,GEORGIA_GALLERY_REPAIR_INSTALL_PREVIOUS),'previous_reference');
 return freeze(structuredClone({...value,previous,candidate}));
}
export async function readGeorgiaGalleryRepairInstallPlan({root,plan,preparationPlan}){
 const filename=path.join(root,GEORGIA_GALLERY_REPAIR_INSTALL_PLAN),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'plan_file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(bytes.length===before.size&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'plan_changed');
 return validateGeorgiaGalleryRepairInstallPlan(JSON.parse(bytes),{plan,preparationPlan});
}

/** Add every private evidence file to an ordinary eight-file restore, then
 * verify the complete photo derivative before any host mutation. The same
 * check is used for saved installation and recovery of a prepared candidate.
 * Nothing here collects source, recalculates prices or writes market state. */
export async function restoreGeorgiaGalleryRepairInstallEvidence({saved,storage,runnerTemp,replacement,selectionPlan,selectionPlanSha256=GEORGIA_GALLERY_V2_SELECTION_SHA256,
 assertAuthority=async()=>{},restore=restorePrivateParserGeneration,assertCandidate}={}){
 need(object(saved)&&object(saved.paths)&&object(saved.receipt)&&Array.isArray(saved.receipt.files)
  &&same(saved.receipt.files.map(file=>file.name).sort(),[...GEORGIA_GALLERY_REPAIR_INSTALL_FILES].sort())
  &&Object.keys(saved.paths).every(name=>GEORGIA_GALLERY_REPAIR_INSTALL_FILES.includes(name)),'files');
 const reference=model.validateReference(saved.reference);
 replacement??={version:2,kind:'georgia-saved-gallery-repair-install-v2',market:'georgia',
  previous:GEORGIA_GALLERY_REPAIR_INSTALL_PREVIOUS,candidate:reference,selectionPlanSha256};
 need(replacement.version===2&&replacement.kind==='georgia-saved-gallery-repair-install-v2'
  &&same(replacement.previous,GEORGIA_GALLERY_REPAIR_INSTALL_PREVIOUS)&&same(replacement.candidate,reference)
  &&replacement.selectionPlanSha256===GEORGIA_GALLERY_V2_SELECTION_SHA256
  &&selectionPlanSha256===replacement.selectionPlanSha256,'replacement');
 selectionPlan??=(await readGeorgiaGalleryRepairPreparationPlan()).selectionPlan;
 need(model.digest(selectionPlan)===selectionPlanSha256,'selection_sha256');
 const check=async()=>need(await assertAuthority()!==false,'authority');
 let directory;
 try{
  await check();
  const missing=GEORGIA_GALLERY_REPAIR_INSTALL_FILES.filter(name=>!Object.hasOwn(saved.paths,name));
  let paths={...saved.paths};
  if(missing.length){
   directory=await fs.mkdtemp(path.join(runnerTemp,'georgia-gallery-repair-recover-'));
   const extra=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:reference.owner,storage}),
    owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory:path.join(directory,'evidence'),names:missing});
   need(same(extra.receipt,saved.receipt)&&same(Object.keys(extra.paths).sort(),[...missing].sort()),'receipt');
   paths={...paths,...extra.paths};
  }
  await check();
  assertCandidate??=(await import('./georgia-gallery-repair.mjs')).assertGeorgiaGalleryRepairCandidate;
  const result={...saved,paths,cleanupDirectories:[...(saved.cleanupDirectories??[]),...(directory?[directory]:[])]};
  await assertCandidate(result,replacement,{selectionPlan,selectionPlanSha256,assertAuthority:check});
  result.fieldEvidence=JSON.parse(await fs.readFile(paths['FIELD_ENRICHMENT.json'],'utf8'));
  await check();return result;
 }catch(error){if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});throw error;}
}
