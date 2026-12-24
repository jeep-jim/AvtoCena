// Exact catalog-only descendant of 6721. New paths must be absent on the parent.
import {JAPAN_NATIONAL_RETAINED_IMAGE as installed6721Image} from './catalog-budget-recovery-binding.mjs';
import {createHash} from 'node:crypto';
import * as accepted from './catalog-budget-recovery-accepted-scope.mjs';

export const JAPAN_SUCCESSOR_CODE_SCOPE='catalog-japan-stability-v1';
// Reuse the established app-only producer family while keeping a distinct
// codeScope; this is required for future data-only preparation selection.
export const JAPAN_NATIONAL_MODE='japan-national-drive';
export const JAPAN_NATIONAL_RETAINED_RUNTIME=accepted.JAPAN_NATIONAL_RUNTIME;
export const JAPAN_NATIONAL_RUNTIME='b493a575093ab7ade1dafb6022cecd8853879e02';
export const JAPAN_NATIONAL_RETAINED_IMAGE='sha256:b05d313732a47d2274b34528216e700b73cb7f68b2e577babf6408c9688336c4';
export const JAPAN_NATIONAL_RELEASE_READY=true;
export const JAPAN_NATIONAL_REVIEWED_FILES=Object.freeze([
  {
    "path": "apps/web/components/catalog/CatalogBrandMultiSelect.tsx",
    "beforeMode": "100644",
    "beforeSha256": "2ae315dceaadf99167e80e472e8f7d2618db0ca98f3166a6e658b445c6692230",
    "afterMode": "100644",
    "afterSha256": "0784ebd8198b3e55637b0de4a7942c252818d8fbdba2020253d55807295d23ae"
  },
  {
    "path": "apps/web/components/catalog/CatalogFilters.tsx",
    "beforeMode": "100644",
    "beforeSha256": "10635043495c9298991c58a34882817b57f927fe6dc9f1f59fe0249705f900fc",
    "afterMode": "100644",
    "afterSha256": "c17ade037f00b530a8c365d74fb242c4d3f967678b7914d34cb8c60007a9db2a"
  },
  {
    "path": "apps/web/components/catalog/MarketFilterInventory.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "6032319c872a5bd770cdd2788abb4279777c1833c28271cc2dc0e058a16ac745"
  },
  {
    "path": "apps/web/components/catalog/VehicleModelSearch.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e299d4dfa4d8a1bb28418548043ef10d6ad5f73cc428699921586094a78336a8",
    "afterMode": "100644",
    "afterSha256": "50ff4071655657d5a27bd9c53c8f0fa6ba446e9a4ebb78f42672e65ac9305c22"
  },
  {
    "path": "apps/web/lib/catalog/model-discovery-pinyin.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "78eb9be3399b58bba6578a3bd8f7e112aa9c86c1d362c4d55cbfdef8ffe5ce97"
  },
  {
    "path": "apps/web/lib/catalog/model-discovery-query.ts",
    "beforeMode": "100644",
    "beforeSha256": "ee7f96bcbf5b7628ca4a73a6a84d75c1a23547980bd022f390ed24f72a3f64e0",
    "afterMode": "100644",
    "afterSha256": "096821a3df1b66aefd04cd3338e20e2dec420626eb37643f17722ab36d1ffb2c"
  },
  {
    "path": "apps/web/lib/catalog/model-discovery-series.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "4bd3127a599af8b1daef3ce61815670b586c32924ea85aed19faf4a79032166b"
  },
  {
    "path": "apps/web/lib/catalog/model-discovery-spelling.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "1be70dff0f6812d22c7189967134a1895956326d852c6972df4fd51f7a26047d"
  },
  {
    "path": "apps/web/lib/catalog/model-suggestion-search.ts",
    "beforeMode": "100644",
    "beforeSha256": "aa6e3c0f1354469a4bd81e2ce63e9f85cc5369a99734e507ac2ef856bdb598a2",
    "afterMode": "100644",
    "afterSha256": "849cec19e05985b7526dfbe4eb6c61598523e233148299bed40293332071bb6d"
  },
  {
    "path": "tests/catalog-market-model-availability.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "1e990ffb1a3c206b2e487d52766771b465d7ec5ace5f68fec65a831b473a9683"
  },
  {
    "path": "tests/market-model-discovery.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "8be7fa4e5d509c51bcbc4839222c7559b8ebd2594ccc6fb80ebd1a89421ca054",
    "afterMode": "100644",
    "afterSha256": "c10a7665dd45b005021182297cb9f3465885cee00c37da468f341c7de33cd4ca"
  },
  {
    "path": "tests/mercedes-g-discovery.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "7b24dc8b67bd9f41d4bdc1253d64b214b3af6de7e8f58eff0720bf84a307b6dd",
    "afterMode": "100644",
    "afterSha256": "3097f0e94ca7190327d53203e55ab4d2594cd5cd5c563137a98e02f70a869206"
  },
  {
    "path": "tests/model-discovery-query.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "8078e9a326fbf21bbe35c6f5f567efd02a9915be9e6c10188f44e799a2e3568d",
    "afterMode": "100644",
    "afterSha256": "72ecdec8fee7220cf9e4fccc57419ba6677ffe8b525eb42ed43795a97100d142"
  },
  {
    "path": "tests/model-suggestion-search.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "a50a9af11c76e8371cf601bfad38499d6660f4e7d395c0a00fcc824afc2331fd",
    "afterMode": "100644",
    "afterSha256": "70ca6f6d150817033fd8d78541154715b34d45ce83088437217f4b932fee5125"
  }
]);
export const JAPAN_NATIONAL_ALLOWED_PATHS=Object.freeze(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>row.path));
export const JAPAN_NATIONAL_CODE_PATHS=JAPAN_NATIONAL_ALLOWED_PATHS;
export const JAPAN_NATIONAL_EXACT_SOURCE_PROOF=Object.freeze({"version":1,"kind":"market-names-source-v1","retainedRuntime":"6721b3804bb3d0d5d5668678f90fc0f8b518bab3","runtimeSha":"b493a575093ab7ade1dafb6022cecd8853879e02","runtimeTree":"9ef8a3a571e122e8a37b52ffbca6d86319617d34","runtimeDiffSha256":"43059e2aae90d4abed0e24f0a7e0e546c07a75ba21a4cceb4e13f40b5b4fe6a1","manifestSha256":"314baa5bc14dd6248c968378913e21f19a5aa705c8873d9651fdfd20dd03e6ec","files":14});
export const JAPAN_NATIONAL_RETAINED_SERVING_PLAN=accepted.MARKET_NAMES_SERVING_PLAN??Object.freeze({
 ...accepted.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF[key]])),
 runtimeFiles:[...accepted.JAPAN_NATIONAL_CODE_PATHS],codeScope:accepted.JAPAN_SUCCESSOR_CODE_SCOPE,
 acceptancePolicy:accepted.JAPAN_SUCCESSOR_TIMING_POLICY,
 pricingToServingDiffSha256:accepted.JAPAN_NATIONAL_PRICING_DIFF,
 pricingToServingFiles:[...accepted.JAPAN_NATIONAL_PRICING_FILES],
});
export const JAPAN_NATIONAL_PRICING_DIFF='e40c07bd7a6e3a50abaf22b035f1c7ff956c6f9516c666327e8911f2d3818510';
export const JAPAN_NATIONAL_PRICING_FILES=Object.freeze([...accepted.JAPAN_NATIONAL_PRICING_FILES,...["apps/web/components/catalog/MarketFilterInventory.ts","apps/web/lib/catalog/model-discovery-pinyin.ts","apps/web/lib/catalog/model-discovery-series.ts","apps/web/lib/catalog/model-discovery-spelling.ts","apps/web/lib/catalog/model-suggestion-search.ts","tests/catalog-market-model-availability.test.ts","tests/model-suggestion-search.test.ts"]].sort());
export const JAPAN_NATIONAL_PROJECTED_PRICING_PATHS=Object.freeze([]);
export const JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES=accepted.JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES;
export const JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES=Object.freeze({...accepted.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,
 'apps/web/components/catalog/CatalogFilters.tsx':'c17ade037f00b530a8c365d74fb242c4d3f967678b7914d34cb8c60007a9db2a'});
