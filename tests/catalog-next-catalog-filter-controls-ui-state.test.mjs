import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {inspectChinaPublicationState,validateChinaGenerationReference,validateChinaAcceptedState} from '../scripts/catalog-next/china-state.mjs';
import {CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME,CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE,
  CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE} from '../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {sharingRestorationStateFixture,SHARING_RESTORATION_STATE_EXPIRES_AT} from './helpers/sharing-restoration-state-fixture.mjs';
import {catalogFilterControlsUiStateFixture as fixture,catalogFilterControlsUiEvidence as evidence} from './helpers/catalog-filter-controls-ui-state-fixture.mjs';
import {selectionAcceptanceEvidence} from './helpers/selection-state-acceptance-fixture.mjs';
import {chassisReliabilityHash as hash} from './helpers/japan-chassis-reliability-fixture.mjs';
import * as policies from '../scripts/catalog-next/japan-stability-code-scope.mjs';

const codeFields=['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag',
  'previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId'];
function changed(reference,mutate){
  const copy=structuredClone(reference),receipt=JSON.parse(Buffer.from(copy.proof.hostReceiptBase64,'base64'));
  mutate(receipt,copy);const raw=Buffer.from(JSON.stringify(receipt));
  Object.assign(copy.proof,{hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw)});return copy;
}
function ordinary(receipt){
  for(const key of codeFields)delete receipt[key];
  for(const key of ['countAcceptance','timingPolicy','speedGateRequired','timingObserved'])delete receipt.browser[key];
  receipt.browser.speedPassed=true;
}

test('UI code receipt cannot borrow a historical policy tuple or omit code-binding fields',async()=>{
  const f=await sharingRestorationStateFixture();
  const reference=changed(f.first.accepted.value.current,(receipt,copy)=>{
    copy.runtimeSha=receipt.release=receipt.browser.release=CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha;
    receipt.retainedRuntimeSha=CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME;receipt.retainedImageId=CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE;
  });
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  const tuples=['SOURCE_COUNT','MODEL_CURSOR','SOURCE_PRICE_ORDER','CATALOG_UI'].map(name=>[
    policies['JAPAN_STABILITY_'+name+'_RETAINED_RUNTIME'],policies['JAPAN_STABILITY_'+name+'_RETAINED_IMAGE']]);
  tuples.push([JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE]);
  for(const mutate of [...tuples.map(([runtime,image])=>receipt=>{receipt.retainedRuntimeSha=runtime;receipt.retainedImageId=image;}),
    ...['transition','codeScope','acceptancePolicy','countAcceptance','retainedRuntimeSha','retainedImageId'].map(key=>receipt=>delete receipt[key])])
    assert.throws(()=>validateChinaGenerationReference(changed(reference,mutate),{requireAccepted:true}),/china_state_filter_controls_ui_code_receipt/);
  for(const key of ['previousAcceptedETag','previousAcceptedStateSha256'])
    assert.throws(()=>validateChinaGenerationReference(changed(reference,r=>delete r[key]),{requireAccepted:true}),/china_state_code_update_host_binding/);
});

