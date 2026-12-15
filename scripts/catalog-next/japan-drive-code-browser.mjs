import {japanLifecycleFor} from './japan-first-results-select.mjs';
import {japanNationalBindingReady,JAPAN_NATIONAL_RUNTIME} from './japan-national-code-scope.mjs';
import {japanNationalBindingReady as japanCombinedBindingReady,JAPAN_NATIONAL_RUNTIME as JAPAN_COMBINED_RUNTIME} from './japan-national-successor-scope.mjs';
import {catalogIdentityBindingReady,CATALOG_IDENTITY_RUNTIME} from './catalog-identity-code-scope.mjs';
import {JAPAN_DRIVE_COMPLETE_MODE} from './japan-drive-complete-binding.mjs';
import {japanDriveCompleteBindingReady,JAPAN_DRIVE_COMPLETE_RUNTIME} from './japan-drive-complete-code-scope.mjs';
import {japanDriveSpeedBindingReady,JAPAN_DRIVE_SPEED_RUNTIME} from './japan-drive-speed-code-scope.mjs';
import {catalogAwdBindingReady,CATALOG_AWD_RUNTIME} from './catalog-brand-model-awd-code-scope.mjs';
import {catalogRailBindingReady,CATALOG_RAIL_RUNTIME} from './catalog-rail-code-scope.mjs';
import {catalogBrandModelBindingReady,CATALOG_BRAND_MODEL_RUNTIME} from './catalog-brand-model-code-scope.mjs';
import {catalogRecoveryBindingReady,CATALOG_RECOVERY_RUNTIME} from './catalog-recovery-code-scope.mjs';
import {europeModelSearchSpeedBindingReady,EUROPE_MODEL_SEARCH_SPEED_RUNTIME} from './europe-model-search-speed-code-scope.mjs';
import {japanDrivePageFillEuropeBindingReady,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF} from './japan-drive-page-fill-europe-code-scope.mjs';
import {europeModelSearchBindingReady,EUROPE_MODEL_SEARCH_RUNTIME} from './europe-model-search-code-scope.mjs';
import {japanDriveCountBindingReady,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF} from './japan-drive-count-code-scope.mjs';
import {japanDrivePageFillBindingReady,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF} from './japan-drive-page-fill-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {isJapanDriveFamilyProfile as isJapanDriveProfile,japanDriveFamilyExactSourceProof} from './georgia-gallery-code-scope.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const need=(value,code)=>{if(!value)throw Error('japan_drive_browser_'+code);};
export const JAPAN_DRIVE_CITY='Владивосток';
export const JAPAN_DRIVE_PAGE_FILL_CITY='Новокузнецк';
// Filled only with the immutable combined native binding before source sealing.
// A pending observer cannot add COUNT acceptance to an older released runtime.
export const JAPAN_DRIVE_SCALAR_COUNT_RUNTIME='bd4dd6dd48fa4fc7525f5f2c8952320eb67394a6';
export function japanDriveScalarCountLiveRuntime(runtimeSha){
 return typeof JAPAN_DRIVE_SCALAR_COUNT_RUNTIME==='string'&&/^[a-f0-9]{40}$/.test(JAPAN_DRIVE_SCALAR_COUNT_RUNTIME)
  &&europeModelSearchBindingReady()&&runtimeSha===EUROPE_MODEL_SEARCH_RUNTIME&&runtimeSha===JAPAN_DRIVE_SCALAR_COUNT_RUNTIME;
}
export const JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH=hash(JSON.stringify({city:JAPAN_DRIVE_PAGE_FILL_CITY,drive:'awd',market:'japan'}));
export function japanDriveScalarCountApiUrl(){return '/api/catalog/search?'+new URLSearchParams({market:'japan',drive:'awd',city:JAPAN_DRIVE_PAGE_FILL_CITY,countOnly:'1'});}
const scalarKeys=(value,keys)=>object(value)&&same(Object.keys(value).sort(),[...keys].sort());
const scalarDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
 &&Number(value.slice(0,4))>=1&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
/** One ordinary COUNT observation. It must prove the selected membership;
 * loaded cards, an upper bound, zero and a refusal cannot satisfy this check. */
