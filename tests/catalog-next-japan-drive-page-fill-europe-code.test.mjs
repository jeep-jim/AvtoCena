import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import {plan,binding,nativeMetadata,driveLive,sharedLive,evidence,pricingProof,hash} from './helpers/japan-drive-page-fill-europe-fixture.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES as rows,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE as image,JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as retained,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS as originals,japanDrivePageFillEuropeBindingReady,
 isJapanDrivePageFillEuropeProfile,japanDrivePageFillEuropeReleaseBindingReady,japanDrivePageFillEuropeReceipt,
 checkedJapanDrivePageFillEuropeAcceptedPredecessor,japanDrivePageFillEuropeSourceProofPassed,
 japanDrivePageFillEuropePricingProofPassed} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_LOCAL_EXACT_SOURCE_PROOF as europeExact,EUROPE_LOCAL_REVIEWED_FILES as europeRows,
 isEuropeLocalProfile as historicalEurope} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as originalExact,isJapanDrivePageFillProfile as historicalJapan}
 from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {isEuropeLocalProfile,europeLocalCodePaths,europeLocalExactSourceProof,europeLocalPricingExceptions,europeLocalServingHistory}
 from '../scripts/catalog-next/europe-code-family.mjs';
import {isJapanDrivePageFillProfile} from '../scripts/catalog-next/japan-drive-page-fill-code-family.mjs';
import {japanDrivePageFillEuropeFixtureProofPassed,japanDrivePageFillEuropeLiveEvidencePassed}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {europeLocalFixtureProofPassed} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';
import {runChinaCodeCycle} from '../scripts/catalog-next/code-controller.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out={}
if v.get('constants'):out['constants']=dict(exact=m.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF,rows=m.JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES,
 image=m.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE,originals=m.JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS)
for name,rows in v.get('checks',{}).items():
 fn={'profile':m.japan_drive_page_fill_europe_plan,'source':m.europe_local_source_passed,'pricing':m.japan_drive_page_fill_europe_pricing_passed,
 'fixture':m.japan_drive_page_fill_europe_fixture_passed,'europeFixture':m.europe_local_fixture_passed,
 'live':m.japan_drive_page_fill_europe_live_evidence_passed}[name]
 out[name]=[bool(fn(*row)) for row in rows]
