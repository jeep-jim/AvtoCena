import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as exact,GEORGIA_FILTER_REVIEWED_FILES as files,
 GEORGIA_FILTER_RETAINED_IMAGE as image,GEORGIA_FILTER_RETAINED_SERVING_PLAN as c6,
 GEORGIA_FILTER_PRICING_ORIGINALS as originals,GEORGIA_FILTER_FIXTURE_FLAGS as flags,
 GEORGIA_FILTER_RUNTIME_TEST_NAMES as names,buildGeorgiaFilterRuntimeProof} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as c6Exact,GEORGIA_UI_RETAINED_IMAGE as c6Image,
 GEORGIA_UI_RETAINED_SERVING_PLAN as c5,GEORGIA_UI_PRICING_ORIGINALS as c6Originals,
 GEORGIA_UI_FIXTURE_FLAGS as uiFlags} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF as c5Exact,GEORGIA_PRESENTATION_RETAINED_IMAGE as c5Image,
 GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN as c4,GEORGIA_PRESENTATION_PRICING_ORIGINALS as c5Originals} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_LOCAL_EXACT_SOURCE_PROOF as c4Exact,GEORGIA_LOCAL_RETAINED_IMAGE as c4Image,
 GEORGIA_LOCAL_PRICING_ORIGINALS as c4Originals,isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,
 georgiaLocalPricingProofPassed,georgiaLocalReceipt,georgiaLocalProtectedExceptions,
 georgiaLocalRetainedServingPlan,georgiaLocalExactSourceProof,georgiaLocalCodePaths} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,readGeorgiaLocalFixtures,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';

const root=fileURLToPath(new URL('..',import.meta.url)),hash=raw=>createHash('sha256').update(raw).digest('hex');
const plan={...c6,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:files.map(row=>row.path)};
const profiles=[
 {label:'C4',plan:c4,exact:c4Exact,image:c4Image,originals:c4Originals,kind:'georgia-local-pricing-projection-v1'},
 {label:'C5',plan:c5,exact:c5Exact,image:c5Image,originals:c5Originals,kind:'georgia-presentation-pricing-projection-v1'},
 {label:'C6',plan:c6,exact:c6Exact,image:c6Image,originals:c6Originals,kind:'georgia-ui-pricing-projection-v1'},
 {label:'C7',plan,exact,image,originals,kind:'georgia-filter-pricing-projection-v1'},
];
const current=profiles.at(-1),preserved=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
 'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
function pricing(profile=current){const p=profile.plan,retained=georgiaLocalRetainedServingPlan(p);return {
 runtimeSha:p.runtimeSha,runtimeTree:p.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
 protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:profile.kind,retainedRuntime:p.retainedRuntime,runtimeSha:p.runtimeSha,
  reviewedManifestSha256:profile.exact.manifestSha256,originalPricingFiles:profile.originals,...Object.fromEntries(preserved.map(key=>[key,true]))}};}
function receipt(profile=current){return {transition:'code-update',codeScope:'catalog-georgia-local-v1',
 acceptancePolicy:'georgia-functional-observed-timing-v1',release:profile.plan.runtimeSha,
 retainedRuntimeSha:profile.plan.retainedRuntime,retainedImageId:profile.image};}

// Parser fixtures exercise receipt/file binding. They are not evidence that the
// runtime or browser tests ran; native CI produces those reports independently.
function tap(){return ['TAP version 13',...names.map((name,index)=>`ok ${index+1} - ${name}`),
 `1..${names.length}`,`# tests ${names.length}`,'# suites 0',`# pass ${names.length}`,
 '# fail 0','# cancelled 0','# skipped 0','# todo 0','# duration_ms 13',''].join('\n');}
function fixture(profile=current){const p=profile.plan;return {
 version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:p.runtimeSha,runtimeTree:p.runtimeTree,
 reviewedManifestSha256:profile.exact.manifestSha256,passed:true,reportSha256:'a'.repeat(64),cases:6,
 screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'b'.repeat(64),bytes:32})),
 ...(['C6','C7'].includes(profile.label)?Object.fromEntries(uiFlags.map(key=>[key,true])):{}),
 ...(profile.label==='C7'?{filterRuntimeProof:buildGeorgiaFilterRuntimeProof({tap:tap(),plan:p}),
  budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true}:{})};}
function imageReceipt(profile=current){return {...profile.plan,protectedPathExceptions:georgiaLocalProtectedExceptions(profile.plan),
 georgiaLocalReviewedSource:profile.exact,georgiaLocalFixtures:fixture(profile),servingCompatibility:pricing(profile)};}