export const JAPAN_NATIONAL_KNOWLEDGE_WITNESS=Object.freeze({"version":1,"kind":"market-names-image-evidence-v1","runtimeSha":"b493a575093ab7ade1dafb6022cecd8853879e02","runtimeTree":"9ef8a3a571e122e8a37b52ffbca6d86319617d34","reviewedManifestSha256":"314baa5bc14dd6248c968378913e21f19a5aa705c8873d9651fdfd20dd03e6ec","passed":true,"cases":219,"actionRunId":"51361602200","artifactId":"17675711241","artifactSha256":"de8992a954696b80c38c19d5c7ec68ad1850045ad49581ee8f9d2a39a7189cae","imageId":"sha256:9e2a476e8a9df8b85558551c12e12aeb3e6cef7d96c20dee7537a23f36d8cb61","imageArchiveSha256":"2f90dd9f9d7800b4634eb276e10ceaa8a33e8579cdab73926925854f65b10a30"});
export const MARKET_NAMES_SERVING_PLAN=Object.freeze({...JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...JAPAN_NATIONAL_EXACT_SOURCE_PROOF,
 retainedRuntime:JAPAN_NATIONAL_RETAINED_RUNTIME,runtimeSha:JAPAN_NATIONAL_RUNTIME,
 runtimeTree:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeTree,runtimeDiffSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeDiffSha256,
 runtimeFiles:[...JAPAN_NATIONAL_CODE_PATHS],codeScope:JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:accepted.JAPAN_SUCCESSOR_TIMING_POLICY,
 pricingToServingDiffSha256:JAPAN_NATIONAL_PRICING_DIFF,pricingToServingFiles:[...JAPAN_NATIONAL_PRICING_FILES]});
