import fs from 'node:fs/promises';
import path from 'node:path';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF} from './georgia-presentation-code-scope.mjs';

export const GEORGIA_PRESENTATION_INSTALL_OPERATION='install-georgia-saved-presentation-v1';
export const GEORGIA_PRESENTATION_INSTALL_PLAN='.github/operations/catalog-next/georgia-presentation-install-plan.json';
const need=(value,code)=>{if(!value)throw Error('georgia_presentation_install_'+code);};
const model=parserMarketStateModel('georgia');
const same=(a,b)=>model.digest(a)===model.digest(b);
const fields='generationId,manifestSha256,owner,pricingAsOf,receiptSha256,runtimeSha,sourceObservedAt,sourceReceiptSha256,sourceRoot';
const retainedFields=['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'];
const pair=ref=>({generationId:ref.generationId,manifestSha256:ref.manifestSha256});

/** A reviewed saved-file replacement, never a new source/pricing request.
 * The marker chooses only this operation; immutable references live in the
 * approved controller tree and are re-read before every publication mutation. */
export function validateGeorgiaPresentationInstallPlan(value,{plan,preparationPlan}={}){
 need(value&&Object.keys(value).sort().join(',')==='candidate,kind,market,previous,servingRuntimeSha,version'
  &&value.version===1&&value.kind==='georgia-saved-presentation-install-v1'&&value.market==='georgia'
  &&(value.servingRuntimeSha===plan?.runtimeSha||plan?.runtimeSha===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.retainedRuntime
   &&value.servingRuntimeSha===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha),'plan');
 need(value.previous!==null&&value.candidate!==null,'unarmed');
 const previous=model.validateReference(value.previous),candidate=model.validateReference(value.candidate);
 need(Object.keys(previous).sort().join(',')===fields&&Object.keys(candidate).sort().join(',')===fields
  &&previous.runtimeSha===preparationPlan?.runtimeSha
  &&retainedFields.every(key=>candidate[key]===previous[key])
  &&candidate.generationId!==previous.generationId&&candidate.manifestSha256!==previous.manifestSha256
  &&candidate.receiptSha256!==previous.receiptSha256,'reference');
 return Object.freeze({...value,previous:Object.freeze(previous),candidate:Object.freeze(candidate)});
}

export async function readGeorgiaPresentationInstallPlan({root,plan,preparationPlan}){
 const filename=path.join(root,GEORGIA_PRESENTATION_INSTALL_PLAN),before=await fs.lstat(filename);
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=32768,'file');
 const raw=await fs.readFile(filename),after=await fs.lstat(filename);
 need(raw.length===before.size&&before.dev===after.dev&&before.ino===after.ino&&before.size===after.size
  &&before.mtimeMs===after.mtimeMs&&before.ctimeMs===after.ctimeMs,'changed');
 return validateGeorgiaPresentationInstallPlan(JSON.parse(raw),{plan,preparationPlan});
}

export function assertGeorgiaPresentationCandidate(saved,replacement){
 need(saved&&same(saved.reference,replacement.candidate),'saved_reference');
 const manifest=saved.manifest,enrichment=manifest?.presentationEnrichment;
 need(manifest?.generationId===replacement.candidate.generationId
  &&manifest.pricingRuntimeSha===replacement.previous.runtimeSha
  &&manifest.sourceObservedAt===replacement.previous.sourceObservedAt
  &&manifest.pricingAsOf===replacement.previous.pricingAsOf
  &&enrichment?.version===1&&enrichment.kind==='georgia-saved-presentation-derivative-v1'
  &&same(enrichment.parent,pair(replacement.previous)),'saved_parent');
 return saved;
}
