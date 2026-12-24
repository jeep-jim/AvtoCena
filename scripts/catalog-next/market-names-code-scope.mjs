// Exact catalog-only descendant of 6721. New paths must be absent on the parent.
import {JAPAN_NATIONAL_RETAINED_IMAGE as installed6721Image} from './catalog-budget-recovery-binding.mjs';
import {createHash} from 'node:crypto';
import * as accepted from './catalog-budget-recovery-accepted-scope.mjs';

export const JAPAN_SUCCESSOR_CODE_SCOPE='catalog-japan-stability-v1';
// Reuse the established app-only producer family while keeping a distinct
// codeScope; this is required for future data-only preparation selection.
export const JAPAN_NATIONAL_MODE='japan-national-drive';
export const JAPAN_NATIONAL_RETAINED_RUNTIME=accepted.JAPAN_NATIONAL_RUNTIME;
export const JAPAN_NATIONAL_RUNTIME='0b4841bcc6ce0642f4617a3fd075040e8cf48b30';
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
    "afterSha256": "d661e4cf08638b1247cc8b7531f3acafaa1f383bcba3bd814874332e5a46273b"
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
    "afterSha256": "6ed5e176ff0d6a494b5ef49adf6b7ef81dca23c88f2df7ffe2b28a054386c172"
  },
  {
    "path": "apps/web/lib/catalog/ajes-model-resolution.ts",
    "beforeMode": "100644",
    "beforeSha256": "3f942c5b3c1b7ee9150c52f6f142df289f23612dc38c8c2d04a0175cd1a6afc6",
    "afterMode": "100644",
    "afterSha256": "fa13e6d06f45ff272e73f1fd6518ac06577864196fdd1b76ceb0882bf02067c8"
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
    "afterSha256": "9e1552120fc4651694b2eb7f2434db27ff54c8fb49c08311a9bcad265590842c"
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
    "afterSha256": "fae2a5a23224b730813170cf701727031897d98d199fff49451e6e512bd69041"
  },
  {
    "path": "tests/browser/model-suggestions-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "43176ff0530ac2d210d7f060af15f565622b1c7f2b015d9a4a24010e2772fc7a",
    "afterMode": "100644",
    "afterSha256": "8eb42fdfbf34f4e1e99c0dd4c129f4441386a44fd0cb750bb6a0f2f2206b9a15"
  },
  {
    "path": "tests/browser/model-suggestions.mjs",
    "beforeMode": "100644",
    "beforeSha256": "cd646e6b835283517e3df45b4b6753f0572842c949b3f6982f5e4789ea71ff8d",
    "afterMode": "100644",
    "afterSha256": "e9c67fc63a13cb49a73467e3f46e81ff38f37bfbb1a5d2c78a9bfb5c4a853284"
  },
  {
    "path": "tests/browser/sticky-catalog.mjs",
    "beforeMode": "100644",
    "beforeSha256": "b408111457e57472f82cd256589bef058bfd57e057eac5ce8487530d1a73329e",
    "afterMode": "100644",
    "afterSha256": "e4a446bd1ea39e08a1fff0b06ac9dfee3025d4ff3ec0aa375fde9e62614b1e55"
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
    "afterSha256": "8b93dbdf2ab5a2758c2bea710f89221aa028c14c2ab1c55fb075a93065dde95d"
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
    "afterSha256": "d52d66a7098b36360e189aa4d1b5cf698dde2e6bb6281def934d55203f200a81"
  }
]);
export const JAPAN_NATIONAL_ALLOWED_PATHS=Object.freeze(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>row.path));
export const JAPAN_NATIONAL_CODE_PATHS=JAPAN_NATIONAL_ALLOWED_PATHS;
export const JAPAN_NATIONAL_EXACT_SOURCE_PROOF=Object.freeze({"version":1,"kind":"market-names-source-v1","retainedRuntime":"6721b3804bb3d0d5d5668678f90fc0f8b518bab3","runtimeSha":"0b4841bcc6ce0642f4617a3fd075040e8cf48b30","runtimeTree":"eab1bf278e42040536abcb9fa1cfa38022003b77","runtimeDiffSha256":"f3ffba485d955a9f558dfd75f9bae8c7fbf52cd1d6571806a4e54c1f57408bea","manifestSha256":"1bc9e8cf6728de6344f167e836a349b5b943c9d5115187eebfbd2741c0d0b0d9","files":18});
export const JAPAN_NATIONAL_RETAINED_SERVING_PLAN=accepted.MARKET_NAMES_SERVING_PLAN??Object.freeze({
 ...accepted.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF[key]])),
 runtimeFiles:[...accepted.JAPAN_NATIONAL_CODE_PATHS],codeScope:accepted.JAPAN_SUCCESSOR_CODE_SCOPE,
 acceptancePolicy:accepted.JAPAN_SUCCESSOR_TIMING_POLICY,
 pricingToServingDiffSha256:accepted.JAPAN_NATIONAL_PRICING_DIFF,
 pricingToServingFiles:[...accepted.JAPAN_NATIONAL_PRICING_FILES],
});
export const JAPAN_NATIONAL_PRICING_DIFF='2abf546fd83e9348df391c993855c292f6abe7123d23ea8e2d1098c028ecf017';
export const JAPAN_NATIONAL_PRICING_FILES=Object.freeze([...accepted.JAPAN_NATIONAL_PRICING_FILES,...["apps/web/components/catalog/MarketFilterInventory.ts","apps/web/lib/catalog/model-discovery-pinyin.ts","apps/web/lib/catalog/model-discovery-series.ts","apps/web/lib/catalog/model-discovery-spelling.ts","apps/web/lib/catalog/model-suggestion-search.ts","tests/browser/model-suggestions-fixture.tsx","tests/catalog-market-model-availability.test.ts","tests/model-suggestion-search.test.ts"]].sort());
export const JAPAN_NATIONAL_PROJECTED_PRICING_PATHS=Object.freeze([]);
export const JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES=accepted.JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES;
export const JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES=Object.freeze({...accepted.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,
 'apps/web/components/catalog/CatalogFilters.tsx':'d661e4cf08638b1247cc8b7531f3acafaa1f383bcba3bd814874332e5a46273b'});
