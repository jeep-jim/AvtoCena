import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState,inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE,GEORGIA_LOCAL_TIMING_POLICY} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_RETAINED_RUNTIME as GEORGIA_LOCAL_RETAINED_RUNTIME,
 GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE as GEORGIA_LOCAL_RETAINED_IMAGE,
 GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF as GEORGIA_LOCAL_EXACT_SOURCE_PROOF,
 georgiaRecommendationsBindingReady as georgiaLocalBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_LIVE_FLAGS} from '../scripts/catalog-next/georgia-recommendations-browser.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const empty=()=>({found:false,etag:null,sha256:null,value:null});
const owner=runId=>({runId:String(runId),attempt:'1',revision:'1'.repeat(40)});
const target={generationId:'gen_georgia_1002_1',manifestSha256:'a'.repeat(64)};
const preservedKoreaTarget={generationId:'gen_korea_1000_1',manifestSha256:'b'.repeat(64)};
const preservedUaeTarget={generationId:'gen_uae_1000_1',manifestSha256:'c'.repeat(64)};
const preservedGreenTarget={generationId:'gen_green_1000_1',manifestSha256:'9'.repeat(64)};
const georgiaBundledKnowledge={version:1,kind:'georgia-accepted-bundled-knowledge-v1',runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  runtimeTree:'7cd6380a11f4daf812974b06b44cc3aa0cb81248',imageId:GEORGIA_LOCAL_RETAINED_IMAGE,
  gitInventorySha256:'1eddf3a52c8c65d9b608e3784389d025750da28123f49c1010d804080775c393',receiptSha256:'d'.repeat(64),
  files:250,bytes:10000,verifiedArchiveFiles:270,verifiedArchiveBytes:20000,archivesRead:7,
  rootFilesystemReadOnly:false,mountOverridesPresent:false,filesystemEqualityVerified:true};
const oldAt='2026-12-05T01:00:00.000Z',at='2026-12-05T02:00:00.000Z',nonce='2'.repeat(32);
function storage(){const objects=new Map(),writes=[];let sequence=0;return {objects,writes,
  async read(name){return structuredClone(objects.get(name)??empty());},
  async compareAndSwap(name,previous,value){
    const actual=objects.get(name)??empty();assert.equal(actual.etag,previous.etag);assert.equal(actual.found,previous.found);
    writes.push({name,value:structuredClone(value)});objects.set(name,{found:true,etag:'"fixture-'+(++sequence)+'"',
      sha256:hash(JSON.stringify(ordered(value))),value:structuredClone(value)});
  }};}
