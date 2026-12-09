import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {deflateSync} from 'node:zlib';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY,EUROPE_LOCAL_RETAINED_RUNTIME,
  EUROPE_LOCAL_RETAINED_IMAGE,EUROPE_LOCAL_RETAINED_SERVING_PLAN,EUROPE_LOCAL_EXACT_SOURCE_PROOF,
  EUROPE_LOCAL_CODE_PATHS,EUROPE_LOCAL_REVIEWED_FILES,europeLocalBindingReady,isEuropeLocalProfile,
  europeLocalSourceProofPassed,checkedEuropeLocalTarget,checkedEuropeServerTimingObservation}
  from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {checkedEuropePreservedTargets,europeLocalLiveAcceptancePassed,europeLocalFixtureProofPassed,
  readEuropeLocalFixtures,EUROPE_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {checkedEuropeLiveSearch,europeLiveDetailPathMatches,selectEuropeLivePricedDetail}
  from '../scripts/catalog-next/europe-local-live.mjs';
import {checkedChinaCodePreflight} from '../scripts/catalog-next/daily-release.mjs';
import {createChinaState,validateChinaCodeTransition} from '../scripts/catalog-next/china-state.mjs';
import {servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';
import {verifyChinaImageRuntime} from '../scripts/catalog-next/build-release-image.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as frozenServingPlan}
  from '../scripts/catalog-next/japan-drive-page-fill-europe-binding.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const copy=value=>structuredClone(value);
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const digest=value=>hash(JSON.stringify(ordered(value)));
const empty=()=>({found:false,etag:null,sha256:null,value:null});
const at='2026-12-09T10:00:00.000Z',checkedAt='2026-12-09T10:00:01.000Z',acceptedAt='2026-12-09T10:00:02.000Z';
const target={generationId:'gen_europe_123_1',manifestSha256:'a'.repeat(64)};
const preserved=Object.fromEntries([['Korea','korea'],['Uae','uae'],['Green','green'],['Georgia','georgia']]
  .map(([name,market],i)=>['preserved'+name+'Target',{generationId:'gen_'+market+'_456_1',manifestSha256:hash('saved '+i)}]));
const binding={runtimeSha:'b'.repeat(40),nonce:'c'.repeat(32),generationManifestSha256:'d'.repeat(64),
  oracleSha256:'e'.repeat(64),europeTarget:target,...preserved};
const profile=()=>copy(frozenServingPlan);
const timing={timingPolicy:EUROPE_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true};
function liveReport(bound=binding){return {version:1,kind:'europe-local-browser-v1',codeScope:EUROPE_LOCAL_CODE_SCOPE,
  release:bound.runtimeSha,nonce:bound.nonce,generationManifestSha256:bound.generationManifestSha256,
  oracleSha256:bound.oracleSha256,europeTarget:bound.europeTarget,...checkedEuropePreservedTargets(bound),...timing,passed:true,
  catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,identityPassed:true,
  readOnlyBrowserFence:true,generationPinnedPassed:true,allPhotosPassed:true,galleryImageCount:40,galleryViewports:[390,1440],
  productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:10,siteRequests:80,
  elapsedMs:180000,checkedAt};}

test('Europe binds one reviewed successor and cannot borrow a foreign runtime, pricing policy or source proof',()=>{
  assert.equal(europeLocalBindingReady(),true);
  assert.equal(isEuropeLocalProfile(profile()),true);
  assert.equal(checkedCatalogCodeScope(profile()),EUROPE_LOCAL_CODE_SCOPE);
  assert.equal(hash(JSON.stringify(EUROPE_LOCAL_REVIEWED_FILES)),EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(europeLocalSourceProofPassed(EUROPE_LOCAL_EXACT_SOURCE_PROOF,profile()),true);
  for(const changes of [{runtimeSha:'0'.repeat(40)},{runtimeTree:'f'.repeat(40)},{runtimeDiffSha256:'0'.repeat(64)},
    {retainedRuntime:'f'.repeat(40)},{acceptancePolicy:'uae-functional-observed-timing-v1'},
    {countAcceptance:'japan-source-count-v1'},{runtimeFiles:[]},{runtimeFiles:[...EUROPE_LOCAL_CODE_PATHS,'apps/web/lib/data.ts']}]){
    assert.equal(isEuropeLocalProfile({...profile(),...changes}),false);
    assert.throws(()=>checkedCatalogCodeScope({...profile(),...changes}));
  }
  assert.equal(europeLocalSourceProofPassed({...EUROPE_LOCAL_EXACT_SOURCE_PROOF,borrowed:true},profile()),false);
  assert.equal(servingPricingCompatibilityPassed({protectedPricingPathsUnchanged:true},profile()),false);
  const shared=EUROPE_LOCAL_REVIEWED_FILES.find(row=>row.path==='apps/web/lib/catalog/live-business-pricing.ts');
  const proof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:profile().runtimeSha,runtimeTree:profile().runtimeTree,
    pricingToServingDiffSha256:profile().pricingToServingDiffSha256,pricingToServingFiles:[...profile().pricingToServingFiles].sort(),
    pricingRuntimeSha:EUROPE_LOCAL_RETAINED_SERVING_PLAN.pricingRuntimeSha,
    pricingRuntimeTree:EUROPE_LOCAL_RETAINED_SERVING_PLAN.pricingRuntimeTree,
    retainedPricingToServingDiffSha256:EUROPE_LOCAL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
    europeLocalPricingProjection:{version:1,kind:'europe-local-pricing-projection-v1',runtimeSha:profile().runtimeSha,
      retainedRuntime:EUROPE_LOCAL_RETAINED_RUNTIME,reviewedManifestSha256:EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,
      sharedPricingOriginalSha256:shared.beforeSha256,formulasUnchanged:true,chinaPricingUnchanged:true,
      koreaPricingUnchanged:true,uaePricingUnchanged:true,greenPricingUnchanged:true,georgiaPricingUnchanged:true,encyclopediaBytesPreserved:true}};
  assert.equal(servingPricingCompatibilityPassed(proof,profile()),true);
  for(const changes of [{version:2},{kind:'uae-serving-pricing-compatibility-v1'},
    {pricingToServingDiffSha256:'0'.repeat(64)},{pricingToServingFiles:proof.pricingToServingFiles.slice(1)}])
    assert.equal(servingPricingCompatibilityPassed({...proof,...changes},profile()),false);
  for(const field of ['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
    'greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved'])
    assert.equal(servingPricingCompatibilityPassed({...proof,europeLocalPricingProjection:{...proof.europeLocalPricingProjection,[field]:false}},profile()),false,field);
  assert.equal(servingPricingCompatibilityPassed(proof,{...profile(),codeScope:'catalog-uae-local-v1'}),false);
});

test('Europe target and all four neighboring targets remain exact, typed market identities',()=>{
  assert.deepEqual(checkedEuropeLocalTarget({manifestSha256:target.manifestSha256,generationId:target.generationId}),target);
  assert.deepEqual(checkedEuropePreservedTargets(preserved),preserved);
  for(const [field,cut] of Object.entries(preserved)){
    const absent=copy(preserved);delete absent[field];assert.throws(()=>checkedEuropePreservedTargets(absent));
    for(const changed of [{...cut,generationId:target.generationId},{...cut,manifestSha256:'bad'},{...cut,path:'/tmp/arbitrary'}])
      assert.throws(()=>checkedEuropePreservedTargets({...preserved,[field]:changed}));
  }
  for(const changed of [{...target,generationId:'gen_uae_123_1'},{...target,manifestSha256:'a'},
    {...target,root:'/private/other'},null])assert.throws(()=>checkedEuropeLocalTarget(changed));
  const id='a'.repeat(24);
  for(const pathname of ['/cars/offer/'+id,'/cars/offer/'+id+'/toyota-corolla-2022'])assert(europeLiveDetailPathMatches(pathname,id));
  for(const pathname of ['/cars/offer/'+id+'0','/cars/offer/'+id+'/../other','/cars/offer/'+id+'/bad%2fpath',
    '/cars/offer/'+id+'/slug/other'])assert.equal(europeLiveDetailPathMatches(pathname,id),false);
});

test('live search keeps supplier inventory, including old, unknown-year, powerful and unpriced rows',()=>{
  const item={id:hash('mobile_de_open:12345').slice(0,24),sourceOfferId:'12345',market:'europe',paidMobilede:true,
    make:'Toyota',year:2022,totalRub:null,powerHp:700,galleryImageCount:40,
    preparedEuropeSelection:{version:1,generationId:target.generationId,city:'Новокузнецк'}};
  const good={ok:true,generationId:target.generationId,preparedEurope:{...target,sourceObservedAt:at},total:1,items:[item]};
  for(const year of [1886,1990,2014,2022,2027,0,null,undefined]){
    const value={...good,items:[{...item,year}]};assert.equal(checkedEuropeLiveSearch(value,target),value);
  }
  for(const changes of [{sourceOfferId:'99999'},{paidMobilede:false},{market:'uae'},{year:2022.5},{galleryImageCount:-1},
    {preparedEuropeSelection:{...item.preparedEuropeSelection,city:'Москва'}}])
    assert.throws(()=>checkedEuropeLiveSearch({...good,items:[{...item,...changes}]},target));
  assert.throws(()=>checkedEuropeLiveSearch({...good,stale:true},target));
  assert.throws(()=>checkedEuropeLiveSearch({...good,items:[item,item]},target));
  assert.throws(()=>checkedEuropeLiveSearch({...good,items:[]},target));
  assert.deepEqual(checkedEuropeLiveSearch({...good,items:[]},target,{allowEmpty:true}).items,[]);
  const priced={...item,totalRub:1000000};assert.equal(selectEuropeLivePricedDetail([item,priced]),priced);
  assert.equal(selectEuropeLivePricedDetail([{...priced,galleryImageCount:1}]),undefined);
  assert.equal(selectEuropeLivePricedDetail([{...priced,year:1970}]),undefined);
});

test('live browser acceptance binds all galleries, city price, China oracle and four neighbors without a speed veto',()=>{
  assert.equal(europeLocalLiveAcceptancePassed(liveReport(),binding),true);
  for(const key of ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','identityPassed',
    'readOnlyBrowserFence','generationPinnedPassed','allPhotosPassed','passed','timingObserved'])
    assert.equal(europeLocalLiveAcceptancePassed({...liveReport(),[key]:false},binding),false,key);
  for(const changes of [{productionMutations:1},{directSupplierApiRequests:1},{unexpectedRequests:1},{apiRequests:5},
    {apiRequests:33},{siteRequests:257},{elapsedMs:240001},{galleryImageCount:1},{galleryViewports:[1440]},
    {release:'0'.repeat(40)},{nonce:'1'.repeat(32)},{oracleSha256:'0'.repeat(64)},
    {generationManifestSha256:'0'.repeat(64)},{europeTarget:{...target,manifestSha256:'f'.repeat(64)}},
    {speedPassed:true},{kind:'uae-local-browser-v1'},{codeScope:'catalog-uae-local-v1'},
    {timingPolicy:'uae-functional-observed-timing-v1'}])
    assert.equal(europeLocalLiveAcceptancePassed({...liveReport(),...changes},binding),false,JSON.stringify(changes));
  for(const [field,cut] of Object.entries(preserved))
    assert.equal(europeLocalLiveAcceptancePassed({...liveReport(),[field]:{...cut,manifestSha256:'f'.repeat(64)}},binding),false,field);
  assert.equal(europeLocalLiveAcceptancePassed(liveReport(),{...binding,startedAt:acceptedAt}),false);
  assert.equal(europeLocalLiveAcceptancePassed(liveReport(),{...binding,finishedAt:at}),false);
  const observation={version:1,kind:'europe-server-timing-observation-v1',release:binding.runtimeSha,nonce:binding.nonce,
    ...timing,broadServerBenchmarkExecuted:false,healthSeconds:99,baselineSha256:'32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'};
  assert.deepEqual(checkedEuropeServerTimingObservation(observation,binding),observation);
  for(const change of [{speedPassed:true},{broadServerBenchmarkExecuted:true},{nonce:'1'.repeat(32)},
    {kind:'uae-server-timing-observation-v1'},{healthSeconds:-1}])
    assert.throws(()=>checkedEuropeServerTimingObservation({...observation,...change},binding));
});

// A valid small PNG isolates the fixture reader's byte/dimension binding. It is
// deliberately not a browser screenshot and is never used in release evidence.
function png(width){
  const crc=raw=>{let n=0xffffffff;for(const b of raw){n^=b;for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);}return(n^0xffffffff)>>>0;};
  const chunk=(type,payload)=>{const body=Buffer.concat([Buffer.from(type),payload]),size=Buffer.alloc(4),sum=Buffer.alloc(4);
    size.writeUInt32BE(payload.length);sum.writeUInt32BE(crc(body));return Buffer.concat([size,body,sum]);};
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(1,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc(1+width*3))),chunk('IEND',Buffer.alloc(0))]);
}

