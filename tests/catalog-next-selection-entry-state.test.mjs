import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectChinaPublicationState,validateChinaGenerationReference} from '../scripts/catalog-next/china-state.mjs';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF,SELECTION_USABILITY_RETAINED_IMAGE,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF,SELECTION_ENTRY_RETAINED_RUNTIME,SELECTION_ENTRY_RETAINED_IMAGE}
  from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {sharingRestorationStateFixture,SHARING_RESTORATION_STATE_EXPIRES_AT}
  from './helpers/sharing-restoration-state-fixture.mjs';
import {miniAcceptanceEvidence} from './helpers/japan-mini-related-count-state-fixture.mjs';
import {selectionUsabilityLiveReport,selectionEntryHash as hash} from './helpers/selection-entry-fixture.mjs';

function evidence(reference,nonce,previous,{change=()=>{},omitChassis=false}={}){
  const original=miniAcceptanceEvidence(reference,nonce,previous);
  const speed=JSON.parse(original.browserSpeedBytes),details=JSON.parse(original.browserDetailsBytes);
  const receipt=JSON.parse(Buffer.from(original.hostReceiptBase64,'base64'));
  const chassis=selectionUsabilityLiveReport({runtimeSha:reference.runtimeSha,nonce,
    oracleSha256:speed.oracleSha256,generationManifestSha256:reference.generationManifestSha256,checkedAt:speed.checkedAt});
  change({speed,receipt,chassis});
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  Object.assign(details,{precedingSpeedReportSha256:hash(browserSpeedBytes),japanReportSha256:hash(browserSpeedBytes),
    japanReportBase64:browserSpeedBytes.toString('base64')});
  if(!omitChassis){const bytes=Buffer.from(JSON.stringify(chassis));Object.assign(details,{
    selectionUsabilityReportBase64:bytes.toString('base64'),selectionUsabilityReportSha256:hash(bytes)});}
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  Object.assign(receipt.browser,{speedReportSha256:hash(browserSpeedBytes),detailsReportSha256:hash(browserDetailsBytes),
    reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))});
  const bytes=Buffer.from(JSON.stringify(receipt));
  return {hostReceiptBase64:bytes.toString('base64'),hostReceiptSha256:hash(bytes),browserSpeedBytes,browserDetailsBytes};
}

async function fixture(){
  const f=await sharingRestorationStateFixture({candidateImage:SELECTION_USABILITY_RETAINED_IMAGE});
  const restoration=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  await f.state.releaseLease({lease:f.lease});
  const usability={...f.candidate,runtimeSha:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,imageId:SELECTION_ENTRY_RETAINED_IMAGE};
  const usabilityNonce='f'.repeat(32),usabilityLease=await f.state.acquireLease({previous:await f.state.read('lease'),
    owner:f.owner,nonce:usabilityNonce,expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  const usabilityStaged=await f.state.reserve({lease:usabilityLease,previous:restoration.accepted,
    previousIntent:restoration.intent,candidate:usability,transition:'code-update'});
  const first=await f.state.commit({lease:usabilityLease,...usabilityStaged,
    evidence:evidence(usability,usabilityNonce,restoration.accepted)});
  await f.state.releaseLease({lease:usabilityLease});
  const nonce='d'.repeat(32),lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,
    nonce,expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  const candidate={...usability,runtimeSha:SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha,imageId:'sha256:'+hash('synthetic entry candidate')};
  const staged=await f.state.reserve({lease,previous:first.accepted,previousIntent:first.intent,candidate,transition:'code-update'});
  return {...f,first,restoration,current:usability,candidate,nonce,lease,staged};
}

test('staff entry state requires its exact 1fb5 retained image and preserves that historical accepted receipt',async()=>{
  const f=await fixture();
  assert.equal(f.current.runtimeSha,SELECTION_ENTRY_RETAINED_RUNTIME);assert.equal(f.current.imageId,SELECTION_ENTRY_RETAINED_IMAGE);
  const old=JSON.parse(Buffer.from(f.first.accepted.value.current.proof.hostReceiptBase64,'base64'));
  assert.equal(old.retainedRuntimeSha,SELECTION_USABILITY_EXACT_SOURCE_PROOF.retainedRuntime);
  assert.equal(old.retainedImageId,SELECTION_USABILITY_RETAINED_IMAGE);
  const proof=evidence(f.candidate,f.nonce,f.first.accepted),reference={...f.candidate,proof:{kind:'china-accepted-proof-v1',
    hostReceiptBase64:proof.hostReceiptBase64,hostReceiptSha256:proof.hostReceiptSha256}};
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  for(const edit of [r=>r.retainedRuntimeSha=SELECTION_USABILITY_EXACT_SOURCE_PROOF.retainedRuntime,
    r=>r.retainedImageId=SELECTION_USABILITY_RETAINED_IMAGE]){
    const bad=structuredClone(reference),receipt=JSON.parse(Buffer.from(bad.proof.hostReceiptBase64,'base64'));
    edit(receipt);const raw=Buffer.from(JSON.stringify(receipt));
    bad.proof.hostReceiptBase64=raw.toString('base64');bad.proof.hostReceiptSha256=hash(raw);
    assert.throws(()=>validateChinaGenerationReference(bad,{requireAccepted:true}),/count_acceptance_scope/);
  }
});

test('staff entry cannot commit without original MINI and exact four-GET runtime/nonce/oracle/generation evidence',async()=>{
  const f=await fixture(),writes=f.writes.length;
  const before={accepted:await f.state.read('accepted'),intent:await f.state.read('intent'),lease:await f.state.read('lease')};
  const mutations=[{omitChassis:true},
    ...['runtimeSha','nonceSha256','oracleSha256','generationManifestSha256'].map(key=>({change:({chassis})=>{chassis[key]='0'.repeat(key==='runtimeSha'?40:64);}})),
    {change:({chassis})=>{chassis.publicRequests=5;}},{change:({chassis})=>{chassis.productionMutations=1;}},
    {change:({chassis})=>{chassis.directSupplierApiRequests=1;}},{change:({chassis})=>{chassis.checks.directory[0].complete=false;}},
    {change:({chassis})=>{chassis.checks.directory[1].codesCount++;}},
    {change:({speed})=>{speed.checks.cases[0].title='BMW MINI';}},
    {change:({speed})=>{speed.nonce='0'.repeat(32);}},
    {change:({receipt})=>{receipt.retainedImageId=SELECTION_USABILITY_RETAINED_IMAGE;}},
  ];
  for(const options of mutations){
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.first.accepted,options)}));
    assert.equal(f.writes.length,writes);
    assert.deepEqual({accepted:await f.state.read('accepted'),intent:await f.state.read('intent'),lease:await f.state.read('lease')},before);
  }
  const done=await f.state.commit({lease:f.lease,...f.staged,evidence:evidence(f.candidate,f.nonce,f.first.accepted)});
  assert.equal(inspectChinaPublicationState(done).status,'resolved');
  assert.equal(done.accepted.value.current.runtimeSha,SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(done.accepted.value.rollback,f.first.accepted.value.current);
  for(const key of ['market','generationId','owner','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'sourceCursor','sourceObservedAt','pricingRuntimeSha'])assert.deepEqual(done.accepted.value.current[key],f.current[key],key);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease:f.lease});assert.equal((await f.state.read('lease')).value.status,'released');
});