export const JAPAN_NATIONAL_KNOWLEDGE_WITNESS=Object.freeze({"version":1,"kind":"market-names-image-evidence-v1","runtimeSha":"0b4841bcc6ce0642f4617a3fd075040e8cf48b30","runtimeTree":"eab1bf278e42040536abcb9fa1cfa38022003b77","reviewedManifestSha256":"1bc9e8cf6728de6344f167e836a349b5b943c9d5115187eebfbd2741c0d0b0d9","passed":true,"cases":219,"actionRunId":"51497670741","artifactId":"17731128846","artifactSha256":"539ec03bf2b0097356c56208bd9aa49b984b86b83648f8ac7ad6131a8270f1e5","imageId":"sha256:e8cd170ff9136e267068cc95dc02498fc73f67430d0471affc71d5c6f3c629a8","imageArchiveSha256":"8332950897d69bd7ce8c4244c633890c8d78a34e8ddd21f93f61879435936b91"});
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
  &&p.runtimeSha===JAPAN_NATIONAL_RUNTIME&&p.files===18&&rows.length===18
  &&same(rows.map(row=>row.path),JAPAN_NATIONAL_CODE_PATHS)&&hash(JSON.stringify(rows))===p.manifestSha256
  &&digest(p.runtimeDiffSha256)&&accepted.isJapanNationalProfile(JAPAN_NATIONAL_RETAINED_SERVING_PLAN)
  &&JAPAN_NATIONAL_RETAINED_SERVING_PLAN.runtimeSha===p.retainedRuntime
  &&same(rows.map(row=>row.path),["apps/web/components/catalog/CatalogBrandMultiSelect.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/catalog/MarketFilterInventory.ts","apps/web/components/catalog/VehicleModelSearch.tsx","apps/web/lib/catalog/ajes-model-resolution.ts","apps/web/lib/catalog/model-discovery-pinyin.ts","apps/web/lib/catalog/model-discovery-query.ts","apps/web/lib/catalog/model-discovery-series.ts","apps/web/lib/catalog/model-discovery-spelling.ts","apps/web/lib/catalog/model-suggestion-search.ts","tests/browser/model-suggestions-fixture.tsx","tests/browser/model-suggestions.mjs","tests/browser/sticky-catalog.mjs","tests/catalog-market-model-availability.test.ts","tests/market-model-discovery.test.ts","tests/mercedes-g-discovery.test.ts","tests/model-discovery-query.test.ts","tests/model-suggestion-search.test.ts"]);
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
