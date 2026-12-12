import {JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES as CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES} from './japan-drive-complete-binding.mjs';
import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from './europe-local-code-scope.mjs';
import {isJapanDriveCompleteProfile,japanDriveCompleteReleaseBindingReady,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
  JAPAN_DRIVE_COMPLETE_REVIEWED_FILES,JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS,
  verifyJapanDriveCompleteReviewedSource,verifyJapanDriveCompletePricingProjection,japanDriveCompletePricingProofPassed}
  from './japan-drive-complete-code-scope.mjs';
import {CATALOG_IDENTITY_EXACT_SOURCE_PROOF,CATALOG_IDENTITY_RUNTIME,CATALOG_IDENTITY_RETAINED_RUNTIME,
  CATALOG_IDENTITY_RELEASE_READY,CATALOG_IDENTITY_RETAINED_IMAGE,CATALOG_IDENTITY_RETAINED_SERVING_PLAN,
  CATALOG_IDENTITY_ALLOWED_PATHS,CATALOG_IDENTITY_REVIEWED_FILES,CATALOG_IDENTITY_FIXTURE_SOURCE_HASHES,
  CATALOG_IDENTITY_PRICING_FILES,CATALOG_IDENTITY_PRICING_DIFF,CATALOG_IDENTITY_PROTECTED_SOURCE_ENTRIES,CATALOG_IDENTITY_KNOWLEDGE_WITNESS,CATALOG_IDENTITY_PARENT_ACCEPTANCE,CATALOG_IDENTITY_MODE} from './catalog-identity-binding.mjs';
export * from './catalog-identity-binding.mjs';
export {JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS as CATALOG_IDENTITY_PRICING_ORIGINALS} from './japan-drive-complete-code-scope.mjs';
export const CATALOG_IDENTITY_PROJECTED_PRICING_PATHS=Object.freeze(["apps/web/lib/encyclopedia/calculation-index.ts","apps/web/lib/encyclopedia/shared-chassis-drive.ts","apps/web/lib/encyclopedia/shared-chassis-revision.json","apps/web/lib/encyclopedia/shared-chassis-startup.ts"]);

export const CATALOG_IDENTITY_CODE_PATHS=Object.freeze(CATALOG_IDENTITY_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('catalog_identity_'+code);};