export {JAPAN_NATIONAL_PRICING_ORIGINALS} from './catalog-budget-recovery-accepted-scope.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const need=(value,code)=>{if(!value)throw Error('market_names_'+code);};

export function japanNationalBindingReady(){
 const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF,rows=JAPAN_NATIONAL_REVIEWED_FILES;
 return p.kind==='market-names-source-v1'&&p.retainedRuntime===accepted.JAPAN_NATIONAL_RUNTIME
  &&p.runtimeSha===JAPAN_NATIONAL_RUNTIME&&p.files===14&&rows.length===14
  &&same(rows.map(row=>row.path),JAPAN_NATIONAL_CODE_PATHS)&&hash(JSON.stringify(rows))===p.manifestSha256
  &&digest(p.runtimeDiffSha256)&&accepted.isJapanNationalProfile(JAPAN_NATIONAL_RETAINED_SERVING_PLAN)
  &&JAPAN_NATIONAL_RETAINED_SERVING_PLAN.runtimeSha===p.retainedRuntime
  &&same(rows.map(row=>row.path),["apps/web/components/catalog/CatalogBrandMultiSelect.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/catalog/MarketFilterInventory.ts","apps/web/components/catalog/VehicleModelSearch.tsx","apps/web/lib/catalog/model-discovery-pinyin.ts","apps/web/lib/catalog/model-discovery-query.ts","apps/web/lib/catalog/model-discovery-series.ts","apps/web/lib/catalog/model-discovery-spelling.ts","apps/web/lib/catalog/model-suggestion-search.ts","tests/catalog-market-model-availability.test.ts","tests/market-model-discovery.test.ts","tests/mercedes-g-discovery.test.ts","tests/model-discovery-query.test.ts","tests/model-suggestion-search.test.ts"]);
}
export function japanNationalIdentity(plan){
 const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
 return japanNationalBindingReady()&&plan?.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE
  &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
  &&plan.acceptancePolicy===accepted.JAPAN_SUCCESSOR_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isJapanNationalProfile(plan){
 return japanNationalIdentity(plan)&&same([...plan.runtimeFiles].sort(),[...JAPAN_NATIONAL_CODE_PATHS].sort())
  &&plan.pricingToServingDiffSha256===JAPAN_NATIONAL_PRICING_DIFF
  &&same(plan.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES);
}
export function japanNationalReleaseBindingReady(){
 return japanNationalBindingReady()&&JAPAN_NATIONAL_RELEASE_READY&&accepted.japanNationalReleaseBindingReady()
  &&JAPAN_NATIONAL_RETAINED_IMAGE===installed6721Image
  &&japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,MARKET_NAMES_SERVING_PLAN);
}
export function japanNationalReceipt(receipt){
 return japanNationalReleaseBindingReady()&&receipt?.release===JAPAN_NATIONAL_RUNTIME&&receipt.transition==='code-update'
  &&receipt.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE&&receipt.acceptancePolicy===accepted.JAPAN_SUCCESSOR_TIMING_POLICY
  &&receipt.countAcceptance===undefined&&receipt.retainedRuntimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
  &&receipt.retainedImageId===JAPAN_NATIONAL_RETAINED_IMAGE;
}
const acceptedParent=current=>current?.runtimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
 &&current.imageId===JAPAN_NATIONAL_RETAINED_IMAGE&&current.proof?.kind==='china-accepted-proof-v1';
