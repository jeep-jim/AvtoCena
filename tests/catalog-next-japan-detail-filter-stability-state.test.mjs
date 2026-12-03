import {JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE} from '../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {inspectChinaPublicationState,validateChinaGenerationReference,validateChinaAcceptedState} from '../scripts/catalog-next/china-state.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE,
  JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF,SELECTION_USABILITY_RETAINED_IMAGE,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF,SELECTION_ENTRY_RETAINED_IMAGE} from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {sharingRestorationStateFixture,SHARING_RESTORATION_STATE_EXPIRES_AT}
  from './helpers/sharing-restoration-state-fixture.mjs';
import {miniAcceptanceEvidence} from './helpers/japan-mini-related-count-state-fixture.mjs';
import {selectionUsabilityLiveReport} from './helpers/selection-entry-fixture.mjs';
import {japanChassisReliabilityLiveReport,chassisReliabilityHash as hash} from './helpers/japan-chassis-reliability-fixture.mjs';
import {selectionAcceptanceEvidence} from './helpers/selection-state-acceptance-fixture.mjs';
import * as japanPolicies from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {PRIVACY_UI_RETAINED_RUNTIME,PRIVACY_UI_RETAINED_IMAGE} from '../scripts/catalog-next/privacy-ui-code-scope.mjs';

import {japanDetailFilterStabilityStateFixture as fixture,japanDetailFilterStabilityEvidence as evidence} from './helpers/japan-detail-filter-stability-state-fixture.mjs';

const codeReceiptFields=['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag',
  'previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId'];
function changeReceipt(reference,change){
  const copy=structuredClone(reference),receipt=JSON.parse(Buffer.from(copy.proof.hostReceiptBase64,'base64'));
  change(receipt,copy);const bytes=Buffer.from(JSON.stringify(receipt));
  Object.assign(copy.proof,{hostReceiptBase64:bytes.toString('base64'),hostReceiptSha256:hash(bytes)});return copy;
}
function generationReceipt(receipt){
  for(const key of codeReceiptFields)delete receipt[key];
  for(const key of ['countAcceptance','timingPolicy','speedGateRequired','timingObserved'])delete receipt.browser[key];
  receipt.browser.speedPassed=true;
}

test('new runtime cannot borrow any generic legacy tuple or omit its code receipt policy fields',async()=>{
  const f=await sharingRestorationStateFixture();
  const reference=changeReceipt(f.first.accepted.value.current,(receipt,copy)=>{
    copy.runtimeSha=receipt.release=receipt.browser.release=JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha;
    receipt.retainedRuntimeSha=JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME;
    receipt.retainedImageId=JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE;
  });
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  const legacyTuples=['SOURCE_COUNT','MODEL_CURSOR','SOURCE_PRICE_ORDER','CATALOG_UI'].map(name=>[
    japanPolicies['JAPAN_STABILITY_'+name+'_RETAINED_RUNTIME'],japanPolicies['JAPAN_STABILITY_'+name+'_RETAINED_IMAGE']]);
  legacyTuples.push([PRIVACY_UI_RETAINED_RUNTIME,PRIVACY_UI_RETAINED_IMAGE]);
  const mutations=[...legacyTuples.map(([runtime,image])=>receipt=>{
    receipt.retainedRuntimeSha=runtime;receipt.retainedImageId=image;
  }),receipt=>{receipt.retainedRuntimeSha=japanPolicies.JAPAN_STABILITY_EXACT_COUNT_RETAINED_RUNTIME;
    receipt.countAcceptance=receipt.browser.countAcceptance=japanPolicies.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY;},
    ...['transition','codeScope','acceptancePolicy','countAcceptance','retainedRuntimeSha','retainedImageId'].map(key=>receipt=>delete receipt[key])];
  for(const mutate of mutations)assert.throws(()=>validateChinaGenerationReference(changeReceipt(reference,mutate),
    {requireAccepted:true}),/china_state_detail_filter_code_receipt/);
  for(const key of ['previousAcceptedETag','previousAcceptedStateSha256'])assert.throws(()=>validateChinaGenerationReference(
    changeReceipt(reference,receipt=>delete receipt[key]),{requireAccepted:true}),/china_state_code_update_host_binding/);
});

