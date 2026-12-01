import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectChinaPublicationState, validateChinaGenerationReference}
  from '../scripts/catalog-next/china-state.mjs';
import {SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, SELECTION_CITY_SHARING_RETAINED_RUNTIME,
  SELECTION_CITY_SHARING_RETAINED_IMAGE} from '../scripts/catalog-next/selection-city-sharing-code-scope.mjs';
import {selectionStateFixture, selectionAcceptanceEvidence, selectionStateHash as hash,
  SELECTION_STATE_EXPIRES_AT} from './helpers/selection-state-acceptance-fixture.mjs';

const acceptedReference = f => ({...f.candidate, proof: {kind: 'china-accepted-proof-v1',
  hostReceiptBase64: f.evidence.hostReceiptBase64, hostReceiptSha256: f.evidence.hostReceiptSha256}});
const observations = async state => ({accepted: await state.read('accepted'), intent: await state.read('intent'),
  lease: await state.read('lease')});

test('selection state admits only the reviewed runtime and exact retained runtime/image with sealed host bytes', async () => {
  const f = await selectionStateFixture(), reference = acceptedReference(f);
  assert.equal(f.candidate.runtimeSha, '27558a99671fadc349669e9b4ad2e1010fbb6dd0');
  assert.equal(f.current.runtimeSha, '6c0abce91fd092c3d556149ead931d9b41d1430f');
  assert.equal(f.current.imageId, 'sha256:4851c70cff38995ee68c767e008c8398a3f40c9d87c1226b738a31833b10b97b');
  assert.doesNotThrow(() => validateChinaGenerationReference(reference, {requireAccepted: true}));
  const before = await observations(f.state), writes = f.writes.length;
  for (const [label, change, expected] of [
    ['unreviewed runtime', (ref, receipt) => { ref.runtimeSha = receipt.release = 'd'.repeat(40); }, /count_acceptance_scope/],
    ['unpublished R3', (ref, receipt) => { ref.runtimeSha = receipt.release = '4927ff9985e491745b9f8fa91719695d3785d2df'; }, /count_acceptance_scope/],
    ['unpublished R4', (ref, receipt) => { ref.runtimeSha = receipt.release = 'f5292c58c4351b6e62984993b64e9756eee051f5'; }, /count_acceptance_scope/],
    ['wrong retained runtime', (_ref, receipt) => { receipt.retainedRuntimeSha = 'e'.repeat(40); }, /count_acceptance_scope/],
    ['wrong retained image', (_ref, receipt) => { receipt.retainedImageId = 'sha256:' + hash('unreviewed retained image'); }, /count_acceptance_scope/],
    ['wrong serving image', (_ref, receipt) => { receipt.imageId = 'sha256:' + hash('other candidate image'); }, /host_binding/],
  ]) {
    const changed = structuredClone(reference), receipt = JSON.parse(Buffer.from(changed.proof.hostReceiptBase64, 'base64'));
    change(changed, receipt);
    const bytes = Buffer.from(JSON.stringify(receipt));
    changed.proof.hostReceiptBase64 = bytes.toString('base64'); changed.proof.hostReceiptSha256 = hash(bytes);
    assert.throws(() => validateChinaGenerationReference(changed, {requireAccepted: true}), expected, label);
  }
  assert.throws(() => validateChinaGenerationReference({...reference, proof: {...reference.proof,
    hostReceiptSha256: hash('different bytes')}}, {requireAccepted: true}), /proof_bytes/);
  await assert.rejects(f.state.commit({lease: f.lease, ...f.staged, evidence: {...f.evidence,
    hostReceiptSha256: hash('different bytes')}}), /proof_bytes/);
  assert.equal(f.writes.length, writes);
  assert.deepEqual(await observations(f.state), before);
});

