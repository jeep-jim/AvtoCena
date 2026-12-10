import {createHash} from 'node:crypto';

// This independent release observation covers only the fixed broad AWD query.
// A future compiler/profile must bind its own source before this can be used.
export const JAPAN_GROUPED_COUNT_SELECTION_KEY=JSON.stringify({city:'Новокузнецк',drive:'awd',market:'japan'});
export const JAPAN_GROUPED_COUNT_QUERY_HASH=createHash('sha256').update(JAPAN_GROUPED_COUNT_SELECTION_KEY).digest('hex');
export const JAPAN_GROUPED_COUNT_SCHEMA_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
export const JAPAN_GROUPED_COUNT_PREDICATE='japan-drive-unknown-groups-v3';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,names)=>object(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...names].sort());
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const nonnegative=value=>Number.isSafeInteger(value)&&value>=0;
const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
 &&Number(value.slice(0,4))>=1&&Number.isFinite(Date.parse(value))
 &&new Date(value).toISOString()===(value.length===20?value.replace('Z','.000Z'):value);
const proofKeys=['version','kind','predicateVersion','requestedQueryHash','selectionKey','queryHash','evidenceEpoch',
 'schemaContractSha256','identityMode','optionalFieldsMode','complete','sourceObservedAt','responseSha256',
 'sourceTotal','sourceDistinctTotal','groupedTotal','groupCount','unknownGroups','knownWeight','unknownWeight',
 'knownAdmittedTotal','unknownAdmittedTotal','admittedTotal'];
const numericKeys=['sourceTotal','sourceDistinctTotal','groupedTotal','groupCount','unknownGroups','knownWeight','unknownWeight',
 'knownAdmittedTotal','unknownAdmittedTotal','admittedTotal'];
export function japanDriveGroupedCountApiUrl(){
 return '/api/catalog/search?'+new URLSearchParams({market:'japan',drive:'awd',city:'Новокузнецк',countOnly:'1'});
}

/** A single fresh complete aggregate, including its global distinct identity
 * proof and both local-admission weights. No list-page count can satisfy this. */
export function japanDriveGroupedCountApiPassed(value){
 try{
  if(!keys(value,['url','httpStatus','mimeCategory','bodySha256','checkedAt','total','countIncomplete','itemRows','countSummary'])
   ||value.url!==japanDriveGroupedCountApiUrl()||value.httpStatus!==200||value.mimeCategory!=='json'||!digest(value.bodySha256)
   ||!date(value.checkedAt)||!Number.isSafeInteger(value.total)||value.total<48||value.countIncomplete!==false||value.itemRows!==0)return false;
  const summary=value.countSummary,proof=summary?.countProof;
  if(!keys(summary,['total','stale','observedAt','upperBound','countProof'])||summary.total!==value.total||summary.stale!==false
   ||summary.upperBound!==false||!date(summary.observedAt)||Date.parse(summary.observedAt)>Date.parse(value.checkedAt)
   ||Date.parse(value.checkedAt)-Date.parse(summary.observedAt)>=30*60000||!keys(proof,proofKeys))return false;
  if(proof.version!==1||proof.kind!=='japan-admitted-grouped'||proof.complete!==true
   ||proof.predicateVersion!==JAPAN_GROUPED_COUNT_PREDICATE||proof.schemaContractSha256!==JAPAN_GROUPED_COUNT_SCHEMA_SHA256
   ||proof.identityMode!=='same-statement-global-distinct'||proof.optionalFieldsMode!=='same-statement-ambiguity-default'
   ||proof.selectionKey!==JAPAN_GROUPED_COUNT_SELECTION_KEY||proof.requestedQueryHash!==JAPAN_GROUPED_COUNT_QUERY_HASH
   ||![proof.queryHash,proof.evidenceEpoch,proof.responseSha256].every(digest)||proof.sourceObservedAt!==summary.observedAt
   ||!numericKeys.every(key=>nonnegative(proof[key])))return false;
  return proof.sourceDistinctTotal===proof.sourceTotal&&proof.groupedTotal===proof.sourceTotal
   &&proof.knownWeight+proof.unknownWeight===proof.sourceTotal&&proof.groupCount<=499&&proof.unknownGroups<=proof.groupCount
   &&proof.groupCount===proof.unknownGroups+(proof.knownWeight>0?1:0)
   &&proof.unknownWeight>=proof.unknownGroups&&(proof.unknownWeight===0)===(proof.unknownGroups===0)
   &&proof.knownAdmittedTotal<=proof.knownWeight&&proof.unknownAdmittedTotal<=proof.unknownWeight
   &&proof.knownAdmittedTotal+proof.unknownAdmittedTotal===proof.admittedTotal
   &&proof.admittedTotal===value.total&&proof.admittedTotal<=proof.sourceTotal
   &&(proof.sourceTotal===0)===(proof.groupCount===0);
 }catch{return false;}
}

export function japanDriveGroupedCountDomPassed(value,count,rows){
 const label=String(count?.total).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
 return japanDriveGroupedCountApiPassed(count)&&object(value)&&Number.isSafeInteger(rows)&&rows>=24&&rows<=48
  &&value.countStatus==='exact'&&typeof value.countLabel==='string'&&value.countLabel.replace(/\s+/gu,' ').trim()===label
  &&value.sourceTotal===null&&value.marketTotal===String(count.total)&&value.countProof==='japan-admitted-grouped'
  &&value.countQueryHash===JAPAN_GROUPED_COUNT_QUERY_HASH&&value.countObservedAt===count.countSummary.observedAt
  &&value.countLoadedRows===rows&&count.total>=rows;
}

export function japanDriveGroupedCountReportPassed(report){
 const count=report?.groupedCount;
 return report?.driveGroupedCountPassed===true&&japanDriveGroupedCountApiPassed(count)
  &&date(report.checkedAt)&&Date.parse(report.checkedAt)>=Date.parse(count.checkedAt)
  &&Date.parse(report.checkedAt)-Date.parse(count.countSummary.observedAt)<30*60000
  &&Array.isArray(report.browserObservations)&&report.browserObservations.length===6
  &&report.browserObservations.every((row,i)=>i===2||i===3||japanDriveGroupedCountDomPassed(row,count,24))
  &&japanDriveGroupedCountDomPassed(report.continuation,count,48);
}
