import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as grouped from '../scripts/catalog-next/japan-grouped-count-code-scope.mjs';
import {isEuropeLocalProfile} from '../scripts/catalog-next/europe-code-family.mjs';
import {projectJapanGroupedCountDailyRelease,projectEuropeModelSearchDailyRelease,EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256} from './helpers/europe-daily-release-projection.mjs';
import {plan as retained,pricingProof as retainedPricing} from './helpers/catalog-recovery-fixture.mjs';
import {CATALOG_RECOVERY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/catalog-recovery-code-scope.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url)),hash=value=>createHash('sha256').update(value).digest('hex');

// Synthetic validator input only. These digests are not source, build, host or
// supplier evidence and are never written to the production binding module.
function exampleBinding(){
 const reviewedFiles=grouped.JAPAN_GROUPED_COUNT_ALLOWED_PATHS.map(name=>({path:name,beforeMode:'100644',
  beforeSha256:hash('before:'+name),afterMode:'100644',afterSha256:hash('after:'+name)}));
 return {version:1,enabled:true,sourceProof:{version:1,kind:'japan-grouped-count-source-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:'a'.repeat(40),runtimeTree:'b'.repeat(40),runtimeDiffSha256:'c'.repeat(64),manifestSha256:hash(JSON.stringify(reviewedFiles)),files:reviewedFiles.length},
  reviewedFiles,retainedImage:'sha256:'+'d'.repeat(64),retainedAcceptanceReceiptSha256:'e'.repeat(64),countObservationReceiptSha256:'f'.repeat(64),
  pricingFiles:[...new Set([...retained.pricingToServingFiles,...reviewedFiles.map(row=>row.path)])].sort(),pricingDiffSha256:'1'.repeat(64)};
}
function examplePlan(binding){return {...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,binding.sourceProof[key]])),
 runtimeFiles:binding.reviewedFiles.map(row=>row.path),pricingToServingFiles:binding.pricingFiles,pricingToServingDiffSha256:binding.pricingDiffSha256};}
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
value=json.load(sys.stdin)
out={'ready':m.japan_grouped_count_binding_ready(),'binding':m.JAPAN_GROUPED_COUNT_BINDING,
 'rows':list(m.JAPAN_GROUPED_COUNT_ALLOWED_PATHS),'retained':m.JAPAN_GROUPED_COUNT_RETAINED}
