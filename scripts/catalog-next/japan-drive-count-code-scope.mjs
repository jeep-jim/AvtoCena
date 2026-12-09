import {createHash} from 'node:crypto';
import {isJapanDriveProfile,verifyJapanDriveReviewedSource,JAPAN_DRIVE_EXACT_SOURCE_PROOF,
 JAPAN_DRIVE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_CODE_PATHS,JAPAN_DRIVE_REVIEWED_FILES,
 JAPAN_DRIVE_PRICING_ORIGINALS,JAPAN_DRIVE_CALCULATION_PATH,
 buildJapanDriveGeorgiaRuntimeProof,japanDriveGeorgiaRuntimeProofPassed} from './japan-drive-code-scope.mjs';

// A separate successor of accepted CODE130. The accepted drive profile and its
// receipts remain immutable; this binding admits only the reviewed count/icon delta.
export const JAPAN_DRIVE_COUNT_RETAINED_RUNTIME='8f04ee098658b4c0930f3c47e69a23040a8af462';
export const JAPAN_DRIVE_COUNT_RETAINED_IMAGE='sha256:676ae9a23bbde92b3112bc58510614b7c07d629451b4eed6c46673919ba8b320';
export const JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN=Object.freeze({...JAPAN_DRIVE_RETAINED_SERVING_PLAN,
 retainedRuntime:JAPAN_DRIVE_EXACT_SOURCE_PROOF.retainedRuntime,
 runtimeSha:JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeTree,
 runtimeDiffSha256:JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS],
 pricingToServingDiffSha256:'82241c3db27dbeb5e919b6f18239fc6acdba573124f5b1e6ca7e4bbb50c539cc',
 pricingToServingFiles:[...new Set([...JAPAN_DRIVE_RETAINED_SERVING_PLAN.pricingToServingFiles,...JAPAN_DRIVE_CODE_PATHS])].sort()});
