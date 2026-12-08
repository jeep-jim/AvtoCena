import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF as exact,GEORGIA_GALLERY_REVIEWED_FILES as files,
 GEORGIA_GALLERY_RETAINED_SERVING_PLAN as retained,GEORGIA_GALLERY_RETAINED_IMAGE as image,
 GEORGIA_GALLERY_CODE_PATHS,GEORGIA_GALLERY_PRICING_ORIGINALS as originals,
 georgiaGalleryBindingReady,isGeorgiaGalleryProfile,georgiaGalleryReceipt,verifyGeorgiaGalleryReviewedSource,
 buildGeorgiaGalleryGeorgiaRuntimeProof,georgiaGalleryGeorgiaRuntimeProofPassed,
 isJapanDriveFamilyProfile,isJapanSharedLinksFamilyProfile,isGeorgiaRecommendationsFamilyProfile}
 from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as driveExact,JAPAN_DRIVE_REVIEWED_FILES,isJapanDriveProfile}
 from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,georgiaLocalPricingProofPassed,georgiaLocalReceipt,
 georgiaLocalRetainedServingPlan,georgiaLocalExactSourceProof,georgiaLocalProtectedExceptions}
 from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GEORGIA_GALLERY_SOURCE_HASHES as sourceHashes,GEORGIA_GALLERY_SCREENSHOTS as names,
 GEORGIA_GALLERY_RUNTIME_TEST_NAMES as testNames,buildGeorgiaGalleryRuntimeProof,georgiaGalleryRuntimeProofPassed,
 georgiaGalleryFixtureProofPassed,readGeorgiaGalleryFixtures} from '../scripts/catalog-next/georgia-gallery-browser.mjs';
import {JAPAN_DRIVE_FIXTURE_FLAGS as driveFlags,JAPAN_DRIVE_SCREENSHOTS as driveNames,
 JAPAN_DRIVE_CLASSIFICATION as classification,JAPAN_DRIVE_CASE_PROOFS as driveCases}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_SHARED_LINKS_FIXTURE_FLAGS as sharedFlags,JAPAN_SHARED_LINKS_SCREENSHOTS as sharedNames,
 JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS as multiFlags} from '../scripts/catalog-next/japan-shared-links-code-browser.mjs';
import {GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS as recommendationFlags,GEORGIA_RECOMMENDATIONS_SCREENSHOTS as recommendationNames,
 GEORGIA_RECOMMENDATIONS_CASES as recommendationCases} from '../scripts/catalog-next/georgia-recommendations-browser.mjs';
import {GEORGIA_UI_FIXTURE_FLAGS} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_FILTER_RUNTIME_TEST_NAMES} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),hash=raw=>createHash('sha256').update(raw).digest('hex');
const ready=georgiaGalleryBindingReady(),bound={skip:!ready};
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,retainedRuntime:exact.retainedRuntime,
 runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...GEORGIA_GALLERY_CODE_PATHS]};
const preservation=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
 'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
const pricing=()=>({runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,
 pricingRuntimeTree:retained.pricingRuntimeTree,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:'georgia-gallery-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:originals,
  ...Object.fromEntries(preservation.map(key=>[key,true]))}});
const receipt=()=>({transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
 release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image});
const tap=names=>['TAP version 13',...names.map((name,i)=>`ok ${i+1} - ${name}`),`1..${names.length}`,
 `# tests ${names.length}`,'# suites 0',`# pass ${names.length}`,'# fail 0','# cancelled 0','# skipped 0','# todo 0',''].join('\n');
const row=width=>({width,passed:true,photos:37,updatedPhotos:41,openedPhotos:[31,37,41],modalTiles:37,
 nextAndPreviousWrap:true,cityAndCutPreserved:true,backForward:true,warmReload:true,otherMarketPhotos:30,
 pageErrors:0,externalRequests:0,apiRequests:0,httpFailures:0,requestCount:64,imageRequests:41});
