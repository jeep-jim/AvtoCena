import {writeMarketPlans} from './helpers/market-plan-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {uaeFreightPlan,UAE_FREIGHT_PRICING} from '../scripts/catalog-next/uae-logistics-reprice.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readEuropePlans,europeServingObservationParameters} from '../scripts/catalog-next/europe-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {JAPAN_NATIONAL_EXACT_SOURCE_PROOF as proof,JAPAN_NATIONAL_RETAINED_SERVING_PLAN as parent,
  JAPAN_NATIONAL_CODE_PATHS as files,JAPAN_NATIONAL_PRICING_FILES as pricingFiles,
  JAPAN_NATIONAL_PRICING_DIFF as pricingDiff} from '../scripts/catalog-next/catalog-recovery-scope.mjs';

import {JAPAN_NATIONAL_RUNTIME as search} from '../scripts/catalog-next/market-names-code-scope.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
const observers={korea:koreaServingObservationParameters,uae:uaeServingObservationParameters,europe:europeServingObservationParameters};
const lengths={korea:27,uae:26,green:25,georgia:24,europe:16};

test('all five independent markets recognize both reviewed images and reject a skipped, substituted or repeated parent before host IO',async t=>{
  const dir='.github/operations/catalog-next';
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'national-continuity-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  await fs.cp(path.join(root,dir),path.join(temporary,dir),{recursive:true,dereference:true});
  async function plans(serving){
    await writeMarketPlans(path.join(temporary,dir,'china-code-serving-plan.json'),JSON.stringify(serving));
    return Object.fromEntries(await Promise.all(Object.entries(readers).map(async ([market,read])=>[market,await read(temporary)])));
  }
  const before=await plans(parent);
  const after=await plans({...parent,codeScope:"catalog-japan-stability-v1",acceptancePolicy:"japan-functional-observed-timing-v1",...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256']
    .map(key=>[key,proof[key]])),runtimeFiles:files,pricingToServingDiffSha256:pricingDiff,pricingToServingFiles:pricingFiles});
  const cases={};
  for(const [market,info] of Object.entries(after)){
    const old=before[market].servingRuntimeShas,chain=[...old,proof.runtimeSha];
    assert.equal(chain.length,lengths[market],market);
    assert.equal(old.at(-1),proof.retainedRuntime);
    assert.deepEqual(info.plan,before[market].plan,market);
    assert.deepEqual(info.servingRuntimeShas,[...chain,search],market);
    const check=values=>observers[market]?observers[market](values).runtimeShas:
      checkedParserServingRuntimeChoices(market,info.plan,values);
    assert.deepEqual(check(old),old);
    assert.deepEqual(check(chain),chain);
    assert.deepEqual(check([...chain,search]),[...chain,search]);
    const invalid=[[...old,search],[...chain,search,search],[...chain.with(1,search),search],chain.toReversed(),chain.slice(0,-2).concat(proof.runtimeSha),[...chain,proof.runtimeSha],
      [...old,'1'.repeat(40)],chain.with(-2,'1'.repeat(40)),chain.with(1,'1'.repeat(40))];
    for(const values of invalid)assert.throws(()=>check(values),/serving_runtime_choices/,market);
    cases[market]={chain,invalid,search};
  }
  for(const active of [parent.runtimeSha,proof.runtimeSha])
    assert.equal(uaeFreightPlan(after.uae.plan,after.uae.servingRuntimeShas,active).runtimeSha,UAE_FREIGHT_PRICING);

  const child=spawnSync('python3',['-I','-B','-c',String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
for market,test in json.load(sys.stdin).items():
    parser=market in ('green','georgia')
    filename=('parser-market' if parser else market)+'-data-host.py'
    spec=importlib.util.spec_from_file_location(market,pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename)
    host=importlib.util.module_from_spec(spec)
    with patch.object(sys,'argv',[filename,market] if parser else [filename]):
        spec.loader.exec_module(host)
    chain=test['chain']
    assert chain[-2:]==[host.JAPAN_ACCEPTED_RUNTIME,host.JAPAN_RECOVERY_RUNTIME]
    with tempfile.TemporaryDirectory() as tmp,patch.object(host,'ROOT',pathlib.Path(tmp)/'absent'):
        assert host.CATALOG_SEARCH_RUNTIME==test['search']
        for valid in (chain[:-2],chain[:-1],chain,chain+[test['search']]):
            for sha in valid:
                with patch.object(host,'running_runtime',return_value={'release':sha}):
                    assert host.Session().observe({'runtimeShas':valid})['runtimeSha']==sha
    for invalid in test['invalid']:
        with patch.object(host,'running_runtime',side_effect=AssertionError('invalid chain reached IO')):
            try:
                host.Session().observe({'runtimeShas':invalid})
            except RuntimeError as error:
                assert str(error)==('parser' if parser else market)+'_host_observe_input'
            else:
                raise AssertionError('invalid chain accepted: '+market)
print('PASS')`,root],{encoding:'utf8',timeout:20000,input:JSON.stringify(cases)});
  assert.equal(child.status,0,child.stderr);
  assert.equal(child.stdout.trim(),'PASS');
});
