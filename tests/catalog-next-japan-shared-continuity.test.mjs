import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF as gallery,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as driveCount} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readKoreaPlans,koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters,checkedUaeServingRuntimeObservation} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans,GREEN_CYCLE_PLAN} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {GREEN_PREPARATION_PLAN} from '../scripts/catalog-next/green-native-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as exact,JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN as retained,
 JAPAN_SHARED_LINKS_CODE_PATHS,japanSharedLinksBindingReady} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as drive,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as c7} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as c6} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF as c5} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_LOCAL_EXACT_SOURCE_PROOF as c4,GEORGIA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const selectedSha=JSON.parse(await fs.readFile(path.join(ROOT,directoryName,'china-code-serving-plan.json'),'utf8')).runtimeSha;
const korea=UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,uae=GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
const green=GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,georgia=c4.runtimeSha;
const common=[green,georgia,c5.runtimeSha,c6.runtimeSha,c7.runtimeSha];
const prefixes={korea:[korea,uae,...common],uae:[uae,...common],green:common,georgia:common.slice(1)};
const choices=market=>[...prefixes[market],exact.runtimeSha];
const successor=()=>({...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...JAPAN_SHARED_LINKS_CODE_PATHS]});
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
 :market==='uae'?uaeServingObservationParameters(values).runtimeShas
 :checkedParserServingRuntimeChoices(market,{runtimeSha:prefixes[market][0]},values);

async function planRoot(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-shared-continuity-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
 for(const name of ['korea-serving-plan.json','uae-serving-plan.json',path.basename(GREEN_CYCLE_PLAN),path.basename(GREEN_PREPARATION_PLAN)])
  await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
 return {root,write:plan=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(plan))};
}

test('Japan successor keeps exact C7 prefixes and rejects missing or crossed predecessors',()=>{
 assert.equal(exact.retainedRuntime,c7.runtimeSha);assert.equal(retained.runtimeSha,c7.runtimeSha);
 for(const market of Object.keys(prefixes)){
  const prefix=prefixes[market],next=choices(market),historical=prefix.slice(0,-1);
  assert.deepEqual(check(market,prefix),prefix);
  assert.deepEqual(check(market,historical),historical);
  if(japanSharedLinksBindingReady())assert.deepEqual(check(market,next),next);
  else assert.throws(()=>check(market,next),/serving_runtime_choices/);
  for(const invalid of [next.toReversed(),next.slice(1),[...prefix,'f'.repeat(40)],
   [...prefix,c7.runtimeSha,exact.runtimeSha],[...prefix.slice(0,-1),exact.runtimeSha],
   [...prefix.slice(0,-2),c7.runtimeSha,exact.runtimeSha],[...next,exact.runtimeSha],
   [...prefix.slice(0,-1),'e'.repeat(40),exact.runtimeSha]])
   assert.throws(()=>check(market,invalid),/serving_runtime_choices/,market);
 }
});

test('Japan serving plans retain accepted pricing plans and reject changed source or pricing bindings',async t=>{
 const {root,write}=await planRoot(t),readers=[['korea',readKoreaPlans],['uae',readUaePlans],['green',readGreenCyclePlans]];
 await write(retained);
 const baseline=Object.fromEntries(await Promise.all(readers.map(async([market,read])=>[market,await read(root)])));
 await write(successor());
 for(const [market,read]of readers){
  if(japanSharedLinksBindingReady()){
   const actual=await read(root);assert.deepEqual(actual.servingRuntimeShas,choices(market));
   assert.deepEqual(actual.plan,baseline[market].plan);
   if(market==='green')assert.deepEqual(actual.preparationPlan,baseline[market].preparationPlan);
   else assert.deepEqual(actual.codePlan,baseline[market].codePlan);
  }else await assert.rejects(()=>read(root),/plan_binding/);
 }
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:c6.runtimeSha},
  {runtimeFiles:[]},{runtimeDiffSha256:'f'.repeat(64)},{acceptancePolicy:'unbound'},
  {pricingRuntimeSha:exact.runtimeSha},{pricingRuntimeTree:exact.runtimeTree},{encyclopedia:{unbound:true}}]){
  await write({...successor(),...change});
  for(const [,read]of readers)await assert.rejects(()=>read(root),/plan_binding/);
 }
 await write(retained);
 for(const [market,read]of readers)assert.deepEqual((await read(root)).servingRuntimeShas,prefixes[market]);
});

