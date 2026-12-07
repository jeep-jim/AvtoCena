import {GEORGIA_FILTER_RETAINED_SERVING_PLAN,GEORGIA_FILTER_EXACT_SOURCE_PROOF,GEORGIA_FILTER_CODE_PATHS} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_RETAINED_SERVING_PLAN,GEORGIA_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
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
import {GREEN_PREPARATION_PLAN} from '../scripts/catalog-next/green-native-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {GEORGIA_LOCAL_RETAINED_SERVING_PLAN,GEORGIA_LOCAL_EXACT_SOURCE_PROOF,GEORGIA_LOCAL_RETAINED_IMAGE,georgiaLocalBindingReady} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';
import {runGeorgiaBoundFixtureTests} from './helpers/georgia-bound-unit-harness.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const korea=UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,uae=GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
const green=GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,georgia=GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha;
const scopeDirectory='.github/operations/catalog-next';

async function frozenServingRoot(t,servingPlan){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-frozen-serving-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,scopeDirectory);await fs.mkdir(directory,{recursive:true});
 for(const name of ['korea-serving-plan.json','uae-serving-plan.json',path.basename(GREEN_CYCLE_PLAN),path.basename(GREEN_PREPARATION_PLAN)])
  await fs.copyFile(path.join(ROOT,scopeDirectory,name),path.join(directory,name));
 await fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(servingPlan));return root;
}

test('presentation successor extends only the exact serving chains and preserves every accepted pricing plan',async t=>{
 const root=await frozenServingRoot(t,GEORGIA_UI_RETAINED_SERVING_PLAN);
 const presentation=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha;
 for(const [reader,choices,pricing] of [[readKoreaPlans,[korea,uae,green,georgia,presentation],korea],
  [readUaePlans,[uae,green,georgia,presentation],uae],[readGreenCyclePlans,[green,georgia,presentation],green]]){
  const result=await reader(root);assert.deepEqual(result.servingRuntimeShas,choices);assert.equal(result.plan.runtimeSha,pricing);
 }
 for(const [read,choices]of [[koreaServingObservationParameters,[korea,uae,green,georgia,presentation]],
  [uaeServingObservationParameters,[uae,green,georgia,presentation]]]){
  assert.deepEqual(read(choices),{runtimeShas:choices});
  for(const bad of [choices.toReversed(),choices.slice(1),[...choices,'f'.repeat(40)],choices.map((v,i)=>i===choices.length-1?'e'.repeat(40):v)])
   assert.throws(()=>read(bad),/serving_runtime_choices/);
 }
 assert.deepEqual(checkedParserServingRuntimeChoices('green',{runtimeSha:green},[green,georgia,presentation]),[green,georgia,presentation]);
 assert.deepEqual(checkedParserServingRuntimeChoices('georgia',{runtimeSha:georgia},[georgia,presentation]),[georgia,presentation]);
 for(const [market,plan,choices]of [['green',{runtimeSha:green},[green,presentation]],['georgia',{runtimeSha:georgia},[presentation,georgia]],
  ['georgia',{runtimeSha:georgia},[georgia,'f'.repeat(40)]]])assert.throws(()=>checkedParserServingRuntimeChoices(market,plan,choices),/serving_runtime_choices/);
});

test('Korea and UAE hosts admit the exact new presentation chain while rejecting inserted or reordered runtimes',()=>{
 const script=String.raw`import importlib.util,json,sys,tempfile,pathlib
from unittest.mock import patch
values=json.load(sys.stdin)
for market in ('korea','uae'):
 spec=importlib.util.spec_from_file_location('host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/(market+'-data-host.py')))
 m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 choices=values[market];assert list(getattr(m,market.upper()+'_REVIEWED_PRESENTATION_SERVING_CHAIN'))==choices
 with tempfile.TemporaryDirectory() as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for release in choices:
   with patch.object(m,'running_runtime',return_value=dict(release=release,port=3004,container='c'*64)):
    assert m.Session().observe(dict(runtimeShas=choices))['runtimeSha']==release
  for bad in (choices[::-1],choices[:-1]+['f'*40],choices+['f'*40],[choices[0]]*len(choices)):
   try:m.Session().observe(dict(runtimeShas=bad))
   except RuntimeError as e:assert str(e)==market+'_host_observe_input'
   else:raise AssertionError('accepted foreign runtime')
print('PASS')`;
 const presentation=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',input:JSON.stringify({
  korea:[korea,uae,green,georgia,presentation],uae:[uae,green,georgia,presentation]})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

