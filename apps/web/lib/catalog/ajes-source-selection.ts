import 'server-only';
import {ajesClient} from './ajes-runtime';
import {ajesQuery,type AjesQuery} from './ajes-query';
import type {AjesPublicEvidenceSnapshot} from './ajes-public';
import {buildJapanBodyCandidatePlan} from './japan-body-selection';
import {buildJapanPowerCandidatePlan,resolveJapanLocalSourceSelection} from './japan-source-selection';

/** Put a complete candidate superset before the supplier LIMIT. Annual model
 * tokens come from immutable local evidence, not a guessed source name.
 * UI names directories and explicit model resolution remain separate; a cold
 * power/body page does not need a full supplier directory first. */
export async function readAjesSourceSelection(query:AjesQuery,params:Record<string,unknown>,snapshot:AjesPublicEvidenceSnapshot){
 const body=String(params.bodyType||params.body||'');
 const power=query.powerFrom!==undefined||query.powerTo!==undefined;
 if(!body&&!power)return {query,selectionIncomplete:false,sourceScopeComplete:true};
 const observedSourceFields=body?await ajesClient.readSavedSourceFields(query):undefined;
 const powerPlan=power?buildJapanPowerCandidatePlan({powerFrom:query.powerFrom,powerTo:query.powerTo,
  index:snapshot.calculationIndex,editorial:snapshot.editorial}):undefined;
 const bodyPlan=body?buildJapanBodyCandidatePlan({selection:body,index:snapshot.calculationIndex,
  editorial:snapshot.editorial,observedSourceFields}):undefined;
 const plan=resolveJapanLocalSourceSelection({power:powerPlan,body:bodyPlan});
 if(!plan.selection)return {query,selectionIncomplete:true,sourceScopeComplete:false};
 const selected={...query,sourceSelection:plan.selection};
 try{
  // Apply the actual fixed URI reserve before granting a scoped traversal.
  // An unrepresentable set remains explicitly incomplete, never unrestricted
  // SQL presented as a successful selective candidate query.
  ajesQuery({...selected,...(power?{sourcePhase:'k' as const}:{})},snapshot.calculationIndex);
 }catch{return {query,selectionIncomplete:true,sourceScopeComplete:false};}
 return {query:selected,selectionIncomplete:false,sourceScopeComplete:plan.complete};
}