test('an unbound UI source rejects both code and ordinary generation receipts before historical alternatives',async()=>{
  const scopeUrl=new URL('../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs',import.meta.url);
  const sourceUrl=new URL('../scripts/catalog-next/china-state.mjs',import.meta.url);
  const raw=(await fs.readFile(scopeUrl,'utf8')).replace(/^export const CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE = .*;$/m,
    "export const CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE = '__ACCEPTED_RELEASE97_IMAGE_REQUIRED__';");
  const source=(await fs.readFile(sourceUrl,'utf8')).replace(/from\s+(['"])(\.{1,2}\/[^'"]+)\1/g,
    (_,quote,specifier)=>'from '+quote+new URL(specifier,sourceUrl).href+quote)
    .replace(scopeUrl.href,'data:text/javascript;base64,'+Buffer.from(raw).toString('base64'));
  const isolated=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const f=await sharingRestorationStateFixture(),reference=changed(f.first.accepted.value.current,(r,c)=>{
    c.runtimeSha=r.release=r.browser.release=CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha;
  });
  for(const value of [reference,changed(reference,ordinary)])assert.throws(()=>
    isolated.validateChinaGenerationReference(value,{requireAccepted:true}),/china_state_filter_controls_ui_unbound/);
});

test('UI acceptance preserves exact7362 rollback, source/pricing state and MINI/N BOX/FIT binding with one accepted CAS',async()=>{
  const f=await fixture();
  assert.equal(f.current.runtimeSha,CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME);
  assert.equal(f.current.imageId,CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE);
  const historical=JSON.parse(Buffer.from(f.current.proof.hostReceiptBase64,'base64'));
  assert.equal(historical.retainedRuntimeSha,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME);
  assert.equal(historical.retainedImageId,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE);
  const writes=f.writes.length,before={accepted:await f.state.read('accepted'),intent:await f.state.read('intent'),lease:await f.state.read('lease')};
  for(const options of [{omitNbox:true},{omitFit:true},
    ...['nbox','fit'].flatMap(name=>['runtimeSha','nonceSha256','oracleSha256','generationManifestSha256'].map(key=>({
      change:reports=>reports[name][key]='0'.repeat(key==='runtimeSha'?40:64)}))),
    {change:({fit})=>fit.checks.directory[0].requiredCodePresent=false},
    {change:({speed})=>speed.checks.cases[0].title='BMW MINI'},
    {change:({receipt})=>receipt.retainedImageId=JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE}]){
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.previous.accepted,options)}));
    assert.equal(f.writes.length,writes);
    assert.deepEqual({accepted:await f.state.read('accepted'),intent:await f.state.read('intent'),lease:await f.state.read('lease')},before);
  }
  const done=await f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.previous.accepted)});
  assert.equal(inspectChinaPublicationState(done).status,'resolved');
  assert.equal(done.accepted.value.current.runtimeSha,CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(done.accepted.value.rollback,f.current);
  for(const key of ['market','generationId','owner','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'sourceCursor','sourceObservedAt','pricingRuntimeSha'])assert.deepEqual(done.accepted.value.current[key],f.current[key],key);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease:f.lease});assert.equal((await f.state.read('lease')).value.status,'released');
});

test('UI runtime permits a later ordinary generation but stripping code claims cannot authorize the same generation',async()=>{
  const f=await fixture(),done=await f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.previous.accepted)});
  const stripped=structuredClone(done.accepted.value);stripped.current=changed(stripped.current,ordinary);
  assert.throws(()=>validateChinaAcceptedState(stripped),/china_state_rollback_identity/);
  await f.state.releaseLease({lease:f.lease});
  const owner={...f.owner,runId:'105'},nonce='9'.repeat(32),lease=await f.state.acquireLease({previous:await f.state.read('lease'),
    owner,nonce,expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  const candidate={...f.candidate,owner,generationId:'gen_china_105_1',sourceCursor:f.candidate.sourceCursor+1,
    generationManifestSha256:hash('synthetic UI next daily manifest'),receiptSha256:hash('synthetic UI next daily receipt'),
    sourceDescriptorSha256:hash('synthetic UI next daily source')};
  const staged=await f.state.reserve({lease,previous:done.accepted,previousIntent:done.intent,candidate});
  const next=await f.state.commit({lease,...staged,evidence:selectionAcceptanceEvidence(candidate,nonce)});
  assert.equal(inspectChinaPublicationState(next).status,'resolved');
  assert.equal(next.accepted.value.current.runtimeSha,f.candidate.runtimeSha);assert.equal(next.accepted.value.current.imageId,f.candidate.imageId);
  assert.equal(next.accepted.value.current.generationId,'gen_china_105_1');assert.deepEqual(next.accepted.value.rollback,done.accepted.value.current);
  const receipt=JSON.parse(Buffer.from(next.accepted.value.current.proof.hostReceiptBase64,'base64'));
  for(const key of codeFields)assert.equal(Object.hasOwn(receipt,key),false,key);
  await f.state.releaseLease({lease});assert.equal((await f.state.read('lease')).value.status,'released');
});
