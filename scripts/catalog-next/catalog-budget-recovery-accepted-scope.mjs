// Additive lifecycle successor. Accepted 9c045ef and all older profiles retain their exact source contracts.
import {createHash} from 'node:crypto';
export const JAPAN_SUCCESSOR_CODE_SCOPE='catalog-japan-stability-v1';
export const JAPAN_SUCCESSOR_TIMING_POLICY='japan-functional-observed-timing-v1';
import * as initial from './japan-first-results-scope.mjs';
import * as lifecycle from './japan-lifecycle-scope.mjs';
import * as earlier from './japan-national-successor-scope.mjs';
import * as grandparent from './japan-national-code-scope.mjs';
import {JAPAN_NATIONAL_EXACT_SOURCE_PROOF,JAPAN_NATIONAL_RUNTIME,JAPAN_NATIONAL_RETAINED_RUNTIME,
  JAPAN_NATIONAL_RELEASE_READY,JAPAN_NATIONAL_RETAINED_IMAGE,JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
  JAPAN_NATIONAL_ALLOWED_PATHS,JAPAN_NATIONAL_REVIEWED_FILES,JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,
  JAPAN_NATIONAL_PRICING_FILES,JAPAN_NATIONAL_PRICING_DIFF,JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES,JAPAN_NATIONAL_KNOWLEDGE_WITNESS,JAPAN_NATIONAL_PARENT_ACCEPTANCE,JAPAN_NATIONAL_MODE} from './catalog-budget-recovery-accepted-binding.mjs';
export * from './catalog-budget-recovery-accepted-binding.mjs';
export {JAPAN_NATIONAL_PRICING_ORIGINALS} from './japan-national-successor-scope.mjs';
export const JAPAN_NATIONAL_PROJECTED_PRICING_PATHS=Object.freeze([]);

export const JAPAN_NATIONAL_CODE_PATHS=Object.freeze(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('japan_national_'+code);};

