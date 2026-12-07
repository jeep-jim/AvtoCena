import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as c7,GEORGIA_FILTER_RUNTIME_TEST_NAMES as inheritedTestNames,isGeorgiaFilterProfile} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {projectGeorgiaDailyRelease} from './helpers/georgia-daily-release-projection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as exact,JAPAN_SHARED_LINKS_REVIEWED_FILES as files,
 JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN as retained,JAPAN_SHARED_LINKS_RETAINED_IMAGE as image,
 JAPAN_SHARED_LINKS_PRICING_ORIGINALS as originals,japanSharedLinksBindingReady,isJapanSharedLinksProfile,
 japanSharedLinksReceipt,verifyJapanSharedLinksReviewedSource,buildJapanSharedLinksGeorgiaRuntimeProof,japanSharedLinksGeorgiaRuntimeProofPassed} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,georgiaLocalPricingProofPassed,georgiaLocalReceipt,
 georgiaLocalRetainedServingPlan,georgiaLocalExactSourceProof,georgiaLocalProtectedExceptions,georgiaLocalCodePaths} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as c6,GEORGIA_UI_FIXTURE_FLAGS} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {JAPAN_SHARED_LINKS_FIXTURE_FLAGS as flags,JAPAN_SHARED_LINKS_SCREENSHOTS as names,
 JAPAN_SHARED_LINKS_CASES as fixtureCases,JAPAN_SHARED_LINKS_LIVE_FLAGS as liveFlags,JAPAN_SHARED_LINKS_CITY as city,JAPAN_SHARED_LINKS_LEGACY_URL as legacyUrl,
 JAPAN_SHARED_LINKS_CANONICAL_URL as canonicalUrl,japanSharedLinksFixtureProofPassed,readJapanSharedLinksFixtures,
 JAPAN_SHARED_LINKS_MULTI_CHASSIS as chassisCodes,JAPAN_SHARED_LINKS_MULTI_LEGACY_URL as multiLegacyUrl,
 JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL as multiCanonicalUrl,JAPAN_SHARED_LINKS_MULTI_LIVE_FLAGS as multiFlags,
 JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS as multiCaseFlags,
 japanSharedLinksLiveAcceptancePassed} from '../scripts/catalog-next/japan-shared-links-code-browser.mjs';
import {japanSharedLinksApiUrl,japanSharedLinksFilterUrlMatches,checkedJapanSharedLinksSearch} from '../scripts/catalog-next/japan-shared-links-live.mjs';
const root=fileURLToPath(new URL('..',import.meta.url)),hash=raw=>createHash('sha256').update(raw).digest('hex');
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,retainedRuntime:exact.retainedRuntime,
 runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:files.map(row=>row.path)};
const preserved=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
const pricing=()=>({runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,
 pricingRuntimeTree:retained.pricingRuntimeTree,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:'japan-shared-links-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:originals,...Object.fromEntries(preserved.map(key=>[key,true]))}});
const receipt=()=>({transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
 release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image});
// Synthetic parser inputs below are unit fixtures only, never browser evidence.
const multiFixture=()=>({version:1,kind:'japan-multi-chassis-fixtures-v1',cases:4,selectedCodes:[...chassisCodes],
 canonicalValue:'RP6|RP7',displayValue:'RP6, RP7',...Object.fromEntries(multiCaseFlags.map(key=>[key,true])),
 labelMeasurements:8,minimumLabelContrast:5});
const fixture=()=>({version:1,kind:'japan-shared-links-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,passed:true,reportSha256:'a'.repeat(64),cases:10,externalRequests:0,
 viewports:[390,1280],themes:['light','dark'],checks:Object.fromEntries(flags.map(key=>[key,true])),
 screenshots:names.map(name=>({name,sha256:'b'.repeat(64),bytes:32})),multiChassisProof:multiFixture()});
const inheritedTap=()=>['TAP version 13',...inheritedTestNames.map((name,index)=>`ok ${index+1} - ${name}`),
 `1..${inheritedTestNames.length}`,`# tests ${inheritedTestNames.length}`,'# suites 0',`# pass ${inheritedTestNames.length}`,
 '# fail 0','# cancelled 0','# skipped 0','# todo 0',''].join('\n');
const georgiaFixture=()=>({version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 reviewedManifestSha256:exact.manifestSha256,passed:true,reportSha256:'c'.repeat(64),cases:6,
 ...Object.fromEntries(GEORGIA_UI_FIXTURE_FLAGS.map(key=>[key,true])),japanSharedLinksFixtures:fixture(),
 filterRuntimeProof:buildJapanSharedLinksGeorgiaRuntimeProof({tap:inheritedTap(),plan}),budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true,
 screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'d'.repeat(64),bytes:32}))});
