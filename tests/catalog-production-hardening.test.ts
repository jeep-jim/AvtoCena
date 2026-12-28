import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { dubizzleListPageCandidates, parseDubizzleAlgoliaHit, parseDubizzleLabelBoundDetailFields } from "../apps/web/lib/catalog/dubizzle-exact-source";

const workflow = fs.readFileSync(new URL("../.github/workflows/catalog-v2-production.yml", import.meta.url), "utf8");
const cleanupWorkflow = fs.readFileSync(new URL("../.github/workflows/reg-daily-retention.yml", import.meta.url), "utf8");
const prestigeRepairWorkflow = fs.readFileSync(new URL("../.github/workflows/catalog-v6-prestige-repair.yml", import.meta.url), "utf8");
const audit = fs.readFileSync(new URL("../scripts/catalog-audit-vehicle-knowledge.mjs", import.meta.url), "utf8");
const postPersistAudit = fs.readFileSync(new URL("../scripts/catalog-live-postpersist-audit.mjs", import.meta.url), "utf8");
const rfCustomsLiveProof = fs.readFileSync(new URL("../scripts/catalog-rf-customs-live-card-proof.mjs", import.meta.url), "utf8");
const knowledgeSync = fs.readFileSync(new URL("../scripts/catalog-sync-vehicle-models.mjs", import.meta.url), "utf8");
const cleanup = fs.readFileSync(new URL("../scripts/catalog-clean-object-storage.mjs", import.meta.url), "utf8");
const publisher = fs.readFileSync(new URL("../scripts/catalog-publish-source-scale.mjs", import.meta.url), "utf8");
const standardMarketPublisher = fs.readFileSync(new URL("../scripts/catalog-publish-market.mjs", import.meta.url), "utf8");
const recoveryPublisher = fs.readFileSync(new URL("../scripts/catalog-live-recovery-publish-batch.mjs", import.meta.url), "utf8");
const singleRecoveryPublisher = fs.readFileSync(new URL("../scripts/catalog-live-recovery-publish.mjs", import.meta.url), "utf8");
const verifiedGenerationRestore = fs.readFileSync(new URL("../scripts/catalog-restore-verified-generation.mjs", import.meta.url), "utf8");
const verifiedGenerationRestoreWorkflow = fs.readFileSync(new URL("../.github/workflows/catalog-restore-verified-generation.yml", import.meta.url), "utf8");
const v3MarketWorkflow = fs.readFileSync(new URL("../.github/workflows/catalog-v3-market-10k-reusable.yml", import.meta.url), "utf8");
const sevenMarketWorkflow = fs.readFileSync(new URL("../.github/workflows/catalog-v4-all-markets-30k.yml", import.meta.url), "utf8");
const dataStorage = fs.readFileSync(new URL("../apps/web/lib/data.ts", import.meta.url), "utf8");
const storage = fs.readFileSync(new URL("../apps/web/lib/catalog/storage.ts", import.meta.url), "utf8");
const strictSourceDetail = fs.readFileSync(new URL("../apps/web/lib/catalog/strict-source-detail-wrapper.ts", import.meta.url), "utf8");
const customs = fs.readFileSync(new URL("../packages/engine/src/calculation/russiaCustoms.ts", import.meta.url), "utf8");
const controls = fs.readFileSync(new URL("../docs/catalog-production-controls.md", import.meta.url), "utf8");
const marketRecovery = fs.readFileSync(new URL("../scripts/catalog-live-recovery-market.mjs", import.meta.url), "utf8");

test("production workflow audits the existing vehicle knowledge snapshot without a two-hour rebuild gate", () => {
  const knowledgeStart = workflow.indexOf("\n  knowledge:");
  const collect = workflow.indexOf("\n  collect:");
  const knowledgeBlock = workflow.slice(knowledgeStart, collect);

  assert.ok(knowledgeStart >= 0);
  assert.ok(collect > knowledgeStart);
  assert.match(knowledgeBlock, /Verify current vehicle encyclopedia/);
  assert.match(knowledgeBlock, /timeout-minutes: 15/);
  assert.match(knowledgeBlock, /Audit current encyclopedia snapshot/);
  assert.match(knowledgeBlock, /catalog-audit-vehicle-knowledge\.mjs/);
  assert.match(knowledgeBlock, /CATALOG_VEHICLE_KNOWLEDGE_MIN_MODELS: "6000"/);
  assert.doesNotMatch(knowledgeBlock, /Refresh model encyclopedia/);
  assert.doesNotMatch(knowledgeBlock, /Accumulate model variants from verified listings/);
  assert.doesNotMatch(knowledgeBlock, /Accumulate power knowledge/);
  assert.doesNotMatch(knowledgeBlock, /catalog-sync-vehicle-models\.mjs/);
});

test("production workflow serializes catalog builds and never cancels a running build", () => {
  assert.match(workflow, /group: catalog-v2-production\n  cancel-in-progress: false/);
  assert.match(workflow, /CATALOG_REBUILD_PREFERRED_IMAGES_PER_OFFER: "30"/);
  assert.match(workflow, /CATALOG_MAX_IMAGES_PER_OFFER: "30"/);
});

