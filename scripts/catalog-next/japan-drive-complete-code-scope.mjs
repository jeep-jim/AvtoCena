import {JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES as CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES} from './japan-drive-speed-binding.mjs';
import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from './europe-local-code-scope.mjs';
import {isJapanDriveSpeedProfile,JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN,
  JAPAN_DRIVE_SPEED_REVIEWED_FILES,JAPAN_DRIVE_SPEED_PRICING_ORIGINALS,
  verifyJapanDriveSpeedReviewedSource,verifyJapanDriveSpeedPricingProjection,japanDriveSpeedPricingProofPassed}
  from './japan-drive-speed-code-scope.mjs';
import {JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_COMPLETE_RUNTIME,JAPAN_DRIVE_COMPLETE_RETAINED_RUNTIME,
  JAPAN_DRIVE_COMPLETE_RELEASE_READY,JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
  JAPAN_DRIVE_COMPLETE_ALLOWED_PATHS,JAPAN_DRIVE_COMPLETE_REVIEWED_FILES,JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES,
  JAPAN_DRIVE_COMPLETE_PRICING_FILES,JAPAN_DRIVE_COMPLETE_PRICING_DIFF,JAPAN_DRIVE_COMPLETE_PROTECTED_SOURCE_ENTRIES,JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS,JAPAN_DRIVE_COMPLETE_PARENT_ACCEPTANCE,JAPAN_DRIVE_COMPLETE_MODE} from './japan-drive-complete-binding.mjs';
export * from './japan-drive-complete-binding.mjs';
export {JAPAN_DRIVE_SPEED_PRICING_ORIGINALS as JAPAN_DRIVE_COMPLETE_PRICING_ORIGINALS} from './japan-drive-speed-code-scope.mjs';
export const JAPAN_DRIVE_COMPLETE_PROJECTED_PRICING_PATHS=Object.freeze(["apps/web/lib/catalog/rates.ts","apps/web/lib/effective-market-settings.ts","scripts/catalog-next/europe-pricing-worker-prices.mjs","scripts/catalog-next/korea-pricing-worker-prices.mjs","scripts/catalog-next/pricing-generation.mjs","scripts/catalog-next/pricing-worker-prices.mjs","scripts/catalog-next/uae-pricing-worker-prices.mjs"]);

export const JAPAN_DRIVE_COMPLETE_CODE_PATHS=Object.freeze(JAPAN_DRIVE_COMPLETE_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('japan_drive_complete_'+code);};

