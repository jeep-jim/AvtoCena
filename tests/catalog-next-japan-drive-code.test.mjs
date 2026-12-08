import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_REVIEWED_FILES as files,
 JAPAN_DRIVE_RETAINED_SERVING_PLAN as retained,JAPAN_DRIVE_RETAINED_IMAGE as image,JAPAN_DRIVE_CODE_PATHS,
 JAPAN_DRIVE_CALCULATION_PATH as calculation,JAPAN_DRIVE_CALCULATION_BEFORE_SHA256 as beforeHash,
 JAPAN_DRIVE_PRICING_ORIGINALS as originals,JAPAN_DRIVE_PROTECTED_EXCEPTIONS,
 japanDriveBindingReady,isJapanDriveProfile,isGeorgiaRecommendationsFamilyProfile,japanDriveReceipt,verifyJapanDriveReviewedSource,
 projectJapanDriveCalculationIndex,buildJapanDriveGeorgiaRuntimeProof,japanDriveGeorgiaRuntimeProofPassed}
 from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isJapanSharedLinksProfile,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as sharedExact,
 JAPAN_SHARED_LINKS_CODE_PATHS} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,georgiaLocalPricingProofPassed,georgiaLocalReceipt,
 georgiaLocalRetainedServingPlan,georgiaLocalExactSourceProof,georgiaLocalProtectedExceptions}
 from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {JAPAN_DRIVE_FIXTURE_FLAGS as flags,JAPAN_DRIVE_SCREENSHOTS as names,JAPAN_DRIVE_CLASSIFICATION as classification,
 JAPAN_DRIVE_FIXTURE_CASES as fixtureCases,JAPAN_DRIVE_CASE_PROOFS as caseProofs,checkedJapanDrivePng,japanDriveFixtureProofPassed,readJapanDriveFixtures}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_SHARED_LINKS_FIXTURE_FLAGS as sharedFlags,JAPAN_SHARED_LINKS_SCREENSHOTS as sharedNames,
 JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS as multiFlags} from '../scripts/catalog-next/japan-shared-links-code-browser.mjs';
import {GEORGIA_UI_FIXTURE_FLAGS} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_FILTER_RUNTIME_TEST_NAMES} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {isGeorgiaRecommendationsProfile,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF as recommendationsExact,
 GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN as recommendationsRetained} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {readGeorgiaRecommendationsFixtures,GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS as recommendationFlags,GEORGIA_RECOMMENDATIONS_SCREENSHOTS as recommendationNames,
 GEORGIA_RECOMMENDATIONS_CASES as recommendationCases} from '../scripts/catalog-next/georgia-recommendations-browser.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),hash=raw=>createHash('sha256').update(raw).digest('hex');
const ready=japanDriveBindingReady(),bound={skip:!ready};
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,retainedRuntime:exact.retainedRuntime,
 runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS]};
const preservation=['formulasUnchanged','nonDriveCalculationBytesUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
 'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','acceptedEncyclopediaDataPreserved'];
const row=files.find(row=>row.path===calculation);
const pricing=()=>({runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,
 pricingRuntimeTree:retained.pricingRuntimeTree,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:'japan-drive-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,unchangedPricingFiles:originals,
  calculationProjection:{path:calculation,beforeSha256:row?.beforeSha256,afterSha256:row?.afterSha256,
   projectedSha256:beforeHash,exactEdits:3,field:'drive',scope:'japan_ajes_generic_fill_and_drive_provenance'},
  ...Object.fromEntries(preservation.map(key=>[key,true]))}});
const receipt=()=>({transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
 release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image});
// Synthetic parser inputs are unit fixtures, never acceptance evidence.
const fixture=()=>({version:1,kind:'japan-drive-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,passed:true,reportSha256:'a'.repeat(64),
 cases:6,externalRequests:0,viewports:[390,1280],classification:{...classification},caseObservations:caseProofs,checks:Object.fromEntries(flags.map(k=>[k,true])),
 screenshots:names.map((name,i)=>({name,sha256:'b'.repeat(64),bytes:32,width:[390,1280][i],height:1,pngDecoded:true}))});
