import {uaeRetentionFailure} from './uae-retention-diagnostics.mjs';
import {UAE_STATE_ROOT,uaeGenerationRoot,validateUaeGenerationReference,validateUaeSupersededBootstrapReferences,
  uaeStateBytes,uaeStateDigest} from './uae-state.mjs';

export const UAE_RETENTION_QUEUE=UAE_STATE_ROOT+'gc/queue.json';
const ROOT=UAE_STATE_ROOT+'gc/tasks/';
const COMPLETION_ROOT=UAE_STATE_ROOT+'gc/completions/';
const SHA=/^[a-f0-9]{64}$/;
const need=(value,code)=>{if(!value)throw Error('uae_retention_'+code);};
const same=(a,b)=>uaeStateDigest(a)===uaeStateDigest(b);
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)
  &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const counts=['deletedObjects','deletedBytes','alreadyAbsentObjects'];
async function read(storage,key){
  need(key===UAE_RETENTION_QUEUE||[ROOT,COMPLETION_ROOT].some(root=>key.startsWith(root)
    &&SHA.test(key.slice(root.length,-5))&&key.endsWith('.json')),'scope');
  const row=await storage.read(key);need(row&&typeof row.found==='boolean','observation');
  if(!row.found)return {found:false,etag:null,value:null,sha256:null};
  need(typeof row.etag==='string'&&row.data instanceof Uint8Array&&row.data.length<=4*1024*1024,'observation');
  let value;try{value=JSON.parse(Buffer.from(row.data).toString('utf8'));}catch{throw Error('uae_retention_document');}
  need(uaeStateBytes(value).equals(Buffer.from(row.data)),'canonical');return {...row,value,sha256:uaeStateDigest(row.data)};
}
async function write(storage,key,previous,value){
  const bytes=uaeStateBytes(value);
  try{await storage.write(key,bytes,previous.found?{ifMatch:previous.etag}:{ifNoneMatch:'*'});}catch{}
  const actual=await read(storage,key);need(actual.found&&actual.sha256===uaeStateDigest(bytes),'write_not_committed');return actual;
}
function queue(row){
  if(!row.found)return {version:1,kind:'uae-retention-queue-v1',market:'uae',revision:0,items:[]};
  const value=row.value;need(value?.version===1&&value.kind==='uae-retention-queue-v1'&&value.market==='uae'
    &&Number.isSafeInteger(value.revision)&&value.revision>0&&Array.isArray(value.items),'queue');
  need(new Set(value.items.map(item=>item.id)).size===value.items.length,'duplicate');
  for(const item of value.items){need(SHA.test(item.id??'')&&SHA.test(item.taskSha256??''),'item');validateUaeGenerationReference(item.reference);}
  return value;
}
function collection(result,reference){
  need(result?.completed===true&&result.generationId===reference.generationId
    &&result.manifestSha256===reference.manifestSha256,'collection_unknown');
  for(const key of counts)need(Number.isSafeInteger(result[key])&&result[key]>=0,'collection_counts');
  return {completed:true,generationId:reference.generationId,manifestSha256:reference.manifestSha256,
    ...Object.fromEntries(counts.map(key=>[key,result[key]]))};
}
function completion(value,item){
  need(exact(value,['version','kind','market','taskId','taskSha256','reference','result'])
    &&value.version===1&&value.kind==='uae-retirement-completion-v1'&&value.market==='uae'
    &&value.taskId===item.id&&value.taskSha256===item.taskSha256&&same(value.reference,item.reference),'completion');
  validateUaeGenerationReference(value.reference);
  need(exact(value.result,['completed','generationId','manifestSha256',...counts]),'completion_result');
  collection(value.result,item.reference);return value;
}
export function protectedUaeReferences({accepted,intent,pinned=[]}){
  need(Array.isArray(pinned),'pins');
  const references=[accepted?.value?.current,accepted?.value?.rollback];
  if(intent?.value?.status==='prepared')references.push(intent.value.candidate,...validateUaeSupersededBootstrapReferences(intent.value),
    intent.value.previous?.value?.current,intent.value.previous?.value?.rollback);
  const ids=new Set(references.filter(Boolean).map(value=>validateUaeGenerationReference(value).generationId));
  for(const value of pinned){const id=typeof value==='string'?value:value?.generationId;uaeGenerationRoot(id);ids.add(id);if(typeof value==='object')references.push(validateUaeGenerationReference(value));}
  return {generationIds:[...ids],references:references.filter(Boolean),sourceRoots:[...new Set(references.filter(Boolean).map(ref=>ref.sourceRoot).filter(Boolean))]};
}