export const JAPAN_DRIVE_COUNT_REVIEWED_FILES=Object.freeze([
  {
    "path": ".github/workflows/verify-japan-drive-native.yml",
    "beforeMode": "100644",
    "beforeSha256": "cd44410b0301f43c7800c5f50cf25ccb7fe9c67ef2dfaae68a61a126d04f2fe8",
    "afterMode": "100644",
    "afterSha256": "f59578e99f5699f072ed46ff039e0824d30c64e75be9d2b28fd7581d43b85329"
  },
  {
    "path": "apps/web/components/catalog/CatalogCard.tsx",
    "beforeMode": "100644",
    "beforeSha256": "34564fd793a6e27361fb74202fd980053bdcb4cd4344b5a14c1e1179d8a3c734",
    "afterMode": "100644",
    "afterSha256": "42cbe46d661705470d2a251fc593ee580978d3f3d95660ccf90da91630eb44e1"
  },
  {
    "path": "apps/web/components/catalog/CatalogSelectionContext.tsx",
    "beforeMode": "100644",
    "beforeSha256": "b00d3bedc048f348e8499afbb9e8084b5524abe82f86350f3a645b57f032236e",
    "afterMode": "100644",
    "afterSha256": "2a0232eaf4a75a8b15463b6acd597c68e1774f19ba9c95b350776189c1e4d9c2"
  },
  {
    "path": "apps/web/components/catalog/JapanCatalogCount.tsx",
    "beforeMode": "100644",
    "beforeSha256": "b805f303baf22d0961858e99f4f320049d794b9e157b8c510e419ce2f3e9f005",
    "afterMode": "100644",
    "afterSha256": "1d158b578bfc54923e6c7583c51240ccc817b15b89ad5935919526511b6bcf19"
  },
  {
    "path": "apps/web/components/catalog/japan-count-request.ts",
    "beforeMode": "100644",
    "beforeSha256": "8c81ef62ed190ed75ae33e10062b9412e7e997d806e9d1cf314c3287d37be50f",
    "afterMode": "100644",
    "afterSha256": "e339df27a205628004eb2e6359082862d2671b6f211dc7bb39f09ca510208f7a"
  },
  {
    "path": "apps/web/lib/catalog/ajes-catalog.ts",
    "beforeMode": "100644",
    "beforeSha256": "6ee8d524f26aecacf766a005c48e211f3e274d9daa1e74b1065d222b2bf555f5",
    "afterMode": "100644",
    "afterSha256": "c14c777ed0a19bb230717d9c7fab3d432a9f750eceb7a4abf16da0a7bbaa4d52"
  },
  {
    "path": "apps/web/lib/catalog/ajes-count-display.ts",
    "beforeMode": "100644",
    "beforeSha256": "b4f004f4bd4488b7d1731055e2cad82cf77486e61407738be449dc45365d9db9",
    "afterMode": "100644",
    "afterSha256": "50f81f3d6cae802d9075583b479ae5cc84f4cff8cbf123a9e5f378eb162231a3"
  },
  {
    "path": "tests/ajes-catalog-count-continuation.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "4a3ee246386a99c4e0561bc5315778d0170846e99cc97a4e1f3d310ae74bf372",
    "afterMode": "100644",
    "afterSha256": "c54a3e2cbc781707a93c30ae29a6b6ac15bf5d254a8b9336905cab2acd264331"
  },
  {
    "path": "tests/ajes-catalog-failure-diagnostic.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "d1d1d4228a12dded9596053be103e7b8c49e120cab719fabe12932780fbb5ee1",
    "afterMode": "100644",
    "afterSha256": "8a58314707a43173c5d2a93471df884a95ba5c876dc7adf3dde6bcaad91fcb76"
  },
  {
    "path": "tests/ajes-count-unavailable.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "7b2b7c3a917fc1fdeb124f226cf630cdcdc1eb2a93138c39a579b25007521204",
    "afterMode": "100644",
    "afterSha256": "6563f5d3caf2db3f195f90cf932dbdffa9593ff50964da5eaa9dded8cea2bdf1"
  },
  {
    "path": "tests/ajes-source-count-display.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "af07de20d881a7253f2134d1973dee566c43ed13ca52ab468df3600f194a9ffa",
    "afterMode": "100644",
    "afterSha256": "adbda7f66807301bdbe9d2d01cf3361df96d93a79941977dc5d2e0d0790385a0"
  },
  {
    "path": "tests/ajes-source-count.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "c26977403ecf08ec182c7cd8251b7e124ea9921eafed488f8af20dd265611c91",
    "afterMode": "100644",
    "afterSha256": "5e691b3ae994aa41492a2815eda9ca295d3029b6c35c14277b65eeff35544aac"
  },
  {
    "path": "tests/browser/japan-drive-count-fixture.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "9c8c4eacef3db4bf289b302dde09b35b22b22f59f3f61713958f9697d3a98d5f"
  },
  {
    "path": "tests/browser/japan-drive-count.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "60e134ae6397d906e06f8c24c5bdbdf5f62b6ced821c20b694773af010cf62d3"
  },
  {
    "path": "tests/japan-count-lifecycle.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "755a0f25de90509bb23ac2f6ddfb821077013954f4efb8884917c762a2c961f5",
    "afterMode": "100644",
    "afterSha256": "94ea250b6bc384432280f5bf32605ace6c91c3c1c0d8465a3d425c129195acfa"
  },
  {
    "path": "tests/japan-source-power.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "28d1d64f76aa5b9d8ab1f286cd72abf18f280fd1cff71c2f7517ca54d60949e1",
    "afterMode": "100644",
    "afterSha256": "bffc7ae1a7b72d0769c62ff348c6a2507e2087032c62564af9fee92dd7bc2cd1"
  }
]);
export const JAPAN_DRIVE_COUNT_REQUIRED_PATHS=Object.freeze([
  ".github/workflows/verify-japan-drive-native.yml",
  "apps/web/components/catalog/CatalogCard.tsx",
  "apps/web/components/catalog/CatalogSelectionContext.tsx",
  "apps/web/components/catalog/JapanCatalogCount.tsx",
  "apps/web/components/catalog/japan-count-request.ts",
  "apps/web/lib/catalog/ajes-catalog.ts",
  "apps/web/lib/catalog/ajes-count-display.ts",
  "tests/ajes-catalog-count-continuation.test.ts",
  "tests/ajes-catalog-failure-diagnostic.test.ts",
  "tests/ajes-count-unavailable.test.ts",
  "tests/ajes-source-count-display.test.ts",
  "tests/ajes-source-count.test.ts",
  "tests/browser/japan-drive-count-fixture.tsx",
  "tests/browser/japan-drive-count.mjs",
  "tests/japan-count-lifecycle.test.ts",
  "tests/japan-source-power.test.ts"
]);
export const JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF=Object.freeze({
  "version": 1,
  "kind": "japan-drive-count-source-v1",
  "retainedRuntime": "8f04ee098658b4c0930f3c47e69a23040a8af462",
  "runtimeSha": "cddbf8b56612f71b4a18f55417adde16704109ad",
  "runtimeTree": "6bf127fe2e950022ab0827ad425acb79845d3261",
  "runtimeDiffSha256": "762d80554e431eaf10d634a40d3fa268677736550dabcbafdabda9502f902efa",
  "manifestSha256": "e98df120dbc410fb798eb271e6ea5dcc7070025ed503b4c8f57798b6771ac117",
  "files": 16
});
export const JAPAN_DRIVE_COUNT_CODE_PATHS=Object.freeze(JAPAN_DRIVE_COUNT_REVIEWED_FILES.map(row=>row.path).sort());
export const JAPAN_DRIVE_COUNT_PRICING_ORIGINALS=Object.freeze({...JAPAN_DRIVE_PRICING_ORIGINALS,
 [JAPAN_DRIVE_CALCULATION_PATH]:JAPAN_DRIVE_REVIEWED_FILES.find(row=>row.path===JAPAN_DRIVE_CALCULATION_PATH).afterSha256});
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const need=(x,code)=>{if(!x)throw Error('japan_drive_count_'+code);};
const safePath=x=>typeof x==='string'&&!x.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(x)
 &&!x.split('/').some(part=>['','.','..'].includes(part));