const sharedFixture=()=>({version:1,kind:'japan-shared-links-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,passed:true,reportSha256:'c'.repeat(64),
 cases:10,externalRequests:0,viewports:[390,1280],themes:['light','dark'],checks:Object.fromEntries(sharedFlags.map(k=>[k,true])),
 screenshots:sharedNames.map(name=>({name,sha256:'b'.repeat(64),bytes:32})),multiChassisProof:{version:1,kind:'japan-multi-chassis-fixtures-v1',
  cases:4,selectedCodes:['RP6','RP7'],canonicalValue:'RP6|RP7',displayValue:'RP6, RP7',...Object.fromEntries(multiFlags.map(k=>[k,true])),
  labelMeasurements:8,minimumLabelContrast:5}});
const recommendationFixture=()=>({version:1,kind:'georgia-recommendations-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,passed:true,reportSha256:'a'.repeat(64),
 viewports:[390,1440],cases:recommendationCases.map(row=>({...row,passed:true})),externalRequests:0,providerAndFxRequests:0,
 ...Object.fromEntries(recommendationFlags.map(key=>[key,true])),screenshots:recommendationNames.map(name=>({name,sha256:'b'.repeat(64),bytes:32}))});
const tap=()=>['TAP version 13',...GEORGIA_FILTER_RUNTIME_TEST_NAMES.map((name,i)=>`ok ${i+1} - ${name}`),
 `1..${GEORGIA_FILTER_RUNTIME_TEST_NAMES.length}`,`# tests ${GEORGIA_FILTER_RUNTIME_TEST_NAMES.length}`,'# suites 0',
 `# pass ${GEORGIA_FILTER_RUNTIME_TEST_NAMES.length}`,'# fail 0','# cancelled 0','# skipped 0','# todo 0',''].join('\n');
const inheritedFixture=()=>({version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,passed:true,reportSha256:'d'.repeat(64),cases:6,
 ...Object.fromEntries(GEORGIA_UI_FIXTURE_FLAGS.map(k=>[k,true])),japanSharedLinksFixtures:sharedFixture(),japanDriveFixtures:fixture(),
 recommendationFixtures:recommendationFixture(),
 filterRuntimeProof:buildJapanDriveGeorgiaRuntimeProof({tap:tap(),plan}),budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true,
 screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'e'.repeat(64),bytes:32}))});
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
if v.get('constants'):out['constants']=dict(exact=m.JAPAN_DRIVE_EXACT_SOURCE_PROOF,files=m.JAPAN_DRIVE_REVIEWED_FILES,image=m.JAPAN_DRIVE_RETAINED_IMAGE,flags=list(m.JAPAN_DRIVE_FIXTURE_FLAGS),screenshots=m.JAPAN_DRIVE_SCREENSHOTS,ready=bool(m.japan_drive_binding_ready()))
for kind,rows in v.get('checks',{}).items():
 fn={'plan':m.japan_drive_plan,'source':m.georgia_local_source_passed,'pricing':m.japan_drive_pricing_passed,
  'receipt':m.japan_drive_receipt,'fixture':m.japan_drive_fixture_passed,'inherited':m.georgia_local_fixture_passed,
  'tap':m.japan_drive_georgia_runtime_passed}[kind]
 out[kind]=[bool(fn(*row)) for row in rows]