export function catalogIdentityBindingReady(){
  const p=CATALOG_IDENTITY_EXACT_SOURCE_PROOF,rows=CATALOG_IDENTITY_REVIEWED_FILES;
  const retained=CATALOG_IDENTITY_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='catalog-chassis-drive-source-v1'&&CATALOG_IDENTITY_MODE==='chassis-and-japan-drive'
    &&p.retainedRuntime===CATALOG_IDENTITY_RETAINED_RUNTIME
    &&p.runtimeSha===CATALOG_IDENTITY_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===CATALOG_IDENTITY_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(CATALOG_IDENTITY_CODE_PATHS).size===p.files
    &&same(CATALOG_IDENTITY_CODE_PATHS,CATALOG_IDENTITY_ALLOWED_PATHS)
    &&same([...CATALOG_IDENTITY_CODE_PATHS].sort(),CATALOG_IDENTITY_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isJapanDriveCompleteProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha
    &&same(rows.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')),[{"path":"apps/web/lib/encyclopedia/calculation-index.ts","beforeMode":"100644","beforeSha256":"ffbd985c8112ad1c56ab926af869d3a1daac774e60ff8c9e96912bb0029a81d9","afterMode":"100644","afterSha256":"04b9e322246eaf20d098c4d5db78104f0a594857567bb8f7f8974eb4f4274039"},{"path":"apps/web/lib/encyclopedia/shared-chassis-drive.ts","beforeMode":null,"beforeSha256":null,"afterMode":"100644","afterSha256":"9fc9bfa2ec66ea519a2632be70d0dd6acdd87f8f9ea2ddaf5de8def3e096ae03"},{"path":"apps/web/lib/encyclopedia/shared-chassis-revision.json","beforeMode":null,"beforeSha256":null,"afterMode":"100644","afterSha256":"5440e71a0682149f6aa76a48d962b6f6c0536e490ae5a73028f84dec9d13c913"},{"path":"apps/web/lib/encyclopedia/shared-chassis-startup.ts","beforeMode":null,"beforeSha256":null,"afterMode":"100644","afterSha256":"8e9e85fddfb47384ec8b30177955ccb4e8b9f9f92dc82f854d282334b9a21520"}])
    &&same(rows.filter(row=>Object.hasOwn(JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS,row.path)).map(row=>row.path),
      ['apps/web/lib/encyclopedia/calculation-index.ts'])
    &&same(CATALOG_IDENTITY_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...CATALOG_IDENTITY_CODE_PATHS])].sort())
    &&same(CATALOG_IDENTITY_CODE_PATHS,[".dockerignore",".gitignore","apps/web/components/catalog/AjesCatalog.tsx","apps/web/components/catalog/CatalogLoadMore.tsx","apps/web/components/catalog/catalog-load-more-action.tsx","apps/web/instrumentation.ts","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/catalog/ajes-model-resolution.ts","apps/web/lib/catalog/ajes-public.ts","apps/web/lib/catalog/japan-awd-local-count.ts","apps/web/lib/catalog/japan-drive.ts","apps/web/lib/catalog/management-knowledge.ts","apps/web/lib/encyclopedia/calculation-index.ts","apps/web/lib/encyclopedia/shared-chassis-drive.ts","apps/web/lib/encyclopedia/shared-chassis-revision.json","apps/web/lib/encyclopedia/shared-chassis-startup.ts","scripts/encyclopedia/collect-shared-chassis.mjs","scripts/encyclopedia/prepare-calculation-index.mjs","scripts/encyclopedia/restore-calculation-index.mjs","scripts/encyclopedia/restore-shared-chassis.mjs","scripts/encyclopedia/verify-shared-chassis.mjs","tests/ajes-catalog-count-continuation.test.ts","tests/ajes-catalog-failure-diagnostic.test.ts","tests/ajes-count-unavailable.test.ts","tests/ajes-source-count.test.ts","tests/browser/japan-local-pages.mjs","tests/encyclopedia-release-index.test.ts","tests/encyclopedia-shared-chassis-startup.test.ts","tests/encyclopedia-technical-match.test.ts","tests/japan-chassis-route-integration.test.ts","tests/japan-drive-local-count.test.ts","tests/japan-drive-pricing-regression.test.ts","tests/japan-drive-saved-search.test.ts","tests/japan-drive-shared-chassis.test.ts","tests/japan-drive.test.ts","tests/japan-source-power.test.ts","tests/management-knowledge.test.ts"])
    &&sameRecord(CATALOG_IDENTITY_FIXTURE_SOURCE_HASHES,Object.fromEntries(Object.entries(CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES)
      .map(([file,before])=>[file,rows.find(row=>row.path===file)?.afterSha256??before])))
    &&digest(CATALOG_IDENTITY_PRICING_DIFF);
}
export function catalogIdentityIdentity(plan){
  const p=CATALOG_IDENTITY_EXACT_SOURCE_PROOF;
  return catalogIdentityBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isCatalogIdentityProfile(plan){
  return catalogIdentityIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),CATALOG_IDENTITY_CODE_PATHS);
}
export function catalogIdentityReleaseBindingReady(){
  return catalogIdentityBindingReady()&&CATALOG_IDENTITY_RELEASE_READY===true&&japanDriveCompleteReleaseBindingReady()
    &&object(CATALOG_IDENTITY_PARENT_ACCEPTANCE)
    &&CATALOG_IDENTITY_PARENT_ACCEPTANCE.runtimeSha===CATALOG_IDENTITY_RETAINED_RUNTIME
    &&CATALOG_IDENTITY_PARENT_ACCEPTANCE.imageId===CATALOG_IDENTITY_RETAINED_IMAGE
    &&CATALOG_IDENTITY_PARENT_ACCEPTANCE.reportSha256==='06a9f9ba7de3e13c2a793cd57134abc56a76f837236c3391cad95f30184043e6'
    &&CATALOG_IDENTITY_KNOWLEDGE_WITNESS?.passed===true
    &&CATALOG_IDENTITY_KNOWLEDGE_WITNESS.runtimeSha===CATALOG_IDENTITY_RUNTIME
    &&digest(CATALOG_IDENTITY_KNOWLEDGE_WITNESS.reportSha256)
    &&typeof CATALOG_IDENTITY_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(CATALOG_IDENTITY_RETAINED_IMAGE)
    &&CATALOG_IDENTITY_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function catalogIdentityReceipt(receipt){
  return catalogIdentityReleaseBindingReady()&&receipt?.release===CATALOG_IDENTITY_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===CATALOG_IDENTITY_RETAINED_RUNTIME
    &&receipt.retainedImageId===CATALOG_IDENTITY_RETAINED_IMAGE;
}
export function checkedCatalogIdentityAcceptedPredecessor(current){
  need(catalogIdentityReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===CATALOG_IDENTITY_RETAINED_RUNTIME
    &&current.imageId===CATALOG_IDENTITY_RETAINED_IMAGE
    &&current.pricingRuntimeSha===CATALOG_IDENTITY_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function catalogIdentitySourceProofPassed(proof,plan){
  return isCatalogIdentityProfile(plan)&&sameRecord(proof,CATALOG_IDENTITY_EXACT_SOURCE_PROOF);
}
export async function verifyCatalogIdentityReviewedSource({git,plan}){
  need(isCatalogIdentityProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,CATALOG_IDENTITY_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyJapanDriveCompleteReviewedSource({git,plan:CATALOG_IDENTITY_RETAINED_SERVING_PLAN});
  for(const row of CATALOG_IDENTITY_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of JAPAN_DRIVE_COMPLETE_REVIEWED_FILES.filter(row=>!CATALOG_IDENTITY_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return CATALOG_IDENTITY_EXACT_SOURCE_PROOF;
}
export async function verifyCatalogIdentityProtectedPricingBytes({git,plan}){
  need(isCatalogIdentityProfile(plan),'reviewed_release');
  // Keep the original pricing lineage and bind every byte of the projected drive reader.
  for(const file of Object.keys(JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS)){
    const before=hash(await git(['show',plan.retainedRuntime+':'+file]));
    const after=hash(await git(['show',plan.runtimeSha+':'+file]));
    if(file==='apps/web/lib/encyclopedia/calculation-index.ts'){
      const row=CATALOG_IDENTITY_REVIEWED_FILES.find(item=>item.path===file);
      need(row?.beforeSha256===before&&row?.afterSha256===after,'chassis_reader_bytes');
    }else need(before===after,'pricing_bytes');
  }
  return true;
}
export function catalogIdentityKnowledgeWitnessPassed(value,plan){
  const expected=CATALOG_IDENTITY_KNOWLEDGE_WITNESS;
  return isCatalogIdentityProfile(plan)&&object(expected)&&object(value)
    &&same(value,expected)&&Object.keys(value).sort().join(',')==='cases,kind,passed,producerHashes,reportSha256,reviewedManifestSha256,runtimeSha,runtimeTree,sourceHashes,testFiles,testInputHashes,version'
    &&value.version===1&&value.kind==='catalog-chassis-drive-fixtures-v1'
    &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
    &&value.reviewedManifestSha256===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.manifestSha256
    &&value.passed===true&&digest(value.reportSha256)
    &&Number.isSafeInteger(value.cases)&&value.cases===122
    &&sameRecord(value.sourceHashes,Object.fromEntries(CATALOG_IDENTITY_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])))
    &&Array.isArray(value.testFiles)&&value.testFiles.length===19&&new Set(value.testFiles).size===19
    &&object(value.testInputHashes)&&Object.keys(value.testInputHashes).length===24
    &&Object.values(value.testInputHashes).every(digest)&&value.testFiles.every(file=>Object.hasOwn(value.testInputHashes,file))
    &&object(value.producerHashes)&&Object.keys(value.producerHashes).sort().join(',')==='scripts/catalog-next/catalog-identity-runtime-evidence.mjs,scripts/catalog-next/knowledge-test-reporter.mjs'
    &&Object.values(value.producerHashes).every(digest);
}

export async function verifyCatalogIdentityPreservedData({git,plan}){
  need(isCatalogIdentityProfile(plan),'reviewed_release');
  for(const [path,entry] of Object.entries(CATALOG_IDENTITY_PROTECTED_SOURCE_ENTRIES)){
    need(typeof entry==='string'&&entry.length>0,'protected_data_pin');
    for(const revision of [plan.retainedRuntime,plan.runtimeSha])
      need(String(await git(['ls-tree','-z',revision,'--',':(literal)'+path]))===entry,'protected_data_bytes');
  }
  return true;
}

export async function verifyCatalogIdentityPricingProjection({git,plan}){
  await verifyCatalogIdentityReviewedSource({git,plan});
  const retainedPricingProjection=await verifyJapanDriveCompletePricingProjection({git,plan:CATALOG_IDENTITY_RETAINED_SERVING_PLAN});
  await verifyCatalogIdentityProtectedPricingBytes({git,plan});
  await verifyCatalogIdentityPreservedData({git,plan});
  // The pin comes from the actual native test producer, replayed by the builder
  // and again in CI before image preparation. Synthetic guard passes cannot bind it.
  need(catalogIdentityKnowledgeWitnessPassed(CATALOG_IDENTITY_KNOWLEDGE_WITNESS,plan),'knowledge_evidence_unbound');
  return Object.freeze({version:1,kind:'catalog-chassis-drive-pricing-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:CATALOG_IDENTITY_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.manifestSha256,
    retainedPricingProofPreserved:true,pricingEngineBytesPreserved:true,formulasUnchanged:true,
    engineConfigBytesPreserved:true,sourceGenerationBytesPreserved:true,retainedChassisCorpusBytesPreserved:true,
    chassisReaderProjection:CATALOG_IDENTITY_REVIEWED_FILES.filter(row=>CATALOG_IDENTITY_PROJECTED_PRICING_PATHS.includes(row.path)),
    protectedSourceEntries:CATALOG_IDENTITY_PROTECTED_SOURCE_ENTRIES,
    knowledgeProjection:CATALOG_IDENTITY_KNOWLEDGE_WITNESS});
}

export function catalogIdentityPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=CATALOG_IDENTITY_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return catalogIdentityIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===CATALOG_IDENTITY_PRICING_DIFF
    &&same(proof.pricingToServingFiles,CATALOG_IDENTITY_PRICING_FILES)
    &&p?.version===1&&p.kind==='catalog-chassis-drive-pricing-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS)
    &&japanDriveCompletePricingProofPassed(retainedProof,retained)
    &&['retainedPricingProofPreserved','pricingEngineBytesPreserved','formulasUnchanged',
      'engineConfigBytesPreserved','sourceGenerationBytesPreserved','retainedChassisCorpusBytesPreserved'].every(key=>p[key]===true)
    &&same(p.chassisReaderProjection,CATALOG_IDENTITY_REVIEWED_FILES.filter(row=>CATALOG_IDENTITY_PROJECTED_PRICING_PATHS.includes(row.path)))
    &&p.encyclopediaBytesPreserved===undefined
    &&sameRecord(p.protectedSourceEntries,CATALOG_IDENTITY_PROTECTED_SOURCE_ENTRIES)
    &&catalogIdentityKnowledgeWitnessPassed(p.knowledgeProjection,plan)
    &&['chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged',
      'georgiaPricingUnchanged','europePricingUnchanged','acceptedPricingProjectionPreserved','projectedPricingFiles'].every(key=>p[key]===undefined)
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}
