import {checkoutManagementPreparation} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isJapanDrivePageFillProfile,japanDrivePageFillBindingReady,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as exact,
 JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN as retained,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as count} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {isJapanDriveProfile,JAPAN_DRIVE_EXACT_SOURCE_PROOF as drive,JAPAN_DRIVE_RETAINED_SERVING_PLAN as recommendationsPlan} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_EXACT_SOURCE_PROOF as gallery} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {isGeorgiaLocalProfile,GEORGIA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';
import {verifyGeorgiaRecommendationsReviewedSource} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const common=['b638952e1c32255b2aa44999894c4712532cdafb','21abbc5081cfda6175d237fd3a3b11c0d6b7194b',
 'c57909c8456dfd81ce7175f9e7bf59d4190bf2f3','6e493dd3c8ddf86dc44904391ca69cd9454d39c5',
 '4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e','eaf038b01410a29b6f209473ce8eec7b06fd3130',
 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',drive.runtimeSha,count.runtimeSha];
const prefixes={korea:[UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,...common],
 uae:[GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,...common],green:common,georgia:common.slice(1)};
const successor=()=>({...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_PAGE_FILL_CODE_PATHS]});
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
 :market==='uae'?uaeServingObservationParameters(values).runtimeShas
 :checkedParserServingRuntimeChoices(market,{runtimeSha:prefixes[market][0]},values);

test('page-fill successor extends only the accepted count chain and keeps historical choices intact',()=>{
 assert.equal(japanDrivePageFillBindingReady(),true,'only an exact reviewed native successor may be released');
 assert.deepEqual({runtimeSha:drive.runtimeSha,runtimeTree:drive.runtimeTree,retainedRuntime:drive.retainedRuntime,runtimeDiffSha256:drive.runtimeDiffSha256},
  {runtimeSha:'8f04ee098658b4c0930f3c47e69a23040a8af462',runtimeTree:'113d4413d87795460f98605664c27cbcfd0233ef',
   retainedRuntime:'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',runtimeDiffSha256:'b1c69f13cffc4ae34283a06bd7492c82ac38a801402c0394a7e22ccbd29e3d9d'});
 assert.equal(exact.retainedRuntime,count.runtimeSha);
 assert.equal(retained.runtimeSha,count.runtimeSha);
 assert.equal(count.runtimeSha,'cddbf8b56612f71b4a18f55417adde16704109ad');
 assert.equal(count.runtimeTree,'6bf127fe2e950022ab0827ad425acb79845d3261');
 assert.equal(isJapanDriveCountProfile(retained),true);
 assert.equal(GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,common[0]);
 for(const [market,prefix] of Object.entries(prefixes)){
  const next=[...prefix,exact.runtimeSha];
  assert.deepEqual(check(market,prefix),prefix);
  assert.deepEqual(check(market,prefix.slice(0,-1)),prefix.slice(0,-1));
  assert.deepEqual(check(market,next),next);
  const invalid=[next.toReversed(),[...prefix,'f'.repeat(40)],[...next,exact.runtimeSha],
   [...prefix.slice(0,-1),exact.runtimeSha],[...prefix,gallery.runtimeSha,exact.runtimeSha]];
  for(let i=0;i<prefix.length;i++)invalid.push(next.filter((_,j)=>j!==i));
  for(const values of invalid)assert.throws(()=>check(market,values),/serving_runtime_choices/,market);
 }
});

test('neighbor plan readers preserve their pricing and data plans across the exact page-fill successor',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-drive-page-fill-plans-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
 for(const name of await fs.readdir(path.join(ROOT,directoryName)))if(name.endsWith('.json'))
  await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
 const write=value=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(value));
 const readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans};
 await write(retained);
 const baseline=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([market,read])=>[market,await read(root)])));
 const chinaBaseline=await readChinaDailyPlans(root);
 await write(successor());
 const china=await readChinaDailyPlans(root);
 assert.deepEqual(china.pricingPlan,chinaBaseline.pricingPlan);
 for(const prior of chinaBaseline.servingPlans)assert.deepEqual(selectChinaDailyServingPlan(china,prior.runtimeSha),prior);
 assert.deepEqual(selectChinaDailyServingPlan(china,exact.runtimeSha),successor());
 assert.throws(()=>selectChinaDailyServingPlan(china,'f'.repeat(40)),/accepted_runtime/);
 for(const [market,read]of Object.entries(readers)){
  const actual=await read(root);
  assert.deepEqual(actual.servingRuntimeShas,[...prefixes[market],exact.runtimeSha]);
  assert.deepEqual(actual.plan,baseline[market].plan);
  if(market==='korea'||market==='uae')assert.deepEqual(actual.codePlan,baseline[market].codePlan);
  else assert.deepEqual(actual.preparationPlan,baseline[market].preparationPlan);
 }
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:recommendationsPlan.runtimeSha},
  {runtimeFiles:[]},{runtimeDiffSha256:'d'.repeat(64)}]){
  await write({...successor(),...change});
  for(const [market,read]of Object.entries(readers))await assert.rejects(()=>read(root),undefined,market+' '+Object.keys(change)[0]);
 }
 // Georgia's reader binds its own preparation/data plan and serving identity;
 // these three readers additionally consume the shared pricing envelope.
 for(const change of [{pricingRuntimeSha:exact.runtimeSha},{encyclopedia:{unbound:true}}]){
  await write({...successor(),...change});
  for(const market of ['korea','uae','green'])await assert.rejects(()=>readers[market](root),undefined,market+' '+Object.keys(change)[0]);
 }
});

