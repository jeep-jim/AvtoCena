import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {isJapanSharedLinksFamilyProfile,galleryJapanSharedLinksExactSourceProof as japanSharedLinksFamilyExactSourceProof}
 from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {isEuropeLocalProfile} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as combined,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as historicalEurope,japanDrivePageFillEuropeBindingReady}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {isEuropeModelSearchProfile,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF as modelSearch,
 EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as historicalCombined,europeModelSearchBindingReady}
 from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_RETAINED_RUNTIME,japanDriveBindingReady}
 from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,isJapanDriveCountProfile,japanDriveCountBindingReady}
 from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS,
 isJapanDrivePageFillProfile,japanDrivePageFillBindingReady}
 from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {runJapanSharedLinksLiveRuntimeFixture}
 from '../scripts/catalog-next/japan-shared-links-live-runtime-fixture.mjs';
import {plan as historicalModelSearch} from './helpers/europe-model-search-fixture.mjs';
const root=new URL('../',import.meta.url),read=name=>fs.readFile(new URL(name,root),'utf8');
const gitBlob=source=>createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0').update(source).digest('hex');
function step(source,name){const start=source.indexOf('      - name: '+name+'\n');assert(start>=0,name);
 const end=source.indexOf('\n      - ',start+1);return source.slice(start,end<0?undefined:end);}