export function japanNationalCodeProducerPassed(plan,current){
 return isJapanNationalProfile(plan)&&japanNationalReleaseBindingReady()&&current?.market==='china'
  &&current.proof?.kind==='china-accepted-proof-v1'
  &&(acceptedParent(current)||current.runtimeSha===JAPAN_NATIONAL_RUNTIME&&current.pricingRuntimeSha===plan.pricingRuntimeSha);
}
export function checkedJapanNationalAcceptedPredecessor(current){
 need(japanNationalReleaseBindingReady(),'accepted_parent_unbound');need(acceptedParent(current),'accepted_parent');return current;
}
export function japanNationalSourceProofPassed(proof,plan){return isJapanNationalProfile(plan)&&same(proof,JAPAN_NATIONAL_EXACT_SOURCE_PROOF);}
export async function verifyJapanNationalReviewedSource({git,plan}){
 need(isJapanNationalProfile(plan),'reviewed_release');
 need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
 need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
 const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
 need(same(changed,[...JAPAN_NATIONAL_CODE_PATHS].sort()),'reviewed_files');
 need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
 await accepted.verifyJapanNationalReviewedSource({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
 for(const row of JAPAN_NATIONAL_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
  const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
  if(prefix==='before'&&row.beforeMode===null){need(entry===''&&row.beforeSha256===null,'new_path');continue;}
  need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')
   &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
 }
 return JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
}
export async function verifyJapanNationalProtectedPricingBytes({git,plan}){
 for(const file of Object.keys(accepted.JAPAN_NATIONAL_PRICING_ORIGINALS)){

  need(hash(await git(['show',plan.retainedRuntime+':'+file]))===hash(await git(['show',plan.runtimeSha+':'+file])),'pricing_bytes');
 }
 return true;
}
export async function verifyJapanNationalPreservedData({git,plan}){
 for(const [file,entry] of Object.entries(JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES))for(const ref of [plan.retainedRuntime,plan.runtimeSha])
  need(String(await git(['ls-tree','-z',ref,'--',':(literal)'+file]))===entry,'protected_data_bytes');
 return true;
}
export function japanNationalKnowledgeWitnessPassed(value,plan){
 return isJapanNationalProfile(plan)&&object(value)&&same(value,JAPAN_NATIONAL_KNOWLEDGE_WITNESS)
  &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree&&value.passed===true&&value.cases===219
  &&value.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&digest(value.artifactSha256)&&digest(value.imageArchiveSha256)&&/^sha256:[a-f0-9]{64}$/.test(value.imageId);
}
export async function verifyJapanNationalPricingProjection({git,plan}){
 await verifyJapanNationalReviewedSource({git,plan});
 const retainedPricingProjection=await accepted.verifyJapanNationalPricingProjection({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
 await verifyJapanNationalProtectedPricingBytes({git,plan});await verifyJapanNationalPreservedData({git,plan});
 need(japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,plan),'evidence_unbound');
 return Object.freeze({version:1,kind:'market-names-pricing-v1',retainedRuntime:plan.retainedRuntime,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
  originalPricingFiles:accepted.JAPAN_NATIONAL_PRICING_ORIGINALS,retainedPricingProjection,
  retainedSourceManifestSha256:accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
  retainedPricingProofPreserved:true,pricingEngineBytesPreserved:true,formulasUnchanged:true,
  calculationIndexPolicyPreserved:true,sourceFieldsPreserved:true,ambiguousMatchesRemainUnassigned:true,
  engineConfigBytesPreserved:true,sourceGenerationBytesPreserved:true,retainedChassisCorpusBytesPreserved:true,
  protectedSourceEntries:JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES,knowledgeProjection:JAPAN_NATIONAL_KNOWLEDGE_WITNESS});
}
export function japanNationalPricingProofPassed(proof,plan){
 const p=proof?.europeLocalPricingProjection,retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
 const previous=p?.retainedPricingProjection;
 const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
  pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
  pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
  retainedPricingToServingDiffSha256:accepted.JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
  protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
 return isJapanNationalProfile(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
  &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
  &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
  &&proof.pricingToServingDiffSha256===JAPAN_NATIONAL_PRICING_DIFF&&same(proof.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES)
  &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256
  &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
  &&p?.kind==='market-names-pricing-v1'&&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
  &&p.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&p.retainedSourceManifestSha256===accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&same(p.originalPricingFiles,accepted.JAPAN_NATIONAL_PRICING_ORIGINALS)
  &&accepted.japanNationalPricingProofPassed(retainedProof,retained)
  &&['retainedPricingProofPreserved','formulasUnchanged','calculationIndexPolicyPreserved','sourceFieldsPreserved',
   'ambiguousMatchesRemainUnassigned','engineConfigBytesPreserved','sourceGenerationBytesPreserved','retainedChassisCorpusBytesPreserved']
   .every(key=>p[key]===true)&&p.pricingEngineBytesPreserved===true
  &&same(p.protectedSourceEntries,JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES)
  &&japanNationalKnowledgeWitnessPassed(p.knowledgeProjection,plan)&&proof.sharedPricingExportOnly===undefined;
}