test('Georgia serving plans reject an unbound image and preserve all three existing pricing plans when exactly bound',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-serving-successor-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,scopeDirectory);await fs.mkdir(directory,{recursive:true});
 const plans={};
 for(const name of ['korea-serving-plan.json','uae-serving-plan.json',path.basename(GREEN_CYCLE_PLAN),path.basename(GREEN_PREPARATION_PLAN)]){
  const raw=await fs.readFile(path.join(ROOT,scopeDirectory,name));plans[name]=JSON.parse(raw);await fs.writeFile(path.join(directory,name),raw);
 }
 const successor=structuredClone(GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN);
 const write=value=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(value));
 await write(successor);
 if(!georgiaLocalBindingReady()){
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);
  for(const reader of [readKoreaPlans,readUaePlans,readGreenCyclePlans])await assert.rejects(()=>reader(root),/plan_binding/);
  await write(GEORGIA_LOCAL_RETAINED_SERVING_PLAN);
  assert.deepEqual((await readKoreaPlans(root)).servingRuntimeShas,[korea,uae,green]);
  assert.deepEqual((await readUaePlans(root)).servingRuntimeShas,[uae,green]);
  assert.deepEqual((await readGreenCyclePlans(root)).servingRuntimeShas,[green]);
  return;
 }
 for(const [reader,name,choices,pricing] of [[readKoreaPlans,'korea-serving-plan.json',[korea,uae,green,georgia],korea],
  [readUaePlans,'uae-serving-plan.json',[uae,green,georgia],uae],[readGreenCyclePlans,path.basename(GREEN_CYCLE_PLAN),[green,georgia],green]]){
  const result=await reader(root);assert.deepEqual(result.plan,plans[name]);assert.equal(result.plan.runtimeSha,pricing);
  assert.deepEqual(result.servingRuntimeShas,choices);
  if(reader===readGreenCyclePlans)assert.deepEqual(result.preparationPlan,plans[path.basename(GREEN_PREPARATION_PLAN)]);
 }
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:uae},
  {runtimeFiles:[]},{runtimeDiffSha256:'f'.repeat(64)},{acceptancePolicy:'unbound'},
  {pricingRuntimeSha:'f'.repeat(40)},{pricingRuntimeTree:'e'.repeat(40)},{encyclopedia:{unbound:true}}]){
  await write({...successor,...change});
  for(const reader of [readKoreaPlans,readUaePlans,readGreenCyclePlans])await assert.rejects(()=>reader(root),/plan_binding/);
 }
 await write(GEORGIA_LOCAL_RETAINED_SERVING_PLAN);
 assert.deepEqual((await readKoreaPlans(root)).servingRuntimeShas,[korea,uae,green]);
 assert.deepEqual((await readUaePlans(root)).servingRuntimeShas,[uae,green]);
 assert.deepEqual((await readGreenCyclePlans(root)).servingRuntimeShas,[green]);
});

test('Georgia serving observations admit only exact ordered chains; Green preparation never becomes Georgia pricing',()=>{
 if(!georgiaLocalBindingReady()){
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);
  assert.throws(()=>koreaServingObservationParameters([korea,uae,green,georgia]),/serving_runtime_choices/);
  assert.throws(()=>uaeServingObservationParameters([uae,green,georgia]),/serving_runtime_choices/);
  assert.throws(()=>checkedParserServingRuntimeChoices('green',{runtimeSha:green},[green,georgia]),/serving_runtime_choices/);
  assert.deepEqual(koreaServingObservationParameters([korea,uae,green]),{runtimeShas:[korea,uae,green]});
  assert.deepEqual(uaeServingObservationParameters([uae,green]),{runtimeShas:[uae,green]});
  assert.deepEqual(checkedParserServingRuntimeChoices('green',{runtimeSha:green}),[green]);
  return;
 }
 for(const [market,parameters,checked,choices] of [['korea',koreaServingObservationParameters,checkedKoreaServingRuntimeObservation,[korea,uae,green,georgia]],
  ['uae',uaeServingObservationParameters,checkedUaeServingRuntimeObservation,[uae,green,georgia]]]){
  assert.deepEqual(parameters(choices),{runtimeShas:choices});
  for(const runtimeSha of choices)assert.equal(checked({version:1,kind:market+'-host-observation-v1',runtimeSha},choices),runtimeSha);
  for(const bad of [choices.toReversed(),[...choices,'f'.repeat(40)],choices.map((value,index)=>index===choices.length-1?'f'.repeat(40):value),[choices[0],choices[0]]])
   assert.throws(()=>parameters(bad),/serving_runtime_choices/);
  for(const change of [{version:2},{kind:'unbound'},{runtimeSha:'f'.repeat(40)}])
   assert.throws(()=>checked({version:1,kind:market+'-host-observation-v1',runtimeSha:georgia,...change},choices),/serving_runtime_observation/);
 }
 assert.deepEqual(checkedParserServingRuntimeChoices('green',{runtimeSha:green},[green,georgia]),[green,georgia]);
 for(const bad of [[georgia,green],[green,green],[green,'f'.repeat(40)],[green,georgia,'f'.repeat(40)]])
  assert.throws(()=>checkedParserServingRuntimeChoices('green',{runtimeSha:green},bad),/serving_runtime_choices/);
 assert.throws(()=>checkedParserServingRuntimeChoices('georgia',{runtimeSha:green},[green,georgia]),/serving_runtime_choices/);
 assert.deepEqual(checkedParserServingRuntimeChoices('green',{runtimeSha:green}),[green]);
});

