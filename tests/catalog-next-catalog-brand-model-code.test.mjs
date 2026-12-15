import {writeMarketPlans} from './helpers/market-plan-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as child from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {runChinaCodeCycle} from '../scripts/catalog-next/code-controller.mjs';
import {servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';
import {CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES,CATALOG_RECOVERY_RUNTIME_TEST_FILES} from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import {nativeMetadata,driveLive,sharedLive,evidence} from './helpers/japan-drive-page-fill-europe-fixture.mjs';
import {japanDrivePageFillEuropeFixtureProofPassed,japanDrivePageFillEuropeLiveEvidencePassed} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {japanDriveScalarCountLiveRuntime,japanDriveLiveAcceptancePassed} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {europeLocalFixtureProofPassed} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readEuropePlans,europeServingObservationParameters} from '../scripts/catalog-next/europe-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {exact,retained,plan,promote,pricingProof} from './helpers/catalog-brand-model-fixture.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const ACCEPTED_RAIL_IMAGE='sha256:3f3f0a7202817563a1d8537a152faa699b7c529d8027265ae4b7fe25ccb29778';

test('one exact source child retains the actual140 image and leaves historical family profiles intact',async()=>{
 assert.equal(child.catalogBrandModelBindingReady(),true);assert.equal(child.isCatalogBrandModelProfile(plan),true);
 assert.equal(child.catalogBrandModelReleaseBindingReady(),true);assert.equal(child.CATALOG_BRAND_MODEL_RELEASE_READY,true);
 assert.equal(child.CATALOG_BRAND_MODEL_RETAINED_IMAGE,ACCEPTED_RAIL_IMAGE);assert.equal(child.catalogBrandModelReceipt({}),false);
 assert.equal(family.isEuropeLocalProfile(retained),true);assert.equal(family.isEuropeLocalProfile(plan),true);
 assert.deepEqual(family.europeLocalServingHistory(plan),[...family.europeLocalServingHistory(retained),plan]);
 assert.deepEqual(family.europeLocalRetainedServingPlan(plan),retained);assert.equal(family.europeLocalRetainedImage(plan),ACCEPTED_RAIL_IMAGE);
 assert.deepEqual(family.europeLocalPricingExceptions(plan),['apps/web/lib/catalog/market-logistics.ts']);
 assert.equal(child.catalogBrandModelSourceProofPassed(exact,plan),true);
 // Structural validator examples; neither this object nor the receipt is an
 // exported private acceptance witness.
 const current={runtimeSha:retained.runtimeSha,imageId:ACCEPTED_RAIL_IMAGE,
  pricingRuntimeSha:retained.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(child.checkedCatalogBrandModelAcceptedPredecessor(current),current);
 for(const delta of [{runtimeSha:retained.retainedRuntime},{imageId:null},{imageId:'sha256:'+'0'.repeat(64)},
  {pricingRuntimeSha:'0'.repeat(40)},{proof:null}])
  assert.throws(()=>child.checkedCatalogBrandModelAcceptedPredecessor({...current,...delta}),/accepted_parent/);
 const receipt={release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
  retainedRuntimeSha:retained.runtimeSha,retainedImageId:ACCEPTED_RAIL_IMAGE};
 assert.equal(child.catalogBrandModelReceipt(receipt),true);
 for(const delta of [{retainedRuntimeSha:retained.retainedRuntime},{retainedImageId:null},{retainedImageId:'sha256:'+'0'.repeat(64)},
  {countAcceptance:null},{transition:'generation-update'}])assert.equal(child.catalogBrandModelReceipt({...receipt,...delta}),false);
 for(const delta of [{runtimeSha:retained.runtimeSha},{runtimeSha:'3ea6a2d5fbadc3fba6f10f09817f456062408d05'},{runtimeTree:'0'.repeat(40)},{retainedRuntime:'1'.repeat(40)},
  {runtimeFiles:plan.runtimeFiles.slice(1)},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeDiffSha256:'0'.repeat(64)},{countAcceptance:null},{codeScope:'catalog-korea-local-v1'}])
  assert.equal(child.isCatalogBrandModelProfile({...plan,...delta}),false,JSON.stringify(delta));
 let calls=0;const forbidden=()=>{calls++;throw Error('external capability forbidden');};
 const input={plan,imageId:'sha256:'+'9'.repeat(64),invocation:{version:1,sourceSha:'1'.repeat(40)},owner:{revision:'1'.repeat(40)},
  storage:new Proxy({},{get:()=>forbidden}),stageCodeRelease:forbidden,recoverRelease:forbidden};
 await assert.rejects(()=>runChinaCodeCycle({...input,plan:{...plan,runtimeTree:'0'.repeat(40)}}),/europe_local_profile|catalog_brand_model_profile/);
 assert.equal(calls,0,'malformed profiles cannot reach storage/host');
});

