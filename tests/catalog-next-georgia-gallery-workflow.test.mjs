import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {isGeorgiaGalleryProfile,georgiaGalleryBindingReady,isJapanDriveFamilyProfile,
 isJapanSharedLinksFamilyProfile,isGeorgiaRecommendationsFamilyProfile}
 from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {isEuropeLocalProfile} from '../scripts/catalog-next/europe-local-code-scope.mjs';
const root=new URL('../',import.meta.url),read=name=>fs.readFile(new URL(name,root),'utf8');
function step(source,name){const start=source.indexOf('      - name: '+name+'\n');assert(start>=0,name);
 const end=source.indexOf('\n      - ',start+1);return source.slice(start,end<0?undefined:end);}

test('gallery CI and release execute the same exact runtime, browser, TAP and inherited fixtures before acceptance',async()=>{
 const plan=JSON.parse(await read('.github/operations/catalog-next/georgia-gallery-code-serving-plan.json'));
 const selected=JSON.parse(await read('.github/operations/catalog-next/china-code-serving-plan.json'));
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
