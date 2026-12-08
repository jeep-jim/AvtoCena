import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,galleryJapanSharedLinksExactSourceProof as japanSharedLinksFamilyExactSourceProof} from './georgia-gallery-code-scope.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const need=(value,code)=>{if(!value)throw Error('japan_shared_links_browser_'+code);};
export const JAPAN_SHARED_LINKS_FIXTURE_FLAGS=Object.freeze(['legacyUrl','canonicalUrl','filterRoundTrip','grades','city','selectionTarget','multiValueFilters','filterTextContrast','multiChassis']);
export const JAPAN_SHARED_LINKS_SCREENSHOTS=Object.freeze([
 'legacy-restored-390.png','canonical-recipient-390.png','legacy-restored-1280.png','canonical-recipient-1280.png',
 'filters-light-390.png','filters-dark-390.png','filters-light-1280.png','filters-dark-1280.png']);
export const JAPAN_SHARED_LINKS_CASES=Object.freeze([
 ...[390,1280].flatMap(width=>['light','dark'].map(theme=>({name:'filter-text-contrast',width,theme}))),
 ...[390,1280].flatMap(width=>['legacy-screenshot-link','canonical-query-link','legacy-multiple-filters'].map(name=>({name,width})))
]);
const contrastFields=['chassis','lotNumber','model','mileageTo','engineTo','bodyType','transmission','drive','auctionGrade'];
export const JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS=Object.freeze(['dropdownStayedOpen','searchPreserved','individuallyRemoved','clearRestoresAny',
 'manualEntryPreserved','unfinishedManualEditNotSubmitted','sourceCaseNormalized','chipRemovesOnlyOne','anonymousRecipient','sharedSelection','scopePreserved','passed']);
const multiChassisCasePassed=value=>object(value)&&same(value.selectedCodes,['RP6','RP7'])&&value.canonicalValue==='RP6|RP7'
 &&value.displayValue==='RP6, RP7'&&JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS.every(key=>value[key]===true)
 &&Array.isArray(value.labelMeasurements)&&value.labelMeasurements.length===2
 &&['RP6','RP7'].every(code=>{const rows=value.labelMeasurements.filter(row=>row?.code===code);return rows.length===1
   &&Number.isFinite(rows[0].ratio)&&rows[0].ratio>=4.5&&rows[0].ratio<=21
   &&Number.isFinite(rows[0].width)&&rows[0].width>0&&Number.isFinite(rows[0].height)&&rows[0].height>0
   &&typeof rows[0].value==='string'&&rows[0].value.includes(code);});
const casesPassed=rows=>Array.isArray(rows)&&rows.length===JAPAN_SHARED_LINKS_CASES.length
 &&JAPAN_SHARED_LINKS_CASES.every(expected=>{
  const selected=rows.filter(row=>row?.name===expected.name&&row.width===expected.width&&row.theme===expected.theme);
  return selected.length===1&&selected[0].passed===true&&(expected.name!=='filter-text-contrast'
   ||multiChassisCasePassed(selected[0].multiChassis)&&Array.isArray(selected[0].measurements)&&selected[0].measurements.length===contrastFields.length
    &&contrastFields.every(field=>{const measures=selected[0].measurements.filter(row=>row?.field===field);return measures.length===1
      &&Number.isFinite(measures[0].ratio)&&measures[0].ratio>=4.5&&measures[0].width>0&&measures[0].height>0
      &&typeof measures[0].value==='string'&&measures[0].value.length>0;}));
 });
export const JAPAN_SHARED_LINKS_CITY='Владивосток';
export const JAPAN_SHARED_LINKS_LEGACY_URL='https://avtocena.com/cars/japan/Honda/STEP%20WAGON?chassis=RP7&auctionGrade=3.5%257C4%257C5%257C4.5&mileageTo=60000&engineTo=1500&sort=totalRub&city=%D0%92%D0%BB%D0%B0%D0%B4%D0%B8%D0%B2%D0%BE%D1%81%D1%82%D0%BE%D0%BA';
export const JAPAN_SHARED_LINKS_CANONICAL_URL=JAPAN_SHARED_LINKS_LEGACY_URL.replace('3.5%257C4%257C5%257C4.5','3.5%7C4%7C5%7C4.5');
export const JAPAN_SHARED_LINKS_MULTI_CHASSIS=Object.freeze(['RP6','RP7']);
export const JAPAN_SHARED_LINKS_MULTI_LEGACY_URL=JAPAN_SHARED_LINKS_LEGACY_URL.replace('chassis=RP7','chassis=RP6%257CRP7');
export const JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL=JAPAN_SHARED_LINKS_CANONICAL_URL.replace('chassis=RP7','chassis=RP6%7CRP7');
export const JAPAN_SHARED_LINKS_MULTI_LIVE_FLAGS=Object.freeze(['legacyApiPassed','canonicalApiPassed','equalResultsPassed','countSemanticsPassed',
 'cardsPassed','filterStatePassed','cityPassed','paginationQueryPassed']);
