import {GEORGIA_MIN_MODEL_YEAR} from '../apps/web/lib/catalog/georgia-year-policy';
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const myauto = fs.readFileSync(new URL("../apps/web/lib/catalog/myauto-list-source.ts", import.meta.url), "utf8");
const autopapa = fs.readFileSync(new URL("../apps/web/lib/catalog/autopapa-georgia-source.ts", import.meta.url), "utf8");
const scale = fs.readFileSync(new URL("../apps/web/lib/catalog/scale-market-sources.ts", import.meta.url), "utf8");

test("MyAuto uses the exact Yandex-compatible canonical request and rejects rental ads", () => {
  assert.match(myauto, /accept: "text\/html,application\/xhtml\+xml,application\/json;q=0\.9,\*\/\*;q=0\.8"/);
  assert.match(myauto, /"accept-language": "en-US,en;q=0\.9,ka;q=0\.8"/);
  assert.match(myauto, /Mozilla\/5\.0 \(X11; Linux x86_64\).*Chrome\/150 Safari\/537\.36/);
  assert.doesNotMatch(myauto, /"cache-control": "no-cache"/);
  assert.doesNotMatch(myauto, /pragma: "no-cache"/);
  assert.doesNotMatch(myauto, /referer: "https:\/\/www\.myauto\.ge\/"/);
  assert.doesNotMatch(myauto, /sec-fetch-dest/);
  assert.match(myauto, /for-rent/);
});

test("AutoPapa uses a dedicated current canonical Yandex adapter", () => {
  assert.equal(autopapa.includes('const BASE_URL = "https://autopapa.ge"'), true);
  assert.equal(autopapa.includes('const DETAIL_PATH_RE = /^\\/en\\/usd\\/[^/?#]+\\/[^/?#]+\\/(\\d{5,})\\/?$/i'), true);
  assert.equal(autopapa.includes('new URL(`${BASE_URL}/en/usd/search`)'), true);
  assert.equal(autopapa.includes('url.searchParams.set("order", "date_desc")'), true);
  assert.equal(GEORGIA_MIN_MODEL_YEAR,2015);
  assert.equal(autopapa.includes('url.searchParams.set("s[year_from]", String(GEORGIA_MIN_MODEL_YEAR))'), true);
  assert.equal(autopapa.includes('/\\/system\\/car\\/photos\\//i'), true);
  assert.match(scale, /autoPapaGeorgiaSource/);
  assert.doesNotMatch(scale, /sourceId: "autopapa_georgia_open"/);
  assert.doesNotMatch(scale, /pageQuery\("https:\/\/autopapa\.ge\/en\/cars"/);
});
