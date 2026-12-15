import {writeMarketPlans} from './helpers/market-plan-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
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
import {EUROPE_MODEL_SEARCH_SPEED_RUNTIME_TEST_FILES,EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES} from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import {projectEuropeModelSearchSpeedDailyRelease,projectEuropeModelSearchDailyRelease,EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256} from './helpers/europe-daily-release-projection.mjs';
import {createHash} from 'node:crypto';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readEuropePlans,europeServingObservationParameters} from '../scripts/catalog-next/europe-prepare.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';

// Controlled validator examples, never source/provider or live acceptance evidence.
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const exact=speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF,rows=speed.EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES;
const retained=speed.EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN,image=speed.EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE;
const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(k=>[k,exact[k]])),
 runtimeFiles:rows.map(row=>row.path),pricingToServingFiles:speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES,
 pricingToServingDiffSha256:speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF};
const promote=value=>JSON.parse(JSON.stringify(value).replaceAll(parentExact.runtimeSha,exact.runtimeSha)
 .replaceAll(parentExact.runtimeTree,exact.runtimeTree).replaceAll(parentExact.manifestSha256,exact.manifestSha256));
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
functions={'profile':m.europe_local_plan,'source':m.europe_local_source_passed,'pricing':m.europe_local_pricing_passed,
 'fixture':m.japan_drive_page_fill_europe_fixture_passed,'europeFixture':m.europe_local_fixture_passed,
 'live':m.japan_drive_page_fill_europe_live_evidence_passed,'drive':m.japan_drive_live_passed,
 'receipt':m.europe_model_search_speed_receipt,'scalar':m.japan_drive_scalar_count_live}