print(json.dumps(out))`;
function host(payload){const r=spawnSync('python3',['-I','-B','-c',python,root+'scripts/catalog-next/release-host.py'],
 {encoding:'utf8',timeout:20000,input:JSON.stringify(payload)});assert.equal(r.status,0,r.stderr||r.stdout);return JSON.parse(r.stdout);}
const js={profile:isJapanDrivePageFillEuropeProfile,source:japanDrivePageFillEuropeSourceProofPassed,
 pricing:japanDrivePageFillEuropePricingProofPassed,fixture:japanDrivePageFillEuropeFixtureProofPassed,europeFixture:europeLocalFixtureProofPassed};
function parity(name,inputs,expected){assert.deepEqual(inputs.map(row=>js[name](...row)),expected,'JS '+name);
 assert.deepEqual(host({checks:{[name]:inputs}})[name],expected,'Python '+name);}

test('575 is an additive exact child of Europe with 24 reviewed Japan files and no rewritten historical pins',()=>{
 assert.equal(japanDrivePageFillEuropeBindingReady(),true);assert.equal(exact.retainedRuntime,europeExact.runtimeSha);
 assert.equal(historicalEurope(retained),true);assert.equal(historicalEurope(plan),false);assert.equal(historicalJapan(plan),false);
 assert.equal(isEuropeLocalProfile(plan),true);assert.equal(isJapanDrivePageFillProfile(plan),true);
 assert.notEqual(exact.runtimeSha,originalExact.runtimeSha);assert.equal(hash(JSON.stringify(rows)),exact.manifestSha256);
 assert.equal(rows.length,24);assert.equal(europeRows.length,37);
 assert.equal(rows.some(row=>europeRows.some(old=>old.path===row.path)),false);
 assert.equal(rows.some(row=>Object.hasOwn(originals,row.path)),false);
 assert.deepEqual(europeLocalExactSourceProof(plan),exact);assert.deepEqual(europeLocalCodePaths(plan),plan.runtimeFiles);
 assert.deepEqual(europeLocalPricingExceptions(plan),[]);assert.deepEqual(europeLocalServingHistory(plan),[retained,plan]);
 assert.deepEqual(host({constants:true}).constants,{exact,rows,image,originals});
 const changed=[{runtimeSha:originalExact.runtimeSha},{runtimeTree:originalExact.runtimeTree},{retainedRuntime:originalExact.retainedRuntime},
  {runtimeDiffSha256:'0'.repeat(64)},{runtimeFiles:plan.runtimeFiles.slice(1)}, {runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {countAcceptance:'lower-bound'},{acceptancePolicy:'japan-functional-observed-timing-v1'}];
 parity('profile',[[plan],...changed.map(delta=>[{...plan,...delta}])],[true,...changed.map(()=>false)]);
 parity('source',[[exact,plan],[europeExact,plan],[originalExact,plan],[{...exact,files:23},plan], [{...exact,extra:true},plan]],
  [true,false,false,false,false]);
});

test('unaccepted Europe image cannot reach storage, lease acquisition or host preparation',async()=>{
 assert.equal(japanDrivePageFillEuropeReleaseBindingReady(),image!==null);
 assert.throws(()=>checkedJapanDrivePageFillEuropeAcceptedPredecessor({runtimeSha:retained.runtimeSha,imageId:'sha256:'+'a'.repeat(64),
  pricingRuntimeSha:plan.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}}),/accepted_parent/);
 assert.equal(japanDrivePageFillEuropeReceipt({release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,
  acceptancePolicy:plan.acceptancePolicy,retainedRuntimeSha:retained.runtimeSha,retainedImageId:null}),false);
 if(image!==null)return;
 const forbidden=()=>{throw Error('unbound candidate touched a capability');};
 await assert.rejects(runChinaCodeCycle({plan,imageId:'sha256:'+'b'.repeat(64),nonce:'c'.repeat(32),
  invocation:{version:1,sourceSha:'d'.repeat(40)},owner:{revision:'d'.repeat(40)},storage:{assertPrivateBucket:forbidden},
  stageCodeRelease:forbidden,recoverRelease:forbidden}),/parent_acceptance_unbound/);
});

test('actual 575 CI fixture metadata requires all four Japan suites and the separate Europe suite',()=>{
 assert.equal(nativeMetadata.origin.liveEvidence,false);assert.equal(nativeMetadata.origin.runId,'48238397312');
 const good=structuredClone(nativeMetadata.fixtures.japan),bad=[];
 const change=fn=>{const v=structuredClone(good);fn(v);bad.push(v);};
 for(const name of ['japanSharedLinksFixtures','japanDriveFixtures','japanDriveCountFixtures','japanDrivePageFillFixtures']){
  change(v=>{delete v[name];});change(v=>{v[name].runtimeSha=originalExact.runtimeSha;});
  change(v=>{v[name].reviewedManifestSha256=originalExact.manifestSha256;});change(v=>{v[name].passed=false;});
 }
 change(v=>{v.reviewedManifestSha256=europeExact.manifestSha256;});change(v=>{v.unbound=true;});
 change(v=>{v.japanDrivePageFillFixtures.pagination.report.checks.knownBeforeUnknown=false;});
 change(v=>{v.japanDrivePageFillFixtures.recovery.checks.unknownTotalPreserved=false;});
 parity('fixture',[[good,plan],...bad.map(v=>[v,plan])],[true,...bad.map(()=>false)]);
 const eu=structuredClone(nativeMetadata.fixtures.europe),old={...eu,runtimeSha:retained.runtimeSha,reviewedManifestSha256:europeExact.manifestSha256};
 parity('europeFixture',[[eu,plan],[old,plan],[{...eu,allPhotosPassed:false},plan],[{...eu,passed:false},plan]],[true,false,false,false]);
});

test('combined pricing proof preserves actual Europe projection and every protected pricing identity',()=>{
 const good=pricingProof(),bad=[],change=fn=>{const v=structuredClone(good);fn(v);bad.push(v);};
 assert.equal(servingPricingCompatibilityPassed(good,plan),true);
 for(const key of Object.keys(originals))change(v=>{v.europeLocalPricingProjection.originalPricingFiles[key]='0'.repeat(64);});
 change(v=>{v.europeLocalPricingProjection.europeProjection.runtimeSha=originalExact.runtimeSha;});
 change(v=>{v.europeLocalPricingProjection.europeProjection.georgiaPricingUnchanged=false;});
 change(v=>{v.europeLocalPricingProjection.europePricingUnchanged=false;});
 change(v=>{v.retainedPricingToServingDiffSha256=good.pricingToServingDiffSha256;});
 change(v=>{v.pricingToServingFiles.pop();});change(v=>{v.pricingToServingDiffSha256=retained.pricingToServingDiffSha256;});
 parity('pricing',[[good,plan],...bad.map(v=>[v,plan])],[true,...bad.map(()=>false)]);
});

test('both live reports remain mandatory with exact unsorted owner route, source48, cursor, icon and unknown-total protection',()=>{
 const good=evidence(),bad=[],change=fn=>{const v=structuredClone(good);fn(v);bad.push(v);};
 for(const name of ['japanDrive','japanSharedLinks']){
  change(v=>{v[name+'Required']=false;});change(v=>{delete v[name+'Report'];});
  change(v=>{v[name+'ReportSha256']='0'.repeat(64);});change(v=>{v[name+'Report']+='\n';});
 }
 for(const mutate of [r=>{r.city='Владивосток';},r=>{r.queries[0].url+='&sort=totalRub';},r=>{r.queries[0].sourcePageSize=24;},
  r=>{r.queries[0].sourceReads=9;},r=>{r.queries[0].sourceFresh=false;},r=>{r.queries[0].total=24;},
  r=>{r.queries[0].countSummary={total:24,lowerBound:true};},r=>{r.browserObservations[0].iconRows=23;},
  r=>{r.continuation.cursorMatched=false;},r=>{r.continuation.uniqueIds=47;},r=>{r.continuation.rows=47;},
  r=>{r.nonce='0'.repeat(32);},r=>{r.generationManifestSha256='0'.repeat(64);},r=>{r.oracleSha256='0'.repeat(64);},
  r=>{r.interactionTimings[1].method='goto-to-correct-visible-cards';},r=>{r.apiRequests=21;},r=>{r.siteRequests=241;},r=>{r.elapsedMs=180001;}]){
  const r=driveLive();mutate(r);bad.push(evidence(sharedLive(),r));
 }
 const foreign=sharedLive();foreign.release=retained.runtimeSha;bad.push(evidence(foreign));
 const slow=driveLive();slow.elapsedMs=170000;slow.interactionTimings[1].elapsedMs=120000;
 const all=[good,evidence(sharedLive(),slow),...bad],expected=[true,true,...bad.map(()=>false)];
 assert.deepEqual(all.map(v=>japanDrivePageFillEuropeLiveEvidencePassed(v,binding)),expected);
 assert.deepEqual(host({checks:{live:all.map(v=>[v,{...plan,...binding},binding.oracleSha256])}}).live,expected);
});

test('both actual workflow selectors enable Japan count, page filling, drive and shared links alongside Europe',async()=>{
 for(const file of ['.github/workflows/verify-china-photo-code.yml','.github/workflows/catalog-next-china-photo-release.yml']){
  const source=await fs.readFile(root+file,'utf8'),start=source.indexOf('        id: photo_scope\n');assert(start>=0);
  const body=/node --input-type=module <<'JS'\n([\s\S]*?)^          JS$/m.exec(source.slice(start))?.[1];assert(body);
  const run=body.split('\n').map(line=>line.replace(/^          /,'')).join('\n')
   .replace("import fs from 'node:fs';",`const lines=[];const fs={readFileSync:()=>${JSON.stringify(JSON.stringify(plan))},appendFileSync:(_file,line)=>lines.push(line)};`)
   +'\nprocess.stdout.write(lines.join(""));';
  const r=spawnSync(process.execPath,['--input-type=module','-e',run],{cwd:root,encoding:'utf8',timeout:20000});
  assert.equal(r.status,0,r.stderr||r.stdout);
  const outputs=Object.fromEntries(r.stdout.trim().split('\n').map(line=>line.split('=')));
  assert.equal(outputs.scope,'catalog-europe-local-v1');
  for(const name of ['japan_shared_links_required','japan_drive_required','japan_drive_count_required','japan_drive_page_fill_required'])assert.equal(outputs[name],'true',file+' '+name);
  assert.equal(outputs.georgia_recommendations_required,'false');assert.equal(outputs.georgia_gallery_required,'false');
  const preparation=source.indexOf(file.includes('/verify-')?'      - name: Test the native runtime and every required check for its reviewed scope':'      - name: Build the verified source and check its image roundtrip');
  for(const name of ['Verify Japan shared links and readable filter themes with real components','Verify Japan drive classification and filter sharing with real components',
   'Verify Japan filtered count and drivetrain icons with real components','Verify ordinary Japan page filling on the exact candidate before host contact',
   'Verify Japan neutral recovery on the exact page-fill candidate','Verify saved EUROPE catalog and detail with controlled real components']){
   const index=source.indexOf('      - name: '+name+'\n');assert(index>=0&&index<preparation,name);
   const end=source.indexOf('\n      - ',index+1),step=source.slice(index,end<0?undefined:end);
   assert.match(step,/set -euo pipefail/);assert.doesNotMatch(step,/continue-on-error|\|\| true/);
  }
 }
});