const base=kind=>({version:1,kind,mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 reviewedManifestSha256:exact.manifestSha256,runtimeDirty:false,passed:true,reportSha256:'a'.repeat(64)});
// Synthetic inputs exercise the admission predicates; they are never release evidence.
const fixture=()=>({...base('georgia-gallery-fixtures-v1'),viewports:[390,1440],sourceHashes,
 runtimeProof:buildGeorgiaGalleryRuntimeProof({tap:tap(testNames),plan}),cases:[row(390),row(1440)],
 screenshots:names.map((name,i)=>({name,width:[390,390,1440,1440][i],sha256:'b'.repeat(64),bytes:32}))});
const driveFixture=()=>({...base('japan-drive-fixtures-v1'),cases:6,externalRequests:0,viewports:[390,1280],classification,
 caseObservations:driveCases,checks:Object.fromEntries(driveFlags.map(k=>[k,true])),
 screenshots:driveNames.map((name,i)=>({name,sha256:'b'.repeat(64),bytes:32,width:[390,1280][i],height:1,pngDecoded:true}))});
const sharedFixture=()=>({...base('japan-shared-links-fixtures-v1'),cases:10,externalRequests:0,viewports:[390,1280],themes:['light','dark'],
 checks:Object.fromEntries(sharedFlags.map(k=>[k,true])),screenshots:sharedNames.map(name=>({name,sha256:'b'.repeat(64),bytes:32})),
 multiChassisProof:{version:1,kind:'japan-multi-chassis-fixtures-v1',cases:4,selectedCodes:['RP6','RP7'],canonicalValue:'RP6|RP7',
 displayValue:'RP6, RP7',...Object.fromEntries(multiFlags.map(k=>[k,true])),labelMeasurements:8,minimumLabelContrast:5}});
const recommendationsFixture=()=>({...base('georgia-recommendations-fixtures-v1'),viewports:[390,1440],
 cases:recommendationCases.map(row=>({...row,passed:true})),externalRequests:0,providerAndFxRequests:0,
 ...Object.fromEntries(recommendationFlags.map(key=>[key,true])),screenshots:recommendationNames.map(name=>({name,sha256:'b'.repeat(64),bytes:32}))});
const inheritedFixture=()=>({...base('georgia-local-fixtures-v1'),cases:6,...Object.fromEntries(GEORGIA_UI_FIXTURE_FLAGS.map(k=>[k,true])),
 japanSharedLinksFixtures:sharedFixture(),japanDriveFixtures:driveFixture(),recommendationFixtures:recommendationsFixture(),galleryFixtures:fixture(),
 filterRuntimeProof:buildGeorgiaGalleryGeorgiaRuntimeProof({tap:tap(GEORGIA_FILTER_RUNTIME_TEST_NAMES),plan}),
 budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true,
 screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'e'.repeat(64),bytes:32}))});
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
if v.get('constants'):out['constants']=dict(exact=m.GEORGIA_GALLERY_EXACT_SOURCE_PROOF,files=m.GEORGIA_GALLERY_REVIEWED_FILES,image=m.GEORGIA_GALLERY_RETAINED_IMAGE,sourceHashes=m.GEORGIA_GALLERY_SOURCE_HASHES,screenshots=m.GEORGIA_GALLERY_SCREENSHOTS,ready=bool(m.georgia_gallery_binding_ready()))
for kind,rows in v.get('checks',{}).items():
 fn={'plan':m.georgia_gallery_plan,'source':m.georgia_local_source_passed,'pricing':m.georgia_gallery_pricing_passed,
  'receipt':m.georgia_gallery_receipt,'fixture':m.georgia_gallery_fixture_passed,'inherited':m.georgia_local_fixture_passed,
  'tap':m.georgia_gallery_georgia_runtime_passed,'galleryTap':m.georgia_gallery_runtime_passed}[kind]
 out[kind]=[bool(fn(*row)) for row in rows]
