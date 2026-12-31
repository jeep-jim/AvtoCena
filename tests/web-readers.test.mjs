import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {bindReaders,contract,compatible} from '../scripts/catalog-next/web-readers.mjs';
import {acceptsInvoiceWebReader,CATALOG_SEARCH_RUNTIME} from '../scripts/catalog-next/catalog-search-readers.mjs';
const choices=['f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296',CATALOG_SEARCH_RUNTIME];
test('only reviewed readers on complete chains',()=>{
  assert.ok(compatible.includes('ed705c238838cd78473a47dea10e0c54c72ee53b'));
  for (const sha of [contract,...compatible]){
    assert.ok(acceptsInvoiceWebReader(choices,sha));
    assert.ok(!acceptsInvoiceWebReader(choices.slice(1),sha));
    assert.ok(!acceptsInvoiceWebReader([...choices].reverse(),sha));
  }
  assert.ok(!acceptsInvoiceWebReader(choices,'0'.repeat(40)));
  assert.throws(()=>bindReaders(Buffer.from('')));
});
for (const market of ['europe','uae','parser-market','korea']) test(market+' standalone host',()=>{
  const path='scripts/catalog-next/'+market+'-data-';
  assert.match(readFileSync(path+'ssh.mjs','utf8'),/const program = bindReaders\(/);
  const code=bindReaders(readFileSync(path+'host.py')).toString();
  for(const sha of [contract,...compatible])assert.equal(code.split(sha).length,2);
  const result=spawnSync('python3',['-c','import sys;compile(sys.stdin.read(),"host","exec")'],{input:code});
  assert.equal(result.status,0,String(result.stderr));
});
test('Aleado packaging includes reviewed registry',()=>{
  const flow=readFileSync('.github/workflows/aleado-japan-cycle.yml','utf8');
  assert.equal(flow.split('scripts/catalog-next/web-readers.json').length,3);
  assert.equal(flow.split("'"+contract+"',").length,2);
});