test("UAE recovery accepts only canonical Dubizzle and DubiCars source hosts", () => {
  assert.match(marketRecovery, /dubizzle_uae_open: \["dubizzle\.com"\]/);
  assert.match(marketRecovery, /dubicars_uae_exact: \["dubicars\.com"\]/);
});

test("RF live proof accepts an earlier missing-power rejection without weakening pickup customs safety", () => {
  assert.match(rfCustomsLiveProof, /blockedByMissingPower/);
  assert.match(rfCustomsLiveProof, /customs\.status !== "ready"/);
  assert.match(rfCustomsLiveProof, /snapshot\.priceIncludesAllCustoms !== true/);
  assert.match(rfCustomsLiveProof, /positive\(result\.totalRub\) === 0/);
  assert.match(rfCustomsLiveProof, /categoryBlocked \|\| blockedByMissingPower/);
});

test("catalog reindex reruns whenever the production customs calculation changes", () => {
  const reindexWorkflow = fs.readFileSync(new URL("../.github/workflows/catalog-reindex-vehicle-knowledge.yml", import.meta.url), "utf8");
  assert.match(reindexWorkflow, /packages\/engine\/src\/calculation\/russiaCustomsV2\.ts/);
  assert.match(reindexWorkflow, /apps\/web\/lib\/catalog\/customs-pricing\.ts/);
  assert.match(reindexWorkflow, /\.github\/workflows\/catalog-reindex-vehicle-knowledge\.yml/);
});

test("China has an independent daily trigger and the Europe parser stays retired", () => {
  assert.match(v3MarketWorkflow, /group: catalog-v3-\$\{\{ inputs\.market \}\}/);
  assert.equal(fs.existsSync(".github/workflows/catalog-v2-china.yml"),false);
  const china = fs.readFileSync(".github/workflows/catalog-next-china-daily.yml","utf8");
  assert.match(china,/workflow_dispatch:/);
  assert.match(china,/catalog-next-china-daily\.json/);
  for (const market of ["korea", "japan", "uae", "europe", "georgia"]) {
    const marketWorkflow = fs.readFileSync(new URL(`../.github/workflows/catalog-v2-${market}.yml`, import.meta.url), "utf8");
    if(market==='europe'){
      assert.match(marketWorkflow,/catalog-next-europe-cycle\.yml/);
      assert.doesNotMatch(marketWorkflow,/uses:|schedule:|push:|secrets:/);
      continue;
    }
    assert.match(marketWorkflow, new RegExp(`\\.github/market-runs/${market}`));
    assert.match(marketWorkflow, new RegExp(`market: ${market}`));
    assert.match(marketWorkflow, /reset_cursor: \$\{\{ github\.event_name != 'schedule' \}\}/);
  }
});

test("Prestige failed-chunk repair uses GitHub CLI artifact downloads and remains no-publish", () => {
  assert.match(prestigeRepairWorkflow, /permissions:\n  actions: read\n  contents: read/);
  assert.match(prestigeRepairWorkflow, /gh run download "\$SOURCE_RUN_ID"/);
  assert.match(prestigeRepairWorkflow, /--pattern 'prestige-japan-chunk-\*'/);
  assert.doesNotMatch(prestigeRepairWorkflow, /\bcurl\b/);
  assert.doesNotMatch(prestigeRepairWorkflow, /catalog-publish|persistCatalogOffers|JSON_STORAGE_DRIVER|YC_OBJECT_STORAGE/);
});

test("vehicle model sync uses current VehiclesDB paths and retained knowledge on upstream failure", () => {
  assert.match(knowledgeSync, /vehiclesdb\/vehiclesdb@latest\/vehicles\.csv/);
  assert.doesNotMatch(knowledgeSync, /vehiclesdb\/vehiclesdb@latest\/dist\/vehicles\.csv/);
  assert.match(knowledgeSync, /huggingface\.co\/datasets\/vehiclesdb\/vehiclesdb\/resolve\/main\/vehicles\.csv/);
  assert.match(knowledgeSync, /fetchFirstAvailable/);
  assert.match(knowledgeSync, /retained_knowledge_used/);
  assert.match(knowledgeSync, /CATALOG_VEHICLE_KNOWLEDGE_MIN_MODELS/);
  assert.match(knowledgeSync, /upstream_model_count_below_minimum/);
});

test("vehicle knowledge audit protects count, retention ratio and unique ids", () => {
  assert.match(audit, /CATALOG_VEHICLE_KNOWLEDGE_MIN_MODELS/);
  assert.match(audit, /CATALOG_VEHICLE_KNOWLEDGE_MIN_RETAINED_RATIO/);
  assert.match(audit, /models_below_minimum/);
  assert.match(audit, /models_collapse/);
  assert.match(audit, /duplicate_model_ids/);
  assert.match(audit, /duplicate_variant_ids/);
  assert.match(audit, /variantsWithThirtyMinutePower/);
  assert.match(audit, /certifiedPowerReferencesWithThirtyMinutePower/);
  assert.match(audit, /writeDataJson\(HEALTH_PATH, report\)/);
});

