import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const shared=[
  'scripts/catalog-next/catalog-budget-recovery-binding.mjs',
  'scripts/catalog-next/catalog-recovery-scope.mjs',
  'scripts/catalog-next/europe-code-family.mjs',
  'scripts/catalog-next/japan-first-results-select.mjs',
  'scripts/catalog-next/runtime-checkout-fetch.mjs',
];

for(const market of ['korea','uae']){
  test(market+' independent checkout runs for every published runtime binding change',async()=>{
    const workflow=await fs.readFile(path.join(root,'.github/workflows/catalog-next-'+market+'-ci.yml'),'utf8');
    const required=['.github/operations/catalog-next/data-serving/'+market+'.json',...shared];
    for(const file of required)
      assert.ok(workflow.includes("      - '"+file+"'"),file+' must trigger '+market+' exact checkout');
    assert.ok(workflow.includes('node --import tsx scripts/catalog-next/'+market+'-cycle-entry.mjs --checkout'));
  });
}
