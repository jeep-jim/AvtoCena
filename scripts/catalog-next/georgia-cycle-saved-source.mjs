import fs from 'node:fs/promises';
import path from 'node:path';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserProviderSourceRoot} from './parser-source-storage.mjs';
import {georgiaSavedSourceRoot} from './georgia-saved-source.mjs';
import {validateGeorgiaSourceReference} from './georgia-native-prepare.mjs';
import {enumerateGeorgiaProviderPreservingObjects} from './georgia-provider-preserving-source.mjs';

export const GEORGIA_CYCLE_SAVED_SOURCE_PLAN='.github/operations/catalog-next/georgia-cycle-saved-source-plan.json';
const model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia'),SHA=/^[a-f0-9]{64}$/;
const need=(value,code)=>{if(!value)throw Error('georgia_cycle_native_saved_source_'+code);};
const same=(a,b)=>model.digest(a)===model.digest(b);
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));

/** This reviewed recovery pin does not create a new source or alter its date.
 * Only an ordinary due cycle with the exact accepted predecessor may use it. */
export function validateGeorgiaCycleSavedSourcePlan(plan){
 need(exact(plan,['version','kind','market','previous','sourceReference','sourceDescriptorSha256'])
  &&plan.version===1&&plan.kind==='georgia-cycle-saved-source-plan-v1'&&plan.market==='georgia'
  &&SHA.test(plan.sourceDescriptorSha256??''),'plan');
 const previous=model.validateReference(plan.previous),ref=validateGeorgiaSourceReference(plan.sourceReference);
 need(exact(previous,['generationId','manifestSha256','sourceObservedAt','pricingAsOf','sourceRoot',
  'receiptSha256','runtimeSha','sourceReceiptSha256','owner'])&&SHA.test(previous.receiptSha256??'')
  &&SHA.test(previous.sourceReceiptSha256??'')&&previous.owner,'previous');
 need(exact(ref,['version','kind','identity','collectionSha256','sourceObservedAt','sourceCount','providerReferences'])
  &&ref.version===2&&ref.kind==='georgia-provider-preserving-reference-v2'
  &&previous.sourceObservedAt<ref.sourceObservedAt&&previous.sourceRoot!==georgiaSavedSourceRoot(ref.identity),'reference');
 const provider=ref.providerReferences[0];
 need(same(provider.identity,ref.identity)
  &&provider.sourceRoot===parserProviderSourceRoot('georgia',ref.identity,'autopapa_georgia_open'),'provider');
 return plan;
}

export async function readGeorgiaCycleSavedSourcePlan(root){
 const filename=path.join(root,GEORGIA_CYCLE_SAVED_SOURCE_PLAN);let info;
 try{info=await fs.lstat(filename);}catch(error){if(error?.code==='ENOENT')return null;throw error;}
 need(info.isFile()&&!info.isSymbolicLink(),'plan_file');
 return validateGeorgiaCycleSavedSourcePlan(JSON.parse(await fs.readFile(filename,'utf8')));
}

export function selectGeorgiaCycleSavedSource(plan,accepted,now){
 if(plan===null)return null;
 validateGeorgiaCycleSavedSourcePlan(plan);model.validateReference(accepted);
 // A reviewed checkpoint cannot pin the scheduler to an overdue snapshot.
 // Age is based on the original collection, never on the replay time.
 if(now!==undefined){
  need(typeof now==='string'&&Number.isFinite(Date.parse(now)),'clock');
  const age=Date.parse(now)-Date.parse(plan.sourceReference.sourceObservedAt);
  need(Number.isFinite(age)&&age>=0,'clock');
  if(age>=48*60*60*1000)return null;
 }
 if(same(accepted,plan.previous))return plan;
 // Acceptance of this source, or a newer ordinary source, consumes recovery.
 // The next due cycle must collect its own fresh provider under the same rules.
 if(accepted.sourceObservedAt>=plan.sourceReference.sourceObservedAt)return null;
 need(false,'predecessor');
}

