import {koreaStateDigest,validateKoreaGenerationReference} from './korea-state.mjs';
import {validateKoreaCompleteSourceReference} from './korea-source-reuse.mjs';

// Native read-only audit 47295054792 found one 10000-KRW source row that the
// earlier builder treated as 100000000 KRW. The rejected generation was staged
// under the retained runtime and has never been accepted for serving.
export const KOREA_REJECTED_BOOTSTRAP = Object.freeze({
  generationId:'gen_korea_47286666889_1',
  manifestSha256:'ad5139b4adcdfab5c19992be8feda79a6447cc24ccfd402d7d02539248abd61e',
});
export const KOREA_BOOTSTRAP_PRICE_AUDIT = Object.freeze({
  runId:'47295054792',metricsSha256:'78e557f055a87675c73c36cef01a9df09d83b3d16d1ea819eb100f611a21f259',
  sourceRunId:'47272826473',sourceAttempt:'1',sourceProducerSha:'889dc15f294f1cfa438892f1a012339bd9a7f4d5',
  sourceReceiptSha256:'0680609432e43b2abb811b3bd1df6bb39b05b7267259097f873f43761c4cd042',
  archiveReceiptSha256:'7de2d568ae777f4300b007eb49203ff786fb1a239303e69ab4ea980a84792d01',
  sourceObservedAt:'2026-12-04T06:30:04.800Z',sourceRows:120880,rows:120876,affectedRows:1,
  runtimeSha:'a2305966a5144be2aa3410a3826520bc63b785d4',
});
const need=(value,code)=>{if(!value)throw Error('korea_bootstrap_replacement_'+code);};
const same=(a,b)=>koreaStateDigest(a)===koreaStateDigest(b);
const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;

// Reject the generation ID even if someone substitutes its manifest hash.
export const isRejectedKoreaBootstrap=reference=>reference?.generationId===KOREA_REJECTED_BOOTSTRAP.generationId;

export function checkedKoreaBootstrapReplacement({accepted,intent,plan}) {
  const old=intent?.value?.candidate,audit=KOREA_BOOTSTRAP_PRICE_AUDIT;
  need(accepted?.found===false&&accepted.value===null,'accepted');
  need(intent?.found===true&&intent.value.status==='prepared'&&intent.value.transition==='publish'
    &&intent.value.previous?.found===false&&intent.value.previous.value===null&&!intent.value.supersededCandidate,'intent');
  validateKoreaGenerationReference(old);
  need(same(pair(old),KOREA_REJECTED_BOOTSTRAP)&&old.owner?.runId==='47286666889'
    &&old.owner.attempt==='1'&&old.owner.revision==='535b27298a0f155db7bafb6bba410fb3467e8101','candidate');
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
  onProgress({phase:'korea_bootstrap_price_replacement_started',rejectedGenerationId:old.generationId,
    sourceRows:KOREA_BOOTSTRAP_PRICE_AUDIT.sourceRows,affectedSourceRows:KOREA_BOOTSTRAP_PRICE_AUDIT.affectedRows});
  const prepared=await prepare({sourceReference:plan.bootstrapSourceArchive});
  need(prepared?.sourceRows===KOREA_BOOTSTRAP_PRICE_AUDIT.sourceRows&&prepared.rows===KOREA_BOOTSTRAP_PRICE_AUDIT.rows,'counts');
  need(prepared.manifest?.reconciliation?.paidPriceVerifiedRows===prepared.rows
    &&prepared.manifest.reconciliation.belowLegacyThresholdRows===KOREA_BOOTSTRAP_PRICE_AUDIT.affectedRows,'price_verification');
  await assertPending(intent);
  checkedKoreaBootstrapHost(await observeDormant(),old);
  const replaced=await run(()=>state.replacePreparedBootstrap({lease,intent,candidate:prepared.reference,nonce,expectedCandidate:old}));
  await assertPending(replaced);
  onProgress({phase:'korea_bootstrap_price_replacement_prepared',generationId:prepared.reference.generationId,
    manifestSha256:prepared.reference.manifestSha256,rejectedGenerationId:old.generationId});
  return {intent:replaced,prepared};
}