export function japanDriveScalarCountApiPassed(value){
 try{
  if(!scalarKeys(value,['url','httpStatus','mimeCategory','bodySha256','checkedAt','total','countIncomplete','itemRows','countSummary'])
   ||value.url!==japanDriveScalarCountApiUrl()||value.httpStatus!==200||value.mimeCategory!=='json'||!digest(value.bodySha256)
   ||!scalarDate(value.checkedAt)||!Number.isSafeInteger(value.total)||value.total<48||value.countIncomplete!==false||value.itemRows!==0)return false;
  const summary=value.countSummary,proof=summary?.countProof;
  return scalarKeys(summary,['total','stale','observedAt','upperBound','countProof'])&&summary.total===value.total&&summary.stale===false
   &&summary.upperBound===false&&scalarDate(summary.observedAt)&&Date.parse(summary.observedAt)<=Date.parse(value.checkedAt)
   &&Date.parse(value.checkedAt)-Date.parse(summary.observedAt)<30*60000
   &&scalarKeys(proof,['version','kind','complete','predicateVersion','requestedQueryHash','queryHash','localEpoch','admittedTotal'])
   &&proof.version===1&&proof.kind==='japan-admitted-scalar'&&proof.complete===true&&proof.predicateVersion==='japan-drive-flat-v1'
   &&proof.requestedQueryHash===JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH&&digest(proof.queryHash)&&digest(proof.localEpoch)&&proof.admittedTotal===value.total;
 }catch{return false;}
}
/** Existing DOM attributes bind the visible number to the same observation. */
export function japanDriveScalarCountDomPassed(value,count,rows){
 const label=String(count?.total).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
 return japanDriveScalarCountApiPassed(count)&&object(value)&&Number.isSafeInteger(rows)&&rows>=24&&rows<=48
  &&value.countStatus==='exact'&&typeof value.countLabel==='string'&&value.countLabel.replace(/\s+/gu,' ').trim()===label
  &&value.sourceTotal===null&&value.marketTotal===String(count.total)&&value.countProof==='japan-admitted-scalar'
  &&value.countQueryHash===JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH&&value.countObservedAt===count.countSummary.observedAt
  &&value.countLoadedRows===rows&&count.total>=rows;
}
export function japanDriveScalarCountReportPassed(report){
 const count=report?.scalarCount;
 return report?.driveScalarCountPassed===true&&japanDriveScalarCountApiPassed(count)
  &&scalarDate(report.checkedAt)&&Date.parse(report.checkedAt)>=Date.parse(count.checkedAt)
  &&Array.isArray(report.browserObservations)&&report.browserObservations.length===6
  &&report.browserObservations.every((row,i)=>i===2||i===3||japanDriveScalarCountDomPassed(row,count,24))
  &&japanDriveScalarCountDomPassed(report.continuation,count,48);
}

// Only this pinned runtime emits a redacted national count. Reconcile the
// count endpoint with both LIST responses, the heading and the real tail.
// Previous scalar/census and unknown-count profiles keep their own predicates.
export const japanCombinedLive=sha=>sha===japanLifecycleFor(sha).JAPAN_NATIONAL_RUNTIME&&japanLifecycleFor(sha).japanNationalBindingReady()
  ||sha===JAPAN_COMBINED_RUNTIME&&japanCombinedBindingReady();
export const japanNationalLive=sha=>sha===JAPAN_NATIONAL_RUNTIME&&japanNationalBindingReady()||japanCombinedLive(sha);
export const japanDriveLiveLimits=sha=>japanCombinedLive(sha)?{api:34,site:320,elapsedMs:1030000}:{api:20,site:240,elapsedMs:japanNationalLive(sha)?580000:180000};
export const JAPAN_COMBINED_QUERY=Object.freeze({city:JAPAN_DRIVE_PAGE_FILL_CITY,drive:'awd',hideSanctioned:'1',market:'japan',powerTo:'160'});
export const JAPAN_COMBINED_QUERY_HASH=hash(JSON.stringify(JAPAN_COMBINED_QUERY));
export function japanCombinedCatalogUrl(){return 'https://avtocena.com/cars/japan?'+new URLSearchParams({drive:'awd',powerTo:'160',hideSanctioned:'1',city:JAPAN_DRIVE_PAGE_FILL_CITY});}
export function japanCombinedCountApiUrl(){return '/api/catalog/search?'+new URLSearchParams({market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:JAPAN_DRIVE_PAGE_FILL_CITY,countOnly:'1'});}
export function japanCombinedListApiUrl(){const query=new URL(japanCombinedCatalogUrl()).searchParams;query.set('market','japan');query.set('pageSize','24');query.set('page','1');return '/api/catalog/search?'+query;}
export function japanCombinedCountPassed(count){
 if(!scalarKeys(count,['url','httpStatus','mimeCategory','bodySha256','checkedAt','total','countIncomplete','itemRows','countSummary','probes','requestedQueryHash'])
  ||count.url!==japanCombinedCountApiUrl()||count.httpStatus!==200||count.mimeCategory!=='json'||!digest(count.bodySha256)
  ||!scalarDate(count.checkedAt)||!Number.isSafeInteger(count.total)||count.total<=0||count.countIncomplete!==false||count.itemRows!==0
  ||count.probes!==1||count.requestedQueryHash!==JAPAN_COMBINED_QUERY_HASH||!nationalSummaryMatches(count.countSummary,count)
  ||!scalarDate(count.countSummary.observedAt))return false;
 const age=Date.parse(count.checkedAt)-Date.parse(count.countSummary.observedAt);return age>=0&&age<1800000;
}
export function japanCombinedHeadingPassed(row,count,rows){
 return object(row)&&japanCombinedCountPassed(count)&&Number.isSafeInteger(rows)&&rows>0&&rows<=count.total
  &&row.countStatus==='exact'&&row.marketTotal===String(count.total)&&row.sourceTotal===null
  &&row.countObservedAt===count.countSummary.observedAt&&row.countLoadedRows===rows
  &&row.countProof===null&&row.countQueryHash===null&&typeof row.countLabel==='string'
  &&row.countLabel.replace(/\s+/gu,' ').trim()===String(count.total).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
}
/** Recovery is not success: only a final 200, exact accounting and the
 * separate COUNT/DOM/LIST predicates can accept the successor's delivery. */