test('fixture reader binds report and screenshots to the exact runtime and requires the uncapped gallery witness',async t=>{
  const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'europe-fixture-binding-'));
  t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
  const directory=path.join(runtimeRoot,'artifacts/europe-local');await fs.mkdir(directory,{recursive:true});
  const report={version:1,kind:'europe-local-reader-browser-v1',mode:'controlled-runtime-fixture',passed:true,
    runtimeSha:profile().runtimeSha,runtimeTree:profile().runtimeTree,viewports:[390,1440],cases:6,screenshots:4,externalRequests:0,
    catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,allYearsPassed:true,
    retainedMarketsPassed:true,identityPassed:true,overflowPassed:true,allPhotosPassed:true};
  for(const name of EUROPE_FIXTURE_SCREENSHOTS)await fs.writeFile(path.join(directory,name),png(Number(name.split('-')[0])));
  const write=value=>fs.writeFile(path.join(directory,'report.json'),JSON.stringify(value));
  await write(report);const proof=await readEuropeLocalFixtures({runtimeRoot,plan:profile()});
  assert.equal(europeLocalFixtureProofPassed(proof,profile()),true);assert.equal(proof.allPhotosPassed,true);
  assert.equal(proof.reportSha256,hash(JSON.stringify(report)));
  assert.equal(europeLocalLiveAcceptancePassed(proof,binding),false);
  for(const changes of [{runtimeSha:EUROPE_LOCAL_RETAINED_RUNTIME},{runtimeTree:'f'.repeat(40)},
    {mode:'production'},{allPhotosPassed:false},{externalRequests:1},{kind:'uae-local-reader-browser-v1'}]){
    await write({...report,...changes});await assert.rejects(readEuropeLocalFixtures({runtimeRoot,plan:profile()}),/europe_code_browser_report/);
  }
  await write(report);await fs.writeFile(path.join(directory,EUROPE_FIXTURE_SCREENSHOTS[0]),png(1440));
  await assert.rejects(readEuropeLocalFixtures({runtimeRoot,plan:profile()}),/europe_code_browser_screenshot/);
});

