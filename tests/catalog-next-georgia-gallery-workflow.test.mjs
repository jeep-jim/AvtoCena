import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {isGeorgiaGalleryProfile,georgiaGalleryBindingReady,isJapanDriveFamilyProfile,
 isJapanSharedLinksFamilyProfile,isGeorgiaRecommendationsFamilyProfile,galleryJapanSharedLinksExactSourceProof}
 from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {isEuropeLocalProfile} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {isEuropeLocalProfile as isEuropeFamilyProfile} from '../scripts/catalog-next/europe-code-family.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as combined,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as historicalEurope}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {isEuropeModelSearchProfile,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF as modelSearch,
 EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as historicalCombined}
 from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {plan as historicalModelSearch} from './helpers/europe-model-search-fixture.mjs';
const root=new URL('../',import.meta.url),read=name=>fs.readFile(new URL(name,root),'utf8');
function step(source,name){const start=source.indexOf('      - name: '+name+'\n');assert(start>=0,name);
 const end=source.indexOf('\n      - ',start+1);return source.slice(start,end<0?undefined:end);}

test('gallery CI and release execute the same exact runtime, browser, TAP and inherited fixtures before acceptance',async()=>{
 const plan=JSON.parse(await read('.github/operations/catalog-next/georgia-gallery-code-serving-plan.json'));
 const selected=historicalEurope;
 assert.equal(Number(isGeorgiaGalleryProfile(selected))+Number(isJapanDriveFamilyProfile(selected))+Number(isEuropeLocalProfile(selected)),1,'exactly one reviewed sibling is selected');
 if(isGeorgiaGalleryProfile(selected))assert.deepEqual(selected,plan);
 assert.equal(isJapanSharedLinksFamilyProfile(selected),!isEuropeLocalProfile(selected));assert.equal(isGeorgiaRecommendationsFamilyProfile(selected),!isEuropeLocalProfile(selected));
 for(const predicate of [isGeorgiaGalleryProfile,isJapanSharedLinksFamilyProfile,isGeorgiaRecommendationsFamilyProfile])
  assert.equal(predicate(plan),georgiaGalleryBindingReady());
 assert.equal(isJapanDriveFamilyProfile(plan),false,'standalone gallery preserves historical Drive code without requiring its live gate');
 for(const file of ['.github/workflows/verify-china-photo-code.yml','.github/workflows/catalog-next-china-photo-release.yml']){
  const source=await read(file);
  assert.match(source,/isGeorgiaGalleryProfile,isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,isJapanDriveFamilyProfile as isJapanDriveProfile,isGeorgiaRecommendationsFamilyProfile/);
  assert.match(source,/georgia_gallery_required=' \+ isGeorgiaGalleryProfile\(plan\)/);
  assert.match(source,/python3 -I -B tests\/catalog-next-georgia-gallery-host\.test\.py/);
  const gallery=step(source,'Verify all saved Georgia gallery photos with real components');
  assert.match(gallery,/if: steps\.photo_scope\.outputs\.georgia_gallery_required == 'true'/);
  assert.match(gallery,/set -euo pipefail/);
  assert.match(gallery,/node --import tsx --import \.\/tests\/helpers\/offline-fetch\.mjs --test --test-reporter=tap tests\/georgia-full-gallery\.test\.ts/);
  assert.match(gallery,/node --import tsx tests\/browser\/georgia-full-gallery\.mjs/);
  assert.match(gallery,/install -m 600 .*artifacts\/georgia-full-gallery\/runtime-tests\.tap/);
  assert.match(gallery,/readGeorgiaGalleryFixtures\(\{runtimeRoot:/);
  assert.doesNotMatch(gallery,/continue-on-error|\|\| true/);
  const aggregate=step(source,'Verify saved Georgia catalog and detail with controlled real components');
  for(const name of ['Verify Japan drive classification and filter sharing with real components',
   'Verify saved Georgia recommendations with real components','Verify Japan shared links and readable filter themes with real components'])
   assert(source.indexOf(step(source,name))<source.indexOf(aggregate),name);
  assert(source.indexOf(gallery)<source.indexOf(aggregate),'complete gallery evidence precedes inherited aggregate admission');
  const artifacts=step(source,'Preserve Georgia full gallery code evidence');
  assert.match(artifacts,/if: always\(\) && steps\.photo_scope\.outputs\.georgia_gallery_required == 'true'/);
  assert.match(artifacts,/actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/);
  assert.match(artifacts,/if-no-files-found: error/);
  for(const name of ['georgia-gallery-fixtures.json','artifacts/georgia-full-gallery/results.json',
   'artifacts/georgia-full-gallery/runtime-tests.tap','artifacts/georgia-full-gallery/*.png'])assert(artifacts.includes(name),name);
 }
 const ci=await read('.github/workflows/verify-china-photo-code.yml');
 for(const path of ['scripts/catalog-next/georgia-gallery-*.mjs','.github/operations/catalog-next/georgia-gallery-*.json'])assert(ci.includes('      - '+path));
});

test('historical 575 retains Europe and enables exact Japan gates without selecting the standalone Georgia gallery',()=>{
 const selected=historicalCombined;
 assert.equal(selected.runtimeSha,combined.runtimeSha);assert.equal(isJapanDrivePageFillEuropeProfile(selected),true);
 assert.equal(isEuropeLocalProfile(selected),false,'the immutable d507 profile stays exact');
 assert.deepEqual([isEuropeFamilyProfile(selected),isJapanDriveFamilyProfile(selected),isJapanSharedLinksFamilyProfile(selected),
  isGeorgiaRecommendationsFamilyProfile(selected),isGeorgiaGalleryProfile(selected)],[true,true,true,false,false]);
 assert.deepEqual(galleryJapanSharedLinksExactSourceProof(selected),combined);
 for(const delta of [{runtimeSha:historicalEurope.runtimeSha},{runtimeTree:'0'.repeat(40)},{retainedRuntime:'f'.repeat(40)}]){
  const changed={...selected,...delta};
  for(const predicate of [isJapanDrivePageFillEuropeProfile,isEuropeFamilyProfile,isJapanDriveFamilyProfile,isJapanSharedLinksFamilyProfile])
   assert.equal(predicate(changed),false,'a foreign identity cannot select a combined runtime gate');
 }
});

test('historical model-search successor keeps the exact inherited Japan gates and rejects mixed historical identities',async()=>{
 const selected=historicalModelSearch;
 assert.equal(selected.runtimeSha,modelSearch.runtimeSha);assert.equal(isEuropeModelSearchProfile(selected),true);
 assert.equal(selected.retainedRuntime,combined.runtimeSha);
 assert.equal(isJapanDrivePageFillEuropeProfile(selected),false,'the immutable 575 profile stays exact');
 assert.equal(isEuropeLocalProfile(selected),false,'the immutable d507 profile stays exact');
 assert.deepEqual([isEuropeFamilyProfile(selected),isJapanDriveFamilyProfile(selected),isJapanSharedLinksFamilyProfile(selected),
  isGeorgiaRecommendationsFamilyProfile(selected),isGeorgiaGalleryProfile(selected)],[true,true,true,false,false]);
 assert.deepEqual(galleryJapanSharedLinksExactSourceProof(selected),modelSearch);
 for(const delta of [{runtimeSha:combined.runtimeSha},{runtimeTree:'0'.repeat(40)},
  {retainedRuntime:historicalEurope.retainedRuntime},{runtimeFiles:selected.runtimeFiles.slice(1)}]){
  const changed={...selected,...delta};
  for(const predicate of [isEuropeModelSearchProfile,isEuropeFamilyProfile,isJapanDriveFamilyProfile,isJapanSharedLinksFamilyProfile])
   assert.equal(predicate(changed),false,'a mixed identity cannot select a reviewed successor gate');
 }
});

test('runtime and live acceptance retain recommendations and shared links with the separate historical drive gate',async()=>{
 const runtime=await read('scripts/catalog-next/check-photo-runtime-tests.mjs');
 assert.match(runtime,/isGeorgiaGalleryProfile\(plan\)\?GEORGIA_RECOMMENDATIONS_CODE_PATHS:\[\]/);
 assert.match(runtime,/georgiaLocalCodePaths\(plan\)\.filter/);
 const aggregate=await read('scripts/catalog-next/georgia-local-code-browser.mjs');
 assert.match(aggregate,/!isGeorgiaGalleryProfile\(plan\)\|\|georgiaGalleryFixtureProofPassed\(value\.galleryFixtures,plan\)/);
 for(const file of ['scripts/catalog-next/daily-release.mjs','scripts/catalog-next/china-state.mjs']){
  const source=await read(file);
  assert.match(source,/from '\.\/georgia-gallery-code-scope\.mjs'/);
  for(const gate of ['japanDriveLiveAcceptancePassed','japanSharedLinksLiveAcceptancePassed','georgiaRecommendationsLiveAcceptancePassed'])
   assert(source.includes(gate),file+' '+gate);
 }
});