export function japanDriveDeliveryPassed(delivery){
 if(!object(delivery)||!Number.isSafeInteger(delivery.polls)||delivery.polls<0||delivery.polls>10
  ||!Number.isSafeInteger(delivery.pending)||delivery.pending<0
  ||!Number.isSafeInteger(delivery.transientFailures)||delivery.transientFailures<0
  ||!Number.isSafeInteger(delivery.heldMs)||delivery.heldMs<0||delivery.heldMs>450000
  ||!Array.isArray(delivery.statusReads)||delivery.statusReads.length!==delivery.polls)return false;
 const rows=delivery.statusReads;
 if(!rows.every((row,i)=>scalarKeys(row,['ms','status'])&&Number.isFinite(row.ms)&&row.ms>=0
  &&(i===rows.length-1?row.status===200:[202,502,503,504].includes(row.status))))return false;
 return delivery.pending===rows.filter(row=>row.status===202).length
  &&delivery.transientFailures===rows.filter(row=>[502,503,504].includes(row.status)).length
  &&(delivery.polls===0?delivery.ready===false:delivery.ready===true&&delivery.polls===delivery.pending+delivery.transientFailures+1)
  &&rows.reduce((total,row)=>total+row.ms,delivery.heldMs)<=450000;
}
export function japanCombinedReportPassed(value,report,binding){
 try{
 const count=value?.count,first=value?.first,next=value?.continuation;
 if(!object(value)||value.version!==1||value.kind!=='japan-combined-count-live-v1'||value.passed!==true
  ||!same(value.query,JAPAN_COMBINED_QUERY)||value.queryHash!==JAPAN_COMBINED_QUERY_HASH
  ||!japanCombinedCountPassed(count)||count.total>report.nationalCount.total||!scalarDate(value.checkedAt)
  ||Date.parse(value.checkedAt)<Date.parse(count.checkedAt)||Date.parse(value.checkedAt)>Date.parse(report.checkedAt)
  ||binding.startedAt&&Date.parse(count.checkedAt)<Date.parse(binding.startedAt)
  ||!object(first)||first.url!==japanCombinedListApiUrl()||!Number.isSafeInteger(first.rows)||first.rows<=0||first.rows>24
  ||first.rows>count.total||!digest(first.idsSha256)||first.total!==count.total||!nationalSummaryMatches(first.countSummary,count)
  ||first.queryPreserved!==true||first.classificationPassed!==true||typeof first.hasMore!=='boolean'
  ||(first.hasMore?!digest(first.nextCursorSha256):first.nextCursorSha256!==null||first.rows!==count.total)
  ||!Array.isArray(value.browser)||value.browser.length!==2||!value.browser.every((row,i)=>row.width===[390,1280][i]
   &&row.rows===first.rows&&row.idsSha256===first.idsSha256&&row.queryPreserved===true&&row.filterStatePassed===true
   &&row.noSanctions===true&&Number.isSafeInteger(row.unknownPowerRows)&&row.unknownPowerRows>=0
   &&Number.isSafeInteger(row.knownPowerRows)&&row.knownPowerRows>=0&&row.unknownPowerRows+row.knownPowerRows===row.rows
   &&japanCombinedHeadingPassed(row,count,row.rows))||!object(next))return false;
 if(first.hasMore){
  if(next.required!==true||next.clicked!==true||next.firstRows!==first.rows||next.apiPage!==2
   ||!Number.isSafeInteger(next.apiRows)||next.apiRows<=0||next.apiRows>24||next.rows!==first.rows+next.apiRows
   ||next.uniqueIds!==next.rows||next.firstIdsSha256!==first.idsSha256||!digest(next.idsSha256)||!digest(next.apiIdsSha256)
   ||next.queryPreserved!==true||next.cursorMatched!==true||next.total!==count.total
   ||!nationalSummaryMatches(next.countSummary,count)||!japanCombinedHeadingPassed(next,count,next.rows))return false;
 }else if(!same(next,{required:false,reason:'complete-first-page'}))return false;
 return japanDriveDeliveryPassed(value.delivery);
 }catch{return false;}
}
export function nationalSummaryMatches(summary,count){
 return scalarKeys(summary,['total','observedAt','stale','upperBound'])&&summary.stale===false&&summary.upperBound===false
  &&summary.total===count?.total&&summary.observedAt===count?.countSummary?.observedAt;
}
export function nationalCountPassed(count){
 if(!scalarKeys(count,['url','httpStatus','mimeCategory','bodySha256','checkedAt','total','countIncomplete','itemRows','countSummary','probes'])
  ||count.url!==japanDriveScalarCountApiUrl()||count.httpStatus!==200||count.mimeCategory!=='json'||!digest(count.bodySha256)
  ||!scalarDate(count.checkedAt)||!Number.isSafeInteger(count.total)||count.total<=48||Math.ceil(count.total/24)>1000000
  ||count.countIncomplete!==false||count.itemRows!==0||!Number.isInteger(count.probes)||count.probes<1||count.probes>12
  ||!nationalSummaryMatches(count.countSummary,count)||!scalarDate(count.countSummary.observedAt))return false;
 const age=Date.parse(count.checkedAt)-Date.parse(count.countSummary.observedAt);
 return age>=0&&age<1800000;
}
export function nationalHeadingPassed(row,count,rows){
 return object(row)&&nationalCountPassed(count)&&row.countStatus==='exact'
  &&row.marketTotal===String(count.total)&&row.sourceTotal===null&&row.countObservedAt===count.countSummary.observedAt
  &&row.countProof===null&&row.countQueryHash===null&&row.countLoadedRows===rows&&row.iconRows===rows
  &&row.lastPage===Math.ceil(count.total/24)&&digest(row.lastCursorSha256)
  &&typeof row.countLabel==='string'&&row.countLabel.replace(/\s+/gu,' ').trim()===String(count.total).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
}
function nationalReportPassed(report,binding){
 const count=report.nationalCount,last=report.lastPageCheck;
 if(!nationalCountPassed(count)||!scalarDate(report.checkedAt)||Date.parse(report.checkedAt)<Date.parse(count.checkedAt)
  ||Date.parse(report.checkedAt)-Date.parse(count.countSummary.observedAt)>=1800000
  ||binding.startedAt&&Date.parse(count.checkedAt)<Date.parse(binding.startedAt)
  ||report.apiRequests<6+count.probes||!object(last))return false;
 const remainder=1+(count.total-1)%24;
 return last.visited===true&&last.noMore===true&&last.rows===remainder&&last.uniqueRows===remainder
  &&last.disjoint===true&&digest(last.idsSha256)&&nationalHeadingPassed(last,count,remainder)
  &&last.lastPage===Math.ceil(count.total/24)&&last.lastCursorSha256===report.queries[0].lastCursorSha256
  &&report.browserObservations.every(row=>row.drive!=='awd'||row.lastCursorSha256===last.lastCursorSha256)
  &&report.continuation.lastCursorSha256===last.lastCursorSha256&&nationalSummaryMatches(report.continuation.countSummary,count);
}
export function japanDrivePageFillLiveRuntime(runtimeSha){
 return japanCombinedLive(runtimeSha)||japanDrivePageFillBindingReady()&&runtimeSha===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha
  ||japanDrivePageFillEuropeBindingReady()&&runtimeSha===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha
  ||europeModelSearchBindingReady()&&runtimeSha===EUROPE_MODEL_SEARCH_RUNTIME
  ||europeModelSearchSpeedBindingReady()&&runtimeSha===EUROPE_MODEL_SEARCH_SPEED_RUNTIME
  ||catalogRecoveryBindingReady()&&runtimeSha===CATALOG_RECOVERY_RUNTIME
  ||(japanNationalBindingReady()&&runtimeSha===JAPAN_NATIONAL_RUNTIME||catalogIdentityBindingReady()&&runtimeSha===CATALOG_IDENTITY_RUNTIME||japanDriveCompleteBindingReady()&&runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME||japanDriveSpeedBindingReady()&&runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME||catalogAwdBindingReady()&&runtimeSha===CATALOG_AWD_RUNTIME||catalogBrandModelBindingReady()&&runtimeSha===CATALOG_BRAND_MODEL_RUNTIME||catalogRailBindingReady()&&runtimeSha===CATALOG_RAIL_RUNTIME);
}
export const japanDriveLiveCity=runtimeSha=>japanDrivePageFillLiveRuntime(runtimeSha)?JAPAN_DRIVE_PAGE_FILL_CITY:JAPAN_DRIVE_CITY;
export const JAPAN_DRIVE_FIXTURE_FLAGS=Object.freeze(['candidateClassification','sourcePriority','ambiguousUnknown','twoWheelExclusion','manualPriority','noChassis','filterRoundTrip','sharedUrl','city','back']);
export const JAPAN_DRIVE_SCREENSHOTS=Object.freeze(['japan-drive-390.png','japan-drive-1280.png']);
export const JAPAN_DRIVE_CLASSIFICATION=Object.freeze({cars:11,awd:4,fwd:3});
export const JAPAN_DRIVE_FIXTURE_CASES=Object.freeze([390,1280].flatMap(viewport=>['global-drive-control','shared-link-reload','drive-switch-and-back'].map(name=>({name,viewport}))));
const AWD_IDS=['rp7','named','description','explicit'],FWD_IDS=['rp6','rp8','manual'];
export const JAPAN_DRIVE_CASE_PROOFS=Object.freeze(JAPAN_DRIVE_FIXTURE_CASES.map(row=>Object.freeze({...row,
 idsSha256:hash(JSON.stringify(row.name==='drive-switch-and-back'?[...AWD_IDS,...FWD_IDS].sort():AWD_IDS)),
 ...(row.name==='drive-switch-and-back'?{restoredIdsSha256:hash(JSON.stringify(AWD_IDS))}:{})})));