test('disabled flag or missing accepted image still blocks the actual controller before any capability call',()=>{
 const bindingUrl=new URL('../scripts/catalog-next/catalog-brand-model-binding.mjs',import.meta.url).href;
 for(const [ready,image] of [[false,null],[false,ACCEPTED_RAIL_IMAGE],[true,null]]){
  // Only this child process sees the synthetic two-pin variant. The production
  // module and checked-in actual140 binding are never written or repinned.
  const fromReady='export const CATALOG_BRAND_MODEL_RELEASE_READY=true;';
  const fromImage='export const CATALOG_BRAND_MODEL_RETAINED_IMAGE='+JSON.stringify(ACCEPTED_RAIL_IMAGE)+';';
  const loader=`export async function load(url,context,nextLoad){
   const result=await nextLoad(url,context);if(url!==${JSON.stringify(bindingUrl)})return result;
   let source=String(result.source);
   for(const [from,to] of ${JSON.stringify([[fromReady,'export const CATALOG_BRAND_MODEL_RELEASE_READY='+ready+';'],
    [fromImage,'export const CATALOG_BRAND_MODEL_RETAINED_IMAGE='+JSON.stringify(image)+';']])}){
    if(source.split(from).length!==2)throw Error('test_binding_bytes');source=source.replace(from,to);
   }return {...result,source};
  }`;
  const script=`import assert from 'node:assert/strict';import {register} from 'node:module';
   register(${JSON.stringify('data:text/javascript,'+encodeURIComponent(loader))},import.meta.url);
   const child=await import(${JSON.stringify(new URL('../scripts/catalog-next/catalog-brand-model-code-scope.mjs',import.meta.url).href)});
   const {plan}=await import(${JSON.stringify(new URL('./helpers/catalog-brand-model-fixture.mjs',import.meta.url).href)});
   const {runChinaCodeCycle}=await import(${JSON.stringify(new URL('../scripts/catalog-next/code-controller.mjs',import.meta.url).href)});
   assert.equal(child.catalogBrandModelBindingReady(),true);assert.equal(child.catalogBrandModelReleaseBindingReady(),false);
   let calls=0;const forbidden=()=>{calls++;throw Error('external capability forbidden');};
   const input={plan,imageId:${JSON.stringify(ACCEPTED_RAIL_IMAGE)},invocation:{version:1,sourceSha:'1'.repeat(40)},owner:{revision:'1'.repeat(40)},
    storage:new Proxy({},{get:()=>forbidden}),stageCodeRelease:forbidden,recoverRelease:forbidden};
   await assert.rejects(()=>runChinaCodeCycle(input),/catalog_brand_model_parent_acceptance_unbound/);
   assert.equal(calls,0);console.log(JSON.stringify({releaseReady:false,capabilityCalls:calls}));`;
  const result=spawnSync(process.execPath,['--import','tsx','--import',ROOT+'tests/helpers/offline-fetch.mjs',
   '--input-type=module','-e',script],{cwd:ROOT,encoding:'utf8',timeout:20000});
  assert.equal(result.status,0,result.stderr||result.stdout);
  assert.deepEqual(JSON.parse(result.stdout),{releaseReady:false,capabilityCalls:0});
 }
});

