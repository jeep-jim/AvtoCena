import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readKoreaPlans,koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from '../scripts/catalog-next/korea-prepare.mjs';
import {UAE_LOCAL_EXACT_SOURCE_PROOF,UAE_LOCAL_RETAINED_RUNTIME,UAE_LOCAL_CODE_PATHS,UAE_LOCAL_CODE_SCOPE,
  UAE_LOCAL_TIMING_POLICY,UAE_LOCAL_RETAINED_SERVING_PLAN,uaeLocalBindingReady} from '../scripts/catalog-next/uae-local-code-scope.mjs';
const successor=()=>({...UAE_LOCAL_RETAINED_SERVING_PLAN,...UAE_LOCAL_EXACT_SOURCE_PROOF,
  codeScope:UAE_LOCAL_CODE_SCOPE,acceptancePolicy:UAE_LOCAL_TIMING_POLICY,runtimeFiles:[...UAE_LOCAL_CODE_PATHS]});

test('Korea pricing keeps its exact a230 plan; only a sealed UAE successor adds one serving choice',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'korea-serving-successor-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const directory=path.join(root,'.github/operations/catalog-next');await fs.mkdir(directory,{recursive:true});
  const korea=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/korea-serving-plan.json',import.meta.url)));
  const write=async(code,pricing=korea)=>{
    await fs.writeFile(path.join(directory,'korea-serving-plan.json'),JSON.stringify(pricing));
    await fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(code));
  };
  await write(UAE_LOCAL_RETAINED_SERVING_PLAN);
  const historical=await readKoreaPlans(root);
  assert.deepEqual(historical.plan,korea);assert.deepEqual(historical.servingRuntimeShas,[UAE_LOCAL_RETAINED_RUNTIME]);
  await write(successor());
  if(uaeLocalBindingReady()){
    const result=await readKoreaPlans(root);
    assert.deepEqual(result.plan,korea);assert.deepEqual(result.codePlan,UAE_LOCAL_RETAINED_SERVING_PLAN);
    assert.deepEqual(result.servingRuntimeShas,[UAE_LOCAL_RETAINED_RUNTIME,UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha]);
    assert.equal(result.plan.runtimeSha,UAE_LOCAL_RETAINED_RUNTIME);
  }else await assert.rejects(()=>readKoreaPlans(root),/plan_binding/);
  for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},
    {retainedRuntime:'d'.repeat(40)},{acceptancePolicy:'korea-functional-observed-timing-v1'}]){
    await write({...successor(),...change});await assert.rejects(()=>readKoreaPlans(root),/plan_binding/);
  }
  if(uaeLocalBindingReady())for(const change of [{pricingRuntimeSha:'f'.repeat(40)},
    {pricingRuntimeTree:'e'.repeat(40)},{encyclopedia:{unbound:true}}]){
    await write({...successor(),...change});await assert.rejects(()=>readKoreaPlans(root),/serving_plan_binding/);
  }
  await write(successor(),{...korea,runtimeSha:'f'.repeat(40)});await assert.rejects(()=>readKoreaPlans(root),/plan_binding/);
});

test('serving choice is fresh, exact and ordered; arbitrary runtime arrays and stale observations never select pricing',()=>{
  const old=UAE_LOCAL_RETAINED_RUNTIME,next=UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha;
  assert.deepEqual(koreaServingObservationParameters([old]),{runtimeSha:old});
  const observed=runtimeSha=>({version:1,kind:'korea-host-observation-v1',runtimeSha,pointer:null,pointerSha256:null});
  assert.equal(checkedKoreaServingRuntimeObservation(observed(old),[old]),old);
  assert.throws(()=>checkedKoreaServingRuntimeObservation(observed('f'.repeat(40)),[old]));
  for(const value of [[],[old,old],[old,'f'.repeat(40)],[old,'f'.repeat(40),'e'.repeat(40)],['invalid']])
    assert.throws(()=>koreaServingObservationParameters(value));
  if(uaeLocalBindingReady()){
    const pair=[old,next];assert.deepEqual(koreaServingObservationParameters(pair),{runtimeShas:pair});
    for(const sha of pair)assert.equal(checkedKoreaServingRuntimeObservation(observed(sha),pair),sha);
    assert.throws(()=>koreaServingObservationParameters([next,old]));
    assert.throws(()=>checkedKoreaServingRuntimeObservation({...observed(next),kind:'unbound'},pair));
  }
});

test('Python observes only its compiled pair and rejects a runtime change both within observation and at the next phase',()=>{
  const file=fileURLToPath(new URL('../scripts/catalog-next/korea-data-host.py',import.meta.url));
  const script=String.raw`import importlib.util,json,sys,tempfile,pathlib,copy
from unittest.mock import patch
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
value=json.load(sys.stdin)
assert list(m.KOREA_REVIEWED_SERVING_PAIR)==value['compiled']
old,new='a'*40,'b'*40;m.KOREA_REVIEWED_SERVING_PAIR=(old,new)
def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
def rejected(fn,reason):
 try:fn()
 except RuntimeError as e:assert str(e)=='korea_host_'+reason,str(e)
 else:raise AssertionError('accepted '+reason)
with tempfile.TemporaryDirectory(prefix='korea-serving-host-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
 for sha in (old,new):
  with patch.object(m,'running_runtime',return_value=runtime(sha)):
   assert m.Session().observe(dict(runtimeShas=[old,new]))['runtimeSha']==sha
 for choices in ([new,old],[old,'f'*40],[old,old],[old,new,'e'*40]):
  rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'observe_input')
 with patch.object(m,'running_runtime',side_effect=[runtime(old),runtime(new)]):
  rejected(lambda:m.Session().observe(dict(runtimeShas=[old,new])),'runtime_changed')
 with patch.object(m,'running_runtime',return_value=runtime(new)):
  rejected(lambda:m.Session().observe(dict(runtimeSha=old)),'runtime_changed')
 target=dict(generationId='gen_korea_123_1',manifestSha256='d'*64)
 def forbidden(*a,**k):raise AssertionError('HTTP must not run after stale serving identity')
 with patch.object(m,'directory',return_value=None),patch.object(m,'read_pointer',return_value=(dict(current=target), 'e'*64)),patch.object(m,'running_runtime',return_value=runtime(new)),patch.object(m,'http_json',side_effect=forbidden):
  rejected(lambda:m.Session().verify_reference(dict(runtimeSha=old,generation=target,nonce='f'*32)),'runtime_changed')
print('PASS')`;
  const compiled=uaeLocalBindingReady()?[UAE_LOCAL_RETAINED_RUNTIME,UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha]:[];
  const result=spawnSync('python3',['-I','-B','-c',script,file],{encoding:'utf8',input:JSON.stringify({compiled})});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