/** Decode bounded screenshot scanlines and authenticate every PNG chunk. */
export function checkedJapanDrivePng(bytes,width){
 need(Buffer.isBuffer(bytes)&&bytes.length>24&&bytes.length<=8*1024**2
  &&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'screenshot');
 const crc=raw=>{let value=0xffffffff;for(const byte of raw){value^=byte;for(let i=0;i<8;i++)value=value&1?(value>>>1)^0xedb88320:value>>>1;}return(value^0xffffffff)>>>0;};
 let offset=8,height,channels,ended=false;const chunks=[];
 while(offset<bytes.length){need(!ended&&offset+12<=bytes.length,'png_chunk');const size=bytes.readUInt32BE(offset),end=offset+size+12;
  need(end<=bytes.length,'png_chunk');const type=bytes.toString('ascii',offset+4,offset+8),body=bytes.subarray(offset+8,end-4);
  need(crc(bytes.subarray(offset+4,end-4))===bytes.readUInt32BE(end-4),'png_crc');
  if(offset===8){need(type==='IHDR'&&size===13&&body.readUInt32BE(0)===width&&body[8]===8&&[2,6].includes(body[9])
   &&body[10]===0&&body[11]===0&&body[12]===0,'png_header');height=body.readUInt32BE(4);channels=body[9]===6?4:3;
   need(height>0&&height<=16000&&(width*channels+1)*height<=64*1024**2,'png_size');}
  else need(type!=='IHDR','png_header');
  if(type==='IDAT')chunks.push(body);if(type==='IEND'){need(size===0&&end===bytes.length,'png_end');ended=true;}
  offset=end;
 }
 need(ended&&chunks.length>0,'png_end');let decoded;
 try{decoded=inflateSync(Buffer.concat(chunks),{maxOutputLength:(width*channels+1)*height});}catch{throw Error('japan_drive_browser_png_decode');}
 need(decoded.length===(width*channels+1)*height,'png_decode');
 for(let row=0;row<height;row++)need(decoded[row*(width*channels+1)]<=4,'png_filter');
 return {width,height,pngDecoded:true};
}
export function japanDriveFixtureProofPassed(value,plan){
 return isJapanDriveProfile(plan)&&object(value)&&value.version===1&&value.kind==='japan-drive-fixtures-v1'
  &&value.mode==='controlled-runtime-fixture'&&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===japanDriveFamilyExactSourceProof(plan).manifestSha256&&value.runtimeDirty===false
  &&value.passed===true&&digest(value.reportSha256)&&value.cases===6&&value.externalRequests===0
  &&same(value.viewports,[390,1280])&&same(value.classification,JAPAN_DRIVE_CLASSIFICATION)
  &&same(value.caseObservations,JAPAN_DRIVE_CASE_PROOFS)
  &&same(Object.keys(value.checks||{}).sort(),[...JAPAN_DRIVE_FIXTURE_FLAGS].sort())&&JAPAN_DRIVE_FIXTURE_FLAGS.every(k=>value.checks[k]===true)
  &&Array.isArray(value.screenshots)&&value.screenshots.length===2&&value.screenshots.every((row,i)=>object(row)
   &&row.name===JAPAN_DRIVE_SCREENSHOTS[i]&&digest(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>24
   &&row.width===[390,1280][i]&&Number.isSafeInteger(row.height)&&row.height>0&&row.height<=16000&&row.pngDecoded===true);
}
export async function readJapanDriveFixtures({runtimeRoot,plan}){
 need(isJapanDriveProfile(plan),'scope');const directory=path.join(await fs.realpath(runtimeRoot),'artifacts/japan-drive');
 need(await fs.realpath(directory)===directory,'directory');
 const read=async(name,max)=>{const file=path.join(directory,name),stat=await fs.lstat(file);need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=max,'file');
  const raw=await fs.readFile(file);need(raw.length===stat.size,'file_changed');return raw;};
 const raw=await read('report.json',64*1024),report=JSON.parse(raw);
 need(report.version===1&&report.kind==='japan-drive-browser-v1'&&report.mode==='controlled-runtime-fixture'
  &&report.runtimeSha===plan.runtimeSha&&report.runtimeTree===plan.runtimeTree&&report.runtimeDirty===false&&report.baselineRef===null
  &&report.passed===true&&report.externalRequests===0&&same(report.viewports,[390,1280])&&same(report.classification,JAPAN_DRIVE_CLASSIFICATION)
  &&same(Object.keys(report.checks||{}).sort(),[...JAPAN_DRIVE_FIXTURE_FLAGS].sort())&&JAPAN_DRIVE_FIXTURE_FLAGS.every(k=>report.checks[k]===true)
  &&Array.isArray(report.cases)&&report.cases.length===6&&JAPAN_DRIVE_FIXTURE_CASES.every(expected=>{
   const rows=report.cases.filter(row=>row?.name===expected.name&&row.viewport===expected.viewport);if(rows.length!==1||rows[0].passed!==true)return false;
   const row=rows[0];return expected.name==='drive-switch-and-back'?Array.isArray(row.combinedIds)
    &&same([...row.combinedIds].sort(),[...AWD_IDS,...FWD_IDS].sort())&&same(row.restoredIds,AWD_IDS)
    :row.drive==='awd'&&same(row.ids,AWD_IDS)&&(expected.name==='global-drive-control'?row.noChassis===true:row.city===JAPAN_DRIVE_CITY);
  })&&Array.isArray(report.screenshots)&&report.screenshots.length===2,'report');
 const screenshots=[];
 for(const name of JAPAN_DRIVE_SCREENSHOTS){
  const declared=report.screenshots.filter(row=>row?.path==='artifacts/japan-drive/'+name||row?.path===name);need(declared.length===1,'screenshot_manifest');
  const bytes=await read(name,8*1024**2),width=Number(name.match(/(390|1280)\.png$/)?.[1]);
  need(declared[0].sha256===hash(bytes)&&declared[0].bytes===bytes.length,'screenshot');
  screenshots.push({name,sha256:hash(bytes),bytes:bytes.length,...checkedJapanDrivePng(bytes,width)});
 }
 const proof={version:1,kind:'japan-drive-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:japanDriveFamilyExactSourceProof(plan).manifestSha256,runtimeDirty:false,passed:true,reportSha256:hash(raw),cases:6,externalRequests:0,
  viewports:[390,1280],classification:{...JAPAN_DRIVE_CLASSIFICATION},caseObservations:JAPAN_DRIVE_CASE_PROOFS,
  checks:Object.fromEntries(JAPAN_DRIVE_FIXTURE_FLAGS.map(k=>[k,true])),screenshots};
 need(japanDriveFixtureProofPassed(proof,plan),'proof');return Object.freeze(proof);
}
export const JAPAN_DRIVE_LIVE_FLAGS=Object.freeze(['awdApiPassed','fwdApiPassed','classificationPassed','cardsPassed','filterStatePassed','cityPassed','countSemanticsPassed','paginationQueryPassed','backNavigationPassed','readOnlyBrowserFence']);
export function japanDriveCatalogUrl(drive,runtimeSha){
 need(['awd','fwd'].includes(drive),'drive');const url=new URL('https://avtocena.com/cars/japan');url.searchParams.set('drive',drive);
 if(!japanDrivePageFillLiveRuntime(runtimeSha))url.searchParams.set('sort','totalRub');
 url.searchParams.set('city',japanDriveLiveCity(runtimeSha));return url.href;
}
export function japanDriveUnfilteredCatalogUrl(runtimeSha){
 need(japanDrivePageFillLiveRuntime(runtimeSha),'page_fill_runtime');
 const url=new URL('https://avtocena.com/cars/japan');url.searchParams.set('city',JAPAN_DRIVE_PAGE_FILL_CITY);return url.href;
}
export function japanDrivePageFillTimingsPassed(report,runtimeSha){
 if(!japanDrivePageFillLiveRuntime(runtimeSha)||report?.ownerScenarioPassed!==true||report.imagesBlocked!==true
  ||!Array.isArray(report.interactionTimings)||report.interactionTimings.length!==5)return false;
 const expected=[
  {label:'initial',method:'goto-to-linked-cards',width:1280,url:japanDriveUnfilteredCatalogUrl(runtimeSha)},
  {label:'awd',method:'filter-click-to-correct-visible-cards',width:1280,url:japanDriveCatalogUrl('awd',runtimeSha),rows:24,idsSha256:report.queries?.[0]?.idsSha256},
  {label:'fwd',method:'goto-to-correct-visible-cards',width:1280,url:japanDriveCatalogUrl('fwd',runtimeSha),rows:24,idsSha256:report.queries?.[1]?.idsSha256},
  {label:'back',method:'history-back-to-correct-visible-cards',width:1280,url:japanDriveCatalogUrl('awd',runtimeSha),rows:24,idsSha256:report.queries?.[0]?.idsSha256},
  {label:'append',method:'show-more-click-to-correct-visible-cards',width:1280,url:japanDriveCatalogUrl('awd',runtimeSha),rows:48,idsSha256:report.continuation?.idsSha256},
 ];
 return expected.every((row,i)=>{
  const value=report.interactionTimings[i],names=[...Object.keys(row),'elapsedMs',...(i===0?['rows']:[])];
  return object(value)&&same(Object.keys(value).sort(),names.sort())&&Object.entries(row).every(([key,want])=>value[key]===want)
   &&Number.isFinite(value.elapsedMs)&&value.elapsedMs>=0&&value.elapsedMs<=report.elapsedMs
   &&Number.isSafeInteger(value.rows)&&value.rows>0&&value.rows<=(i===4?48:24)
   &&(i===0||digest(value.idsSha256));
 });
}
export function japanDriveCountContinuationPassed(value,query,scalarCount=null,national=null){
 return object(value)&&value.drive==='awd'&&value.width===1280&&value.clicked===true
  &&value.firstRows===24&&query?.rows===24&&query.hasMore===true&&value.rows===48&&value.uniqueIds===48
  &&value.firstIdsSha256===query.idsSha256&&digest(value.idsSha256)&&digest(value.apiIdsSha256)
  &&value.retainedPrefix===true&&value.apiPage===2&&value.apiRows===24&&value.nextPage===3
  &&value.queryPreserved===true&&value.cursorMatched===true&&value.total===(national?national.total:null)&&value.sourceScopeComplete===true
  &&(national?nationalHeadingPassed(value,national,48):scalarCount?japanDriveScalarCountDomPassed(value,scalarCount,48):value.countLabel===''&&value.sourceTotal===null&&value.marketTotal===null)
  &&value.iconRows===48;
}
export function japanDriveCountLiveRuntime(runtimeSha){return japanDriveCountBindingReady()&&runtimeSha===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha
 ||japanDrivePageFillLiveRuntime(runtimeSha);}