export function japanNationalBindingReady(){
  const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF,rows=JAPAN_NATIONAL_REVIEWED_FILES;
  const retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='japan-national-drive-source-v1'&&JAPAN_NATIONAL_MODE==='japan-national-drive'
    &&p.retainedRuntime===JAPAN_NATIONAL_RETAINED_RUNTIME
    &&p.runtimeSha===JAPAN_NATIONAL_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===JAPAN_NATIONAL_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(JAPAN_NATIONAL_CODE_PATHS).size===p.files
    &&same(JAPAN_NATIONAL_CODE_PATHS,JAPAN_NATIONAL_ALLOWED_PATHS)
    &&same([...JAPAN_NATIONAL_CODE_PATHS].sort(),JAPAN_NATIONAL_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&initial.isJapanNationalProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===initial.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha
    &&same(rows.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')).map(row=>row.path),
      ['apps/web/lib/encyclopedia/calculation-evidence.ts','apps/web/lib/encyclopedia/calculation-index.ts'])
    &&same(rows.filter(row=>Object.hasOwn(initial.JAPAN_NATIONAL_PRICING_ORIGINALS,row.path)).map(row=>row.path),
      ['apps/web/lib/encyclopedia/calculation-index.ts'])
    &&same(JAPAN_NATIONAL_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...JAPAN_NATIONAL_CODE_PATHS])].sort())
    &&same(JAPAN_NATIONAL_CODE_PATHS,["apps/web/app/(public)/api/catalog/search/route.ts","apps/web/app/(public)/cars/offer/[id]/page.tsx","apps/web/app/api/catalog/offer-redirect/[id]/route.ts","apps/web/components/catalog/AjesCatalog.tsx","apps/web/components/catalog/AjesRail.tsx","apps/web/components/catalog/BrandLogoRail.tsx","apps/web/components/catalog/CatalogCard.tsx","apps/web/components/catalog/CatalogContent.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/catalog/CatalogLoadMore.tsx","apps/web/components/catalog/JapanCatalogCount.tsx","apps/web/components/catalog/PriceTrend.tsx","apps/web/components/catalog/RecoverablePhoto.tsx","apps/web/components/catalog/VehicleGallery.tsx","apps/web/components/catalog/japan-count-request.ts","apps/web/components/catalog/protected-photo-retry.ts","apps/web/components/home/HomeJapanFilteredRail.tsx","apps/web/components/site/CollectionControls.tsx","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/catalog/ajes-query.ts","apps/web/lib/catalog/catalog-model-text-selection.ts","apps/web/lib/catalog/collection-controls-schema.ts","apps/web/lib/catalog/europe-cover.ts","apps/web/lib/catalog/europe-local-reader.ts","apps/web/lib/catalog/georgia-advertised-volume.ts","apps/web/lib/catalog/japan-awd-filtered.ts","apps/web/lib/catalog/japan-awd-summary.ts","apps/web/lib/catalog/japan-projection-ready.ts","apps/web/lib/catalog/mercedes-g-discovery.ts","apps/web/lib/catalog/model-discovery-query.ts","apps/web/lib/catalog/presentation.ts","apps/web/lib/encyclopedia/calculation-evidence.ts","apps/web/lib/encyclopedia/calculation-index.ts","tests/ajes-catalog-count-continuation.test.ts","tests/ajes-catalog-failure-diagnostic.test.ts","tests/ajes-count-display.test.ts","tests/ajes-count-unavailable.test.ts","tests/ajes-empty-detail-validation.test.ts","tests/ajes-long-query-transport.test.ts","tests/ajes-model-recovery.test.ts","tests/autocatalog-ui.test.ts","tests/autopapa-georgia-current-parser-20260812.test.ts","tests/browser/ajes-pagination.mjs","tests/browser/catalog-load-more-feedback.mjs","tests/browser/catalog-load-more.mjs","tests/browser/catalog-sidebar-check.mjs","tests/browser/city-picker.mjs","tests/browser/collection-controls.mjs","tests/browser/europe-local-reader.mjs","tests/browser/green-dealer-layout.mjs","tests/catalog-budget-eligibility-cache.test.ts","tests/catalog-card-contract.test.ts","tests/catalog-current-pipeline-contract.test.ts","tests/catalog-filter-ui.test.ts","tests/catalog-market-landing.test.ts","tests/catalog-market-section-result.test.ts","tests/catalog-mobile-de-identity-policy.test.ts","tests/catalog-mobile-pagination.test.ts","tests/catalog-photo-retry.test.ts","tests/catalog-price-trend.test.ts","tests/catalog-projection-reuse.test.ts","tests/catalog-public-truth-seo.test.ts","tests/catalog-ui-neutral-preliminary-20260812.test.ts","tests/catalog-v2-policy.test.ts","tests/catalog-v3-source-input-policy.test.ts","tests/encyclopedia-power-volume-consistency.test.ts","tests/europe-cover-recovery.test.ts","tests/georgia-advertised-volume.test.ts","tests/georgia-current-route-contract-20260812.test.ts","tests/georgia-model-title.test.ts","tests/georgia-price-trend-render.test.ts","tests/green-corner-dealer-layout.test.ts","tests/helpers/catalog-web-aliases.ts","tests/home-japan-preview.test.ts","tests/home-showcase-priced-first.test.ts","tests/japan-count-list-recovery.test.ts","tests/japan-drive-visible-pricing.test.ts","tests/japan-filter-queue.test.ts","tests/japan-filtered-observation-publication.test.ts","tests/japan-model-directory-metadata.test.ts","tests/japan-projection-ready.test.ts","tests/japan-rail-visibility.test.ts","tests/japan-selected-count-recovery.test.ts","tests/japan-truck-tail.test.ts","tests/mercedes-g-discovery.test.ts","tests/myauto-list-source.test.ts","tests/price-trend-direction.test.ts","tests/recycling-power-ui.test.ts","tests/vehicle-knowledge.test.ts"])
    &&sameRecord(JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,Object.fromEntries(Object.entries(initial.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES)
      .map(([file,before])=>[file,rows.find(row=>row.path===file)?.afterSha256??before])))
    &&digest(JAPAN_NATIONAL_PRICING_DIFF);
}
export function japanNationalIdentity(plan){
  const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
  return japanNationalBindingReady()&&plan?.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===JAPAN_SUCCESSOR_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isJapanNationalProfile(plan){
  return japanNationalIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),JAPAN_NATIONAL_CODE_PATHS);
}
export function japanNationalReleaseBindingReady(){
  return japanNationalBindingReady()&&JAPAN_NATIONAL_RELEASE_READY===true&&initial.japanNationalReleaseBindingReady()
    &&object(JAPAN_NATIONAL_PARENT_ACCEPTANCE)
    &&JAPAN_NATIONAL_PARENT_ACCEPTANCE.runtimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
    &&JAPAN_NATIONAL_PARENT_ACCEPTANCE.imageId===JAPAN_NATIONAL_RETAINED_IMAGE
    &&JAPAN_NATIONAL_PARENT_ACCEPTANCE.reportSha256==='58b268f7a91e9b3f8ea0dcb3dfd525f129e7e13abecdefc20e3c72be398ddfd5'
    &&JAPAN_NATIONAL_KNOWLEDGE_WITNESS?.passed===true
    &&JAPAN_NATIONAL_KNOWLEDGE_WITNESS.runtimeSha===JAPAN_NATIONAL_RUNTIME
    &&digest(JAPAN_NATIONAL_KNOWLEDGE_WITNESS.reportSha256)
    &&typeof JAPAN_NATIONAL_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(JAPAN_NATIONAL_RETAINED_IMAGE)
    &&JAPAN_NATIONAL_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function japanNationalReceipt(receipt){
  return japanNationalReleaseBindingReady()&&receipt?.release===JAPAN_NATIONAL_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE
    &&receipt.acceptancePolicy===JAPAN_SUCCESSOR_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
    &&receipt.retainedImageId===JAPAN_NATIONAL_RETAINED_IMAGE;
}
// The reviewed image's comparison starts at the historical pricing checkout.
// A generation carried through the audited Japan release keeps its
// actual producer across the code-only move. The caller authenticates the
// complete host receipt and requires identical generation and source bytes.
export function japanNationalCodeProducerPassed(plan,current){
  const retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
  if(plan?.market!=='china'||!isJapanNationalProfile(plan)||!japanNationalReleaseBindingReady()
    ||plan.pricingRuntimeSha!==retained.pricingRuntimeSha||plan.pricingRuntimeTree!==retained.pricingRuntimeTree
    ||plan.pricingToServingDiffSha256!==JAPAN_NATIONAL_PRICING_DIFF
    ||!same(plan.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES)
    ||current?.market!=='china'||current.proof?.kind!=='china-accepted-proof-v1')return false;
  // An already accepted release can only take the no-op path. The caller
  // checks its exact image and never constructs a new candidate in this case.
  if(current.runtimeSha===JAPAN_NATIONAL_RUNTIME)
    return [retained.pricingRuntimeSha,'a10b2aed9dc8f2c60e80c7004515a24b66ed441d',grandparent.JAPAN_NATIONAL_RETAINED_RUNTIME,earlier.JAPAN_NATIONAL_RETAINED_RUNTIME,lifecycle.JAPAN_NATIONAL_RETAINED_RUNTIME,initial.JAPAN_NATIONAL_RETAINED_RUNTIME,JAPAN_NATIONAL_RETAINED_RUNTIME,JAPAN_NATIONAL_RUNTIME].includes(current.pricingRuntimeSha);
  return japanNationalAcceptedParent(current);
}
function japanNationalAcceptedParent(current){
  return current?.runtimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
    &&current.imageId===JAPAN_NATIONAL_RETAINED_IMAGE
    &&[JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingRuntimeSha,'a10b2aed9dc8f2c60e80c7004515a24b66ed441d',grandparent.JAPAN_NATIONAL_RETAINED_RUNTIME,earlier.JAPAN_NATIONAL_RETAINED_RUNTIME,lifecycle.JAPAN_NATIONAL_RETAINED_RUNTIME,initial.JAPAN_NATIONAL_RETAINED_RUNTIME,JAPAN_NATIONAL_RETAINED_RUNTIME].includes(current.pricingRuntimeSha)
    &&current.proof?.kind==='china-accepted-proof-v1';
}
export function checkedJapanNationalAcceptedPredecessor(current){
  need(japanNationalReleaseBindingReady(),'accepted_parent_unbound');
  need(japanNationalAcceptedParent(current),'accepted_parent');
  return current;
}
export function japanNationalSourceProofPassed(proof,plan){
  return isJapanNationalProfile(plan)&&sameRecord(proof,JAPAN_NATIONAL_EXACT_SOURCE_PROOF);
}
export async function verifyJapanNationalReviewedSource({git,plan}){
  need(isJapanNationalProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,JAPAN_NATIONAL_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await initial.verifyJapanNationalReviewedSource({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
  for(const row of JAPAN_NATIONAL_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of initial.JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>!JAPAN_NATIONAL_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
}
export async function verifyJapanNationalProtectedPricingBytes({git,plan}){
  need(isJapanNationalProfile(plan),'reviewed_release');
  // Keep every historical pricing byte except the one explicitly reviewed
  // evidence-selection policy. The actual price formula and configuration stay pinned.
  for(const file of Object.keys(initial.JAPAN_NATIONAL_PRICING_ORIGINALS)){
    if(file==='apps/web/lib/encyclopedia/calculation-index.ts')continue;
    const before=hash(await git(['show',plan.retainedRuntime+':'+file]));
    const after=hash(await git(['show',plan.runtimeSha+':'+file]));
    need(before===after,'pricing_bytes');
  }
  return true;
}
export function japanNationalKnowledgeWitnessPassed(value,plan){
  const expected=JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
  return isJapanNationalProfile(plan)&&object(expected)&&object(value)
    &&same(value,expected)&&Object.keys(value).sort().join(',')==='cases,kind,passed,producerHashes,reportSha256,reviewedManifestSha256,runtimeSha,runtimeTree,sourceHashes,testFiles,testInputHashes,version'
    &&value.version===1&&value.kind==='japan-national-drive-fixtures-v1'
    &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree
    &&value.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
    &&value.passed===true&&digest(value.reportSha256)
    &&Number.isSafeInteger(value.cases)&&value.cases===402
    &&sameRecord(value.sourceHashes,Object.fromEntries(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])))
    &&Array.isArray(value.testFiles)&&value.testFiles.length===37&&new Set(value.testFiles).size===37
    &&object(value.testInputHashes)&&Object.keys(value.testInputHashes).length===42
    &&Object.values(value.testInputHashes).every(digest)&&value.testFiles.every(file=>Object.hasOwn(value.testInputHashes,file))
    &&object(value.producerHashes)&&Object.keys(value.producerHashes).sort().join(',')==='scripts/catalog-next/japan-lifecycle-runtime-evidence.mjs,scripts/catalog-next/knowledge-test-reporter.mjs'
    &&Object.values(value.producerHashes).every(digest);
}

export async function verifyJapanNationalPreservedData({git,plan}){
  need(isJapanNationalProfile(plan),'reviewed_release');
  for(const [path,entry] of Object.entries(JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES)){
    need(typeof entry==='string'&&entry.length>0,'protected_data_pin');
    for(const revision of [plan.retainedRuntime,plan.runtimeSha])
      need(String(await git(['ls-tree','-z',revision,'--',':(literal)'+path]))===entry,'protected_data_bytes');
  }
  return true;
}

export async function verifyJapanNationalPricingProjection({git,plan}){
  await verifyJapanNationalReviewedSource({git,plan});
  const retainedPricingProjection=await initial.verifyJapanNationalPricingProjection({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
  await verifyJapanNationalProtectedPricingBytes({git,plan});
  await verifyJapanNationalPreservedData({git,plan});
  // The pin comes from the actual native test producer, replayed by the builder
  // and again in CI before image preparation. Synthetic guard passes cannot bind it.
  need(japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,plan),'knowledge_evidence_unbound');
  return Object.freeze({version:1,kind:'japan-national-drive-pricing-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:initial.JAPAN_NATIONAL_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:initial.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
    retainedPricingProofPreserved:true,pricingEngineBytesPreserved:false,formulasUnchanged:true,
    calculationIndexPolicyChanged:true,sourceEvidencePriorityGuard:true,
    engineConfigBytesPreserved:true,sourceGenerationBytesPreserved:true,retainedChassisCorpusBytesPreserved:true,
    chassisReaderProjection:JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>JAPAN_NATIONAL_PROJECTED_PRICING_PATHS.includes(row.path)),
    sourceEvidenceProjection:JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')),
    protectedSourceEntries:JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES,
    knowledgeProjection:JAPAN_NATIONAL_KNOWLEDGE_WITNESS});
}

export function japanNationalPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:initial.JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return japanNationalIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===JAPAN_NATIONAL_PRICING_DIFF
    &&same(proof.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES)
    &&p?.version===1&&p.kind==='japan-national-drive-pricing-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===initial.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,initial.JAPAN_NATIONAL_PRICING_ORIGINALS)
    &&initial.japanNationalPricingProofPassed(retainedProof,retained)
    &&['retainedPricingProofPreserved','formulasUnchanged','engineConfigBytesPreserved',
      'sourceGenerationBytesPreserved','retainedChassisCorpusBytesPreserved','calculationIndexPolicyChanged',
      'sourceEvidencePriorityGuard'].every(key=>p[key]===true)
    &&p.pricingEngineBytesPreserved===false
    &&same(p.chassisReaderProjection,JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>JAPAN_NATIONAL_PROJECTED_PRICING_PATHS.includes(row.path)))
    &&same(p.sourceEvidenceProjection,JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')))
    &&p.encyclopediaBytesPreserved===undefined
    &&sameRecord(p.protectedSourceEntries,JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES)
    &&japanNationalKnowledgeWitnessPassed(p.knowledgeProjection,plan)
    &&['chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged',
      'georgiaPricingUnchanged','europePricingUnchanged','acceptedPricingProjectionPreserved','projectedPricingFiles'].every(key=>p[key]===undefined)
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}
