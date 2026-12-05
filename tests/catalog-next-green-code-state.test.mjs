import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState,inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {GREEN_LOCAL_CODE_SCOPE,GREEN_LOCAL_TIMING_POLICY,GREEN_LOCAL_RETAINED_RUNTIME,GREEN_LOCAL_RETAINED_IMAGE,
  GREEN_LOCAL_EXACT_SOURCE_PROOF,greenLocalBindingReady} from '../scripts/catalog-next/green-local-code-scope.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const empty=()=>({found:false,etag:null,sha256:null,value:null});
const owner=runId=>({runId:String(runId),attempt:'1',revision:'1'.repeat(40)});
const target={generationId:'gen_green_1002_1',manifestSha256:'a'.repeat(64)};
const preservedKoreaTarget={generationId:'gen_korea_1000_1',manifestSha256:'b'.repeat(64)};
const preservedUaeTarget={generationId:'gen_uae_1000_1',manifestSha256:'c'.repeat(64)};
const greenBundledKnowledge={version:1,kind:'green-accepted-bundled-knowledge-v1',runtimeSha:GREEN_LOCAL_RETAINED_RUNTIME,
  runtimeTree:'7cd6380a11f4daf812974b06b44cc3aa0cb81248',imageId:GREEN_LOCAL_RETAINED_IMAGE,
  gitInventorySha256:'752a8de8b87408f32efb735bb87549cecc161da6b1973630461b686935fc5cac',receiptSha256:'d'.repeat(64),
  files:143,bytes:10000,verifiedArchiveFiles:157,verifiedArchiveBytes:20000,archivesRead:6,
  rootFilesystemReadOnly:false,mountOverridesPresent:false,filesystemEqualityVerified:true};
const oldAt='2026-12-05T01:00:00.000Z',at='2026-12-05T02:00:00.000Z',nonce='2'.repeat(32);
function storage(){const objects=new Map(),writes=[];let sequence=0;return {objects,writes,
  async read(name){return structuredClone(objects.get(name)??empty());},
  async compareAndSwap(name,previous,value){
    const actual=objects.get(name)??empty();assert.equal(actual.etag,previous.etag);assert.equal(actual.found,previous.found);
    writes.push({name,value:structuredClone(value)});objects.set(name,{found:true,etag:'"fixture-'+(++sequence)+'"',
      sha256:hash(JSON.stringify(ordered(value))),value:structuredClone(value)});
  }};}
function evidence(reference,token,acceptedAt,{previous,change,changeReceipt,greenRows=2}={}){
  const code=Boolean(previous),timing={timingPolicy:GREEN_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true};
  let speed=code?{version:1,kind:'green-local-browser-v1',codeScope:GREEN_LOCAL_CODE_SCOPE,release:reference.runtimeSha,
    nonce:token,generationManifestSha256:reference.generationManifestSha256,oracleSha256:'e'.repeat(64),greenTarget:target,
    ...timing,passed:true,catalogPassed:true,filterPassed:true,paginationPassed:true,backNavigationPassed:true,
    emptyComplete:greenRows===0,detailCase:greenRows===0?'not_applicable_complete_empty':'priced',sameCityDetailPassed:greenRows===0?null:true,
    identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,productionMutations:0,directSupplierApiRequests:0,
    unexpectedRequests:0,apiRequests:6,siteRequests:30,elapsedMs:1000,checkedAt:acceptedAt}:
    {release:reference.runtimeSha,passed:true,browserPassed:true,speedGuard:{passed:true}};
  let details={version:1,kind:code?'green-code-browser-details-v1':'china-browser-details-v1',release:reference.runtimeSha,
    nonce:token,generationManifestSha256:reference.generationManifestSha256,passed:true,
    ...(code?{...timing,oracleSha256:speed.oracleSha256,greenTarget:target,preservedKoreaTarget,preservedUaeTarget,
      retainedKoreaPointerPassed:true,retainedUaePointerPassed:true,retainedChinaOraclePassed:true,unrelatedBrowserBenchmarksExecuted:false}:{})};
  change?.(speed,details);
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  details.precedingSpeedReportSha256=hash(browserSpeedBytes);
  if(code)Object.assign(details,{greenReportSha256:hash(browserSpeedBytes),greenReport:browserSpeedBytes.toString('base64')});
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  const receipt={version:1,kind:'china-host-acceptance-v1',release:reference.runtimeSha,pricingRuntimeSha:reference.pricingRuntimeSha,
    generationId:reference.generationId,generationManifestSha256:reference.generationManifestSha256,
    privateGenerationReceiptSha256:reference.receiptSha256,sourceDescriptorSha256:reference.sourceDescriptorSha256,
    sourceCursor:reference.sourceCursor,sourceObservedAt:reference.sourceObservedAt,imageId:reference.imageId,
    nonce:token,acceptedAt,retainedContainerId:'f'.repeat(64),browser:{release:reference.runtimeSha,nonce:token,passed:true,
      functionalPassed:true,...(code?timing:{speedPassed:true}),speedReportSha256:hash(browserSpeedBytes),
      detailsReportSha256:hash(browserDetailsBytes),reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))},
    ...(code?{transition:'code-update',codeScope:GREEN_LOCAL_CODE_SCOPE,acceptancePolicy:GREEN_LOCAL_TIMING_POLICY,
      retainedRuntimeSha:GREEN_LOCAL_RETAINED_RUNTIME,retainedImageId:GREEN_LOCAL_RETAINED_IMAGE,
      previousAcceptedETag:previous.etag,previousAcceptedStateSha256:previous.sha256,greenTarget:target,preservedKoreaTarget,preservedUaeTarget,
      greenRows,greenBundledKnowledge:structuredClone(greenBundledKnowledge)}:{})};
  changeReceipt?.(receipt);
  const raw=Buffer.from(JSON.stringify(receipt));return {hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw),
    browserSpeedBytes,browserDetailsBytes};
}

