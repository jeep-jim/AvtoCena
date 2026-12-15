import {writeMarketPlans} from './helpers/market-plan-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import * as recovery from '../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import * as speed from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import * as old from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {plan as oldPlan,pricingProof as oldPricing} from './helpers/europe-model-search-fixture.mjs';
import {plan as parent,nativeMetadata,driveLive,sharedLive,evidence} from './helpers/japan-drive-page-fill-europe-fixture.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as parentExact} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {japanDrivePageFillEuropeFixtureProofPassed,japanDrivePageFillEuropeLiveEvidencePassed} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {japanDriveScalarCountLiveRuntime,japanDriveLiveAcceptancePassed} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {europeLocalFixtureProofPassed} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';
import {CATALOG_RECOVERY_RUNTIME_TEST_FILES} from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import {projectCatalogRecoveryDailyRelease,projectEuropeModelSearchDailyRelease,EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256} from './helpers/europe-daily-release-projection.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readEuropePlans,europeServingObservationParameters} from '../scripts/catalog-next/europe-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {exact,retained,plan,promote,pricingProof} from './helpers/catalog-recovery-fixture.mjs';

// Synthetic validator examples only, never source/provider or live evidence.
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const rows=recovery.CATALOG_RECOVERY_REVIEWED_FILES,image=recovery.CATALOG_RECOVERY_RETAINED_IMAGE;
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
functions={'profile':m.europe_local_plan,'source':m.europe_local_source_passed,'pricing':m.europe_local_pricing_passed,
 'fixture':m.japan_drive_page_fill_europe_fixture_passed,'europeFixture':m.europe_local_fixture_passed,
 'receipt':m.catalog_recovery_receipt,'scalar':m.japan_drive_scalar_count_live,
 'live':m.japan_drive_page_fill_europe_live_evidence_passed,'drive':m.japan_drive_live_passed}
for name,values in v.get('checks',{}).items():out[name]=[bool(functions[name](*row)) for row in values]
if v.get('constants'):out['constants']={'exact':m.CATALOG_RECOVERY_EXACT_SOURCE_PROOF,'rows':m.CATALOG_RECOVERY_REVIEWED_FILES,
 'image':m.CATALOG_RECOVERY_RETAINED_IMAGE,'old':m.EUROPE_MODEL_SEARCH_RUNTIME,'speed':m.EUROPE_MODEL_SEARCH_SPEED_RUNTIME}