export function japanDriveLiveAcceptancePassed(report,binding){
 const limits=japanDriveLiveLimits(binding?.runtimeSha);
 const countFix=japanDriveCountLiveRuntime(binding?.runtimeSha);
 const pageFill=japanDrivePageFillLiveRuntime(binding?.runtimeSha);
 const scalarCount=japanDriveScalarCountLiveRuntime(binding?.runtimeSha),national=japanNationalLive(binding?.runtimeSha);
 try{return object(report)&&report.version===1&&report.kind==='japan-drive-live-v1'&&report.passed===true
  &&report.release===binding.runtimeSha&&report.nonce===binding.nonce&&report.generationManifestSha256===binding.generationManifestSha256
  &&report.oracleSha256===binding.oracleSha256&&digest(report.oracleSha256)&&report.city===japanDriveLiveCity(binding.runtimeSha)&&same(report.viewports,[390,1280])
  &&JAPAN_DRIVE_LIVE_FLAGS.every(k=>report[k]===true)&&Array.isArray(report.queries)&&report.queries.length===2
  &&report.queries.every((row,i)=>row?.drive===['awd','fwd'][i]&&row.url===japanDriveCatalogUrl(row.drive,binding.runtimeSha)&&row.passed===true
   &&Number.isSafeInteger(row.rows)&&row.rows>0&&row.rows<=24&&digest(row.idsSha256)
   &&(countFix?row.sourceState==='local_drive_selection'&&row.sourceScopeComplete===true&&(national&&i===0?nationalSummaryMatches(row.countSummary,report.nationalCount):row.countSummary===null)
     :row.sourceState==='source_incomplete'&&row.sourceScopeComplete===false)
   &&typeof row.hasMore==='boolean'&&row.total===(national&&i===0?report.nationalCount.total:null)
   &&(!pageFill||row.rows===24&&row.hasMore===true&&row.sourcePageSize===48&&row.sourceFresh===true
    &&Number.isSafeInteger(row.sourceReads)&&row.sourceReads>=1&&row.sourceReads<=8))
  &&Array.isArray(report.browserObservations)&&report.browserObservations.length===6
  &&report.browserObservations.every((row,i)=>{const drive=i<2||i>=4?'awd':'fwd',query=report.queries[drive==='awd'?0:1];
   return object(row)&&row.label===(i<2?'awd':i<4?'fwd':'back')&&row.width===[390,1280][i%2]&&row.drive===drive
    &&row.rows===query.rows&&row.idsSha256===query.idsSha256
    &&(national&&drive==='awd'?nationalHeadingPassed(row,report.nationalCount,query.rows)
     :scalarCount&&drive==='awd'?japanDriveScalarCountDomPassed(row,report.scalarCount,query.rows)
     :['stale','bounded','source','partial','pending'].includes(row.countStatus)
      &&(!countFix||['partial','pending','stale'].includes(row.countStatus)&&row.countLabel===''&&row.sourceTotal===null&&row.marketTotal===null))
    &&(!countFix||row.iconRows===row.rows);})
  &&(!countFix||report.driveCountIconPassed===true&&report.driveContinuationPassed===true&&japanDriveCountContinuationPassed(report.continuation,report.queries[0],scalarCount?report.scalarCount:null,national?report.nationalCount:null))
  &&(!national||nationalReportPassed(report,binding))
  &&(!japanCombinedLive(binding?.runtimeSha)||japanDriveDeliveryPassed(report.nationalDelivery)&&japanCombinedReportPassed(report.combined,report,binding))
  &&(!scalarCount||japanDriveScalarCountReportPassed(report)&&(!binding.startedAt||Date.parse(report.scalarCount.checkedAt)>=Date.parse(binding.startedAt)))
  &&(!pageFill||japanDrivePageFillTimingsPassed(report,binding.runtimeSha))
  &&['productionMutations','directSupplierApiRequests','unexpectedRequests'].every(k=>report[k]===0)
  &&Number.isSafeInteger(report.apiRequests)&&report.apiRequests>=4&&report.apiRequests<=limits.api
  &&Number.isSafeInteger(report.siteRequests)&&report.siteRequests>=report.apiRequests&&report.siteRequests<=limits.site
  &&Number.isFinite(report.elapsedMs)&&report.elapsedMs>=0&&report.elapsedMs<=limits.elapsedMs&&Number.isFinite(Date.parse(report.checkedAt))
  &&(!binding.startedAt||Date.parse(report.checkedAt)>=Date.parse(binding.startedAt))
  &&(!binding.finishedAt||Date.parse(report.checkedAt)<=Date.parse(binding.finishedAt));}catch{return false;}
}
