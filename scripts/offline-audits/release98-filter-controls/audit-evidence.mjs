import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {verifyChinaImageStorageProof} from './frozen-source/scripts/catalog-next/build-release-image.mjs';
import {servingPricingCompatibilityPassed} from './frozen-source/scripts/catalog-next/serving-compatibility.mjs';
import {selectionSocialPreviewFixtureProofPassed,readSelectionSocialPreviewFixtures} from './frozen-source/scripts/catalog-next/selection-social-preview-browser.mjs';
import {japanMiniRelatedCountLiveAcceptancePassed} from './frozen-source/scripts/catalog-next/japan-mini-related-count-live.mjs';
import {selectionUsabilityLiveAcceptancePassed} from './frozen-source/scripts/catalog-next/selection-usability-live.mjs';
import {japanChassisReliabilityLiveAcceptancePassed} from './frozen-source/scripts/catalog-next/japan-chassis-reliability-live.mjs';
import {checkedJapanPhotoRetryEvidence} from './frozen-source/scripts/catalog-next/japan-photo-retry-proof.mjs';
import {checkedJapanServerTimingObservation,checkedTerminalAppImageCleanupReport} from './frozen-source/scripts/catalog-next/release-ssh.mjs';
import {japanChassisPublicDtoSourceProofPassed} from './frozen-source/scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import {japanDetailFilterStabilitySourceProofPassed} from './frozen-source/scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {catalogFilterControlsUiSourceProofPassed} from './frozen-source/scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';
import {japanChassisFixtureCompatibilitySourceProofPassed} from './frozen-source/scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import * as policies from './frozen-source/scripts/catalog-next/japan-stability-code-scope.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const need=(condition,name)=>assert(condition,'offline_release_'+name);
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const natural=v=>Number.isSafeInteger(v)&&v>=0;
const dt=v=>{const n=Date.parse(v);need(typeof v==='string'&&Number.isFinite(n),'timestamp');return n;};
globalThis.fetch=()=>{throw Error('offline_release_network_forbidden');};

export const policyExpected=Object.freeze({
 japanA4Power160ContinuationRequired:true,japanAdmittedPricingRequired:true,japanBrandDirectoryRequired:true,
 japanExactCountRequired:false,japanLiteralFamilyRequired:true,japanNumericCountRequired:true,
 japanNumericLabelOnlyRequired:true,japanObservedTimingRequired:true,japanPowerOrderRequired:true,
 japanPriceSortRequired:true,japanRubPriceDisplayRequired:true,japanSanctionsUiRequired:true,
 japanSourceBoundedIncrementalRequired:false,japanSourceCountRequired:true,japanSourceNamesRequired:true,
 japanSourcePriceOrderRequired:true,japanSourceSelectionRequired:true
});
const ZERO=['sourceRequests','generationRestores','priceCalculations','generationWrites','encyclopediaWrites','otherMarketWrites','deletions'];
const AUX=['china-crm-collection-controls-report.json','japan-photo-retry-browser-report.json','japan-pagination24-browser-report.json',
 'japan-filter-directory-browser-report.json','japan-legacy-redirect-browser-report.json','japan-model-controls-ready-browser-report.json',
 'catalog-short-results-layout-report.json','japan-price-sort-browser-report.json','japan-exact-count-browser-report.json',
 'japan-brand-directory-retry-browser-report.json','japan-catalog-city-report.json'];