test('selection state keeps numeric-only, sanctions, source-count and inherited UI proofs mandatory before CAS', async () => {
  const f = await selectionStateFixture(), before = await observations(f.state), writes = f.writes.length;
  for (const [label, change, expected] of [
    ['numeric-only absent', ({speed}) => { delete speed.japanNumericLabelOnlyRequired; }, /japan_numeric_label_only_binding/],
    ['numeric-only false', ({speed}) => { speed.japanNumericLabelOnlyRequired = false; }, /japan_numeric_label_only_binding/],
    ['numeric-only string', ({speed}) => { speed.japanNumericLabelOnlyRequired = 'true'; }, /japan_numeric_label_only_binding/],
    ['sanctions absent', ({speed}) => { delete speed.japanSanctionsUiRequired; delete speed.japanSanctionsUiPassed;
      delete speed.checks.sanctionsUi; }, /japan_sanctions_ui_binding/],
    ['sanctions false', ({speed}) => { speed.japanSanctionsUiPassed = false; }, /japan_sanctions_ui_binding/],
    ['sanctions changed', ({speed}) => { speed.checks.sanctionsUi.detail.standalonePowerDuplicateAbsent = false; }, /japan_sanctions_ui_binding/],
    ['numeric count absent', ({speed}) => { delete speed.japanNumericCountRequired; }, /japan_numeric_count_binding/],
    ['RUB proof absent', ({speed}) => { delete speed.japanRubPriceDisplayRequired; }, /japan_rub_price_binding/],
    ['source count falsely exact', ({speed}) => { speed.checks.sourceCount.summary.upperBound = false; }, /japan_source_count_binding/],
    ['count prose restored', ({speed}) => { speed.checks.sourceCount.ui.label = 'По последним данным: 1 234'; }, /japan_source_count_binding/],
    ['A4 continuation false', ({speed}) => { speed.japanA4Power160ContinuationPassed = false; }, /japan_a4_power160_continuation_binding/],
    ['source price mismatch', ({speed}) => { speed.checks.priceSort.checks[0].sourcePrices[1] = 9999999; }, /japan_source_price_order_binding/],
    ['source selection absent', ({speed}) => { delete speed.checks.crossoverPower160; }, /japan_source_selection_binding/],
    ['catalog UI broken', ({speed}) => { speed.checks.catalogUi.layout.blankChildren = 1; }, /japan_catalog_ui_binding/],
    ['retained image changed', ({receipt}) => { receipt.retainedImageId = 'sha256:' + hash('wrong retained'); }, /count_acceptance_scope/],
  ]) {
    await assert.rejects(f.state.commit({lease: f.lease, ...f.staged,
      evidence: selectionAcceptanceEvidence(f.candidate, f.nonce, f.first.accepted, change)}), expected, label);
    assert.equal(f.writes.length, writes, label);
    assert.deepEqual(await observations(f.state), before, label);
  }
  await assert.rejects(f.state.commit({lease: f.lease, ...f.staged,
    evidence: selectionAcceptanceEvidence(f.candidate, 'c'.repeat(32), f.first.accepted)}), /acceptance_intent/);
  const corrupted = {...f.evidence, browserSpeedBytes: Buffer.from(f.evidence.browserSpeedBytes)};
  corrupted.browserSpeedBytes[corrupted.browserSpeedBytes.length - 2] ^= 1;
  await assert.rejects(f.state.commit({lease: f.lease, ...f.staged, evidence: corrupted}), /speed_report|report_hashes/);
  assert.deepEqual(await observations(f.state), before);
  const result = await f.state.commit({lease: f.lease, ...f.staged, evidence: f.evidence});
  assert.equal(inspectChinaPublicationState(result).status, 'resolved');
  assert.equal(result.intent.value.resolution.kind, 'accepted');
  assert.equal(result.accepted.value.current.runtimeSha, SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(result.accepted.value.rollback, f.first.accepted.value.current);
  assert.equal(result.accepted.value.rollback.runtimeSha, SELECTION_CITY_SHARING_RETAINED_RUNTIME);
  assert.equal(result.accepted.value.rollback.imageId, SELECTION_CITY_SHARING_RETAINED_IMAGE);
  for (const key of ['market', 'generationId', 'owner', 'generationManifestSha256', 'receiptSha256',
    'sourceDescriptorSha256', 'sourceCursor', 'sourceObservedAt', 'pricingRuntimeSha'])
    assert.deepEqual(result.accepted.value.current[key], f.current[key], key);
  assert.equal(result.accepted.value.current.proof.hostReceiptSha256, f.evidence.hostReceiptSha256);
  assert.equal(result.accepted.value.pending, null);
  assert.equal(f.writes.slice(writes).filter(row => row.name === 'accepted').length, 1);
  await f.state.releaseLease({lease: f.lease});
  assert.equal((await f.state.read('lease')).value.status, 'released');
});

test('selection reconciliation finalizes the exact accepted receipt after interruption without rewriting accepted state', async () => {
  const f = await selectionStateFixture(), writes = f.writes.length;
  f.control.beforeWrite = async (name, _previous, value) => {
    if (name === 'intent' && value.status === 'committed') throw Error('synthetic finalization interruption');
  };
  await assert.rejects(f.state.commit({lease: f.lease, ...f.staged, evidence: f.evidence}), /write_not_committed/);
  const accepted = await f.state.read('accepted'), intent = await f.state.read('intent');
  assert.equal(inspectChinaPublicationState({accepted, intent}).status, 'accepted_needs_finalization');
  assert.equal(accepted.value.current.runtimeSha, f.candidate.runtimeSha);
  assert.equal(accepted.value.current.proof.hostReceiptSha256, f.evidence.hostReceiptSha256);
  assert.deepEqual(accepted.value.rollback, f.first.accepted.value.current);
  assert.equal(intent.value.status, 'pending');
  f.control.beforeWrite = null;
  await f.state.releaseLease({lease: f.lease});
  const lease = await f.state.acquireLease({previous: await f.state.read('lease'), owner: f.owner,
    nonce: 'c'.repeat(32), expiresAt: SELECTION_STATE_EXPIRES_AT});
  await assert.rejects(f.state.finalize({lease: f.lease, accepted, intent}), /conflict/);
  const completed = await f.state.finalize({lease, accepted, intent});
  assert.equal(inspectChinaPublicationState({accepted, intent: completed}).status, 'resolved');
  assert.equal(completed.value.resolution.hostReceiptSha256, f.evidence.hostReceiptSha256);
  assert.deepEqual(await f.state.read('accepted'), accepted);
  assert.equal(f.writes.slice(writes).filter(row => row.name === 'accepted').length, 1);
  await f.state.releaseLease({lease});
});

test('selection commit cannot bypass a changed reservation or expired lease', async t => {
  for (const kind of ['reservation', 'expiry']) await t.test(kind, async () => {
    const f = await selectionStateFixture();
    if (kind === 'reservation') await f.storage.compareAndSwap('accepted', f.staged.reservation,
      {...f.staged.reservation.value, revision: f.staged.reservation.value.revision + 1});
    else f.control.now = '2026-11-28T13:01:00Z';
    const before = await observations(f.state), writes = f.writes.length;
    await assert.rejects(f.state.commit({lease: f.lease, ...f.staged, evidence: f.evidence}),
      kind === 'reservation' ? /conflict/ : /lease_not_active/);
    assert.deepEqual(await observations(f.state), before);
    assert.equal(f.writes.length, writes);
  });
});