// The report is public evidence, never the capability to open a gallery.
// Keep the verified IDs only for this in-process source and consume once.
const verifiedReplay=new WeakMap();
export function consumeGeorgiaReplayCensus({plan,previous,source,now}){
 const proof=verifiedReplay.get(source);
 verifiedReplay.delete(source);
 need(proof&&proof.plan===model.digest(plan)&&same(source,plan.sourceReference)
  &&selectGeorgiaCycleSavedSource(plan,previous,now)===plan&&typeof now==='string','gallery_binding');
 return proof.ids;
}

/** The existing parser replays every saved raw page, response receipt and
 * retained baseline. This boundary exposes GET only, with the original owner
 * and exact private roots. It grants no supplier, SSH, source-write or publish
 * capability; preparation and atomic publication remain in the native cycle. */
export async function replayGeorgiaCycleSavedSource({plan,storage,assertAuthority,onProgress=async()=>{}}={}){
 validateGeorgiaCycleSavedSourcePlan(plan);
 need(storage?.market==='georgia'&&typeof storage.read==='function'
  &&typeof storage.assertPrivateBucket==='function'&&typeof assertAuthority==='function','capabilities');
 const ref=plan.sourceReference,sourceRoot=georgiaSavedSourceRoot(ref.identity);let storageReads=0;
 const readonly=root=>Object.freeze({root,assertPrivateBucket:async()=>{
  await assertAuthority();return storage.assertPrivateBucket();},read:async(key,...args)=>{
  scope.immutable(key);need(key.startsWith(root),'read_scope');await assertAuthority();storageReads++;
  const row=await storage.read(key,...args);return row.found?row.data:null;
 }});
 await assertAuthority();await onProgress({phase:'georgia_saved_source_replay_started',sourceRows:ref.sourceCount});
 let inventory,ids;
 const approved=model.digest(plan);
 try{inventory=await enumerateGeorgiaProviderPreservingObjects({identity:ref.identity,storage:readonly(sourceRoot),
  expectedCollectionSha256:ref.collectionSha256,onVerifiedAutoPapaIds:values=>{ids=values;},openProviderStorage:async provider=>{
   need(same(provider,ref.providerReferences[0]),'provider_changed');return readonly(provider.sourceRoot);
  }});}catch(error){
  throw Error('georgia_cycle_native_saved_source_replay_failed',{cause:error});
 }
 need(inventory.identity&&same(inventory.identity,ref.identity)&&inventory.sourceRoot===sourceRoot
  &&inventory.collectionSha256===ref.collectionSha256&&inventory.sourceDescriptorSha256===plan.sourceDescriptorSha256
  &&inventory.sourceCount===ref.sourceCount&&inventory.sourceObservedAt===ref.sourceObservedAt
  &&inventory.assemblyComplete===true&&inventory.captureComplete===false&&inventory.marketCoverageComplete===false
  &&same(inventory.providerReferences,ref.providerReferences),'replay_binding');
 await assertAuthority();await onProgress({phase:'georgia_saved_source_replay_verified',sourceRows:ref.sourceCount});
 need(approved===model.digest(plan)&&Array.isArray(ids)&&Object.isFrozen(ids)
  &&ids.length<=ref.sourceCount&&new Set(ids).size===ids.length,'gallery_census');
 const sourceReference=structuredClone(ref);
 verifiedReplay.set(sourceReference,{plan:approved,ids});
 return {sourceReference,report:{version:1,kind:'georgia-cycle-saved-source-replay-v1',
  rawReplayVerified:true,identity:structuredClone(ref.identity),sourceCollectionSha256:ref.collectionSha256,
  sourceDescriptorSha256:inventory.sourceDescriptorSha256,sourceObservedAt:ref.sourceObservedAt,sourceCount:ref.sourceCount,
  providerReferences:structuredClone(ref.providerReferences),marketCoverageComplete:false,
  storageReads,providerRequests:0,sshSessions:0,sourceWrites:0}};
}