function evidence(reference,token,acceptedAt,{previous,change,changeReceipt,georgiaRows=2}={}){
  const code=Boolean(previous),timing={timingPolicy:GEORGIA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true};
  let speed=code?{version:1,kind:'georgia-local-browser-v1',codeScope:GEORGIA_LOCAL_CODE_SCOPE,release:reference.runtimeSha,
    nonce:token,generationManifestSha256:reference.generationManifestSha256,oracleSha256:'e'.repeat(64),georgiaTarget:target,
    ...timing,passed:true,catalogPassed:true,filterPassed:true,paginationPassed:true,backNavigationPassed:true,
    emptyComplete:georgiaRows===0,detailCase:georgiaRows===0?'not_applicable_complete_empty':'priced',sameCityDetailPassed:georgiaRows===0?null:true,
    identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,productionMutations:0,directSupplierApiRequests:0,
    unexpectedRequests:0,apiRequests:6,siteRequests:30,elapsedMs:1000,checkedAt:acceptedAt}:
    {release:reference.runtimeSha,passed:true,browserPassed:true,speedGuard:{passed:true}};
  let details={version:1,kind:code?'georgia-code-browser-details-v1':'china-browser-details-v1',release:reference.runtimeSha,
    nonce:token,generationManifestSha256:reference.generationManifestSha256,passed:true,
    ...(code?{...timing,oracleSha256:speed.oracleSha256,georgiaTarget:target,preservedKoreaTarget,preservedUaeTarget,preservedGreenTarget,
      retainedKoreaPointerPassed:true,retainedUaePointerPassed:true,retainedGreenPointerPassed:true,retainedChinaOraclePassed:true,unrelatedBrowserBenchmarksExecuted:false}:{})};
  if(code){
    const report={version:1,kind:'georgia-recommendations-live-v1',release:reference.runtimeSha,nonce:token,
      generationManifestSha256:reference.generationManifestSha256,oracleSha256:speed.oracleSha256,georgiaTarget:target,
      city:'Владивосток',viewports:[390,1440],passed:true,...Object.fromEntries(GEORGIA_RECOMMENDATIONS_LIVE_FLAGS.map(key=>[key,true])),
      crossMarketCase:'available_saved',otherMarketsPassed:true,timingObserved:true,speedGateRequired:false,speedPassed:null,
      productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:6,siteRequests:8,elapsedMs:1000,checkedAt:acceptedAt,
      observations:[390,1440].map(width=>({width,currentId:'own-current',sameModelIds:['own-same'],marketIds:['own-other'],
        crossMarketGroups:[{market:'china',itemsIds:['china-other']}],crossMarketCase:'available_saved',savedCrossNavigationCandidates:1,
        ownCardNavigationPassed:true,crossCardNavigationPassed:true,backPassed:true,pricePassed:true,cityPassed:true,identityPassed:true,pageErrors:0,browserResponses:1})),
      allowedRequests:Array.from({length:8},(_,i)=>({origin:'https://avtocena.com',method:'GET',api:i<6,path:i<6?'/api/catalog/recommendations':'/_next/static/example.js'})),
      screenshots:[390,1440].map(width=>({name:width+'-recommendations.png',width,bytes:32,sha256:'d'.repeat(64)}))};
    const raw=Buffer.from(JSON.stringify(report));
    Object.assign(details,{georgiaRecommendationsRequired:true,georgiaRecommendationsReport:raw.toString('base64'),georgiaRecommendationsReportSha256:hash(raw)});
  }
  change?.(speed,details);
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  details.precedingSpeedReportSha256=hash(browserSpeedBytes);
  if(code)Object.assign(details,{georgiaReportSha256:hash(browserSpeedBytes),georgiaReport:browserSpeedBytes.toString('base64')});
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  const receipt={version:1,kind:'china-host-acceptance-v1',release:reference.runtimeSha,pricingRuntimeSha:reference.pricingRuntimeSha,
    generationId:reference.generationId,generationManifestSha256:reference.generationManifestSha256,
    privateGenerationReceiptSha256:reference.receiptSha256,sourceDescriptorSha256:reference.sourceDescriptorSha256,
    sourceCursor:reference.sourceCursor,sourceObservedAt:reference.sourceObservedAt,imageId:reference.imageId,
    nonce:token,acceptedAt,retainedContainerId:'f'.repeat(64),browser:{release:reference.runtimeSha,nonce:token,passed:true,
      functionalPassed:true,...(code?timing:{speedPassed:true}),speedReportSha256:hash(browserSpeedBytes),
      detailsReportSha256:hash(browserDetailsBytes),reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))},
    ...(code?{transition:'code-update',codeScope:GEORGIA_LOCAL_CODE_SCOPE,acceptancePolicy:GEORGIA_LOCAL_TIMING_POLICY,
      retainedRuntimeSha:GEORGIA_LOCAL_RETAINED_RUNTIME,retainedImageId:GEORGIA_LOCAL_RETAINED_IMAGE,
      previousAcceptedETag:previous.etag,previousAcceptedStateSha256:previous.sha256,georgiaTarget:target,preservedKoreaTarget,preservedUaeTarget,preservedGreenTarget,
      georgiaRows,georgiaBundledKnowledge:structuredClone(georgiaBundledKnowledge)}:{})};
  changeReceipt?.(receipt);
  const raw=Buffer.from(JSON.stringify(receipt));return {hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw),
    browserSpeedBytes,browserDetailsBytes};
}

