// Synthetic offline state transitions only. No host, supplier or production calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState} from '../../scripts/catalog-next/china-state.mjs';
import {JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME,
  JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE} from '../../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';
import {selectionAcceptanceEvidence} from './selection-state-acceptance-fixture.mjs';
import {miniRelatedCountLiveReport} from './japan-mini-related-count-live-fixture.mjs';

export const miniStateHash=value=>createHash('sha256').update(value).digest('hex');
const hash=miniStateHash;
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const digest=value=>hash(JSON.stringify(ordered(value)));
const empty=()=>({found:false,etag:null,sha256:null,value:null});
export const MINI_STATE_CHECKED_AT='2026-11-28T12:00:00.000Z';
export const MINI_STATE_EXPIRES_AT='2026-11-28T13:00:00Z';
const timing={timingPolicy:'japan-functional-observed-timing-v1',speedGateRequired:false,speedPassed:null,timingObserved:true};

export function miniAcceptanceEvidence(reference,nonce,previous,change=()=>{}) {
  const speed={...miniRelatedCountLiveReport(MINI_STATE_CHECKED_AT),release:reference.runtimeSha,nonce,
    generationManifestSha256:reference.generationManifestSha256,oracleSha256:hash('synthetic retained oracle')};
  for (const row of speed.checks.health) row.releaseSha=reference.runtimeSha;
  const receipt={version:1,kind:'china-host-acceptance-v1',release:reference.runtimeSha,
    pricingRuntimeSha:reference.pricingRuntimeSha,generationId:reference.generationId,
    generationManifestSha256:reference.generationManifestSha256,privateGenerationReceiptSha256:reference.receiptSha256,
    sourceDescriptorSha256:reference.sourceDescriptorSha256,sourceCursor:reference.sourceCursor,
    sourceObservedAt:reference.sourceObservedAt,imageId:reference.imageId,nonce,acceptedAt:MINI_STATE_CHECKED_AT,
    retainedContainerId:hash('synthetic retained container'),transition:'code-update',previousAcceptedETag:previous.etag,
    previousAcceptedStateSha256:previous.sha256,retainedRuntimeSha:previous.value.current.runtimeSha,
    retainedImageId:previous.value.current.imageId,acceptancePolicy:timing.timingPolicy,
    countAcceptance:'japan-source-count-v1',codeScope:'catalog-japan-stability-v1'};
  change({speed,receipt});
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  const details={version:1,kind:'japan-code-browser-details-v1',release:reference.runtimeSha,nonce,passed:true,
    generationManifestSha256:reference.generationManifestSha256,precedingSpeedReportSha256:hash(browserSpeedBytes),
    ...timing,countAcceptance:'japan-source-count-v1',retainedChinaOraclePassed:true,
    unrelatedBrowserBenchmarksExecuted:false,oracleSha256:hash('synthetic retained oracle'),
    japanReportBase64:browserSpeedBytes.toString('base64'),japanReportSha256:hash(browserSpeedBytes)};
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  receipt.browser={release:reference.runtimeSha,nonce,passed:true,functionalPassed:true,...timing,
    countAcceptance:'japan-source-count-v1',reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes])),
    speedReportSha256:hash(browserSpeedBytes),detailsReportSha256:hash(browserDetailsBytes)};
  const bytes=Buffer.from(JSON.stringify(receipt));
  return {hostReceiptBase64:bytes.toString('base64'),hostReceiptSha256:hash(bytes),browserSpeedBytes,browserDetailsBytes};
}

export async function miniStateFixture() {
  const values=new Map(),writes=[];let sequence=0;
  const control={beforeWrite:null,now:MINI_STATE_CHECKED_AT};
  const storage={
    async read(name){return structuredClone(values.get(name)??empty());},
    async compareAndSwap(name,previous,value){
      if(control.beforeWrite)await control.beforeWrite(name,previous,value);
      assert.equal((values.get(name)??empty()).etag,previous.etag,'synthetic conditional conflict');
      values.set(name,{found:true,etag:'"mini-test-'+ ++sequence+'"',sha256:digest(value),value:structuredClone(value)});
      writes.push({name,previous:structuredClone(previous),value:structuredClone(value)});
    },
  };
  const state=createChinaState({storage,now:()=>control.now});
  const owner={runId:'103',attempt:'1',revision:'1'.repeat(40)},nonce='b'.repeat(32);
  const current={market:'china',generationId:'gen_china_103_1',owner,receiptSha256:hash('synthetic receipt'),
    sourceDescriptorSha256:hash('synthetic source'),generationManifestSha256:hash('synthetic manifest'),sourceCursor:100,
    sourceObservedAt:'2026-11-28T11:59:00.000Z',runtimeSha:JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME,
    pricingRuntimeSha:'c'.repeat(40),imageId:JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE};
  const initialNonce='a'.repeat(32),expiresAt=MINI_STATE_EXPIRES_AT;
  const initialLease=await state.acquireLease({previous:empty(),owner,nonce:initialNonce,expiresAt});
  const first=await state.commit({lease:initialLease,
    ...await state.reserve({lease:initialLease,previous:empty(),previousIntent:empty(),candidate:current}),
    evidence:selectionAcceptanceEvidence(current,initialNonce)});
  await state.releaseLease({lease:initialLease});
  const lease=await state.acquireLease({previous:await state.read('lease'),owner,nonce,expiresAt});
  const candidate={...current,runtimeSha:JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha,
    imageId:'sha256:'+hash('synthetic MINI count candidate-image')};
  const staged=await state.reserve({lease,previous:first.accepted,previousIntent:first.intent,candidate,transition:'code-update'});
  return {state,storage,control,writes,owner,nonce,current,candidate,first,lease,staged,
    evidence:miniAcceptanceEvidence(candidate,nonce,first.accepted)};
}
