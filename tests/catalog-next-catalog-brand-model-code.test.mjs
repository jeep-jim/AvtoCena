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

test('one exact source child is reviewable while its release remains disabled and historical family profiles stay intact',async()=>{
 assert.equal(child.catalogBrandModelBindingReady(),true);assert.equal(child.isCatalogBrandModelProfile(plan),true);
 assert.equal(child.catalogBrandModelReleaseBindingReady(),false);assert.equal(child.CATALOG_BRAND_MODEL_RELEASE_READY,false);
 assert.equal(child.CATALOG_BRAND_MODEL_RETAINED_IMAGE,null);assert.equal(child.catalogBrandModelReceipt({}),false);
 assert.equal(family.isEuropeLocalProfile(retained),true);assert.equal(family.isEuropeLocalProfile(plan),true);
 assert.deepEqual(family.europeLocalServingHistory(plan),[...family.europeLocalServingHistory(retained),plan]);
 assert.deepEqual(family.europeLocalRetainedServingPlan(plan),retained);assert.equal(family.europeLocalRetainedImage(plan),null);
 assert.deepEqual(family.europeLocalPricingExceptions(plan),['scripts/catalog-next/korea-query-semantics.mjs']);
 assert.equal(child.catalogBrandModelSourceProofPassed(exact,plan),true);
 assert.throws(()=>child.checkedCatalogBrandModelAcceptedPredecessor({runtimeSha:retained.runtimeSha,imageId:null,
  pricingRuntimeSha:retained.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}}),/accepted_parent_unbound/);
 for(const delta of [{runtimeSha:retained.runtimeSha},{runtimeTree:'0'.repeat(40)},{retainedRuntime:'1'.repeat(40)},
  {runtimeFiles:plan.runtimeFiles.slice(1)},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeDiffSha256:'0'.repeat(64)},{countAcceptance:null},{codeScope:'catalog-korea-local-v1'}])
  assert.equal(child.isCatalogBrandModelProfile({...plan,...delta}),false,JSON.stringify(delta));
 let calls=0;const forbidden=()=>{calls++;throw Error('external capability forbidden');};
 const input={plan,imageId:'sha256:'+'9'.repeat(64),invocation:{version:1,sourceSha:'1'.repeat(40)},owner:{revision:'1'.repeat(40)},
  storage:new Proxy({},{get:()=>forbidden}),stageCodeRelease:forbidden,recoverRelease:forbidden};
 await assert.rejects(()=>runChinaCodeCycle(input),/catalog_brand_model_parent_acceptance_unbound/);
 await assert.rejects(()=>runChinaCodeCycle({...input,plan:{...plan,runtimeTree:'0'.repeat(40)}}),/europe_local_profile|catalog_brand_model_profile/);
 assert.equal(calls,0,'disabled or malformed profiles cannot reach storage/host');
});

test('nested pricing proof retains the full4f projection and rejects partial or altered preservation claims',()=>{
 const good=pricingProof();assert.equal(servingPricingCompatibilityPassed(good,plan),true);
 const flags=['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];
 for(const key of flags){const bad=structuredClone(good);bad.europeLocalPricingProjection[key]=false;
  assert.equal(servingPricingCompatibilityPassed(bad,plan),false,key);}
 for(const change of [p=>p.retainedPricingProjection.formulasUnchanged=false,
  p=>p.retainedPricingProjection.retainedPricingProjection.europeProjection.formulasUnchanged=false,
  p=>p.projectedPricingFiles[0].beforeSha256='0'.repeat(64),p=>p.projectedPricingFiles.push({...p.projectedPricingFiles[0]}),
  p=>p.retainedSourceManifestSha256='0'.repeat(64),p=>p.originalPricingFiles={}]){
  const bad=structuredClone(good);change(bad.europeLocalPricingProjection);assert.equal(servingPricingCompatibilityPassed(bad,plan),false);
 }
});

test('retained native tests and Japan/Europe witnesses remain mandatory without borrowing scalar count acceptance',()=>{
 for(const name of CATALOG_RECOVERY_RUNTIME_TEST_FILES)assert(CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES.includes(name),name);
 for(const name of child.CATALOG_BRAND_MODEL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)))
  assert(CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES.includes(name),name);
 for(const name of ['tests/saved-month-market-reload.test.ts','tests/europe-recommendation-fallback.test.ts',
  'tests/japan-sanctions-filter.test.ts','tests/catalog-brand-rail-interactions.test.ts','tests/korea-model-discovery.test.ts'])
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

test('all five existing data cycles append only exact4f then child, with JS/Python parity and unchanged pricing plans',async t=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'brand-model-continuity-'));t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
 const dir='.github/operations/catalog-next';await fs.cp(path.join(ROOT,dir),path.join(tmp,dir),{recursive:true,dereference:true});
 const file=path.join(tmp,dir,'china-code-serving-plan.json'),readers={korea:readKoreaPlans,uae:readUaePlans,
  green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
 await fs.writeFile(file,JSON.stringify(retained));
 const before=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([name,read])=>[name,await read(tmp)])));
 await fs.writeFile(file,JSON.stringify(plan));const choices={};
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