for(const unavailable of [false,true]){const georgiaRows=2;test('recommendations commit requires its own live proof and preserves neighbor isolation: unavailable='+unavailable,async()=>{
  assert(georgiaLocalBindingReady(),'publication test requires the exact reviewed Georgia runtime binding');
  const saved=storage(),seed=createChinaState({storage:saved,now:()=>oldAt});
  const reference={market:'china',generationId:'gen_china_1001_1',owner:owner(1001),receiptSha256:hash('receipt'),
    sourceDescriptorSha256:hash('source'),generationManifestSha256:hash('manifest'),sourceCursor:10,
    sourceObservedAt:'2026-12-04T00:00:00.000Z',runtimeSha:GEORGIA_LOCAL_RETAINED_RUNTIME,
    pricingRuntimeSha:'6'.repeat(40),imageId:GEORGIA_LOCAL_RETAINED_IMAGE};
  const initialLease=await seed.acquireLease({previous:empty(),owner:owner(1001),nonce:'1'.repeat(32),expiresAt:'2026-12-05T01:20:00.000Z'});
  await seed.commit({lease:initialLease,...await seed.reserve({lease:initialLease,previous:empty(),previousIntent:empty(),candidate:reference}),
    evidence:evidence(reference,'1'.repeat(32),oldAt)});
  await seed.releaseLease({lease:initialLease});
  const state=createChinaState({storage:saved,now:()=>at}),previous=await state.read('accepted');
  const lease=await state.acquireLease({previous:await state.read('lease'),owner:owner(1002),nonce,expiresAt:'2026-12-05T02:20:00.000Z'});
  const candidate={...reference,runtimeSha:GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,imageId:'sha256:'+'7'.repeat(64)};
  const reserved=await state.reserve({lease,previous,previousIntent:await state.read('intent'),candidate,transition:'code-update'});
  const snapshots={accepted:await state.read('accepted'),intent:await state.read('intent')},writes=saved.writes.length;
  for(const change of [(speed)=>{speed.sameCityDetailPassed=false;},(speed)=>{speed.georgiaTarget={...target,manifestSha256:'8'.repeat(64)};},
    (_speed,details)=>{details.preservedKoreaTarget={...preservedKoreaTarget,manifestSha256:'9'.repeat(64)};},
    (_speed,details)=>{details.retainedKoreaPointerPassed=false;},
    (_speed,details)=>{details.preservedUaeTarget={...preservedUaeTarget,manifestSha256:'8'.repeat(64)};},
    (_speed,details)=>{details.retainedUaePointerPassed=false;},
    (_speed,details)=>{details.preservedGreenTarget={...preservedGreenTarget,manifestSha256:'8'.repeat(64)};},
    (_speed,details)=>{details.retainedGreenPointerPassed=false;},
    (speed)=>{speed.emptyComplete=georgiaRows!==0;speed.detailCase=georgiaRows===0?'priced':'not_applicable_complete_empty';speed.sameCityDetailPassed=georgiaRows===0?true:null;},
    (speed)=>{speed.directSupplierApiRequests=1;},
    (_speed,details)=>{delete details.georgiaRecommendationsRequired;},
    (_speed,details)=>{delete details.georgiaRecommendationsReport;},
    (_speed,details)=>{details.georgiaRecommendationsReportSha256='f'.repeat(64);},
    ...[report=>{report.release=GEORGIA_LOCAL_RETAINED_RUNTIME;},report=>{report.nonce='f'.repeat(32);},
      report=>{report.georgiaTarget={...target,generationId:'gen_georgia_999_1'};},report=>{report.publicDtoPassed=false;},
      report=>{report.observations[0].pageErrors=1;},report=>{report.screenshots=[];},report=>{report.failure={code:'failed'};},
      report=>{report.allowedRequests[0].path='/api/private';}].map(alter=>(_speed,details)=>{
        const report=JSON.parse(Buffer.from(details.georgiaRecommendationsReport,'base64'));alter(report);
        const raw=Buffer.from(JSON.stringify(report));details.georgiaRecommendationsReport=raw.toString('base64');details.georgiaRecommendationsReportSha256=hash(raw);
      })]){
    await assert.rejects(()=>state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,change,georgiaRows})}));
    assert.equal(saved.writes.length,writes);assert.deepEqual(await state.read('accepted'),snapshots.accepted);
    assert.deepEqual(await state.read('intent'),snapshots.intent);
  }
  for(const changeReceipt of [receipt=>{delete receipt.georgiaBundledKnowledge;},
    receipt=>{receipt.georgiaBundledKnowledge.mountOverridesPresent=true;},
    receipt=>{receipt.georgiaBundledKnowledge.filesystemEqualityVerified=false;},
    receipt=>{receipt.georgiaBundledKnowledge.verifiedArchiveFiles=156;}]){
    await assert.rejects(()=>state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,changeReceipt,georgiaRows})}));
    assert.equal(saved.writes.length,writes);assert.deepEqual(await state.read('accepted'),snapshots.accepted);
    assert.deepEqual(await state.read('intent'),snapshots.intent);
  }
  const unavailableNeighbors=(_speed,details)=>{
    if(!unavailable)return;
    const report=JSON.parse(Buffer.from(details.georgiaRecommendationsReport,'base64'));
    report.crossMarketCase='no_available_saved_offer';report.otherMarketsPassed=null;
    for(const observation of report.observations){observation.crossMarketCase='no_available_saved_offer';observation.savedCrossNavigationCandidates=0;
      observation.crossCardNavigationPassed=null;observation.crossMarketGroups=[];}
    const raw=Buffer.from(JSON.stringify(report));details.georgiaRecommendationsReport=raw.toString('base64');details.georgiaRecommendationsReportSha256=hash(raw);
  };
  const result=await state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,georgiaRows,change:unavailableNeighbors})});
  assert.equal(inspectChinaPublicationState(result).status,'resolved');
  assert.equal(result.accepted.value.current.runtimeSha,GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(result.accepted.value.current.generationId,reference.generationId);
  assert.equal(result.accepted.value.current.pricingRuntimeSha,reference.pricingRuntimeSha);
  assert.equal(result.accepted.value.rollback.runtimeSha,GEORGIA_LOCAL_RETAINED_RUNTIME);
});

}
