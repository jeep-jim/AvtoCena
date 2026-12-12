import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {calculationVersion} from '../catalog-calculation-version.mjs';
import {selectManagementPreparationPlan, chinaPreparationReferenceCompatible} from './management-preparation-runtime.mjs';

// This runs in the code release's offline verification. It never changes the
// data refresh path, requests a feed or reaches the application host.
const verifyHost = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('daily_host', sys.argv[1])
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
data = json.load(sys.stdin)
target = data['target']
for producer in data['producers']:
    sha = producer['sha']
    if host.CHINA_PRODUCER_VERSIONS.get(sha) != producer['version']:
        sys.exit(2)
    if sha != target['runtimeSha']:
        if not host.management_preparation_transition(target, {
            'runtimeSha': target['runtimeSha'], 'pricingRuntimeSha': sha
        }):
            sys.exit(3)
print("daily-continuity-ok")
`;

export function verifyChinaDailyCodeContinuity({root, runnerTemp, pricingPlan, servingPlan}) {
  const next = selectManagementPreparationPlan(pricingPlan, servingPlan, servingPlan.runtimeSha);
  const prior = selectManagementPreparationPlan(pricingPlan, servingPlan, servingPlan.retainedRuntime);
  // An unrecognised new image must not silently revert to an old producer.
  if (!next.preparationBinding || next.runtimeSha !== servingPlan.runtimeSha)
    throw Error('china_code_daily_producer_missing');
  const producers = [];
  for (const plan of new Map([pricingPlan, prior, next].map(row => [row.runtimeSha, row])).values()) {
    const sha = plan.runtimeSha;
    if (!chinaPreparationReferenceCompatible({runtimeSha: servingPlan.runtimeSha, pricingRuntimeSha: sha}, next))
      throw Error('china_code_daily_predecessor_incompatible');
    const cwd = path.join(runnerTemp, sha === pricingPlan.runtimeSha ? 'china-pricing-runtime' : 'china-runtime-' + sha);
    const identity = execFileSync('/usr/bin/git', ['--no-replace-objects', 'rev-parse', 'HEAD', 'HEAD^{tree}'],
      {cwd, encoding: 'utf8', timeout: 20000}).trim().split('\n');
    if (identity[0] !== sha || identity[1] !== plan.runtimeTree) throw Error('china_code_daily_checkout');
    producers.push({sha, version: calculationVersion(cwd)});
  }
  const target = {runtimeSha: next.runtimeSha, pricingRuntimeSha: next.runtimeSha,
    runtimeTree: next.runtimeTree, runtimeDiffSha256: next.runtimeDiffSha256};
  let result;
  try {
    result = execFileSync('python3', ['-I', '-B', '-c', verifyHost, path.join(root, 'scripts/catalog-next/release-host.py')],
      {encoding:'utf8', input: JSON.stringify({target, producers}), timeout: 30000, maxBuffer: 65536});
  } catch (err) {
    if (err.status === 2) throw Error('china_code_daily_calculation_version');
    if (err.status === 3) throw Error('china_code_daily_producer_transition');
    throw Error('china_code_daily_host_check_failed');
  }
  if (result.trim() !== 'daily-continuity-ok') throw Error('china_code_daily_host_check_failed');
  return {runtimeSha: next.runtimeSha, checkedProducers: producers.length};
}
