import {japanNationalBindingReady,JAPAN_NATIONAL_RUNTIME} from './japan-national-code-scope.mjs';
import {catalogIdentityBindingReady,CATALOG_IDENTITY_RUNTIME} from './catalog-identity-code-scope.mjs';
import {japanDriveCompleteBindingReady,JAPAN_DRIVE_COMPLETE_RUNTIME} from './japan-drive-complete-code-scope.mjs';
import {japanDriveSpeedBindingReady,JAPAN_DRIVE_SPEED_RUNTIME} from './japan-drive-speed-code-scope.mjs';
import {catalogAwdBindingReady,CATALOG_AWD_RUNTIME} from './catalog-brand-model-awd-code-scope.mjs';
import {brandModelSourceProof} from './catalog-brand-model-code-scope.mjs';
import {isCatalogRailProfile,catalogRailBindingReady,CATALOG_RAIL_EXACT_SOURCE_PROOF} from './catalog-rail-code-scope.mjs';
import {isCatalogBrandModelProfile,catalogBrandModelBindingReady,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF} from './catalog-brand-model-code-scope.mjs';
import {isCatalogRecoveryProfile,catalogRecoveryBindingReady,CATALOG_RECOVERY_EXACT_SOURCE_PROOF} from './catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile,europeModelSearchSpeedBindingReady,EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF} from './europe-model-search-speed-code-scope.mjs';
import {createHash} from 'node:crypto';
import {isJapanDrivePageFillEuropeProfile,japanDrivePageFillEuropeBindingReady,
  JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF} from './japan-drive-page-fill-europe-code-scope.mjs';
import {isEuropeModelSearchProfile,europeModelSearchBindingReady,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF}
  from './europe-model-search-code-scope.mjs';
import {readJapanDrivePageFillFixtures,japanDrivePageFillFixtureProofPassed} from './japan-drive-page-fill-code-browser.mjs';
import {readJapanDriveCountFixtures,japanDriveCountFixtureProofPassed} from './japan-drive-count-code-browser.mjs';
import {readJapanDriveFixtures,japanDriveFixtureProofPassed,japanDriveLiveAcceptancePassed} from './japan-drive-code-browser.mjs';
import {readJapanSharedLinksFixtures,japanSharedLinksFixtureProofPassed,japanSharedLinksLiveAcceptancePassed} from './japan-shared-links-code-browser.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,names)=>object(value)&&same(Object.keys(value).sort(),[...names].sort());
const need=(value,code)=>{if(!value)throw Error('japan_drive_page_fill_europe_browser_'+code);};
const profile=plan=>isCatalogBrandModelProfile(plan)||isCatalogRailProfile(plan)||isCatalogRecoveryProfile(plan)||isEuropeModelSearchSpeedProfile(plan)||isJapanDrivePageFillEuropeProfile(plan)||isEuropeModelSearchProfile(plan);
const source=plan=>isCatalogBrandModelProfile(plan)?brandModelSourceProof(plan):isCatalogRailProfile(plan)?CATALOG_RAIL_EXACT_SOURCE_PROOF:isCatalogRecoveryProfile(plan)?CATALOG_RECOVERY_EXACT_SOURCE_PROOF:isEuropeModelSearchSpeedProfile(plan)?EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF:isEuropeModelSearchProfile(plan)?EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF;
const suites=Object.freeze([
  ['japanSharedLinksFixtures',readJapanSharedLinksFixtures,japanSharedLinksFixtureProofPassed],
  ['japanDriveFixtures',readJapanDriveFixtures,japanDriveFixtureProofPassed],
  ['japanDriveCountFixtures',readJapanDriveCountFixtures,japanDriveCountFixtureProofPassed],
  ['japanDrivePageFillFixtures',readJapanDrivePageFillFixtures,japanDrivePageFillFixtureProofPassed],
]);
export function japanDrivePageFillEuropeFixtureProofPassed(value,plan){
  return profile(plan)&&keys(value,['version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','passed',...suites.map(([name])=>name)])
    &&value.version===1&&value.kind==='japan-drive-page-fill-europe-fixtures-v1'&&value.passed===true
    &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
    &&value.reviewedManifestSha256===source(plan).manifestSha256
    &&suites.every(([name,,validate])=>validate(value[name],plan));
}
export async function readJapanDrivePageFillEuropeFixtures({runtimeRoot,plan,paginationReportPath}){
  need(profile(plan),'scope');
  const values=await Promise.all(suites.map(async([name,read])=>[name,await read({runtimeRoot,plan,paginationReportPath})]));
  const proof={version:1,kind:'japan-drive-page-fill-europe-fixtures-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
    reviewedManifestSha256:source(plan).manifestSha256,passed:true,...Object.fromEntries(values)};
  need(japanDrivePageFillEuropeFixtureProofPassed(proof,plan),'proof');return Object.freeze(proof);
}
/** Europe timing remains the main report. Both authentic Japan reports are
 * additional obligations; neither fixture flags nor a previous release suffice. */
export function japanDrivePageFillEuropeLiveEvidencePassed(details,binding){
  try{
    const retained=japanDrivePageFillEuropeBindingReady()&&binding?.runtimeSha===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha;
    const successor=europeModelSearchBindingReady()&&binding?.runtimeSha===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.runtimeSha;
    const recoverySuccessor=catalogRecoveryBindingReady()&&binding?.runtimeSha===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha;
    const speedSuccessor=europeModelSearchSpeedBindingReady()&&binding?.runtimeSha===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha;
    const brandModelSuccessor=(japanNationalBindingReady()&&binding?.runtimeSha===JAPAN_NATIONAL_RUNTIME||catalogIdentityBindingReady()&&binding?.runtimeSha===CATALOG_IDENTITY_RUNTIME||japanDriveCompleteBindingReady()&&binding?.runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME||japanDriveSpeedBindingReady()&&binding?.runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME||catalogAwdBindingReady()&&binding?.runtimeSha===CATALOG_AWD_RUNTIME||catalogBrandModelBindingReady()&&binding?.runtimeSha===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha||catalogRailBindingReady()&&binding?.runtimeSha===CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha);
    if(!retained&&!successor&&!speedSuccessor&&!recoverySuccessor&&!brandModelSuccessor)return false;
    return [['japanSharedLinks',japanSharedLinksLiveAcceptancePassed],['japanDrive',japanDriveLiveAcceptancePassed]].every(([name,validate])=>{
      const encoded=details?.[name+'Report'];
      if(details?.[name+'Required']!==true||typeof encoded!=='string'||encoded.length>176*1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return false;
      const raw=Buffer.from(encoded,'base64');
      if(raw.length===0||raw.length>128*1024||raw.toString('base64')!==encoded||hash(raw)!==details[name+'ReportSha256'])return false;
      return validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),binding);
    });
  }catch{return false;}
}