test("post-persist market audit rejects broken identity, shallow galleries and unpriced public rows", () => {
  assert.match(postPersistAudit, /hasCredibleCatalogIdentity/);
  assert.match(postPersistAudit, /invalidIdentityCount/);
  assert.match(postPersistAudit, /invalid_identity/);
  assert.match(postPersistAudit, /market === "korea"[\s\S]*belowFiveImagesCount/);
  assert.match(postPersistAudit, /korea:below_five_images/);
  assert.match(postPersistAudit, /unpricedPublicCount/);
  assert.match(postPersistAudit, /unpriced_public/);
});

test("publisher accumulates galleries before deduplication and protects the newest generations", () => {
  assert.match(publisher, /function mergeOfferVersions/);
  assert.match(publisher, /images: uniqueImages\(\[\.\.\.\(primary\?\.images/);
  assert.match(publisher, /retainedById/);
  assert.match(publisher, /generatedById/);
  assert.match(publisher, /galleriesAccumulated/);
  assert.match(publisher, /generationInventory/);
  assert.match(publisher, /generationKeepCount/);
  assert.match(publisher, /generationCleanupGraceMs/);
  assert.match(publisher, /entry\.objectKeys\.length > 0/);
  assert.match(publisher, /manifest = await persistCatalogOffers\(offers\);[\s\S]*recordAndCleanupGenerations/);
});

test("recovery publisher always preserves untouched full maintenance state exactly", () => {
  assert.match(recoveryPublisher, /readAllOffersForMaintenance/);
  assert.match(recoveryPublisher, /const preserveUntouchedExact = true/);
  assert.match(recoveryPublisher, /preservedInternalByMarket/);
  assert.match(recoveryPublisher, /preservedPublicHashByMarket/);
  assert.match(recoveryPublisher, /recovery_batch_preserved_internal_gate_failed/);
  assert.match(recoveryPublisher, /recovery_batch_preserved_manifest_mismatch/);
  assert.match(recoveryPublisher, /recovery_batch_preserved_hash_mismatch/);
  assert.match(recoveryPublisher, /beforePublishValidate\(publishedOffers\)/);
  assert.match(recoveryPublisher, /previousPublicCountByMarket/);
  assert.match(recoveryPublisher, /recovery_batch_public_regression_guard/);
});

test("recovery preservation gates keep untouched markets byte-stable and canonicalize only mutable rows", () => {
  assert.match(storage, /preservePublicOffersByMarket/);
  assert.match(storage, /exactPreserveMarkets\.has\(offer\.market\)[\s\S]*\? offer[\s\S]*enrichOfferWithKnowledgeCore/);
  assert.match(storage, /canonicalizePublicCatalogOffers\(publicOffers, exactPreserveMarkets, protectedPublicIds, options.retainedPowerMixIds, options.retainedPowerMixMinimumByMarket\)/);
  assert.match(storage, /protectedRows = storedOffers\.filter/);
  assert.match(storage, /mutableRows = storedOffers\.filter/);
  assert.match(storage, /applyEncyclopediaDisplayIdentityBatch\(mutableRows\)/);
  assert.match(storage, /qualityEligibleOffers = identifiedOffers\.filter\(isPublicOffer\)/);
  assert.match(storage, /const publicOffers = nextOffers\.filter\(\(offer\) => !exactPreserveMarkets\.has\(offer\.market\) && !protectedPublicIds\.has\(String\(offer\.id\)\) && isPublicOffer\(offer\)\);[\s\S]*Object\.entries\(preservedPublicOffersByMarket\)[\s\S]*beforePersistValidate\(publicOffers\)[\s\S]*const generationId[\s\S]*persistInternalCatalog/);
  assert.match(singleRecoveryPublisher, /preservePublicOffersByMarket: preservedPublicRowsByMarket[\s\S]*beforePersistValidate\(publicOffers\)[\s\S]*recovery_prewrite_preservation_gate_failed/);
  assert.match(recoveryPublisher, /preservePublicOffersByMarket: preserveUntouchedExact \? preservedPublicRowsByMarket : undefined[\s\S]*beforePersistValidate\(publicOffers\)[\s\S]*recovery_batch_prewrite_preservation_gate_failed/);
  assert.match(singleRecoveryPublisher, /function stableJsonValue/);
  assert.match(recoveryPublisher, /function stableJsonValue/);
});

test("standard one-market publisher expires stale target rows, reapplies quality policy, and preserves untouched markets during canonicalization", () => {
  assert.match(standardMarketPublisher, /const replaceInternalSourceIds = new Set/);
  assert.match(standardMarketPublisher, /replaceInternalSourceIds,/);
  assert.doesNotMatch(standardMarketPublisher, /iterateOffersForMaintenance/);
  assert.doesNotMatch(standardMarketPublisher, /preservedInternalOffers:/);
  assert.match(standardMarketPublisher, /preservePublicOffersByMarket: preservedPublicRowsByMarket/);
  assert.match(standardMarketPublisher, /beforePersistValidate\(publicOffers\)/);
  assert.match(standardMarketPublisher, /beforePublishValidate\(publishedOffers\)/);
  assert.match(standardMarketPublisher, /catalog_prewrite_preservation_gate_failed/);
  assert.match(standardMarketPublisher, /catalog_public_regression_guard/);
  assert.match(standardMarketPublisher, /previousPublicCount = currentMarketRows\.length/);
  assert.match(standardMarketPublisher, /for \(const offer of currentRetainedRows\.sort/);
  assert.doesNotMatch(standardMarketPublisher, /market === "japan" && String\(offer\?\.sourceId \|\| ""\) === "goonet_japan_exact"/);
  assert.match(standardMarketPublisher, /if \(!japanAuctionSoldIdentityVerified\(offer\)\) return \{ offer: null, reason: "japan_auction_sold_identity_unverified" \}/);
  assert.match(standardMarketPublisher, /selectCatalogV2MarketOffers\(selected\.sort\(qualityOrder\), v2Policy\)/);
  assert.match(standardMarketPublisher, /lowPowerMinShare/);
  assert.match(standardMarketPublisher, /selectionCandidateLimit/);
  assert.match(standardMarketPublisher, /selectedMarketOffersById = new Map/);
  assert.doesNotMatch(standardMarketPublisher, /safelyRetainedCurrentRows = currentRetainedRows/);
  assert.equal(standardMarketPublisher.includes(String.raw`\n// legacy`), false);
  assert.match(standardMarketPublisher, /expectedPublishedHashByMarket/);
  assert.match(standardMarketPublisher, /expectedPublishedByMarket\[otherMarket\] = preservedRows\.length/);
  assert.match(standardMarketPublisher, /currentMarket === market[\s\S]*expectedPublishedHashByMarket\[currentMarket\] = hashRows\(rows\)/);
  assert.doesNotMatch(standardMarketPublisher, /otherCutoff/);
  assert.match(storage, /beforePublishValidate\?:/);
  assert.match(storage, /appendPublicOffersByMarket\?:/);
  assert.match(storage, /protectedPublicIds/);
  assert.match(storage, /deduplicatePublicCatalogOffers\(\[\.\.\.appendProtectedRows, \.\.\.priceFilteredOffers\], \{ protectedIds: protectedPublicIds \}\)/);
  assert.match(storage, /enforceCatalogModelYearQuota\(deduplicated\.rows, \{ protectedIds: protectedPublicIds \}\)/);
  assert.match(standardMarketPublisher, /CATALOG_APPEND_RETAINED_PUBLIC/);
  assert.match(standardMarketPublisher, /appendPublicOffersByMarket: \{ \[market\]: retainedTargetPublicRows \}/);
  assert.match(standardMarketPublisher, /catalog\/import-lock\.json/);
  assert.match(standardMarketPublisher, /acquirePublishLock\(\)/);
  assert.ok(standardMarketPublisher.indexOf('logPublicationMemory("preflight_complete")') < standardMarketPublisher.indexOf("await acquirePublishLock()"));
  assert.ok(standardMarketPublisher.indexOf("await acquirePublishLock()") < standardMarketPublisher.indexOf("manifest = await persistCatalogOffers"));
  assert.match(standardMarketPublisher, /assertCatalogRowsUnchanged\(preparedTargetSnapshot, latestTargetRows, market\)/);
  assert.ok(standardMarketPublisher.indexOf("const preparedTargetSnapshot = snapshotCatalogRows(currentMarketRows)") < standardMarketPublisher.indexOf("currentMarketRows = []"));
  assert.match(standardMarketPublisher, /currentRetainedRows = currentRetainedRows\.map\(\(offer\) => freshIds\.has\(offer\.id\)[\s\S]*compactPublicStorageOffer\(offer\)/);
  assert.match(standardMarketPublisher, /const compact = compactPublicStorageOffer\(prepared\)/);
  assert.match(standardMarketPublisher, /return \{offer:compact,reason:"ok"\}/);
  assert.match(standardMarketPublisher, /finally \{[\s\S]*releasePublishLock\(\)/);
  assert.match(standardMarketPublisher, /CATALOG_PUBLISH_LOCK_HEARTBEAT_MS/);
  assert.match(standardMarketPublisher, /setInterval\([\s\S]*heartbeatAt/);
  assert.match(standardMarketPublisher, /clearInterval\(publishLockHeartbeatTimer\)/);
  assert.match(v3MarketWorkflow, /timeout-minutes: 120/);
  assert.match(v3MarketWorkflow, /CATALOG_PUBLISH_LOCK_TTL_MS: "1800000"/);
  assert.match(v3MarketWorkflow, /CATALOG_PUBLISH_LOCK_HEARTBEAT_MS: "300000"/);
  assert.match(storage, /canonicalizePublicCatalogOffers\(publicOffers, exactPreserveMarkets, protectedPublicIds, options.retainedPowerMixIds, options.retainedPowerMixMinimumByMarket\)[\s\S]*beforePublishValidate\(publishedOffers\)[\s\S]*const generationId/);
  assert.match(storage, /writeCurrentCatalogReadModels\(generationId, publishedOffers, true, undefined, assertPublicationBase,\s*async \(\) => \{\s*await assertPublicationBase\(\);[\s\S]*?verifyPreparedGeneration = await options\.beforePreparedGeneration\(manifest\);[\s\S]*?await verifyRawReservation\(\);\s*await assertPublicationBase\(\);/);
  assert.match(storage, /alreadyCanonical \? new Set<CatalogMarket>\(storedOffers\.map\(\(offer\) => offer\.market/);
  assert.match(storage, /canonicalizePublicCatalogOffers\(storedOffers, exactMarkets, protectedIds\)/);
});

test("four-market legacy recovery is calculated, failure-tolerant and collapse-protected", () => {
  assert.doesNotMatch(sevenMarketWorkflow, /uses: \.\/\.github\/workflows\/catalog-v4-market-30k-reusable\.yml/);
  assert.equal((sevenMarketWorkflow.match(/uses: \.\/\.github\/workflows\/catalog-v3-market-10k-reusable\.yml/g) || []).length, 4);
  assert.equal((sevenMarketWorkflow.match(/if: \$\{\{ always\(\) && !cancelled\(\) \}\}/g) || []).length, 4);
  assert.equal((sevenMarketWorkflow.match(/target_per_market: "30000"/g) || []).length, 4);
  assert.deepEqual([...sevenMarketWorkflow.matchAll(/^      market: (\w+)$/gm)].map(m=>m[1]),["korea","uae","europe","georgia"]);
  assert.match(v3MarketWorkflow, /CATALOG_PUBLISH_MAX_PER_MARKET: \$\{\{ inputs\.maximum_per_market \}\}/);
  assert.match(standardMarketPublisher, /CATALOG_MIN_PUBLIC_RETENTION_RATIO \|\| 0\.90/);
  assert.match(standardMarketPublisher, /catastrophicPublicCollapse/);
  assert.match(standardMarketPublisher, /CATALOG_ALLOW_PUBLIC_COLLAPSE/);
});

test("verified-generation restore is preflight-first and shares the global writer lock", () => {
  assert.match(verifiedGenerationRestore, /catalog_restore_chunk_invalid/);
  assert.match(verifiedGenerationRestore, /catalog_restore_market_missing/);
  assert.match(verifiedGenerationRestore, /previewCanonicalPublicCatalogOffers/);
  assert.match(verifiedGenerationRestore, /catalog_restore_canonical_total_mismatch/);
  assert.match(verifiedGenerationRestore, /catalog_restore_forbidden_makes/);
  assert.match(verifiedGenerationRestore, /preservePublicOffersByMarket/);
  assert.match(verifiedGenerationRestore, /preservePublicOffersByMarket: preservedPublicOffersByMarket/);
  assert.match(verifiedGenerationRestore, /beforePersistValidate\(publicOffers\)/);
  assert.match(verifiedGenerationRestore, /beforePublishValidate\(publishedOffers\)/);
  assert.match(verifiedGenerationRestore, /persistCatalogOffers\(\[\.\.\.combinedById\.values\(\)\]/);
  assert.ok(verifiedGenerationRestore.indexOf("catalog_restore_canonical_total_mismatch") < verifiedGenerationRestore.indexOf("persistCatalogOffers("));
  assert.doesNotMatch(verifiedGenerationRestore, /writeJson\("catalog\/manifest\.json"/);
  assert.match(verifiedGenerationRestoreWorkflow, /group: catalog-live-daily-working-markets/);
  assert.match(verifiedGenerationRestoreWorkflow, /cancel-in-progress: \$\{\{ contains\(github\.event\.head_commit\.message, '\[preempt-restore\]'\) \}\}/);
  assert.match(verifiedGenerationRestoreWorkflow, /set -euo pipefail/);
  assert.match(v3MarketWorkflow, /group: catalog-v3-\$\{\{ inputs\.market \}\}/);
});

test("single recovery publisher preserves full maintenance state and enforces target gallery depth", () => {
  assert.match(singleRecoveryPublisher, /readAllOffersForMaintenance/);
  assert.match(singleRecoveryPublisher, /CATALOG_REBUILD_MIN_IMAGES_PER_OFFER\s*\|\|\s*5/);
  assert.match(singleRecoveryPublisher, /recovery_target_image_gate_failed/);
  assert.match(singleRecoveryPublisher, /preservedInternalByMarket/);
  assert.match(singleRecoveryPublisher, /preservedPublicHashByMarket/);
  assert.match(singleRecoveryPublisher, /postPersistPublicHashByMarket/);
  assert.match(singleRecoveryPublisher, /preservationFailures/);
  assert.match(singleRecoveryPublisher, /recovery_preserved_internal_gate_failed/);
  assert.match(singleRecoveryPublisher, /recovery_duplicate_id_in_full_state/);
});

test("daily cleanup keeps a bounded six-hour grace while preserving both live manifests", () => {
  assert.match(dataStorage, /listObjects\?/);
  assert.match(dataStorage, /requested \? normalizeStorageKey\(requested\) : ""/);
  assert.match(dataStorage, /requested \? normalizeStorageKey\(requested\) : ""\]\s*\.filter\(Boolean\)\.join\("\/"\)/);
  assert.match(dataStorage, /listBucketObjects\?\(prefix\?: string\)/);
  assert.match(dataStorage, /listObjectVersions\?\(\)/);
  assert.match(dataStorage, /listMultipartUploads\?\(\)/);
  assert.match(dataStorage, /listRawObjects\(normalizedPrefix: string, stripConfiguredPrefix: boolean\)/);
  assert.match(dataStorage, /listBucketObjects\(prefix = ""\)/);
  assert.match(dataStorage, /deletePrefix\?/);
  assert.match(dataStorage, /list-type/);
  assert.match(dataStorage, /NextContinuationToken/);
  assert.match(cleanup, /EMERGENCY \? 0 : 2/);
  assert.match(cleanup, /\.\.\.\(!EMERGENCY && internalGeneration/);
  assert.match(cleanup, /\.\.\.\(!EMERGENCY \? generationIds\.slice/);
  assert.match(cleanup, /includeInternal/);
  assert.match(cleanup, /planInternalChunkCleanup\(internalObjects, internalManifest, protectedGenerations, cutoff\)/);
  const internalCleanup = fs.readFileSync(new URL("../scripts/lib/catalog-internal-cleanup.mjs", import.meta.url), "utf8");
  assert.match(internalCleanup, /!referenced\.has\(object\.key\)/);
  assert.match(internalCleanup, /!protectedGenerations\.has\(match\[1\]\)/);
  assert.match(cleanup, /readLiveImageKeys\(protectedGenerations, internalManifest, true\)/);
  assert.match(cleanup, /const oldEnough = EMERGENCY \|\|/);
  assert.match(cleanup, /storage\.deletePrefix\(`catalog\/generations\/\$\{generationId\}`\)/);
  assert.match(cleanup, /plannedBytes/);
  assert.match(cleanup, /storage\.listObjects\("catalog"\)/);
  assert.match(cleanup, /storage\.listObjects\(""\)/);
  assert.match(cleanup, /catalogInventory/);
  assert.match(cleanup, /namespaceInventory/);
  assert.match(cleanup, /physicalBucketInventory/);
  assert.match(cleanup, /outsideConfiguredNamespaceBytes/);
  assert.match(cleanup, /storage\.listBucketObjects\?\.\(""\)/);
  assert.match(cleanup, /objectVersionInventory/);
  assert.match(cleanup, /nonCurrentBytes/);
  assert.match(cleanup, /multipartUploadInventory/);
  assert.match(cleanup, /nonCatalogBytes/);
  assert.match(cleanup, /unaccountedBytes/);
  assert.match(cleanup, /objectPrefixSummary\(catalogObjects\)/);
  assert.match(cleanup, /objectPrefixSummary\(namespaceObjects\)/);
  assert.match(cleanup, /plannedDeletes > MAX_DELETES/);
  assert.match(cleanupWorkflow, /^\s*schedule:\s*$/m);
  assert.doesNotMatch(cleanupWorkflow, /cron: "40 2 \* \* \*"/);
  assert.match(cleanupWorkflow, /reg-clean-catalog\.mjs/);
  assert.match(cleanupWorkflow, /cron: '0 4 \* \* \*'/);
  assert.match(cleanup, /version: 5/);
  assert.match(cleanupWorkflow, /mode:'plan',maxDeletes:20000/);
  assert.match(cleanupWorkflow, /report.plan.selectedObjects<=20000/);
  assert.match(cleanupWorkflow, /mode:'apply',maxDeletes:20000,expectedPlanDigest:report.plan.selectionDigest/);
  assert.match(cleanupWorkflow, /reg-retention-plan\.test\.mjs/);
  assert.match(cleanupWorkflow, /group: catalog-object-storage-cleanup/);
  assert.doesNotMatch(cleanupWorkflow, /group: catalog-live-daily-working-markets/);
  assert.match(cleanup, /const MIN_GRACE_MS = EMERGENCY \? 0 : 6 \* 60 \* 60 \* 1_000/);
  assert.match(cleanup, /generations: objectBytes\(generationObjects\)/);
  assert.doesNotMatch(cleanupWorkflow, /createWorkflowDispatch/);
});

test("large catalog search uses compact projections and bounded fallback chunk reads", () => {
  assert.match(storage, /const maps: Record<string, Map<string, string\[\]>> = \{ market: new Map\(\) \}/);
  assert.doesNotMatch(storage, /power: new Map\(\)/);
  assert.match(storage, /const searchProjectionCache = new DetailReadCache/);
  assert.match(storage, /readSearchProjection\(manifest\.generationId, market\)/);
  assert.match(storage, /indexes\/projection/);
  assert.match(storage, /const needsProjection = Boolean/);
  assert.match(storage, /CATALOG_SEARCH_CHUNK_CONCURRENCY/);
  assert.match(storage, /mapWithConcurrency\(chunkLocations/);
  assert.doesNotMatch(storage, /Promise\.all\(\[\.\.\.chunkKeys\.values\(\)\]\)/);
});

test("Object Storage publication bounds dynamic index keys and reports the failing path", () => {
  assert.match(storage, /MAX_INDEX_SHARD_BYTES = 180/);
  assert.match(storage, /catalogIndexShardKey/);
  assert.match(storage, /Buffer\.byteLength\(normalized, "utf8"\)/);
  assert.match(storage, /createHash\("sha256"\)/);
  assert.match(dataStorage, /object_storage_\$\{method\}_\$\{response\.status\}/);
  assert.match(dataStorage, /path=\$\{normalizedPath\.slice/);
  assert.match(dataStorage, /objectStorageRequestTimeoutMs\(Buffer\.byteLength\(body \?\? ""\)\)/);
  assert.match(dataStorage, /Math\.min\(300_000, 30_000 \+ Math\.ceil\(bodyBytes \/ \(1024 \* 1024\)\) \* 10_000\)/);
  assert.match(publisher, /Buffer\.byteLength\(normalized, "utf8"\) <= 180/);
});

test("generic source detail wrapper is fail-closed and never scrapes page-wide semantics or galleries", () => {
  assert.match(strictSourceDetail, /strict_source_adapter_identity_only/);
  assert.match(strictSourceDetail, /photoIdentityVerified/);
  assert.match(strictSourceDetail, /originalFetchImages/);
  assert.doesNotMatch(strictSourceDetail, /findStructuredValue/);
  assert.doesNotMatch(strictSourceDetail, /mergeStructuredFields/);
  assert.doesNotMatch(strictSourceDetail, /mergeTextFields/);
  assert.doesNotMatch(strictSourceDetail, /htmlAttributeImages/);
  assert.doesNotMatch(strictSourceDetail, /scriptImages/);
  assert.doesNotMatch(strictSourceDetail, /\bfetch\s*\(/);
});

test("Dubizzle detail semantics are label-bound to Car Overview and ignore seller/recommendation noise", () => {
  const markup = `
    <section><h2>Car Overview</h2>
      <div>Body Type</div><div>Sedan</div>
      <div>Fuel Type</div><div>Petrol</div>
      <div>Transmission Type</div><div>Automatic</div>
      <div>Drive Type</div><div>RWD</div>
      <div>Engine Capacity</div><div>3.0 L</div>
      <div>Horsepower</div><div>375 HP</div>
      <div>Mileage</div><div>48,200 km</div>
    </section>
    <h2>Description</h2><p>Seller says SUV AWD Hybrid CVT 999 HP in unrelated marketing text.</p>
    <aside>Recommended cars: SUV AWD Diesel Manual</aside>`;
  const fields = parseDubizzleLabelBoundDetailFields(markup);
  assert.equal(fields.bodyType, "Sedan");
  assert.equal(fields.fuel, "Petrol");
  assert.equal(fields.transmission, "Automatic");
  assert.equal(fields.drive, "RWD");
  assert.equal(fields.engineCc, 3000);
  assert.equal(fields.powerHp, 375);
  assert.equal(fields.mileageKm, 48200);
});

test("Dubizzle category ranges never become exact engine displacement or horsepower", () => {
  const markup = `
    <section><h2>Car Overview</h2>
      <div>Body Type</div><div>Crossover</div>
      <div>Fuel Type</div><div>Petrol</div>
      <div>Engine Capacity</div><div>0 - 1,499 cc</div>
      <div>Horsepower</div><div>50 - 99 HP</div>
      <div>Mileage</div><div>77,000 km</div>
    </section><h2>Description</h2>`;
  const fields = parseDubizzleLabelBoundDetailFields(markup);
  assert.equal(fields.engineCc, undefined);
  assert.equal(fields.powerHp, undefined);
  assert.equal(fields.mileageKm, 77000);
});

test("Dubizzle probes the live English UAE listing before legacy redirect paths", () => {
  const candidates = dubizzleListPageCandidates(7);
  assert.equal(candidates[0], "https://uae.dubizzle.com/en/motors/used-cars/?page=7");
  assert.equal(candidates[1], "https://uae.dubizzle.com/en/motors/used-cars/search/?page=7");
});

test("Dubizzle official search payload keeps exact identity, price and listing-bound gallery without inventing ranged power", () => {
  const row = parseDubizzleAlgoliaHit({
    uuid: "fb3fdca3165a4a2d9f792364984ef13b",
    id: 16955356,
    price: 34500,
    name: { en: "BMW X5 MSPORTS GCC SPECS" },
    absolute_url: { en: "https://dubai.dubizzle.com/motors/used-cars/bmw/x5/2026/8/26/bmw-x5-2-761---fb3fdca3165a4a2d9f792364984ef13b/" },
    photo_thumbnails: Array.from({ length: 6 }, (_, index) => `https://dbz-images.dubizzle.com/images/2026/08/26/image-${index}.jpg?impolicy=lpv`),
    category: { en: ["Used Cars", "BMW", "X5"] },
    location_list: { en: ["UAE", "Dubai", "Al Quoz"] },
    details: {
      Make: { en: { value: "BMW" } },
      Model: { en: { value: "X5" } },
      Trim: { en: { value: "xDrive50i M Sport" } },
      Year: { en: { value: 2014 } },
      Kilometers: { en: { value: 141000 } },
      "Engine Capacity (cc)": { en: { value: "4395 cc" } },
      Horsepower: { en: { value: "400 - 499 HP" } },
      "Fuel Type": { en: { value: "Petrol" } },
      "Transmission Type": { en: { value: "Automatic Transmission" } },
      "Body Type": { en: { value: "SUV" } },
    },
  });
  assert.ok(row);
  assert.equal(row.id, "fb3fdca3165a4a2d9f792364984ef13b");
  assert.equal(row.price, 34500);
  assert.equal(row.engineCc, 4395);
  assert.equal(row.powerHp, undefined);
  assert.equal(row.images.length, 6);
  assert.equal(row.exactStructured, true);
});

test("Dubizzle refuses semantic inference when Car Overview labels are absent", () => {
  const fields = parseDubizzleLabelBoundDetailFields(`<p>Seller description: SUV AWD Automatic Hybrid, 500 HP, only 10,000 km.</p>`);
  assert.deepEqual(fields, {});
});

test("customs engine keeps separate archived 2026 and default 2027 coefficient columns", () => {
  const nextYear = customs.slice(customs.indexOf("const EV_2027"));
  assert.match(nextYear, /\[58\.84, 44\.05, 77\.48\]/);
  assert.match(nextYear, /\[228, 144\.14, 207\.37\]/);
  assert.match(customs, /\[58\.84, 40\.04, 70\.44\]/);
  assert.match(customs, /\[139\.75, 45, 74\.64\]/);
  assert.match(customs, /\[117\.68, 112\.52, 170\.36\]/);
  assert.match(customs, /\[228, 131\.04, 188\.52\]/);
  assert.doesNotMatch(customs.split("const EV_2027")[0], /\[58\.84, 44\.05, 77\.48\]/);
  assert.doesNotMatch(customs.split("const EV_2027")[0], /\[228, 144\.14, 207\.37\]/);
});

test("production control document fixes the CRM readiness gate", () => {
  assert.match(controls, /двух последовательных ежедневных production-проходов/);
  assert.match(controls, /не менее 5 000 активных моделей/);
  assert.match(controls, /Пиковая мощность электромотора не подставляется/);
  assert.match(controls, /Новая версия объявления не должна уменьшать уже накопленную галерею/);
  assert.match(controls, /destructive cleanup не запускается внутри неудачной публикации/);
});


test("standard publisher records a complete fail-closed outcome for every fresh offer id", () => {
  assert.match(standardMarketPublisher, /const freshOfferMetaById = new Map/);
  assert.match(standardMarketPublisher, /freshOfferMissingIdObservations/);
  assert.match(standardMarketPublisher, /source:withdrawn/);
  assert.match(standardMarketPublisher, /audit:\$\{reason\}/);
  assert.match(standardMarketPublisher, /selection:source_quota/);
  assert.match(standardMarketPublisher, /selection:duplicate_images/);
  assert.match(standardMarketPublisher, /selection:candidate_limit/);
  assert.match(standardMarketPublisher, /selection:description:\$\{reason\}/);
  assert.match(standardMarketPublisher, /selection:v2_policy/);
  assert.match(standardMarketPublisher, /canonical:qualityRejected/);
  assert.match(standardMarketPublisher, /canonical:identityRejected/);
  assert.match(standardMarketPublisher, /canonical:priceOutliers/);
  assert.match(standardMarketPublisher, /canonical:model_year_quota/);
  assert.match(standardMarketPublisher, /canonical:duplicate:\$\{pair\.keptId\}/);
  assert.match(standardMarketPublisher, /canonical:power_mix_80_20/);
  assert.match(standardMarketPublisher, /canonical:autohome_2026_share_10_percent/);
  assert.match(standardMarketPublisher, /scope: "canonical_preflight"/);
  assert.match(standardMarketPublisher, /outcome: admitted \? "admitted" : "rejected"/);
  assert.match(standardMarketPublisher, /reason: admitted \? "canonical:admitted"/);
  assert.match(standardMarketPublisher, /catalog_fresh_offer_audit_incomplete/);
  assert.match(standardMarketPublisher, /freshOfferAudit: freshOfferAudit\.summary/);
  assert.match(standardMarketPublisher, /key === "freshOfferAudit" && value\?\.summary/);
  assert.match(standardMarketPublisher, /if \(reason !== "unknown" && !reason\.startsWith\("exception:"\)\) auditedRemovals\.set/);
  assert.ok(standardMarketPublisher.indexOf("const freshOfferMetaById = new Map") < standardMarketPublisher.indexOf("generation.offers.length = 0"));
  assert.ok(standardMarketPublisher.indexOf("canonical:autohome_2026_share_10_percent") < standardMarketPublisher.indexOf("const freshOfferAuditEntries"));
  assert.ok(standardMarketPublisher.indexOf("const freshOfferAuditEntries") < standardMarketPublisher.indexOf("await fs.writeFile(reportFile, JSON.stringify(preflight"));
  assert.doesNotMatch(standardMarketPublisher, /JSON\.stringify\(freshOfferAudit\.entries/);
});
