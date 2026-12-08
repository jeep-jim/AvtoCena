import fs from 'node:fs/promises';
import path from 'node:path';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {GEORGIA_GALLERY_CAPTURE_PARENT} from './georgia-gallery-capture-entry.mjs';
import {GEORGIA_FIELD_PARENT_FILES} from './georgia-field-entry.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady}
 from './georgia-recommendations-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from './georgia-gallery-code-scope.mjs';

export const GEORGIA_GALLERY_INSTALL_OPERATION='install-georgia-saved-galleries-v1';
export const GEORGIA_GALLERY_INSTALL_PLAN='.github/operations/catalog-next/georgia-gallery-install-plan.json';
export const GEORGIA_GALLERY_INSTALL_PREVIOUS=GEORGIA_GALLERY_CAPTURE_PARENT;
export const GEORGIA_GALLERY_INSTALL_FILES=Object.freeze([...GEORGIA_FIELD_PARENT_FILES,'FIELD_ENRICHMENT.json',
 'GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson']);
export const GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME='f0dfda7c45d5e42ee3d3656a00c7f45272753b93';
const model=parserMarketStateModel('georgia'),need=(value,code)=>{if(!value)throw Error('georgia_gallery_install_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,names)=>object(value)&&Object.keys(value).length===names.length&&names.every(name=>Object.hasOwn(value,name));
const same=(a,b)=>model.digest(a)===model.digest(b);
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const referenceFields=['generationId','manifestSha256','owner','pricingAsOf','receiptSha256','runtimeSha','sourceObservedAt',
 'sourceReceiptSha256','sourceRoot'];
const retainedFields=['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'];
const reviewedJapanReader=Object.freeze({runtimeSha:'82ae8799aaca9152a588c0abd8a71c2f7318c327',
 runtimeTree:'a7e004403909abf75a71e80781f97bc9dd18af53',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME});
const reviewedJapanReaders=Object.freeze([reviewedJapanReader,Object.freeze({runtimeSha:'5788e08b3ac622c5eca4344fe0d2e17834ace2a1',
 runtimeTree:'b771612d47889b815d51305fc8407ddc882ea42f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME})]);
const reviewedGalleryReaders=Object.freeze([
 Object.freeze({runtimeSha:'d4da1e2b7cbbd2b88b32f94865f613c94e8c64ef',
  runtimeTree:'f3c2ca0c3de8e3a29eb124ef7c09d0dba98da9c2',retainedRuntime:reviewedJapanReader.runtimeSha}),
 Object.freeze({runtimeSha:'41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3',
  runtimeTree:'840c8e784f27b1a85a3145fccfe83570fca38e4f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME}),
]);

/** These exact successors retain the same 37-module saved Georgia reader as
 * the reviewed f0 runtime. This is source compatibility, not runtime acceptance:
 * the plan still pins one runtime and the native cycle must observe that exact
 * serving runtime before restoring or installing the saved photo generation. */
export function georgiaGalleryInstallServingRuntimeShas(){
 const values=[],matches=(proof,pin)=>Object.entries(pin).every(([key,value])=>proof?.[key]===value);
 if(georgiaRecommendationsBindingReady()
  &&GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha===GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME)
  values.push(GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME);
 const japan=reviewedJapanReaders.find(pin=>matches(JAPAN_DRIVE_EXACT_SOURCE_PROOF,pin));
 if(values.length&&japanDriveBindingReady()&&japan)values.push(japan.runtimeSha);
 const gallery=reviewedGalleryReaders.find(pin=>matches(GEORGIA_GALLERY_EXACT_SOURCE_PROOF,pin));
 if(gallery&&values.includes(gallery.retainedRuntime)&&georgiaGalleryBindingReady())values.push(gallery.runtimeSha);
 return Object.freeze(values);
}

/** The only installable predecessor is the actual accepted FIELD generation.
 * The candidate is armed separately with a native preparation receipt. Neither
 * a marker nor an environment variable can select private data or a runtime. */
export function validateGeorgiaGalleryInstallPlan(value,{plan,preparationPlan}={}){
 need(exact(value,['version','kind','market','previous','candidate','servingRuntimeSha'])&&value.version===1
  &&value.kind==='georgia-saved-gallery-install-v1'&&value.market==='georgia'
  &&georgiaGalleryInstallServingRuntimeShas().includes(value.servingRuntimeSha)
  &&plan?.market==='georgia'&&plan.runtimeSha==='21abbc5081cfda6175d237fd3a3b11c0d6b7194b'
  &&preparationPlan?.runtimeSha===GEORGIA_GALLERY_INSTALL_PREVIOUS.runtimeSha,'plan');
 need(value.previous!==null&&value.candidate!==null,'unarmed');
 const previous=model.validateReference(value.previous),candidate=model.validateReference(value.candidate);
 need(exact(previous,referenceFields)&&exact(candidate,referenceFields)&&retainedFields.every(key=>candidate[key]===previous[key])
  &&candidate.generationId!==previous.generationId&&candidate.manifestSha256!==previous.manifestSha256
  &&candidate.receiptSha256!==previous.receiptSha256&&candidate.owner.runId!==previous.owner.runId,'reference');
 need(same(previous,GEORGIA_GALLERY_INSTALL_PREVIOUS),'previous_reference');
 return freeze(structuredClone({...value,previous,candidate}));
}
export async function readGeorgiaGalleryInstallPlan({root,plan,preparationPlan}){
 const filename=path.join(root,GEORGIA_GALLERY_INSTALL_PLAN),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'plan_file');
 const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
 need(bytes.length===before.size&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'plan_changed');
 return validateGeorgiaGalleryInstallPlan(JSON.parse(bytes),{plan,preparationPlan});
}

/** Add every private evidence file to an ordinary eight-file restore, then
 * verify the complete photo derivative before any host mutation. The same
 * check is used for saved installation and recovery of a prepared candidate.
 * Nothing here collects source, recalculates prices or writes market state. */
export async function restoreGeorgiaGalleryInstallEvidence({saved,storage,runnerTemp,replacement,
 assertAuthority=async()=>{},restore=restorePrivateParserGeneration,assertCandidate}={}){
 need(object(saved)&&object(saved.paths)&&object(saved.receipt)&&Array.isArray(saved.receipt.files)
  &&same(saved.receipt.files.map(file=>file.name).sort(),[...GEORGIA_GALLERY_INSTALL_FILES].sort())
  &&Object.keys(saved.paths).every(name=>GEORGIA_GALLERY_INSTALL_FILES.includes(name)),'files');
 const reference=model.validateReference(saved.reference);
 replacement??={version:1,kind:'georgia-saved-gallery-install-v1',market:'georgia',
  previous:GEORGIA_GALLERY_INSTALL_PREVIOUS,candidate:reference};
 need(replacement.kind==='georgia-saved-gallery-install-v1'&&same(replacement.candidate,reference),'replacement');
 const check=async()=>need(await assertAuthority()!==false,'authority');
 let directory;
 try{
  await check();
  const missing=GEORGIA_GALLERY_INSTALL_FILES.filter(name=>!Object.hasOwn(saved.paths,name));
  let paths={...saved.paths};
  if(missing.length){
   directory=await fs.mkdtemp(path.join(runnerTemp,'georgia-gallery-recover-'));
   const extra=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:reference.owner,storage}),
    owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory:path.join(directory,'evidence'),names:missing});
   need(same(extra.receipt,saved.receipt)&&same(Object.keys(extra.paths).sort(),[...missing].sort()),'receipt');
   paths={...paths,...extra.paths};
  }
  await check();
  assertCandidate??=(await import('./georgia-gallery-derivative.mjs')).assertGeorgiaGalleryCandidate;
  const result={...saved,paths,cleanupDirectories:[...(saved.cleanupDirectories??[]),...(directory?[directory]:[])]};
  await assertCandidate(result,replacement,{assertAuthority:check});
  result.fieldEvidence=JSON.parse(await fs.readFile(paths['FIELD_ENRICHMENT.json'],'utf8'));
  await check();return result;
 }catch(error){if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});throw error;}
}
