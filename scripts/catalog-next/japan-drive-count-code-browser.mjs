import {isJapanDrivePageFillProfile,japanDrivePageFillFamilyExactSourceProof} from './japan-drive-page-fill-code-family.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF} from './japan-drive-count-code-scope.mjs';
import {checkedJapanDrivePng} from './japan-drive-code-browser.mjs';

const countFixtureProfile=plan=>isJapanDriveCountProfile(plan)||isJapanDrivePageFillProfile(plan);
const countFixtureSourceProof=plan=>isJapanDrivePageFillProfile(plan)?japanDrivePageFillFamilyExactSourceProof(plan):JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF;
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,expected)=>object(value)&&same(Object.keys(value).sort(),[...expected].sort());
const need=(value,code)=>{if(!value)throw Error('japan_drive_count_browser_'+code);};
export const JAPAN_DRIVE_COUNT_FIXTURE_FLAGS=Object.freeze(['sourceTotal','unknownTotal','exactTotal','queryRoundTrip','mobileCount','gridIcons','listIcons','accessibleDrive']);
export const JAPAN_DRIVE_COUNT_SCREENSHOTS=Object.freeze(['japan-drive-count-390.png','japan-drive-count-1280.png']);
export const JAPAN_DRIVE_COUNT_FIXTURE_CASES=Object.freeze([390,1280].flatMap(viewport=>[
 'unfiltered-source-count','awd-unknown-count','grid-drive-icon',...(viewport===1280?['list-drive-icon']:[]),
 'filter-switch-and-back','exact-complete-awd-count'].map(name=>Object.freeze({name,viewport}))));
const drawingKeys=['width','height','labelLeft','iconRight','aligned','rects','path','hidden','stroke','ariaLabel'];
const baseKeys=['name','viewport','passed'];

function drawingPassed(value){
 return keys(value,drawingKeys)&&['width','height','labelLeft','iconRight'].every(key=>Number.isFinite(value[key]))
  &&value.width>=12&&value.height>=12&&value.labelLeft>value.iconRight&&value.aligned===true&&value.rects===4
  &&value.path==='M8.2 6.5h7.6M12 6.5v11M8.2 17.5h7.6'&&value.hidden==='true'
  &&typeof value.stroke==='string'&&value.stroke.length>0&&value.stroke.length<=100&&value.stroke!=='none'&&value.ariaLabel==='Привод: полный';
}
function casePassed(row,expected){
 if(!object(row)||row.name!==expected.name||row.viewport!==expected.viewport||row.passed!==true)return false;
 switch(expected.name){
  case 'unfiltered-source-count':return keys(row,[...baseKeys,'text'])&&row.text==='600000';
  case 'awd-unknown-count':return keys(row,[...baseKeys,'loaded','text','sourceCandidateCount','status','visibleSourceTotal','visibleMarketTotal'])
   &&row.loaded===24&&row.text===''&&row.sourceCandidateCount===600000&&row.status==='partial'
   &&row.visibleSourceTotal===null&&row.visibleMarketTotal===null;
  case 'grid-drive-icon':case 'list-drive-icon':return keys(row,[...baseKeys,'drawing'])&&drawingPassed(row.drawing);
  case 'filter-switch-and-back':return keys(row,[...baseKeys,'restoredSourceCount'])&&row.restoredSourceCount===600000;
  case 'exact-complete-awd-count':return keys(row,[...baseKeys,'total','loaded','status','visibleMarketTotal'])
   &&row.total===3&&row.loaded===3&&row.status==='exact'&&row.visibleMarketTotal==='3';
  default:return false;
 }
}
function observationsPassed(rows){
 return Array.isArray(rows)&&rows.length===JAPAN_DRIVE_COUNT_FIXTURE_CASES.length
  &&JAPAN_DRIVE_COUNT_FIXTURE_CASES.every((expected,i)=>casePassed(rows[i],expected));
}
function normalizedObservation(row){
 const normalized={name:row.name,viewport:row.viewport,passed:true};
 for(const key of Object.keys(row).filter(key=>!baseKeys.includes(key))){
  normalized[key]=key==='drawing'?Object.fromEntries(drawingKeys.map(key=>[key,row.drawing[key]])):row[key];
 }
 return normalized;
}

