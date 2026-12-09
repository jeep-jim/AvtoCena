import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {plan} from './helpers/japan-drive-page-fill-europe-fixture.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as retained,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as exact}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_LOCAL_RETAINED_SERVING_PLAN as beforeEurope} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as oldJapan} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {unwrapEuropeServingPlan} from '../scripts/catalog-next/europe-serving-continuity.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {readEuropePlans,europeServingObservationParameters,checkedEuropeServingRuntimeObservation} from '../scripts/catalog-next/europe-prepare.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
 :market==='uae'?uaeServingObservationParameters(values).runtimeShas
 :market==='europe'?(europeServingObservationParameters(values).runtimeShas??values)
 :checkedParserServingRuntimeChoices(market,{runtimeSha:values[0]},values);
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-europe-continuity-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
 for(const name of await fs.readdir(path.join(ROOT,directoryName)))if(name.endsWith('.json'))await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
 const write=value=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(value));
 await write(retained);const baseline=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([name,read])=>[name,await read(root)])));
 return {root,write,baseline};
}
test('five data cycles keep their pricing/source plans and add only d507 then 575 to serving history',async t=>{
 const f=await fixture(t);await f.write(plan);
 assert.deepEqual(unwrapEuropeServingPlan(plan),{servingCodePlan:beforeEurope,europeServingCodePlan:plan,europeServingPlans:[retained,plan]});
 for(const [market,read] of Object.entries(readers)){
  const current=await read(f.root),baseline=f.baseline[market],prefix=baseline.servingRuntimeShas,chain=[...prefix,plan.runtimeSha];
  assert.deepEqual(current.plan,baseline.plan,market+' pricing and data plan');assert.deepEqual(current.servingRuntimeShas,chain,market+' serving chain');
  assert.deepEqual(check(market,chain),chain);assert.equal(chain.at(-2),retained.runtimeSha);assert.equal(chain.includes(oldJapan.runtimeSha),false);
  if(market==='korea'||market==='uae'){assert.deepEqual(current.codePlan,baseline.codePlan);assert.deepEqual(current.inheritedServingCodePlan,beforeEurope);}
  if(market==='green'||market==='georgia')assert.deepEqual(current.preparationPlan,baseline.preparationPlan);
  if(market==='europe'){
   assert.deepEqual(current.codePlan,retained);assert.deepEqual(current.servingCodePlan,plan);
   assert.deepEqual(europeServingObservationParameters(chain),{runtimeShas:chain});
   for(const runtimeSha of chain)assert.equal(checkedEuropeServingRuntimeObservation({version:1,kind:'europe-host-observation-v1',runtimeSha},chain),runtimeSha);
   assert.throws(()=>checkedEuropeServingRuntimeObservation({version:1,kind:'europe-host-observation-v1',runtimeSha:oldJapan.runtimeSha},chain),/serving_runtime_observation/);
  }
  const invalid=[[...prefix,'f'.repeat(40)],chain.toReversed(),[...chain,plan.runtimeSha],[...prefix,oldJapan.runtimeSha,plan.runtimeSha],
   ...prefix.map((_,i)=>chain.filter((_,j)=>j!==i))];
  // A legacy singleton is checked by its exact data plan; omission of d507 from
  // a new pair is never accepted as a two-runtime successor history.
  for(const value of invalid)if(market!=='europe'||value.length!==1)assert.throws(()=>check(market,value),/serving_runtime_choices/,market);
 }
 for(const delta of [{runtimeTree:'0'.repeat(40)},{runtimeFiles:[]},{retainedRuntime:beforeEurope.runtimeSha},{countAcceptance:'lower-bound'},
  {pricingRuntimeSha:plan.runtimeSha},{pricingRuntimeTree:'e'.repeat(40)},{encyclopedia:{changed:true}},{minimumYear:null}]){
  await f.write({...plan,...delta});
  for(const read of Object.values(readers))await assert.rejects(()=>read(f.root),/serving_plan_binding|plan_binding/);
 }
});

