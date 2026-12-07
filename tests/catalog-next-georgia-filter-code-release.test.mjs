import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as exact,GEORGIA_FILTER_REVIEWED_FILES as files,
 GEORGIA_FILTER_RETAINED_IMAGE as image,GEORGIA_FILTER_RETAINED_SERVING_PLAN as retained,
 GEORGIA_FILTER_PRICING_ORIGINALS as originals,GEORGIA_FILTER_REQUIRED_PATHS,GEORGIA_FILTER_FIXTURE_FLAGS,
 GEORGIA_FILTER_RUNTIME_TEST_NAMES as names,georgiaFilterBindingReady,isGeorgiaFilterProfile,
 georgiaFilterReceipt,georgiaFilterSourceProofPassed,verifyGeorgiaFilterReviewedSource,
 georgiaFilterPricingProofPassed,buildGeorgiaFilterRuntimeProof,georgiaFilterRuntimeProofPassed,
 georgiaFilterFixtureProofPassed} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as c6,GEORGIA_UI_RETAINED_IMAGE as c5Image,
 GEORGIA_UI_FIXTURE_FLAGS,isGeorgiaUiProfile,georgiaUiReceipt} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:files.map(row=>row.path)};
const preserved=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
 'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
function pricing(){return {runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
 protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:'georgia-filter-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:originals,
  ...Object.fromEntries(preserved.map(key=>[key,true]))}};}
function tap(){return ['TAP version 13',...names.flatMap((name,index)=>[
 '# Subtest: '+name,`ok ${index+1} - ${name}`,'  ---','  duration_ms: 1','  type: test','  ...']),
 `1..${names.length}`,`# tests ${names.length}`,'# suites 0',`# pass ${names.length}`,
 '# fail 0','# cancelled 0','# skipped 0','# todo 0','# duration_ms 13',''].join('\n');}
function fixture(){return {runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 ...Object.fromEntries(GEORGIA_FILTER_FIXTURE_FLAGS.map(key=>[key,true])),
 filterRuntimeProof:buildGeorgiaFilterRuntimeProof({tap:tap(),plan})};}

test('C7 is a closed two-file filter successor of independently valid C6',()=>{
 assert.equal(georgiaFilterBindingReady(),true);assert.equal(isGeorgiaFilterProfile(plan),true);
 assert.equal(isGeorgiaUiProfile(retained),true);assert.equal(isGeorgiaUiProfile(plan),false);
 assert.equal(retained.runtimeSha,c6.runtimeSha);assert.equal(exact.retainedRuntime,c6.runtimeSha);
 assert.deepEqual(GEORGIA_FILTER_REQUIRED_PATHS,['apps/web/lib/catalog/georgia-local-reader.ts','tests/georgia-local-reader.test.ts']);
 assert.equal(exact.files,2);assert.equal(hash(JSON.stringify(files)),exact.manifestSha256);
 assert.equal(georgiaFilterSourceProofPassed(exact,plan),true);
 assert.equal(georgiaFilterSourceProofPassed(c6,plan),false);assert.equal(georgiaFilterSourceProofPassed(exact,retained),false);
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'d'.repeat(64)},{runtimeFiles:[]},{runtimeFiles:retained.runtimeFiles},
  {runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},{runtimeFiles:[...plan.runtimeFiles,'apps/web/components/catalog/CatalogFilters.tsx']},
  {acceptancePolicy:'unbound'},{countAcceptance:'unbound'}])assert.equal(isGeorgiaFilterProfile({...plan,...change}),false);
});

test('C7 reviewed-source verification rejects parent, tree, scope and diff substitutions before returning proof',async()=>{
 for(const failure of ['direct_parent','reviewed_tree','reviewed_files','reviewed_diff']){
  const git=async args=>{
   if(args[0]==='rev-list')return plan.runtimeSha+' '+plan.retainedRuntime+(failure==='direct_parent'?' '+'f'.repeat(40):'');
   if(args[0]==='rev-parse')return failure==='reviewed_tree'?'e'.repeat(40):plan.runtimeTree;
   if(args[0]==='diff'&&args.includes('--name-only'))return (failure==='reviewed_files'?[...plan.runtimeFiles,'apps/web/lib/data.ts']:plan.runtimeFiles).join('\0')+'\0';
   assert.equal(failure,'reviewed_diff');return Buffer.from('unreviewed source diff');
  };
  await assert.rejects(verifyGeorgiaFilterReviewedSource({git,plan}),new RegExp('georgia_filter_'+failure));
 }
});

test('C7 pricing proof keeps the C6 pricing ancestry and cannot reuse historical UI projection evidence',()=>{
 const proof=pricing();assert.equal(georgiaFilterPricingProofPassed(proof,plan),true);
 for(const change of [{pricingRuntimeSha:plan.runtimeSha},{pricingRuntimeTree:plan.runtimeTree},
  {protectedPricingPathsUnchanged:true},{otherProtectedPricingPathsUnchanged:false},
  {retainedPricingToServingDiffSha256:'e'.repeat(64)},{sharedPricingExportOnly:true}])
  assert.equal(georgiaFilterPricingProofPassed({...proof,...change},plan),false);
 for(const change of [...preserved.map(key=>({[key]:false})),{originalPricingFiles:{}},
  {retainedRuntime:retained.retainedRuntime},{kind:'georgia-ui-pricing-projection-v1'},{reviewedManifestSha256:c6.manifestSha256}])
  assert.equal(georgiaFilterPricingProofPassed({...proof,georgiaLocalPricingProjection:{...proof.georgiaLocalPricingProjection,...change}},plan),false);
});

