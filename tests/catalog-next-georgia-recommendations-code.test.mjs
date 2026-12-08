import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF as exact,GEORGIA_RECOMMENDATIONS_REVIEWED_FILES as files,
 GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN as retained,GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE as image,
 GEORGIA_RECOMMENDATIONS_PRICING_ORIGINALS as originals,georgiaRecommendationsBindingReady,isGeorgiaRecommendationsProfile,
 georgiaRecommendationsReceipt,verifyGeorgiaRecommendationsReviewedSource,buildGeorgiaRecommendationsGeorgiaRuntimeProof,
 georgiaRecommendationsGeorgiaRuntimeProofPassed} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as j1,isJapanSharedLinksProfile} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as c7,GEORGIA_FILTER_RUNTIME_TEST_NAMES as inheritedTestNames} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_FIXTURE_FLAGS} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,georgiaLocalPricingProofPassed,georgiaLocalReceipt,
 georgiaLocalRetainedServingPlan,georgiaLocalExactSourceProof,georgiaLocalCodePaths,georgiaLocalProtectedExceptions} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS as flags,GEORGIA_RECOMMENDATIONS_SCREENSHOTS as screenshots,
 GEORGIA_RECOMMENDATIONS_CASES as cases,GEORGIA_RECOMMENDATIONS_LIVE_FLAGS as liveFlags,
 georgiaRecommendationsFixtureProofPassed,readGeorgiaRecommendationsFixtures,georgiaRecommendationsLiveAcceptancePassed} from '../scripts/catalog-next/georgia-recommendations-browser.mjs';
import {JAPAN_SHARED_LINKS_FIXTURE_FLAGS as japanFlags,JAPAN_SHARED_LINKS_SCREENSHOTS as japanScreenshots,
 JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS as multiFlags,georgiaRecommendationsJapanFixtureProofPassed} from '../scripts/catalog-next/georgia-recommendations-japan-browser.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {projectGeorgiaRecommendationsDailyRelease,beforeSha256} from './helpers/georgia-recommendations-daily-release-projection.mjs';
import {projectGeorgiaDailyRelease,projectJapanDriveDailyRelease} from './helpers/georgia-daily-release-projection.mjs';
const root=fileURLToPath(new URL('..',import.meta.url)),hash=raw=>createHash('sha256').update(raw).digest('hex');
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,runtimeDiffSha256:exact.runtimeDiffSha256,
 retainedRuntime:exact.retainedRuntime,runtimeFiles:files.map(row=>row.path)};
const preserved=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
const pricing=()=>({runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,
 pricingRuntimeTree:retained.pricingRuntimeTree,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:'georgia-recommendations-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
 runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:originals,...Object.fromEntries(preserved.map(key=>[key,true]))}});
const receipt=()=>({transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
 release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image});
// Synthetic schema inputs only. Positive unit fixtures are never release evidence.
const fixture=()=>({version:1,kind:'georgia-recommendations-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,passed:true,reportSha256:'a'.repeat(64),
 viewports:[390,1440],cases:cases.map(row=>({...row,passed:true})),externalRequests:0,providerAndFxRequests:0,
 ...Object.fromEntries(flags.map(key=>[key,true])),screenshots:screenshots.map(name=>({name,bytes:32,sha256:'b'.repeat(64)}))});
const japanFixture=()=>({version:1,kind:'georgia-recommendations-japan-fixtures-v1',mode:'controlled-runtime-fixture',
 runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,
 passed:true,reportSha256:'c'.repeat(64),cases:10,externalRequests:0,viewports:[390,1280],themes:['light','dark'],
 checks:Object.fromEntries(japanFlags.map(key=>[key,true])),screenshots:japanScreenshots.map(name=>({name,bytes:32,sha256:'d'.repeat(64)})),
 multiChassisProof:{version:1,kind:'japan-multi-chassis-fixtures-v1',cases:4,selectedCodes:['RP6','RP7'],canonicalValue:'RP6|RP7',displayValue:'RP6, RP7',
 ...Object.fromEntries(multiFlags.map(key=>[key,true])),labelMeasurements:8,minimumLabelContrast:5}});
const inheritedTap=()=>['TAP version 13',...inheritedTestNames.map((name,index)=>`ok ${index+1} - ${name}`),
 `1..${inheritedTestNames.length}`,`# tests ${inheritedTestNames.length}`,'# suites 0',`# pass ${inheritedTestNames.length}`,
 '# fail 0','# cancelled 0','# skipped 0','# todo 0',''].join('\n');