test('unbound new runtime rejects both a code receipt and an ordinary generation receipt',async()=>{
  const scopeUrl=new URL('../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs',import.meta.url);
  const sourceUrl=new URL('../scripts/catalog-next/china-state.mjs',import.meta.url);
  const unbound=Buffer.from((await fs.readFile(scopeUrl,'utf8')).replace(
    /^export const JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE = .*;$/m,
    "export const JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE = '__ACCEPTED_RELEASE96_IMAGE_REQUIRED__';")).toString('base64');
  const source=(await fs.readFile(sourceUrl,'utf8')).replace(/from\s+(['"])(\.{1,2}\/[^'"]+)\1/g,
    (_,quote,specifier)=>'from '+quote+new URL(specifier,sourceUrl).href+quote)
    .replace(scopeUrl.href,'data:text/javascript;base64,'+unbound);
  const isolated=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const f=await sharingRestorationStateFixture(),reference=changeReceipt(f.first.accepted.value.current,(receipt,copy)=>{
    copy.runtimeSha=receipt.release=receipt.browser.release=JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha;
  });
  for(const value of [reference,changeReceipt(reference,generationReceipt)])assert.throws(()=>
    isolated.validateChinaGenerationReference(value,{requireAccepted:true}),/china_state_detail_filter_unbound/);
});

test('detail/filter accepted receipt retains exactly accepted69 and its frozen actual96 image and preserves its complete historical acceptance proof',async()=>{
  const f=await fixture();
  assert.equal(f.current.runtimeSha,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME);
  assert.equal(f.current.imageId,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE);
  const historical=JSON.parse(Buffer.from(f.current.proof.hostReceiptBase64,'base64'));
  assert.equal(historical.retainedRuntimeSha,JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.retainedRuntime);
  assert.equal(historical.retainedImageId,JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE);
  const proof=evidence(f.candidate,f.nonce,f.previous.accepted),reference={...f.candidate,proof:{kind:'china-accepted-proof-v1',
    hostReceiptBase64:proof.hostReceiptBase64,hostReceiptSha256:proof.hostReceiptSha256}};
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  for(const change of [r=>r.retainedRuntimeSha=SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha,
    r=>r.retainedImageId=JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,
    r=>r.retainedRuntimeSha=SELECTION_ENTRY_EXACT_SOURCE_PROOF.retainedRuntime,
    r=>r.retainedImageId=SELECTION_ENTRY_RETAINED_IMAGE,
    r=>r.retainedRuntimeSha='4aa3867f83b1866d1f5f196c5cf9117d80b94103',
    r=>{r.retainedRuntimeSha='c07ba29700736c43514b655d79581a0603f85c0a';
      r.retainedImageId='sha256:67513c20f711952921f2a80a2ba71c5960e3ad98bf44e5357cdb1a5755bc4fb0';}]){
    const bad=structuredClone(reference),receipt=JSON.parse(Buffer.from(bad.proof.hostReceiptBase64,'base64'));
    change(receipt);const raw=Buffer.from(JSON.stringify(receipt));bad.proof.hostReceiptBase64=raw.toString('base64');bad.proof.hostReceiptSha256=hash(raw);
    assert.throws(()=>validateChinaGenerationReference(bad,{requireAccepted:true}),/detail_filter_code_receipt/);
  }
});

test('detail/filter commit requires MINI plus N BOX and separate GS6-bearing FIT evidence with exact runtime/nonce/oracle/generation',async()=>{
  const f=await fixture(),writes=f.writes.length;
  const before={accepted:await f.state.read('accepted'),intent:await f.state.read('intent'),lease:await f.state.read('lease')};
  const mutations=[{omitNbox:true},{omitFit:true},
    ...['nbox','fit'].flatMap(name=>['runtimeSha','nonceSha256','oracleSha256','generationManifestSha256'].map(key=>({
      change:reports=>reports[name][key]='0'.repeat(key==='runtimeSha'?40:64)}))),
    {change:({fit})=>fit.checks.directory[0].requiredCodePresent=false},
    {change:({fit})=>delete fit.checks.directory[1].requiredCodePresent},
    {change:({fit})=>fit.checks.scope='japan-honda-n-box-chassis'},
    {change:({fit})=>fit.checks.directory[0].complete=false},
    {change:({fit})=>fit.checks.directory[1].stale=true},
    {change:({fit})=>fit.checks.directory[1].codesCount++},
    {change:({fit})=>fit.publicRequests=5},{change:({fit})=>fit.productionMutations=1},
    {change:({fit})=>fit.directSupplierApiRequests=1},
    {change:({speed})=>speed.checks.cases[0].title='BMW MINI'},
    {change:({speed})=>speed.nonce='0'.repeat(32)},
    {change:({receipt})=>receipt.retainedImageId=SELECTION_ENTRY_RETAINED_IMAGE},
  ];
  for(const options of mutations){
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.previous.accepted,options)}));
    assert.equal(f.writes.length,writes);
    assert.deepEqual({accepted:await f.state.read('accepted'),intent:await f.state.read('intent'),lease:await f.state.read('lease')},before);
  }
  const done=await f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.previous.accepted)});
  assert.equal(inspectChinaPublicationState(done).status,'resolved');
  assert.equal(done.accepted.value.current.runtimeSha,JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(done.accepted.value.rollback,f.current);
  for(const key of ['market','generationId','owner','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'sourceCursor','sourceObservedAt','pricingRuntimeSha'])assert.deepEqual(done.accepted.value.current[key],f.current[key],key);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease:f.lease});assert.equal((await f.state.read('lease')).value.status,'released');
});

test('bound successor permits the next ordinary China generation while stripped code claims cannot authorize the same generation',async()=>{
  const f=await fixture(),done=await f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.previous.accepted)});
  const stripped=structuredClone(done.accepted.value);
  stripped.current=changeReceipt(stripped.current,generationReceipt);
  assert.throws(()=>validateChinaAcceptedState(stripped),/china_state_rollback_identity/);
  await f.state.releaseLease({lease:f.lease});
  const owner={...f.owner,runId:'105'},nonce='9'.repeat(32),lease=await f.state.acquireLease({previous:await f.state.read('lease'),
    owner,nonce,expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  const candidate={...f.candidate,owner,generationId:'gen_china_105_1',sourceCursor:f.candidate.sourceCursor+1,
    generationManifestSha256:hash('synthetic next daily manifest'),receiptSha256:hash('synthetic next daily receipt'),
    sourceDescriptorSha256:hash('synthetic next daily source')};
  const staged=await f.state.reserve({lease,previous:done.accepted,previousIntent:done.intent,candidate});
  const next=await f.state.commit({lease,...staged,evidence:selectionAcceptanceEvidence(candidate,nonce)});
  assert.equal(inspectChinaPublicationState(next).status,'resolved');
  assert.equal(next.accepted.value.current.runtimeSha,f.candidate.runtimeSha);
  assert.equal(next.accepted.value.current.imageId,f.candidate.imageId);
  assert.equal(next.accepted.value.current.generationId,'gen_china_105_1');
  assert.deepEqual(next.accepted.value.rollback,done.accepted.value.current);
  const receipt=JSON.parse(Buffer.from(next.accepted.value.current.proof.hostReceiptBase64,'base64'));
  for(const key of codeReceiptFields)assert.equal(Object.hasOwn(receipt,key),false,key);
  await f.state.releaseLease({lease});assert.equal((await f.state.read('lease')).value.status,'released');
});
