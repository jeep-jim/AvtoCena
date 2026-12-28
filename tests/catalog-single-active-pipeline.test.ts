import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(".github/workflows");

function text(name: string) {
  return fs.readFileSync(path.join(root, name), "utf8");
}

function hasSchedule(source: string) {
  return /^\s{2}schedule\s*:/m.test(source) || /^\s{4}-\s*cron\s*:/m.test(source);
}

function writesCatalogMarkets(source: string) {
  return /catalog-market-refresh\.yml|catalog-paid-encar-refresh\.yml|catalog-v3-market-10k-reusable\.yml|catalog-publish-(?:market|source-scale|fresh)\.mjs|catalog-rebuild-source-shard\.mjs/.test(source);
}

test("legacy scheduled triggers remain limited to Georgia and Korea", () => {
 const expected=['georgia','korea'].map(m=>`catalog-refresh-${m}.yml`).sort();
 const scheduled=fs.readdirSync(root).filter(n=>/^catalog.*\.ya?ml$/.test(n)&&hasSchedule(text(n))&&writesCatalogMarkets(text(n))).sort();
 assert.deepEqual(scheduled,expected);
 const groups=new Set<string>();
 for(const name of expected){
  const source=text(name);
  const group=source.match(/group: (catalog-refresh-\w+)/)?.[1];assert.ok(group);groups.add(group!);
  assert.match(source,/cancel-in-progress: false/);
  if(name==='catalog-refresh-korea.yml'){
   assert.match(source,/uses: \.\/\.github\/workflows\/catalog-paid-encar-refresh\.yml/);
   const paid=text('catalog-paid-encar-refresh.yml');
   assert.equal(hasSchedule(paid),false);
   assert.match(paid,/publish:\s*\n\s+needs: prepare/);
   assert.match(paid,/uses: \.\/\.github\/workflows\/catalog-market-refresh\.yml/);
   assert.match(paid,/market: korea/);
   assert.match(paid,/prepared_encar_self: true/);
   assert.match(paid,/assertPaidEncarReportBinding\(binding/);
  }else assert.match(source,/uses: \.\/\.github\/workflows\/catalog-market-refresh\.yml/);
 }
 assert.equal(groups.size,2);
 const worker=text('catalog-market-refresh.yml');
 assert.match(worker,/CATALOG_SELLER_INVENTORY: '1'/);
 assert.match(worker,/catalog-storage-preflight/);
 assert.match(worker,/catalogRefreshDue\(new Date\(\), market\)/);
 assert.ok(worker.includes("CATALOG_INTAKE_RESUME: ${{ needs.plan.outputs.reset_cursors != 'true' && '1' || '0' }}"));
 assert.doesNotMatch(worker,/group: catalog-six-market/);
 assert.equal(hasSchedule(text('catalog-five-market-full-rebuild.yml')),false);
});
test("Retired Japan collector stays absent and cleanup keeps its retention protections", () => {
 assert.equal(fs.existsSync(path.join(root,'proauctions-collect-publish.yml')),false);
 const cleanup=text('reg-daily-retention.yml');
 assert.match(cleanup,/cron: '0 4 \* \* \*'/);
 assert.match(cleanup,/reg-clean-catalog\.mjs/);
 assert.equal(writesCatalogMarkets(cleanup),false);
 for(const workflow of [text('catalog-market-refresh.yml'),cleanup]){
  const days=[...workflow.matchAll(/retention-days:\s*(\d+)/g)].map(m=>Number(m[1]));
  assert.ok(days.length);assert.deepEqual([...new Set(days)],[14]);
 }
});

test("saved Knowledge CORE source corpus cannot restart its multi-hour crawl on a schedule", () => {
  const source = text("knowledge-source-snapshot.yml");
  assert.doesNotMatch(source, /^\s{2}schedule\s*:/m);
  assert.doesNotMatch(source, /^\s{4}-\s*cron\s*:/m);
});

test("active V3 pipeline owns approved market rules", () => {
  const queue = text("catalog-v3-sequential-queue.yml");
  const reusable = text("catalog-v3-market-10k-reusable.yml");
  assert.match(queue, /korea/);
  assert.match(queue, /china/);
  assert.match(queue, /uae/);
  assert.match(queue, /europe/);
  assert.match(queue, /georgia/);
  assert.doesNotMatch(queue, /kyrgyzstan|Кыргызстан/);
  assert.doesNotMatch(queue, /^  japan:/m);
  assert.match(reusable, /CATALOG_V2_LOW_POWER_MIN_SHARE: "0\.8"/);
  assert.match(reusable, /CATALOG_PRIORITY_MAX_POWER_HP: "160"/);
  // Two photos is the general admission floor; collectors still prefer up to 30
  // and source-specific adapters may require more before publishing a listing.
  assert.match(reusable, /CATALOG_REBUILD_MIN_IMAGES_PER_OFFER: "2"/);
  assert.doesNotMatch(reusable, /CATALOG_REBUILD_MIN_IMAGES_PER_OFFER: "5"/);
  assert.match(reusable, /CATALOG_REBUILD_PREFERRED_IMAGES_PER_OFFER: "30"/);
  assert.match(reusable, /CATALOG_COLLECTION_IMAGE_LIMIT: "30"/);
});

test("the four-market queue excludes China and Japan and stops before collection during the pause", () => {
  const queue = text("catalog-v3-sequential-queue.yml");
  assert.doesNotMatch(queue, /^  (china|japan):|run_japan|market: (china|japan)/m);
  assert.match(queue, /CATALOG_PRODUCTION_WRITES_PAUSED/);
  assert.match(queue, /process\.exit\(1\)/);
  assert.match(queue,/^  europe:\n(?:    .*\n)*?    if: \$\{\{ false \}\}/m);
  assert.equal((queue.match(/needs\.plan\.result == 'success'/g) || []).length, 3);
  assert.equal((queue.match(/retention_ms: "1209600000"/g) || []).length, 4);
});

test("Japan marker pushes continue accumulation while explicit dispatch remains the reset path", () => {
  const workflow = text("catalog-v2-japan.yml");
  assert.match(workflow, /push:/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /\.github\/market-runs\/japan/);
  assert.match(workflow, /^\s+reset_cursor: \$\{\{ github\.event_name == 'workflow_dispatch' \}\}$/m);
});

test('scheduled jobs cannot use retired cloud storage credentials or registry',()=>{
 for(const name of fs.readdirSync(root).filter(n=>/\.ya?ml$/.test(n))){
   const source=text(name);
   if(hasSchedule(source))assert.doesNotMatch(source,/secrets\.YC_|cr\.yandex|iam\.api\.cloud\.yandex/i,name);
 }
 for(const name of ['deploy-yandex.yml','container-registry-cleanup.yml','catalog-overview-read-model.yml','catalog-storage-cleanup.yml']){
   assert.equal(fs.existsSync(path.join(root,name)),false);
 }
});