test('Korea and UAE Python hosts require exact compiled Georgia chains and reject changing runtime identity before HTTP',()=>{
 const script=String.raw`import importlib.util,json,sys,tempfile,pathlib
from unittest.mock import patch
values=json.load(sys.stdin)
for market in ('korea','uae'):
 spec=importlib.util.spec_from_file_location('host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/(market+'-data-host.py')))
 m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 choices=values[market];assert list(getattr(m,market.upper()+'_REVIEWED_GEORGIA_SERVING_CHAIN'))==choices
 def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
 def rejected(fn,reason):
  try:fn()
  except RuntimeError as error:assert str(error)==market+'_host_'+reason,str(error)
  else:raise AssertionError('accepted '+reason)
 with tempfile.TemporaryDirectory(prefix='georgia-serving-host-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for sha in choices:
   with patch.object(m,'running_runtime',return_value=runtime(sha)):
    assert m.Session().observe(dict(runtimeShas=choices))['runtimeSha']==sha
  for bad in (choices[::-1],choices+['f'*40],choices[:-1]+['f'*40],[choices[0]]*len(choices)):
   rejected(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
  with patch.object(m,'running_runtime',side_effect=[runtime(choices[-2]),runtime(choices[-1])]):
   rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  target=dict(generationId='gen_'+market+'_123_1',manifestSha256='d'*64)
  def forbidden(*args,**kwargs):raise AssertionError('changed runtime must not contact HTTP')
  with patch.object(m,'directory',return_value=None),patch.object(m,'read_pointer',return_value=(dict(current=target),'e'*64)),patch.object(m,'running_runtime',return_value=runtime(choices[-1])),patch.object(m,'http_json',side_effect=forbidden):
   rejected(lambda:m.Session().verify_reference(dict(runtimeSha=choices[-2],generation=target,nonce='f'*32)),'runtime_changed')
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',input:JSON.stringify({korea:[korea,uae,green,georgia],uae:[uae,green,georgia]})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

if(!georgiaLocalBindingReady())test('positive Georgia successor branches run in an isolated synthetic unit process without binding production',async()=>{
 assert.deepEqual(await runGeorgiaBoundFixtureTests(import.meta.url),
  {passed:true,mode:'synthetic-unbound-profile-unit-fixture',productionBindingUnchanged:true});
 assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);assert.equal(georgiaLocalBindingReady(),false);
});


test('C6 UI adds one exact serving successor while every accepted pricing plan and historical C5 chain remain intact',async t=>{
 const root=await frozenServingRoot(t,GEORGIA_FILTER_RETAINED_SERVING_PLAN);
 const presentation=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,ui=GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha;
 assert.throws(()=>checkedParserServingRuntimeChoices('foreign',{runtimeSha:green},[green,georgia,presentation,ui]),/serving_runtime_choices/);
 for(const [reader,choices,pricing] of [[readKoreaPlans,[korea,uae,green,georgia,presentation,ui],korea],
  [readUaePlans,[uae,green,georgia,presentation,ui],uae],[readGreenCyclePlans,[green,georgia,presentation,ui],green]]){
  const result=await reader(root);assert.deepEqual(result.servingRuntimeShas,choices);assert.equal(result.plan.runtimeSha,pricing);
 }
 for(const [read,choices]of [[koreaServingObservationParameters,[korea,uae,green,georgia,presentation,ui]],
  [uaeServingObservationParameters,[uae,green,georgia,presentation,ui]]]){
  assert.deepEqual(read(choices),{runtimeShas:choices});
  for(const bad of [choices.toReversed(),choices.slice(1),[...choices,'f'.repeat(40)],choices.map((v,i)=>i===choices.length-1?'e'.repeat(40):v)])
   assert.throws(()=>read(bad),/serving_runtime_choices/);
 }
 for(const [market,choices]of [['green',[green,georgia,presentation,ui]],['georgia',[georgia,presentation,ui]]]){
  const plan={runtimeSha:choices[0]};assert.deepEqual(checkedParserServingRuntimeChoices(market,plan,choices),choices);
  assert.deepEqual(checkedParserServingRuntimeChoices(market,plan,choices.slice(0,-1)),choices.slice(0,-1));
  for(const bad of [choices.toReversed(),choices.slice(1),[...choices,'f'.repeat(40)],choices.map((v,i)=>i===choices.length-1?'e'.repeat(40):v)])
   assert.throws(()=>checkedParserServingRuntimeChoices(market,plan,bad),/serving_runtime_choices/);
 }
});

test('C7 extends only the exact C6 serving chains while all historical prefixes and pricing plans remain intact',async t=>{
 const frozen=await frozenServingRoot(t,GEORGIA_FILTER_RETAINED_SERVING_PLAN);
 const historical=await frozenServingRoot(t,{...GEORGIA_FILTER_RETAINED_SERVING_PLAN,
  runtimeSha:GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeTree,
  retainedRuntime:GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime,runtimeDiffSha256:GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeDiffSha256,
  runtimeFiles:[...GEORGIA_FILTER_CODE_PATHS]});
 const presentation=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,ui=GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha;
 const filters=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha;
 for(const [reader,choices]of [[readKoreaPlans,[korea,uae,green,georgia,presentation,ui,filters]],
  [readUaePlans,[uae,green,georgia,presentation,ui,filters]],[readGreenCyclePlans,[green,georgia,presentation,ui,filters]]]){
  const before=await reader(frozen),after=await reader(historical);
  assert.deepEqual(after.servingRuntimeShas,choices);assert.deepEqual(after.plan,before.plan);
  if(reader===readGreenCyclePlans)assert.deepEqual(after.preparationPlan,before.preparationPlan);
 }
 for(const [parameters,checked,market,choices]of [
  [koreaServingObservationParameters,checkedKoreaServingRuntimeObservation,'korea',[korea,uae,green,georgia,presentation,ui,filters]],
  [uaeServingObservationParameters,checkedUaeServingRuntimeObservation,'uae',[uae,green,georgia,presentation,ui,filters]]]){
  for(let end=2;end<=choices.length;end++)assert.deepEqual(parameters(choices.slice(0,end)),{runtimeShas:choices.slice(0,end)});
  assert.equal(checked({version:1,kind:market+'-host-observation-v1',runtimeSha:filters},choices),filters);
  for(const bad of [choices.toReversed(),choices.slice(1),[...choices,'f'.repeat(40)],choices.map((v,i)=>i===choices.length-1?'e'.repeat(40):v),choices.filter(v=>v!==ui)])
   assert.throws(()=>parameters(bad),/serving_runtime_choices/);
  for(const patch of [{version:2},{kind:'foreign-host-observation-v1'},{runtimeSha:'f'.repeat(40)}])
   assert.throws(()=>checked({version:1,kind:market+'-host-observation-v1',runtimeSha:filters,...patch},choices),/serving_runtime_observation/);
 }
 for(const [market,choices]of [['green',[green,georgia,presentation,ui,filters]],['georgia',[georgia,presentation,ui,filters]]]){
  const plan={runtimeSha:choices[0]};
  for(let end=1;end<=choices.length;end++)assert.deepEqual(checkedParserServingRuntimeChoices(market,plan,choices.slice(0,end)),choices.slice(0,end));
  for(const bad of [choices.toReversed(),choices.slice(1),[...choices,'f'.repeat(40)],choices.map((v,i)=>i===choices.length-1?'e'.repeat(40):v),choices.filter(v=>v!==ui)])
   assert.throws(()=>checkedParserServingRuntimeChoices(market,plan,bad),/serving_runtime_choices/);
 }
});

test('native data hosts admit the exact C7 tuples and reject shortened, reordered or changing C7 observations',()=>{
 const script=String.raw`import importlib.util,json,sys,tempfile,pathlib
from unittest.mock import patch
values=json.load(sys.stdin);root=sys.argv[1]
for market in ('korea','uae','green','georgia'):
 filename='parser-market-data-host.py' if market in ('green','georgia') else market+'-data-host.py'
 with patch.object(sys,'argv',['test',market] if market in ('green','georgia') else ['test']):
  spec=importlib.util.spec_from_file_location('host_'+market,str(pathlib.Path(root)/'scripts/catalog-next'/filename))
  m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 choices=values[market];prefix='parser' if market in ('green','georgia') else market
 constant=market.upper()+('_FILTER_SERVING_CHAIN' if market in ('green','georgia') else '_REVIEWED_FILTER_SERVING_CHAIN')
 assert list(getattr(m,constant))==choices
 def runtime(release):return dict(release=release,port=3004,container='c'*64)
 def rejected(fn,reason):
  try:fn()
  except RuntimeError as error:assert str(error)==prefix+'_host_'+reason,str(error)
  else:raise AssertionError('accepted '+reason)
 with tempfile.TemporaryDirectory() as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for release in choices:
   with patch.object(m,'running_runtime',return_value=runtime(release)):
    assert m.Session().observe(dict(runtimeShas=choices))['runtimeSha']==release
  with patch.object(m,'running_runtime',return_value=runtime(choices[-1])):
   assert m.Session().observe(dict(runtimeSha=choices[-1]))['runtimeSha']==choices[-1]
  bads=(choices[::-1],choices[1:],choices[:-1]+['f'*40],choices+['f'*40],[choices[0]]*len(choices),[choices[-1]],choices[:-2]+choices[-1:])
  for bad in bads:
   with patch.object(m,'running_runtime',side_effect=AssertionError('invalid chain reached runtime observation')):
    rejected(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
  with patch.object(m,'running_runtime',side_effect=[runtime(choices[-2]),runtime(choices[-1])]):
   rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  target=dict(generationId='gen_'+market+'_123_1',manifestSha256='d'*64)
  with patch.object(m,'directory',return_value=None),patch.object(m,'read_pointer',return_value=(dict(current=target),'e'*64)),patch.object(m,'running_runtime',return_value=runtime(choices[-2])),patch.object(m,'http_json',side_effect=AssertionError('changed runtime reached HTTP')):
   rejected(lambda:m.Session().verify_reference(dict(runtimeSha=choices[-1],generation=target,nonce='f'*32)),'runtime_changed')
print('PASS')`;
 const presentation=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,ui=GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,filters=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',timeout:20000,input:JSON.stringify({
  korea:[korea,uae,green,georgia,presentation,ui,filters],uae:[uae,green,georgia,presentation,ui,filters],
  green:[green,georgia,presentation,ui,filters],georgia:[georgia,presentation,ui,filters]})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

test('native data hosts observe only the compiled C6 chains and preserve runtime-change fencing',()=>{
 const script=String.raw`import importlib.util,json,sys,tempfile,pathlib
from unittest.mock import patch
values=json.load(sys.stdin);root=sys.argv[1]
for market in ('korea','uae','green','georgia'):
 filename='parser-market-data-host.py' if market in ('green','georgia') else market+'-data-host.py'
 with patch.object(sys,'argv',['test',market] if market in ('green','georgia') else ['test']):
  spec=importlib.util.spec_from_file_location('host_'+market,str(pathlib.Path(root)/'scripts/catalog-next'/filename))
  m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 choices=values[market]
 if market in ('korea','uae'):assert list(getattr(m,market.upper()+'_REVIEWED_UI_SERVING_CHAIN'))==choices
 if market=='green':assert list(m.GREEN_UI_SERVING_CHAIN)==choices
 with tempfile.TemporaryDirectory() as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for release in choices:
   with patch.object(m,'running_runtime',return_value=dict(release=release,port=3004,container='c'*64)):
    assert m.Session().observe(dict(runtimeShas=choices))['runtimeSha']==release
  bads=(choices[::-1],choices[:-1]+['f'*40],choices+['f'*40],[choices[0]]*len(choices)) if market in ('korea','uae','green') else ([choices[0]]*len(choices),choices+['f'*40])
  for bad in bads:
   try:m.Session().observe(dict(runtimeShas=bad))
   except RuntimeError as e:assert str(e)==('parser' if market in ('green','georgia') else market)+'_host_observe_input'
   else:raise AssertionError('accepted foreign runtime')
  with patch.object(m,'running_runtime',side_effect=[dict(release=choices[-2]),dict(release=choices[-1])]):
   try:m.Session().observe(dict(runtimeShas=choices))
   except RuntimeError as e:assert str(e)==('parser' if market in ('green','georgia') else market)+'_host_runtime_changed'
   else:raise AssertionError('accepted changing runtime')
print('PASS')`;
 const presentation=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,ui=GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',timeout:20000,input:JSON.stringify({
  korea:[korea,uae,green,georgia,presentation,ui],uae:[uae,green,georgia,presentation,ui],
  green:[green,georgia,presentation,ui],georgia:[georgia,presentation,ui]})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