export function japanDriveCountBindingReady(){
 const p=JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,rows=JAPAN_DRIVE_COUNT_REVIEWED_FILES;
 return p.version===1&&p.kind==='japan-drive-count-source-v1'&&p.retainedRuntime===JAPAN_DRIVE_COUNT_RETAINED_RUNTIME
  &&revision(p.runtimeSha)&&revision(p.runtimeTree)&&p.runtimeSha!==p.retainedRuntime
  &&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)&&Number.isSafeInteger(p.files)&&p.files>0&&rows.length===p.files
  &&same(rows.map(row=>row.path),JAPAN_DRIVE_COUNT_CODE_PATHS)&&same(JAPAN_DRIVE_COUNT_REQUIRED_PATHS,JAPAN_DRIVE_COUNT_CODE_PATHS)
  &&new Set(JAPAN_DRIVE_COUNT_CODE_PATHS).size===p.files
  &&rows.every(row=>Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
   &&safePath(row.path)&&row.afterMode==='100644'&&digest(row.afterSha256)
   &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
   &&row.beforeSha256!==row.afterSha256)
  &&hash(JSON.stringify(rows))===p.manifestSha256
  &&isJapanDriveProfile(JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN)
  &&JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN.runtimeSha===p.retainedRuntime
  &&!JAPAN_DRIVE_COUNT_CODE_PATHS.some(name=>Object.hasOwn(JAPAN_DRIVE_COUNT_PRICING_ORIGINALS,name)||name.startsWith('apps/web/lib/encyclopedia/'));
}
export function japanDriveCountIdentity(plan){
 const p=JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF;
 return japanDriveCountBindingReady()&&plan?.codeScope==='catalog-georgia-local-v1'
  &&['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(k=>plan[k]===p[k])
  &&plan.acceptancePolicy==='georgia-functional-observed-timing-v1'&&plan.countAcceptance===undefined;
}
export function isJapanDriveCountProfile(plan){
 return japanDriveCountIdentity(plan)&&Array.isArray(plan.runtimeFiles)&&same([...plan.runtimeFiles].sort(),JAPAN_DRIVE_COUNT_CODE_PATHS);
}
export function japanDriveCountReceipt(receipt){
 return japanDriveCountBindingReady()&&receipt?.release===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha
  &&receipt.transition==='code-update'&&receipt.codeScope==='catalog-georgia-local-v1'
  &&receipt.acceptancePolicy==='georgia-functional-observed-timing-v1'&&receipt.countAcceptance===undefined
  &&receipt.retainedRuntimeSha===JAPAN_DRIVE_COUNT_RETAINED_RUNTIME&&receipt.retainedImageId===JAPAN_DRIVE_COUNT_RETAINED_IMAGE;
}
export function japanDriveCountSourceProofPassed(proof,plan){return isJapanDriveCountProfile(plan)&&same(proof,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF);}
export async function verifyJapanDriveCountReviewedSource({git,plan}){
 need(isJapanDriveCountProfile(plan),'reviewed_release');
 need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
 need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
 const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
 need(same(changed,JAPAN_DRIVE_COUNT_CODE_PATHS),'reviewed_files');
 need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
 await verifyJapanDriveReviewedSource({git,plan:JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN});
 for(const row of JAPAN_DRIVE_COUNT_REVIEWED_FILES)for(const [prefix,ref]of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
  const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
  if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
  else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
   &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
 }
 return JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF;
}
export async function verifyJapanDriveCountPricingProjection({git,plan}){
 await verifyJapanDriveCountReviewedSource({git,plan});
 for(const [file,digest]of Object.entries(JAPAN_DRIVE_COUNT_PRICING_ORIGINALS))
  for(const ref of [plan.retainedRuntime,plan.runtimeSha])need(hash(await git(['show',ref+':'+file]))===digest,'pricing_bytes');
 return Object.freeze({version:1,kind:'japan-drive-count-pricing-projection-v1',retainedRuntime:plan.retainedRuntime,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.manifestSha256,
  originalPricingFiles:JAPAN_DRIVE_COUNT_PRICING_ORIGINALS,acceptedPricingPathsUnchanged:true,formulasUnchanged:true,
  chinaPricingUnchanged:true,koreaPricingUnchanged:true,uaePricingUnchanged:true,greenPricingUnchanged:true,encyclopediaBytesPreserved:true});
}
export function japanDriveCountPricingProofPassed(proof,plan){
 const p=proof?.georgiaLocalPricingProjection,retained=JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN;
 return japanDriveCountIdentity(plan)&&p?.version===1&&p.kind==='japan-drive-count-pricing-projection-v1'
  &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===JAPAN_DRIVE_COUNT_RETAINED_RUNTIME
  &&p.reviewedManifestSha256===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.manifestSha256
  &&same(p.originalPricingFiles,JAPAN_DRIVE_COUNT_PRICING_ORIGINALS)
  &&['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
   'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'].every(k=>p[k]===true)
  &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
  &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
  &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
  &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}
export function buildJapanDriveCountGeorgiaRuntimeProof({tap,plan}){
 need(isJapanDriveCountProfile(plan),'runtime_test_profile');
 const retained=buildJapanDriveGeorgiaRuntimeProof({tap,plan:JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN});
 return Object.freeze({...retained,kind:'japan-drive-count-georgia-runtime-tests-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  reviewedManifestSha256:JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.manifestSha256});
}
export function japanDriveCountGeorgiaRuntimeProofPassed(value,plan){
 return isJapanDriveCountProfile(plan)&&object(value)&&value.kind==='japan-drive-count-georgia-runtime-tests-v1'
  &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree&&value.reviewedManifestSha256===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.manifestSha256
  &&japanDriveGeorgiaRuntimeProofPassed({...value,kind:'japan-drive-georgia-runtime-tests-v1',
   runtimeSha:JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN.runtimeSha,runtimeTree:JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN.runtimeTree,
   reviewedManifestSha256:JAPAN_DRIVE_EXACT_SOURCE_PROOF.manifestSha256},JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN);
}