test('Python independently requires the same Europe live evidence and rejects changed neighboring cuts',()=>{
  const file=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
  const script=String.raw`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin);r,p,o=v['report'],v['plan'],v['oracle'];assert m.europe_live_passed(r,p,o)
for key in ('catalogPassed','sameCityDetailPassed','generationPinnedPassed','readOnlyBrowserFence','allPhotosPassed'):
 assert not m.europe_live_passed(dict(r,**{key:False}),p,o),key
for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests'):
 assert not m.europe_live_passed(dict(r,**{key:1}),p,o),key
for field in ('europeTarget','preservedKoreaTarget','preservedUaeTarget','preservedGreenTarget','preservedGeorgiaTarget'):
 assert not m.europe_live_passed(dict(r,**{field:dict(r[field],manifestSha256='f'*64)}),p,o),field
 missing=dict(r);del missing[field];assert not m.europe_live_passed(missing,p,o),field
for changed in ({'galleryImageCount':1},{'galleryViewports':[1440]},{'kind':'uae-local-browser-v1'},
 {'timingPolicy':m.UAE_LOCAL_TIMING_POLICY},{'oracleSha256':'0'*64},{'speedPassed':True}):
 assert not m.europe_live_passed(dict(r,**changed),p,o),changed
print('PASS')`;
  const result=spawnSync('python3',['-I','-B','-c',script,file],{input:JSON.stringify({report:liveReport(),plan:binding,oracle:binding.oracleSha256}),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

function chinaRetainedFixture({retainedRuntime='1'.repeat(40),imageId='sha256:'+'4'.repeat(64)}={}){
  const pricingRuntimeSha='3'.repeat(40),sourceObservedAt='2026-12-08T09:00:00.000Z';
  const manifestRaw=Buffer.from(JSON.stringify({kind:'china-local-generation-v1',market:'china',generationId:'gen_china_100_1',
    runtimeSha:pricingRuntimeSha,prepared:true,rows:42,source:{supplierLatestVerified:true,cursor:100,sourceObservedAt}}));
  const current={market:'china',generationId:'gen_china_100_1',owner:{runId:'100',attempt:'1',revision:'7'.repeat(40)},
    receiptSha256:hash('retained private receipt'),sourceDescriptorSha256:hash('retained source'),generationManifestSha256:hash(manifestRaw),
    sourceCursor:100,sourceObservedAt,runtimeSha:retainedRuntime,pricingRuntimeSha,imageId};
  const nonce='a'.repeat(32),oldAcceptedAt='2026-12-08T10:00:00.000Z';
  const receipt=Buffer.from(JSON.stringify({version:1,kind:'china-host-acceptance-v1',release:current.runtimeSha,
    pricingRuntimeSha,generationId:current.generationId,imageId,generationManifestSha256:current.generationManifestSha256,
    privateGenerationReceiptSha256:current.receiptSha256,sourceDescriptorSha256:current.sourceDescriptorSha256,
    sourceCursor:current.sourceCursor,sourceObservedAt,nonce,acceptedAt:oldAcceptedAt,retainedContainerId:'7'.repeat(64),
    browser:{release:retainedRuntime,nonce,passed:true,functionalPassed:true,speedPassed:true,
      reportSha256:hash('retained browser'),speedReportSha256:hash('retained speed'),detailsReportSha256:hash('retained details')}}));
  current.proof={kind:'china-accepted-proof-v1',hostReceiptBase64:receipt.toString('base64'),hostReceiptSha256:hash(receipt)};
  const state={version:1,kind:'china-accepted-state-v1',market:'china',revision:1,current,rollback:null,pending:null,
    commit:{nonce,intentSha256:hash('retained intent'),previousETag:null,previousStateSha256:null,acceptedAt:oldAcceptedAt}};
  const previous={found:true,etag:'"accepted-1"',sha256:digest(state),value:state};
  const oracle={version:1,kind:'local-native-reader-http-expectations-v1',runtimeSha:retainedRuntime,pricingRuntimeSha,
    expectedGeneration:current.generationId,generationManifestSha256:current.generationManifestSha256,
    syntheticExpectations:true,httpVerified:false,cases:Array.from({length:8},(_,i)=>({name:'retained-case-'+i,
      path:'/api/catalog/search?market=china&page='+(i+1),total:42,ids:['8'.repeat(24)],totalRub:[1000000]}))};
  const oracleRaw=Buffer.from(JSON.stringify(oracle));
  const names=['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'];
  const preflight={previousPlanSha256:hash('retained plan'),previousOracleSha256:hash(oracleRaw),
    generationBytes:manifestRaw.length+600,availableDiskBytes:1000000000,generationManifestBase64:manifestRaw.toString('base64'),
    acceptanceBase64:oracleRaw.toString('base64'),generationFiles:names.map(name=>({name,
      bytes:name==='GENERATION.json'?manifestRaw.length:100,sha256:name==='GENERATION.json'?hash(manifestRaw):hash(name),
      compressedBytes:50,compressedSha256:hash('compressed '+name)})),europeTarget:copy(target),...copy(preserved)};
  return {current,previous,oracle,preflight};
}

test('Europe code preflight preserves the saved China oracle, data and four exact neighboring cuts',()=>{
  const f=chinaRetainedFixture(),next='2'.repeat(40);
  const checked=checkedChinaCodePreflight(f.preflight,f.current,next,{includeEurope:true,includeManifestBytes:true});
  assert.deepEqual(checked.oracle,{...f.oracle,runtimeSha:next});
  assert.deepEqual(checked.generationFiles,f.preflight.generationFiles);
  assert.equal(hash(checked.generationManifestBytes),f.current.generationManifestSha256);
  assert.deepEqual(checked.europeTarget,target);assert.deepEqual(checkedEuropePreservedTargets(checked),preserved);
  for(const field of ['europeTarget',...Object.keys(preserved)]){
    const missing=copy(f.preflight);delete missing[field];
    assert.throws(()=>checkedChinaCodePreflight(missing,f.current,next,{includeEurope:true}));
    const foreign=copy(f.preflight);foreign[field]={generationId:'gen_china_100_1',manifestSha256:'a'.repeat(64)};
    assert.throws(()=>checkedChinaCodePreflight(foreign,f.current,next,{includeEurope:true}));
  }
  for(const mutate of [value=>{value.previousOracleSha256=hash('other');},
    value=>{value.generationFiles[0].sha256=hash('other');},
    value=>{const oracle=JSON.parse(Buffer.from(value.acceptanceBase64,'base64'));oracle.expectedGeneration='gen_china_999_1';
      const raw=Buffer.from(JSON.stringify(oracle));value.acceptanceBase64=raw.toString('base64');value.previousOracleSha256=hash(raw);}]){
    const changed=copy(f.preflight);mutate(changed);
    assert.throws(()=>checkedChinaCodePreflight(changed,f.current,next,{includeEurope:true}),/china_daily_release_code_/);
  }
  const {proof,...before}=f.current,candidate={...before,runtimeSha:next,imageId:'sha256:'+'5'.repeat(64)};
  assert.deepEqual(validateChinaCodeTransition(candidate,f.current),candidate);
  for(const change of [{sourceCursor:101},{sourceObservedAt:at},{receiptSha256:hash('other')},
    {sourceDescriptorSha256:hash('other')},{generationManifestSha256:hash('other')},{pricingRuntimeSha:'f'.repeat(40)}])
    assert.throws(()=>validateChinaCodeTransition({...candidate,...change},f.current),/china_state_code_update_data_identity/);
});

function memoryStateStorage(previous){
  const values=new Map([['accepted',copy(previous)]]);let serial=0;
  return {async read(name){return copy(values.get(name)??empty());},
    async compareAndSwap(name,expected,value){assert.equal((values.get(name)??empty()).etag,expected.etag);
      values.set(name,{found:true,etag:'"test-'+(++serial)+'"',sha256:digest(value),value:copy(value)});}};
}
async function reservedEuropeCodeUpdate(){
  const f=chinaRetainedFixture({retainedRuntime:EUROPE_LOCAL_RETAINED_RUNTIME,imageId:EUROPE_LOCAL_RETAINED_IMAGE});
  const {proof,...previous}=f.current,candidate={...previous,runtimeSha:profile().runtimeSha,imageId:'sha256:'+'5'.repeat(64)};
  const storage=memoryStateStorage(f.previous),state=createChinaState({storage,now:()=>at});
  const lease=await state.acquireLease({previous:empty(),owner:{runId:'200',attempt:'1',revision:'9'.repeat(40)},
    nonce:binding.nonce,expiresAt:'2026-12-09T11:00:00.000Z'});
  const reserved=await state.reserve({lease,previous:f.previous,previousIntent:empty(),candidate,transition:'code-update'});
  return {...f,candidate,storage,state,lease,...reserved};
}
function europeCodeEvidence(f,change=()=>{}){
  const bound={...binding,runtimeSha:f.candidate.runtimeSha,generationManifestSha256:f.candidate.generationManifestSha256};
  const speed=liveReport(bound);
  const details={version:1,kind:'europe-code-browser-details-v1',passed:true,release:bound.runtimeSha,nonce:bound.nonce,
    generationManifestSha256:bound.generationManifestSha256,...timing,retainedChinaOraclePassed:true,
    unrelatedBrowserBenchmarksExecuted:false,oracleSha256:bound.oracleSha256,europeTarget:target,...copy(preserved),
    retainedKoreaPointerPassed:true,retainedUaePointerPassed:true,retainedGreenPointerPassed:true,retainedGeorgiaPointerPassed:true};
  const receipt={version:1,kind:'china-host-acceptance-v1',release:f.candidate.runtimeSha,pricingRuntimeSha:f.candidate.pricingRuntimeSha,
    generationId:f.candidate.generationId,imageId:f.candidate.imageId,generationManifestSha256:f.candidate.generationManifestSha256,
    privateGenerationReceiptSha256:f.candidate.receiptSha256,sourceDescriptorSha256:f.candidate.sourceDescriptorSha256,
    sourceCursor:f.candidate.sourceCursor,sourceObservedAt:f.candidate.sourceObservedAt,nonce:bound.nonce,acceptedAt,
    retainedContainerId:'7'.repeat(64),transition:'code-update',codeScope:EUROPE_LOCAL_CODE_SCOPE,acceptancePolicy:EUROPE_LOCAL_TIMING_POLICY,
    previousAcceptedETag:f.previous.etag,previousAcceptedStateSha256:f.previous.sha256,retainedRuntimeSha:f.current.runtimeSha,
    retainedImageId:f.current.imageId,europeTarget:target,...copy(preserved)};
  change({speed,details,receipt});
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  Object.assign(details,{precedingSpeedReportSha256:hash(browserSpeedBytes),
    europeReportBase64:details.europeReportBase64??browserSpeedBytes.toString('base64'),
    europeReportSha256:details.europeReportSha256??hash(browserSpeedBytes)});
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  receipt.browser={release:receipt.release,nonce:receipt.nonce,passed:true,functionalPassed:true,...timing,
    reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes])),speedReportSha256:hash(browserSpeedBytes),
    detailsReportSha256:hash(browserDetailsBytes)};
  const raw=Buffer.from(JSON.stringify(receipt));
  return {hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw),browserSpeedBytes,browserDetailsBytes};
}