export const JAPAN_SHARED_LINKS_LIVE_FLAGS=Object.freeze(['legacyApiPassed','canonicalApiPassed','equalResultsPassed','countSemanticsPassed',
 'cardsPassed','filterStatePassed','cityPassed','paginationQueryPassed','backNavigationPassed','lightThemePassed','readOnlyBrowserFence','multiChassisPassed']);
export function japanSharedLinksMultiChassisFixturePassed(value){
 return object(value)&&value.version===1&&value.kind==='japan-multi-chassis-fixtures-v1'&&value.cases===4
  &&same(value.selectedCodes,JAPAN_SHARED_LINKS_MULTI_CHASSIS)&&value.canonicalValue==='RP6|RP7'&&value.displayValue==='RP6, RP7'
  &&JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS.every(key=>value[key]===true)&&value.labelMeasurements===8
  &&Number.isFinite(value.minimumLabelContrast)&&value.minimumLabelContrast>=4.5&&value.minimumLabelContrast<=21;
}
export function japanSharedLinksFixtureProofPassed(value,plan){
 return isJapanSharedLinksProfile(plan)&&object(value)&&value.version===1&&value.kind==='japan-shared-links-fixtures-v1'
  &&value.mode==='controlled-runtime-fixture'&&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===japanSharedLinksFamilyExactSourceProof(plan).manifestSha256&&value.runtimeDirty===false
  &&value.passed===true&&digest(value.reportSha256)&&value.cases===10&&value.externalRequests===0
  &&same(value.viewports,[390,1280])&&same(value.themes,['light','dark'])
  &&JAPAN_SHARED_LINKS_FIXTURE_FLAGS.every(key=>value.checks?.[key]===true)
  &&japanSharedLinksMultiChassisFixturePassed(value.multiChassisProof)
  &&Array.isArray(value.screenshots)&&value.screenshots.length===JAPAN_SHARED_LINKS_SCREENSHOTS.length
  &&value.screenshots.every((row,index)=>object(row)&&row.name===JAPAN_SHARED_LINKS_SCREENSHOTS[index]
   &&digest(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>24);
}
export async function readJapanSharedLinksFixtures({runtimeRoot,plan}){
 need(isJapanSharedLinksProfile(plan),'scope');
 const directory=path.join(await fs.realpath(runtimeRoot),'artifacts/japan-shared-links');
 const read=async(name,maximum)=>{const file=path.join(directory,name),stat=await fs.lstat(file);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=maximum,'file');
  const raw=await fs.readFile(file);need(raw.length===stat.size,'file_changed');return raw;};
 const raw=await read('report.json',64*1024),report=JSON.parse(raw);
 need(report.version===1&&report.kind==='japan-shared-links-browser-v1'&&report.mode==='controlled-runtime-fixture'
  &&report.runtimeSha===plan.runtimeSha&&report.runtimeTree===plan.runtimeTree&&report.runtimeDirty===false&&report.baselineRef===null&&report.ssrLegacyGrades===true
  &&report.passed===true&&report.externalRequests===0&&same(report.viewports,[390,1280])&&same(report.themes,['light','dark'])
  &&casesPassed(report.cases)
  &&JAPAN_SHARED_LINKS_FIXTURE_FLAGS.every(key=>report.checks?.[key]===true)
  &&Array.isArray(report.screenshots)&&report.screenshots.length===8,'report');
 const screenshots=[];
 for(const name of JAPAN_SHARED_LINKS_SCREENSHOTS){
  const declared=report.screenshots.filter(row=>row?.path==='artifacts/japan-shared-links/'+name||row?.path===name);
  need(declared.length===1,'screenshot_manifest');const bytes=await read(name,8*1024**2),width=Number(name.match(/(390|1280)\.png$/)?.[1]);
  need(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'
   &&bytes.readUInt32BE(16)===width&&bytes.readUInt32BE(20)>0&&declared[0].sha256===hash(bytes)&&declared[0].bytes===bytes.length,'screenshot');
  screenshots.push({name,sha256:hash(bytes),bytes:bytes.length});
 }
 const proof={version:1,kind:'japan-shared-links-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:japanSharedLinksFamilyExactSourceProof(plan).manifestSha256,runtimeDirty:false,passed:true,reportSha256:hash(raw),cases:10,
  externalRequests:0,viewports:[390,1280],themes:['light','dark'],checks:Object.fromEntries(JAPAN_SHARED_LINKS_FIXTURE_FLAGS.map(key=>[key,true])),screenshots,
  multiChassisProof:{version:1,kind:'japan-multi-chassis-fixtures-v1',cases:4,selectedCodes:[...JAPAN_SHARED_LINKS_MULTI_CHASSIS],
   canonicalValue:'RP6|RP7',displayValue:'RP6, RP7',...Object.fromEntries(JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS.map(key=>[key,true])),
   labelMeasurements:8,minimumLabelContrast:Math.min(...report.cases.filter(row=>row.name==='filter-text-contrast').flatMap(row=>row.multiChassis.labelMeasurements.map(value=>value.ratio)))}};
 need(japanSharedLinksFixtureProofPassed(proof,plan),'proof');return proof;
}
/** Evidence is additional to the complete installed-market and China checks. */
export function japanSharedLinksMultiChassisLivePassed(value){
 return object(value)&&same(value.chassisCodes,JAPAN_SHARED_LINKS_MULTI_CHASSIS)
  &&value.legacyUrl===JAPAN_SHARED_LINKS_MULTI_LEGACY_URL&&value.canonicalUrl===JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL
  &&JAPAN_SHARED_LINKS_MULTI_LIVE_FLAGS.every(key=>value[key]===true)
  &&Number.isSafeInteger(value.firstPageRows)&&value.firstPageRows>0&&value.firstPageRows<=24&&digest(value.firstPageIdsSha256)
  &&['complete','source_incomplete'].includes(value.sourceState)
  &&(value.countCase==='unknown_preserved'&&value.total===null&&value.sourceState==='source_incomplete'
   ||value.countCase==='same_numeric_total'&&Number.isSafeInteger(value.total)&&value.total>=value.firstPageRows)
  &&Array.isArray(value.browserObservations)&&value.browserObservations.length===2
  &&value.browserObservations.every((row,index)=>object(row)&&row.width===[390,1280][index]
   &&row.rows===value.firstPageRows&&row.idsSha256===value.firstPageIdsSha256&&row.displayValue==='RP6, RP7'
   &&['exact','stale','bounded','source','partial','pending'].includes(row.countStatus));
}
export function japanSharedLinksLiveAcceptancePassed(report,binding){
 try{return object(report)&&report.version===1&&report.kind==='japan-shared-links-live-v1'&&report.passed===true
  &&report.release===binding.runtimeSha&&report.nonce===binding.nonce
  &&report.generationManifestSha256===binding.generationManifestSha256&&report.oracleSha256===binding.oracleSha256&&digest(report.oracleSha256)
  &&report.legacyUrl===JAPAN_SHARED_LINKS_LEGACY_URL&&report.canonicalUrl===JAPAN_SHARED_LINKS_CANONICAL_URL
  &&report.city===JAPAN_SHARED_LINKS_CITY&&same(report.grades,['3.5','4','4.5','5'])&&same(report.viewports,[390,1280])
  &&JAPAN_SHARED_LINKS_LIVE_FLAGS.every(key=>report[key]===true)
  &&japanSharedLinksMultiChassisLivePassed(report.multiChassis)
  &&Number.isSafeInteger(report.firstPageRows)&&report.firstPageRows>0&&report.firstPageRows<=24&&digest(report.firstPageIdsSha256)
  &&['complete','source_incomplete'].includes(report.sourceState)
  &&(report.paginationCase==='next_page'&&report.nextPagePassed===true&&Number.isSafeInteger(report.secondPageRows)
      &&report.secondPageRows>0&&report.secondPageRows<=24&&digest(report.secondPageIdsSha256)
   ||report.paginationCase==='complete_single_page'&&report.sourceState==='complete'&&report.nextPagePassed===null&&report.secondPageRows===0
   ||report.paginationCase==='source_incomplete'&&report.sourceState==='source_incomplete'&&report.nextPagePassed===null&&report.secondPageRows===null)
  &&['productionMutations','directSupplierApiRequests','unexpectedRequests'].every(key=>report[key]===0)
  &&Number.isSafeInteger(report.apiRequests)&&report.apiRequests>=10&&report.apiRequests<=40
  &&Number.isSafeInteger(report.siteRequests)&&report.siteRequests>=report.apiRequests&&report.siteRequests<=320
  &&Number.isFinite(report.elapsedMs)&&report.elapsedMs>=0&&report.elapsedMs<=180000
  &&Number.isFinite(Date.parse(report.checkedAt))
  &&(!binding.startedAt||Date.parse(report.checkedAt)>=Date.parse(binding.startedAt))
  &&(!binding.finishedAt||Date.parse(report.checkedAt)<=Date.parse(binding.finishedAt));}catch{return false;}
}
