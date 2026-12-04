import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState,inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {UAE_LOCAL_CODE_SCOPE,UAE_LOCAL_TIMING_POLICY,UAE_LOCAL_RETAINED_RUNTIME,UAE_LOCAL_RETAINED_IMAGE,
  UAE_LOCAL_EXACT_SOURCE_PROOF,uaeLocalBindingReady} from '../scripts/catalog-next/uae-local-code-scope.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const empty=()=>({found:false,etag:null,sha256:null,value:null});
const owner=runId=>({runId:String(runId),attempt:'1',revision:'1'.repeat(40)});
const target={generationId:'gen_uae_1002_1',manifestSha256:'a'.repeat(64)};
const preservedKoreaTarget={generationId:'gen_korea_1000_1',manifestSha256:'b'.repeat(64)};
const oldAt='2026-12-05T01:00:00.000Z',at='2026-12-05T02:00:00.000Z',nonce='2'.repeat(32);
function storage(){const objects=new Map(),writes=[];let sequence=0;return {objects,writes,
  async read(name){return structuredClone(objects.get(name)??empty());},
  async compareAndSwap(name,previous,value){
    const actual=objects.get(name)??empty();assert.equal(actual.etag,previous.etag);assert.equal(actual.found,previous.found);
    writes.push({name,value:structuredClone(value)});objects.set(name,{found:true,etag:'"fixture-'+(++sequence)+'"',
      sha256:hash(JSON.stringify(ordered(value))),value:structuredClone(value)});
  }};}
function evidence(reference,token,acceptedAt,{previous,change}={}){
  const code=Boolean(previous),timing={timingPolicy:UAE_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true};
  let speed=code?{version:1,kind:'uae-local-browser-v1',codeScope:UAE_LOCAL_CODE_SCOPE,release:reference.runtimeSha,
    nonce:token,generationManifestSha256:reference.generationManifestSha256,oracleSha256:'e'.repeat(64),uaeTarget:target,
    ...timing,passed:true,catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,
    identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,productionMutations:0,directSupplierApiRequests:0,
    unexpectedRequests:0,apiRequests:6,siteRequests:30,elapsedMs:1000,checkedAt:acceptedAt}:
    {release:reference.runtimeSha,passed:true,browserPassed:true,speedGuard:{passed:true}};
  let details={version:1,kind:code?'uae-code-browser-details-v1':'china-browser-details-v1',release:reference.runtimeSha,
    nonce:token,generationManifestSha256:reference.generationManifestSha256,passed:true,
    ...(code?{...timing,oracleSha256:speed.oracleSha256,uaeTarget:target,preservedKoreaTarget,
      retainedKoreaPointerPassed:true,retainedChinaOraclePassed:true,unrelatedBrowserBenchmarksExecuted:false}:{})};
  change?.(speed,details);
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  details.precedingSpeedReportSha256=hash(browserSpeedBytes);
  if(code)Object.assign(details,{uaeReportSha256:hash(browserSpeedBytes),uaeReportBase64:browserSpeedBytes.toString('base64')});
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  const receipt={version:1,kind:'china-host-acceptance-v1',release:reference.runtimeSha,pricingRuntimeSha:reference.pricingRuntimeSha,
    generationId:reference.generationId,generationManifestSha256:reference.generationManifestSha256,
    privateGenerationReceiptSha256:reference.receiptSha256,sourceDescriptorSha256:reference.sourceDescriptorSha256,
    sourceCursor:reference.sourceCursor,sourceObservedAt:reference.sourceObservedAt,imageId:reference.imageId,
    nonce:token,acceptedAt,retainedContainerId:'f'.repeat(64),browser:{release:reference.runtimeSha,nonce:token,passed:true,
      functionalPassed:true,...(code?timing:{speedPassed:true}),speedReportSha256:hash(browserSpeedBytes),
      detailsReportSha256:hash(browserDetailsBytes),reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))},
    ...(code?{transition:'code-update',codeScope:UAE_LOCAL_CODE_SCOPE,acceptancePolicy:UAE_LOCAL_TIMING_POLICY,
      retainedRuntimeSha:UAE_LOCAL_RETAINED_RUNTIME,retainedImageId:UAE_LOCAL_RETAINED_IMAGE,
      previousAcceptedETag:previous.etag,previousAcceptedStateSha256:previous.sha256,uaeTarget:target,preservedKoreaTarget}:{})};
  const raw=Buffer.from(JSON.stringify(receipt));return {hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw),
    browserSpeedBytes,browserDetailsBytes};
}

test('actual publication state commits UAE only with its live target and preserved Korea proof; rebound hashes cannot hide tampering',async()=>{
  assert(uaeLocalBindingReady(),'publication test requires the exact reviewed UAE runtime binding');
  const saved=storage(),seed=createChinaState({storage:saved,now:()=>oldAt});
  const reference={market:'china',generationId:'gen_china_1001_1',owner:owner(1001),receiptSha256:hash('receipt'),
    sourceDescriptorSha256:hash('source'),generationManifestSha256:hash('manifest'),sourceCursor:10,
    sourceObservedAt:'2026-12-04T00:00:00.000Z',runtimeSha:UAE_LOCAL_RETAINED_RUNTIME,
    pricingRuntimeSha:'6'.repeat(40),imageId:UAE_LOCAL_RETAINED_IMAGE};
  const initialLease=await seed.acquireLease({previous:empty(),owner:owner(1001),nonce:'1'.repeat(32),expiresAt:'2026-12-05T01:20:00.000Z'});
  await seed.commit({lease:initialLease,...await seed.reserve({lease:initialLease,previous:empty(),previousIntent:empty(),candidate:reference}),
    evidence:evidence(reference,'1'.repeat(32),oldAt)});
  await seed.releaseLease({lease:initialLease});
  const state=createChinaState({storage:saved,now:()=>at}),previous=await state.read('accepted');
  const lease=await state.acquireLease({previous:await state.read('lease'),owner:owner(1002),nonce,expiresAt:'2026-12-05T02:20:00.000Z'});
  const candidate={...reference,runtimeSha:UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,imageId:'sha256:'+'7'.repeat(64)};
  const reserved=await state.reserve({lease,previous,previousIntent:await state.read('intent'),candidate,transition:'code-update'});
  const snapshots={accepted:await state.read('accepted'),intent:await state.read('intent')},writes=saved.writes.length;
  for(const change of [(speed)=>{speed.sameCityDetailPassed=false;},(speed)=>{speed.uaeTarget={...target,manifestSha256:'8'.repeat(64)};},
    (_speed,details)=>{details.preservedKoreaTarget={...preservedKoreaTarget,manifestSha256:'9'.repeat(64)};},
    (_speed,details)=>{details.retainedKoreaPointerPassed=false;},(speed)=>{speed.directSupplierApiRequests=1;}]){
    await assert.rejects(()=>state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous,change})}));
    assert.equal(saved.writes.length,writes);assert.deepEqual(await state.read('accepted'),snapshots.accepted);
    assert.deepEqual(await state.read('intent'),snapshots.intent);
  }
  const result=await state.commit({lease,...reserved,evidence:evidence(candidate,nonce,at,{previous})});
  assert.equal(inspectChinaPublicationState(result).status,'resolved');
  assert.equal(result.accepted.value.current.runtimeSha,UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(result.accepted.value.current.generationId,reference.generationId);
  assert.equal(result.accepted.value.current.pricingRuntimeSha,reference.pricingRuntimeSha);
  assert.equal(result.accepted.value.rollback.runtimeSha,UAE_LOCAL_RETAINED_RUNTIME);
});