const livePlan={...plan,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64)};
const binding={runtimeSha:plan.runtimeSha,nonce:livePlan.nonce,generationManifestSha256:livePlan.generationManifestSha256,
 oracleSha256:'c'.repeat(64),startedAt:'2026-12-07T00:00:00.000Z',finishedAt:'2026-12-07T00:03:00.000Z'};
const multiLive=()=>({chassisCodes:[...chassisCodes],legacyUrl:multiLegacyUrl,canonicalUrl:multiCanonicalUrl,
 ...Object.fromEntries(multiFlags.map(key=>[key,true])),firstPageRows:24,firstPageIdsSha256:'e'.repeat(64),
 sourceState:'source_incomplete',countCase:'unknown_preserved',total:null,
 browserObservations:[390,1280].map(width=>({width,rows:24,idsSha256:'e'.repeat(64),countStatus:'partial',displayValue:'RP6, RP7'}))});
const live=()=>({version:1,kind:'japan-shared-links-live-v1',release:plan.runtimeSha,nonce:binding.nonce,
 generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,legacyUrl,canonicalUrl,city,
 grades:['3.5','4','4.5','5'],viewports:[390,1280],passed:true,...Object.fromEntries(liveFlags.map(key=>[key,true])),
 firstPageRows:24,firstPageIdsSha256:'d'.repeat(64),sourceState:'source_incomplete',paginationCase:'source_incomplete',nextPagePassed:null,
 secondPageRows:null,multiChassis:multiLive(),productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:10,siteRequests:80,
 elapsedMs:30000,checkedAt:'2026-12-07T00:01:00.000Z'});
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
if v.get('constants'):out['constants']=dict(exact=m.JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,files=m.JAPAN_SHARED_LINKS_REVIEWED_FILES,image=m.JAPAN_SHARED_LINKS_RETAINED_IMAGE,flags=list(m.JAPAN_SHARED_LINKS_FIXTURE_FLAGS),screenshots=m.JAPAN_SHARED_LINKS_SCREENSHOTS)
for kind,rows in v.get('checks',{}).items():
 fn={'plan':m.georgia_local_plan,'source':m.georgia_local_source_passed,'pricing':m.georgia_local_pricing_passed,
  'receipt':m.georgia_receipt_identity,'fixture':m.japan_shared_links_fixture_passed,'georgiaFixture':m.georgia_local_fixture_passed,
  'live':m.japan_shared_links_live_passed}[kind]
 out[kind]=[bool(fn(*row)) for row in rows]