print(json.dumps(out))`;
function host(payload){const result=spawnSync('python3',['-I','-B','-c',python,ROOT+'scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);}
const js={plan:isGeorgiaGalleryProfile,source:georgiaLocalSourceProofPassed,pricing:georgiaLocalPricingProofPassed,receipt:georgiaGalleryReceipt,
 fixture:georgiaGalleryFixtureProofPassed,inherited:georgiaLocalFixtureProofPassed,tap:georgiaGalleryGeorgiaRuntimeProofPassed,galleryTap:georgiaGalleryRuntimeProofPassed};
function parity(kind,rows,expected){assert.deepEqual(rows.map(args=>Boolean(js[kind](...args))),expected,'JS '+kind);
 assert.deepEqual(host({checks:{[kind]:rows}})[kind],expected,'Python '+kind);}

test('gallery is an exact seven-file child of the drive release with unchanged inherited definitions',async()=>{
 assert.equal(isJapanDriveProfile(retained),true);assert.equal(exact.retainedRuntime,driveExact.runtimeSha);
 assert.deepEqual(host({constants:true}).constants,{exact,files,image,sourceHashes,screenshots:[...names],ready});
 assert.equal(hash(JSON.stringify(files)),exact.manifestSha256);assert.equal(files.length,7);
 assert.equal(JAPAN_DRIVE_REVIEWED_FILES.some(row=>GEORGIA_GALLERY_CODE_PATHS.includes(row.path)),false);
 assert.equal(isGeorgiaGalleryProfile(retained),false);assert.equal(isJapanDriveProfile(plan),false);
 if(!ready){assert.equal(isGeorgiaGalleryProfile(plan),false);assert.equal(georgiaGalleryReceipt(receipt()),false);
  await assert.rejects(readGeorgiaGalleryFixtures({runtimeRoot:'/unavailable-pending-source',plan}),/georgia_gallery_browser_scope/);return;}
 for(const predicate of [isGeorgiaLocalProfile,isJapanDriveFamilyProfile,isJapanSharedLinksFamilyProfile,isGeorgiaRecommendationsFamilyProfile])assert.equal(predicate(plan),true);
 assert.deepEqual(georgiaLocalRetainedServingPlan(plan),retained);assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);
 assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);assert.equal(georgiaLocalReceipt(receipt()),true);
});

test('gallery source, prices, receipt and every inherited proof pass independently in JS and Python',bound,()=>{
 for(const [kind,args]of [['plan',[plan]],['source',[exact,plan]],['pricing',[pricing(),plan]],['receipt',[receipt()]],
  ['fixture',[fixture(),plan]],['inherited',[inheritedFixture(),plan]],
  ['tap',[buildGeorgiaGalleryGeorgiaRuntimeProof({tap:tap(GEORGIA_FILTER_RUNTIME_TEST_NAMES),plan}),plan]],
  ['galleryTap',[buildGeorgiaGalleryRuntimeProof({tap:tap(testNames),plan}),plan]]])parity(kind,[args],[true]);
});

test('gallery cannot borrow the earlier branch, retained image, source manifest or pricing authority',bound,()=>{
 const badPlans=[{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'f'.repeat(64)},{runtimeFiles:[]},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeFiles:[...plan.runtimeFiles,'packages/engine/src/calculate.ts']},{countAcceptance:'unknown'},{acceptancePolicy:'unknown'}];
 parity('plan',badPlans.map(change=>[{...plan,...change}]),badPlans.map(()=>false));
 const badSources=[driveExact,{...exact,version:true},{...exact,files:true},{...exact,manifestSha256:'f'.repeat(64)},{...exact,extra:true}];
 parity('source',badSources.map(value=>[value,plan]),badSources.map(()=>false));
 const good=pricing(),projection=good.georgiaLocalPricingProjection;
 const badProjections=[{version:true},{originalPricingFiles:{}},{reviewedManifestSha256:driveExact.manifestSha256},
  ...preservation.map(key=>({[key]:false}))];
 parity('pricing',badProjections.map(change=>[{...good,georgiaLocalPricingProjection:{...projection,...change}},plan]),badProjections.map(()=>false));
 const badPricing=[{protectedPricingPathsUnchanged:true},{otherProtectedPricingPathsUnchanged:false},{pricingRuntimeSha:plan.runtimeSha},
  {retainedPricingToServingDiffSha256:'f'.repeat(64)},{sharedPricingExportOnly:true}];
 parity('pricing',badPricing.map(change=>[{...good,...change},plan]),badPricing.map(()=>false));
 const badReceipts=[{release:retained.runtimeSha},{retainedRuntimeSha:retained.retainedRuntime},{retainedImageId:'sha256:'+'f'.repeat(64)},
  {transition:'generation-update'},{countAcceptance:'unknown'}];
 parity('receipt',badReceipts.map(change=>[{...receipt(),...change}]),badReceipts.map(()=>false));
});

test('gallery source verification rejects a merge, substituted tree, additional file or changed diff before reading inherited bytes',bound,async()=>{
 for(const failure of ['direct_parent','reviewed_tree','reviewed_files','reviewed_diff']){
  const git=async args=>args[0]==='rev-list'?plan.runtimeSha+' '+plan.retainedRuntime+(failure==='direct_parent'?' '+'f'.repeat(40):'')
   :args[0]==='rev-parse'?failure==='reviewed_tree'?'f'.repeat(40):plan.runtimeTree
   :args.includes('--name-only')?(failure==='reviewed_files'?[...plan.runtimeFiles,'apps/web/lib/data.ts']:plan.runtimeFiles).join('\0')+'\0'
   :Buffer.from('unreviewed diff');
  await assert.rejects(verifyGeorgiaGalleryReviewedSource({git,plan}),new RegExp('georgia_gallery_'+failure));
 }
});

test('full gallery proof rejects truncation, missing navigation, external requests and incomplete inherited evidence',bound,()=>{
 const good=fixture(),bad=[{...good,version:true},{...good,runtimeSha:retained.runtimeSha},{...good,runtimeTree:retained.runtimeTree},
  {...good,reviewedManifestSha256:driveExact.manifestSha256},{...good,runtimeDirty:true},{...good,viewports:[390]},
  {...good,sourceHashes:{}},{...good,runtimeProof:undefined},{...good,cases:good.cases.slice(1)},
  {...good,screenshots:good.screenshots.slice(1)},...['photos','updatedPhotos','modalTiles','otherMarketPhotos','requestCount','imageRequests']
   .map(key=>({...good,cases:good.cases.map((r,i)=>i===0?{...r,[key]:0}:r)})),
  ...['nextAndPreviousWrap','cityAndCutPreserved','backForward','warmReload'].map(key=>({...good,cases:good.cases.map((r,i)=>i===0?{...r,[key]:false}:r)})),
  ...['pageErrors','externalRequests','apiRequests','httpFailures'].map(key=>({...good,cases:good.cases.map((r,i)=>i===0?{...r,[key]:1}:r)})),
  {...good,cases:good.cases.map((r,i)=>i===0?{...r,openedPhotos:[31,37]}:r)}];
 parity('fixture',bad.map(value=>[value,plan]),bad.map(()=>false));
 const inherited=inheritedFixture(),badInherited=['galleryFixtures','japanDriveFixtures','japanSharedLinksFixtures','recommendationFixtures','filterRuntimeProof']
  .map(key=>[{...inherited,[key]:undefined},plan]);
 badInherited.push(...bad.map(value=>[{...inherited,galleryFixtures:value},plan]),
  ...GEORGIA_UI_FIXTURE_FLAGS.map(key=>[{...inherited,[key]:false},plan]),
  [{...inherited,japanDriveFixtures:{...driveFixture(),reviewedManifestSha256:driveExact.manifestSha256}},plan],
  [{...inherited,japanDriveFixtures:{...driveFixture(),checks:{...driveFixture().checks,manualPriority:false}}},plan],
  [{...inherited,japanSharedLinksFixtures:{...sharedFixture(),checks:{...sharedFixture().checks,multiChassis:false}}},plan],
  ...recommendationFlags.map(key=>[{...inherited,recommendationFixtures:{...recommendationsFixture(),[key]:false}},plan]));
 parity('inherited',badInherited,badInherited.map(()=>false));
 for(const [kind,names,build]of [['galleryTap',testNames,buildGeorgiaGalleryRuntimeProof],['tap',GEORGIA_FILTER_RUNTIME_TEST_NAMES,buildGeorgiaGalleryGeorgiaRuntimeProof]]){
  const proof=build({tap:tap(names),plan});
  parity(kind,[[{...proof,runtimeSha:retained.runtimeSha},plan],[{...proof,skipped:1},plan],[{...proof,tests:true},plan]],[false,false,false]);
  for(const text of [tap(names).replace('# skipped 0','# skipped 1'),tap(names).replace('ok 1 -','not ok 1 -'),tap(names).replace(names[0],'borrowed test')])
   assert.throws(()=>build({tap:text,plan}),/runtime/);
 }
});

function png(width){
 const crc=raw=>{let c=0xffffffff;for(const byte of raw){c^=byte;for(let i=0;i<8;i++)c=c&1?(c>>>1)^0xedb88320:c>>>1;}return(c^0xffffffff)>>>0;};
 const chunk=(type,raw)=>{const name=Buffer.from(type),result=Buffer.alloc(raw.length+12);result.writeUInt32BE(raw.length);name.copy(result,4);raw.copy(result,8);result.writeUInt32BE(crc(Buffer.concat([name,raw])),raw.length+8);return result;};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(1,4);ihdr[8]=8;ihdr[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc(1+width*4))),chunk('IEND',Buffer.alloc(0))]);
}
test('gallery reader binds actual report, TAP and all four decoded PNG bytes to the reviewed runtime',bound,async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-reader-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,'artifacts/georgia-full-gallery');await fs.mkdir(directory,{recursive:true});
 const raw={version:1,kind:'georgia-full-gallery-controlled-browser-v1',fixture:true,passed:true,
  runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,runtimeDirty:false,sourceHashes,
  cases:[390,1440].map(width=>({...row(width),screenshots:['gallery','modal'].map(kind=>({file:kind+'-'+width+'.png',sha256:hash(png(width))}))}))};
 const write=report=>fs.writeFile(path.join(directory,'results.json'),JSON.stringify(report));
 for(const name of names)await fs.writeFile(path.join(directory,name),png(Number(name.match(/(390|1440)\.png$/)[1])));
 await fs.writeFile(path.join(directory,'runtime-tests.tap'),tap(testNames));await write(raw);
 const proof=await readGeorgiaGalleryFixtures({runtimeRoot:root,plan});assert.equal(georgiaGalleryFixtureProofPassed(proof,plan),true);
 assert.equal(proof.reportSha256,hash(JSON.stringify(raw)));assert.deepEqual(proof.cases,[row(390),row(1440)]);
 for(const change of [{runtimeSha:retained.runtimeSha},{runtimeDirty:true},{sourceHashes:{}},{cases:raw.cases.slice(1)},
  {cases:raw.cases.map((r,i)=>i===0?{...r,photos:30}:r)}]){
  await write({...raw,...change});await assert.rejects(readGeorgiaGalleryFixtures({runtimeRoot:root,plan}),/report/);
 }
 const corrupt=Buffer.from(png(390));corrupt[corrupt.length-1]^=1;
 await write({...raw,cases:raw.cases.map((r,i)=>i===0?{...r,screenshots:r.screenshots.map((s,j)=>j===0?{...s,sha256:hash(corrupt)}:s)}:r)});
 await fs.writeFile(path.join(directory,names[0]),corrupt);
 await assert.rejects(readGeorgiaGalleryFixtures({runtimeRoot:root,plan}),/png_crc/);
 await fs.writeFile(path.join(directory,names[0]),png(390));await write(raw);
 await fs.writeFile(path.join(directory,'runtime-tests.tap'),tap(testNames).replace('# skipped 0','# skipped 1'));
 await assert.rejects(readGeorgiaGalleryFixtures({runtimeRoot:root,plan}),/runtime_tap_summary/);
});