test('a Europe code commit retains exact China generation and rollback while accepting its own target evidence',async()=>{
  const f=await reservedEuropeCodeUpdate();
  const result=await f.state.commit({lease:f.lease,intent:f.intent,reservation:f.reservation,evidence:europeCodeEvidence(f)});
  assert.deepEqual(result.accepted.value.rollback,f.current);assert.equal(result.intent.value.status,'committed');
  const accepted=result.accepted.value.current;
  for(const key of ['generationId','receiptSha256','sourceDescriptorSha256','generationManifestSha256','sourceCursor','sourceObservedAt','pricingRuntimeSha','owner'])
    assert.deepEqual(accepted[key],f.current[key],key);
  assert.equal(accepted.runtimeSha,profile().runtimeSha);
  const receipt=JSON.parse(Buffer.from(accepted.proof.hostReceiptBase64,'base64'));
  assert.deepEqual(checkedEuropePreservedTargets(receipt),preserved);assert.deepEqual(receipt.europeTarget,target);
});

test('Europe state commit rejects foreign profile, report bytes, China oracle and every changed neighboring cut',async t=>{
  assert.equal(europeLocalBindingReady(),true,'negative reports must be tested against an otherwise accepted exact profile');
  const changes=[['foreign profile',({receipt})=>{receipt.acceptancePolicy='uae-functional-observed-timing-v1';}],
    ['China oracle',({details})=>{details.oracleSha256=hash('foreign oracle');}],
    ['China retained check',({details})=>{details.retainedChinaOraclePassed=false;}],
    ['gallery truncation',({speed})=>{speed.allPhotosPassed=false;}],
    ['foreign embedded report',({details})=>{details.europeReportBase64=Buffer.from('{}').toString('base64');}],
    ['embedded report hash',({details})=>{details.europeReportSha256=hash('other');}],
    ...Object.entries(preserved).flatMap(([field,cut])=>[
      [field+' in live report',({speed})=>{speed[field]={...cut,manifestSha256:'f'.repeat(64)};}],
      [field+' in details',({details})=>{details[field]={...cut,manifestSha256:'f'.repeat(64)};}],
    ])];
  for(const [name,change] of changes)await t.test(name,async()=>{
    const f=await reservedEuropeCodeUpdate(),before=await f.storage.read('accepted');
    await assert.rejects(f.state.commit({lease:f.lease,intent:f.intent,reservation:f.reservation,evidence:europeCodeEvidence(f,change)}),
      /china_state_(europe_code_receipt|speed_report_binding|europe_timing_report_binding)/);
    assert.deepEqual(await f.storage.read('accepted'),before);
  });
  await t.test('raw report hash',async()=>{
    const f=await reservedEuropeCodeUpdate(),evidence=europeCodeEvidence(f),before=await f.storage.read('accepted');
    evidence.browserDetailsBytes=Buffer.concat([evidence.browserDetailsBytes,Buffer.from(' ')]);
    await assert.rejects(f.state.commit({lease:f.lease,intent:f.intent,reservation:f.reservation,evidence}),/china_state_report_hashes/);
    assert.deepEqual(await f.storage.read('accepted'),before);
  });
});

