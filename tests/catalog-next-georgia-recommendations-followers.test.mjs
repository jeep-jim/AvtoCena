import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF as gallery,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readKoreaPlans,koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters,checkedUaeServingRuntimeObservation} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans,GREEN_CYCLE_PLAN} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans,GEORGIA_CYCLE_PLAN} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {GREEN_PREPARATION_PLAN} from '../scripts/catalog-next/green-native-prepare.mjs';
import {GEORGIA_PREPARATION_PLAN} from '../scripts/catalog-next/georgia-native-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF as exact,GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN as retained,
 GEORGIA_RECOMMENDATIONS_CODE_PATHS,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as japan} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as drive,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as filters} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as ui} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF as presentation} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_LOCAL_EXACT_SOURCE_PROOF as local,GEORGIA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const common=[GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,local.runtimeSha,presentation.runtimeSha,ui.runtimeSha,filters.runtimeSha,japan.runtimeSha];
const prefixes={korea:[UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,...common],
 uae:[GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,...common],green:common,georgia:common.slice(1)};
const choices=market=>[...prefixes[market],exact.runtimeSha];
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
 :market==='uae'?uaeServingObservationParameters(values).runtimeShas
 :checkedParserServingRuntimeChoices(market,{runtimeSha:prefixes[market][0]},values);
function invalidChoices(market){
 const full=choices(market),base=prefixes[market];
 return [full.toReversed(),[...full,exact.runtimeSha],[...base,'f'.repeat(40)],
  [...base,japan.runtimeSha,exact.runtimeSha],[base[0],exact.runtimeSha],
  ...base.map((_,index)=>full.filter((_,position)=>position!==index)),
  ...base.map((_,index)=>full.map((value,position)=>position===index?'e'.repeat(40):value))];
}
function successor(){
 const value={...structuredClone(retained),runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
  retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...GEORGIA_RECOMMENDATIONS_CODE_PATHS],
  codeScope:'catalog-georgia-local-v1',acceptancePolicy:'georgia-functional-observed-timing-v1'};
 delete value.countAcceptance;return value;
}
async function planRoot(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-recommendations-followers-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
 for(const name of ['korea-serving-plan.json','uae-serving-plan.json',...[
  GREEN_CYCLE_PLAN,GREEN_PREPARATION_PLAN,GEORGIA_CYCLE_PLAN,GEORGIA_PREPARATION_PLAN].map(value=>path.basename(value))])
  await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
 return {root,write:plan=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(plan))};
}

test('all four follower chains append only the exact reviewed recommendations runtime after the accepted Japan runtime',()=>{
 assert.equal(georgiaRecommendationsBindingReady(),true);
 assert.equal(exact.runtimeSha,'f0dfda7c45d5e42ee3d3656a00c7f45272753b93');
 assert.equal(exact.runtimeTree,'736ed4f93b5c83ab9b0fb52d5ff7008bef7b8cd3');
 assert.equal(exact.retainedRuntime,'eaf038b01410a29b6f209473ce8eec7b06fd3130');
 assert.equal(exact.retainedRuntime,japan.runtimeSha);assert.equal(retained.runtimeSha,japan.runtimeSha);
 for(const market of Object.keys(prefixes)){
  const full=choices(market),before=structuredClone(full);
  assert.deepEqual(check(market,prefixes[market]),prefixes[market]);
  assert.deepEqual(check(market,prefixes[market].slice(0,-1)),prefixes[market].slice(0,-1));
  assert.deepEqual(check(market,full),full);assert.deepEqual(full,before,'input remains unchanged');
  for(const invalid of invalidChoices(market))assert.throws(()=>check(market,invalid),/serving_runtime_choices/,market);
 }
});

