import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_COUNT_REVIEWED_FILES as files,
 JAPAN_DRIVE_COUNT_CODE_PATHS as paths,JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN as retained,
 JAPAN_DRIVE_COUNT_RETAINED_IMAGE as image,JAPAN_DRIVE_COUNT_PRICING_ORIGINALS as originals,
 japanDriveCountBindingReady,isJapanDriveCountProfile,japanDriveCountReceipt,verifyJapanDriveCountReviewedSource,
 japanDriveCountPricingProofPassed} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as accepted,isJapanDriveProfile} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalExactSourceProof,georgiaLocalRetainedServingPlan,
 georgiaLocalProtectedExceptions,georgiaLocalPricingExceptions,georgiaLocalSourceProofPassed}
 from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {checkedJapanDriveSearch} from '../scripts/catalog-next/japan-drive-live.mjs';
import {JAPAN_DRIVE_CITY,JAPAN_DRIVE_LIVE_FLAGS,japanDriveCatalogUrl,japanDriveLiveAcceptancePassed}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';

const plan={...retained,retainedRuntime:exact.retainedRuntime,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...paths]};
const binding={runtimeSha:exact.runtimeSha,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),oracleSha256:'c'.repeat(64)};
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);kind=v['kind'];p=v['plan']
if kind=='constants':out={'exact':m.JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,'files':m.JAPAN_DRIVE_COUNT_REVIEWED_FILES,'image':m.JAPAN_DRIVE_COUNT_RETAINED_IMAGE,'ready':bool(m.japan_drive_count_binding_ready())}
elif kind=='plan':out=[bool(m.japan_drive_count_plan(row)) for row in v['rows']]
elif kind=='source':out=[bool(m.georgia_local_source_passed(row,p)) for row in v['rows']]
elif kind=='pricing':out=[bool(m.japan_drive_count_pricing_passed(row,p)) for row in v['rows']]
elif kind=='live':out=[bool(m.japan_drive_live_passed(row,p,v['oracle'])) for row in v['rows']]
print(json.dumps(out))`;
function host(kind,rows=[]){const result=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
 {encoding:'utf8',timeout:20000,input:JSON.stringify({kind,rows,plan:{...plan,...binding},oracle:binding.oracleSha256})});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);}

test('count and icon release binds exactly one sixteen-file child while preserving accepted drive and pricing identities',()=>{
 assert.equal(japanDriveCountBindingReady(),true);assert.equal(isJapanDriveCountProfile(plan),true);
 assert.equal(isGeorgiaLocalProfile(plan),true);assert.equal(isJapanDriveProfile(retained),true);
 assert.equal(isJapanDriveProfile(plan),false);assert.equal(isJapanDriveCountProfile(retained),false);
 assert.equal(exact.retainedRuntime,'8f04ee098658b4c0930f3c47e69a23040a8af462');
 assert.equal(accepted.runtimeSha,exact.retainedRuntime);assert.equal(accepted.runtimeTree,'113d4413d87795460f98605664c27cbcfd0233ef');
 assert.equal(exact.files,16);assert.equal(files.length,16);
 assert.equal(createHash('sha256').update(JSON.stringify(files)).digest('hex'),exact.manifestSha256);
 assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);assert.deepEqual(georgiaLocalRetainedServingPlan(plan),retained);
 assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);assert.deepEqual(georgiaLocalPricingExceptions(plan),[]);
 assert.equal(paths.some(path=>Object.hasOwn(originals,path)||path.startsWith('apps/web/lib/encyclopedia/')),false);
 assert.deepEqual(host('constants'),{exact,files,image,ready:true});
 const receipt={release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
  retainedRuntimeSha:retained.runtimeSha,retainedImageId:image};
 assert.equal(japanDriveCountReceipt(receipt),true);
 assert.equal(japanDriveCountReceipt({...receipt,retainedImageId:'sha256:'+'f'.repeat(64)}),false);
});

test('count successor rejects broader source paths, borrowed manifests and another predecessor before Git or host work',async()=>{
 const changed=[{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'f'.repeat(64)},{runtimeFiles:[]},{runtimeFiles:[...paths,paths[0]]},
  {runtimeFiles:[...paths,'packages/engine/src/calculate.ts']},{countAcceptance:'unknown'},{acceptancePolicy:'unknown'}];
 const plans=changed.map(change=>({...plan,...change}));
 assert.deepEqual(plans.map(isJapanDriveCountProfile),changed.map(()=>false));assert.deepEqual(host('plan',plans),changed.map(()=>false));
 for(const bad of plans)await assert.rejects(verifyJapanDriveCountReviewedSource({plan:bad,git:()=>{throw Error('Git must not run');}}),/reviewed_release/);
 const proofs=[exact,accepted,{...exact,files:14},{...exact,version:true},{...exact,manifestSha256:'f'.repeat(64)},{...exact,extra:true}];
 assert.deepEqual(proofs.map(proof=>georgiaLocalSourceProofPassed(proof,plan)),[true,false,false,false,false,false]);
 assert.deepEqual(host('source',proofs),[true,false,false,false,false,false]);
 for(const failure of ['direct_parent','reviewed_tree','reviewed_files','reviewed_diff']){
  const git=async args=>args[0]==='rev-list'?plan.runtimeSha+' '+plan.retainedRuntime+(failure==='direct_parent'?' '+'f'.repeat(40):'')
   :args[0]==='rev-parse'?failure==='reviewed_tree'?'f'.repeat(40):plan.runtimeTree
   :args.includes('--name-only')?(failure==='reviewed_files'?[...paths,'apps/web/lib/data.ts']:paths).join('\0')+'\0'
   :Buffer.from('unreviewed diff');
  await assert.rejects(verifyJapanDriveCountReviewedSource({git,plan}),new RegExp('japan_drive_count_'+failure));
 }
});

test('new pricing projection requires every accepted byte and keeps the original pricing runtime binding',()=>{
 const flags=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
 const projection={version:1,kind:'japan-drive-count-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:originals,...Object.fromEntries(flags.map(k=>[k,true]))};
 const good={runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,
  pricingRuntimeTree:retained.pricingRuntimeTree,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
  retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,georgiaLocalPricingProjection:projection};
 const bad=[...flags.map(k=>({...good,georgiaLocalPricingProjection:{...projection,[k]:false}})),
  {...good,georgiaLocalPricingProjection:{...projection,originalPricingFiles:{}}},
  {...good,retainedPricingToServingDiffSha256:'f'.repeat(64)},{...good,pricingRuntimeSha:retained.runtimeSha},
  {...good,protectedPricingPathsUnchanged:true},{...good,otherProtectedPricingPathsUnchanged:false}];
 const rows=[good,...bad],expected=[true,...bad.map(()=>false)];
 assert.deepEqual(rows.map(value=>japanDriveCountPricingProofPassed(value,plan)),expected);assert.deepEqual(host('pricing',rows),expected);
});

const search=()=>({ok:true,page:1,pageSize:24,items:[{id:'ajes-stats-1',market:'japan',drive:'awd'}],
 hasMore:true,nextCursor:'bound-cursor',total:null,countSummary:null,sourceScopeComplete:true});
test('only the bound successor accepts complete SQL source scope with unknown local-drive count',()=>{
 const good=search();assert.equal(checkedJapanDriveSearch(good,'awd',binding),good);
 for(const changes of [{total:600000},{total:24},{total:0},{countSummary:{total:600000,upperBound:true}},
  {countSummary:undefined},{sourceScopeComplete:false},{sourceScopeComplete:undefined}])
  assert.throws(()=>checkedJapanDriveSearch({...good,...changes},'awd',binding),/count_scope/);
 const old={...good,sourceScopeComplete:false,countSummary:{total:600000,upperBound:true}};
 assert.equal(checkedJapanDriveSearch(old,'awd',{runtimeSha:retained.runtimeSha}),old);
 assert.throws(()=>checkedJapanDriveSearch(good,'awd',{runtimeSha:retained.runtimeSha}),/count_scope/);
 assert.equal(checkedJapanDriveSearch({...good,page:2},'awd',{...binding,page:2}).page,2);
 assert.throws(()=>checkedJapanDriveSearch({...good,page:2},'awd',binding),/search/);
});

function live(){return {version:1,kind:'japan-drive-live-v1',release:plan.runtimeSha,nonce:binding.nonce,
 generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,city:JAPAN_DRIVE_CITY,
 viewports:[390,1280],passed:true,...Object.fromEntries(JAPAN_DRIVE_LIVE_FLAGS.map(k=>[k,true])),driveCountIconPassed:true,driveContinuationPassed:true,
 queries:['awd','fwd'].map((drive,i)=>({drive,url:japanDriveCatalogUrl(drive),passed:true,rows:24,idsSha256:['d','e'][i].repeat(64),
  total:null,countSummary:null,hasMore:true,sourceState:'local_drive_selection',sourceScopeComplete:true})),
 browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',rows:24,
  idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial',countLabel:'',sourceTotal:null,marketTotal:null,iconRows:24}))),
 continuation:{drive:'awd',width:1280,clicked:true,firstRows:24,rows:48,uniqueIds:48,firstIdsSha256:'d'.repeat(64),idsSha256:'f'.repeat(64),
  apiIdsSha256:'1'.repeat(64),retainedPrefix:true,apiPage:2,apiRows:24,nextPage:3,queryPreserved:true,cursorMatched:true,total:null,
  sourceScopeComplete:true,countLabel:'',sourceTotal:null,marketTotal:null,iconRows:48},
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:5,siteRequests:180,elapsedMs:12000,checkedAt:'2026-12-08T23:59:00.000Z'};}
test('successor live proof requires absent unrelated total, real icons and appended unique48 with preserved first24 in JS and Python',()=>{
 const good=live(),bad=[{...good,driveCountIconPassed:false},{...good,driveContinuationPassed:false},{...good,continuation:undefined},
  ...[{sourceState:'source_incomplete'},{sourceScopeComplete:false},{countSummary:{total:600000,upperBound:true}},{total:600000}]
   .map(change=>({...good,queries:good.queries.map((r,i)=>i===0?{...r,...change}:r)})),
  ...[{countLabel:'600 000'},{sourceTotal:'600000'},{marketTotal:'24'},{iconRows:23},{countStatus:'source'}]
   .map(change=>({...good,browserObservations:good.browserObservations.map((r,i)=>i===5?{...r,...change}:r)})),
  ...[{clicked:false},{drive:'fwd'},{firstRows:23},{rows:47},{uniqueIds:47},{retainedPrefix:false},{firstIdsSha256:'f'.repeat(64)},
   {apiPage:1},{apiRows:23},{nextPage:2},{queryPreserved:false},{cursorMatched:false},{total:48},{sourceScopeComplete:false},
   {countLabel:'48'},{sourceTotal:'600000'},{marketTotal:'48'},{iconRows:47}]
   .map(change=>({...good,continuation:{...good.continuation,...change}})),
  {...good,apiRequests:21},{...good,siteRequests:241},{...good,elapsedMs:180001}];
 const rows=[good,...bad],expected=[true,...bad.map(()=>false)];
 assert.deepEqual(rows.map(value=>japanDriveLiveAcceptancePassed(value,binding)),expected);assert.deepEqual(host('live',rows),expected);
});
