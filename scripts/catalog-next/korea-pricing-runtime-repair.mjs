import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE} from './korea-contract.mjs';

const baseSha = 'a2305966a5144be2aa3410a3826520bc63b785d4';
const baseTree = '947dad15da4855adca29bf1f51def9a2024992c7';
const path = 'apps/web/lib/catalog/safe-public-pricing.ts';
const fileSha256 = 'bd0dc2f36197e42c71ea05a25f422d254aa81a492d9009dc55d5b245ad103f58';
export const KOREA_PRICING_REPAIR = Object.freeze({
  runtimeSha: '9eaee7c0d85c2e6ef2d9124d3ab872158d6f2171',
  runtimeTree: 'b6458e789efa0d22c3106781932623555281260e',
});

export function selectKoreaPricingRepair(plan) {
  if (plan.market !== 'korea' || plan.minimumYear !== 2015 || plan.runtimeSha !== baseSha
    || plan.runtimeTree !== baseTree || Object.hasOwn(plan, 'preparationBinding')) return plan;
  return {...plan, ...KOREA_PRICING_REPAIR};
}

// The failed run completed and sealed its entire Encar snapshot before pricing.
const repairSource = Object.freeze({
  version: 1,
  kind: 'korea-complete-source-reuse-v1',
  identity: createKoreaSourceIdentity({
    runId: '52350669438', attempt: '1', producerSha: '29e18809b0d9ea00878f465aac716e4e8796b689', scope: KOREA_SOURCE_SCOPE,
  }),
  archiveReceiptSha256: '4b7bdade25fb45848be2b8f7c12ed69e4b7dc892d58bd76b5e33c838a2d46f3d',
  pages: 6040,
  count: 120785,
});

export function koreaPricingRepairSource(plan, current, now) {
  if (plan.runtimeSha !== KOREA_PRICING_REPAIR.runtimeSha
    || plan.runtimeTree !== KOREA_PRICING_REPAIR.runtimeTree
    || current?.generationId !== 'gen_korea_51973845879_1'
    || current?.manifestSha256 !== 'a28f696d6f954776de529a326a0f887ad75c7236d7d3cc40b917a7d972d956ff'
    || !Number.isFinite(now) || now < Date.parse('2026-12-28T19:12:02.211Z') || now >= Date.parse('2026-12-30T17:45:21.000Z')) return undefined;
  return repairSource;
}

/** The paid cycle keeps its reviewed reader and formula. This checkout may only
 * preserve the absence of a rate when the safety gate returns a seller offer. */
export async function verifyKoreaPricingRepairCheckout(git) {
  const {runtimeSha, runtimeTree} = KOREA_PRICING_REPAIR;
  assert.equal(String(await git(['rev-parse', 'HEAD'])).trim(), runtimeSha, 'korea_pricing_repair_head');
  assert.equal(String(await git(['rev-parse', 'HEAD^{tree}'])).trim(), runtimeTree, 'korea_pricing_repair_tree');
  assert.equal(String(await git(['rev-list', '--parents', '-n', '1', 'HEAD'])).trim(),
    runtimeSha + ' ' + baseSha, 'korea_pricing_repair_parent');
  assert.equal(String(await git(['rev-parse', baseSha + '^{tree}'])).trim(), baseTree, 'korea_pricing_repair_base');
  assert.equal(String(await git(['diff', '--name-only', '--no-renames', baseSha, 'HEAD'])).trim(),
    path, 'korea_pricing_repair_scope');
  const bytes = await git(['show', 'HEAD:' + path]);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), fileSha256, 'korea_pricing_repair_file');
  await git(['diff', '--quiet', '--no-ext-diff', 'HEAD', '--']);
}