test('five host observers accept the exact read-only history and reject wrong or abbreviated successor chains before IO',async t=>{
 const f=await fixture(t),prefixes=Object.fromEntries(Object.entries(f.baseline).map(([market,v])=>[market,v.servingRuntimeShas]));
 const script=String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
v=json.load(sys.stdin)
for market in ('korea','uae','green','georgia','europe'):
 filename=market+'-data-host.py' if market in ('korea','uae','europe') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('combined_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename));m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 prefix=v['prefixes'][market];choices=prefix+[v['runtime']]
 expected=(market if market in ('korea','uae','europe') else 'parser')+'_host_'
 def reject(fn,reason):
  try:fn()
  except RuntimeError as e:assert str(e)==expected+reason,str(e)
  else:raise AssertionError(market+' accepted '+reason)
 def forbidden(*a,**k):raise AssertionError('invalid chain reached IO')
 def state(sha):return dict(release=sha,port=3004,container='c'*64)
 with tempfile.TemporaryDirectory(prefix='combined-observer-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for chain in (prefix,choices):
   params={'runtimeSha':chain[0]} if market=='europe' and len(chain)==1 else {'runtimeShas':chain}
   for sha in chain:
    with patch.object(m,'running_runtime',return_value=state(sha)):assert m.Session().observe(params)['runtimeSha']==sha
  if market!='europe':
   assert m.JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME==v['runtime']
   with patch.object(m,'JAPAN_DRIVE_PAGE_FILL_EUROPE_RUNTIME',None),patch.object(m,'running_runtime',side_effect=forbidden):
    reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'observe_input')
  with patch.object(m,'running_runtime',side_effect=[state(prefix[-1]),state(v['runtime'])]):reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  invalid=[choices[::-1],prefix+['f'*40],choices+[v['runtime']],prefix+[v['oldJapan'],v['runtime']]]
  invalid += [choices[:i]+choices[i+1:] for i in range(len(prefix))]
  for bad in invalid:
   with patch.object(m,'running_runtime',side_effect=forbidden):reject(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
print('PASS')`;
 const r=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',timeout:20000,input:JSON.stringify({prefixes,runtime:exact.runtimeSha,oldJapan:oldJapan.runtimeSha})});
 assert.equal(r.status,0,r.stderr||r.stdout);assert.equal(r.stdout.trim(),'PASS');
});

test('China daily continuity retains all old plans and recognizes the combined reader without changing pricing',async t=>{
 const f=await fixture(t),old=await readChinaDailyPlans(f.root);await f.write(plan);const next=await readChinaDailyPlans(f.root);
 assert.deepEqual(next.pricingPlan,old.pricingPlan);
 assert.deepEqual(next.servingPlans.filter(row=>row.runtimeSha!==plan.runtimeSha),old.servingPlans);
 assert.deepEqual(next.servingPlans.filter(row=>row.runtimeSha===plan.runtimeSha),[plan]);
 assert.deepEqual(selectChinaDailyServingPlan(next,retained.runtimeSha),retained);
 assert.deepEqual(selectChinaDailyServingPlan(next,plan.runtimeSha),plan);
 assert.throws(()=>selectChinaDailyServingPlan(next,oldJapan.runtimeSha),/accepted_runtime|serving_runtime|serving_plan/);
});

test('the host reuses one existing Europe readonly mount and never replays its first activation',()=>{
 const script=String.raw`import importlib.util,json,sys,copy
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('combined_host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
v=json.load(sys.stdin);plan={**v['plan'],'mode':'code-update'};old={**v['retained'],'mode':'code-update'}
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
targets=[]
def checked(p,**kw):assert kw=={'verify_files':True};targets.append(p['runtimeSha'])
def inputs(include_europe=True):
 env={};mounts=[];binds=[];candidate=[]
 for market in ('KOREA','UAE','GREEN','GEORGIA')+(('EUROPE',) if include_europe else ()):
  root=str(getattr(m,market+'_LOCAL_ROOT'));dest=getattr(m,market+'_LOCAL_MOUNT');entry='CATALOG_'+market+'_LOCAL_ROOT'
  env[entry]=dest;mounts.append(dict(Type='bind',Source=root,Destination=dest,RW=False));binds.append(root+':'+dest+':ro');candidate.append(entry+'='+dest)
 return [env,mounts,binds,candidate]
def reject(args):
 try:m.add_europe_local_mount(plan,*args)
 except m.ReleaseError:pass
 else:raise AssertionError('invalid retained mount accepted')
with patch.object(m,'assert_europe_preserved_targets',side_effect=checked):
 a=inputs();before=copy.deepcopy(a);binds,candidate=m.add_europe_local_mount(plan,*a)
 assert a==before and binds==a[2] and candidate==a[3] and binds is not a[2] and candidate is not a[3]
 assert len(binds)==5 and len(candidate)==5 and targets==[plan['runtimeSha']]
 bad=[]
 for mutate in (lambda a:a[0].pop('CATALOG_EUROPE_LOCAL_ROOT'),lambda a:a[1][-1].update(RW=True),
  lambda a:a[1].append(copy.deepcopy(a[1][-1])),lambda a:a[2].append(a[2][-1]),lambda a:a[3].append(a[3][-1]),
  lambda a:a[2].append('/foreign:'+m.EUROPE_LOCAL_MOUNT+':ro'),
  lambda a:a[2].append(str(m.EUROPE_LOCAL_ROOT)+':/foreign:ro'),
  lambda a:a[3].append('CATALOG_EUROPE_LOCAL_ROOT=/foreign')):
  value=inputs();mutate(value);bad.append(value)
 bad.append(inputs(False))
 for value in bad:reject(value)
 initial=inputs(False);result=m.add_europe_local_mount(old,*initial)
 assert result[0]==initial[2]+[str(m.EUROPE_LOCAL_ROOT)+':'+m.EUROPE_LOCAL_MOUNT+':ro']
 assert result[1]==initial[3]+['CATALOG_EUROPE_LOCAL_ROOT='+m.EUROPE_LOCAL_MOUNT]
assert m.japan_drive_page_fill_europe_release_binding_ready() is (m.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE is not None)
p={**plan,'mode':'code-update','europeTarget':dict(generationId='gen_europe_123_1',manifestSha256='a'*64)}
for market in ('Korea','Uae','Green','Georgia'):p['preserved'+market+'Target']=dict(generationId='gen_'+market.lower()+'_123_1',manifestSha256='b'*64)
if m.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE is not None:
 p['previousAcceptedState']={'current':{'runtimeSha':old['runtimeSha'],'imageId':'sha256:'+'0'*64}}
try:m._validate_plan(p)
except m.ReleaseError as e:assert str(e)==('china_host_japan_page_fill_europe_parent_acceptance_unbound' if m.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE is None else 'china_host_europe_retained_image'),str(e)
else:raise AssertionError('unbound or foreign image accepted')
print('PASS')`;
 const r=spawnSync('python3',['-I','-B','-c',script,ROOT+'scripts/catalog-next/release-host.py'],{encoding:'utf8',timeout:20000,input:JSON.stringify({plan,retained})});
 assert.equal(r.status,0,r.stderr||r.stdout);assert.equal(r.stdout.trim(),'PASS');
});
