import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const merge = fs.readFileSync("scripts/catalog-georgia-yandex-merge.mjs", "utf8");

test("Retired Georgia Yandex recovery cannot be dispatched", () => {
  assert.equal(fs.existsSync(".github/workflows/catalog-live-recovery-georgia-yandex.yml"), false);
});

test("Georgia shard merge accepts only exact canonical identities and listing-bound galleries", () => {
  assert.match(merge, /new Set\(\["myauto_georgia_list", "autopapa_georgia_open"\]\)/);
  assert.match(merge, /Number\(offer\?\.year \|\| 0\) < 2020/);
  assert.match(merge, /images\.length < 5 \|\| images\.length > 30/);
  assert.match(merge, /op\.photoIdentityVerified !== true \|\| raw\.listingBoundImages !== true/);
  assert.match(merge, /raw\.recoveryExactSourceUrl !== true/);
  assert.match(merge, /raw\.recoveryExactPhotoIdentity !== true/);
  assert.match(merge, /String\(raw\.myAutoProductCarId \|\| ""\) !== id/);
  assert.match(merge, /system\\\/car\\\/photos/);
  assert.match(merge, /original\\\.jpg/);
  assert.match(merge, /georgia_yandex_cross_listing_images/);
  assert.match(merge, /georgia_yandex_missing_canonical_source/);
  assert.match(merge, /georgia_yandex_fresh_floor/);
  assert.doesNotMatch(merge, /(?:^|[^a-z])auto_georgia|ss\.ge|mymarket|my\.market/i);
});