test('both required workflows execute AWD, shared-links pressure and inherited Georgia recommendations before image publication',async()=>{
 for(const file of ['.github/workflows/verify-china-photo-code.yml','.github/workflows/catalog-next-china-photo-release.yml']){
  const source=await read(file);
  assert.match(source,/python3 -I -B tests\/catalog-next-japan-drive-page-fill-host\.test\.py/);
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

test('both required workflows run exact native page-fill and neutral recovery before aggregate acceptance and image preparation',async()=>{
 for(const file of ['.github/workflows/verify-china-photo-code.yml','.github/workflows/catalog-next-china-photo-release.yml']){
  const source=await read(file);
  assert.match(source,/japan_drive_page_fill_required=' \+ isJapanDrivePageFillProfile\(plan\)/);
  const tracing=step(source,'Prepare Next optional tracing peer for offline page-fill browser test');
  assert.match(tracing,/@opentelemetry\/api@1\.9\.1/);
  assert.match(tracing,/require\.resolve\('@opentelemetry\/api'\)/);
  const fill=step(source,'Verify ordinary Japan page filling on the exact candidate before host contact');
  assert.match(fill,/if: .*steps\.photo_scope\.outputs\.japan_drive_page_fill_required == 'true'/);
  assert.match(fill,/cd "\$RUNNER_TEMP\/china-serving-runtime-\$PAGINATION_SHA"/);
  // The automatic first page changes exactly one interaction. Pin both
  // the new test and its inverse against the candidate's original fixture.
  const namesCondition=file.endsWith('/catalog-next-china-photo-release.yml')
    ? '"$PAGINATION_SHA" == \'b493a575093ab7ade1dafb6022cecd8853879e02\' || ' : '';
  const automaticBranch="          if [[ "+namesCondition+"\"$PAGINATION_SHA\" == 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296' || \"$PAGINATION_SHA\" == '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' || \"$PAGINATION_SHA\" == '9c045ef7a64c26c87da07f2534c66087c259b57d' ]]; then\n            JAPAN_PAGINATION24_REPORT=\"$RUNNER_TEMP/japan-pagination24-browser-report.json\" node --import tsx \"$GITHUB_WORKSPACE/tests/browser/ajes-first-results.mjs\"\n          el";
  assert.equal(fill.split(automaticBranch).length,2);
  assert(fill.indexOf(automaticBranch)>fill.indexOf('cd "$RUNNER_TEMP/china-serving-runtime-$PAGINATION_SHA"'));
  const current=await read('tests/browser/ajes-first-results.mjs');
  const truckOrdering="   assert.equal(query.sourceTruckTail,process.env.JAPAN_TRUCK_TAIL_FIXTURE==='1'?true:undefined,'ordinary 48-row landing must order trucks after passenger vehicles');\n   assert.ok(Object.entries(query).every(([key,value])=>value===undefined||(key==='sourceTruckTail'&&value===true)||['table','page','pageSize'].includes(key)),";
  assert.equal(current.split(truckOrdering).length,2);
  const automatic=current.replace(truckOrdering,"   assert.ok(Object.entries(query).every(([key,value])=>value===undefined||['table','page','pageSize'].includes(key)),");
  const digest=text=>createHash('sha256').update(text).digest('hex');
  assert.equal(digest(automatic),'2bc6adce4dd93437aa7eed0427351fd23fba32609c4da63ffffff7e0c375afc9');
  const from=automatic.indexOf(" fixturePhase='japan_empty_known_continuation';");
  const to=automatic.indexOf(' assert.deepEqual(await cardIds(),[...laterKnown,',from);
  assert(from>0&&to>from);
  assert.equal(digest(automatic.slice(0,from)+" fixturePhase='japan_empty_known_continuation';\n fixture.queries.length=0;responses.length=0;\n await page.goto(origin+'/cars/japan?fixture=refill&case=empty-known&powerTo=160&fuel=petrol&city='+encodeURIComponent('\u041d\u043e\u0432\u043e\u043a\u0443\u0437\u043d\u0435\u0446\u043a'));\n await page.getByRole('link',{name:'\u0421\u0442\u0440\u0430\u043d\u0438\u0446\u0430 2',exact:true}).waitFor();\n assert.equal(await page.locator('#root article').count(),0);\n assert.equal(await page.getByText('\u0412\u044b \u043f\u043e\u0441\u043c\u043e\u0442\u0440\u0435\u043b\u0438 \u0432\u0441\u0435 \u0434\u043e\u0441\u0442\u0443\u043f\u043d\u044b\u0435 \u043f\u0440\u0435\u0434\u043b\u043e\u0436\u0435\u043d\u0438\u044f',{exact:true}).count(),0);\n assert.equal(await page.getByText(/\u041f\u043e \u0432\u044b\u0431\u0440\u0430\u043d\u043d\u044b\u043c \u043f\u0430\u0440\u0430\u043c\u0435\u0442\u0440\u0430\u043c \u0430\u0432\u0442\u043e\u043c\u043e\u0431\u0438\u043b\u0438 \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d\u044b/).count(),0);\n await warningAbsent();assert.equal(await page.locator('#root [data-catalog-loaded-count]').getAttribute('data-catalog-incomplete'),'true');\n assert.deepEqual(fixture.queries.map(query=>query.page),[1,2,3,4,5,6,7,8],'an empty known phase consumes only the bounded visitor budget');\n assert.deepEqual((await ssrEvidence(1)).receipts.map(row=>row.page),[1,2,3,4,5,6,7,8]);\n const emptyCursor=new URL(await page.getByRole('link',{name:'\u0421\u0442\u0440\u0430\u043d\u0438\u0446\u0430 2',exact:true}).getAttribute('href'),origin).searchParams.get('after');\n assert.match(emptyCursor,/^j2\\.k\\.9\\.0\\.2\\.[a-f0-9]{64}\\.[a-f0-9]{64}\\.-$/);\n await page.getByRole('button',{name:'\u041f\u043e\u043a\u0430\u0437\u0430\u0442\u044c \u0435\u0449\u0451',exact:true}).click();await waitCards(24);\n assert.equal(await page.evaluate(()=>window.calls[0].after),emptyCursor);\n const laterKnown=Array.from({length:24},(_,i)=>'ajes-stats-refill-9-'+i);\n assert.deepEqual(await cardIds(),laterKnown);assert.deepEqual(await orderedPower(),Array(24).fill('known'));\n assert.deepEqual(fixture.queries.map(query=>query.page),[1,2,3,4,5,6,7,8,9]);\n const untilEnd=new URL(await page.getByRole('link',{name:'\u0421\u0442\u0440\u0430\u043d\u0438\u0446\u0430 3',exact:true}).getAttribute('href'),origin).searchParams.get('after');\n assert.match(untilEnd,/^j2\\.k\\.10\\.0\\.3\\.[a-f0-9]{64}\\.[a-f0-9]{64}\\.-$/);\n await page.getByRole('button',{name:'\u041f\u043e\u043a\u0430\u0437\u0430\u0442\u044c \u0435\u0449\u0451',exact:true}).click();await waitCards(48);\n"+automatic.slice(to)),
    'c189012adb2a00c2626af81a7f3ffcf1a7d079244bf9adcc719b0c2a361da061');
  const historical=fill.replace(automaticBranch,'          ');
  const nativeBranch=/^          if \[\[ ([^\n]+) \]\]; then\n([\s\S]*?)^          else$/m.exec(historical);
  assert(nativeBranch,'the exact native fixture branch is present');
  assert.match(nativeBranch[1],/\|\| "\$\{\{ steps\.photo_scope\.outputs\.japan_drive_page_fill_required \}\}" == 'true'/);
  assert.match(nativeBranch[2],/JAPAN_PAGINATION24_REPORT="\$RUNNER_TEMP\/japan-pagination24-browser-report\.json" node --import tsx tests\/browser\/ajes-pagination\.mjs/);
  assert.doesNotMatch(nativeBranch[2],/\$GITHUB_WORKSPACE/,'the successor must execute its own reviewed fixture');
  assert.match(fill,/requirePowerOrder: japanPowerOrderRequired\(plan\)\|\|isJapanDrivePageFillProfile\(plan\)/);
  const recovery=step(source,'Verify Japan neutral recovery on the exact page-fill candidate');
  assert.match(recovery,/if: steps\.photo_scope\.outputs\.japan_drive_page_fill_required == 'true'/);
  assert.match(recovery,/cd "\$RUNNER_TEMP\/china-serving-runtime-\$PAGE_FILL_SHA"/);
  for(const fixture of ['catalog-navigation-recovery.mjs','catalog-resilience.mjs'])
   assert(recovery.includes('node --import tsx tests/browser/'+fixture),fixture);
  assert.match(recovery,/readJapanDrivePageFillFixtures\(\{runtimeRoot:process\.env\.RUNNER_TEMP\+'\/china-serving-runtime-'\+plan\.runtimeSha,plan,/);
  assert.match(recovery,/paginationReportPath:process\.env\.RUNNER_TEMP\+'\/japan-pagination24-browser-report\.json'/);
  assert.match(recovery,/japan-drive-page-fill-fixtures\.json/);
  for(const gate of [tracing,fill,recovery]){
   assert.match(gate,/set -euo pipefail/);assert.doesNotMatch(gate,/continue-on-error|\|\| true/);
  }
  const aggregate=step(source,'Verify saved Georgia catalog and detail with controlled real components');
  const preparation=step(source,file.endsWith('/catalog-next-china-photo-release.yml')
   ?'Build the verified source and check its image roundtrip':'Test the native runtime and every required check for its reviewed scope');
  assert(source.indexOf(tracing)<source.indexOf(fill));
  assert(source.indexOf(fill)<source.indexOf(recovery));
  assert(source.indexOf(recovery)<source.indexOf(aggregate),'the aggregate reader must see freshly verified native evidence');
  assert(source.indexOf(aggregate)<source.indexOf(preparation),'the fixture gates precede runtime/image preparation');
  const artifact=step(source,'Preserve Japan page-fill and neutral recovery evidence');
  assert.match(artifact,/if: always\(\) && steps\.photo_scope\.outputs\.japan_drive_page_fill_required == 'true'/);
  assert.match(artifact,/actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/);
  assert.match(artifact,/if-no-files-found: error/);
  for(const name of ['japan-pagination24-browser-report.json','japan-drive-page-fill-fixtures.json',
   'artifacts/ajes-pagination/*','artifacts/catalog-navigation-recovery/*','artifacts/catalog-resilience/*'])
   assert(artifact.includes(name),name);
 }
});

test('completed cleanup CI remains exact and future host changes are still covered by required code CI',async()=>{
 const focused=await read('.github/workflows/verify-china-release123-cleanup.yml');
 assert.equal(gitBlob(focused),'b523959f1d855311b63e4307209367c5d56ea227');
 const paths=focused.slice(focused.indexOf('    paths:'),focused.indexOf('\npermissions:'))
  .split('\n').map(line=>/^      - (.+)$/.exec(line)?.[1]).filter(Boolean);
 assert.deepEqual(paths,['.github/workflows/verify-china-release123-cleanup.yml','.github/workflows/china-release123-cleanup.yml',
  'scripts/catalog-next/release123-cleanup-entry.mjs','tests/catalog-next-release123-cleanup-entry.test.mjs',
  'tests/catalog-next-release123-image-provenance.test.mjs','scripts/catalog-next/release-host.py']);
 assert.match(focused,/verifyRelease123FrozenSource\(\{approvedSourceSha, checkoutSha\}\)/);
 assert.match(focused,/verifyRelease123HistoricalAuthority\(\)/);
 assert.match(focused,/historicalOnly: true, permitsCleanup: false/);
 assert.match(focused,/currentSourceAdmission: checkoutSha === approvedSourceSha \? 'historical-approved-source' : 'rejected'/);
 assert.match(await read('.github/workflows/verify-china-photo-code.yml'),/^      - scripts\/catalog-next\/release-host\.py$/m);
 assert.equal(gitBlob(await read('.github/workflows/china-release123-cleanup.yml')),'1e3dacd3174a68a76af47873e6fb3c2fc7c0e7fe');
 assert.equal(gitBlob(await read('scripts/catalog-next/release123-cleanup-entry.mjs')),'496c42aa5805ae48da360c40f003fddf2655a804');
});

test('pressure fixture retains exact drive successors and rejects a different runtime checkout or foreign selected market',async()=>{
 const plan=historicalEurope;
 assert.equal(isJapanDriveCountProfile(JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN),true,'the accepted count profile stays bound');
 const runtime=await fs.realpath(root),exact=JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,
  pageFill={...JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
   retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_PAGE_FILL_CODE_PATHS]};
 assert.equal(isJapanDrivePageFillProfile(pageFill),true);
 for(const retained of [JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN,pageFill]){
  const selected=japanSharedLinksFamilyExactSourceProof(retained);
  const run=vm.runInNewContext('('+String(runJapanSharedLinksLiveRuntimeFixture)+')',{
   fs:{realpath:fs.realpath,readFile:async file=>{assert.equal(file,path.join(runtime,'.github/operations/catalog-next/china-code-serving-plan.json'));return JSON.stringify(retained);}},
   ROOT:runtime,path,assert,execFileSync,isJapanSharedLinksFamilyProfile,japanSharedLinksFamilyExactSourceProof,
  });
  await assert.rejects(run({environment:{PHOTO_RUNTIME_ROOT:runtime}}),{
   name:'AssertionError',code:'ERR_ASSERTION',message:/fixture_runtime_sha/,
   expected:selected.runtimeSha,operator:'strictEqual',
  });
 }
 assert.equal(isJapanDrivePageFillProfile(plan)||isJapanDriveCountProfile(plan)||isEuropeLocalProfile(plan),true);
 const expected=isEuropeLocalProfile(plan)?{name:'AssertionError',code:'ERR_ASSERTION',message:/fixture_exact_profile/}
  :{name:'AssertionError',code:'ERR_ASSERTION',message:/fixture_runtime_sha/,expected:japanSharedLinksFamilyExactSourceProof(plan).runtimeSha,operator:'strictEqual'};
 const historicalRun=vm.runInNewContext('('+String(runJapanSharedLinksLiveRuntimeFixture)+')',{
  fs:{realpath:fs.realpath,readFile:async file=>{assert.equal(file,path.join(runtime,'.github/operations/catalog-next/china-code-serving-plan.json'));return JSON.stringify(plan);}},
  ROOT:runtime,path,assert,execFileSync,isJapanSharedLinksFamilyProfile,japanSharedLinksFamilyExactSourceProof,
 });
 await assert.rejects(historicalRun({environment:{PHOTO_RUNTIME_ROOT:runtime}}),expected);
});

test('historical 575 pressure fixture binds the combined source and rejects a controller checkout before browser or network',async()=>{
 const plan=historicalCombined,runtime=await fs.realpath(root);
 assert.equal(plan.runtimeSha,combined.runtimeSha);assert.equal(isJapanDrivePageFillEuropeProfile(plan),true);
 assert.equal(isJapanSharedLinksFamilyProfile(plan),true);assert.deepEqual(japanSharedLinksFamilyExactSourceProof(plan),combined);
 const gitCalls=[];
 const run=vm.runInNewContext('('+String(runJapanSharedLinksLiveRuntimeFixture)+')',{
  fs:{realpath:fs.realpath,readFile:async file=>{assert.equal(file,path.join(runtime,'.github/operations/catalog-next/china-code-serving-plan.json'));return JSON.stringify(plan);},
   mkdtemp:()=>assert.fail('a controller checkout must stop before fixture setup')},
  ROOT:runtime,path,assert,isJapanSharedLinksFamilyProfile,japanSharedLinksFamilyExactSourceProof,
  execFileSync:(command,args,options)=>{gitCalls.push([...args]);return execFileSync(command,args,options);},
  existsSync:()=>assert.fail('a controller checkout must stop before Chromium discovery'),
 });
 await assert.rejects(run({environment:{PHOTO_RUNTIME_ROOT:runtime}}),{
  name:'AssertionError',code:'ERR_ASSERTION',message:/fixture_runtime_sha/,expected:combined.runtimeSha,operator:'strictEqual',
 });
 assert.deepEqual(gitCalls,[['-C',runtime,'rev-parse','HEAD']]);
});

test('historical model-search pressure fixture uses its exact source and rejects the real controller checkout before browser or network',async()=>{
 const plan=historicalModelSearch,runtime=await fs.realpath(root);
 assert.equal(plan.runtimeSha,modelSearch.runtimeSha);assert.equal(isEuropeModelSearchProfile(plan),true);
 assert.equal(plan.retainedRuntime,combined.runtimeSha);assert.equal(isJapanDrivePageFillEuropeProfile(plan),false);
 assert.equal(isJapanSharedLinksFamilyProfile(plan),true);assert.deepEqual(japanSharedLinksFamilyExactSourceProof(plan),modelSearch);
 const controller=execFileSync('git',['-C',runtime,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 assert.notEqual(controller,modelSearch.runtimeSha);
 const run=vm.runInNewContext('('+String(runJapanSharedLinksLiveRuntimeFixture)+')',{
  fs:{realpath:fs.realpath,readFile:async file=>{assert.equal(file,path.join(runtime,'.github/operations/catalog-next/china-code-serving-plan.json'));return JSON.stringify(plan);}},
  ROOT:runtime,path,assert,execFileSync,isJapanSharedLinksFamilyProfile,japanSharedLinksFamilyExactSourceProof,
 });
 await assert.rejects(run({environment:{PHOTO_RUNTIME_ROOT:runtime}}),{
  name:'AssertionError',code:'ERR_ASSERTION',message:/fixture_runtime_sha/,actual:controller,
  expected:modelSearch.runtimeSha,operator:'strictEqual',
 });
});

test('pressure fixture passes the selected source through its real setup call to the loopback health response',async()=>{
 const source=await read('scripts/catalog-next/japan-shared-links-live-runtime-fixture.mjs');
 const section=(start,end)=>{const from=source.indexOf(start),to=source.indexOf(end,from);
  assert(from>=0&&to>from);return source.slice(from,to);};
 const handler=section('function createHandler(', '\nfunction counters(');
 const setup=section('async function startLoopbackServers(', '\nasync function transportPreflight(');
 const calls=[...source.matchAll(/^  servers=await startLoopbackServers\([^\n]+\);$/gm)];assert.equal(calls.length,1);
 for(const runtimeSha of [JAPAN_DRIVE_RETAINED_RUNTIME,...(japanDriveBindingReady()?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[]),
  ...(japanDriveCountBindingReady()?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha]:[]),
  ...(japanDrivePageFillBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha]:[]),
  ...(japanDrivePageFillEuropeBindingReady()?[combined.runtimeSha]:[]),
  ...(europeModelSearchBindingReady()?[modelSearch.runtimeSha]:[])]){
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
