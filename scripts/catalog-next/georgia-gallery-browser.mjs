import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_EXACT_SOURCE_PROOF} from './georgia-gallery-code-scope.mjs';
import {checkedJapanDrivePng} from './japan-drive-code-browser.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_browser_'+code);};
export const GEORGIA_GALLERY_SCREENSHOTS=Object.freeze(['gallery-390.png','modal-390.png','gallery-1440.png','modal-1440.png']);
export const GEORGIA_GALLERY_RUNTIME_TEST_NAMES=Object.freeze([
 'Georgia retains every supplied vehicle photo beyond thirty without changing order, deduplication or other markets',
 'actual Georgia detail renders all 37 then 41 saved photos while catalog covers, city, cut and prices remain bound']);
export const GEORGIA_GALLERY_SOURCE_HASHES=Object.freeze({
 'apps/web/lib/catalog/image-quality.ts':'61419572e6b1194196d66b2103af1e19a8568b73ab9e92b66dc54a3fe7731e9e',
 'apps/web/lib/catalog/offer-images.ts':'fd91b1fb754acf49ede1efbf76daa0e4d2a145318402d827479dc1c6f6cb33a5',
 'apps/web/components/catalog/VehicleGallery.tsx':'562a0681c43ecb8e832c0f4add990dbc8235955d4262ab656f1a9bd0e6bd3ba6',
 'apps/web/components/catalog/PhotoBrowser.tsx':'54902b64d836008151af4245d76210dba1300014d0e0ce4bf3ad734e407f57bf',
 'apps/web/components/catalog/RecoverablePhoto.tsx':'59444063e58a7a0746b92648c99268f57c600b316ef89f9ecc8af5fbd591dc7d',
 'apps/web/app/(public)/cars/offer/[id]/page.tsx':'b4481aa563792719e7b0abc136011a5d5bbf6294a7df06eff86010cf552bd0ec',
 'tests/georgia-full-gallery.test.ts':'7edb31cc1009c3342b57dbbfd3f761398d36e79afc0c9785c86cba071db5419f',
 'tests/browser/georgia-full-gallery-fixture.tsx':'35a5c25c4e37d94ae37c5514f4c49e84daa62e94f4049c6ee631017b64c8065b',
 'tests/browser/georgia-full-gallery.mjs':'83f36917657e79efa16662e79b41717dd9da91b19525bd95a2236976ef9a5020',
});
const sourceHashesPassed=value=>object(value)&&same(Object.keys(value).sort(),Object.keys(GEORGIA_GALLERY_SOURCE_HASHES).sort())
 &&Object.entries(GEORGIA_GALLERY_SOURCE_HASHES).every(([key,sha])=>value[key]===sha);
const caseFields=['width','passed','photos','updatedPhotos','openedPhotos','modalTiles','nextAndPreviousWrap','cityAndCutPreserved',
 'backForward','warmReload','otherMarketPhotos','pageErrors','externalRequests','apiRequests','httpFailures','requestCount','imageRequests'];