/** Called AFTER acceptance. An error here is housekeeping state and can never
 * undo a verified accepted pointer. The original committed witness is retained. */
export async function enqueueUaeRetention({state,lease,storage,intent,accepted}){
  const report={completed:false,cleanupPending:true,enqueued:0,pending:null,completedReceiptsSkipped:0,acceptedStateWrites:0};
  try{
    await state.assertLease(lease);const current=await state.read('accepted'),latest=await state.read('intent');
    need(current.found&&accepted?.found&&current.sha256===accepted.sha256&&latest.sha256===intent?.sha256
      &&intent.value.status==='committed'&&intent.value.acceptedSha256===accepted.sha256,'publication');
    validateUaeSupersededBootstrapReferences(intent.value);
    const references=[intent.value.previous?.value?.rollback].filter(Boolean);
    let observed=await read(storage,UAE_RETENTION_QUEUE),value=queue(observed);
    report.pending=value.items.length;
    for(const reference of references){
      if(protectedUaeReferences({accepted:current,intent:latest}).generationIds.includes(reference.generationId))continue;
      validateUaeGenerationReference(reference);
      // Each ordinary retired rollback keeps its exact immutable publication
      // witness and independent queue checkpoint.
      const task={version:1,kind:'uae-retirement-task-v1',market:'uae',reference,
        previousAccepted:intent.value.previous,publication:{accepted,intent}};
      const taskSha256=uaeStateDigest(task),id=taskSha256,key=ROOT+id+'.json';
      await state.assertLease(lease);
      const previous=await read(storage,key);
      if(previous.found)need(previous.sha256===taskSha256,'task_conflict');
      const done=await read(storage,COMPLETION_ROOT+id+'.json');
      if(done.found){
        need(previous.found,'completion_task');completion(done.value,{id,taskSha256,reference});
      }else if(!previous.found)await write(storage,key,previous,task);
      await state.assertLease(lease);
      // Re-read both publication records before each individual queue CAS.
      const fresh=await state.read('accepted'),pending=await state.read('intent');
      need(fresh.sha256===accepted.sha256,'accepted_changed');
      need(pending.sha256===intent.sha256,'intent_changed');
      observed=await read(storage,UAE_RETENTION_QUEUE);value=queue(observed);
      const existing=value.items.find(item=>item.reference.generationId===reference.generationId);
      if(existing)need(existing.id===id&&existing.taskSha256===taskSha256&&same(existing.reference,reference),'task_conflict');
      // A task is only an admission witness. Only the separately committed
      // collector receipt prevents a completed task from being admitted again.
      if(done.found)report.completedReceiptsSkipped++;
      else if(!existing){
        observed=await write(storage,UAE_RETENTION_QUEUE,observed,{...value,revision:value.revision+1,
          items:[...value.items,{id,taskSha256,reference}]});
        value=queue(observed);report.enqueued++;
      }
      report.pending=value.items.length;
    }
    return {...report,completed:true,cleanupPending:value.items.length>0};
  }catch(error){return {...report,...uaeRetentionFailure(error)};}
}

/** A separate follower. The caller supplies the exact immutable generation
 * collector and real active-reader pins; this module has no provider/build API. */
