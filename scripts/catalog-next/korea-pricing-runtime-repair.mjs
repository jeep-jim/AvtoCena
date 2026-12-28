import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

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
