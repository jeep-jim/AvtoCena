import * as recoveryNational from '../scripts/catalog-next/catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from '../scripts/catalog-next/japan-first-results-scope.mjs';
import * as lifecycleNational from '../scripts/catalog-next/japan-lifecycle-scope.mjs';
import * as successorNational from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import * as initialNational from '../scripts/catalog-next/japan-national-initial-scope.mjs';
import {isJapanNationalProfile} from '../scripts/catalog-next/japan-national-code-scope.mjs';
import {isCatalogIdentityProfile} from '../scripts/catalog-next/catalog-identity-code-scope.mjs';
import {checkoutManagementPreparation} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {isJapanDriveCompleteProfile} from '../scripts/catalog-next/japan-drive-complete-code-scope.mjs';
import {isJapanDriveSpeedProfile} from '../scripts/catalog-next/japan-drive-speed-code-scope.mjs';
import {isCatalogAwdProfile} from '../scripts/catalog-next/catalog-brand-model-awd-code-scope.mjs';
import {isCatalogBrandModelProfile} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {isCatalogRailProfile} from '../scripts/catalog-next/catalog-rail-code-scope.mjs';
import {isCatalogRecoveryProfile} from '../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile} from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {isEuropeModelSearchProfile} from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {EUROPE_LOCAL_CODE_SCOPE as scope,EUROPE_LOCAL_TIMING_POLICY as policy,EUROPE_LOCAL_EXACT_SOURCE_PROOF as exact,
 EUROPE_LOCAL_RETAINED_SERVING_PLAN as retained,EUROPE_LOCAL_CODE_PATHS as files,europeLocalBindingReady,isEuropeLocalProfile} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {unwrapEuropeServingPlan} from '../scripts/catalog-next/europe-serving-continuity.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {isJapanDrivePageFillProfile,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as pageFill} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as driveCount} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {isJapanDriveProfile} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isGeorgiaGalleryProfile} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {isGeorgiaLocalProfile} from '../scripts/catalog-next/georgia-local-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const successor=()=>({...retained,...Object.fromEntries(['runtimeSha','runtimeTree','retainedRuntime','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:[...files],codeScope:scope,acceptancePolicy:policy});
const readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans};
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
 :market==='uae'?uaeServingObservationParameters(values).runtimeShas
 :checkedParserServingRuntimeChoices(market,{runtimeSha:values[0]},values);
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-serving-continuity-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
 for(const name of await fs.readdir(path.join(ROOT,directoryName)))if(name.endsWith('.json'))
  await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
 const write=value=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(value));
 await write(retained);
 const baseline=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([market,read])=>[market,await read(root)])));
 return {root,write,baseline};
}

test('four neighboring cycles retain every accepted pricing and data plan under the exact Europe successor',async t=>{
 const f=await fixture(t);assert.equal(isJapanDriveCountProfile(retained),true);
 assert.equal(retained.runtimeSha,driveCount.runtimeSha);
 await f.write(successor());
 if(!europeLocalBindingReady()){
  assert.equal(isEuropeLocalProfile(successor()),false);
  for(const read of Object.values(readers))await assert.rejects(()=>read(f.root),/europe_continuity_serving_plan_binding/);
 }else{
  assert.equal(isEuropeLocalProfile(successor()),true);
  for(const [market,read] of Object.entries(readers)){
   const value=await read(f.root),baseline=f.baseline[market];
   assert.deepEqual(value.plan,baseline.plan);
   assert.deepEqual(value.servingRuntimeShas,[...baseline.servingRuntimeShas,exact.runtimeSha]);
   assert.deepEqual(check(market,value.servingRuntimeShas),value.servingRuntimeShas);
   if(market==='korea'||market==='uae'){
    assert.deepEqual(value.codePlan,baseline.codePlan);
    assert.deepEqual(value.servingCodePlan,successor());assert.deepEqual(value.inheritedServingCodePlan,retained);
   }else assert.deepEqual(value.preparationPlan,baseline.preparationPlan);
  }
 }
 // Every historical choice remains accepted; neither arbitrary successors nor
 // an abbreviated ancestor list can obtain serving authority.
 for(const [market,baseline] of Object.entries(f.baseline)){
  const previous=baseline.servingRuntimeShas;assert.deepEqual(check(market,previous),previous);
  assert.equal(previous.includes(pageFill.runtimeSha),false);
  const historicalPageFill=[...previous,pageFill.runtimeSha];
  assert.deepEqual(check(market,historicalPageFill),historicalPageFill);
  const next=[...previous,exact.runtimeSha];
  assert.equal(next.length,historicalPageFill.length);
  for(const invalid of [[...previous,'9'.repeat(40)],next.toReversed(),[...next,exact.runtimeSha],
      [...historicalPageFill,exact.runtimeSha],[...previous.slice(0,-1),pageFill.runtimeSha,exact.runtimeSha],
      ...previous.map((_,index)=>next.filter((_,i)=>i!==index))])
   assert.throws(()=>check(market,invalid),/serving_runtime_choices/,market);
 }
 for(const change of [{runtimeSha:'9'.repeat(40)},{runtimeTree:'8'.repeat(40)},{runtimeFiles:[]},
  {retainedRuntime:'7'.repeat(40)},{runtimeDiffSha256:'6'.repeat(64)},
  {pricingRuntimeSha:exact.runtimeSha},{pricingRuntimeTree:'5'.repeat(40)},{encyclopedia:{unbound:true}},
  {market:'europe'},{minimumYear:null}]){
  await f.write({...successor(),...change});
  for(const read of Object.values(readers))await assert.rejects(()=>read(f.root),/europe_continuity_serving_plan_binding/);
 }
});

