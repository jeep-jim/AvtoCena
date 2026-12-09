import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_RETAINED_RUNTIME,japanDriveBindingReady}
 from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,isJapanDriveCountProfile}
 from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {runJapanSharedLinksLiveRuntimeFixture}
 from '../scripts/catalog-next/japan-shared-links-live-runtime-fixture.mjs';
const root=new URL('../',import.meta.url),read=name=>fs.readFile(new URL(name,root),'utf8');
const gitBlob=source=>createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0').update(source).digest('hex');
function step(source,name){const start=source.indexOf('      - name: '+name+'\n');assert(start>=0,name);
 const end=source.indexOf('\n      - ',start+1);return source.slice(start,end<0?undefined:end);}

test('both required workflows execute AWD, shared-links pressure and inherited Georgia recommendations before image publication',async()=>{
 for(const file of ['.github/workflows/verify-china-photo-code.yml','.github/workflows/catalog-next-china-photo-release.yml']){
  const source=await read(file);
  assert.match(source,/isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,isJapanDriveFamilyProfile as isJapanDriveProfile/);
  assert.match(source,/japan_drive_required=' \+ isJapanDriveProfile\(plan\)/);
  assert.match(source,/georgia_recommendations_required=' \+ isGeorgiaRecommendationsFamilyProfile\(plan\)/);
  const drive=step(source,'Verify Japan drive classification and filter sharing with real components');
  assert.match(drive,/if: steps\.photo_scope\.outputs\.japan_drive_required == 'true'/);
  assert.match(drive,/set -euo pipefail/);assert.match(drive,/node --import tsx tests\/browser\/japan-drive\.mjs/);
  assert.match(drive,/readJapanDriveFixtures\(\{runtimeRoot:/);assert.doesNotMatch(drive,/continue-on-error|\|\| true/);
  const georgia=step(source,'Verify saved Georgia catalog and detail with controlled real components');
  assert(source.indexOf(drive)<source.indexOf(georgia),'drive fixture exists before the aggregate inherited reader');
  const recommendations=step(source,'Verify saved Georgia recommendations with real components');
  assert.match(recommendations,/if: steps\.photo_scope\.outputs\.georgia_recommendations_required == 'true'/);
  assert.match(recommendations,/node --import tsx tests\/browser\/georgia-related-offers\.mjs/);
  assert.match(recommendations,/readGeorgiaRecommendationsFixtures\(\{runtimeRoot:/);
  assert.doesNotMatch(recommendations,/continue-on-error|\|\| true/);
  assert(source.indexOf(recommendations)<source.indexOf(georgia),'recommendations fixture exists before the aggregate inherited reader');
  const shared=step(source,'Verify Japan shared links and readable filter themes with real components');
  assert.match(shared,/const read=isGeorgiaRecommendationsProfile\(plan\)\?readGeorgiaRecommendationsJapanFixtures:readJapanSharedLinksFixtures/);
  assert.match(shared,/if \[ "\$\{\{ steps\.photo_scope\.outputs\.japan_shared_links_required \}\}" = 'true' \]; then/);
  for(const required of ['catalog-next-prepared-layout-runtime.check.mjs','catalog-next-georgia-live-runtime.check.mjs',
   'catalog-next-georgia-live-flow-runtime.check.mjs','catalog-next-georgia-field-runtime.check.mjs',
   'tests/georgia-local-reader.test.ts','tests/georgia-composite-reader.test.ts','tests/browser/georgia-local-reader.mjs','runtime-tests.tap','readGeorgiaLocalFixtures'])
   assert(georgia.includes(required),required);
  assert.match(georgia,/japan_shared_links_required/);assert.doesNotMatch(georgia,/continue-on-error|\|\| true/);
  assert.match(source,/JAPAN_LIVE_PRESSURE_REPORT=.*japan-shared-links-live-runtime-fixture\.json.*node scripts\/catalog-next\/japan-shared-links-live-runtime-fixture\.mjs/);
  const artifact=step(source,'Preserve Japan drive code evidence');
  assert.match(artifact,/if: always\(\) && steps\.photo_scope\.outputs\.japan_drive_required == 'true'/);
  assert.match(artifact,/actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/);
  assert.match(artifact,/if-no-files-found: error/);assert.match(artifact,/catalog-next-japan-drive-browser\.json/);
 }
});

test('completed cleanup CI remains exact and future host changes are still covered by required code CI',async()=>{
 const focused=await read('.github/workflows/verify-china-release123-cleanup.yml');
 assert.equal(gitBlob(focused),'4837e7dcf830bccd824ea911658981644bb91a80');
 const paths=focused.slice(focused.indexOf('    paths:'),focused.indexOf('\npermissions:'))
  .split('\n').map(line=>/^      - (.+)$/.exec(line)?.[1]).filter(Boolean);
 assert.deepEqual(paths,['.github/workflows/verify-china-release123-cleanup.yml','.github/workflows/china-release123-cleanup.yml',
  'scripts/catalog-next/release123-cleanup-entry.mjs','tests/catalog-next-release123-cleanup-entry.test.mjs',
  'tests/catalog-next-release123-image-provenance.test.mjs','scripts/catalog-next/release-host.py']);
 assert.match(focused,/verifyRelease123FrozenSource\(\{approvedSourceSha, checkoutSha\}\)/);
 assert.match(focused,/verifyRelease123OriginalAuthority\(\)/);
 assert.match(focused,/historicalOnly: true, permitsCleanup: false/);
 assert.match(focused,/currentSourceAdmission: checkoutSha === approvedSourceSha \? 'historical-approved-source' : 'rejected'/);
 assert.match(await read('.github/workflows/verify-china-photo-code.yml'),/^      - scripts\/catalog-next\/release-host\.py$/m);
 assert.equal(gitBlob(await read('.github/workflows/china-release123-cleanup.yml')),'1e3dacd3174a68a76af47873e6fb3c2fc7c0e7fe');
 assert.equal(gitBlob(await read('scripts/catalog-next/release123-cleanup-entry.mjs')),'1c50e7dd197934c4c09b80fbd0e76624c42f6851');
});

test('pressure fixture accepts the selected drive-count successor and still rejects a different runtime checkout',async()=>{
 const plan=JSON.parse(await read('.github/operations/catalog-next/china-code-serving-plan.json'));
 assert.equal(isJapanDriveCountProfile(plan),true);
 await assert.rejects(runJapanSharedLinksLiveRuntimeFixture({environment:{PHOTO_RUNTIME_ROOT:await fs.realpath(root)}}),{
  name:'AssertionError',code:'ERR_ASSERTION',message:/fixture_runtime_sha/,
  expected:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha,operator:'strictEqual',
 });
});

test('pressure fixture passes the selected source through its real setup call to the loopback health response',async()=>{
 const source=await read('scripts/catalog-next/japan-shared-links-live-runtime-fixture.mjs');
 const section=(start,end)=>{const from=source.indexOf(start),to=source.indexOf(end,from);
  assert(from>=0&&to>from);return source.slice(from,to);};
 const handler=section('function createHandler(', '\nfunction counters(');
 const setup=section('async function startLoopbackServers(', '\nasync function transportPreflight(');
 const calls=[...source.matchAll(/^  servers=await startLoopbackServers\([^\n]+\);$/gm)];assert.equal(calls.length,1);
 for(const runtimeSha of [JAPAN_DRIVE_RETAINED_RUNTIME,...(japanDriveBindingReady()?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[])]){
  const stop=Error('stop_before_network_or_browser'),observed=[];
  const context={assert,path,URL,Buffer,PUBLIC_ORIGIN:'https://avtocena.com',
   readFileSync:file=>{assert(['fixture.js','fixture.css','app.css'].includes(path.basename(file)));return Buffer.from('controlled asset');},
   execFileSync:command=>{assert.equal(command,'openssl');},
   http:{createServer(actualHandler){let body;
    actualHandler({method:'GET',url:'/api/health',socket:{encrypted:false}},{setHeader(){},end(value){body=value;}});
    observed.push(JSON.parse(body));throw stop;}}};
  const run=vm.runInNewContext(`${handler}\n${setup}\n(async function(RUNTIME){
   const native={},temporary='/fixture',configuration={stats:{loopbackRequests:0,directApiRequests:0}},sockets=new Set();
   let servers=[];${calls[0][0]}
  })`,context);
  await assert.rejects(run(runtimeSha),error=>error===stop);
  assert.deepEqual(observed,[{ok:true,releaseSha:runtimeSha,
   calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}]);
 }
});
