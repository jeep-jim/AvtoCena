import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isJapanDrivePageFillProfile,japanDrivePageFillFamilyExactSourceProof} from './japan-drive-page-fill-code-family.mjs';
import {checkedJapanDrivePng} from './japan-drive-code-browser.mjs';
import {readJapanPaginationFixture,checkedJapanPaginationBrowserFixture} from './japan-pagination-fixture.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,expected)=>object(value)&&same(Object.keys(value).sort(),[...expected].sort());
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const need=(value,code)=>{if(!value)throw Error('japan_drive_page_fill_browser_'+code);};
export const JAPAN_DRIVE_PAGE_FILL_RECOVERY_FLAGS=Object.freeze([
 'neutralJapanRecovery','retainedRows','retryReplacesPage','cursorAppend','queryPreserved',
 'unknownTotalPreserved','localPending','singleNavigation','noExternalRequests',
]);
export const JAPAN_DRIVE_PAGE_FILL_SCREENSHOTS=Object.freeze(['390-pending.png','1440-pending.png']);
const bindingKeys=['mode','runtimeSha','runtimeTree','runtimeDirty','baselineRef','passed'];
const proofKeys=['version','kind',...bindingKeys,'reviewedManifestSha256','pagination','recovery'];
const sidecarKeys=['version','kind',...bindingKeys,'paginationReportSha256','externalRequests','unexpectedRequests'];
const recoveryKeys=['version','kind',...bindingKeys,'caseCount','widths','checks','externalRequests','unexpectedRequests','screenshots'];
const bound=(value,plan)=>value.mode==='controlled-runtime-fixture'&&value.runtimeSha===plan.runtimeSha
 &&value.runtimeTree===plan.runtimeTree&&value.runtimeDirty===false&&value.baselineRef===null&&value.passed===true;
const recoveryChecks=value=>keys(value,JAPAN_DRIVE_PAGE_FILL_RECOVERY_FLAGS)
 &&JAPAN_DRIVE_PAGE_FILL_RECOVERY_FLAGS.every(key=>value[key]===true);
const screenshotPassed=(row,i)=>keys(row,['name','sha256','bytes','width','height','pngDecoded'])
 &&row.name===JAPAN_DRIVE_PAGE_FILL_SCREENSHOTS[i]&&digest(row.sha256)
 &&Number.isSafeInteger(row.bytes)&&row.bytes>24&&row.bytes<=8*1024**2
 &&row.width===[390,1440][i]&&Number.isSafeInteger(row.height)&&row.height>0&&row.height<=16000&&row.pngDecoded===true;

export function japanDrivePageFillFixtureProofPassed(value,plan){
 try{
  if(!isJapanDrivePageFillProfile(plan)||!keys(value,proofKeys)||value.version!==1
   ||value.kind!=='japan-drive-page-fill-fixtures-v1'||!bound(value,plan)
   ||value.reviewedManifestSha256!==japanDrivePageFillFamilyExactSourceProof(plan).manifestSha256)return false;
  const pagination=value.pagination,recovery=value.recovery;
  if(!keys(pagination,['reportSha256','metadataSha256','externalRequests','unexpectedRequests','report'])
   ||!digest(pagination.reportSha256)||!digest(pagination.metadataSha256)
   ||pagination.externalRequests!==0||pagination.unexpectedRequests!==0)return false;
  checkedJapanPaginationBrowserFixture(pagination.report,{requirePowerOrder:true});
  return keys(recovery,['reportSha256','caseCount','widths','checks','externalRequests','unexpectedRequests','screenshots'])
   &&digest(recovery.reportSha256)&&recovery.caseCount===2&&same(recovery.widths,[390,1440])
   &&recoveryChecks(recovery.checks)&&recovery.externalRequests===0&&recovery.unexpectedRequests===0
   &&Array.isArray(recovery.screenshots)&&recovery.screenshots.length===2&&recovery.screenshots.every(screenshotPassed);
 }catch{return false;}
}

