import {createHash} from 'node:crypto';
import {isJapanDriveCountProfile,verifyJapanDriveCountReviewedSource,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,
 JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN,JAPAN_DRIVE_COUNT_CODE_PATHS,JAPAN_DRIVE_COUNT_PRICING_ORIGINALS,
 buildJapanDriveCountGeorgiaRuntimeProof,japanDriveCountGeorgiaRuntimeProofPassed} from './japan-drive-count-code-scope.mjs';

// Additive successor of accepted CODE131. Its source/image/serving-plan bindings
// remain unchanged. Only the exact reviewed native child is admitted.
export const JAPAN_DRIVE_PAGE_FILL_RETAINED_RUNTIME='cddbf8b56612f71b4a18f55417adde16704109ad';
export const JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE='sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693';
export const JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN=Object.freeze({...JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN,
 retainedRuntime:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.retainedRuntime,
 runtimeSha:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeTree,
 runtimeDiffSha256:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_COUNT_CODE_PATHS],
 pricingToServingDiffSha256:'65f7491efb076ae66dcd1e0aadc821f805c4536d881bd99ace5febf6d0b4ffa0',
 pricingToServingFiles:[...new Set([...JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN.pricingToServingFiles,...JAPAN_DRIVE_COUNT_CODE_PATHS])].sort()});
