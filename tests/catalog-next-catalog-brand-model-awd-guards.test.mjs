import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as child from '../scripts/catalog-next/catalog-brand-model-awd-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {exact as parentExact,promote as parentPromote,pricingProof} from './helpers/catalog-brand-model-fixture.mjs';
import {nativeMetadata,driveLive,sharedLive,evidence} from './helpers/japan-drive-page-fill-europe-fixture.mjs';
import {japanDrivePageFillEuropeFixtureProofPassed,japanDrivePageFillEuropeLiveEvidencePassed} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {japanDriveScalarCountLiveRuntime} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {europeLocalFixtureProofPassed} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';

const exact=child.CATALOG_AWD_EXACT_SOURCE_PROOF,retained=child.CATALOG_AWD_RETAINED_SERVING_PLAN;
const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:child.CATALOG_AWD_CODE_PATHS,pricingToServingDiffSha256:child.CATALOG_AWD_PRICING_DIFF,pricingToServingFiles:child.CATALOG_AWD_PRICING_FILES};
const replacements=new Map(['runtimeSha','runtimeTree','manifestSha256'].map(key=>[parentExact[key],exact[key]]));
function fixture(v){
 const change=value=>typeof value==='string'?replacements.get(value)??value:Array.isArray(value)?value.map(change):
  value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,x])=>[k,change(x)])):value;
 return change(parentPromote(v));
}

test('saved preview release requires the exact accepted image, scoped source, inherited freight exception and both Japan and Europe proofs',()=>{
 assert.ok(child.catalogAwdReleaseBindingReady()&&child.isCatalogAwdProfile(plan)&&family.isEuropeLocalProfile(plan));
 assert.deepEqual(family.europeLocalRetainedServingPlan(plan),retained);
 assert.deepEqual(family.europeLocalPricingExceptions(plan),[]);
 assert.deepEqual(family.europeLocalExactSourceProof(plan),exact);
 const current={runtimeSha:retained.runtimeSha,imageId:child.CATALOG_AWD_RETAINED_IMAGE,
  pricingRuntimeSha:retained.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(child.checkedCatalogAwdAcceptedPredecessor(current),current);
 assert.throws(()=>child.checkedCatalogAwdAcceptedPredecessor({...current,imageId:'sha256:'+'0'.repeat(64)}));
 assert.equal(family.europeLocalSourceProofPassed(parentExact,plan),false);
 assert.equal(family.isEuropeLocalProfile({...plan,runtimeFiles:plan.runtimeFiles.slice(1)}),false);
 const previous=pricingProof(),p=previous.europeLocalPricingProjection;
 const pricing={...previous,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
  pricingToServingDiffSha256:plan.pricingToServingDiffSha256,pricingToServingFiles:plan.pricingToServingFiles,
  europeLocalPricingProjection:{version:1,kind:'catalog-saved-previews-awd-pricing-v1',retainedRuntime:retained.runtimeSha,
   runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,retainedSourceManifestSha256:parentExact.manifestSha256,
   retainedPricingProjection:p,originalPricingFiles:child.CATALOG_AWD_PRICING_ORIGINALS,acceptedPricingProjectionPreserved:true,
   acceptedPricingPathsUnchanged:true,formulasUnchanged:true,chinaPricingUnchanged:true,koreaPricingUnchanged:true,uaePricingUnchanged:true,
   greenPricingUnchanged:true,georgiaPricingUnchanged:true,europePricingUnchanged:true,encyclopediaBytesPreserved:true}};
 assert.ok(servingPricingCompatibilityPassed(pricing,plan));
 const badPrice=structuredClone(pricing);
 delete badPrice.europeLocalPricingProjection.retainedPricingProjection.uaeFreight;
 assert.equal(servingPricingCompatibilityPassed(badPrice,plan),false);
 const japan=fixture(nativeMetadata.fixtures.japan),europe=fixture(nativeMetadata.fixtures.europe);
 assert.ok(japanDrivePageFillEuropeFixtureProofPassed(japan,plan));
 assert.ok(europeLocalFixtureProofPassed(europe,plan));
 const drive=fixture(driveLive()),shared=fixture(sharedLive());
 const binding={runtimeSha:plan.runtimeSha,nonce:drive.nonce,generationManifestSha256:drive.generationManifestSha256,oracleSha256:drive.oracleSha256};
 assert.equal(japanDriveScalarCountLiveRuntime(plan.runtimeSha),false);
 assert.ok(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,drive),binding));
 const changed=structuredClone(drive);changed.continuation.rows=47;
 assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,changed),binding),false);
 const script=`import json,sys,runpy
h=runpy.run_path('scripts/catalog-next/release-host.py')
plan,exact,pricing,bad,japan,europe,drive,changed,binding=json.load(sys.stdin)
assert h['europe_local_plan'](plan)
assert h['europe_local_source_passed'](exact,plan)
assert h['europe_local_pricing_passed'](pricing,plan)
assert not h['europe_local_pricing_passed'](bad,plan)
assert h['japan_drive_page_fill_europe_fixture_passed'](japan,plan)
assert h['europe_local_fixture_passed'](europe,plan)
plan.update(binding)
assert h['japan_drive_live_passed'](drive,plan,binding['oracleSha256'])
assert not h['japan_drive_live_passed'](changed,plan,binding['oracleSha256'])`;
 const result=spawnSync('python3',['-I','-B','-c',script],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',
  input:JSON.stringify([plan,exact,pricing,badPrice,japan,europe,drive,changed,binding]),timeout:20000});
 assert.equal(result.status,0,result.stderr);
});
