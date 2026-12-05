import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readUaePlans,uaeServingObservationParameters,checkedUaeServingRuntimeObservation} from '../scripts/catalog-next/uae-prepare.mjs';
import {readKoreaPlans,koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from '../scripts/catalog-next/korea-prepare.mjs';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN,GREEN_LOCAL_EXACT_SOURCE_PROOF,GREEN_LOCAL_CODE_SCOPE,
  GREEN_LOCAL_TIMING_POLICY,GREEN_LOCAL_CODE_PATHS,greenLocalBindingReady} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const green=()=>({...GREEN_LOCAL_RETAINED_SERVING_PLAN,...GREEN_LOCAL_EXACT_SOURCE_PROOF,
  codeScope:GREEN_LOCAL_CODE_SCOPE,acceptancePolicy:GREEN_LOCAL_TIMING_POLICY,runtimeFiles:[...GREEN_LOCAL_CODE_PATHS]});
const koreaRuntime=UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,uaeRuntime=GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
const greenRuntime=GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha;

test('exact Green serving successor preserves both accepted pricing plans and their transition/rollback choices',async t=>{
  assert.equal(greenLocalBindingReady(),true);
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'green-serving-plans-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const directory=path.join(root,'.github/operations/catalog-next');await fs.mkdir(directory,{recursive:true});
  const plans={};
  for(const market of ['uae','korea']){
    const name=market+'-serving-plan.json',raw=await fs.readFile(path.join(ROOT,'.github/operations/catalog-next',name));
    plans[market]=JSON.parse(raw);await fs.writeFile(path.join(directory,name),raw);
  }
  const write=code=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(code));
  await write(green());
  for(const [market,reader,pricing,choices] of [['uae',readUaePlans,uaeRuntime,[uaeRuntime,greenRuntime]],
    ['korea',readKoreaPlans,koreaRuntime,[koreaRuntime,uaeRuntime,greenRuntime]]]){
    const actual=await reader(root);assert.deepEqual(actual.plan,plans[market]);
    assert.equal(actual.plan.runtimeSha,pricing);assert.deepEqual(actual.servingRuntimeShas,choices);
    assert.deepEqual(actual.codePlan,market==='uae'?GREEN_LOCAL_RETAINED_SERVING_PLAN:UAE_LOCAL_RETAINED_SERVING_PLAN);
  }
  await write(GREEN_LOCAL_RETAINED_SERVING_PLAN);
  assert.deepEqual((await readUaePlans(root)).servingRuntimeShas,[uaeRuntime]);
  assert.deepEqual((await readKoreaPlans(root)).servingRuntimeShas,[koreaRuntime,uaeRuntime]);
  for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:koreaRuntime},
    {runtimeFiles:[]},{runtimeDiffSha256:'f'.repeat(64)},{acceptancePolicy:'unbound'},
    {pricingRuntimeSha:'f'.repeat(40)},{pricingRuntimeTree:'e'.repeat(40)},{encyclopedia:{unbound:true}}]){
    await write({...green(),...change});
    await assert.rejects(()=>readUaePlans(root),/plan_binding/);await assert.rejects(()=>readKoreaPlans(root),/plan_binding/);
  }
  await write(green());
  for(const [market,reader] of [['uae',readUaePlans],['korea',readKoreaPlans]]){
    await fs.writeFile(path.join(directory,market+'-serving-plan.json'),JSON.stringify({...plans[market],runtimeSha:greenRuntime}));
    await assert.rejects(()=>reader(root),/plan_binding/);
    await fs.writeFile(path.join(directory,market+'-serving-plan.json'),JSON.stringify(plans[market]));
  }
});