export async function maintainUaeRetention({state,lease,storage,collectGeneration,readPinnedGenerations,
  readCompletionPinnedGenerations=readPinnedGenerations,onProgress=async()=>{}}){
  const report={version:1,kind:'uae-retention-report-v1',market:'uae',completed:false,status:'starting',pending:null,collected:0,
    deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,completionReceiptsWritten:0,completionReceiptsReused:0,
    acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0};
  try{
    need(typeof collectGeneration==='function'&&typeof readPinnedGenerations==='function'
      &&typeof readCompletionPinnedGenerations==='function','capabilities');
    await state.assertLease(lease);let observed=await read(storage,UAE_RETENTION_QUEUE),value=queue(observed);report.pending=value.items.length;
    for(const item of [...value.items]){
      await state.assertLease(lease);const saved=await read(storage,ROOT+item.id+'.json');
      need(saved.found&&saved.sha256===item.taskSha256&&saved.value.kind==='uae-retirement-task-v1'
        &&saved.value.market==='uae'&&same(saved.value.reference,item.reference),'task');
      const witness=saved.value;
      need(witness.publication?.intent?.value?.status==='committed'
        &&witness.publication.intent.value.acceptedSha256===witness.publication.accepted?.sha256
        &&same(witness.previousAccepted,witness.publication.intent.value.previous),'witness');
      need(!Object.hasOwn(witness,'retirementReason')
        &&!Object.hasOwn(witness.publication.intent.value,'supersededCandidate')
        &&!Object.hasOwn(witness.publication.intent.value,'supersededAncestor')
        &&witness.previousAccepted.value?.rollback&&same(witness.reference,witness.previousAccepted.value.rollback),'witness');
      const assertUnreferenced=async({completionPins=false}={})=>{
        await state.assertLease(lease);
        const accepted=await state.read('accepted'),intent=await state.read('intent');
        const pinned=await (completionPins?readCompletionPinnedGenerations:readPinnedGenerations)();
        need(accepted.found&&accepted.value.revision>=witness.publication.accepted.value.revision,'state_older');
        const protectedState=protectedUaeReferences({accepted,intent,pinned});
        const generationId=item.reference.generationId;
        if(protectedState.generationIds.includes(generationId)){
          // Explain a refusal using only this exact observation. Never reread,
          // evict readers, change the checkpoint or expose a storage key.
          report.protection={generationId,completionPins,
            current:accepted.value.current?.generationId===generationId,
            rollback:accepted.value.rollback?.generationId===generationId,
            prepared:protectedUaeReferences({intent}).generationIds.includes(generationId),
            reader:pinned.some(pin=>(typeof pin==='string'?pin:pin.generationId)===generationId)};
        }
        need(!protectedState.generationIds.includes(generationId),'protected');
        // State reads and reader-pin observations may take time. Every next
        // delete, receipt or queue CAS requires authority after those reads.
        await state.assertLease(lease);
        return protectedState;
      };
      await assertUnreferenced();
      const completionKey=COMPLETION_ROOT+item.id+'.json',prior=await read(storage,completionKey);
      if(prior.found){
        completion(prior.value,item);report.completionReceiptsReused++;
      }else{
        report.stage='generation_collection';
        const result=collection(await collectGeneration({reference:item.reference,witness,assertUnreferenced}),item.reference);
        for(const key of counts)report[key]+=result[key];
        await assertUnreferenced({completionPins:true});report.stage='completion_checkpoint';
        // A completed collector may retain protected source objects. This
        // receipt proves this generation retirement, not source deletion or
        // authority to revisit that source after its references change.
        const value={version:1,kind:'uae-retirement-completion-v1',market:'uae',taskId:item.id,
          taskSha256:item.taskSha256,reference:item.reference,result};
        completion((await write(storage,completionKey,prior,value)).value,item);
        report.completionReceiptsWritten++;
      }
      await assertUnreferenced({completionPins:true});report.stage='queue_checkpoint';
      observed=await read(storage,UAE_RETENTION_QUEUE);value=queue(observed);
      need(value.items.some(row=>same(row,item)),'queue_changed');
      observed=await write(storage,UAE_RETENTION_QUEUE,observed,{...value,revision:value.revision+1,items:value.items.filter(row=>row.id!==item.id)});
      value=queue(observed);report.collected++;report.pending=value.items.length;
      // The task and its separate immutable completion receipt survive queue
      // pruning. Reusing that receipt never recounts earlier deletions.
      await onProgress({...report});
    }
    report.completed=true;report.status='complete';report.stage='complete';
  }catch(error){report.status='needs_reconciliation';Object.assign(report,uaeRetentionFailure(error));}
  return report;
}
