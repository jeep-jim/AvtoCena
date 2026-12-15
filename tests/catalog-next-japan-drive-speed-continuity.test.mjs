import {writeMarketPlans} from './helpers/market-plan-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {uaeFreightPlan,UAE_FREIGHT_SERVING,UAE_FREIGHT_PRICING} from '../scripts/catalog-next/uae-logistics-reprice.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readEuropePlans,europeServingObservationParameters} from '../scripts/catalog-next/europe-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN as retained,
 JAPAN_DRIVE_SPEED_CODE_PATHS,isJapanDriveSpeedProfile} from '../scripts/catalog-next/japan-drive-speed-code-scope.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
const observers={korea:koreaServingObservationParameters,uae:uaeServingObservationParameters,europe:europeServingObservationParameters};
const lengths={korea:18,uae:17,green:16,georgia:15,europe:7};

test('the Japan speed update preserves each data plan and UAE freight, both observers reject missing or altered history',async t=>{
 const dir='.github/operations/catalog-next';
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'drive-speed-continuity-'));
 t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
 await fs.cp(path.join(root,dir),path.join(tmp,dir),{recursive:true,dereference:true});
 const file=path.join(tmp,dir,'china-code-serving-plan.json');
 const candidate={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256']
   .map(key=>[key,exact[key]])),runtimeFiles:JAPAN_DRIVE_SPEED_CODE_PATHS};
 assert.equal(retained.retainedRuntime,UAE_FREIGHT_SERVING);
 assert.equal(exact.retainedRuntime,retained.runtimeSha);
 assert.ok(isJapanDriveSpeedProfile(candidate));
 async function readPlans(plan){
   await writeMarketPlans(file,JSON.stringify(plan));
   return Object.fromEntries(await Promise.all(Object.entries(readers).map(async ([market,read])=>[market,await read(tmp)])));
 }
 const before=await readPlans(retained),priorDaily=await readChinaDailyPlans(tmp);
 const after=await readPlans(candidate),nextDaily=await readChinaDailyPlans(tmp),cases={};
 assert.deepEqual(nextDaily.pricingPlan,priorDaily.pricingPlan);
 assert.equal(nextDaily.servingPlans.length,priorDaily.servingPlans.length+1);
 for(const item of priorDaily.servingPlans)assert.deepEqual(selectChinaDailyServingPlan(nextDaily,item.runtimeSha),item);
 assert.deepEqual(selectChinaDailyServingPlan(nextDaily,candidate.runtimeSha),candidate);
 for(const [market,info] of Object.entries(after)){
   const old=before[market].servingRuntimeShas,chain=[...old,exact.runtimeSha];
   assert.equal(chain.length,lengths[market]);
   assert.deepEqual(info.plan,before[market].plan,market);
   assert.deepEqual(info.servingRuntimeShas,chain,market);
   const check=values=>observers[market]?observers[market](values).runtimeShas:
     checkedParserServingRuntimeChoices(market,info.plan,values);
   assert.deepEqual(check(old),old);
   assert.deepEqual(check(chain),chain);
   const invalid=[chain.toReversed(),chain.slice(0,-2).concat(exact.runtimeSha),[...chain,exact.runtimeSha],
     [...old,'1'.repeat(40)],chain.with(-2,'1'.repeat(40)),chain.with(1,'1'.repeat(40))];
   for(const values of invalid)assert.throws(()=>check(values),/serving_runtime_choices/,market);
   cases[market]={chain,invalid};
 }
 const uae=after.uae;
 for(const active of [retained.runtimeSha,exact.runtimeSha])
   assert.equal(uaeFreightPlan(uae.plan,uae.servingRuntimeShas,active).runtimeSha,UAE_FREIGHT_PRICING);
 const script=String.raw`import importlib.util, json, sys, pathlib, tempfile
from unittest.mock import patch
for market,test in json.load(sys.stdin).items():
    parser=market in ('green','georgia')
    filename=('parser-market' if parser else market)+'-data-host.py'
    path=pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename
    spec=importlib.util.spec_from_file_location('awd_'+market,str(path))
    m=importlib.util.module_from_spec(spec)
    with patch.object(sys,'argv',[filename,market] if parser else [filename]):
        spec.loader.exec_module(m)
    chain=test['chain']
    assert m.JAPAN_DRIVE_SPEED_RUNTIME==chain[-1]
    with tempfile.TemporaryDirectory() as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
        for valid in (chain[:-1],chain):
            for sha in valid:
                with patch.object(m,'running_runtime',return_value={'release':sha}):
                    assert m.Session().observe({'runtimeShas':valid})['runtimeSha']==sha
    for invalid in test['invalid']:
        with patch.object(m,'running_runtime',side_effect=AssertionError('invalid chain reached IO')):
            try:
                m.Session().observe({'runtimeShas':invalid})
            except RuntimeError as error:
                assert str(error)==('parser' if parser else market)+'_host_observe_input'
            else:
                raise AssertionError('invalid chain accepted: '+market)
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,root],{encoding:'utf8',timeout:20000,input:JSON.stringify(cases)});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.equal(result.stdout.trim(),'PASS');
});