test('unwrap does not expand a historical profile or admit an unsealed Europe source',()=>{
 assert.deepEqual(unwrapEuropeServingPlan(retained),{servingCodePlan:retained,europeServingCodePlan:null});
 assert.throws(()=>unwrapEuropeServingPlan({...successor(),runtimeFiles:[]}),/europe_continuity_serving_plan_binding/);
});

test('all four host observers accept only the complete frozen extension and refuse shortened foreign chains before IO',async t=>{
 const f=await fixture(t),prefixes=Object.fromEntries(Object.entries(f.baseline).map(([market,plans])=>[market,plans.servingRuntimeShas]));
 const script=String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
v=json.load(sys.stdin)
for market in ('korea','uae','green','georgia'):
 filename=market+'-data-host.py' if market in ('korea','uae') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('europe_host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename))
 m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 # Production authority must be frozen together with the JS source. During
 # preparation the explicit null pin authorizes nothing.
 assert m.EUROPE_LOCAL_RUNTIME==(v['runtime'] if v['ready'] else None)
 prefix=v['prefixes'][market];runtime=v['runtime'] if v['ready'] else '9'*40;choices=prefix+[runtime]
 key=market.upper()+('_REVIEWED_EUROPE_SERVING_CHAIN' if market in ('korea','uae') else '_EUROPE_SERVING_CHAIN')
 assert list(getattr(m,key))==prefix+[m.EUROPE_LOCAL_RUNTIME]
 expected=(market if market in ('korea','uae') else 'parser')+'_host_'
 def reject(fn,reason):
  try:fn()
  except RuntimeError as error:assert str(error)==expected+reason,str(error)
  else:raise AssertionError(market+' accepted '+reason)
 def forbidden(*args,**kwargs):raise AssertionError('invalid chain reached host IO')
 def state(sha):return dict(release=sha,port=3004,container='c'*64)
 with tempfile.TemporaryDirectory(prefix='europe-observer-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  with patch.object(m,'EUROPE_LOCAL_RUNTIME',None),patch.object(m,'running_runtime',side_effect=forbidden):
   reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'observe_input')
  # A synthetic exact pin exercises the already reviewed host branch without
  # making that pin available outside this isolated module.
  with patch.object(m,'EUROPE_LOCAL_RUNTIME',runtime),patch.object(m,key,tuple(choices)):
   for chain in (prefix,choices):
    for sha in chain:
     with patch.object(m,'running_runtime',return_value=state(sha)):
      assert m.Session().observe(dict(runtimeShas=chain))['runtimeSha']==sha
   with patch.object(m,'running_runtime',side_effect=[state(prefix[-1]),state(runtime)]):
    reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
   invalid=[choices[::-1],prefix+['f'*40],choices+[runtime],prefix[:-1]+[runtime]]
   invalid += [choices[:i]+choices[i+1:] for i in range(len(prefix))]
   for bad in invalid:
    with patch.object(m,'running_runtime',side_effect=forbidden):
     reject(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',input:JSON.stringify({runtime:exact.runtimeSha,ready:europeLocalBindingReady(),prefixes})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

const command=(cwd,args)=>execFileSync('/usr/bin/git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
for(const market of ['korea','uae'])test(market+' checkout verifies the Europe successor while keeping its accepted pricing worktree untouched',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-inherited-checkout-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=path.join(root,'origin');await fs.mkdir(origin);command(origin,['init','--quiet']);
 command(origin,['config','user.name','Fixture']);command(origin,['config','user.email','fixture@example.invalid']);
 const commit=async name=>{await fs.writeFile(path.join(origin,name),name);command(origin,['add',name]);command(origin,['commit','--quiet','-m',name]);return command(origin,['rev-parse','HEAD']).trim();};
 const pricing=await commit('pricing'),pricingTree=command(origin,['rev-parse',pricing+'^{tree}']).trim(),prior=await commit('prior'),next=await commit('europe');
 const title=market==='korea'?'Korea':'Uae',name='checkout'+title+'Runtime',raw=await fs.readFile(path.join(ROOT,'scripts/catalog-next/'+market+'-prepare.mjs'),'utf8');
 const begin=raw.indexOf('export async function '+name+'('),end=raw.indexOf('\nexport async function seal'+title+'File',begin);
 assert(begin>=0&&end>begin);const body=raw.slice(begin,end).replace('export async function ','async function ');
 const published={...successor(),runtimeSha:'e'.repeat(40)},directory=path.join(root,market+'-runtime-'+pricing),fetches=[],verified=[];
 const unchanged=()=>{assert.equal(command(directory,['rev-parse','HEAD']).trim(),pricing);assert.equal(command(directory,['status','--porcelain']),'');};
 const execute=async(bin,args,options)=>{
  assert.equal(bin,'/usr/bin/git');let mapped=args;
  if(args.includes('fetch')){
   fetches.push({ref:args.at(-1),depth:args.find(arg=>arg.startsWith('--depth='))});
   assert([pricing,retained.runtimeSha,published.runtimeSha].includes(args.at(-1)));
   mapped=args.map(arg=>arg==='https://github.com/jeep-jim/AvtoCena.git'?'file://'+origin:arg===retained.runtimeSha?prior:arg===published.runtimeSha?next:arg);
  }
  return {stdout:command(options.cwd,mapped)};
 };
 const context={fs,path,execute,recoveryNational,acceptedRecoveryNational,firstResults,lifecycleNational,successorNational,
  checkoutManagementPreparation:async options=>{const value=await checkoutManagementPreparation(options);assert.equal(value,null,'historical checkout must not activate a new producer');return value;},systemPath:process.env.PATH,initialNational,isJapanNationalProfile,isCatalogIdentityProfile,isJapanDriveCompleteProfile,isJapanDriveSpeedProfile,isCatalogAwdProfile,isCatalogBrandModelProfile,isCatalogRailProfile,isCatalogRecoveryProfile,isEuropeModelSearchSpeedProfile,isEuropeModelSearchProfile,isJapanDrivePageFillEuropeProfile,isJapanDrivePageFillProfile,isJapanDriveCountProfile,isJapanDriveProfile,isGeorgiaGalleryProfile,isGeorgiaLocalProfile,
  isGreenLocalProfile:()=>false,isEuropeLocalProfile:value=>value===published,
  verifyGeorgiaLocalPricingProjection:async({plan})=>{assert.equal(plan,retained);unchanged();verified.push('retained');},
  verifyEuropeLocalPricingProjection:async({git,plan})=>{assert.equal(plan,published);unchanged();assert.equal((await git(['rev-list','--parents','-n','1',next])).trim(),next+' '+prior);verified.push('europe');},
  need:(value,code)=>{if(!value)throw Error(market+'_prepare_'+code);},
  ['read'+title+'Plans']:async()=>({plan:{runtimeSha:pricing,runtimeTree:pricingTree},codePlan:{},servingCodePlan:published,inheritedServingCodePlan:retained,greenServingPlan:null}),
  ['verify'+title+'LocalReviewedSource']:async()=>unchanged(),['verify'+title+'LocalPricingProjection']:async()=>unchanged()};
 const run=vm.runInNewContext(body+'\n'+name,context);
 assert.equal((await run({root:ROOT,runnerTemp:root,install:false})).directory,directory);unchanged();
 assert.deepEqual(verified,['retained','europe']);assert.deepEqual(fetches,[{ref:pricing,depth:'--depth=2'},{ref:retained.runtimeSha,depth:'--depth=4'},{ref:published.runtimeSha,depth:'--depth=2'}]);
});