test('serving observations admit only the exact ordered Green successor chain and bind the observed runtime',()=>{
  for(const [market,parameters,checked,choices] of [['uae',uaeServingObservationParameters,checkedUaeServingRuntimeObservation,[uaeRuntime,greenRuntime]],
    ['korea',koreaServingObservationParameters,checkedKoreaServingRuntimeObservation,[koreaRuntime,uaeRuntime,greenRuntime]]]){
    assert.deepEqual(parameters(choices),{runtimeShas:choices});
    for(const runtimeSha of choices)assert.equal(checked({version:1,kind:market+'-host-observation-v1',runtimeSha},choices),runtimeSha);
    for(const bad of [[],[...choices].reverse(),[...choices,'f'.repeat(40)],choices.map((value,index)=>index?'f'.repeat(40):value),[choices[0],choices[0]]])
      assert.throws(()=>parameters(bad),/serving_runtime_choices/);
    for(const changed of [{runtimeSha:'f'.repeat(40)},{kind:'unbound'},{version:2}])
      assert.throws(()=>checked({version:1,kind:market+'-host-observation-v1',runtimeSha:choices[0],...changed},choices),/serving_runtime_observation/);
  }
  assert.deepEqual(koreaServingObservationParameters([koreaRuntime,uaeRuntime]),{runtimeShas:[koreaRuntime,uaeRuntime]});
});

