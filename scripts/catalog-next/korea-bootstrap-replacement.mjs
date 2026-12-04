import {koreaStateDigest,validateKoreaGenerationReference,validateKoreaSupersededBootstrapReferences} from './korea-state.mjs';
import {validateKoreaCompleteSourceReference} from './korea-source-reuse.mjs';
import {KOREA_REJECTED_BOOTSTRAP,KOREA_REJECTED_SELLER_BOOTSTRAP,KOREA_BOOTSTRAP_PRICE_AUDIT,
  KOREA_BOOTSTRAP_SELLER_AUDIT,matchesKoreaAuditedBootstrap,isKoreaAuditedSellerBootstrapLineage} from './korea-bootstrap-audits.mjs';
export {KOREA_REJECTED_BOOTSTRAP,KOREA_REJECTED_SELLER_BOOTSTRAP,KOREA_BOOTSTRAP_PRICE_AUDIT,
  KOREA_BOOTSTRAP_SELLER_AUDIT} from './korea-bootstrap-audits.mjs';
const need=(value,code)=>{if(!value)throw Error('korea_bootstrap_replacement_'+code);};
const same=(a,b)=>koreaStateDigest(a)===koreaStateDigest(b);
const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;

// Reject the generation ID even if someone substitutes its manifest hash.
export const isRejectedKoreaBootstrap=reference=>[KOREA_REJECTED_BOOTSTRAP,KOREA_REJECTED_SELLER_BOOTSTRAP]
  .some(rejected=>reference?.generationId===rejected.generationId);

export function checkedKoreaBootstrapReplacement({accepted,intent,plan}) {
  const old=intent?.value?.candidate,audit=KOREA_BOOTSTRAP_PRICE_AUDIT;
  need(accepted?.found===false&&accepted.value===null,'accepted');
  need(intent?.found===true&&intent.value.status==='prepared'&&intent.value.transition==='publish'
    &&intent.value.previous?.found===false&&intent.value.previous.value===null&&!Object.hasOwn(intent.value,'supersededAncestor'),'intent');
  validateKoreaGenerationReference(old);
  const seller=old.generationId===KOREA_REJECTED_SELLER_BOOTSTRAP.generationId;
  const predecessors=validateKoreaSupersededBootstrapReferences(intent.value);
  need(seller?predecessors.length===1&&isKoreaAuditedSellerBootstrapLineage(old,predecessors[0])
    :predecessors.length===0,'intent');
  need(matchesKoreaAuditedBootstrap(old,seller?KOREA_REJECTED_SELLER_BOOTSTRAP:KOREA_REJECTED_BOOTSTRAP),'candidate');
  need(old.sourceRoot===`catalog/market-rebuild/v1/korea/runs/${audit.sourceRunId}/${audit.sourceAttempt}/source/`
    &&old.sourceReceiptSha256===audit.sourceReceiptSha256&&old.sourceObservedAt===audit.sourceObservedAt
    &&old.runtimeSha===audit.runtimeSha&&plan?.runtimeSha===audit.runtimeSha,'source');
  const archive=validateKoreaCompleteSourceReference(plan.bootstrapSourceArchive);
  need(archive.identity.runId===audit.sourceRunId&&archive.identity.attempt===audit.sourceAttempt
    &&archive.identity.producerSha===audit.sourceProducerSha&&archive.archiveReceiptSha256===audit.archiveReceiptSha256
    &&archive.pages===6044&&archive.count===audit.sourceRows,'archive');
  return old;
}

export function checkedKoreaBootstrapHost(observed,reference) {
  need(observed?.pointer?.rollback===null&&same(pair(observed.pointer.current),pair(reference)),'host');
  return observed;
}

/** Prepare all immutable bytes first, then replace only the exact rejected
 * private intent. Host installation follows through the ordinary resumable
 * path; this function cannot publish a runtime, delete data or call a supplier. */
export async function replaceRejectedKoreaBootstrap({accepted,intent,plan,state,lease,run,assertAuthority,
  observeDormant,prepare,nonce,onProgress=()=>{}}) {
  const old=checkedKoreaBootstrapReplacement({accepted,intent,plan});
  need(typeof run==='function'&&typeof assertAuthority==='function'&&typeof observeDormant==='function'
    &&typeof prepare==='function'&&typeof onProgress==='function','capabilities');
  const assertPending=async expected=>{
    await assertAuthority();
    const current=await state.read('accepted'),pending=await state.read('intent');
    need(current.found===false&&current.value===null,'accepted_changed');
    need(pending.found&&pending.etag===expected.etag&&pending.sha256===expected.sha256,'intent_changed');
    await assertAuthority();
  };
  await assertPending(intent);
  checkedKoreaBootstrapHost(await observeDormant(),old);
  const seller=old.generationId===KOREA_REJECTED_SELLER_BOOTSTRAP.generationId;
  onProgress({phase:seller?'korea_bootstrap_seller_replacement_started':'korea_bootstrap_price_replacement_started',
    rejectedGenerationId:old.generationId,sourceRows:KOREA_BOOTSTRAP_PRICE_AUDIT.sourceRows,
    ...(seller?{affectedSellerRows:KOREA_BOOTSTRAP_SELLER_AUDIT.affectedRows}
      :{affectedSourceRows:KOREA_BOOTSTRAP_PRICE_AUDIT.affectedRows})});
  const prepared=await prepare({sourceReference:plan.bootstrapSourceArchive});
  need(prepared?.sourceRows===KOREA_BOOTSTRAP_PRICE_AUDIT.sourceRows&&prepared.rows===KOREA_BOOTSTRAP_PRICE_AUDIT.rows,'counts');
  need(prepared.manifest?.reconciliation?.paidPriceVerifiedRows===prepared.rows
    &&prepared.manifest.reconciliation.belowLegacyThresholdRows===KOREA_BOOTSTRAP_PRICE_AUDIT.affectedRows,'price_verification');
  if(seller){
    const reconciliation=prepared.manifest.reconciliation;
    need(Number.isSafeInteger(reconciliation.sellerOnlyRows)&&reconciliation.sellerOnlyRows>=0
      &&reconciliation.sellerOnlyRows<=prepared.rows
      &&reconciliation.sellerStatusVerifiedRows===reconciliation.sellerOnlyRows,'seller_status_verification');
  }
  await assertPending(intent);
  checkedKoreaBootstrapHost(await observeDormant(),old);
  const replaced=await run(()=>state.replacePreparedBootstrap({lease,intent,candidate:prepared.reference,nonce,expectedCandidate:old}));
  await assertPending(replaced);
  onProgress({phase:seller?'korea_bootstrap_seller_replacement_prepared':'korea_bootstrap_price_replacement_prepared',generationId:prepared.reference.generationId,
    manifestSha256:prepared.reference.manifestSha256,rejectedGenerationId:old.generationId});
  return {intent:replaced,prepared};
}