out['checks']=[m.japan_grouped_count_binding_ready(v) for v in value.get('bindings',[])]
if 'binding' in value:m.JAPAN_GROUPED_COUNT_BINDING=value['binding']
out['profiles']=[m.europe_local_plan(v) for v in value.get('plans',[])]
out['prices']=[m.europe_local_pricing_passed(p,plan) for p,plan in value.get('prices',[])]
out['receipts']=[m.japan_grouped_count_receipt(v) for v in value.get('receipts',[])]
print(json.dumps(out))`;
function host(payload={}){
 const result=spawnSync('python3',['-I','-B','-c',python,ROOT+'scripts/catalog-next/release-host.py'],{encoding:'utf8',input:JSON.stringify(payload),timeout:20000});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}
async function scopeWithSyntheticBinding(binding){
 // Evaluate the unchanged reviewed module with one test-only imported constant;
 // real family dispatch continues to import the committed disabled binding.
 const injected='data:text/javascript;base64,'+Buffer.from(`export const JAPAN_GROUPED_COUNT_BINDING=${JSON.stringify(binding)};
 export const JAPAN_GROUPED_COUNT_RETAINED_RUNTIME=${JSON.stringify(retained.runtimeSha)};
 export const JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN=${JSON.stringify(retained)};`).toString('base64');
 let source=await fs.readFile(path.join(ROOT,'scripts/catalog-next/japan-grouped-count-code-scope.mjs'),'utf8');
 source=source.replaceAll("'./japan-grouped-count-binding.mjs'",JSON.stringify(injected));
 source=source.replace(/from '(\.\/[^']+)'/g,(_all,name)=>'from '+JSON.stringify(pathToFileURL(path.join(ROOT,'scripts/catalog-next',name)).href));
 return import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
}

test('dormant grouped release is closed in JS and independent Python while exact4f remains accepted',async()=>{
 assert.equal(grouped.japanGroupedCountBindingReady(),false);assert.equal(grouped.JAPAN_GROUPED_COUNT_RUNTIME,null);
 assert.equal(grouped.JAPAN_GROUPED_COUNT_BINDING.enabled,false);
 for(const key of ['sourceProof','retainedImage','retainedAcceptanceReceiptSha256','countObservationReceiptSha256'])assert.equal(grouped.JAPAN_GROUPED_COUNT_BINDING[key],null);
 assert.deepEqual(grouped.JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN,retained);assert.equal(isEuropeLocalProfile(retained),true);
 const mirrored=host();assert.equal(mirrored.ready,false);assert.deepEqual(mirrored.binding,grouped.JAPAN_GROUPED_COUNT_BINDING);
 assert.deepEqual(mirrored.rows,grouped.JAPAN_GROUPED_COUNT_ALLOWED_PATHS);assert.equal(mirrored.retained,retained.runtimeSha);
 let calls=0;
 await assert.rejects(grouped.verifyJapanGroupedCountReviewedSource({git:async()=>{calls++;throw Error('forbidden');},plan:examplePlan(exampleBinding())}),/reviewed_release/);
 assert.equal(calls,0);
});

test('binding requires both observed receipts, exact4f parent, reviewed client/tests and bounded unchanged-pricing scope',()=>{
 const good=exampleBinding();
 const change=fn=>{const value=structuredClone(good);fn(value);return value;};
 const bad=[change(v=>v.enabled=false),change(v=>v.retainedImage=null),change(v=>v.retainedAcceptanceReceiptSha256=null),
  change(v=>v.countObservationReceiptSha256='0'.repeat(64)),change(v=>v.sourceProof.retainedRuntime='5'.repeat(40)),
  change(v=>v.sourceProof.runtimeTree='0'.repeat(40)),change(v=>v.reviewedFiles[0].afterMode='120000'),
  change(v=>v.reviewedFiles[0].path='apps/web/lib/catalog/rates.ts'),change(v=>v.reviewedFiles.push(v.reviewedFiles[0])),
  change(v=>v.reviewedFiles=v.reviewedFiles.filter(row=>!row.path.endsWith('/ajes-client.ts'))),
  change(v=>v.reviewedFiles=v.reviewedFiles.filter(row=>!row.path.endsWith('/ajes-grouped-count-route.test.ts'))),
  change(v=>v.sourceProof.manifestSha256='0'.repeat(64)),change(v=>v.pricingFiles.pop()),change(v=>v.enabled=1),
  change(v=>v.extra='unsupported')];
 const values=[good,...bad],expected=[true,...bad.map(()=>false)];
 assert.deepEqual(values.map(grouped.checkedJapanGroupedCountBinding),expected);
 assert.deepEqual(host({bindings:values}).checks,expected);
});

test('enabled synthetic profile requires every exact native binding and preserves the full accepted4f pricing proof',async()=>{
 const binding=exampleBinding(),scope=await scopeWithSyntheticBinding(binding),plan=examplePlan(binding);
 const bad=[{retainedRuntime:retained.retainedRuntime},{runtimeSha:retained.runtimeSha},{runtimeTree:'0'.repeat(40)},
  {runtimeDiffSha256:'2'.repeat(64)},{runtimeFiles:plan.runtimeFiles.slice(1)},{countAcceptance:'japan-admitted-scalar'}].map(delta=>({...plan,...delta}));
 assert.deepEqual([plan,...bad].map(scope.isJapanGroupedCountProfile),[true,...bad.map(()=>false)]);
 assert.deepEqual(host({binding,plans:[plan,...bad]}).profiles,[true,...bad.map(()=>false)]);
 assert.equal(scope.japanGroupedCountSourceProofPassed(binding.sourceProof,plan),true);
 assert.equal(scope.japanGroupedCountSourceProofPassed(CATALOG_RECOVERY_EXACT_SOURCE_PROOF,plan),false);
 const prior=retainedPricing(),flags=['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];
 const proof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
  pricingToServingFiles:binding.pricingFiles,pricingToServingDiffSha256:binding.pricingDiffSha256,
  retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
  europeLocalPricingProjection:{version:1,kind:'japan-grouped-count-pricing-projection-v1',retainedRuntime:retained.runtimeSha,runtimeSha:plan.runtimeSha,
   reviewedManifestSha256:binding.sourceProof.manifestSha256,retainedSourceManifestSha256:CATALOG_RECOVERY_EXACT_SOURCE_PROOF.manifestSha256,
   retainedPricingProjection:prior.europeLocalPricingProjection,...Object.fromEntries(flags.map(key=>[key,true]))}};
 const altered=flags.map(key=>{const v=structuredClone(proof);v.europeLocalPricingProjection[key]=false;return v;});
 const nested=structuredClone(proof);nested.europeLocalPricingProjection.retainedPricingProjection.europePricingUnchanged=false;altered.push(nested);
 assert.deepEqual([proof,...altered].map(v=>scope.japanGroupedCountPricingProofPassed(v,plan)),[true,...altered.map(()=>false)]);
 assert.deepEqual(host({binding,prices:[proof,...altered].map(v=>[v,plan])}).prices,[true,...altered.map(()=>false)]);
 const receipt={release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,acceptancePolicy:plan.acceptancePolicy,
  retainedRuntimeSha:retained.runtimeSha,retainedImageId:binding.retainedImage};
 const receipts=[receipt,{...receipt,retainedRuntimeSha:retained.retainedRuntime},{...receipt,retainedImageId:'sha256:'+'0'.repeat(64)}];
 assert.deepEqual(receipts.map(scope.japanGroupedCountReceipt),[true,false,false]);
 assert.deepEqual(host({binding,receipts}).receipts,[true,false,false]);
});

test('new installer hooks reverse exactly before every frozen historical projection',async()=>{
 const source=await fs.readFile(path.join(ROOT,'scripts/catalog-next/daily-release.mjs'),'utf8');
 assert.equal(projectJapanGroupedCountDailyRelease(source).includes('isJapanGroupedCountProfile'),false);
 assert.equal(hash(projectEuropeModelSearchDailyRelease(source)),EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256);
 assert.throws(()=>projectJapanGroupedCountDailyRelease(source.replace('checkedJapanGroupedCountAcceptedPredecessor(prior.current)','checkedJapanGroupedCountAcceptedPredecessor(null)')),/exact reviewed bytes/);
});