for name,values in v.get('checks',{}).items():out[name]=[bool(functions[name](*row)) for row in values]
if v.get('constants'):out['constants']={'exact':m.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF,'rows':m.EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES,'image':m.EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE,'old':m.EUROPE_MODEL_SEARCH_RUNTIME}
print(json.dumps(out))`;
function host(payload){const r=spawnSync('python3',['-I','-B','-c',python,ROOT+'scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(r.status,0,r.stderr||r.stdout);return JSON.parse(r.stdout);}

test('a673 exact55 is a sibling of historical scalar-required bd4 with actual575 retained',()=>{
 assert.equal(speed.europeModelSearchSpeedBindingReady(),true);assert.deepEqual(retained,parent);assert.equal(rows.length,55);
 assert.equal(plan.pricingToServingFiles.length,643);assert.equal(old.isEuropeModelSearchProfile(oldPlan),true);
 assert.equal(old.isEuropeModelSearchProfile(plan),false);assert.equal(speed.isEuropeModelSearchSpeedProfile(oldPlan),false);
 assert.equal(family.isEuropeLocalProfile(plan),true);assert.equal(family.isEuropeLocalProfile(oldPlan),true);
 assert.equal(family.europeLocalRetainedImage(plan),image);assert.deepEqual(family.europeLocalServingHistory(plan).slice(-2),[parent,plan]);
 assert.deepEqual(host({constants:true}).constants,{exact,rows,image,old:oldPlan.runtimeSha});
 assert.deepEqual(EUROPE_MODEL_SEARCH_SPEED_RUNTIME_TEST_FILES,plan.runtimeFiles.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)));
 assert.equal(EUROPE_MODEL_SEARCH_SPEED_RUNTIME_TEST_FILES.length,21);assert.equal(EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES.length,27);
 assert.equal(japanDriveScalarCountLiveRuntime(plan.runtimeSha),false);assert.equal(japanDriveScalarCountLiveRuntime(oldPlan.runtimeSha),true);
 assert.deepEqual(host({checks:{scalar:[[plan],[oldPlan]]}}).scalar,[false,true]);
 const bad=[{retainedRuntime:oldPlan.runtimeSha},{runtimeTree:'0'.repeat(40)},{runtimeDiffSha256:'0'.repeat(64)},
  {runtimeFiles:parent.runtimeFiles},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},{countAcceptance:'approximate'}].map(delta=>({...plan,...delta}));
 assert.deepEqual([plan,...bad].map(speed.isEuropeModelSearchSpeedProfile),[true,...bad.map(()=>false)]);
 assert.deepEqual(host({checks:{profile:[plan,...bad].map(v=>[v]),source:[[exact,plan],[parentExact,plan],[old.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF,plan],[{...exact,files:54},plan]]}}),
  {profile:[true,...bad.map(()=>false)],source:[true,false,false,false]});
 const current={runtimeSha:parent.runtimeSha,imageId:image,pricingRuntimeSha:parent.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(speed.checkedEuropeModelSearchSpeedAcceptedPredecessor(current),current);
 for(const delta of [{runtimeSha:oldPlan.runtimeSha},{imageId:'sha256:'+'0'.repeat(64)},{proof:null}])
  assert.throws(()=>speed.checkedEuropeModelSearchSpeedAcceptedPredecessor({...current,...delta}),/accepted_parent/);
 const receipt={release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
  retainedRuntimeSha:parent.runtimeSha,retainedImageId:image};
 const receipts=[receipt,{...receipt,retainedRuntimeSha:oldPlan.runtimeSha},{...receipt,retainedImageId:'sha256:'+'0'.repeat(64)}];
 assert.deepEqual(receipts.map(speed.europeModelSearchSpeedReceipt),[true,false,false]);
 assert.deepEqual(host({checks:{receipt:receipts.map(v=>[v])}}).receipt,[true,false,false]);
});

test('new pricing projection preserves accepted575 and the historical bd4 proof',()=>{
 const previous=oldPricing();assert.equal(servingPricingCompatibilityPassed(previous,oldPlan),true);
 const good={...structuredClone(previous),runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  pricingToServingDiffSha256:plan.pricingToServingDiffSha256,pricingToServingFiles:plan.pricingToServingFiles};
 Object.assign(good.europeLocalPricingProjection,{kind:'europe-model-search-speed-pricing-projection-v1',runtimeSha:plan.runtimeSha,
  reviewedManifestSha256:exact.manifestSha256,projectedPricingFiles:speed.europeModelSearchSpeedPricingProjectionRecords(rows)});
 const flags=['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];
 const bad=flags.map(k=>{const v=structuredClone(good);v.europeLocalPricingProjection[k]=false;return v;});
 const altered=structuredClone(good);altered.europeLocalPricingProjection.retainedPricingProjection.europeProjection.formulasUnchanged=false;bad.push(altered);
 const values=[good,...bad],expected=[true,...bad.map(()=>false)];
 assert.deepEqual(values.map(v=>servingPricingCompatibilityPassed(v,plan)),expected);
 assert.deepEqual(host({checks:{pricing:values.map(v=>[v,plan])}}).pricing,expected);
 assert.equal(speed.europeModelSearchSpeedPricingProofPassed(previous,plan),false);
});

test('all575 fixture and24→48 integrity remain required, while bd4 still rejects unknown scalar count',()=>{
 const japan=promote(nativeMetadata.fixtures.japan),europe=promote(nativeMetadata.fixtures.europe);
 assert.equal(japanDrivePageFillEuropeFixtureProofPassed(japan,plan),true);assert.equal(europeLocalFixtureProofPassed(europe,plan),true);
 assert.deepEqual(host({checks:{fixture:[[japan,plan],[nativeMetadata.fixtures.japan,plan]],europeFixture:[[europe,plan],[nativeMetadata.fixtures.europe,plan]]}}),
  {fixture:[true,false],europeFixture:[true,false]});
 const shared=promote(sharedLive()),drive=promote(driveLive());drive.interactionTimings[4].elapsedMs=120000;drive.elapsedMs=170000;
 const binding={runtimeSha:plan.runtimeSha,nonce:drive.nonce,generationManifestSha256:drive.generationManifestSha256,oracleSha256:drive.oracleSha256};
 const live=evidence(shared,drive),bad=structuredClone(live);bad.japanDriveRequired=false;
 assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(live,binding),true);assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(bad,binding),false);
 const broken=[v=>v.continuation.retainedPrefix=false,v=>v.continuation.rows=47,v=>v.continuation.uniqueIds=47,
  v=>v.continuation.cursorMatched=false,v=>v.continuation.queryPreserved=false,v=>v.queries[0].total=24,
  v=>v.browserObservations[0].countLabel='24'].map(change=>{const v=structuredClone(drive);change(v);return v;});
 assert.deepEqual([drive,...broken].map(v=>japanDriveLiveAcceptancePassed(v,binding)),[true,...broken.map(()=>false)]);
 const historical={...drive,release:oldPlan.runtimeSha};
 assert.equal(japanDriveLiveAcceptancePassed(historical,{...binding,runtimeSha:oldPlan.runtimeSha}),false);
 assert.deepEqual(host({checks:{drive:[[drive,{...plan,...binding},binding.oracleSha256],...broken.map(v=>[v,{...plan,...binding},binding.oracleSha256]),
  [historical,{...oldPlan,...binding,runtimeSha:oldPlan.runtimeSha},binding.oracleSha256]],
  live:[[live,{...plan,...binding},binding.oracleSha256],[bad,{...plan,...binding},binding.oracleSha256]]}}),
  {drive:[true,...broken.map(()=>false),false],live:[true,false]});
});

test('five data cycles add only a673 after575 and installer projection preserves its historical hash',async t=>{
 const text=await fs.readFile(path.join(ROOT,'scripts/catalog-next/daily-release.mjs'),'utf8');
 assert.equal(createHash('sha256').update(projectEuropeModelSearchDailyRelease(text)).digest('hex'),EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256);
 assert.equal(projectEuropeModelSearchSpeedDailyRelease(text).includes('isEuropeModelSearchSpeedProfile'),false);
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'europe-speed-continuity-'));t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
 const dir='.github/operations/catalog-next';await fs.cp(path.join(ROOT,dir),path.join(tmp,dir),{recursive:true,dereference:true});
 const file=path.join(tmp,dir,'china-code-serving-plan.json'),readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
 await writeMarketPlans(file,JSON.stringify(parent));
 const before=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([name,read])=>[name,await read(tmp)])));
 await writeMarketPlans(file,JSON.stringify(plan));
 for(const [market,read] of Object.entries(readers)){
  const after=await read(tmp),expected=[...before[market].servingRuntimeShas,plan.runtimeSha];
  assert.deepEqual(after.plan,before[market].plan,market+' original data and pricing plan');assert.deepEqual(after.servingRuntimeShas,expected,market);
  assert.equal(expected.includes(oldPlan.runtimeSha),false);
  const check=values=>market==='korea'?koreaServingObservationParameters(values).runtimeShas:market==='uae'?uaeServingObservationParameters(values).runtimeShas
   :market==='europe'?europeServingObservationParameters(values).runtimeShas:checkedParserServingRuntimeChoices(market,{runtimeSha:values[0]},values);
  assert.deepEqual(check(expected),expected);
  for(const invalid of [expected.toReversed(),expected.slice(0,-2).concat(plan.runtimeSha),[...expected,plan.runtimeSha],expected.slice(0,-1).concat(oldPlan.runtimeSha,plan.runtimeSha)])
   assert.throws(()=>check(invalid),/serving_runtime_choices/,market);
 }
});