const georgiaFixture=()=>({version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,passed:true,reportSha256:'e'.repeat(64),cases:6,
 ...Object.fromEntries(GEORGIA_UI_FIXTURE_FLAGS.map(key=>[key,true])),japanSharedLinksFixtures:japanFixture(),recommendationFixtures:fixture(),
 filterRuntimeProof:buildGeorgiaRecommendationsGeorgiaRuntimeProof({tap:inheritedTap(),plan}),budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true,
 screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,bytes:32,sha256:'f'.repeat(64)}))});
const target={generationId:'gen_georgia_123_1',manifestSha256:'b'.repeat(64)};
const binding={runtimeSha:plan.runtimeSha,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),oracleSha256:'c'.repeat(64),
 georgiaTarget:target,startedAt:'2026-12-08T00:00:00.000Z',finishedAt:'2026-12-08T00:03:00.000Z'};
const livePlan={...plan,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,georgiaTarget:target};
const observation=width=>({width,currentId:'own-current',sameModelIds:['own-same'],marketIds:['own-other'],
 crossMarketGroups:[{market:'china',itemsIds:['china-same']}],crossMarketCase:'available_saved',crossCardNavigationPassed:true,savedCrossNavigationCandidates:1,
 ownCardNavigationPassed:true,backPassed:true,pricePassed:true,cityPassed:true,identityPassed:true,pageErrors:0,browserResponses:1});
const live=()=>({version:1,kind:'georgia-recommendations-live-v1',release:plan.runtimeSha,nonce:binding.nonce,
 generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,georgiaTarget:target,
 city:'Владивосток',viewports:[390,1440],passed:true,...Object.fromEntries(liveFlags.map(key=>[key,true])),
 crossMarketCase:'available_saved',otherMarketsPassed:true,timingObserved:true,speedGateRequired:false,speedPassed:null,
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:6,siteRequests:8,elapsedMs:30000,
 checkedAt:'2026-12-08T00:01:00.000Z',observations:[390,1440].map(observation),
 allowedRequests:Array.from({length:8},(_,i)=>({origin:'https://avtocena.com',method:'GET',api:i<6,path:i<6?'/api/catalog/recommendations':'/_next/static/example.js'})),
 screenshots:[390,1440].map(width=>({name:width+'-recommendations.png',width,bytes:32,sha256:'d'.repeat(64)}))});
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
if v.get('constants'):out['constants']=dict(exact=m.GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,files=m.GEORGIA_RECOMMENDATIONS_REVIEWED_FILES,image=m.GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE,flags=list(m.GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS),screenshots=m.GEORGIA_RECOMMENDATIONS_SCREENSHOTS)
for kind,rows in v.get('checks',{}).items():
 fn={'plan':m.georgia_local_plan,'source':m.georgia_local_source_passed,'pricing':m.georgia_local_pricing_passed,
 'receipt':m.georgia_receipt_identity,'fixture':m.georgia_recommendations_fixture_passed,'japanFixture':m.georgia_recommendations_japan_fixture_passed,
 'georgiaFixture':m.georgia_local_fixture_passed,'live':m.georgia_recommendations_live_passed,'runtime':m.georgia_recommendations_georgia_runtime_passed,
 'image':m.georgia_local_image_passed}[kind]
 out[kind]=[bool(fn(*row)) for row in rows]
