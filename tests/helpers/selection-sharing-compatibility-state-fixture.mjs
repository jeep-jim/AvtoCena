// Synthetic offline state transitions only. No host, supplier or production calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState} from '../../scripts/catalog-next/china-state.mjs';
import {SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME,
  SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE} from '../../scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs';
import {selectionAcceptanceEvidence} from './selection-state-acceptance-fixture.mjs';
import {miniAcceptanceEvidence} from './japan-mini-related-count-state-fixture.mjs';
import {SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME, SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE}
  from '../../scripts/catalog-next/selection-social-preview-code-scope.mjs';
export {miniAcceptanceEvidence as selectionCompatibilityAcceptanceEvidence} from './japan-mini-related-count-state-fixture.mjs';

export const selectionCompatibilityStateHash=value=>createHash('sha256').update(value).digest('hex');
const hash=selectionCompatibilityStateHash;
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const digest=value=>hash(JSON.stringify(ordered(value)));
const empty=()=>({found:false,etag:null,sha256:null,value:null});
export const SELECTION_COMPATIBILITY_STATE_CHECKED_AT='2026-11-28T12:00:00.000Z';
export const SELECTION_COMPATIBILITY_STATE_EXPIRES_AT='2026-11-28T13:00:00Z';

export async function selectionCompatibilityStateFixture() {
  const values=new Map(),writes=[];let sequence=0;
  const control={beforeWrite:null,now:SELECTION_COMPATIBILITY_STATE_CHECKED_AT};
  const storage={
    async read(name){return structuredClone(values.get(name)??empty());},
    async compareAndSwap(name,previous,value){
      if(control.beforeWrite)await control.beforeWrite(name,previous,value);
      assert.equal((values.get(name)??empty()).etag,previous.etag,'synthetic conditional conflict');
      values.set(name,{found:true,etag:'"selection-compatibility-test-'+ ++sequence+'"',sha256:digest(value),value:structuredClone(value)});
      writes.push({name,previous:structuredClone(previous),value:structuredClone(value)});
    },
  };
  const state=createChinaState({storage,now:()=>control.now});
  const owner={runId:'103',attempt:'1',revision:'1'.repeat(40)},nonce='b'.repeat(32);
  const current={market:'china',generationId:'gen_china_103_1',owner,receiptSha256:hash('synthetic receipt'),
    sourceDescriptorSha256:hash('synthetic source'),generationManifestSha256:hash('synthetic manifest'),sourceCursor:100,
    sourceObservedAt:'2026-11-28T11:59:00.000Z',runtimeSha:SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME,
    pricingRuntimeSha:'c'.repeat(40),imageId:SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE};
  const initialNonce='a'.repeat(32),expiresAt=SELECTION_COMPATIBILITY_STATE_EXPIRES_AT;
  const initialLease=await state.acquireLease({previous:empty(),owner,nonce:initialNonce,expiresAt});
  const preceding={...current,runtimeSha:SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME,
    imageId:SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE};
  const earlier=await state.commit({lease:initialLease,
    ...await state.reserve({lease:initialLease,previous:empty(),previousIntent:empty(),candidate:preceding}),
    evidence:selectionAcceptanceEvidence(preceding,initialNonce)});
  await state.releaseLease({lease:initialLease});
  // Keep the accepted R2 code receipt, its retained MINI image and rollback history.
  const retainedNonce='c'.repeat(32);
  const retainedLease=await state.acquireLease({previous:await state.read('lease'),owner,nonce:retainedNonce,expiresAt});
  const first=await state.commit({lease:retainedLease,
    ...await state.reserve({lease:retainedLease,previous:earlier.accepted,previousIntent:earlier.intent,
      candidate:current,transition:'code-update'}),
    evidence:miniAcceptanceEvidence(current,retainedNonce,earlier.accepted)});
  await state.releaseLease({lease:retainedLease});
  const lease=await state.acquireLease({previous:await state.read('lease'),owner,nonce,expiresAt});
  const candidate={...current,runtimeSha:SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha,
    imageId:'sha256:'+hash('synthetic sharing compatibility candidate image')};
  const staged=await state.reserve({lease,previous:first.accepted,previousIntent:first.intent,candidate,transition:'code-update'});
  return {state,storage,control,writes,owner,nonce,current,candidate,first,lease,staged,
    evidence:miniAcceptanceEvidence(candidate,nonce,first.accepted)};
}