export function georgiaGalleryCasePassed(row,width){
 return object(row)&&row.width===width&&row.passed===true&&row.photos===37&&row.updatedPhotos===41
  &&same(row.openedPhotos,[31,37,41])&&row.modalTiles===37&&row.otherMarketPhotos===30
  &&['nextAndPreviousWrap','cityAndCutPreserved','backForward','warmReload'].every(key=>row[key]===true)
  &&['pageErrors','externalRequests','apiRequests','httpFailures'].every(key=>row[key]===0)
  &&Number.isSafeInteger(row.requestCount)&&row.requestCount>0&&row.requestCount<=4096
  &&Number.isSafeInteger(row.imageRequests)&&row.imageRequests>0&&row.imageRequests<=row.requestCount;
}
export function georgiaGalleryRuntimeProofPassed(value,plan){
 return isGeorgiaGalleryProfile(plan)&&object(value)&&value.version===1&&value.kind==='georgia-gallery-runtime-tests-v1'
  &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.manifestSha256&&digest(value.tapSha256)
  &&value.passed===true&&value.tests===2&&value.pass===2&&same(value.testNames,GEORGIA_GALLERY_RUNTIME_TEST_NAMES)
  &&['fail','cancelled','skipped','todo'].every(key=>value[key]===0);
}
export function buildGeorgiaGalleryRuntimeProof({tap,plan}){
 need(isGeorgiaGalleryProfile(plan),'runtime_profile');need(Buffer.isBuffer(tap)||typeof tap==='string','runtime_tap_type');
 const raw=Buffer.isBuffer(tap)?tap:Buffer.from(tap);need(raw.length>0&&raw.length<=1024*1024,'runtime_tap_size');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw);}catch{need(false,'runtime_tap_encoding');}
 need(!text.includes('\0'),'runtime_tap_encoding');const lines=text.replaceAll('\r\n','\n').trimEnd().split('\n');
 need(lines[0]==='TAP version 13'&&!lines.some(line=>/^\s*(?:not ok\b|Bail out!)/i.test(line))
  &&!lines.some(line=>/^\s*(?:not )?ok\b.*#\s+(?:SKIP|TODO)\b/i.test(line)),'runtime_tap_failure');
 const ok=lines.filter(line=>/^ok \d+ - /.test(line));
 need(same(ok,GEORGIA_GALLERY_RUNTIME_TEST_NAMES.map((name,index)=>`ok ${index+1} - ${name}`)),'runtime_test_names');
 need(same(lines.filter(line=>/^1\.\./.test(line)),['1..2'])&&lines.indexOf('1..2')>lines.indexOf(ok.at(-1)),'runtime_tap_plan');
 for(const [name,value]of [['tests',2],['suites',0],['pass',2],['fail',0],['cancelled',0],['skipped',0],['todo',0]])
  need(same(lines.filter(line=>line.startsWith('# '+name+' ')),['# '+name+' '+value]),'runtime_tap_summary');
 const proof={version:1,kind:'georgia-gallery-runtime-tests-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:GEORGIA_GALLERY_EXACT_SOURCE_PROOF.manifestSha256,tapSha256:hash(raw),passed:true,
  tests:2,pass:2,fail:0,cancelled:0,skipped:0,todo:0,testNames:[...GEORGIA_GALLERY_RUNTIME_TEST_NAMES]};
 need(georgiaGalleryRuntimeProofPassed(proof,plan),'runtime_proof');return proof;
}
export function georgiaGalleryFixtureProofPassed(value,plan){
 return isGeorgiaGalleryProfile(plan)&&object(value)&&value.version===1&&value.kind==='georgia-gallery-fixtures-v1'
  &&value.mode==='controlled-runtime-fixture'&&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.manifestSha256
  &&value.runtimeDirty===false&&value.passed===true&&digest(value.reportSha256)&&same(value.viewports,[390,1440])
  &&sourceHashesPassed(value.sourceHashes)&&georgiaGalleryRuntimeProofPassed(value.runtimeProof,plan)
  &&Array.isArray(value.cases)&&value.cases.length===2&&value.cases.every((row,index)=>georgiaGalleryCasePassed(row,[390,1440][index]))
  &&Array.isArray(value.screenshots)&&value.screenshots.length===4&&value.screenshots.every((row,index)=>object(row)
   &&row.name===GEORGIA_GALLERY_SCREENSHOTS[index]&&row.width===[390,390,1440,1440][index]
   &&digest(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>24&&row.bytes<=8*1024**2);
}
export async function readGeorgiaGalleryFixtures({runtimeRoot,plan}){
 need(isGeorgiaGalleryProfile(plan),'scope');const directory=path.join(await fs.realpath(runtimeRoot),'artifacts/georgia-full-gallery');
 const read=async(name,maximum)=>{
  const filename=path.join(directory,name),before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.size>0&&before.size<=maximum,'file');
  const raw=await fs.readFile(filename),after=await fs.lstat(filename);
  need(raw.length===before.size&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'file_changed');return raw;
 };
 const raw=await read('results.json',128*1024),report=JSON.parse(raw);
 need(report.version===1&&report.kind==='georgia-full-gallery-controlled-browser-v1'&&report.fixture===true&&report.passed===true
  &&report.runtimeSha===plan.runtimeSha&&report.runtimeTree===plan.runtimeTree&&report.runtimeDirty===false
  &&sourceHashesPassed(report.sourceHashes)&&Array.isArray(report.cases)&&report.cases.length===2
  &&report.cases.every((row,index)=>georgiaGalleryCasePassed(row,[390,1440][index])&&Array.isArray(row.screenshots)&&row.screenshots.length===2),'report');
 const screenshots=[];
 for(const [index,name]of GEORGIA_GALLERY_SCREENSHOTS.entries()){
  const declared=report.cases[Math.floor(index/2)].screenshots[index%2],width=[390,390,1440,1440][index];
  need(declared?.file===name&&digest(declared.sha256),'screenshot_manifest');const bytes=await read(name,8*1024**2);
  need(hash(bytes)===declared.sha256&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
   &&bytes.toString('ascii',12,16)==='IHDR'&&bytes.readUInt32BE(16)===width&&bytes.readUInt32BE(20)>0,'screenshot');
  checkedJapanDrivePng(bytes,width);
  screenshots.push({name,width,sha256:hash(bytes),bytes:bytes.length});
 }
 const runtimeProof=buildGeorgiaGalleryRuntimeProof({tap:await read('runtime-tests.tap',1024*1024),plan});
 const proof={version:1,kind:'georgia-gallery-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
  runtimeTree:plan.runtimeTree,reviewedManifestSha256:GEORGIA_GALLERY_EXACT_SOURCE_PROOF.manifestSha256,
  runtimeDirty:false,passed:true,reportSha256:hash(raw),viewports:[390,1440],sourceHashes:{...report.sourceHashes},runtimeProof,
  cases:report.cases.map(row=>Object.fromEntries(caseFields.map(key=>[key,row[key]]))),screenshots};
 need(georgiaGalleryFixtureProofPassed(proof,plan),'proof');return proof;
}