test('Georgia scheduled choices use the direct Japan branch only after binding and observations stay on that branch',async()=>{
 const result=await readGeorgiaCyclePlans(ROOT),ready=japanSharedLinksBindingReady();
 const reviewedJapan=[...prefixes.georgia,...(ready?[exact.runtimeSha]:[])];
 assert.deepEqual(result.servingRuntimeShas,[...reviewedJapan,
  ...(georgiaRecommendationsBindingReady()?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]:[]),
  ...(selectedSha===driveCount.runtimeSha?[drive.runtimeSha,driveCount.runtimeSha]:selectedSha===gallery.runtimeSha?[gallery.runtimeSha]:selectedSha===drive.runtimeSha?[drive.runtimeSha]:[])]);
 assert.deepEqual(result.servingRuntimeShas.slice(0,reviewedJapan.length),reviewedJapan);
 assert.equal(result.plan.runtimeSha,georgia);
 if(ready)for(const [market,checked]of [['korea',checkedKoreaServingRuntimeObservation],['uae',checkedUaeServingRuntimeObservation]]){
  const chain=choices(market);
  for(const runtimeSha of chain)assert.equal(checked({version:1,kind:market+'-host-observation-v1',runtimeSha},chain),runtimeSha);
  for(const runtimeSha of ['763093f8051af92d5cfb98b400006ca1548c386a','f'.repeat(40)])
   assert.throws(()=>checked({version:1,kind:market+'-host-observation-v1',runtimeSha},chain),/serving_runtime_observation/);
 }
});

test('Python data hosts share exact Japan pins, reject mixed branches before IO and recheck serving identity',()=>{
 const script=String.raw`import importlib.util,json,sys,tempfile,pathlib
from unittest.mock import patch
v=json.load(sys.stdin)
for market in ('korea','uae','green','georgia'):
 filename=(market+'-data-host.py') if market in ('korea','uae') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('japan_host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename))
 m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 assert m.JAPAN_SHARED_LINKS_RUNTIME==v['runtime']
 prefix=v['prefixes'][market];choices=prefix+[v['runtime']];historical=prefix[:-1]
 key=(market.upper()+'_REVIEWED_JAPAN_SERVING_CHAIN') if market in ('korea','uae') else (market.upper()+'_JAPAN_SERVING_CHAIN')
 assert list(getattr(m,key))==choices
 expected=(market if market in ('korea','uae') else 'parser')+'_host_'
 def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
 def rejected(fn,reason):
  try:fn()
  except RuntimeError as error:assert str(error)==expected+reason,str(error)
  else:raise AssertionError(market+' accepted '+reason)
 def forbidden(*args,**kwargs):raise AssertionError('unbound branch reached IO')
 with tempfile.TemporaryDirectory(prefix='japan-host-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for chain in (prefix,historical):
   with patch.object(m,'running_runtime',return_value=runtime(chain[-1])):
    assert m.Session().observe(dict(runtimeShas=chain))['runtimeSha']==chain[-1]
  if v['ready']:
   for sha in choices:
    with patch.object(m,'running_runtime',return_value=runtime(sha)):
     assert m.Session().observe(dict(runtimeShas=choices))['runtimeSha']==sha
   with patch.object(m,'running_runtime',side_effect=[runtime(prefix[-1]),runtime(v['runtime'])]):
    rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
   with patch.object(m,'running_runtime',return_value=runtime('f'*40)):
    rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  else:
   with patch.object(m,'running_runtime',side_effect=forbidden):
    rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'observe_input')
  invalid=[choices[::-1],prefix+['f'*40],prefix+[v['c7'],v['runtime']],prefix[:-1]+[v['runtime']],prefix[:-2]+[v['c7'],v['runtime']],choices+[v['runtime']]]
  if v['ready']:invalid += [[prefix[0],v['runtime']],[v['runtime']]]
  for bad in invalid:
   with patch.object(m,'running_runtime',side_effect=forbidden):
    rejected(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',
  input:JSON.stringify({runtime:exact.runtimeSha,ready:japanSharedLinksBindingReady(),prefixes,c7:c7.runtimeSha})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

test('daily code selection preserves every exact C4-C7 predecessor and selects the bound Japan successor',async()=>{
 if(!japanSharedLinksBindingReady()){
  await assert.rejects(()=>readChinaDailyPlans(ROOT),/georgia_plan_profile/);return;
 }
 const plans=await readChinaDailyPlans(ROOT);
 for(const runtime of [c4.runtimeSha,c5.runtimeSha,c6.runtimeSha,c7.runtimeSha,exact.runtimeSha]){
  const plan=selectChinaDailyServingPlan(plans,runtime);assert.equal(plan.runtimeSha,runtime);
  assert.equal(plan.pricingRuntimeSha,plans.pricingPlan.runtimeSha);assert.equal(plan.pricingRuntimeTree,plans.pricingPlan.runtimeTree);
 }
 assert.deepEqual(selectChinaDailyServingPlan(plans,c7.runtimeSha),retained);
 assert.equal(selectChinaDailyServingPlan(plans,exact.runtimeSha).retainedRuntime,c7.runtimeSha);
 assert.throws(()=>selectChinaDailyServingPlan(plans,'763093f8051af92d5cfb98b400006ca1548c386a'),/accepted_runtime/);
});