test('all data hosts reject partial and unbound successor chains before host IO',()=>{
 const script=String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
v=json.load(sys.stdin)
for market in ('korea','uae','green','georgia'):
 filename=market+'-data-host.py' if market in ('korea','uae') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('count_host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename))
 m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 assert m.JAPAN_DRIVE_PAGE_FILL_RUNTIME==v['runtime']
 prefix=v['prefixes'][market];choices=prefix+[v['runtime']]
 key=market.upper()+('_REVIEWED_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN' if market in ('korea','uae') else '_JAPAN_DRIVE_PAGE_FILL_SERVING_CHAIN')
 assert list(getattr(m,key))==choices
 expected=(market if market in ('korea','uae') else 'parser')+'_host_'
 def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
 def reject(fn,reason):
  try:fn()
  except RuntimeError as error:assert str(error)==expected+reason,str(error)
  else:raise AssertionError(market+' accepted '+reason)
 def forbidden(*a,**k):raise AssertionError('invalid chain reached host IO')
 with tempfile.TemporaryDirectory(prefix='drive-page-fill-host-') as tmp,patch.object(m,'ROOT',pathlib.Path(tmp)/'absent'):
  for chain in (prefix,prefix[:-1],choices):
   for sha in chain:
    with patch.object(m,'running_runtime',return_value=runtime(sha)):
     assert m.Session().observe(dict(runtimeShas=chain))['runtimeSha']==sha
  with patch.object(m,'running_runtime',side_effect=[runtime(prefix[-1]),runtime(v['runtime'])]):
   reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  invalid=[choices[::-1],prefix+['f'*40],choices+[v['runtime']],prefix[:-1]+[v['runtime']],prefix+[v['gallery'],v['runtime']]]
  invalid += [choices[:i]+choices[i+1:] for i in range(len(prefix))]
  for bad in invalid:
   with patch.object(m,'running_runtime',side_effect=forbidden):
    reject(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
  with patch.object(m,'JAPAN_DRIVE_PAGE_FILL_RUNTIME',None),patch.object(m,'running_runtime',side_effect=forbidden):
   reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'observe_input')
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',input:JSON.stringify({runtime:exact.runtimeSha,prefixes,gallery:gallery.runtimeSha})});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

const sourceUrl='https://github.com/jeep-jim/AvtoCena.git';
const command=(cwd,args)=>execFileSync('/usr/bin/git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
async function checkout(t,market,legacyDepth=false){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'drive-page-fill-checkout-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=path.join(root,'origin');await fs.mkdir(origin);command(origin,['init','--quiet']);
 command(origin,['config','user.name','Fixture']);command(origin,['config','user.email','fixture@example.invalid']);
 const commit=async name=>{await fs.writeFile(path.join(origin,name),name+'\n');command(origin,['add',name]);command(origin,['commit','--quiet','-m',name]);return command(origin,['rev-parse','HEAD']).trim();};
 const pricing=await commit('pricing'),pricingTree=command(origin,['rev-parse',pricing+'^{tree}']).trim();
 const shared=await commit('shared'),recommendations=await commit('recommendations'),oldDrive=await commit('drive'),oldCount=await commit('count'),pageFill=await commit('page-fill');
 const title=market==='korea'?'Korea':'Uae',name='checkout'+title+'Runtime';
 const raw=await fs.readFile(path.join(ROOT,'scripts/catalog-next/'+market+'-prepare.mjs'),'utf8');
 const start=raw.indexOf('export async function '+name+'('),end=raw.indexOf('\nexport async function seal'+title+'File',start);
 assert.ok(start>=0&&end>start);
 let body=raw.slice(start,end).replace('export async function ','async function ');
 if(legacyDepth){const current="isJapanDrivePageFillProfile(servingCodePlan)?'--depth=5'";
  assert.equal(body.split(current).length,2);body=body.replace(current,"isJapanDrivePageFillProfile(servingCodePlan)?'--depth=4'");}
 const plan=successor(),directory=path.join(root,market+'-runtime-'+pricing),fetches=[];
 const aliases=new Map([[exact.runtimeSha,pageFill],[count.runtimeSha,oldCount],[drive.runtimeSha,oldDrive],[recommendationsPlan.runtimeSha,recommendations],[recommendationsPlan.retainedRuntime,shared]]);
 const checkPricing=()=>{assert.equal(command(directory,['rev-parse','HEAD']).trim(),pricing);assert.equal(command(directory,['status','--porcelain']),'');};
 const execute=async(bin,args,options)=>{
  assert.equal(bin,'/usr/bin/git');let actual=args;
  if(args.includes('fetch')){fetches.push({ref:args.at(-1),depth:args.find(x=>x.startsWith('--depth='))});
   assert.ok([pricing,exact.runtimeSha].includes(args.at(-1)));
   actual=args.map(x=>x===sourceUrl?'file://'+origin:aliases.get(x)??x);}
  return {stdout:command(options.cwd,actual)};
 };
 let ancestryPassed=false;
 const verifyServing=async({git,plan:received})=>{
  assert.equal(received,plan);checkPricing();
  assert.equal((await git(['rev-list','--parents','-n','1',pageFill])).trim(),pageFill+' '+oldCount);
  assert.equal((await git(['rev-list','--parents','-n','1',oldCount])).trim(),oldCount+' '+oldDrive);
  assert.equal((await git(['rev-list','--parents','-n','1',oldDrive])).trim(),oldDrive+' '+recommendations);
  const reachedTree=Error('inherited_parent_passed');
  try{await verifyGeorgiaRecommendationsReviewedSource({plan:recommendationsPlan,git:async args=>{
   if(args[0]==='rev-parse')throw reachedTree;
   assert.deepEqual(args,['rev-list','--parents','-n','1',recommendationsPlan.runtimeSha]);
   return (await git(['rev-list','--parents','-n','1',recommendations])).replaceAll(recommendations,recommendationsPlan.runtimeSha).replaceAll(shared,recommendationsPlan.retainedRuntime);
  }});assert.fail('exact inherited verifier must reach tree check');}
  catch(error){if(error!==reachedTree)throw error;ancestryPassed=true;}
 };
 const context={fs,path,execute,
  checkoutManagementPreparation:async options=>{const value=await checkoutManagementPreparation(options);assert.equal(value,null,'historical checkout must not activate a new producer');return value;},systemPath:process.env.PATH,isJapanDrivePageFillProfile,isJapanDriveCountProfile,isJapanDriveProfile,isGeorgiaGalleryProfile,isGeorgiaLocalProfile,
  isGreenLocalProfile:()=>false,verifyGeorgiaLocalPricingProjection:verifyServing,
  need:(ok,code)=>{if(!ok)throw Error(market+'_prepare_'+code);},
  ['read'+title+'Plans']:async()=>({plan:{runtimeSha:pricing,runtimeTree:pricingTree},codePlan:{},servingCodePlan:plan,greenServingPlan:null}),
  ['verify'+title+'LocalReviewedSource']:async()=>checkPricing(),['verify'+title+'LocalPricingProjection']:async()=>checkPricing()};
 const run=vm.runInNewContext(body+'\n'+name,context);
 if(legacyDepth)await assert.rejects(run({root:ROOT,runnerTemp:root,install:false}),/georgia_recommendations_direct_parent/);
 else assert.equal((await run({root:ROOT,runnerTemp:root,install:false})).directory,directory);
 assert.equal(ancestryPassed,!legacyDepth);checkPricing();
 assert.deepEqual(fetches,[{ref:pricing,depth:'--depth=2'},{ref:exact.runtimeSha,depth:legacyDepth?'--depth=4':'--depth=5'}]);
}
for(const market of ['korea','uae']){
 test(market+' page-fill checkout preserves accepted count, drive and recommendations ancestry',t=>checkout(t,market));
 test(market+' four-commit page-fill checkout cannot establish the inherited source parent',t=>checkout(t,market,true));
}