// Frozen native child. No other commit or working-tree content can authorize
// a release or fixture acceptance.
export const JAPAN_DRIVE_PAGE_FILL_REVIEWED_FILES=Object.freeze([
  {
    "path": ".github/workflows/verify-japan-drive-native.yml",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "f59578e99f5699f072ed46ff039e0824d30c64e75be9d2b28fd7581d43b85329",
    "afterSha256": "971df8523f2afddf9675076ce2f6be1e824d3efbb3353edb6aea9b61a88652c0"
  },
  {
    "path": "apps/web/components/catalog/AjesCatalog.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "ed4fe424f42ef21fe24b8bddf12e35274082e4d1839e7814d7a5c60ed1849156",
    "afterSha256": "23532660d59d7ddb0277eb1857001f13af1e4c3e3340b7f6be279234105fd72f"
  },
  {
    "path": "apps/web/components/catalog/CatalogLoadMore.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "d14b4146b314ccd19545766d2f525972f95bdc7e46587ea5127303a21a74942e",
    "afterSha256": "f7a76ae2c20e094f12ba6aa3654ea7eb559489a84f0f78c97c7400f339c1b51b"
  },
  {
    "path": "apps/web/components/catalog/CatalogPageRecovery.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "a8075185c72e0a714b287a9d19de3c47ccad69b6008f380668f3e4e3593c96f0",
    "afterSha256": "86ce468ff86d4814c413075790f7b551c138dee6d3eb6eae0b368f4997addba4"
  },
  {
    "path": "apps/web/components/catalog/CatalogSidebar.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "27a4277ee74cc69c0352c9bb707c04221f694ef9fd87c530f3bd096775dea0c7",
    "afterSha256": "0efef1ad3b03757e32e9c9c70e0403705e75760c2420a671cd7e128c903476cc"
  },
  {
    "path": "apps/web/components/catalog/CatalogUnavailable.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "07d90a869862266e3c9430d56a470126e09c1c640057103c687c8fb8ea1b26a0",
    "afterSha256": "b325aa42b11d3e8a092dbc29fcc4e6d63386f7e6ac1d57d6f637c31bed4ca3b6"
  },
  {
    "path": "apps/web/components/catalog/RetainedCatalogResults.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "7c380aae9d9542454008891bc99584f5e4576bffb2112455f727e5d058fc7b97",
    "afterSha256": "86558d0f7bf9a762792ec7054142e7603dd2b2b479ae8891eadd8cfbdcee2ba5"
  },
  {
    "path": "apps/web/components/catalog/catalog-sidebar.css",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "1eb08897cb20b14777026a41155378426e15a766244d559672b2b583b0d45d2e",
    "afterSha256": "d7e81421bf7f2369f81d570132501ca00289c98a4eb0a21733763394b074d067"
  },
  {
    "path": "apps/web/lib/catalog/ajes-catalog.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "c14c777ed0a19bb230717d9c7fab3d432a9f750eceb7a4abf16da0a7bbaa4d52",
    "afterSha256": "9b68557337049b016d145e48837374bf3a904464d3c078a463821f1aadbfb46e"
  },
  {
    "path": "apps/web/lib/catalog/ajes-filtered-page.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "d34b14e02f6701f558449b4c25d3cbb92af4b607cfc719ad64d7364b944e1a95",
    "afterSha256": "c6eeb5b86206a3356a74295ec9613b5af2a0ffa85cdb09c70f92d5960320c94d"
  },
  {
    "path": "apps/web/lib/catalog/ajes-settings.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "285844aedfdf496962690b8adef034efcc6debd00605d0baf20fea7ba4a52cdc",
    "afterSha256": "fcfca5e1d32f445f328e0d4b381838f1cb6bbca7e12feee68e59d45490f4393a"
  },
  {
    "path": "tests/ajes-catalog-count-continuation.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "c54a3e2cbc781707a93c30ae29a6b6ac15bf5d254a8b9336905cab2acd264331",
    "afterSha256": "1c1d20d7057d1633c234dc62902d78a3a6ff9d0a6a000fffdde19245a45144bf"
  },
  {
    "path": "tests/ajes-catalog-progressive.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "e13de94f7371e053a50f90a2e3040c97454514c14cd1eea852b8f736ec465576",
    "afterSha256": "0727426c9becb75ce8b38dd07fdbc76245daeb22de5a9dc4c3e80c36830d8828"
  },
  {
    "path": "tests/ajes-filtered-page.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "d2b32f0adc04e7ed0971e8cccfe149d73ae22cfb265406ef46a5d03e7c77e5e4",
    "afterSha256": "ccea182ceca502b7c20a151bc19c82fbb085a209a196b4c70086fefbcc1b4f9f"
  },
  {
    "path": "tests/ajes-model-cursor-continuity.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "e8390fe42fb42c2ab14645f079d3e8a1d9c549808c404357a0ae2bfeb6ad08a6",
    "afterSha256": "899601ae3a4455430a1586f48d7c12c84555f5b8d697a271f72192942b09ee29"
  },
  {
    "path": "tests/ajes-model-recovery.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "2a183a903b8edca3cf6c77cb112d293827b3162c80519fc9e7934de4951be526",
    "afterSha256": "d344ea60f7321f38309d1a8d3fa546f9544cf8222da8587ca20a867a9be87aa6"
  },
  {
    "path": "tests/ajes-settings-rsc.test.ts",
    "beforeMode": null,
    "afterMode": "100644",
    "beforeSha256": null,
    "afterSha256": "5edd776404a64c52e70d069909c7aa93784355afd728cd709f65c5ee3b608b28"
  },
  {
    "path": "tests/ajes-ssr-read-evidence.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "6f2b7c510f1bc3cc524a57797c50c4da4a6448bbb02c5094564616258d8c9d78",
    "afterSha256": "1e8e01bb5743945684aef6377e20b22a83655d696cf765eefb651701eea56cc3"
  },
  {
    "path": "tests/browser/ajes-pagination.mjs",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "1b35f789129503b795c3483557796a9efdf4159169b04c0dbf392ed572af8f22",
    "afterSha256": "43209a60c44282b6d24fa0bcd7e245e5d952681c1a48b47ec8771d7ef0e544fc"
  },
  {
    "path": "tests/browser/catalog-navigation-recovery.mjs",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "b01f1811a0f325d8ab3b34da5ae78c61d73ab78ac603d2b5c31ed27cbc1e0360",
    "afterSha256": "84dbe4f5cc7fda35512eaf185b36eddc1ed7a27effdd610d0bdd1c463df42722"
  },
  {
    "path": "tests/browser/catalog-resilience-fixture.tsx",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "d87e2f954c6344c8e1bfd73792b3ebb9ec103df10e110ce7e1071b339691db28",
    "afterSha256": "873f97a0c49497880c00fabd3024af15475a143c81ecb6c91b27bad0fe6727d6"
  },
  {
    "path": "tests/browser/catalog-resilience.mjs",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "c6489e5cd57816919fd5c5ae7ff2491b4bbd4ce2469cd3dc4e3e33e7cd045f20",
    "afterSha256": "b386b178410e6deaadca541c30638c0884497b09753cef5aacd13ca30122a396"
  },
  {
    "path": "tests/japan-multi-chassis.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "d65483537adfc8b5d1c87f5eaf6130b8538c22037f9db3ee67212c830fa6d421",
    "afterSha256": "7d9fe5913b9790d047466691bf56b9eb6bbad49d1f7842955859991b9a77914c"
  },
  {
    "path": "tests/japan-source-power.test.ts",
    "beforeMode": "100644",
    "afterMode": "100644",
    "beforeSha256": "bffc7ae1a7b72d0769c62ff348c6a2507e2087032c62564af9fee92dd7bc2cd1",
    "afterSha256": "f4dcf7fb1026c9e04d3bb06466626d3e2ac287b87aa2189a02f0de95d8782d19"
  }
]);
export const JAPAN_DRIVE_PAGE_FILL_REQUIRED_PATHS=Object.freeze([
  ".github/workflows/verify-japan-drive-native.yml",
  "apps/web/components/catalog/AjesCatalog.tsx",
  "apps/web/components/catalog/CatalogLoadMore.tsx",
  "apps/web/components/catalog/CatalogPageRecovery.tsx",
  "apps/web/components/catalog/CatalogSidebar.tsx",
  "apps/web/components/catalog/CatalogUnavailable.tsx",
  "apps/web/components/catalog/RetainedCatalogResults.tsx",
  "apps/web/components/catalog/catalog-sidebar.css",
  "apps/web/lib/catalog/ajes-catalog.ts",
  "apps/web/lib/catalog/ajes-filtered-page.ts",
  "apps/web/lib/catalog/ajes-settings.ts",
  "tests/ajes-catalog-count-continuation.test.ts",
  "tests/ajes-catalog-progressive.test.ts",
  "tests/ajes-filtered-page.test.ts",
  "tests/ajes-model-cursor-continuity.test.ts",
  "tests/ajes-model-recovery.test.ts",
  "tests/ajes-settings-rsc.test.ts",
  "tests/ajes-ssr-read-evidence.test.ts",
  "tests/browser/ajes-pagination.mjs",
  "tests/browser/catalog-navigation-recovery.mjs",
  "tests/browser/catalog-resilience-fixture.tsx",
  "tests/browser/catalog-resilience.mjs",
  "tests/japan-multi-chassis.test.ts",
  "tests/japan-source-power.test.ts"
]);
export const JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF=Object.freeze({
 version:1,kind:'japan-drive-page-fill-source-v1',retainedRuntime:JAPAN_DRIVE_PAGE_FILL_RETAINED_RUNTIME,
 runtimeSha:'69cdca83705f61b76d8a11062b68b2cba996a710',runtimeTree:'95c8a87c6394905326d9ad9ea7e82f2a726e0e0f',
 runtimeDiffSha256:'39bdbed53534bfed86801e887fbc01d56b398def772c0cbb34f75dd01eb109df',manifestSha256:'c8c037fe318ed2d0ab5c426b31634424fd58bb0b39c0804ca08ba9a68c694afb',files:24,
});
export const JAPAN_DRIVE_PAGE_FILL_CODE_PATHS=Object.freeze(JAPAN_DRIVE_PAGE_FILL_REVIEWED_FILES.map(row=>row.path).sort());
export const JAPAN_DRIVE_PAGE_FILL_PRICING_ORIGINALS=Object.freeze({...JAPAN_DRIVE_COUNT_PRICING_ORIGINALS});
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const need=(x,code)=>{if(!x)throw Error('japan_drive_page_fill_'+code);};
const safePath=x=>typeof x==='string'&&!x.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(x)
 &&!x.split('/').some(part=>['','.','..'].includes(part));