export function japanDriveCompleteBindingReady(){
  const p=JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF,rows=JAPAN_DRIVE_COMPLETE_REVIEWED_FILES;
  const retained=JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='catalog-knowledge-source-v1'&&JAPAN_DRIVE_COMPLETE_MODE==='knowledge-only'
    &&p.retainedRuntime===JAPAN_DRIVE_COMPLETE_RETAINED_RUNTIME
    &&p.runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===JAPAN_DRIVE_COMPLETE_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(JAPAN_DRIVE_COMPLETE_CODE_PATHS).size===p.files
    &&same(JAPAN_DRIVE_COMPLETE_CODE_PATHS,JAPAN_DRIVE_COMPLETE_ALLOWED_PATHS)
    &&same([...JAPAN_DRIVE_COMPLETE_CODE_PATHS].sort(),JAPAN_DRIVE_COMPLETE_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isJapanDriveSpeedProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.runtimeSha
    &&!rows.some(row=>Object.hasOwn(JAPAN_DRIVE_SPEED_PRICING_ORIGINALS,row.path))
    &&same(JAPAN_DRIVE_COMPLETE_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...JAPAN_DRIVE_COMPLETE_CODE_PATHS])].sort())
    &&same(JAPAN_DRIVE_COMPLETE_CODE_PATHS,["apps/web/app/(public)/cars/offer/[id]/page.tsx","apps/web/components/catalog/CatalogCard.tsx","apps/web/components/catalog/useSavedCalculationPreview.ts","apps/web/lib/catalog/catalog-saved-previews.ts","apps/web/lib/catalog/china-local-reader.ts","apps/web/lib/catalog/europe-local-reader.ts","apps/web/lib/catalog/georgia-local-reader.ts","apps/web/lib/catalog/green-corner-payment-rate.ts","apps/web/lib/catalog/green-local-reader.ts","apps/web/lib/catalog/korea-local-reader.ts","apps/web/lib/catalog/management-calculation-view.ts","apps/web/lib/catalog/management-calculation.ts","apps/web/lib/catalog/management-knowledge.ts","apps/web/lib/catalog/offer-display-data.ts","apps/web/lib/catalog/offer-metadata.ts","apps/web/lib/catalog/prepared-editorial-detail.ts","apps/web/lib/catalog/prepared-management-calculation.ts","apps/web/lib/catalog/prepared-pricing-context.ts","apps/web/lib/catalog/rates.ts","apps/web/lib/catalog/saved-calculation-preview.ts","apps/web/lib/catalog/uae-local-reader.ts","apps/web/lib/effective-market-settings.ts","scripts/catalog-next/europe-pricing-worker-prices.mjs","scripts/catalog-next/korea-pricing-worker-prices.mjs","scripts/catalog-next/pricing-generation.mjs","scripts/catalog-next/pricing-worker-prices.mjs","scripts/catalog-next/uae-pricing-worker-prices.mjs","tests/catalog-saved-preview-ui.test.ts","tests/catalog-saved-previews.test.ts","tests/georgia-offer-structured-data.test.ts","tests/green-offer-structured-data.test.ts","tests/helpers/china-pricing-worker-fixture.mjs","tests/helpers/europe-local-reader-fixture.mjs","tests/helpers/prepared-saved-calculation-fixture.ts","tests/management-knowledge.test.ts","tests/management-prepared-context.test.ts","tests/management-prepared-route.test.ts","tests/management-save-route.test.ts","tests/offer-navigation-performance.test.ts","tests/offer-share.test.ts"])
    &&sameRecord(JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES,Object.fromEntries(Object.entries(CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES)
      .map(([file,before])=>[file,rows.find(row=>row.path===file)?.afterSha256??before])))
    &&digest(JAPAN_DRIVE_COMPLETE_PRICING_DIFF);
}
export function japanDriveCompleteIdentity(plan){
  const p=JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF;
  return japanDriveCompleteBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isJapanDriveCompleteProfile(plan){
  return japanDriveCompleteIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),JAPAN_DRIVE_COMPLETE_CODE_PATHS);
}
export function japanDriveCompleteReleaseBindingReady(){
  return japanDriveCompleteBindingReady()&&JAPAN_DRIVE_COMPLETE_RELEASE_READY===true
    &&object(JAPAN_DRIVE_COMPLETE_PARENT_ACCEPTANCE)
    &&JAPAN_DRIVE_COMPLETE_PARENT_ACCEPTANCE.runtimeSha===JAPAN_DRIVE_COMPLETE_RETAINED_RUNTIME
    &&JAPAN_DRIVE_COMPLETE_PARENT_ACCEPTANCE.imageId===JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE
    &&JAPAN_DRIVE_COMPLETE_PARENT_ACCEPTANCE.reportSha256==='bf1d8f59038242c3b533a4a99836c8e0b77884cb190a85f0e5ab78d9149b09aa'
    &&JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS?.passed===true
    &&JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS.runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME
    &&digest(JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS.reportSha256)
    &&typeof JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE)
    &&JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function japanDriveCompleteReceipt(receipt){
  return japanDriveCompleteReleaseBindingReady()&&receipt?.release===JAPAN_DRIVE_COMPLETE_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===JAPAN_DRIVE_COMPLETE_RETAINED_RUNTIME
    &&receipt.retainedImageId===JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE;
}
export function checkedJapanDriveCompleteAcceptedPredecessor(current){
  need(japanDriveCompleteReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===JAPAN_DRIVE_COMPLETE_RETAINED_RUNTIME
    &&current.imageId===JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE
    &&current.pricingRuntimeSha===JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function japanDriveCompleteSourceProofPassed(proof,plan){
  return isJapanDriveCompleteProfile(plan)&&sameRecord(proof,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF);
}
export async function verifyJapanDriveCompleteReviewedSource({git,plan}){
  need(isJapanDriveCompleteProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,JAPAN_DRIVE_COMPLETE_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyJapanDriveSpeedReviewedSource({git,plan:JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN});
  for(const row of JAPAN_DRIVE_COMPLETE_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of JAPAN_DRIVE_SPEED_REVIEWED_FILES.filter(row=>!JAPAN_DRIVE_COMPLETE_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF;
}
export async function verifyJapanDriveCompleteProtectedPricingBytes({git,plan}){
  need(isJapanDriveCompleteProfile(plan),'reviewed_release');
  for(const file of Object.keys(JAPAN_DRIVE_SPEED_PRICING_ORIGINALS))
    need(hash(await git(['show',plan.runtimeSha+':'+file]))===hash(await git(['show',plan.retainedRuntime+':'+file])),'pricing_bytes');
  return true;
}
export function japanDriveCompleteKnowledgeWitnessPassed(value,plan){
  const expected=JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS;
  return isJapanDriveCompleteProfile(plan)&&object(expected)&&object(value)
    &&same(value,expected)&&Object.keys(value).sort().join(',')==='cases,kind,passed,producerHashes,reportSha256,reviewedManifestSha256,runtimeSha,runtimeTree,sourceHashes,testFiles,testInputHashes,version'
    &&value.version===1&&value.kind==='japan-drive-knowledge-fixtures-v1'
    &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
    &&value.reviewedManifestSha256===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.manifestSha256
    &&value.passed===true&&digest(value.reportSha256)
    &&Number.isSafeInteger(value.cases)&&value.cases>0
    &&sameRecord(value.sourceHashes,Object.fromEntries(JAPAN_DRIVE_COMPLETE_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])))
    &&Array.isArray(value.testFiles)&&value.testFiles.length===13&&new Set(value.testFiles).size===13
    &&object(value.testInputHashes)&&Object.keys(value.testInputHashes).length===18
    &&Object.values(value.testInputHashes).every(digest)&&value.testFiles.every(file=>Object.hasOwn(value.testInputHashes,file))
    &&object(value.producerHashes)&&Object.keys(value.producerHashes).sort().join(',')==='scripts/catalog-next/knowledge-runtime-evidence.mjs,scripts/catalog-next/knowledge-test-reporter.mjs'
    &&Object.values(value.producerHashes).every(digest);
}

export async function verifyJapanDriveCompletePreservedData({git,plan}){
  need(isJapanDriveCompleteProfile(plan),'reviewed_release');
  for(const [path,entry] of Object.entries(JAPAN_DRIVE_COMPLETE_PROTECTED_SOURCE_ENTRIES)){
    need(typeof entry==='string'&&entry.length>0,'protected_data_pin');
    for(const revision of [plan.retainedRuntime,plan.runtimeSha])
      need(String(await git(['ls-tree','-z',revision,'--',':(literal)'+path]))===entry,'protected_data_bytes');
  }
  return true;
}

export async function verifyJapanDriveCompletePricingProjection({git,plan}){
  await verifyJapanDriveCompleteReviewedSource({git,plan});
  const retainedPricingProjection=await verifyJapanDriveSpeedPricingProjection({git,plan:JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN});
  await verifyJapanDriveCompleteProtectedPricingBytes({git,plan});
  await verifyJapanDriveCompletePreservedData({git,plan});
  // The pin comes from the actual native test producer, replayed by the builder
  // and again in CI before image preparation. Synthetic guard passes cannot bind it.
  need(japanDriveCompleteKnowledgeWitnessPassed(JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS,plan),'knowledge_evidence_unbound');
  return Object.freeze({version:1,kind:'catalog-knowledge-pricing-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:JAPAN_DRIVE_SPEED_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.manifestSha256,
    retainedPricingProofPreserved:true,pricingEngineBytesPreserved:true,formulasUnchanged:true,
    engineConfigBytesPreserved:true,sourceGenerationBytesPreserved:true,encyclopediaBytesPreserved:true,
    protectedSourceEntries:JAPAN_DRIVE_COMPLETE_PROTECTED_SOURCE_ENTRIES,
    knowledgeProjection:JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS});
}

export function japanDriveCompletePricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return japanDriveCompleteIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===JAPAN_DRIVE_COMPLETE_PRICING_DIFF
    &&same(proof.pricingToServingFiles,JAPAN_DRIVE_COMPLETE_PRICING_FILES)
    &&p?.version===1&&p.kind==='catalog-knowledge-pricing-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,JAPAN_DRIVE_SPEED_PRICING_ORIGINALS)
    &&japanDriveSpeedPricingProofPassed(retainedProof,retained)
    &&['retainedPricingProofPreserved','pricingEngineBytesPreserved','formulasUnchanged',
      'engineConfigBytesPreserved','sourceGenerationBytesPreserved','encyclopediaBytesPreserved'].every(key=>p[key]===true)
    &&sameRecord(p.protectedSourceEntries,JAPAN_DRIVE_COMPLETE_PROTECTED_SOURCE_ENTRIES)
    &&japanDriveCompleteKnowledgeWitnessPassed(p.knowledgeProjection,plan)
    &&['chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged',
      'georgiaPricingUnchanged','europePricingUnchanged','acceptedPricingProjectionPreserved','projectedPricingFiles'].every(key=>p[key]===undefined)
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}
