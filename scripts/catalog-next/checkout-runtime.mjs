import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
assert(process.argv.length === 2 || process.argv.length === 3 && process.argv[2] === '--serving', 'china_checkout_arguments');
const planFile = process.argv[2] === '--serving' ? 'china-serving-plan.json' : 'china-plan.json';
const plan = JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next', planFile), 'utf8'));
assert(/^[a-f0-9]{40}$/.test(plan.runtimeSha ?? '') && (process.argv[2] === '--serving'
  ? plan.runtimeSha === '27558a99671fadc349669e9b4ad2e1010fbb6dd0'
    && plan.runtimeTree === '228bf40f83fe88edb0b623e9331e8604e2a7e04f'
    && plan.retainedRuntime === '6c0abce91fd092c3d556149ead931d9b41d1430f'
    && plan.pricingRuntimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
  : plan.retainedRuntime === '56d6b94fea70457e0ce2b0820596da9972846b90'), 'china_checkout_plan');
const directory = path.join(await fs.realpath(process.env.RUNNER_TEMP), 'china-runtime');
const run = args => execFileSync('git', args, {cwd: root, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1024 * 1024});
run(['fetch', '--no-tags', 'https://github.com/jeep-jim/AvtoCena.git', plan.runtimeSha]);
run(['fetch', '--no-tags', 'https://github.com/jeep-jim/AvtoCena.git', plan.retainedRuntime]);
run(['worktree', 'add', '--detach', directory, plan.runtimeSha]);
await fs.symlink(path.join(root, 'node_modules'), path.join(directory, 'node_modules'), 'dir');
console.log(JSON.stringify({phase: 'exact_runtime_checked_out', runtimeSha: plan.runtimeSha}));