export function japanDriveCountFixtureProofPassed(value,plan){
 try{return countFixtureProfile(plan)&&object(value)&&value.version===1&&value.kind==='japan-drive-count-fixtures-v1'
  &&value.mode==='controlled-runtime-fixture'&&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===countFixtureSourceProof(plan).manifestSha256&&value.runtimeDirty===false
  &&value.baselineRef===null&&value.passed===true&&digest(value.reportSha256)&&value.cases===11
  &&value.externalRequests===0&&value.unexpectedRequests===0&&same(value.viewports,[390,1280])
  &&keys(value.checks,JAPAN_DRIVE_COUNT_FIXTURE_FLAGS)&&JAPAN_DRIVE_COUNT_FIXTURE_FLAGS.every(key=>value.checks[key]===true)
  &&observationsPassed(value.caseObservations)&&Array.isArray(value.screenshots)&&value.screenshots.length===2
  &&value.screenshots.every((row,i)=>object(row)&&row.name===JAPAN_DRIVE_COUNT_SCREENSHOTS[i]&&digest(row.sha256)
   &&Number.isSafeInteger(row.bytes)&&row.bytes>24&&row.bytes<=8*1024**2&&row.width===[390,1280][i]
   &&Number.isSafeInteger(row.height)&&row.height>0&&row.height<=16000&&row.pngDecoded===true);
 }catch{return false;}
}

export async function readJapanDriveCountFixtures({runtimeRoot,plan}){
 need(countFixtureProfile(plan),'scope');
 const directory=path.join(await fs.realpath(runtimeRoot),'artifacts/japan-drive-count');
 need(await fs.realpath(directory)===directory,'directory');
 const read=async(name,max)=>{const file=path.join(directory,name),stat=await fs.lstat(file);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=max,'file');
  const raw=await fs.readFile(file);need(raw.length===stat.size,'file_changed');return raw;};
 const raw=await read('report.json',64*1024),report=JSON.parse(raw);
 need(object(report)&&report.version===1&&report.kind==='japan-drive-count-browser-v1'&&report.mode==='controlled-runtime-fixture'
  &&report.runtimeSha===plan.runtimeSha&&report.runtimeTree===plan.runtimeTree&&report.runtimeDirty===false&&report.baselineRef===null
  &&report.passed===true&&report.externalRequests===0&&report.unexpectedRequests===0&&same(report.viewports,[390,1280])
  &&keys(report.checks,JAPAN_DRIVE_COUNT_FIXTURE_FLAGS)&&JAPAN_DRIVE_COUNT_FIXTURE_FLAGS.every(key=>report.checks[key]===true)
  &&observationsPassed(report.cases)&&Array.isArray(report.screenshots)&&report.screenshots.length===2,'report');
 const screenshots=[];
 for(const [i,name] of JAPAN_DRIVE_COUNT_SCREENSHOTS.entries()){
  const declared=report.screenshots.filter(row=>row?.path==='artifacts/japan-drive-count/'+name||row?.path===name);
  need(declared.length===1,'screenshot_manifest');
  const bytes=await read(name,8*1024**2),sha256=hash(bytes);
  need(declared[0].sha256===sha256&&declared[0].bytes===bytes.length,'screenshot');
  screenshots.push({name,sha256,bytes:bytes.length,...checkedJapanDrivePng(bytes,[390,1280][i])});
 }
 const proof={version:1,kind:'japan-drive-count-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:countFixtureSourceProof(plan).manifestSha256,runtimeDirty:false,baselineRef:null,passed:true,
  reportSha256:hash(raw),cases:11,externalRequests:0,unexpectedRequests:0,viewports:[390,1280],
  checks:Object.fromEntries(JAPAN_DRIVE_COUNT_FIXTURE_FLAGS.map(key=>[key,true])),caseObservations:report.cases.map(normalizedObservation),screenshots};
 need(japanDriveCountFixtureProofPassed(proof,plan),'proof');return Object.freeze(proof);
}
