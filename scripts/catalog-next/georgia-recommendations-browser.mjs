import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isGeorgiaRecommendationsFamilyProfile as isGeorgiaRecommendationsProfile,
 galleryRecommendationsExactSourceProof as georgiaRecommendationsFamilyExactSourceProof} from './georgia-gallery-code-scope.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_recommendations_browser_'+code);};
export const GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS=Object.freeze([
 'requestContextPassed','sameModelPassed','sameMarketPassed','crossMarketPassed','neighborIsolationPassed',
 'cardIdentityPassed','savedPricesPassed','mileagePassed','cityPassed','generationLinksPassed','currentExcludedPassed',
 'duplicatesExcludedPassed','navigationPassed','backNavigationPassed','noUnexpectedRequestsPassed','ssrBuildPassed']);
export const GEORGIA_RECOMMENDATIONS_SCREENSHOTS=Object.freeze([
 '390-full.png','390-neighbor-failed.png','1440-full.png','1440-neighbor-failed.png']);
export const GEORGIA_RECOMMENDATIONS_CASES=Object.freeze([390,1440].flatMap(width=>
 ['full','neighbor-failed'].map(scenario=>({width,scenario}))));
export const GEORGIA_RECOMMENDATIONS_LIVE_FLAGS=Object.freeze([
 'apiPassed','sameMarketPassed','cityPassed','pricePassed','publicDtoPassed','identityPassed',
 'navigationPassed','backNavigationPassed','generationPinnedPassed','readOnlyFencePassed','healthBeforePassed','healthAfterPassed']);
export const GEORGIA_RECOMMENDATIONS_CITY='Владивосток';

const fixtureCasesPassed=value=>Array.isArray(value)&&value.length===GEORGIA_RECOMMENDATIONS_CASES.length
 &&value.every((row,index)=>object(row)&&row.width===GEORGIA_RECOMMENDATIONS_CASES[index].width
  &&row.scenario===GEORGIA_RECOMMENDATIONS_CASES[index].scenario&&row.passed===true);

export function georgiaRecommendationsFixtureProofPassed(value,plan){
 return isGeorgiaRecommendationsProfile(plan)&&object(value)&&value.version===1&&value.kind==='georgia-recommendations-fixtures-v1'
  &&value.mode==='controlled-runtime-fixture'&&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===georgiaRecommendationsFamilyExactSourceProof(plan).manifestSha256
  &&value.runtimeDirty===false&&value.passed===true&&digest(value.reportSha256)
  &&same(value.viewports,[390,1440])&&fixtureCasesPassed(value.cases)
  &&value.externalRequests===0&&value.providerAndFxRequests===0
  &&GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS.every(key=>value[key]===true)
  &&Array.isArray(value.screenshots)&&value.screenshots.length===GEORGIA_RECOMMENDATIONS_SCREENSHOTS.length
  &&value.screenshots.every((row,index)=>object(row)&&row.name===GEORGIA_RECOMMENDATIONS_SCREENSHOTS[index]
   &&digest(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>24);
}

export async function readGeorgiaRecommendationsFixtures({runtimeRoot,plan}){
 need(isGeorgiaRecommendationsProfile(plan),'scope');
 const directory=path.join(await fs.realpath(runtimeRoot),'artifacts/georgia-related-offers');
 const read=async(name,maximum)=>{
  const file=path.join(directory,name),stat=await fs.lstat(file);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=maximum,'file');
  const raw=await fs.readFile(file);need(raw.length===stat.size,'file_changed');return raw;
 };
 const raw=await read('report.json',128*1024),report=JSON.parse(raw);
 need(report.version===1&&report.kind==='georgia-related-offers-browser-v1'&&report.mode==='controlled-runtime-fixture'
  &&report.runtimeSha===plan.runtimeSha&&report.runtimeTree===plan.runtimeTree&&report.runtimeDirty===false
  &&report.baselineRef===null&&report.passed===true&&same(report.viewports,[390,1440])&&fixtureCasesPassed(report.cases)
  &&report.externalRequests===0&&report.providerAndFxRequests===0
  &&Array.isArray(report.serverErrors)&&report.serverErrors.length===0&&Array.isArray(report.pageErrors)&&report.pageErrors.length===0
  &&GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS.every(key=>report[key]===true)
  &&Array.isArray(report.screenshots)&&report.screenshots.length===4
  &&(report.caseCount===undefined||report.caseCount===4)&&(report.screenshotCount===undefined||report.screenshotCount===4),'report');
 const screenshots=[];
 for(const [index,name]of GEORGIA_RECOMMENDATIONS_SCREENSHOTS.entries()){
  const declared=report.screenshots[index];
  need(object(declared)&&declared.path===name,'screenshot_manifest');
  const bytes=await read(name,8*1024**2),width=Number(name.split('-')[0]);
  need(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'
   &&bytes.readUInt32BE(16)===width&&bytes.readUInt32BE(20)>0&&declared.sha256===hash(bytes)&&declared.bytes===bytes.length,'screenshot');
  screenshots.push({name,sha256:hash(bytes),bytes:bytes.length});
 }
 const proof={version:1,kind:'georgia-recommendations-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
  runtimeTree:plan.runtimeTree,reviewedManifestSha256:georgiaRecommendationsFamilyExactSourceProof(plan).manifestSha256,
  runtimeDirty:false,passed:true,reportSha256:hash(raw),viewports:[390,1440],cases:GEORGIA_RECOMMENDATIONS_CASES.map(row=>({...row,passed:true})),
  externalRequests:0,providerAndFxRequests:0,...Object.fromEntries(GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS.map(key=>[key,true])),screenshots};
 need(georgiaRecommendationsFixtureProofPassed(proof,plan),'proof');return proof;
}