const identity=stat=>[stat.dev,stat.ino,stat.nlink,stat.size,stat.mtimeNs,stat.ctimeNs];
const unchanged=(a,b)=>identity(a).every((value,index)=>value===identity(b)[index]);
/** Read one declared local artifact through its unchanged regular descriptor. */
async function readArtifact(filename,maximum){
 let handle;
 try{
  need(typeof filename==='string'&&path.isAbsolute(filename)&&path.resolve(filename)===filename
   &&await fs.realpath(filename)===filename,'path');
  const regular=stat=>stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1n&&stat.size>0n&&stat.size<=BigInt(maximum);
  const before=await fs.lstat(filename,{bigint:true});need(regular(before),'file');
  handle=await fs.open(filename,constants.O_RDONLY|constants.O_NOFOLLOW);
  const opened=await handle.stat({bigint:true});need(regular(opened)&&unchanged(before,opened),'file_changed');
  const raw=Buffer.alloc(Number(before.size)+1);
  let length=0;
  while(length<raw.length){const {bytesRead}=await handle.read(raw,length,raw.length-length,length);if(!bytesRead)break;length+=bytesRead;}
  const after=await handle.stat({bigint:true}),current=await fs.lstat(filename,{bigint:true});
  need(length===Number(before.size)&&regular(after)&&regular(current)&&unchanged(before,after)&&unchanged(before,current)
   &&await fs.realpath(filename)===filename,'file_changed');
  return Buffer.from(raw.subarray(0,length));
 }catch(error){
  if(/^japan_drive_page_fill_browser_[a-z_]+$/.test(error?.message??''))throw error;
  throw Error('japan_drive_page_fill_browser_read');
 }finally{if(handle)await handle.close();}
}
const decode=raw=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));

/** The existing strict v2 report is unchanged. Its native-generated sidecar
 * binds the exact bytes to this clean checkout; a controller cannot relabel
 * an earlier report by inspecting its own HEAD after the browser has finished.
 */
export async function readJapanDrivePageFillFixtures({runtimeRoot,plan,paginationReportPath}){
 need(isJapanDrivePageFillProfile(plan),'scope');
 const root=await fs.realpath(runtimeRoot);
 const paginationDirectory=path.join(root,'artifacts/ajes-pagination');
 const recoveryDirectory=path.join(root,'artifacts/catalog-navigation-recovery');
 need(await fs.realpath(paginationDirectory)===paginationDirectory&&await fs.realpath(recoveryDirectory)===recoveryDirectory,'directory');
 const paginationRaw=await readJapanPaginationFixture(paginationReportPath??path.join(paginationDirectory,'browser-report.json'),
  {requirePowerOrder:true});
 const pagination=decode(paginationRaw);
 const metadataRaw=await readArtifact(path.join(paginationDirectory,'page-fill-report.json'),16*1024);
 const metadata=decode(metadataRaw);
 need(keys(metadata,sidecarKeys)&&metadata.version===1&&metadata.kind==='japan-drive-page-fill-browser-v1'
  &&bound(metadata,plan)&&metadata.paginationReportSha256===hash(paginationRaw)
  &&metadata.externalRequests===0&&metadata.unexpectedRequests===0,'pagination_binding');
 const recoveryRaw=await readArtifact(path.join(recoveryDirectory,'report.json'),32*1024);
 const recovery=decode(recoveryRaw);
 need(keys(recovery,recoveryKeys)&&recovery.version===1&&recovery.kind==='catalog-navigation-recovery-browser-v1'
  &&bound(recovery,plan)&&recovery.caseCount===2&&same(recovery.widths,[390,1440])&&recoveryChecks(recovery.checks)
  &&recovery.externalRequests===0&&recovery.unexpectedRequests===0
  &&Array.isArray(recovery.screenshots)&&recovery.screenshots.length===2,'recovery_report');
 const screenshots=[];
 for(const [i,name]of JAPAN_DRIVE_PAGE_FILL_SCREENSHOTS.entries()){
  const declared=recovery.screenshots[i];
  need(keys(declared,['name','sha256','bytes'])&&declared.name===name,'screenshot_manifest');
  const bytes=await readArtifact(path.join(recoveryDirectory,name),8*1024**2);
  need(declared.sha256===hash(bytes)&&declared.bytes===bytes.length,'screenshot');
  screenshots.push({name,sha256:hash(bytes),bytes:bytes.length,...checkedJapanDrivePng(bytes,[390,1440][i])});
 }
 const proof={version:1,kind:'japan-drive-page-fill-fixtures-v1',mode:'controlled-runtime-fixture',
  runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,reviewedManifestSha256:japanDrivePageFillFamilyExactSourceProof(plan).manifestSha256,
  runtimeDirty:false,baselineRef:null,passed:true,
  pagination:{reportSha256:hash(paginationRaw),metadataSha256:hash(metadataRaw),externalRequests:0,unexpectedRequests:0,
   report:checkedJapanPaginationBrowserFixture(pagination,{requirePowerOrder:true})},
  recovery:{reportSha256:hash(recoveryRaw),caseCount:2,widths:[390,1440],
   checks:Object.fromEntries(JAPAN_DRIVE_PAGE_FILL_RECOVERY_FLAGS.map(key=>[key,true])),externalRequests:0,unexpectedRequests:0,screenshots}};
 need(japanDrivePageFillFixtureProofPassed(proof,plan),'proof');
 return Object.freeze(proof);
}