test('both Python hosts bind compiled serving chains and stop before HTTP when runtime identity changes',()=>{
  const script=String.raw`import importlib.util,json,sys,tempfile,pathlib
from unittest.mock import patch
v=json.load(sys.stdin)
for market in ('uae','korea'):
 s=importlib.util.spec_from_file_location('host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/ (market+'-data-host.py')));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
 choices=v[market];compiled=m.UAE_REVIEWED_SERVING_PAIR if market=='uae' else m.KOREA_REVIEWED_GREEN_SERVING_CHAIN
 assert list(compiled)==choices
 def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
 def rejected(fn,reason):
  try:fn()
  except RuntimeError as e:assert str(e)==market+'_host_'+reason,str(e)
  else:raise AssertionError('accepted '+reason)
 with tempfile.TemporaryDirectory(prefix='green-serving-host-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for value in choices:
   with patch.object(m,'running_runtime',return_value=runtime(value)):
    assert m.Session().observe(dict(runtimeShas=choices))['runtimeSha']==value
  for bad in (choices[::-1],choices+['f'*40],[choices[0]]*len(choices)):
   rejected(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
  with patch.object(m,'running_runtime',side_effect=[runtime(choices[0]),runtime(choices[-1])]):
   rejected(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  target=dict(generationId='gen_'+market+'_123_1',manifestSha256='d'*64)
  def forbidden(*a,**k):raise AssertionError('stale runtime must not issue HTTP')
  with patch.object(m,'directory',return_value=None),patch.object(m,'read_pointer',return_value=(dict(current=target),'e'*64)),patch.object(m,'running_runtime',return_value=runtime(choices[-1])),patch.object(m,'http_json',side_effect=forbidden):
   rejected(lambda:m.Session().verify_reference(dict(runtimeSha=choices[0],generation=target,nonce='f'*32)),'runtime_changed')
print('PASS')`;
  const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',input:JSON.stringify({uae:[uaeRuntime,greenRuntime],korea:[koreaRuntime,uaeRuntime,greenRuntime]})});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

test('actual UAE cycle keeps preparation on 1d and publishes through the freshly observed B host without recollecting during recovery',async t=>{
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'green-uae-cycle-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  const script=String.raw`import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import {pathToFileURL} from 'node:url';
const input=JSON.parse(process.env.GREEN_COMPAT_FIXTURE),url=name=>pathToFileURL(path.join(input.root,'scripts/catalog-next',name)).href;
test('real cycle recovered publication uses B while its accepted source/pricing reference remains 1d',async t=>{
 const candidate={generationId:'gen_uae_123_1',manifestSha256:'a'.repeat(64),runtimeSha:input.pricing,receiptSha256:'b'.repeat(64),owner:{runId:'123',attempt:'1',revision:'c'.repeat(40)}},old={generationId:'gen_uae_122_1',manifestSha256:'d'.repeat(64)};
 let published=false,sourceCalls=0,hostInstalls=0,verifications=0;
 const accepted={found:true,value:{current:old}},intent={value:{status:'prepared',candidate,previous:{found:true,value:{current:old}},nonce:'e'.repeat(32)}};
 const state={read:async name=>name==='accepted'?accepted:name==='intent'?intent:{value:null},acquireLease:async()=>({value:{expiresAt:new Date(Date.now()+3600000).toISOString()}}),assertLease:async()=>true,releaseLease:async()=>({value:{released:true}}),
  reconcile:async({readPublished,verifyPublished})=>{assert.equal((await readPublished()).current.generationId,candidate.generationId);await verifyPublished({reference:candidate});return {completed:true,published:true,accepted:{found:true,value:{current:candidate}},intent:{value:{status:'committed'}}};}};
 const mock=async(name,exports)=>t.mock.module(url(name),{namedExports:{...await import(url(name)),...exports}});
 const marker=pathToFileURL(path.join(input.root,'scripts/lib/readonly-marker-invocation.mjs')).href;
 t.mock.module(marker,{namedExports:{...await import(marker),verifyReadonlyInvocation:()=>({sourceSha:'c'.repeat(40),event:'push'})}});
 await mock('uae-reg-storage.mjs',{createUaeRegStorage:()=>({assertPrivateBucket:async()=>true})});
 await mock('uae-state.mjs',{createUaeState:()=>state});
 await mock('uae-retention.mjs',{enqueueUaeRetention:async()=>({completed:true})});
 const prepare=await import(url('uae-prepare.mjs'));
 await mock('uae-prepare.mjs',{readUaePlans:async()=>({plan:{runtimeSha:input.pricing,retainedRuntime:input.old,market:'uae',minimumYear:null},servingRuntimeShas:[input.pricing,input.serving]}),
  prepareUaeGeneration:async()=>{sourceCalls++;throw Error('recovery_must_not_recollect');},
  sealUaeFile:async filename=>({name:path.basename(filename),bytes:1,sha256:'f'.repeat(64)})});
 await mock('uae-private-storage.mjs',{createPrivateUaeGenerationStorage:()=>({})});
 await mock('uae-private-generation.mjs',{restorePrivateUaeGeneration:async()=>({receipt:{binding:{generationId:candidate.generationId,generationManifestSha256:candidate.manifestSha256}},paths:Object.fromEntries(['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'].map(name=>[name,name]))})});
 await mock('uae-data-ssh.mjs',{openUaeDataSsh:async()=>({close:async()=>{},call:async(method,params)=>{
  if(method==='observe'){if(params.runtimeShas)assert.deepEqual(params.runtimeShas,[input.pricing,input.serving]);else assert.equal(params.runtimeSha,input.serving);return {version:1,kind:'uae-host-observation-v1',runtimeSha:input.serving,pointer:{current:published?candidate:old},pointerSha256:'f'.repeat(64)};}
  if(method==='init'){hostInstalls++;assert.equal(params.runtimeSha,input.serving);assert.equal(candidate.runtimeSha,input.pricing);return {kind:'uae-data-stage-ready-v1',ready:true,generation:params.generation};}
  if(method==='publish'){published=true;return {generation:{generationId:candidate.generationId,manifestSha256:candidate.manifestSha256}};}
  if(method==='verify_reference'){verifications++;assert.equal(params.runtimeSha,input.serving);return {verified:true};}
  throw Error('unexpected_host_'+method);
 }})});
 const {runUaeCycle}=await import(url('uae-cycle-entry.mjs')+'?green-successor-test');
 const report=await runUaeCycle({root:input.temporary,environment:{RUNNER_TEMP:input.temporary,GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-uae-cycle.yml@refs/heads/main',GITHUB_JOB:'cycle',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ID:'124',GITHUB_RUN_ATTEMPT:'1'}});
 assert.equal(report.completed,true);assert.equal(report.published,true);assert.equal(report.pricingRuntimeSha,input.pricing);assert.equal(report.servingRuntimeSha,input.serving);assert.equal(report.runtimeSha,input.pricing);
 assert.deepEqual([hostInstalls,verifications,sourceCalls],[1,1,0]);
});`;
  const filename=path.join(temporary,'cycle.test.mjs');await fs.writeFile(filename,script);
  const env={...process.env,GREEN_COMPAT_FIXTURE:JSON.stringify({root:ROOT,temporary,pricing:uaeRuntime,serving:greenRuntime,old:koreaRuntime})};delete env.NODE_TEST_CONTEXT;
  const result=spawnSync(process.execPath,['--experimental-test-module-mocks','--test',filename],{env,encoding:'utf8',timeout:30000});
  assert.equal(result.status,0,result.stdout+'\n'+result.stderr);assert.match(result.stdout,/(?:# |ℹ )pass 1/);
});