test('C7 receipt requires the actual accepted C6 image while C6 still requires its C5 image',()=>{
 const common={transition:'code-update',codeScope:'catalog-georgia-local-v1',acceptancePolicy:'georgia-functional-observed-timing-v1'};
 const current={...common,release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image};
 const previous={...common,release:retained.runtimeSha,retainedRuntimeSha:retained.retainedRuntime,retainedImageId:c5Image};
 assert.equal(georgiaFilterReceipt(current),true);assert.equal(georgiaUiReceipt(previous),true);
 assert.equal(georgiaFilterReceipt(previous),false);assert.equal(georgiaUiReceipt(current),false);
 for(const change of [{retainedImageId:c5Image},{retainedRuntimeSha:retained.retainedRuntime},{release:'f'.repeat(40)},
  {transition:'data-update'},{countAcceptance:'unbound'},{acceptancePolicy:'unbound'}])assert.equal(georgiaFilterReceipt({...current,...change}),false);
});

test('C7 runtime proof is derived from all thirteen exact reader TAP results including the real budget regressions',()=>{
 assert.equal(names.length,13);assert.equal(new Set(names).size,13);
 assert(names.includes('Georgia actual filter budget URL selects the same saved city rows in page, APIs, counts and facets'));
 assert(names.includes('Georgia actual filter query names independently select the saved rows and preserve the existing power selection'));
 const raw=Buffer.from(tap()),proof=buildGeorgiaFilterRuntimeProof({tap:raw,plan});
 assert.equal(georgiaFilterRuntimeProofPassed(proof,plan),true);assert.equal(proof.reportSha256,hash(raw));
 assert.equal(proof.tests,13);assert.deepEqual(proof.testNames,names);
 assert.equal(proof.budgetAliasPageApiCountsPassed,true);assert.equal(proof.filterQueryMatrixPassed,true);
 const crlf=tap().replaceAll('\n','\r\n');assert.equal(buildGeorgiaFilterRuntimeProof({tap:crlf,plan}).reportSha256,hash(crlf));
 assert.throws(()=>buildGeorgiaFilterRuntimeProof({tap:raw,plan:retained}),/georgia_filter_runtime_test_profile/);
});

test('C7 rejects incomplete, failing, skipped, duplicated or borrowed TAP evidence',()=>{
 const valid=tap();
 const invalid=[valid.replace(`ok 6 - ${names[5]}\n`,''),valid.replace(names[5],names[4]).replace(names[5],names[4]),
  valid.replace(`ok 6 - ${names[5]}`,`ok 6 - ${names[5]} # SKIP unavailable`),valid.replace('ok 1 -','not ok 1 -'),
  valid.replace('# fail 0','# fail 1'),valid.replace('# cancelled 0','# cancelled 1'),valid.replace('# skipped 0','# skipped 1'),
  valid.replace('# todo 0','# todo 1'),valid.replace('# pass 13','# pass 12'),valid.replace('# tests 13','# tests 14'),
  valid.replace('# suites 0','# suites 1'),valid.replace('# cancelled 0\n',''),valid.replace('1..13','1..12'),
  valid+'1..13\n',valid+'# fail 0\n',valid.replace('TAP version 13\n',''),valid.split('1..13')[0],
  valid+'Bail out! interrupted\n',valid+'\0',Buffer.from([255,254]),'',null,{},'x'.repeat(1024*1024+1)];
 for(const value of invalid)assert.throws(()=>buildGeorgiaFilterRuntimeProof({tap:value,plan}),/georgia_filter_/);
});

test('C7 fixture acceptance requires every inherited UI flag and the closed C7 runtime proof',()=>{
 const value=fixture();assert.equal(georgiaFilterFixtureProofPassed(value,plan),true);
 assert.deepEqual(GEORGIA_FILTER_FIXTURE_FLAGS.slice(0,4),GEORGIA_UI_FIXTURE_FLAGS);
 for(const key of GEORGIA_FILTER_FIXTURE_FLAGS){
  const missing={...value};delete missing[key];assert.equal(georgiaFilterFixtureProofPassed(missing,plan),false);
  assert.equal(georgiaFilterFixtureProofPassed({...value,[key]:false},plan),false);
 }
 assert.equal(georgiaFilterFixtureProofPassed({...value,filterRuntimeProof:undefined},plan),false);
 assert.equal(georgiaFilterFixtureProofPassed(value,retained),false);
 for(const change of [{version:2},{kind:'georgia-local-fixtures-v1'},{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},
  {reviewedManifestSha256:c6.manifestSha256},{reportSha256:'invalid'},{tests:12},{passed:false},{failures:1},
  {cancelled:1},{skipped:1},{todo:1},{testNames:names.slice(1)},{budgetAliasPageApiCountsPassed:false},
  {filterQueryMatrixPassed:false},{unexpected:true}]){
  const proof={...value.filterRuntimeProof,...change};assert.equal(georgiaFilterRuntimeProofPassed(proof,plan),false);
  assert.equal(georgiaFilterFixtureProofPassed({...value,filterRuntimeProof:proof},plan),false);
 }
 for(const key of Object.keys(value.filterRuntimeProof)){
  const proof={...value.filterRuntimeProof};delete proof[key];assert.equal(georgiaFilterRuntimeProofPassed(proof,plan),false,key);
 }
});