const id=value=>typeof value==='string'&&value.length>0&&value.length<=256&&!/[\x00-\x1f\x7f]/.test(value);
const ids=value=>Array.isArray(value)&&value.length>0&&value.length<=4&&value.every(id)&&new Set(value).size===value.length;
const foreignMarkets=['china','japan','korea','uae','europe','green'];
export function georgiaRecommendationsObservationPassed(value,width){
 if(!object(value)||value.width!==width||!id(value.currentId)||!ids(value.sameModelIds)||!ids(value.marketIds)
  ||!Array.isArray(value.crossMarketGroups)||value.crossMarketGroups.length>5
  ||!value.crossMarketGroups.every(row=>object(row)&&foreignMarkets.includes(row.market)&&ids(row.itemsIds))
  ||new Set(value.crossMarketGroups.map(row=>row.market)).size!==value.crossMarketGroups.length
  ||value.pageErrors!==0||!Number.isSafeInteger(value.browserResponses)||value.browserResponses<1||value.browserResponses>32
  ||!Number.isSafeInteger(value.savedCrossNavigationCandidates)||value.savedCrossNavigationCandidates<0||value.savedCrossNavigationCandidates>20
  ||!(value.crossMarketCase==='available_saved'&&value.crossMarketGroups.length>=1&&value.savedCrossNavigationCandidates>=1&&value.crossCardNavigationPassed===true
    ||value.crossMarketCase==='no_available_saved_offer'&&value.savedCrossNavigationCandidates===0&&value.crossCardNavigationPassed===null)
  ||!['ownCardNavigationPassed','backPassed','pricePassed','cityPassed','identityPassed'].every(key=>value[key]===true))return false;
 const selected=[...value.sameModelIds,...value.marketIds,...value.crossMarketGroups.flatMap(row=>row.itemsIds)];
 return !selected.includes(value.currentId)&&new Set(selected).size===selected.length;
}
const requestJournalPassed=report=>Array.isArray(report.allowedRequests)&&report.allowedRequests.length===report.siteRequests
 &&report.allowedRequests.filter(row=>row?.api===true).length===report.apiRequests
 &&report.allowedRequests.every(row=>object(row)&&row.origin==='https://avtocena.com'&&['GET','HEAD'].includes(row.method)
  &&typeof row.path==='string'&&row.path.startsWith('/')&&!/[\x00-\x20\x7f?#\\]/.test(row.path)
  &&typeof row.api==='boolean'&&row.api===(row.path==='/api'||row.path.startsWith('/api/'))
  &&(!row.api||['/api/health','/api/catalog/georgia','/api/catalog/recommendations'].includes(row.path)));
export function georgiaRecommendationsLiveAcceptancePassed(report,binding){
 try{
  const target=binding.georgiaTarget;
  return object(report)&&object(target)&&same(Object.keys(target).sort(),['generationId','manifestSha256'])
   &&/^gen_georgia_[1-9][0-9]*_[1-9][0-9]*$/.test(target.generationId)&&digest(target.manifestSha256)
   &&report.version===1&&report.kind==='georgia-recommendations-live-v1'&&report.passed===true
   &&!Object.hasOwn(report,'failure')&&!Object.hasOwn(report,'failureDiagnostic')
   &&revision(report.release)&&report.release===binding.runtimeSha&&/^[a-f0-9]{32}$/.test(report.nonce)&&report.nonce===binding.nonce
   &&digest(report.generationManifestSha256)&&report.generationManifestSha256===binding.generationManifestSha256
   &&digest(report.oracleSha256)&&report.oracleSha256===binding.oracleSha256&&same(report.georgiaTarget,target)
   &&report.city===GEORGIA_RECOMMENDATIONS_CITY&&same(report.viewports,[390,1440])
   &&GEORGIA_RECOMMENDATIONS_LIVE_FLAGS.every(key=>report[key]===true)
   &&report.timingObserved===true&&report.speedGateRequired===false&&report.speedPassed===null
   &&['productionMutations','directSupplierApiRequests','unexpectedRequests'].every(key=>report[key]===0)
   &&Number.isSafeInteger(report.apiRequests)&&report.apiRequests>=6&&report.apiRequests<=32
   &&Number.isSafeInteger(report.siteRequests)&&report.siteRequests>=report.apiRequests&&report.siteRequests<=256
   &&requestJournalPassed(report)
   &&Array.isArray(report.screenshots)&&report.screenshots.length===2
   &&report.screenshots.every((row,index)=>object(row)&&row.name===[390,1440][index]+'-recommendations.png'
    &&row.width===[390,1440][index]&&digest(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>24&&row.bytes<=8*1024**2)
   &&Number.isFinite(report.elapsedMs)&&report.elapsedMs>=0&&report.elapsedMs<=240000
   &&Array.isArray(report.observations)&&report.observations.length===2
   &&report.observations.every((row,index)=>georgiaRecommendationsObservationPassed(row,[390,1440][index]))
   &&report.crossMarketCase===['no_available_saved_offer','partially_available_saved','available_saved'][report.observations.filter(row=>row.crossMarketCase==='available_saved').length]
   &&report.otherMarketsPassed===(report.crossMarketCase==='available_saved'?true:null)
   &&typeof report.checkedAt==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(report.checkedAt)&&Number.isFinite(Date.parse(report.checkedAt))
   &&(!binding.startedAt||Date.parse(report.checkedAt)>=Date.parse(binding.startedAt))
   &&(!binding.finishedAt||Date.parse(report.checkedAt)<=Date.parse(binding.finishedAt));
 }catch{return false;}
}
