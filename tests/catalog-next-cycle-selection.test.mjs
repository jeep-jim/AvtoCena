import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const cwd=fileURLToPath(new URL('../',import.meta.url));
const inputs=readdirSync(new URL('.',import.meta.url)).filter(n=>/^catalog-next-.*\.test\.mjs$/.test(n)).map(n=>'tests/'+n);
function select(args) {
  // Capture the actual node arguments without running any child suites.
  return spawnSync('bash',['-c',String.raw`
    node() { printf '%s\n' "$@"; }
    source tests/helpers/run-china-daily-contracts.sh
  `,'selector',...args],{cwd,encoding:'utf8'});
}
test('new UI and unrelated suites never join the retained China job by filename',()=>{
  const extra=['china-price-badge','daily-filter-layout','generation-ui','private-preview','china-browser-width'];
  const run=select([...inputs,...extra.map(n=>'tests/catalog-next-'+n+'.test.mjs')]);
  assert.equal(run.status,0,run.stderr);
  const selected=run.stdout.split('\n').filter(n=>n.endsWith('.test.mjs'));
  assert.equal(selected.length,27);
  assert.equal(new Set(selected).size,selected.length);
  for(const n of selected)assert.ok(inputs.includes(n)&&!n.includes('browser-'),n);
  for(const name of ['china-producer-version','generation-update-host','publication-lease','daily-controller','release-host']){
    const file='tests/catalog-next-'+name+'.test.mjs';
    assert.ok(selected.includes(file));
    const missing=select(inputs.filter(n=>n!==file));
    assert.equal(missing.status,1);
    assert.ok(missing.stderr.includes(file));
    assert.equal(missing.stdout,'');
  }
});
