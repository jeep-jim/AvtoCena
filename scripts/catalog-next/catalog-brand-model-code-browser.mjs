import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isCatalogBrandModelProfile,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF,
  CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES} from './catalog-brand-model-code-scope.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const need=(value,code)=>{if(!value)throw Error('catalog_brand_model_browser_'+code);};
const widths=[390,1440],markets=['all','china','japan','korea','uae','europe','georgia','green'];
const screenshotNames=widths.map(width=>width+'-korea-rio.png');
const proofKeys=['version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','passed','railCases','modelViewports',
  'railReportSha256','modelSuggestionsStdoutSha256','sourceHashes','modelScreenshots'].sort();
const sameRecord=(a,b)=>object(a)&&same(Object.keys(a).sort(),Object.keys(b).sort())&&Object.keys(b).every(key=>a[key]===b[key]);

export function catalogBrandModelFixtureProofPassed(value,plan){
 return isCatalogBrandModelProfile(plan)&&object(value)&&same(Object.keys(value).sort(),proofKeys)
  &&value.version===1&&value.kind==='catalog-brand-model-fixtures-v1'&&value.passed===true
  &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
  &&value.reviewedManifestSha256===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.manifestSha256
  &&value.railCases===20&&same(value.modelViewports,widths)
  &&digest(value.railReportSha256)&&digest(value.modelSuggestionsStdoutSha256)
  &&sameRecord(value.sourceHashes,CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES)
  &&Array.isArray(value.modelScreenshots)&&value.modelScreenshots.length===2
  &&value.modelScreenshots.every((row,index)=>object(row)&&same(Object.keys(row).sort(),['bytes','name','sha256'])
   &&row.name===screenshotNames[index]&&digest(row.sha256)&&Number.isSafeInteger(row.bytes)&&row.bytes>24);
}

export function catalogBrandModelRailReportPassed(report,plan){
 if(!isCatalogBrandModelProfile(plan)||!object(report)||report.version!==1||report.kind!=='catalog-brand-rail-browser-v1'
  ||report.mode!=='offline-fixture'||report.passed!==true||report.buildOnly!==false||report.sourceSha!==plan.runtimeSha
  ||report.failure!==undefined||report.deadlineExceeded!==undefined||!same(report.pageErrors,[])||!same(report.externalRequests,[])
  ||!Array.isArray(report.cases)||report.cases.length!==20||!object(report.sourceHashes))return false;
 const railFiles=['apps/web/components/catalog/BrandLogoRail.tsx','apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/CatalogBrandSelectionContext.tsx','apps/web/components/catalog/CatalogSelectionContext.tsx',
  'apps/web/lib/catalog/brand-navigation.ts','apps/web/lib/catalog/brand-rail-scroll.ts',
  'tests/browser/catalog-brand-rail-fixture.tsx','tests/browser/catalog-brand-rail.mjs'];
 if(!sameRecord(report.sourceHashes,Object.fromEntries(railFiles.map(file=>[file,CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES[file]]))))return false;
 const expected=widths.flatMap(width=>[
  {width,kind:'input',horizontalWheel:true,trackpadBurst:true,shiftWheel:true,verticalPageWheel:true,
   nativeTouchBothAxes:true,mouseDragNoClick:true,edgeRelease:true},
  ...markets.map(market=>({width,market,sharedDraft:true,rapidChoicesOneNavigation:true,modelReset:true,
   contextPreserved:true,back:true,keyboard:true,scroll:true,noPrefetch:true})),
  {width,kind:'sidebar-parity',sameQuery:true,singleOwner:true,mobileAndDesktopViews:width<1024,oneNavigationEach:true},
 ]);
 return report.cases.every((row,index)=>sameRecord(row,expected[index]));
}

export function catalogBrandModelPickerStdoutPassed(raw){
 try{
  const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);
  if(text.includes('\0'))return false;
  const lines=text.trim().split(/\r?\n/);
  if(lines.at(-1)!=='inventory-only models, pickup models, error retry and request deadline passed')return false;
  const rows=lines.filter(line=>line.startsWith('{')).map(line=>JSON.parse(line)).filter(row=>row.koreaRioPrideDiscovery===true);
  return rows.length===2&&rows.every((row,index)=>sameRecord(row,{width:widths[index],koreaRioPrideDiscovery:true,
   exactRioSelected:true,russianTextPreserved:true,inventoryRequests:2,supplierAttempts:0}));
 }catch{return false;}
}

/** Read Chrome outputs from the verified native checkout. Reject build-only
 * reports, partial stdout, foreign source hashes and malformed PNG metadata. */
export async function readCatalogBrandModelFixtures({runtimeRoot,plan}){
 need(isCatalogBrandModelProfile(plan),'scope');
 const root=await fs.realpath(runtimeRoot);
 const read=async(file,max)=>{
  const full=path.join(root,file),stat=await fs.lstat(full);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.size>0&&stat.size<=max,'file');
  const bytes=await fs.readFile(full);need(bytes.length===stat.size,'file_changed');return bytes;
 };
 for(const [file,digest] of Object.entries(CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES))
  need(hash(await read(file,2*1024**2))===digest,'source_hash');
 const rail=await read('artifacts/catalog-brand-rail/results.json',128*1024);
 need(catalogBrandModelRailReportPassed(JSON.parse(rail),plan),'rail_report');
 const stdout=await read('artifacts/catalog-brand-model/model-suggestions.stdout',128*1024);
 need(catalogBrandModelPickerStdoutPassed(stdout),'picker_report');
 const modelScreenshots=[];
 for(const [index,name] of screenshotNames.entries()){
  const bytes=await read('artifacts/model-suggestions/'+name,8*1024**2);
  need(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'
   &&bytes.readUInt32BE(16)===widths[index]&&bytes.readUInt32BE(20)>0,'screenshot');
  modelScreenshots.push({name,sha256:hash(bytes),bytes:bytes.length});
 }
 const proof={version:1,kind:'catalog-brand-model-fixtures-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.manifestSha256,passed:true,railCases:20,modelViewports:widths,
  railReportSha256:hash(rail),modelSuggestionsStdoutSha256:hash(stdout),sourceHashes:CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES,modelScreenshots};
 need(catalogBrandModelFixtureProofPassed(proof,plan),'proof');return Object.freeze(proof);
}