print(json.dumps(out))`;
function host(payload){const result=spawnSync('python3',['-I','-B','-c',python,root+'/scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);}
const js={plan:isGeorgiaLocalProfile,source:georgiaLocalSourceProofPassed,pricing:georgiaLocalPricingProofPassed,
 receipt:georgiaLocalReceipt,fixture:japanSharedLinksFixtureProofPassed,georgiaFixture:georgiaLocalFixtureProofPassed};
function parity(kind,rows,expected){assert.deepEqual(rows.map(row=>js[kind](...row)),expected,'JS '+kind);
 assert.deepEqual(host({checks:{[kind]:rows}})[kind],expected,'Python '+kind);}

test('Japan shared links is an exact C7 successor with unchanged historical full-serving admission',()=>{
 assert.equal(japanSharedLinksBindingReady(),true);assert.equal(isJapanSharedLinksProfile(plan),true);
 assert.equal(isGeorgiaFilterProfile(retained),true);assert.equal(isGeorgiaFilterProfile(plan),false);
 assert.equal(exact.retainedRuntime,c7.runtimeSha);assert.equal(hash(JSON.stringify(files)),exact.manifestSha256);
 assert.deepEqual(host({constants:true}).constants,{exact,files,image,flags:[...flags],screenshots:[...names]});
 assert.deepEqual(georgiaLocalRetainedServingPlan(plan),retained);assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);
 assert.deepEqual(georgiaLocalCodePaths(plan),files.map(row=>row.path));assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);
 assert.equal(japanSharedLinksReceipt(receipt()),true);
 for(const kind of ['plan','source','pricing','receipt','fixture','georgiaFixture']){
  const row=kind==='plan'?[plan]:kind==='source'?[exact,plan]:kind==='pricing'?[pricing(),plan]:kind==='receipt'?[receipt()]
   :kind==='fixture'?[fixture(),plan]:[georgiaFixture(),plan];parity(kind,[row],[true]);
 }
});
test('Japan successor rejects borrowed source, price projection and predecessor identity in JS and Python',()=>{
 const badPlans=[{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'d'.repeat(64)},{runtimeFiles:[]},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/data.ts']},{countAcceptance:'unbound'},{acceptancePolicy:'unbound'}].map(change=>({...plan,...change}));
 parity('plan',badPlans.map(value=>[value]),badPlans.map(()=>false));
 const badSources=[c6,c7,{...exact,manifestSha256:'d'.repeat(64)},{...exact,files:true},{...exact,extra:true}];
 parity('source',badSources.map(value=>[value,plan]),badSources.map(()=>false));
 const good=pricing(),badPricing=[{...good,otherProtectedPricingPathsUnchanged:false},
  {...good,protectedPricingPathsUnchanged:true},{...good,retainedPricingToServingDiffSha256:'e'.repeat(64)},
  ...[{kind:'georgia-ui-pricing-projection-v1'},{originalPricingFiles:{}},...preserved.map(key=>({[key]:false}))]
   .map(change=>({...good,georgiaLocalPricingProjection:{...good.georgiaLocalPricingProjection,...change}}))];
 parity('pricing',badPricing.map(value=>[value,plan]),badPricing.map(()=>false));
 const badReceipts=[{retainedRuntimeSha:retained.retainedRuntime},{retainedImageId:'sha256:'+'e'.repeat(64)},
  {transition:'data-update'},{release:retained.runtimeSha},{countAcceptance:'unbound'}].map(change=>({...receipt(),...change}));
 parity('receipt',badReceipts.map(value=>[value]),badReceipts.map(()=>false));
});
test('Japan reviewed native source cannot substitute a merge, tree, scope or patch',async()=>{
 for(const failure of ['direct_parent','reviewed_tree','reviewed_files','reviewed_diff']){
  const git=async args=>args[0]==='rev-list'?plan.runtimeSha+' '+plan.retainedRuntime+(failure==='direct_parent'?' '+'f'.repeat(40):'')
   :args[0]==='rev-parse'?failure==='reviewed_tree'?'e'.repeat(40):plan.runtimeTree
   :args.includes('--name-only')?(failure==='reviewed_files'?[...plan.runtimeFiles,'apps/web/lib/data.ts']:plan.runtimeFiles).join('\0')+'\0'
   :Buffer.from('unreviewed diff');
  await assert.rejects(verifyJapanSharedLinksReviewedSource({git,plan}),new RegExp('japan_shared_links_'+failure));
 }
});
test('Japan fixture evidence is mandatory in the preserved Georgia family and cannot be borrowed from C6',()=>{
 const good=fixture(),bad=[];
 for(const key of flags){const missing=structuredClone(good);delete missing.checks[key];bad.push(missing,{...good,checks:{...good.checks,[key]:false}});}
 for(const change of [{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{reviewedManifestSha256:c6.manifestSha256},
  {runtimeDirty:true},{cases:9},{cases:true},{viewports:[390,1440]},{themes:['dark']},{externalRequests:1},{passed:false},
  {screenshots:good.screenshots.slice(1)},{screenshots:good.screenshots.map((row,i)=>i?row:{...row,sha256:'invalid'})}])bad.push({...good,...change});
 parity('fixture',bad.map(value=>[value,plan]),bad.map(()=>false));
 const inherited=georgiaFixture(),missing=structuredClone(inherited);delete missing.japanSharedLinksFixtures;
 parity('georgiaFixture',[[missing,plan],[{...inherited,japanSharedLinksFixtures:undefined},plan],
  ...GEORGIA_UI_FIXTURE_FLAGS.map(key=>[{...inherited,[key]:false},plan]),...bad.map(value=>[{...inherited,japanSharedLinksFixtures:value},plan])],
  Array(2+GEORGIA_UI_FIXTURE_FLAGS.length+bad.length).fill(false));
});
test('multiple chassis fixture acceptance requires actual interaction and readable-label summaries in JS and Python',()=>{
 const good=fixture(),multi=good.multiChassisProof;
 const changes=[undefined,{...multi,cases:3},{...multi,selectedCodes:['RP7']},{...multi,canonicalValue:'RP6, RP7'},
  {...multi,displayValue:'RP6|RP7'},{...multi,labelMeasurements:7},{...multi,minimumLabelContrast:4.49},
  {...multi,minimumLabelContrast:NaN},{...multi,minimumLabelContrast:22},...multiCaseFlags.map(key=>({...multi,[key]:false}))];
 const rows=changes.map(multiChassisProof=>[{...good,multiChassisProof},plan]);
 parity('fixture',rows,rows.map(()=>false));
 parity('georgiaFixture',changes.map(multiChassisProof=>[{...georgiaFixture(),japanSharedLinksFixtures:{...good,multiChassisProof}},plan]),changes.map(()=>false));
});
test('Japan live report binds exact legacy and canonical links, city, observed source completeness and bounded browser activity',()=>{
 const good=live(),bad=[{...good,kind:'japan-shared-links-fixtures-v1'},{...good,release:retained.runtimeSha},
  {...good,nonce:'d'.repeat(32)},{...good,oracleSha256:'d'.repeat(64)},{...good,legacyUrl:canonicalUrl},
  {...good,canonicalUrl:legacyUrl},{...good,city:'Москва'},{...good,grades:['4']},{...good,firstPageRows:0},
  {...good,sourceState:'complete'},{...good,nextPagePassed:true},{...good,paginationCase:'next_page'},
  ...liveFlags.map(key=>({...good,[key]:false})),{...good,productionMutations:1},{...good,directSupplierApiRequests:1},
  {...good,unexpectedRequests:1},{...good,apiRequests:41},{...good,siteRequests:321},{...good,elapsedMs:180001}];
 assert.equal(japanSharedLinksLiveAcceptancePassed(good,binding),true);
 assert.deepEqual(bad.map(value=>japanSharedLinksLiveAcceptancePassed(value,binding)),bad.map(()=>false));
 assert.deepEqual(host({checks:{live:[[good,livePlan,binding.oracleSha256],...bad.map(value=>[value,livePlan,binding.oracleSha256])]}}).live,[true,...bad.map(()=>false)]);
 for(const checkedAt of ['invalid','2026-12-06T23:59:00.000Z','2026-12-07T00:04:00.000Z'])assert.equal(japanSharedLinksLiveAcceptancePassed({...good,checkedAt},binding),false);
 const next={...good,paginationCase:'next_page',nextPagePassed:true,secondPageRows:24,secondPageIdsSha256:'f'.repeat(64)};
 assert.equal(japanSharedLinksLiveAcceptancePassed(next,binding),true);
 const single={...good,sourceState:'complete',paginationCase:'complete_single_page',secondPageRows:0};
 assert.equal(japanSharedLinksLiveAcceptancePassed(single,binding),true);
});
test('live request construction preserves the malformed token and browser pagination requires every shared filter',()=>{
 const legacy=new URL(japanSharedLinksApiUrl(legacyUrl),'https://avtocena.com'),canonical=new URL(japanSharedLinksApiUrl(canonicalUrl),'https://avtocena.com');
 assert.equal(legacy.searchParams.get('auctionGrade'),'3.5%7C4%7C5%7C4.5');assert.equal(canonical.searchParams.get('auctionGrade'),'3.5|4|5|4.5');
 assert.equal(japanSharedLinksFilterUrlMatches(legacyUrl),false);assert.equal(japanSharedLinksFilterUrlMatches(legacyUrl,{allowLegacy:true}),true);
 assert.equal(japanSharedLinksFilterUrlMatches(canonicalUrl),true);
 const page=new URL(canonicalUrl);page.searchParams.set('page','2');page.searchParams.set('after','bound-cursor');
 assert.equal(japanSharedLinksFilterUrlMatches(page,{page:2}),true);
 for(const key of ['city','chassis','auctionGrade','mileageTo','engineTo','sort']){
  const missing=new URL(page);missing.searchParams.delete(key);assert.equal(japanSharedLinksFilterUrlMatches(missing,{page:2}),false,key);
 }
 assert.equal(japanSharedLinksFilterUrlMatches(page,{page:1}),false);
 const foreign=new URL(page);foreign.hostname='example.com';assert.equal(japanSharedLinksFilterUrlMatches(foreign,{page:2}),false);
});
test('live multiple chassis preserves the exact union in both link forms and every pagination link',()=>{
 const options={chassisCodes},legacy=new URL(japanSharedLinksApiUrl(multiLegacyUrl),'https://avtocena.com');
 const canonical=new URL(japanSharedLinksApiUrl(multiCanonicalUrl),'https://avtocena.com');
 assert.equal(legacy.searchParams.get('chassis'),'RP6%7CRP7');assert.equal(canonical.searchParams.get('chassis'),'RP6|RP7');
 assert.equal(japanSharedLinksFilterUrlMatches(multiLegacyUrl,options),false);
 assert.equal(japanSharedLinksFilterUrlMatches(multiLegacyUrl,{...options,allowLegacy:true}),true);
 assert.equal(japanSharedLinksFilterUrlMatches(multiCanonicalUrl,options),true);
 assert.equal(japanSharedLinksFilterUrlMatches(multiCanonicalUrl),false);
 const page=new URL(multiCanonicalUrl);page.searchParams.set('page','2');page.searchParams.set('after','same-filter-cursor');
 assert.equal(japanSharedLinksFilterUrlMatches(page,{...options,page:2}),true);
 for(const chassis of ['RP7','RP6','RP6|RP7|RP8','RP6|RP6','']){
  const wrong=new URL(page);wrong.searchParams.set('chassis',chassis);
  assert.equal(japanSharedLinksFilterUrlMatches(wrong,{...options,page:2}),false);
 }
});
test('multiple chassis live evidence requires API equality, honest totals and both actual viewport observations in JS and Python',()=>{
 const good=live(),multi=good.multiChassis;
 const changes=[undefined,{...multi,chassisCodes:['RP7']},{...multi,legacyUrl:legacyUrl},{...multi,canonicalUrl:canonicalUrl},
  {...multi,firstPageRows:0},{...multi,firstPageRows:25},{...multi,firstPageIdsSha256:'short'},
  {...multi,sourceState:'complete'},{...multi,total:0},{...multi,countCase:'same_numeric_total'},
  {...multi,browserObservations:[]},{...multi,browserObservations:multi.browserObservations.slice(1)},
  {...multi,browserObservations:[multi.browserObservations[0],multi.browserObservations[0]]},
  {...multi,browserObservations:multi.browserObservations.map(row=>({...row,rows:23}))},
  {...multi,browserObservations:multi.browserObservations.map(row=>({...row,displayValue:'RP6|RP7'}))},
  {...multi,browserObservations:multi.browserObservations.map(row=>({...row,idsSha256:'f'.repeat(64)}))},
  ...multiFlags.map(key=>({...multi,[key]:false}))];
 const bad=changes.map(multiChassis=>({...good,multiChassis}));bad.push({...good,apiRequests:9});
 assert.deepEqual(bad.map(value=>japanSharedLinksLiveAcceptancePassed(value,binding)),bad.map(()=>false));
 assert.deepEqual(host({checks:{live:bad.map(value=>[value,livePlan,binding.oracleSha256])}}).live,bad.map(()=>false));
 const complete={...good,multiChassis:{...multi,total:52,sourceState:'complete',countCase:'same_numeric_total'}};
 assert.equal(japanSharedLinksLiveAcceptancePassed(complete,binding),true);
 assert.deepEqual(host({checks:{live:[[complete,livePlan,binding.oracleSha256]]}}).live,[true]);
});
test('live API membership rejects broad or mismatched results despite a successful HTTP envelope',()=>{
 const row={id:'ajes-stats-ABC123',market:'japan',make:'HONDA',model:'STEP WAGON',chassisCode:'RP7',auctionGrade:'4.5',mileageKm:26000,engineCc:1500};
 const value={ok:true,page:1,pageSize:24,total:null,items:[row],hasMore:false,nextCursor:null};assert.equal(checkedJapanSharedLinksSearch(value),value);
 for(const change of [{market:'china'},{model:'FIT'},{chassisCode:'RP8'},{auctionGrade:'R'},{mileageKm:60001},{engineCc:2000}])
  assert.throws(()=>checkedJapanSharedLinksSearch({...value,items:[{...row,...change}]}),/japan_shared_links_live_items/);
 for(const change of [{ok:false},{page:2},{items:[]},{items:[row,row]},{total:0}])
  assert.throws(()=>checkedJapanSharedLinksSearch({...value,...change}),/japan_shared_links_live_search/);
 const multiple={...value,items:[{...row,id:'ajes-stats-RP6',chassisCode:'RP6'},row]};
 assert.equal(checkedJapanSharedLinksSearch(multiple,{chassisCodes}),multiple);
 assert.throws(()=>checkedJapanSharedLinksSearch(multiple),/japan_shared_links_live_items/);
 assert.equal(checkedJapanSharedLinksSearch(value,{chassisCodes}),value);
 for(const codes of [[],['RP6','RP6'],['RP6','RP8'],['RP6','RP7','RP8']])
  assert.throws(()=>checkedJapanSharedLinksSearch(value,{chassisCodes:codes}),/japan_shared_links_live_chassis/);
});
test('Japan artifact reader requires native clean source and hashes the actual named screenshot bytes',async t=>{
 const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'japan-link-proof-'));t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
 const directory=path.join(runtimeRoot,'artifacts/japan-shared-links');await fs.mkdir(directory,{recursive:true});
 const screenshots=[];for(const name of names){const bytes=Buffer.alloc(32);Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
  bytes.write('IHDR',12,'ascii');bytes.writeUInt32BE(Number(name.match(/(390|1280)\.png$/)[1]),16);bytes.writeUInt32BE(1,20);
  await fs.writeFile(path.join(directory,name),bytes);screenshots.push({path:'artifacts/japan-shared-links/'+name,sha256:hash(bytes),bytes:bytes.length});}
 const report={version:1,kind:'japan-shared-links-browser-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  runtimeDirty:false,baselineRef:null,ssrLegacyGrades:true,passed:true,externalRequests:0,viewports:[390,1280],themes:['light','dark'],cases:fixtureCases.map(row=>({...row,passed:true,
   ...(row.name==='filter-text-contrast'?{measurements:['chassis','lotNumber','model','mileageTo','engineTo','bodyType','transmission','drive','auctionGrade']
    .map(field=>({field,ratio:5,width:100,height:44,value:'visible'})),multiChassis:{selectedCodes:[...chassisCodes],canonicalValue:'RP6|RP7',
      displayValue:'RP6, RP7',...Object.fromEntries(multiCaseFlags.map(key=>[key,true])),
      labelMeasurements:chassisCodes.map(code=>({code,ratio:5,width:100,height:44,value:code}))}}:{})})),
  checks:Object.fromEntries(flags.map(key=>[key,true])),screenshots};
 const file=path.join(directory,'report.json');await fs.writeFile(file,JSON.stringify(report));
 const proof=await readJapanSharedLinksFixtures({runtimeRoot,plan});assert.equal(proof.reportSha256,hash(await fs.readFile(file)));
 assert.equal(japanSharedLinksFixtureProofPassed(proof,plan),true);
 for(const change of [{runtimeDirty:true},{runtimeSha:retained.runtimeSha},{checks:{...report.checks,filterTextContrast:false}},
  {checks:{...report.checks,multiChassis:false}},
  {cases:report.cases.map(row=>row.name==='filter-text-contrast'?{...row,multiChassis:undefined}:row)},
  {cases:report.cases.map(row=>row.name==='filter-text-contrast'?{...row,multiChassis:{...row.multiChassis,displayValue:'RP6|RP7'}}:row)},
  {cases:report.cases.map(row=>row.name==='filter-text-contrast'?{...row,multiChassis:{...row.multiChassis,scopePreserved:false}}:row)},
  {cases:report.cases.map(row=>row.name==='filter-text-contrast'?{...row,multiChassis:{...row.multiChassis,labelMeasurements:[]}}:row)},
  {cases:report.cases.slice(1)},{screenshots:screenshots.map((row,i)=>i?row:{...row,sha256:'f'.repeat(64)})}]){
  await fs.writeFile(file,JSON.stringify({...report,...change}));await assert.rejects(readJapanSharedLinksFixtures({runtimeRoot,plan}),/japan_shared_links_browser_/);
 }
 await fs.writeFile(file,JSON.stringify(report));await fs.unlink(path.join(directory,names[0]));await fs.symlink(path.join(directory,names[1]),path.join(directory,names[0]));
 await assert.rejects(readJapanSharedLinksFixtures({runtimeRoot,plan}),/japan_shared_links_browser_file/);
});

test('Japan acceptance addition preserves the frozen installer hash and cannot bypass its live gate',async()=>{
 const source=await fs.readFile(path.join(root,'scripts/catalog-next/daily-release.mjs'),'utf8');
 assert.equal(hash(projectGeorgiaDailyRelease(source)),'66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9');
 assert.throws(()=>projectGeorgiaDailyRelease(source.replace('japanExit===0&&japanSharedLinksLiveAcceptancePassed','true&&japanSharedLinksLiveAcceptancePassed')),
  /Japan shared links installer delta must match/);
});

test('Japan successor retains all thirteen C7 budget/query tests as proof of the new native source',()=>{
 const raw=inheritedTap(),proof=buildJapanSharedLinksGeorgiaRuntimeProof({tap:raw,plan});
 assert.equal(japanSharedLinksGeorgiaRuntimeProofPassed(proof,plan),true);assert.equal(proof.reportSha256,hash(raw));
 assert.equal(proof.tests,13);assert.deepEqual(proof.testNames,inheritedTestNames);
 const bad=[undefined,{...proof,runtimeSha:retained.runtimeSha},{...proof,reviewedManifestSha256:c7.manifestSha256},
  {...proof,kind:'georgia-filter-runtime-tests-v1'},{...proof,tests:12},{...proof,skipped:1},{...proof,failures:1},
  {...proof,testNames:inheritedTestNames.slice(1)},{...proof,budgetAliasPageApiCountsPassed:false},{...proof,filterQueryMatrixPassed:false}];
 parity('georgiaFixture',bad.map(value=>[{...georgiaFixture(),filterRuntimeProof:value},plan]),bad.map(()=>false));
 for(const tap of [raw.replace('# fail 0','# fail 1'),raw.replace('# skipped 0','# skipped 1'),raw.replace('ok 1 -','not ok 1 -'),
  raw.replace(`ok 1 - ${inheritedTestNames[0]}`,`ok 1 - ${inheritedTestNames[0]} # SKIP absent`)])
  assert.throws(()=>buildJapanSharedLinksGeorgiaRuntimeProof({tap,plan}),/japan_shared_links_/);
});