print(json.dumps(out))`;
function host(payload){const r=spawnSync('python3',['-I','-B','-c',python,path.join(root,'scripts/catalog-next/release-host.py')],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(r.status,0,r.stderr||r.stdout);return JSON.parse(r.stdout);}
const js={plan:isGeorgiaLocalProfile,source:georgiaLocalSourceProofPassed,pricing:georgiaLocalPricingProofPassed,receipt:georgiaLocalReceipt,
 fixture:georgiaRecommendationsFixtureProofPassed,japanFixture:georgiaRecommendationsJapanFixtureProofPassed,georgiaFixture:georgiaLocalFixtureProofPassed,
 runtime:georgiaRecommendationsGeorgiaRuntimeProofPassed};
function parity(kind,rows,expected){assert.deepEqual(rows.map(row=>js[kind](...row)),expected,'JS '+kind);
 assert.deepEqual(host({checks:{[kind]:rows}})[kind],expected,'Python '+kind);}
function liveParity(values,expected){assert.deepEqual(values.map(value=>georgiaRecommendationsLiveAcceptancePassed(value,binding)),expected,'JS live');
 assert.deepEqual(host({checks:{live:values.map(value=>[value,livePlan,binding.oracleSha256])}}).live,expected,'Python live');}

test('Georgia recommendations source is exactly the nine-file native J1 child in JS and Python',()=>{
 assert.equal(georgiaRecommendationsBindingReady(),true);assert.equal(isGeorgiaRecommendationsProfile(plan),true);
 assert.equal(isJapanSharedLinksProfile(retained),true);assert.equal(isJapanSharedLinksProfile(plan),false);
 assert.equal(exact.retainedRuntime,j1.runtimeSha);assert.equal(exact.files,9);assert.equal(hash(JSON.stringify(files)),exact.manifestSha256);
 assert.deepEqual(host({constants:true}).constants,{exact,files,image,flags:[...flags],screenshots:[...screenshots]});
 assert.deepEqual(georgiaLocalRetainedServingPlan(plan),retained);assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);
 assert.deepEqual(georgiaLocalCodePaths(plan),files.map(row=>row.path));assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);
 assert.equal(georgiaRecommendationsReceipt(receipt()),true);
 for(const [kind,args]of Object.entries({plan:[plan],source:[exact,plan],pricing:[pricing(),plan],receipt:[receipt()],
  fixture:[fixture(),plan],japanFixture:[japanFixture(),plan],georgiaFixture:[georgiaFixture(),plan]}))parity(kind,[args],[true]);
});
test('Python exact f0 image admission preserves its empty exception scope and requires every inherited proof',()=>{
 const good={...plan,protectedPathExceptions:[],georgiaLocalReviewedSource:exact,
  georgiaLocalFixtures:georgiaFixture(),servingCompatibility:pricing()};
 const transport={...plan};delete transport.runtimeFiles;
 const bad=[{...good,protectedPathExceptions:['apps/web/lib/catalog/georgia-local-reader.ts']},
  {...good,georgiaLocalReviewedSource:j1},{...good,runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/data.ts']},
  {...good,servingCompatibility:{...pricing(),protectedPricingPathsUnchanged:true}},
  ...['recommendationFixtures','japanSharedLinksFixtures','filterRuntimeProof'].map(key=>{
   const copy=structuredClone(good);delete copy.georgiaLocalFixtures[key];return copy;
  })];
 assert.deepEqual(host({checks:{image:[[good,plan],[good,transport],...bad.map(value=>[value,plan]),
  [good,{...transport,runtimeSha:j1.runtimeSha}]]}}).image,[true,true,...bad.map(()=>false),false]);
});
test('Recommendations profile rejects predecessor identity and borrowed pricing/source receipts',()=>{
 const badPlans=[{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{retainedRuntime:c7.runtimeSha},
  {runtimeDiffSha256:'a'.repeat(64)},{runtimeFiles:[]},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/data.ts']},{countAcceptance:'unbound'},{acceptancePolicy:'unbound'}].map(change=>({...plan,...change}));
 parity('plan',badPlans.map(value=>[value]),badPlans.map(()=>false));
 const sources=[j1,c7,{...exact,files:true},{...exact,manifestSha256:'a'.repeat(64)},{...exact,extra:true}];
 parity('source',sources.map(value=>[value,plan]),sources.map(()=>false));
 const good=pricing(),prices=[{...good,otherProtectedPricingPathsUnchanged:false},{...good,protectedPricingPathsUnchanged:true},
  {...good,retainedPricingToServingDiffSha256:'a'.repeat(64)},...[{kind:'japan-shared-links-pricing-projection-v1'},{originalPricingFiles:{}},
  ...preserved.map(key=>({[key]:false}))].map(change=>({...good,georgiaLocalPricingProjection:{...good.georgiaLocalPricingProjection,...change}}))];
 parity('pricing',prices.map(value=>[value,plan]),prices.map(()=>false));
 const receipts=[{retainedRuntimeSha:c7.runtimeSha},{retainedImageId:'sha256:'+'d'.repeat(64)},{release:retained.runtimeSha},
 {transition:'data-update'},{countAcceptance:'unbound'}].map(change=>({...receipt(),...change}));
 parity('receipt',receipts.map(value=>[value]),receipts.map(()=>false));
});
test('Native source verifier rejects merge, changed tree, extra path and substituted patch',async()=>{
 for(const failure of ['direct_parent','reviewed_tree','reviewed_files','reviewed_diff']){
  const git=async args=>args[0]==='rev-list'?plan.runtimeSha+' '+plan.retainedRuntime+(failure==='direct_parent'?' '+'f'.repeat(40):'')
   :args[0]==='rev-parse'?failure==='reviewed_tree'?'e'.repeat(40):plan.runtimeTree
   :args.includes('--name-only')?(failure==='reviewed_files'?[...plan.runtimeFiles,'apps/web/lib/data.ts']:plan.runtimeFiles).join('\0')+'\0'
   :Buffer.from('substituted diff');
  await assert.rejects(verifyGeorgiaRecommendationsReviewedSource({git,plan}),new RegExp('georgia_recommendations_'+failure));
 }
});
test('New recommendations fixture and sealed inherited Japan/Georgia proofs are all mandatory',()=>{
 const good=fixture(),bad=[{...good,runtimeSha:retained.runtimeSha},{...good,runtimeDirty:true},{...good,cases:good.cases.slice(1)},
  {...good,cases:[good.cases[0],...good.cases.slice(0,3)]},{...good,externalRequests:1},{...good,providerAndFxRequests:1},
  {...good,screenshots:good.screenshots.slice(1)},{...good,reviewedManifestSha256:j1.manifestSha256},...flags.map(key=>({...good,[key]:false}))];
 parity('fixture',bad.map(value=>[value,plan]),bad.map(()=>false));
 const combined=georgiaFixture(),invalid=[{...combined,recommendationFixtures:undefined},{...combined,japanSharedLinksFixtures:undefined},
  {...combined,filterRuntimeProof:undefined},...GEORGIA_UI_FIXTURE_FLAGS.map(key=>({...combined,[key]:false})),
  ...bad.map(value=>({...combined,recommendationFixtures:value})),
  ...japanFlags.map(key=>({...combined,japanSharedLinksFixtures:{...japanFixture(),checks:{...japanFixture().checks,[key]:false}}}))];
 parity('georgiaFixture',invalid.map(value=>[value,plan]),invalid.map(()=>false));
 const runtime=buildGeorgiaRecommendationsGeorgiaRuntimeProof({tap:inheritedTap(),plan});
 parity('runtime',[[runtime,plan],[{...runtime,tests:12},plan],[{...runtime,runtimeSha:retained.runtimeSha},plan]],[true,false,false]);
 assert.equal(runtime.tests,13);assert.throws(()=>buildGeorgiaRecommendationsGeorgiaRuntimeProof({tap:inheritedTap().replace('ok 1 -','not ok 1 -'),plan}),/runtime_tap_failure/);
});
test('Recommendations acceptance has JS/Python parity for all flags, counters, identity and independent neighbor availability',()=>{
 const good=live();liveParity([good],[true]);
 const withoutCross=structuredClone(good);withoutCross.crossMarketCase='no_available_saved_offer';withoutCross.otherMarketsPassed=null;
 for(const row of withoutCross.observations){row.crossMarketCase='no_available_saved_offer';row.crossCardNavigationPassed=null;row.savedCrossNavigationCandidates=0;row.crossMarketGroups=[];}
 const partial=structuredClone(good);partial.crossMarketCase='partially_available_saved';partial.otherMarketsPassed=null;partial.observations[1]=withoutCross.observations[1];
 liveParity([withoutCross,partial],[true,true]);
 const bad=[{...good,kind:'georgia-recommendations-fixtures-v1'},{...good,release:retained.runtimeSha},{...good,nonce:'d'.repeat(32)},
  {...good,oracleSha256:'d'.repeat(64)},{...good,georgiaTarget:{...target,generationId:'gen_georgia_999_1'}},{...good,city:'Москва'},
  {...good,failure:null},{...good,failureDiagnostic:{}},{...good,screenshots:[]},{...good,productionMutations:1},
  {...good,directSupplierApiRequests:1},{...good,apiRequests:5},{...good,apiRequests:33},{...good,siteRequests:257},
  {...good,elapsedMs:240001},{...good,allowedRequests:[]},{...good,otherMarketsPassed:null},{...withoutCross,otherMarketsPassed:true},
  {...partial,crossMarketCase:'available_saved'},...liveFlags.map(key=>({...good,[key]:false}))];
 for(const change of [{currentId:'own-same'},{pageErrors:1},{browserResponses:0},{crossCardNavigationPassed:false},{crossMarketGroups:[]},
  {sameModelIds:['own-same','own-same']},{marketIds:['own-same']},{crossMarketGroups:[{market:'georgia',itemsIds:['foreign']}]},
  {crossMarketGroups:[{market:'china',itemsIds:['own-current']}]}])bad.push({...good,observations:[{...good.observations[0],...change},good.observations[1]]});
 for(const change of [{origin:'https://other.example'},{method:'POST'},{path:'/api/private'},{api:false}]){
  const changed=structuredClone(good);changed.allowedRequests[0]={...changed.allowedRequests[0],...change};bad.push(changed);
 }
 liveParity(bad,bad.map(()=>false));
});
test('Actual recommendation fixture reader binds clean runtime, exact report and named PNG bytes',async t=>{
 const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-recommendations-proof-'));t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
 const directory=path.join(runtimeRoot,'artifacts/georgia-related-offers');await fs.mkdir(directory,{recursive:true});
 const declared=[];for(const name of screenshots){const bytes=Buffer.alloc(32);Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
  bytes.write('IHDR',12,'ascii');bytes.writeUInt32BE(Number(name.split('-')[0]),16);bytes.writeUInt32BE(1,20);
  await fs.writeFile(path.join(directory,name),bytes);declared.push({path:name,bytes:bytes.length,sha256:hash(bytes)});}
 const report={...fixture(),kind:'georgia-related-offers-browser-v1',baselineRef:null,serverErrors:[],pageErrors:[],screenshots:declared};
 const file=path.join(directory,'report.json');await fs.writeFile(file,JSON.stringify(report));
 const proof=await readGeorgiaRecommendationsFixtures({runtimeRoot,plan});assert.equal(proof.reportSha256,hash(await fs.readFile(file)));
 assert.equal(georgiaRecommendationsFixtureProofPassed(proof,plan),true);
 for(const change of [{runtimeDirty:true},{runtimeSha:retained.runtimeSha},{pageErrors:['failed']},{serverErrors:['failed']},
  {cases:report.cases.slice(1)},{screenshots:declared.map((row,i)=>i?row:{...row,sha256:'a'.repeat(64)})}]){
  await fs.writeFile(file,JSON.stringify({...report,...change}));await assert.rejects(readGeorgiaRecommendationsFixtures({runtimeRoot,plan}),/georgia_recommendations_browser_/);
 }
 await fs.writeFile(file,JSON.stringify(report));await fs.unlink(path.join(directory,screenshots[0]));await fs.symlink(path.join(directory,screenshots[1]),path.join(directory,screenshots[0]));
 await assert.rejects(readGeorgiaRecommendationsFixtures({runtimeRoot,plan}),/georgia_recommendations_browser_file/);
});
test('New exact release and predecessor remain independently selectable while old installer predicates stay frozen',async()=>{
 const plans=await readChinaDailyPlans(root);
 assert.equal(selectChinaDailyServingPlan(plans,exact.runtimeSha).runtimeSha,exact.runtimeSha);
 assert.equal(selectChinaDailyServingPlan(plans,j1.runtimeSha).runtimeSha,j1.runtimeSha);
 const source=await fs.readFile(path.join(root,'scripts/catalog-next/daily-release.mjs'),'utf8');
 assert.equal(hash(projectGeorgiaRecommendationsDailyRelease(projectJapanDriveDailyRelease(source))),beforeSha256);
 assert.equal(hash(projectGeorgiaDailyRelease(source)),'66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9');
 assert.throws(()=>projectGeorgiaRecommendationsDailyRelease(projectJapanDriveDailyRelease(source.replace('recommendationsExit===0&&georgiaRecommendationsLiveAcceptancePassed','true&&georgiaRecommendationsLiveAcceptancePassed'))),/recommendations installer delta/);
 assert.throws(()=>projectGeorgiaDailyRelease(source.replace('japanExit===0&&japanSharedLinksLiveAcceptancePassed','true&&japanSharedLinksLiveAcceptancePassed')),/Japan shared links installer delta/);
});