test('serving successors retain each market pricing/preparation plan and reject a changed runtime tuple',async t=>{
 const {root,write}=await planRoot(t),readers=[['korea',readKoreaPlans],['uae',readUaePlans],['green',readGreenCyclePlans]];
 await write(retained);
 const before=Object.fromEntries(await Promise.all(readers.map(async([market,read])=>[market,await read(root)])));
 const georgiaBefore=await readGeorgiaCyclePlans(root);
 await write(successor());
 for(const [market,read]of readers){
  const actual=await read(root);assert.deepEqual(actual.servingRuntimeShas,choices(market));
  assert.deepEqual(actual.plan,before[market].plan);
  if(market==='green')assert.deepEqual(actual.preparationPlan,before[market].preparationPlan);
  else assert.deepEqual(actual.codePlan,before[market].codePlan);
 }
 const georgiaAfter=await readGeorgiaCyclePlans(root);
 assert.deepEqual(georgiaAfter.servingRuntimeShas,[...choices('georgia'),...(japanDriveBindingReady()?[drive.runtimeSha]:[]),...(georgiaGalleryBindingReady()?[gallery.runtimeSha]:[])]);
 assert.deepEqual(georgiaAfter.servingRuntimeShas.slice(0,choices('georgia').length),choices('georgia'));
 assert.deepEqual(georgiaAfter.plan,georgiaBefore.plan);assert.deepEqual(georgiaAfter.preparationPlan,georgiaBefore.preparationPlan);
 assert.equal(georgiaAfter.plan.runtimeSha,local.runtimeSha);
 for(const patch of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:filters.runtimeSha},
  {runtimeDiffSha256:'f'.repeat(64)},{runtimeFiles:[]},{acceptancePolicy:'unbound'},{codeScope:'different'},
  {pricingRuntimeSha:exact.runtimeSha},{pricingRuntimeTree:exact.runtimeTree},{encyclopedia:{unbound:true}}]){
  await write({...successor(),...patch});
  for(const [,read]of readers)await assert.rejects(()=>read(root),/plan_binding/);
 }
 await write(retained);
 for(const [market,read]of readers)assert.deepEqual((await read(root)).servingRuntimeShas,prefixes[market]);
});

test('observed Korea/UAE runtime identities stay within the exact full chain and reject unknown or wrong-market observations',()=>{
 for(const [market,checked]of [['korea',checkedKoreaServingRuntimeObservation],['uae',checkedUaeServingRuntimeObservation]]){
  const chain=choices(market);
  for(const runtimeSha of chain)assert.equal(checked({version:1,kind:market+'-host-observation-v1',runtimeSha},chain),runtimeSha);
  for(const runtimeSha of ['f'.repeat(40),'763093f8051af92d5cfb98b400006ca1548c386a'])
   assert.throws(()=>checked({version:1,kind:market+'-host-observation-v1',runtimeSha},chain),/serving_runtime_observation/);
  assert.throws(()=>checked({version:1,kind:'georgia-host-observation-v1',runtimeSha:exact.runtimeSha},chain),/serving_runtime_observation/);
  assert.throws(()=>checked({version:2,kind:market+'-host-observation-v1',runtimeSha:exact.runtimeSha},chain),/serving_runtime_observation/);
 }
});