print(json.dumps(out))`;
function host(payload){const result=spawnSync('python3',['-I','-B','-c',python,ROOT+'scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);}
const js={plan:isJapanDriveProfile,source:georgiaLocalSourceProofPassed,pricing:georgiaLocalPricingProofPassed,
 receipt:japanDriveReceipt,fixture:japanDriveFixtureProofPassed,inherited:georgiaLocalFixtureProofPassed,tap:japanDriveGeorgiaRuntimeProofPassed};
function parity(kind,rows,expected){assert.deepEqual(rows.map(args=>js[kind](...args)),expected,'JS '+kind);
 assert.deepEqual(host({checks:{[kind]:rows}})[kind],expected,'Python '+kind);}

test('drive successor has its own exact binding and preserves both earlier shared-links and recommendations profiles',async()=>{
 assert.equal(isGeorgiaRecommendationsProfile(retained),true);assert.equal(exact.retainedRuntime,recommendationsExact.runtimeSha);
 assert.equal(isJapanSharedLinksProfile(recommendationsRetained),true);assert.equal(recommendationsExact.retainedRuntime,sharedExact.runtimeSha);
 assert.deepEqual(host({constants:true}).constants,{exact,files,image,flags:[...flags],screenshots:[...names],ready});
 assert.equal(isJapanDriveProfile(retained),false);assert.equal(isJapanSharedLinksProfile(plan),false);
 if(!ready){assert.equal(isJapanDriveProfile(plan),false);assert.equal(japanDriveReceipt(receipt()),false);
  assert.equal(isGeorgiaRecommendationsFamilyProfile(plan),false);assert.equal(japanDriveFixtureProofPassed(fixture(),plan),false);
  await assert.rejects(readJapanDriveFixtures({runtimeRoot:'/unavailable-pending-source',plan}),/japan_drive_browser_scope/);
  await assert.rejects(readGeorgiaRecommendationsFixtures({runtimeRoot:'/unavailable-pending-source',plan}),/georgia_recommendations_browser_scope/);
  return;}
 assert.equal(hash(JSON.stringify(files)),exact.manifestSha256);
 assert.equal(isGeorgiaLocalProfile(plan),true);assert.deepEqual(georgiaLocalRetainedServingPlan(plan),retained);
 assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);
 assert.deepEqual(georgiaLocalProtectedExceptions(plan),JAPAN_DRIVE_PROTECTED_EXCEPTIONS);
 assert.deepEqual(JAPAN_DRIVE_PROTECTED_EXCEPTIONS,files.map(row=>row.path).filter(name=>name.startsWith('apps/web/lib/encyclopedia/')));
 assert.equal(georgiaLocalReceipt(receipt()),true);
});

test('drive calculation projection restores every accepted byte except the three reviewed drive edits',async()=>{
 const raw=await fs.readFile(new URL('./fixtures/catalog-next-japan-drive-calculation-index.txt',import.meta.url));
 assert.equal(hash(raw),'ffbd985c8112ad1c56ab926af869d3a1daac774e60ff8c9e96912bb0029a81d9');
 const projected=projectJapanDriveCalculationIndex(raw);assert.equal(hash(projected),beforeHash);
 assert.equal(Buffer.byteLength(projected),23645);
 if(ready)assert.equal(hash(raw),row.afterSha256,'the pricing regression uses the actual reviewed native bytes');
 const text=raw.toString();
 for(const changed of [text.replace("field==='drive'?e.source.markets",'true?e.source.markets'),
  text.replace("field==='drive'&&offer.market==='japan'","field==='fuel'&&offer.market==='japan'"),
  text.replace("&&offer.sourceId==='ajes_japan_feed'",''),text.replace('const evidenceMarkets=', 'const evidenceMarketsX='),
  text+'\n// unrelated pricing edit\n',text.replace('const evidenceMarkets=', "const evidenceMarkets=new Set(['japan']);\nconst evidenceMarkets="),
  projected])assert.throws(()=>projectJapanDriveCalculationIndex(changed),/japan_drive_calculation_/);
});

test('bound drive source, pricing, receipts and all inherited proofs pass independently in JS and Python',bound,()=>{
 for(const [kind,args] of [['plan',[plan]],['source',[exact,plan]],['pricing',[pricing(),plan]],['receipt',[receipt()]],
  ['fixture',[fixture(),plan]],['inherited',[inheritedFixture(),plan]],['tap',[buildJapanDriveGeorgiaRuntimeProof({tap:tap(),plan}),plan]]])parity(kind,[args],[true]);
});

test('drive profile rejects another predecessor, borrowed manifests and broader protected pricing exceptions',bound,()=>{
 const bad=[{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'f'.repeat(64)},{runtimeFiles:[]},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeFiles:[...plan.runtimeFiles,'packages/engine/src/calculate.ts']},{countAcceptance:'unknown'},{acceptancePolicy:'unknown'}];
 parity('plan',bad.map(change=>[{...plan,...change}]),bad.map(()=>false));
 const sources=[sharedExact,recommendationsExact,{...exact,version:true},{...exact,files:true},{...exact,manifestSha256:'f'.repeat(64)},{...exact,extra:true}];
 parity('source',sources.map(value=>[value,plan]),sources.map(()=>false));
 const good=pricing(),p=good.georgiaLocalPricingProjection;
 const projections=[{version:true},{unchangedPricingFiles:{}},{acceptedPricingPathsUnchanged:true},{encyclopediaBytesPreserved:true},
  ...preservation.map(k=>({[k]:false})),...[{field:'fuel'},{exactEdits:2},{projectedSha256:'f'.repeat(64)},{scope:'all_markets'}]
   .map(change=>({calculationProjection:{...p.calculationProjection,...change}}))];
 parity('pricing',projections.map(change=>[{...good,georgiaLocalPricingProjection:{...p,...change}},plan]),projections.map(()=>false));
 for(const change of [{protectedPricingPathsUnchanged:true},{otherProtectedPricingPathsUnchanged:false},{pricingRuntimeSha:plan.runtimeSha},
  {retainedPricingToServingDiffSha256:'f'.repeat(64)}])parity('pricing',[[{...good,...change},plan]],[false]);
 const receipts=[{release:retained.runtimeSha},{retainedRuntimeSha:retained.retainedRuntime},{retainedImageId:'sha256:'+'f'.repeat(64)},
  {transition:'generation-update'},{countAcceptance:'unknown'}];parity('receipt',receipts.map(c=>[{...receipt(),...c}]),receipts.map(()=>false));
});

test('source verification cannot accept a merge, tree substitution, added path or changed diff',bound,async()=>{
 for(const failure of ['direct_parent','reviewed_tree','reviewed_files','reviewed_diff']){
  const git=async args=>args[0]==='rev-list'?plan.runtimeSha+' '+plan.retainedRuntime+(failure==='direct_parent'?' '+'f'.repeat(40):'')
   :args[0]==='rev-parse'?failure==='reviewed_tree'?'f'.repeat(40):plan.runtimeTree
   :args.includes('--name-only')?(failure==='reviewed_files'?[...plan.runtimeFiles,'apps/web/lib/data.ts']:plan.runtimeFiles).join('\0')+'\0'
   :Buffer.from('unreviewed diff');
  await assert.rejects(verifyJapanDriveReviewedSource({git,plan}),new RegExp('japan_drive_'+failure));
 }
});

test('missing ambiguity, manual-priority, no-chassis or inherited browser evidence cannot become success',bound,()=>{
 const good=fixture(),bad=[{...good,version:true},{...good,runtimeSha:retained.runtimeSha},{...good,runtimeTree:retained.runtimeTree},
  {...good,reviewedManifestSha256:sharedExact.manifestSha256},{...good,runtimeDirty:true},{...good,cases:5},{...good,cases:true},
  {...good,externalRequests:1},{...good,classification:{...classification,awd:5}},{...good,viewports:[390]},
  {...good,caseObservations:[]},{...good,caseObservations:good.caseObservations.map((r,i)=>i===0?{...r,idsSha256:'f'.repeat(64)}:r)},
  {...good,screenshots:good.screenshots.map((r,i)=>i===0?{...r,pngDecoded:false}:r)},
  {...good,screenshots:good.screenshots.slice(1)},...flags.map(k=>({...good,checks:{...good.checks,[k]:false}}))];
 parity('fixture',bad.map(value=>[value,plan]),bad.map(()=>false));
 const inherited=inheritedFixture(),missing=structuredClone(inherited);delete missing.japanSharedLinksFixtures;
 const missingEvidence=[[missing,plan],[{...inherited,japanDriveFixtures:undefined},plan],
  [{...inherited,recommendationFixtures:undefined},plan],
  [{...inherited,recommendationFixtures:{...recommendationFixture(),reviewedManifestSha256:recommendationsExact.manifestSha256}},plan],
  ...recommendationFlags.map(key=>[{...inherited,recommendationFixtures:{...recommendationFixture(),[key]:false}},plan]),
  ...bad.map(value=>[{...inherited,japanDriveFixtures:value},plan]),
  ...GEORGIA_UI_FIXTURE_FLAGS.map(k=>[{...inherited,[k]:false},plan]),
  [{...inherited,japanSharedLinksFixtures:{...sharedFixture(),checks:{...sharedFixture().checks,multiChassis:false}}},plan]];
 parity('inherited',missingEvidence,missingEvidence.map(()=>false));
 const proof=buildJapanDriveGeorgiaRuntimeProof({tap:tap(),plan});
 parity('tap',[[{...proof,runtimeSha:retained.runtimeSha},plan],[{...proof,skipped:1},plan],[{...proof,tests:12},plan]],Array(3).fill(false));
 assert.throws(()=>buildJapanDriveGeorgiaRuntimeProof({tap:tap().replace('# skipped 0','# skipped 1'),plan}),/runtime/);
});

function png(width){
 const crc=raw=>{let c=0xffffffff;for(const byte of raw){c^=byte;for(let i=0;i<8;i++)c=c&1?(c>>>1)^0xedb88320:c>>>1;}return(c^0xffffffff)>>>0;};
 const chunk=(type,raw)=>{const name=Buffer.from(type),result=Buffer.alloc(raw.length+12);result.writeUInt32BE(raw.length);name.copy(result,4);raw.copy(result,8);result.writeUInt32BE(crc(Buffer.concat([name,raw])),raw.length+8);return result;};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(1,4);ihdr[8]=8;ihdr[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc(1+width*4))),chunk('IEND',Buffer.alloc(0))]);
}
test('PNG admission decodes bounded screenshot bytes and rejects corruption instead of trusting a filename',()=>{
 const valid=png(390);assert.deepEqual(checkedJapanDrivePng(valid,390),{width:390,height:1,pngDecoded:true});
 assert.throws(()=>checkedJapanDrivePng(valid,1280),/png_header/);
 const corrupt=Buffer.from(valid);corrupt[corrupt.length-1]^=1;assert.throws(()=>checkedJapanDrivePng(corrupt,390),/png_crc/);
 assert.throws(()=>checkedJapanDrivePng(valid.subarray(0,valid.length-1),390),/png_chunk/);
 assert.throws(()=>checkedJapanDrivePng(Buffer.concat([valid,Buffer.from('trailing')]),390),/png_end/);
});
test('actual fixture reader binds six independent cases and PNG bytes, rejecting borrowed or weakened evidence',bound,async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-drive-reader-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,'artifacts/japan-drive');await fs.mkdir(directory,{recursive:true});
 const raw={version:1,kind:'japan-drive-browser-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  runtimeDirty:false,baselineRef:null,passed:true,externalRequests:0,viewports:[390,1280],classification:{...classification},
  checks:Object.fromEntries(flags.map(k=>[k,true])),cases:fixtureCases.map(c=>({...c,passed:true,...(c.name==='drive-switch-and-back'
   ?{combinedIds:['rp7','named','description','explicit','rp6','rp8','manual'],restoredIds:['rp7','named','description','explicit']}
   :{drive:'awd',ids:['rp7','named','description','explicit'],noChassis:true,city:'Владивосток'})})),screenshots:[]};
 for(const [i,name]of names.entries()){const bytes=png([390,1280][i]);await fs.writeFile(path.join(directory,name),bytes);
  raw.screenshots.push({path:'artifacts/japan-drive/'+name,sha256:hash(bytes),bytes:bytes.length});}
 const write=value=>fs.writeFile(path.join(directory,'report.json'),JSON.stringify(value));await write(raw);
 const proof=await readJapanDriveFixtures({runtimeRoot:root,plan});assert.equal(japanDriveFixtureProofPassed(proof,plan),true);
 const bad=[{...raw,cases:raw.cases.slice(1)},{...raw,cases:[raw.cases[0],...raw.cases.slice(0,5)]},
  {...raw,cases:raw.cases.map((c,i)=>i===0?{...c,ids:['rp7','named','description','unknown']}:c)},
  {...raw,cases:raw.cases.map(c=>c.name==='drive-switch-and-back'?{...c,combinedIds:[...c.combinedIds,'ambiguous']}:c)},
  {...raw,checks:{...raw.checks,sourcePriority:false}},{...raw,externalRequests:1},{...raw,runtimeDirty:true}];
 for(const value of bad){await write(value);await assert.rejects(readJapanDriveFixtures({runtimeRoot:root,plan}),/japan_drive_browser_report/);}
 await write(raw);await fs.appendFile(path.join(directory,names[0]),'changed');
 await assert.rejects(readJapanDriveFixtures({runtimeRoot:root,plan}),/japan_drive_browser_screenshot/);
});