const names={
 cycle:'catalog-next-china-photo-release-report.json',
 photo:'catalog-next-japan-photo-retry-report.json',
 mini:'catalog-next-japan-mini-related-count-live.json',
 nbox:'catalog-next-selection-usability-live.json',
 fit:'catalog-next-japan-chassis-reliability-live.json',
 image:'image-receipt.json',storage:'image-storage-proof.json'
};
async function files(root){let out=[];for(const x of await fs.readdir(root,{withFileTypes:true})){const p=path.join(root,x.name);need(!x.isSymbolicLink(),'symlink');if(x.isDirectory())out.push(...await files(p));else if(x.isFile())out.push(p);}return out;}
export async function loadBundle(root){
 const all=await files(root), b={aux:{},raw:{}};
 for(const [key,name]of Object.entries(names)){
  const matches=all.filter(x=>path.basename(x)===name);need(matches.length===1,'unique_'+key);
  const raw=await fs.readFile(matches[0]);b.raw[key]=raw;b[key]=JSON.parse(raw);
 }
 for(const name of AUX){const p=all.filter(x=>path.basename(x)===name);need(p.length===1,'aux_unique');b.aux[name]=JSON.parse(await fs.readFile(p[0]));}
 return b;
}
export function auditBundle(b,e){
 const p=e.plan,c=b.cycle,i=b.image,s=b.storage,m=b.mini,n=b.nbox,f=b.fit,photo=b.photo;
 need(c.version===1&&c.kind==='china-code-cycle-v1'&&c.market==='china'&&c.completed===true&&c.published===true&&c.status==='accepted','cycle_accepted');
 need(c.runtimeSha===p.runtimeSha&&c.acceptedRuntimeSha===p.runtimeSha&&c.retainedRuntime===p.retainedRuntime,'cycle_runtime');
 need(c.acceptedGenerationId===e.generation.generationId&&c.generationManifestSha256===e.generation.generationManifestSha256
  &&c.sourceObservedAt===e.generation.sourceObservedAt&&c.sourceCursor===e.generation.sourceCursor,'preserved_generation');
 need(ZERO.every(k=>c[k]===0),'mutation_counters');
 need(c.leaseReleased===true&&c.retentionPreserved===true&&!c.hostCleanupPending&&!c.appImageCleanupPending&&!c.leaseReleasePending,'cycle_pending_cleanup_or_lease');
 need(!c.errorCode&&!c.stateStorageFailure&&!c.homePhaseTimingFailure&&!c.serverSpeedFailure,'cycle_error');
 need(c.hostCleanup?.completed===true&&natural(c.hostCleanup.retiredContainers)&&c.hostCleanup.retiredContainers<=1,'host_cleanup');
 if(c.hostCleanupBeforeReserve!==undefined)need(c.hostCleanupBeforeReserve.completed===true&&natural(c.hostCleanupBeforeReserve.retiredContainers)
  &&c.hostCleanupBeforeReserve.retiredContainers<=1&&natural(c.hostCleanupBeforeReserve.filesDeleted)&&natural(c.hostCleanupBeforeReserve.freedBytes),'prior_host_cleanup');
 for(const k of ['appImageCleanupBeforeReserve','appImageCleanup']){
  const v=checkedTerminalAppImageCleanupReport(c[k]);
  if(['removed','already_absent'].includes(v.status))need(v.runtimeSha!==p.runtimeSha&&v.runtimeSha!==p.retainedRuntime
   &&v.imageId!==c.imageId&&v.imageId!==e.retainedImage,'protected_image_cleanup');
 }
 need(c.acceptancePolicy===p.acceptancePolicy&&c.speedGateRequired===false&&c.speedPassed===null&&c.timingObserved===true,'timing_policy');
 need(i.version===1&&i.kind==='china-runtime-image-v1'&&i.market==='china'&&i.codeScope===p.codeScope,'image_schema');
 for(const k of ['runtimeSha','runtimeTree','retainedRuntime','runtimeDiffSha256','acceptancePolicy','countAcceptance','pricingRuntimeSha','pricingRuntimeTree'])need(i[k]===p[k],'image_'+k);
 need(equal([...i.runtimeFiles].sort(),[...p.runtimeFiles].sort())&&i.protectedPathsUnchanged===true,'image_source_scope');
 need(i.archiveRoundTripVerified===true&&i.activationAuthorized===false&&i.hostContacted===false&&i.privateDataIncluded===false,'image_boundaries');
 need(i.imageId===c.imageId&&/^sha256:[a-f0-9]{64}$/.test(i.imageId)&&i.platform==='linux/amd64','image_identity');
 need(natural(i.bytes)&&i.bytes>0&&digest(i.sha256)&&natural(i.sourceArchive?.bytes)&&i.sourceArchive.bytes>0&&digest(i.sourceArchive.sha256),'archive_identity');
 const sourceOk=p.runtimeSha==='f976a09b26befacb35c47ea2b2c23a43bed4b129'
  ?catalogFilterControlsUiSourceProofPassed(i.selectionSocialPreviewReviewedSource,p)
  :p.runtimeSha==='7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622'
  ?japanDetailFilterStabilitySourceProofPassed(i.selectionSocialPreviewReviewedSource,p)
  :p.runtimeSha==='69b4e127f79fd0428259a26bf9f84c42ebe91ce3'
  ?japanChassisPublicDtoSourceProofPassed(i.selectionSocialPreviewReviewedSource,p)
  :japanChassisFixtureCompatibilitySourceProofPassed(i.selectionSocialPreviewReviewedSource,p);
 need(sourceOk,'reviewed_source_proof');
 const compat=i.servingCompatibility;
 need(servingPricingCompatibilityPassed(compat,p),'pricing_compatibility');
 need(compat.version===1&&compat.kind==='china-serving-pricing-compatibility-v1'
  &&['runtimeSha','runtimeTree','pricingRuntimeSha','pricingRuntimeTree','pricingToServingDiffSha256'].every(k=>compat[k]===p[k])
  &&equal(compat.pricingToServingFiles,[...p.pricingToServingFiles].sort()),'pricing_binding');
 need(equal(compat.typeOnlyChecks,[{file:'apps/web/lib/catalog/offer-page-data.ts',emittedJavaScriptSha256:'7f8de1db3eae1862ad10a23a334a714fd2b6eb842abbabed98f687147e333a0f',compilerVersion:'5.9.3'}]),'pricing_type_only');
 verifyChinaImageStorageProof(s,{imageReceipt:i,imageReceiptSha256:hash(b.raw.image)});
 need(s.contentBytes===i.imageContentBytes&&s.unpackedBytes===i.imageUnpackedBytes,'storage_totals');
 need(selectionSocialPreviewFixtureProofPassed(i.selectionSocialPreviewFixtures,p),'fixture_proof');
 const actualPolicies=Object.fromEntries(Object.keys(policyExpected).map(k=>[k,policies[k](p)]));
 need(equal(actualPolicies,policyExpected),'all_17_policies');
 need(japanMiniRelatedCountLiveAcceptancePassed(m),'original_mini');
 need(m.release===p.runtimeSha&&m.generationManifestSha256===c.generationManifestSha256&&digest(m.oracleSha256),'mini_binding');
 checkedJapanServerTimingObservation(c.serverTiming,{runtimeSha:p.runtimeSha,nonce:m.nonce});
 const binding={runtimeSha:p.runtimeSha,nonceSha256:hash(m.nonce),oracleSha256:m.oracleSha256,
  generationManifestSha256:c.generationManifestSha256,startedAt:e.startedAt,finishedAt:e.completedAt};
 need(selectionUsabilityLiveAcceptancePassed(n,binding),'nbox');
 need(japanChassisReliabilityLiveAcceptancePassed(f,binding),'fit');
 need(dt(e.startedAt)<=dt(m.checkedAt)&&dt(m.checkedAt)<=dt(n.startedAt)&&dt(n.finishedAt)<=dt(f.startedAt)
  &&dt(f.finishedAt)<=dt(c.finishedAt)&&dt(c.finishedAt)<=dt(e.completedAt),'live_order');
 checkedJapanPhotoRetryEvidence(photo,{candidate:{runtimeSha:p.runtimeSha},nonce:m.nonce,oracleSha256:m.oracleSha256,codeScope:p.codeScope,
  startedAt:dt(e.startedAt),now:dt(e.completedAt),recoveryRequired:true});
 need(equal(JSON.parse(Buffer.from(photo.fixtureBase64,'base64')),b.aux['japan-photo-retry-browser-report.json']),'photo_fixture_binding');
 for(const [name,r]of Object.entries(b.aux)){
  need(r.passed===true,'aux_pass_'+name);
  if(Object.hasOwn(r,'runtimeSha'))need(r.runtimeSha===p.runtimeSha&&r.runtimeTree===p.runtimeTree,'aux_runtime_'+name);
  if(Object.hasOwn(r,'productionRequests'))need(r.productionRequests===0,'aux_production_'+name);
  if(Object.hasOwn(r,'supplierRequests'))need(r.supplierRequests===0,'aux_supplier_'+name);
  if(Object.hasOwn(r,'forbiddenTransportAttempts'))need(r.forbiddenTransportAttempts===0,'aux_transport_'+name);
 }
 return {passed:true,kind:'release98-evidence-cross-binding-v1',runtimeSha:p.runtimeSha,runtimeTree:p.runtimeTree,
  generationId:c.acceptedGenerationId,generationManifestSha256:c.generationManifestSha256,imageId:c.imageId,policyValues:actualPolicies,
  nonceSha256:hash(m.nonce),oracleSha256:m.oracleSha256,cycleFinishedAt:c.finishedAt,
  liveOrder:['MINI','N BOX','FIT'],nboxCodes:n.checks.directory[0].codesCount,fitCodes:f.checks.directory[0].codesCount,gs6Present:true,
  fixtureReports:Object.keys(i.selectionSocialPreviewFixtures.reports).length,
  fixtureCases:Object.values(i.selectionSocialPreviewFixtures.reports).reduce((x,r)=>x+r.caseCount,0),
  fixturePngs:Object.values(i.selectionSocialPreviewFixtures.reports).reduce((x,r)=>x+r.screenshotCount,0),
  leaseReleased:true,retentionPreserved:true,noPendingFlagsSet:true,sourceMutationCountersZero:true,
  limits:['Independent release98 auditor; historical release95 and release96 auditors remain separate.','Checks native exported reports; raw private accepted/intent/lease/host receipts, full oracle bytes and image.tar are not independently read.','Does not prove all-model live coverage, FIT filtered-list completeness, messenger delivery, or production staff authentication.']};
}
async function main(){
 need(process.argv.length===3,'arguments');const input=JSON.parse(await fs.readFile(process.argv[2]));
 need(input.plan.runtimeSha==='f976a09b26befacb35c47ea2b2c23a43bed4b129'
  &&input.plan.retainedRuntime==='7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622','fixed_successor');
 const bundle=await loadBundle(input.aggregateRoot), result=auditBundle(bundle,input);
 const actual=await readSelectionSocialPreviewFixtures({runtimeRoot:input.fixtureRuntimeRoot,plan:input.plan});
 const declared=JSON.parse(await fs.readFile(path.join(input.fixtureRoot,'selection-social-preview-fixture-proof.json')));
 need(equal(actual,declared)&&equal(actual,bundle.image.selectionSocialPreviewFixtures),'actual_fixture_image_binding');
 console.log(JSON.stringify({...result,fixtureProofSha256:hash(await fs.readFile(path.join(input.fixtureRoot,'selection-social-preview-fixture-proof.json')))}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?e.message:'offline_release_pure_validator_failed');process.exitCode=1;});