test('Python hosts accept the same exact chains, reject malformed branches before IO and observe without changing any market pointer',()=>{
 const script=String.raw`import importlib.util,json,sys,tempfile,pathlib,stat,hashlib,copy
from contextlib import ExitStack
from unittest.mock import patch
v=json.load(sys.stdin)
def forbidden(*args,**kwargs):raise AssertionError('observation attempted a mutation or unbound IO')
with tempfile.TemporaryDirectory(prefix='georgia-recommendations-hosts-') as tmp:
 root=pathlib.Path(tmp)
 for market in v['prefixes']:
  folder=root/market;folder.mkdir()
  current=dict(generationId='gen_'+market+'_987654321_1',manifestSha256='a'*64)
  rollback=dict(generationId='gen_'+market+'_987654320_1',manifestSha256='b'*64)
  data=dict(version=1,kind=market+'-local-accepted-v1',market=market,current=current,rollback=rollback)
  (folder/'accepted.json').write_text(json.dumps(data),encoding='utf8')
 def snapshot():return {str(p.relative_to(root)):p.read_bytes() for p in root.rglob('*') if p.is_file()}
 original=snapshot()
 for market,prefix in v['prefixes'].items():
  filename=market+'-data-host.py' if market in ('korea','uae') else 'parser-market-data-host.py'
  spec=importlib.util.spec_from_file_location('recommendations_host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename))
  m=importlib.util.module_from_spec(spec)
  with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
  full=prefix+[v['runtime']]
  key=market.upper()+('_REVIEWED_RECOMMENDATIONS_SERVING_CHAIN' if market in ('korea','uae') else '_RECOMMENDATIONS_SERVING_CHAIN')
  assert m.GEORGIA_RECOMMENDATIONS_RUNTIME==v['runtime']
  assert list(getattr(m,key))==full
  assert full[-2]==v['retained']
  expected=(market if market in ('korea','uae') else 'parser')+'_host_'
  def rejected(fn,reason):
   try:fn()
   except RuntimeError as error:assert str(error)==expected+reason,str(error)
   else:raise AssertionError(market+' accepted '+reason)
  def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
  # Synthetic CI files may be owned by a non-root runner. Preserve actual
  # pointer parsing and byte reads; replace only host ownership checks.
  def regular(p,maximum=None):
   info=p.lstat();assert stat.S_ISREG(info.st_mode) and info.st_nlink==1
   assert maximum is None or info.st_size<=maximum
   return info
  def directory(p,create=False):assert p==root/market and p.is_dir() and not p.is_symlink() and create is False
  with ExitStack() as stack:
   stack.enter_context(patch.object(m,'ROOT',root/market))
   stack.enter_context(patch.object(m,'regular',side_effect=regular))
   stack.enter_context(patch.object(m,'directory',side_effect=directory))
   for name in ('atomic_json','sync_directory'):stack.enter_context(patch.object(m,name,side_effect=forbidden))
   for name in ('open','replace','unlink','rmdir'):stack.enter_context(patch.object(m.os,name,side_effect=forbidden))
   stack.enter_context(patch.object(m.shutil,'rmtree',side_effect=forbidden))
   for name in ('write_bytes','write_text','mkdir'):stack.enter_context(patch.object(pathlib.Path,name,side_effect=forbidden))
   for name in ('acquire_lock','acquire_runtime_lock'):stack.enter_context(patch.object(m.Session,name,side_effect=forbidden))
   session=m.Session();state=copy.deepcopy(vars(session))
   for chain in (prefix[:-1],prefix,full):
    for sha in (chain if chain==full else [chain[-1]]):
     with patch.object(m,'running_runtime',return_value=runtime(sha)) as running:
      actual=session.observe(dict(runtimeShas=chain))
      assert running.call_count==2
      assert actual==dict(version=1,kind=market+'-host-observation-v1',runtimeSha=sha,
       pointer=json.loads(original[market+'/accepted.json']),pointerSha256=hashlib.sha256(original[market+'/accepted.json']).hexdigest())
      assert vars(session)==state
   for changed in (runtime('f'*40),dict(runtime(v['runtime']),container='d'*64)):
    with patch.object(m,'running_runtime',side_effect=[runtime(v['runtime']),changed]):
     rejected(lambda:session.observe(dict(runtimeShas=full)),'runtime_changed')
   with patch.object(m,'running_runtime',return_value=runtime('f'*40)):
    rejected(lambda:session.observe(dict(runtimeShas=full)),'runtime_changed')
   for bad in v['invalid'][market]+[[v['runtime']]]:
    with patch.object(m,'running_runtime',side_effect=forbidden):
     rejected(lambda:session.observe(dict(runtimeShas=bad)),'observe_input')
   assert snapshot()==original
 assert snapshot()==original
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',
  input:JSON.stringify({runtime:exact.runtimeSha,retained:exact.retainedRuntime,prefixes,
   invalid:Object.fromEntries(Object.keys(prefixes).map(market=>[market,invalidChoices(market)]))})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