print(json.dumps(out))`;
function host(payload){const result=spawnSync('python3',['-I','-B','-c',python,ROOT+'scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);}

test('catalog recovery binds one exact sibling to accepted575 and leaves historical source/count contracts intact',()=>{
 assert.equal(recovery.catalogRecoveryBindingReady(),true);assert.deepEqual(retained,parent);
 assert.equal(rows.length,exact.files);assert.equal(rows.length,plan.runtimeFiles.length);
 assert.equal(old.isEuropeModelSearchProfile(oldPlan),true);assert.equal(old.isEuropeModelSearchProfile(plan),false);
 assert.equal(speed.isEuropeModelSearchSpeedProfile(plan),false);assert.equal(recovery.isCatalogRecoveryProfile(oldPlan),false);
 assert.equal(family.isEuropeLocalProfile(plan),true);assert.equal(family.isEuropeLocalProfile(oldPlan),true);
 assert.equal(family.europeLocalRetainedImage(plan),image);assert.deepEqual(family.europeLocalServingHistory(plan).slice(-2),[parent,plan]);
 assert.deepEqual(host({constants:true}).constants,{exact,rows,image,old:oldPlan.runtimeSha,speed:speed.EUROPE_MODEL_SEARCH_SPEED_RUNTIME});
 assert.deepEqual(CATALOG_RECOVERY_RUNTIME_TEST_FILES,plan.runtimeFiles.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)));
 for(const name of ['tests/saved-month-market-reload.test.ts','tests/europe-recommendation-fallback.test.ts','tests/japan-sanctions-filter.test.ts'])
  assert(CATALOG_RECOVERY_RUNTIME_TEST_FILES.includes(name),name+' must be run on the bound native source');
 assert.equal(japanDriveScalarCountLiveRuntime(speed.EUROPE_MODEL_SEARCH_SPEED_RUNTIME),false);
 assert.equal(japanDriveScalarCountLiveRuntime(plan.runtimeSha),false);
 assert.equal(japanDriveScalarCountLiveRuntime(oldPlan.runtimeSha),true);
 const speedPlan={...parent,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF[key]])),
  runtimeFiles:speed.EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS};
 assert.deepEqual(host({checks:{scalar:[[plan],[speedPlan],[oldPlan]]}}).scalar,[false,false,true]);
 const bad=[{retainedRuntime:oldPlan.runtimeSha},{runtimeTree:'0'.repeat(40)},{runtimeDiffSha256:'0'.repeat(64)},
  {runtimeFiles:parent.runtimeFiles},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},{countAcceptance:'approximate'}].map(delta=>({...plan,...delta}));
 assert.deepEqual([plan,...bad].map(recovery.isCatalogRecoveryProfile),[true,...bad.map(()=>false)]);
 assert.deepEqual(host({checks:{profile:[plan,...bad].map(value=>[value]),source:[[exact,plan],[parentExact,plan],
  [old.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF,plan],[{...exact,files:exact.files-1},plan]]}}),
  {profile:[true,...bad.map(()=>false)],source:[true,false,false,false]});
 const current={runtimeSha:parent.runtimeSha,imageId:image,pricingRuntimeSha:parent.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(recovery.checkedCatalogRecoveryAcceptedPredecessor(current),current);
 for(const delta of [{runtimeSha:oldPlan.runtimeSha},{imageId:'sha256:'+'0'.repeat(64)},{proof:null}])
  assert.throws(()=>recovery.checkedCatalogRecoveryAcceptedPredecessor({...current,...delta}),/accepted_parent/);
 const receipt={release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
  retainedRuntimeSha:parent.runtimeSha,retainedImageId:image};
 const receipts=[receipt,{...receipt,retainedRuntimeSha:oldPlan.runtimeSha},{...receipt,retainedImageId:'sha256:'+'0'.repeat(64)}];
 assert.deepEqual(receipts.map(recovery.catalogRecoveryReceipt),[true,false,false]);
 assert.deepEqual(host({checks:{receipt:receipts.map(value=>[value])}}).receipt,[true,false,false]);
});

test('catalog recovery pricing requires retained projection, protected bytes and all unchanged-formula claims',()=>{
 const previous=oldPricing();assert.equal(servingPricingCompatibilityPassed(previous,oldPlan),true);
 const good=pricingProof();
 const flags=['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];
 const bad=flags.map(key=>{const value=structuredClone(good);value.europeLocalPricingProjection[key]=false;return value;});
 const altered=structuredClone(good);altered.europeLocalPricingProjection.retainedPricingProjection.europeProjection.formulasUnchanged=false;bad.push(altered);
 const values=[good,...bad],expected=[true,...bad.map(()=>false)];
 assert.deepEqual(values.map(value=>servingPricingCompatibilityPassed(value,plan)),expected);
 assert.deepEqual(host({checks:{pricing:values.map(value=>[value,plan])}}).pricing,expected);
 assert.equal(recovery.catalogRecoveryPricingProofPassed(previous,plan),false);
});

test('all existing Japan and Europe browser fixture evidence remains source-bound for catalog recovery',()=>{
 const japan=promote(nativeMetadata.fixtures.japan),europe=promote(nativeMetadata.fixtures.europe);
 assert.equal(japanDrivePageFillEuropeFixtureProofPassed(japan,plan),true);assert.equal(europeLocalFixtureProofPassed(europe,plan),true);
 assert.deepEqual(host({checks:{fixture:[[japan,plan],[nativeMetadata.fixtures.japan,plan]],
  europeFixture:[[europe,plan],[nativeMetadata.fixtures.europe,plan]]}}),{fixture:[true,false],europeFixture:[true,false]});
 const changed=structuredClone(japan);changed.reviewedManifestSha256='0'.repeat(64);
 assert.equal(japanDrivePageFillEuropeFixtureProofPassed(changed,plan),false);
});

test('catalog recovery preserves honest unknown Japan counts and requires all24-to48/browser integrity checks',()=>{
 const shared=promote(sharedLive()),drive=promote(driveLive());
 const binding={runtimeSha:plan.runtimeSha,nonce:drive.nonce,generationManifestSha256:drive.generationManifestSha256,oracleSha256:drive.oracleSha256};
 const live=evidence(shared,drive),badLive=structuredClone(live);badLive.japanDriveRequired=false;
 assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(live,binding),true);
 assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(badLive,binding),false);
 const broken=[value=>value.continuation.retainedPrefix=false,value=>value.continuation.rows=47,
  value=>value.continuation.uniqueIds=47,value=>value.continuation.cursorMatched=false,value=>value.continuation.queryPreserved=false,
  value=>value.queries[0].total=24,value=>value.browserObservations[0].countLabel='24',
  value=>value.browserObservations[0].marketTotal='73'].map(change=>{const value=structuredClone(drive);change(value);return value;});
 assert.deepEqual([drive,...broken].map(value=>japanDriveLiveAcceptancePassed(value,binding)),[true,...broken.map(()=>false)]);
 const historical={...drive,release:oldPlan.runtimeSha};
 assert.equal(japanDriveLiveAcceptancePassed(historical,{...binding,runtimeSha:oldPlan.runtimeSha}),false);
 assert.deepEqual(host({checks:{drive:[[drive,{...plan,...binding},binding.oracleSha256],
  ...broken.map(value=>[value,{...plan,...binding},binding.oracleSha256]),
  [historical,{...oldPlan,...binding,runtimeSha:oldPlan.runtimeSha},binding.oracleSha256]],
  live:[[live,{...plan,...binding},binding.oracleSha256],[badLive,{...plan,...binding},binding.oracleSha256]]}}),
  {drive:[true,...broken.map(()=>false),false],live:[true,false]});
});

test('five data cycles admit only575 then the new sibling and retain the historical installer projection',async t=>{
 const text=await fs.readFile(path.join(ROOT,'scripts/catalog-next/daily-release.mjs'),'utf8');
 assert.equal(createHash('sha256').update(projectEuropeModelSearchDailyRelease(text)).digest('hex'),EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256);
 assert.equal(projectCatalogRecoveryDailyRelease(text).includes('isCatalogRecoveryProfile'),false);
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'catalog-recovery-continuity-'));t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
 const dir='.github/operations/catalog-next';await fs.cp(path.join(ROOT,dir),path.join(tmp,dir),{recursive:true,dereference:true});
 const file=path.join(tmp,dir,'china-code-serving-plan.json'),readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
 await writeMarketPlans(file,JSON.stringify(parent));
 const before=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([name,read])=>[name,await read(tmp)])));
 await writeMarketPlans(file,JSON.stringify(plan));
 const choices={};
 for(const [market,read] of Object.entries(readers)){
  const after=await read(tmp),expected=[...before[market].servingRuntimeShas,plan.runtimeSha];
  choices[market]=expected;
  assert.deepEqual(after.plan,before[market].plan,market+' original data and pricing plan');assert.deepEqual(after.servingRuntimeShas,expected,market);
  assert.equal(expected.includes(oldPlan.runtimeSha),false);assert.equal(expected.includes(speed.EUROPE_MODEL_SEARCH_SPEED_RUNTIME),false);
  const check=values=>market==='korea'?koreaServingObservationParameters(values).runtimeShas:market==='uae'?uaeServingObservationParameters(values).runtimeShas
   :market==='europe'?europeServingObservationParameters(values).runtimeShas:checkedParserServingRuntimeChoices(market,{runtimeSha:values[0]},values);
  assert.deepEqual(check(expected),expected);
  for(const invalid of [expected.toReversed(),expected.slice(0,-2).concat(plan.runtimeSha),[...expected,plan.runtimeSha],
   expected.slice(0,-1).concat(oldPlan.runtimeSha,plan.runtimeSha),expected.slice(0,-1).concat(speed.EUROPE_MODEL_SEARCH_SPEED_RUNTIME,plan.runtimeSha)])
   assert.throws(()=>check(invalid),/serving_runtime_choices/,market);
 }
 const script=String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
v=json.load(sys.stdin)
for market,choices in v['choices'].items():
 filename=market+'-data-host.py' if market in ('korea','uae','europe') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('recovery_host_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename))
 m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 assert m.CATALOG_RECOVERY_RUNTIME==v['runtime']
 expected=(market if market in ('korea','uae','europe') else 'parser')+'_host_'
 def reject(fn,reason):
  try:fn()
  except RuntimeError as error:assert str(error)==expected+reason,str(error)
  else:raise AssertionError(market+' accepted '+reason)
 def forbidden(*args,**kwargs):raise AssertionError('invalid chain reached host IO')
 def state(sha):return dict(release=sha,port=3004,container='c'*64)
 with tempfile.TemporaryDirectory(prefix='recovery-observer-') as folder,patch.object(m,'ROOT',pathlib.Path(folder)/'absent'):
  for chain in (choices[:-1],choices):
   for sha in chain:
    with patch.object(m,'running_runtime',return_value=state(sha)):
     assert m.Session().observe(dict(runtimeShas=chain))['runtimeSha']==sha
  with patch.object(m,'running_runtime',side_effect=[state(choices[-2]),state(choices[-1])]):
   reject(lambda:m.Session().observe(dict(runtimeShas=choices)),'runtime_changed')
  invalid=[choices[::-1],choices+[v['runtime']],choices[:-2]+[v['runtime']],
   choices[:-1]+[v['old'],v['runtime']],choices[:-1]+[v['speed'],v['runtime']]]
  for bad in invalid:
   with patch.object(m,'running_runtime',side_effect=forbidden):
    reject(lambda:m.Session().observe(dict(runtimeShas=bad)),'observe_input')
print('PASS')`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT],{encoding:'utf8',timeout:20000,
  input:JSON.stringify({choices,runtime:plan.runtimeSha,old:oldPlan.runtimeSha,speed:speed.EUROPE_MODEL_SEARCH_SPEED_RUNTIME})});
 assert.equal(result.status,0,result.stderr||result.stdout);assert.equal(result.stdout.trim(),'PASS');
});