test('Europe image admission rejects foreign source tuples before touching Git or the image builder',async()=>{
  for(const changes of [{runtimeSha:'f'.repeat(40)},{acceptancePolicy:'uae-functional-observed-timing-v1'},
    {runtimeFiles:['apps/web/lib/catalog/unreviewed.ts']}]){
    let calls=0;
    await assert.rejects(verifyChinaImageRuntime({runtimeRoot:process.cwd(),plan:{...profile(),...changes},
      execute:async()=>{calls++;throw Error('unexpected build capability');}}),/china_image_(acceptance_policy|runtime_file_list)/);
    assert.equal(calls,0);
  }
});

test('Europe workflow runs its controlled browser proof before the single image producer and publication',async()=>{
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
  const steps=workflow.split(/\n      - /).slice(1);
  const locate=command=>{const matches=steps.map((text,index)=>({text,index})).filter(row=>row.text.includes(command));
    assert.equal(matches.length,1,command);return matches[0];};
  const runs=step=>step.text.match(/^        if: (.+)$/m)?.[1].split(/\s+\|\|\s+/)
    .some(clause=>clause===`steps.photo_scope.outputs.scope == '${EUROPE_LOCAL_CODE_SCOPE}'`);
  const fixture=locate('node --import tsx tests/browser/europe-local-reader.mjs');
  const build=locate('scripts/catalog-next/code-entry.mjs --build'),restore=locate('scripts/catalog-next/restore-photo-image.mjs --run');
  const publish=locate('scripts/catalog-next/code-entry.mjs --run');
  assert(runs(fixture));assert.deepEqual([build,restore].filter(runs),[build]);
  assert(fixture.index<build.index&&build.index<publish.index);
  assert.match(fixture.text,/readEuropeLocalFixtures/);
  assert.doesNotMatch(fixture.text,/continue-on-error|\|\|\s*(?:true|:)/);
});
