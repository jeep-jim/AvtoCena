// Synthetic reports for validator mutation tests only. They are not live evidence.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as exact,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as retained,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS as paths,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_FILES as pricingFiles,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_DIFF as pricingDiff} from '../../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {JAPAN_DRIVE_LIVE_FLAGS as flags,japanDriveCatalogUrl,japanDriveUnfilteredCatalogUrl} from '../../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_SHARED_LINKS_LIVE_FLAGS as sharedFlags,JAPAN_SHARED_LINKS_CITY,
 JAPAN_SHARED_LINKS_LEGACY_URL,JAPAN_SHARED_LINKS_CANONICAL_URL,JAPAN_SHARED_LINKS_MULTI_CHASSIS,
 JAPAN_SHARED_LINKS_MULTI_LEGACY_URL,JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL,
 JAPAN_SHARED_LINKS_MULTI_LIVE_FLAGS as multiFlags} from '../../scripts/catalog-next/japan-shared-links-code-browser.mjs';
export const hash=raw=>createHash('sha256').update(raw).digest('hex');
export const runtimeSha=exact.runtimeSha,binding={runtimeSha,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),oracleSha256:'c'.repeat(64)};
export const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(k=>[k,exact[k]])),
 runtimeFiles:[...paths],pricingToServingFiles:[...pricingFiles],pricingToServingDiffSha256:pricingDiff};
const city='Новокузнецк';
export const nativeMetadata=JSON.parse(fs.readFileSync(new URL('../fixtures/japan-drive-page-fill-europe-native-ci.json',import.meta.url),'utf8'));
export function driveLive(){
 const report={version:1,kind:'japan-drive-live-v1',release:runtimeSha,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,
  oracleSha256:binding.oracleSha256,city,viewports:[390,1280],passed:true,...Object.fromEntries(flags.map(k=>[k,true])),
  driveCountIconPassed:true,driveContinuationPassed:true,ownerScenarioPassed:true,imagesBlocked:true,
  queries:['awd','fwd'].map((drive,i)=>({drive,url:japanDriveCatalogUrl(drive,runtimeSha),passed:true,rows:24,idsSha256:['d','e'][i].repeat(64),
   total:null,countSummary:null,hasMore:true,sourceState:'local_drive_selection',sourceScopeComplete:true,sourcePageSize:48,sourceReads:8,sourceFresh:true})),
  browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',rows:24,
   idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial',countLabel:'',sourceTotal:null,marketTotal:null,iconRows:24}))),
  continuation:{drive:'awd',width:1280,clicked:true,firstRows:24,rows:48,uniqueIds:48,firstIdsSha256:'d'.repeat(64),idsSha256:'f'.repeat(64),
   apiIdsSha256:'1'.repeat(64),retainedPrefix:true,apiPage:2,apiRows:24,nextPage:3,queryPreserved:true,cursorMatched:true,total:null,
   sourceScopeComplete:true,countLabel:'',sourceTotal:null,marketTotal:null,iconRows:48},
  productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:5,siteRequests:180,elapsedMs:12000,checkedAt:'2026-12-09T00:01:00.000Z'};
 report.interactionTimings=[
  {label:'initial',method:'goto-to-linked-cards',width:1280,url:japanDriveUnfilteredCatalogUrl(runtimeSha),elapsedMs:800,rows:24},
  ...[['awd','filter-click-to-correct-visible-cards','awd','d'],['fwd','goto-to-correct-visible-cards','fwd','e'],
   ['back','history-back-to-correct-visible-cards','awd','d'],['append','show-more-click-to-correct-visible-cards','awd','f']]
   .map(([label,method,drive,id])=>({label,method,width:1280,url:japanDriveCatalogUrl(drive,runtimeSha),elapsedMs:600,
    rows:label==='append'?48:24,idsSha256:id.repeat(64)}))];
 return report;
}
export function sharedLive(){return {version:1,kind:'japan-shared-links-live-v1',release:runtimeSha,nonce:binding.nonce,
 generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,
 legacyUrl:JAPAN_SHARED_LINKS_LEGACY_URL,canonicalUrl:JAPAN_SHARED_LINKS_CANONICAL_URL,city:JAPAN_SHARED_LINKS_CITY,
 grades:['3.5','4','4.5','5'],viewports:[390,1280],passed:true,...Object.fromEntries(sharedFlags.map(k=>[k,true])),
 firstPageRows:24,firstPageIdsSha256:'d'.repeat(64),sourceState:'source_incomplete',paginationCase:'source_incomplete',nextPagePassed:null,
 secondPageRows:null,multiChassis:{chassisCodes:[...JAPAN_SHARED_LINKS_MULTI_CHASSIS],legacyUrl:JAPAN_SHARED_LINKS_MULTI_LEGACY_URL,
 canonicalUrl:JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL,...Object.fromEntries(multiFlags.map(k=>[k,true])),
 firstPageRows:24,firstPageIdsSha256:'e'.repeat(64),sourceState:'source_incomplete',countCase:'unknown_preserved',total:null,
 browserObservations:[390,1280].map(width=>({width,rows:24,idsSha256:'e'.repeat(64),countStatus:'partial',displayValue:'RP6, RP7'}))},
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:10,siteRequests:80,elapsedMs:30000,
 checkedAt:'2026-12-09T00:01:00.000Z'};}
export function evidence(shared=sharedLive(),drive=driveLive()){
 return Object.fromEntries([['japanSharedLinks',shared],['japanDrive',drive]].flatMap(([name,report])=>{
  const raw=Buffer.from(JSON.stringify(report));return [[name+'Required',true],[name+'Report',raw.toString('base64')],[name+'ReportSha256',hash(raw)]];
 }));
}

export function pricingProof(){return {version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 pricingRuntimeSha:plan.pricingRuntimeSha,pricingRuntimeTree:plan.pricingRuntimeTree,pricingToServingDiffSha256:pricingDiff,
 pricingToServingFiles:[...pricingFiles],retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 europeLocalPricingProjection:structuredClone(nativeMetadata.pricingProjection)};}
