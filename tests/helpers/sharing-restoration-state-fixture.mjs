// Synthetic state transitions only. No host, supplier, production or messenger calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState} from '../../scripts/catalog-next/china-state.mjs';
import {SHARING_RESTORATION_EXACT_SOURCE_PROOF, SHARING_RESTORATION_RETAINED_RUNTIME,
  SHARING_RESTORATION_RETAINED_IMAGE} from '../../scripts/catalog-next/sharing-restoration-code-scope.mjs';
import {SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME, SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE}
  from '../../scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs';
import {SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME, SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE}
  from '../../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {selectionAcceptanceEvidence} from './selection-state-acceptance-fixture.mjs';
import {miniAcceptanceEvidence} from './japan-mini-related-count-state-fixture.mjs';
export {miniAcceptanceEvidence as sharingRestorationAcceptanceEvidence} from './japan-mini-related-count-state-fixture.mjs';
export const sharingRestorationStateHash=value=>createHash('sha256').update(value).digest('hex');
const hash=sharingRestorationStateHash;
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const digest=value=>hash(JSON.stringify(ordered(value)));
const empty=()=>({found:false,etag:null,sha256:null,value:null});
export const SHARING_RESTORATION_STATE_CHECKED_AT='2026-11-28T12:00:00.000Z';
export const SHARING_RESTORATION_STATE_EXPIRES_AT='2026-11-28T13:00:00Z';
export async function sharingRestorationStateFixture({candidateImage='sha256:'+hash('synthetic sharing restoration candidate image')}={}){
 const values=new Map(),writes=[];let sequence=0;
 const control={beforeWrite:null,now:SHARING_RESTORATION_STATE_CHECKED_AT};
 const storage={
  async read(name){return structuredClone(values.get(name)??empty());},
  async compareAndSwap(name,previous,value){
   if(control.beforeWrite)await control.beforeWrite(name,previous,value);
   assert.equal((values.get(name)??empty()).etag,previous.etag,'synthetic conditional conflict');
   values.set(name,{found:true,etag:'"sharing-restoration-test-'+ ++sequence+'"',sha256:digest(value),value:structuredClone(value)});
   writes.push({name,previous:structuredClone(previous),value:structuredClone(value)});
  },
 };
 const state=createChinaState({storage,now:()=>control.now});
 const owner={runId:'104',attempt:'1',revision:'1'.repeat(40)},nonce='b'.repeat(32);
 const current={market:'china',generationId:'gen_china_104_1',owner,receiptSha256:hash('synthetic receipt'),
  sourceDescriptorSha256:hash('synthetic source'),generationManifestSha256:hash('synthetic manifest'),sourceCursor:100,
  sourceObservedAt:'2026-11-28T11:59:00.000Z',runtimeSha:SHARING_RESTORATION_RETAINED_RUNTIME,
  pricingRuntimeSha:'c'.repeat(40),imageId:SHARING_RESTORATION_RETAINED_IMAGE};
 const initialNonce='a'.repeat(32),expiresAt=SHARING_RESTORATION_STATE_EXPIRES_AT;
 const initialLease=await state.acquireLease({previous:empty(),owner,nonce:initialNonce,expiresAt});
 const preceding={...current,runtimeSha:SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME,imageId:SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE};
 const earlier=await state.commit({lease:initialLease,
  ...await state.reserve({lease:initialLease,previous:empty(),previousIntent:empty(),candidate:preceding}),
  evidence:selectionAcceptanceEvidence(preceding,initialNonce)});
 await state.releaseLease({lease:initialLease});
 // Accept the original R2 before R4 so the complete predecessor receipts survive.
 const r2={...current,runtimeSha:SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME,imageId:SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE};
 const r2Nonce='e'.repeat(32),r2Lease=await state.acquireLease({previous:await state.read('lease'),owner,nonce:r2Nonce,expiresAt});
 const r2Accepted=await state.commit({lease:r2Lease,
  ...await state.reserve({lease:r2Lease,previous:earlier.accepted,previousIntent:earlier.intent,candidate:r2,transition:'code-update'}),
  evidence:miniAcceptanceEvidence(r2,r2Nonce,earlier.accepted)});
 await state.releaseLease({lease:r2Lease});
 const retainedNonce='c'.repeat(32),retainedLease=await state.acquireLease({previous:await state.read('lease'),owner,nonce:retainedNonce,expiresAt});
 const first=await state.commit({lease:retainedLease,
  ...await state.reserve({lease:retainedLease,previous:r2Accepted.accepted,previousIntent:r2Accepted.intent,candidate:current,transition:'code-update'}),
  evidence:miniAcceptanceEvidence(current,retainedNonce,r2Accepted.accepted)});
 await state.releaseLease({lease:retainedLease});
 const lease=await state.acquireLease({previous:await state.read('lease'),owner,nonce,expiresAt});
 const candidate={...current,runtimeSha:SHARING_RESTORATION_EXACT_SOURCE_PROOF.runtimeSha,imageId:candidateImage};
 const staged=await state.reserve({lease,previous:first.accepted,previousIntent:first.intent,candidate,transition:'code-update'});
 return {state,storage,control,writes,owner,nonce,current,candidate,first,r2Accepted,earlier,lease,staged,
  evidence:miniAcceptanceEvidence(candidate,nonce,first.accepted)};
}