export function japanDrivePageFillBindingReady(){
 const p=JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,rows=JAPAN_DRIVE_PAGE_FILL_REVIEWED_FILES;
 return p.version===1&&p.kind==='japan-drive-page-fill-source-v1'&&p.retainedRuntime===JAPAN_DRIVE_PAGE_FILL_RETAINED_RUNTIME
  &&revision(p.runtimeSha)&&revision(p.runtimeTree)&&p.runtimeSha!==p.retainedRuntime
  &&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)&&Number.isSafeInteger(p.files)&&p.files>0&&rows.length===p.files
  &&same(rows.map(row=>row.path),JAPAN_DRIVE_PAGE_FILL_CODE_PATHS)&&same(JAPAN_DRIVE_PAGE_FILL_REQUIRED_PATHS,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS)
  &&new Set(JAPAN_DRIVE_PAGE_FILL_CODE_PATHS).size===p.files
  &&rows.every(row=>Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
   &&safePath(row.path)&&row.afterMode==='100644'&&digest(row.afterSha256)
   &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
   &&row.beforeSha256!==row.afterSha256)
  &&hash(JSON.stringify(rows))===p.manifestSha256
  &&isJapanDriveCountProfile(JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN)
  &&JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN.runtimeSha===p.retainedRuntime
  &&!JAPAN_DRIVE_PAGE_FILL_CODE_PATHS.some(name=>Object.hasOwn(JAPAN_DRIVE_PAGE_FILL_PRICING_ORIGINALS,name)||name.startsWith('apps/web/lib/encyclopedia/'));
}
export function japanDrivePageFillIdentity(plan){
 const p=JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;
 return japanDrivePageFillBindingReady()&&plan?.codeScope==='catalog-georgia-local-v1'
  &&['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(k=>plan[k]===p[k])
  &&plan.acceptancePolicy==='georgia-functional-observed-timing-v1'&&plan.countAcceptance===undefined;
}
export function isJapanDrivePageFillProfile(plan){
 return japanDrivePageFillIdentity(plan)&&Array.isArray(plan.runtimeFiles)&&same([...plan.runtimeFiles].sort(),JAPAN_DRIVE_PAGE_FILL_CODE_PATHS);
}
export function japanDrivePageFillReceipt(receipt){
 return japanDrivePageFillBindingReady()&&receipt?.release===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha
  &&receipt.transition==='code-update'&&receipt.codeScope==='catalog-georgia-local-v1'
  &&receipt.acceptancePolicy==='georgia-functional-observed-timing-v1'&&receipt.countAcceptance===undefined
  &&receipt.retainedRuntimeSha===JAPAN_DRIVE_PAGE_FILL_RETAINED_RUNTIME&&receipt.retainedImageId===JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE;
}
export function japanDrivePageFillSourceProofPassed(proof,plan){return isJapanDrivePageFillProfile(plan)&&same(proof,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF);}
export async function verifyJapanDrivePageFillReviewedSource({git,plan}){
 need(isJapanDrivePageFillProfile(plan),'reviewed_release');
 need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
 need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
 const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
 need(same(changed,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS),'reviewed_files');
 need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
 await verifyJapanDriveCountReviewedSource({git,plan:JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN});
 for(const row of JAPAN_DRIVE_PAGE_FILL_REVIEWED_FILES)for(const [prefix,ref]of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
  const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
  if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
  else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
   &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
 }
 return JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;
}
export async function verifyJapanDrivePageFillPricingProjection({git,plan}){
 await verifyJapanDrivePageFillReviewedSource({git,plan});
 for(const [file,digest]of Object.entries(JAPAN_DRIVE_PAGE_FILL_PRICING_ORIGINALS))
  for(const ref of [plan.retainedRuntime,plan.runtimeSha])need(hash(await git(['show',ref+':'+file]))===digest,'pricing_bytes');
 return Object.freeze({version:1,kind:'japan-drive-page-fill-pricing-projection-v1',retainedRuntime:plan.retainedRuntime,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.manifestSha256,
  originalPricingFiles:JAPAN_DRIVE_PAGE_FILL_PRICING_ORIGINALS,acceptedPricingPathsUnchanged:true,formulasUnchanged:true,
  chinaPricingUnchanged:true,koreaPricingUnchanged:true,uaePricingUnchanged:true,greenPricingUnchanged:true,encyclopediaBytesPreserved:true});
}
export function japanDrivePageFillPricingProofPassed(proof,plan){
 const p=proof?.georgiaLocalPricingProjection,retained=JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN;
 return japanDrivePageFillIdentity(plan)&&p?.version===1&&p.kind==='japan-drive-page-fill-pricing-projection-v1'
  &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===JAPAN_DRIVE_PAGE_FILL_RETAINED_RUNTIME
  &&p.reviewedManifestSha256===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.manifestSha256
  &&same(p.originalPricingFiles,JAPAN_DRIVE_PAGE_FILL_PRICING_ORIGINALS)
  &&['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
   'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'].every(k=>p[k]===true)
  &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
  &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
  &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
  &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}
export function buildJapanDrivePageFillGeorgiaRuntimeProof({tap,plan}){
 need(isJapanDrivePageFillProfile(plan),'runtime_test_profile');
 const retained=buildJapanDriveCountGeorgiaRuntimeProof({tap,plan:JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN});
 return Object.freeze({...retained,kind:'japan-drive-page-fill-georgia-runtime-tests-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.manifestSha256});
}
export function japanDrivePageFillGeorgiaRuntimeProofPassed(value,plan){
 return isJapanDrivePageFillProfile(plan)&&object(value)&&value.kind==='japan-drive-page-fill-georgia-runtime-tests-v1'
  &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree&&value.reviewedManifestSha256===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.manifestSha256
  &&japanDriveCountGeorgiaRuntimeProofPassed({...value,kind:'japan-drive-count-georgia-runtime-tests-v1',
   runtimeSha:JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN.runtimeSha,runtimeTree:JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN.runtimeTree,
   reviewedManifestSha256:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.manifestSha256},JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN);
}