test('nested pricing proof retains the full rail projection and rejects partial or altered preservation claims',()=>{
 const good=pricingProof();assert.equal(servingPricingCompatibilityPassed(good,plan),true);
 const flags=['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];
 for(const key of flags){const bad=structuredClone(good);bad.europeLocalPricingProjection[key]=!bad.europeLocalPricingProjection[key];
  assert.equal(servingPricingCompatibilityPassed(bad,plan),false,key);}
 for(const change of [p=>p.retainedPricingProjection.formulasUnchanged=false,
  p=>p.retainedPricingProjection.retainedPricingProjection.retainedPricingProjection.europeProjection.formulasUnchanged=false,
  p=>p.acceptedPricingPathsUnchanged=true,p=>p.projectedPricingFiles=[],p=>p.uaeFreight={...p.uaeFreight,afterUsd:3000},p=>p.uaeFreight=null,
  p=>p.retainedSourceManifestSha256='0'.repeat(64),p=>p.originalPricingFiles={}]){
  const bad=structuredClone(good);change(bad.europeLocalPricingProjection);assert.equal(servingPricingCompatibilityPassed(bad,plan),false);
 }
});

test('retained native tests and Japan/Europe witnesses remain mandatory without borrowing scalar count acceptance',()=>{
 for(const name of CATALOG_RECOVERY_RUNTIME_TEST_FILES)assert(CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES.includes(name),name);
 for(const name of child.CATALOG_BRAND_MODEL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)))
  assert(CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES.includes(name),name);
 for(const name of ['tests/saved-month-market-reload.test.ts','tests/europe-recommendation-fallback.test.ts',
  'tests/japan-sanctions-filter.test.ts','tests/catalog-brand-rail-interactions.test.ts'])
  assert(CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES.includes(name),name);
 assert.equal(japanDriveScalarCountLiveRuntime(plan.runtimeSha),false);
 assert.equal(japanDrivePageFillEuropeFixtureProofPassed(promote(nativeMetadata.fixtures.japan),plan),true);
 assert.equal(europeLocalFixtureProofPassed(promote(nativeMetadata.fixtures.europe),plan),true);
 assert.equal(japanDrivePageFillEuropeFixtureProofPassed(nativeMetadata.fixtures.japan,plan),false);
 const shared=promote(sharedLive()),drive=promote(driveLive());
 const binding={runtimeSha:plan.runtimeSha,nonce:drive.nonce,generationManifestSha256:drive.generationManifestSha256,oracleSha256:drive.oracleSha256};
 assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,drive),binding),true);
 assert.equal(japanDriveLiveAcceptancePassed(drive,binding),true);
 for(const change of [v=>v.continuation.rows=47,v=>v.continuation.retainedPrefix=false,v=>v.continuation.queryPreserved=false,
  v=>v.queries[0].total=24,v=>v.browserObservations[0].marketTotal='73']){
  const bad=structuredClone(drive);change(bad);assert.equal(japanDriveLiveAcceptancePassed(bad,binding),false);
 }
});

test('all five existing data cycles append only exact rail then child, with JS/Python parity and unchanged pricing plans',async t=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'brand-model-continuity-'));t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
 const dir='.github/operations/catalog-next';await fs.cp(path.join(ROOT,dir),path.join(tmp,dir),{recursive:true,dereference:true});
 const file=path.join(tmp,dir,'china-code-serving-plan.json'),readers={korea:readKoreaPlans,uae:readUaePlans,
  green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
 await writeMarketPlans(file,JSON.stringify(retained));
 const before=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([name,read])=>[name,await read(tmp)])));
 await writeMarketPlans(file,JSON.stringify(plan));const choices={};
 for(const [market,read] of Object.entries(readers)){
  const after=await read(tmp),expected=[...before[market].servingRuntimeShas,plan.runtimeSha];choices[market]=expected;
  assert.deepEqual(after.plan,before[market].plan,market+' data/pricing plan');assert.deepEqual(after.servingRuntimeShas,expected,market);
  const check=values=>market==='korea'?koreaServingObservationParameters(values).runtimeShas:market==='uae'?uaeServingObservationParameters(values).runtimeShas
   :market==='europe'?europeServingObservationParameters(values).runtimeShas:checkedParserServingRuntimeChoices(market,{runtimeSha:values[0]},values);
  assert.deepEqual(check(expected),expected);
  for(const bad of [expected.toReversed(),expected.slice(0,-2).concat(plan.runtimeSha),[...expected,plan.runtimeSha],
   expected.slice(0,-1).concat('1'.repeat(40),plan.runtimeSha)])assert.throws(()=>check(bad),/serving_runtime_choices/,market);
 }
 const script=String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
v=json.load(sys.stdin)
for market,choices in v['choices'].items():
 filename=market+'-data-host.py' if market in ('korea','uae','europe') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('brand_model_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename))
 m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 assert m.CATALOG_BRAND_MODEL_RUNTIME==v['runtime']
 def forbidden(*a,**k):raise AssertionError('invalid chain reached host IO')
 def state(sha):return dict(release=sha,port=3004,container='c'*64)
 with tempfile.TemporaryDirectory(prefix='brand-model-observer-') as folder,patch.object(m,'ROOT',pathlib.Path(folder)/'absent'):
  for chain in (choices[:-1],choices):
   for sha in chain:
    with patch.object(m,'running_runtime',return_value=state(sha)):
     assert m.Session().observe(dict(runtimeShas=chain))['runtimeSha']==sha
  for bad in (choices[::-1],choices+[v['runtime']],choices[:-2]+[v['runtime']],choices[:-1]+['1'*40,v['runtime']]):
   with patch.object(m,'running_runtime',side_effect=forbidden):
    try:m.Session().observe(dict(runtimeShas=bad))
    except RuntimeError as error:assert str(error)==(market if market in ('korea','uae','europe') else 'parser')+'_host_observe_input'
    else:raise AssertionError('invalid chain accepted')
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',timeout:20000,input:JSON.stringify({choices,runtime:plan.runtimeSha})});
 assert.equal(result.status,0,result.stderr||result.stdout);assert.equal(result.stdout.trim(),'PASS');
});