for(const greenRows of [2,0])test('actual Green commit binds both preserved markets and honest empty evidence: rows='+greenRows,async()=>{
  assert(greenLocalBindingReady(),'publication test requires the exact reviewed Green runtime binding');
  const saved=storage(),seed=createChinaState({storage:saved,now:()=>oldAt});
  const reference={market:'china',generationId:'gen_china_1001_1',owner:owner(1001),receiptSha256:hash('receipt'),
    sourceDescriptorSha256:hash('source'),generationManifestSha256:hash('manifest'),sourceCursor:10,
    sourceObservedAt:'2026-12-04T00:00:00.000Z',runtimeSha:GREEN_LOCAL_RETAINED_RUNTIME,
    pricingRuntimeSha:'6'.repeat(40),imageId:GREEN_LOCAL_RETAINED_IMAGE};
  const initialLease=await seed.acquireLease({previous:empty(),owner:owner(1001),nonce:'1'.repeat(32),expiresAt:'2026-12-05T01:20:00.000Z'});
  await seed.commit({lease:initialLease,...await seed.reserve({lease:initialLease,previous:empty(),previousIntent:empty(),candidate:reference}),
    evidence:evidence(reference,'1'.repeat(32),oldAt)});
  await seed.releaseLease({lease:initialLease});
  const state=createChinaState({storage:saved,now:()=>at}),previous=await state.read('accepted');
  const lease=await state.acquireLease({previous:await state.read('lease'),owner:owner(1002),nonce,expiresAt:'2026-12-05T02:20:00.000Z'});
  const candidate={...reference,runtimeSha:GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,imageId:'sha256:'+'7'.repeat(64)};
  const reserved=await state.reserve({lease,previous,previousIntent:await state.read('intent'),candidate,transition:'code-update'});
  const snapshots={accepted:await state.read('accepted'),intent:await state.read('intent')},writes=saved.writes.length;
  for(const change of [(speed)=>{speed.sameCityDetailPassed=false;},(speed)=>{speed.greenTarget={...target,manifestSha256:'8'.repeat(64)};},
    (_speed,details)=>{details.preservedKoreaTarget={...preservedKoreaTarget,manifestSha256:'9'.repeat(64)};},
    (_speed,details)=>{details.retainedKoreaPointerPassed=false;},
    (_speed,details)=>{details.preservedUaeTarget={...preservedUaeTarget,manifestSha256:'8'.repeat(64)};},
    (_speed,details)=>{details.retainedUaePointerPassed=false;},
    (speed)=>{speed.emptyComplete=greenRows!==0;speed.detailCase=greenRows===0?'priced':'not_applicable_complete_empty';speed.sameCityDetailPassed=greenRows===0?true:null;},
    (speed)=>{speed.directSupplierApiRequests=1;}]){
    await assert.rejects(()=>state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,change,greenRows})}));
    assert.equal(saved.writes.length,writes);assert.deepEqual(await state.read('accepted'),snapshots.accepted);
    assert.deepEqual(await state.read('intent'),snapshots.intent);
  }
  for(const changeReceipt of [receipt=>{delete receipt.greenBundledKnowledge;},
    receipt=>{receipt.greenBundledKnowledge.mountOverridesPresent=true;},
    receipt=>{receipt.greenBundledKnowledge.filesystemEqualityVerified=false;},
    receipt=>{receipt.greenBundledKnowledge.verifiedArchiveFiles=156;}]){
    await assert.rejects(()=>state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,changeReceipt,greenRows})}));
    assert.equal(saved.writes.length,writes);assert.deepEqual(await state.read('accepted'),snapshots.accepted);
    assert.deepEqual(await state.read('intent'),snapshots.intent);
  }
  const result=await state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,greenRows})});
  assert.equal(inspectChinaPublicationState(result).status,'resolved');
  assert.equal(result.accepted.value.current.runtimeSha,GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(result.accepted.value.current.generationId,reference.generationId);
  assert.equal(result.accepted.value.current.pricingRuntimeSha,reference.pricingRuntimeSha);
  assert.equal(result.accepted.value.rollback.runtimeSha,GREEN_LOCAL_RETAINED_RUNTIME);
});