const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
if v.get('constants'):
 out['constants']=dict(exact=m.GEORGIA_FILTER_EXACT_SOURCE_PROOF,files=m.GEORGIA_FILTER_REVIEWED_FILES,
  originals=m.GEORGIA_FILTER_PRICING_ORIGINALS,image=m.GEORGIA_FILTER_RETAINED_IMAGE,
  retained=m.GEORGIA_FILTER_RETAINED,flags=list(m.GEORGIA_FILTER_FIXTURE_FLAGS),names=m.GEORGIA_FILTER_RUNTIME_TEST_NAMES)
for kind,rows in v.get('checks',{}).items():
 fn={'plan':m.georgia_local_plan,'source':m.georgia_local_source_passed,'pricing':m.georgia_local_pricing_passed,
  'receipt':m.georgia_receipt_identity,'fixture':m.georgia_local_fixture_passed,'image':m.georgia_local_image_passed}[kind]
 out[kind]=[bool(fn(*row)) for row in rows]
if 'profileImages' in v:out['profileImages']=[m.georgia_profile_retained_image(p) for p in v['profileImages']]
print(json.dumps(out))`;
function host(payload){const result=spawnSync('python3',['-I','-B','-c',python,root+'/scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);}
const js={plan:isGeorgiaLocalProfile,source:georgiaLocalSourceProofPassed,pricing:georgiaLocalPricingProofPassed,
 receipt:georgiaLocalReceipt,fixture:georgiaLocalFixtureProofPassed};
function parity(kind,rows,expected){assert.deepEqual(rows.map(row=>js[kind](...row)),expected,'JS '+kind);
 assert.deepEqual(host({checks:{[kind]:rows}})[kind],expected,'Python '+kind);}

test('C7 common JS and Python dispatch bind identical source, two reviewed files, pricing ancestry and accepted C6 image',()=>{
 const actual=host({constants:true,profileImages:profiles.map(p=>p.plan)});
 assert.deepEqual(actual.constants,{exact,files,originals,image,retained:c6.runtimeSha,flags:[...flags],names:[...names]});
 assert.deepEqual(actual.profileImages,profiles.map(p=>p.image));
 assert.equal(exact.runtimeSha,'4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e');
 assert.equal(exact.runtimeTree,'3c558ea3159ca98b44065974b231da5823186573');
 assert.equal(image,'sha256:008d83ce10722a9d23013de15f4ca66906078c83381f9459bf454278a1da8ab5');
 assert.deepEqual(georgiaLocalRetainedServingPlan(plan),c6);assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);
 assert.deepEqual(georgiaLocalCodePaths(plan),files.map(row=>row.path));assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);
 for(const profile of profiles)assert.equal(checkedCatalogCodeScope(profile.plan),'catalog-georgia-local-v1',profile.label);
 for(const kind of ['plan','source','pricing','receipt','fixture']){
  const rows=profiles.map(p=>kind==='plan'?[p.plan]:kind==='source'?[p.exact,p.plan]:kind==='pricing'?[pricing(p),p.plan]
   :kind==='receipt'?[receipt(p)]:[fixture(p),p.plan]);parity(kind,rows,profiles.map(()=>true));
 }
});

test('C7 JS and Python reject historical or shape-valid substituted source, runtime, pricing and predecessor evidence',()=>{
 const badPlans=[{runtimeSha:c6.runtimeSha},{runtimeTree:c6.runtimeTree},{retainedRuntime:c5.runtimeSha},
  {runtimeDiffSha256:'d'.repeat(64)},{runtimeFiles:c6.runtimeFiles},{runtimeFiles:[]},
  {runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},{runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/data.ts']},
  {acceptancePolicy:'unbound'},{countAcceptance:'unbound'}].map(change=>({...plan,...change}));
 parity('plan',badPlans.map(p=>[p]),badPlans.map(()=>false));
 const badSources=[c6Exact,{...exact,manifestSha256:'d'.repeat(64)},{...exact,runtimeDiffSha256:'e'.repeat(64)},
  {...exact,files:3},{...exact,files:true},{...exact,unreviewed:true}];
 parity('source',badSources.map(value=>[value,plan]),badSources.map(()=>false));
 const p=pricing(),badPricing=[pricing(profiles[2]),...[{pricingRuntimeSha:plan.runtimeSha},{pricingRuntimeTree:plan.runtimeTree},
  {protectedPricingPathsUnchanged:true},{otherProtectedPricingPathsUnchanged:false},
  {retainedPricingToServingDiffSha256:'e'.repeat(64)},{sharedPricingExportOnly:true}].map(change=>({...p,...change})),
  ...[{kind:'georgia-ui-pricing-projection-v1'},{retainedRuntime:c5.runtimeSha},{reviewedManifestSha256:c6Exact.manifestSha256},
   {originalPricingFiles:{...originals,'scripts/catalog-next/georgia-query-index.mjs':'f'.repeat(64)}},
   ...preserved.map(key=>({[key]:false}))].map(change=>({...p,georgiaLocalPricingProjection:{...p.georgiaLocalPricingProjection,...change}}))];
 parity('pricing',badPricing.map(value=>[value,plan]),badPricing.map(()=>false));
 const badReceipts=[{retainedImageId:c6Image},{retainedRuntimeSha:c5.runtimeSha},{release:'f'.repeat(40)},
  {transition:'data-update'},{acceptancePolicy:'unbound'},{countAcceptance:'unbound'}].map(change=>({...receipt(),...change}));
 parity('receipt',badReceipts.map(value=>[value]),badReceipts.map(()=>false));
});

test('C7 fixture acceptance requires the closed thirteen-test budget proof in both languages',()=>{
 const good=fixture(),bad=[];
 for(const key of flags){const missing=structuredClone(good);delete missing[key];bad.push(missing,{...good,[key]:false},{...good,[key]:'true'});}
 const absent=structuredClone(good);delete absent.filterRuntimeProof;bad.push(absent,{...good,filterRuntimeProof:null});
 bad.push({...fixture(profiles[2]),runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,
  budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true});
 const nested=[{runtimeSha:c6.runtimeSha},{runtimeTree:c6.runtimeTree},{reviewedManifestSha256:'d'.repeat(64)},
  {reportSha256:'g'.repeat(64)},{reportSha256:42},{kind:'georgia-ui-runtime-tests-v1'},{version:true},
  {tests:12},{tests:14},{tests:'13'},{passed:false},{failures:1},{cancelled:1},{skipped:1},{todo:1},{failures:false},
  {testNames:names.slice(1)},{testNames:[...names].reverse()},{testNames:names.map((name,i)=>i===5?names[4]:name)},
  {budgetAliasPageApiCountsPassed:false},{filterQueryMatrixPassed:false},{extra:true}];
 for(const change of nested)bad.push({...good,filterRuntimeProof:{...good.filterRuntimeProof,...change}});
 for(const key of Object.keys(good.filterRuntimeProof)){const missing=structuredClone(good);delete missing.filterRuntimeProof[key];bad.push(missing);}
 for(const change of [{runtimeSha:c6.runtimeSha},{reviewedManifestSha256:c6Exact.manifestSha256},{cases:5},
  {screenshots:good.screenshots.slice(1)}])bad.push({...good,...change});
 parity('fixture',[[good,plan],...bad.map(value=>[value,plan])],[true,...bad.map(()=>false)]);
});

test('Python C7 image admission requires source, pricing and the complete new fixture while historical images remain valid',()=>{
 const good=imageReceipt(),bad=[{...good,georgiaLocalReviewedSource:c6Exact},
  {...good,georgiaLocalFixtures:fixture(profiles[2])},{...good,servingCompatibility:pricing(profiles[2])},
  {...good,protectedPathExceptions:['apps/web/lib/catalog/georgia-local-reader.ts']},
  {...good,runtimeFiles:[...plan.runtimeFiles,'apps/web/components/catalog/CatalogFilters.tsx']}];
 const missing=structuredClone(good);delete missing.georgiaLocalFixtures.filterRuntimeProof;bad.push(missing);
 const rows=[...profiles.map(p=>[imageReceipt(p),p.plan]),...bad.map(value=>[value,plan])];
 const transport={...plan};delete transport.runtimeFiles;
 rows.push([good,transport],[good,{...transport,runtimeSha:c6.runtimeSha}]);
 assert.deepEqual(host({checks:{image:rows}}).image,[...profiles.map(()=>true),...bad.map(()=>false),true,false]);
});

const browserFlags=['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','minimumYearPassed','unknownPreserved',
 'identityPassed','generationPinnedPassed','backNavigationPassed','overflowPassed','ssrBuildPassed'];
async function artifacts(t,profile=current){const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-filter-proof-'));
 t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));const directory=path.join(runtimeRoot,'artifacts/georgia-local');
 await fs.mkdir(directory,{recursive:true});const p=profile.plan,report={version:1,kind:'georgia-local-reader-browser-v1',
  passed:true,mode:'controlled-runtime-fixture',runtimeSha:p.runtimeSha,runtimeTree:p.runtimeTree,viewports:[390,1440],
  cases:6,screenshots:4,externalRequests:0,providerAndFxRequests:0,...Object.fromEntries(browserFlags.map(key=>[key,true])),
  ...(['C6','C7'].includes(profile.label)?Object.fromEntries(uiFlags.map(key=>[key,true])):{})};
 const reportFile=path.join(directory,'report.json');await fs.writeFile(reportFile,JSON.stringify(report)+'\n');
 for(const name of GEORGIA_FIXTURE_SCREENSHOTS){const bytes=Buffer.alloc(32);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);bytes.write('IHDR',12,'ascii');
  bytes.writeUInt32BE(Number(name.split('-')[0]),16);bytes.writeUInt32BE(1,20);await fs.writeFile(path.join(directory,name),bytes);}
 return {runtimeRoot,directory,report,reportFile,tapFile:path.join(directory,'runtime-tests.tap')};}

test('C7 fixture reader hashes the actual TAP file and ignores self-asserted budget proof in the browser JSON',async t=>{
 const f=await artifacts(t),raw=Buffer.from(tap());
 Object.assign(f.report,{budgetAliasPageApiCountsPassed:false,filterQueryMatrixPassed:false,
  filterRuntimeProof:{...fixture().filterRuntimeProof,reportSha256:'f'.repeat(64)}});
 await fs.writeFile(f.reportFile,JSON.stringify(f.report)+'\n');await fs.writeFile(f.tapFile,raw);
 const proof=await readGeorgiaLocalFixtures({runtimeRoot:f.runtimeRoot,plan});
 assert.equal(proof.filterRuntimeProof.reportSha256,hash(raw));assert.equal(proof.filterRuntimeProof.tests,13);
 assert.deepEqual(proof.filterRuntimeProof.testNames,names);assert.equal(proof.budgetAliasPageApiCountsPassed,true);
 assert.equal(proof.filterQueryMatrixPassed,true);assert.equal(proof.reportSha256,hash(await fs.readFile(f.reportFile)));
 assert.equal(georgiaLocalFixtureProofPassed(proof,plan),true);
 assert.deepEqual(host({checks:{fixture:[[proof,plan]]}}).fixture,[true]);
 const changed=Buffer.from(tap().replace('# duration_ms 13','# duration_ms 14'));
 await fs.writeFile(f.tapFile,changed);const after=await readGeorgiaLocalFixtures({runtimeRoot:f.runtimeRoot,plan});
 assert.equal(after.filterRuntimeProof.reportSha256,hash(changed));assert.notDeepEqual(after,proof,
  'the image/release equality fence must see changed TAP bytes even when the passing test claims are unchanged');
});

test('C7 fixture reader refuses missing, linked, incomplete or failed TAP despite a successful six-case browser report',async t=>{
 const f=await artifacts(t);Object.assign(f.report,{budgetAliasPageApiCountsPassed:true,filterQueryMatrixPassed:true,
  filterRuntimeProof:fixture().filterRuntimeProof});await fs.writeFile(f.reportFile,JSON.stringify(f.report));
 await assert.rejects(readGeorgiaLocalFixtures({runtimeRoot:f.runtimeRoot,plan}),/ENOENT/);
 const invalid=['',tap().replace(`ok 6 - ${names[5]}\n`,''),tap().replace(`ok 6 - ${names[5]}`,`ok 6 - ${names[4]}`),
  tap().replace('# fail 0','# fail 1'),tap().replace('# cancelled 0','# cancelled 1'),tap().replace('# skipped 0','# skipped 1'),
  tap().replace('# todo 0','# todo 1'),tap().replace(`ok 6 - ${names[5]}`,`ok 6 - ${names[5]} # SKIP unavailable`),
  tap().replace('1..13','1..11'),tap().replace('# tests 13','# tests 11'),tap().replace('# pass 13','# pass 11')];
 for(const raw of invalid){await fs.writeFile(f.tapFile,raw);await assert.rejects(readGeorgiaLocalFixtures({runtimeRoot:f.runtimeRoot,plan}),/georgia_(?:filter|code_browser)_/);}
 const outside=path.join(f.runtimeRoot,'passing.tap');await fs.writeFile(outside,tap());await fs.unlink(f.tapFile);await fs.symlink(outside,f.tapFile);
 await assert.rejects(readGeorgiaLocalFixtures({runtimeRoot:f.runtimeRoot,plan}),/georgia_code_browser_file/);
});

test('historical C4 C5 and C6 browser files remain readable without the C7 TAP extension',async t=>{
 for(const profile of profiles.slice(0,3)){const f=await artifacts(t,profile),proof=await readGeorgiaLocalFixtures({runtimeRoot:f.runtimeRoot,plan:profile.plan});
  assert.equal(georgiaLocalFixtureProofPassed(proof,profile.plan),true,profile.label);
  assert.equal(Object.hasOwn(proof,'filterRuntimeProof'),false,profile.label);
  assert.deepEqual(host({checks:{fixture:[[proof,profile.plan]]}}).fixture,[true]);}
});
