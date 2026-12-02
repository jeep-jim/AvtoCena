import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectChinaPublicationState,validateChinaGenerationReference} from '../scripts/catalog-next/china-state.mjs';
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE,
  JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF,SELECTION_USABILITY_RETAINED_IMAGE,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF,SELECTION_ENTRY_RETAINED_IMAGE} from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {sharingRestorationStateFixture,SHARING_RESTORATION_STATE_EXPIRES_AT}
  from './helpers/sharing-restoration-state-fixture.mjs';
import {miniAcceptanceEvidence} from './helpers/japan-mini-related-count-state-fixture.mjs';
import {selectionUsabilityLiveReport} from './helpers/selection-entry-fixture.mjs';
import {japanChassisReliabilityLiveReport,chassisReliabilityHash as hash} from './helpers/japan-chassis-reliability-fixture.mjs';

function evidence(reference,nonce,previous,{change=()=>{},omitNbox=false,omitFit=false,fitRequired=true}={}){
  const original=miniAcceptanceEvidence(reference,nonce,previous);
  const speed=JSON.parse(original.browserSpeedBytes),details=JSON.parse(original.browserDetailsBytes);
  const receipt=JSON.parse(Buffer.from(original.hostReceiptBase64,'base64'));
  const binding={runtimeSha:reference.runtimeSha,nonce,oracleSha256:speed.oracleSha256,
    generationManifestSha256:reference.generationManifestSha256,checkedAt:speed.checkedAt};
  const nbox=selectionUsabilityLiveReport(binding),fit=japanChassisReliabilityLiveReport(binding);
  change({speed,receipt,nbox,fit,details});
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  Object.assign(details,{precedingSpeedReportSha256:hash(browserSpeedBytes),japanReportSha256:hash(browserSpeedBytes),
    japanReportBase64:browserSpeedBytes.toString('base64')});
  if(!omitNbox){const raw=Buffer.from(JSON.stringify(nbox));Object.assign(details,{
    selectionUsabilityReportBase64:raw.toString('base64'),selectionUsabilityReportSha256:hash(raw)});}
  if(fitRequired&&!omitFit){const raw=Buffer.from(JSON.stringify(fit));Object.assign(details,{
    japanChassisReliabilityReportBase64:raw.toString('base64'),japanChassisReliabilityReportSha256:hash(raw)});}
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  Object.assign(receipt.browser,{speedReportSha256:hash(browserSpeedBytes),detailsReportSha256:hash(browserDetailsBytes),
    reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))});
  const bytes=Buffer.from(JSON.stringify(receipt));
  return {hostReceiptBase64:bytes.toString('base64'),hostReceiptSha256:hash(bytes),browserSpeedBytes,browserDetailsBytes};
}

async function fixture(){
  const f=await sharingRestorationStateFixture({candidateImage:SELECTION_USABILITY_RETAINED_IMAGE});
  let previous=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  await f.state.releaseLease({lease:f.lease});
  for(const [runtimeSha,imageId,nonce] of [
    [SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,SELECTION_ENTRY_RETAINED_IMAGE,'e'.repeat(32)],
    [SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE,'f'.repeat(32)],
  ]){
    const lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce,
      expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
    const candidate={...f.candidate,runtimeSha,imageId};
    const staged=await f.state.reserve({lease,previous:previous.accepted,previousIntent:previous.intent,candidate,transition:'code-update'});
    previous=await f.state.commit({lease,...staged,evidence:evidence(candidate,nonce,previous.accepted,{fitRequired:false})});
    await f.state.releaseLease({lease});
  }
  const nonce='d'.repeat(32),lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce,
    expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  const candidate={...f.candidate,runtimeSha:JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha,
    imageId:'sha256:'+hash('synthetic fixture-compatibility candidate')};
  const staged=await f.state.reserve({lease,previous:previous.accepted,previousIntent:previous.intent,candidate,transition:'code-update'});
  return {...f,previous,current:previous.accepted.value.current,candidate,nonce,lease,staged};
}

test('fixture-compatibility accepted receipt retains exactly cf1a/image00f485 and preserves the historical staff-entry proof',async()=>{
  const f=await fixture();
  assert.equal(f.current.runtimeSha,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME);
  assert.equal(f.current.imageId,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE);
  const historical=JSON.parse(Buffer.from(f.current.proof.hostReceiptBase64,'base64'));
  assert.equal(historical.retainedRuntimeSha,SELECTION_ENTRY_EXACT_SOURCE_PROOF.retainedRuntime);
  assert.equal(historical.retainedImageId,SELECTION_ENTRY_RETAINED_IMAGE);
  const proof=evidence(f.candidate,f.nonce,f.previous.accepted),reference={...f.candidate,proof:{kind:'china-accepted-proof-v1',
    hostReceiptBase64:proof.hostReceiptBase64,hostReceiptSha256:proof.hostReceiptSha256}};
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  for(const change of [r=>r.retainedRuntimeSha=SELECTION_ENTRY_EXACT_SOURCE_PROOF.retainedRuntime,
    r=>r.retainedImageId=SELECTION_ENTRY_RETAINED_IMAGE,
    r=>r.retainedRuntimeSha='4aa3867f83b1866d1f5f196c5cf9117d80b94103',
    r=>{r.retainedRuntimeSha='c07ba29700736c43514b655d79581a0603f85c0a';
      r.retainedImageId='sha256:67513c20f711952921f2a80a2ba71c5960e3ad98bf44e5357cdb1a5755bc4fb0';}]){
    const bad=structuredClone(reference),receipt=JSON.parse(Buffer.from(bad.proof.hostReceiptBase64,'base64'));
    change(receipt);const raw=Buffer.from(JSON.stringify(receipt));bad.proof.hostReceiptBase64=raw.toString('base64');bad.proof.hostReceiptSha256=hash(raw);
    assert.throws(()=>validateChinaGenerationReference(bad,{requireAccepted:true}),/count_acceptance_scope/);
  }
});

test('fixture-compatibility commit requires MINI plus N BOX and separate GS6-bearing FIT evidence with exact runtime/nonce/oracle/generation',async()=>{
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
  assert.equal(done.accepted.value.current.runtimeSha,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(done.accepted.value.rollback,f.current);
  for(const key of ['market','generationId','owner','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'sourceCursor','sourceObservedAt','pricingRuntimeSha'])assert.deepEqual(done.accepted.value.current[key],f.current[key],key);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease:f.lease});assert.equal((await f.state.read('lease')).value.status,'released');
});
