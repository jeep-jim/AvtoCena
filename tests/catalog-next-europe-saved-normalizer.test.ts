import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeEuropeSavedOffer } from "../scripts/catalog-next/europe-saved-normalizer";

const policy = JSON.parse(readFileSync(new URL("../.github/operations/catalog-next/europe-source-policy.json", import.meta.url), "utf8"));
const sourceObservedAt = "2026-12-05T10:00:00.000Z"; // Synthetic fixture timestamp, not a capture receipt.
// Synthetic SRP/VIP fixture reusing the identity, values and gallery from the historical
// test at 77936a65593268c1e2017e2580f63a069417fab9, tests/catalog-mobile-de-identity-policy.test.ts.
// It is NOT an actual saved upstream response and proves no historical/current availability.
function listing() {
  return {
    id: "462337527", make: "Volkswagen", model: "Taigo", title: "Volkswagen Taigo 1.0 TSI",
    price: { grossAmount: 23990, grossCurrency: "EUR" }, vc: "Car",
    relativeUrl: "/fahrzeuge/details.html?id=462337527",
    attr: { fr: "01/2025", ml: "12,000 km", cc: "999 cm³", pw: "110 kW (150 PS)", ft: "Benzin", tr: "Automatik", c: "SUV" },
  };
}
function detail() {
  return {
    id: "462337527", price: { grossAmount: 23990 }, makeKey: "Volkswagen", modelKey: "Taigo", title: "Volkswagen Taigo 1.0 TSI",
    attributes: [
      { tag: "power", value: "110 kW (150 PS)" }, { tag: "firstRegistration", value: "01/2025" },
      { tag: "mileage", value: "12,000 km" }, { tag: "cubicCapacity", value: "999 cm³" },
      { tag: "fuel", value: "Benzin" }, { tag: "transmission", value: "Automatik" }, { tag: "category", value: "SUV" },
    ],
    galleryImages: Array.from({ length: 5 }, (_, index) => ({ src: `https://img.classistatic.de/api/v1/mo-prod/images/mobile-test-${index}` })),
  };
}
function normalize(srp: unknown = listing(), vip?: unknown) {
  return normalizeEuropeSavedOffer({ policy, srp, vip, sourceObservedAt });
}
function changedDetail(tag: string, value: string) {
  const vip = detail();
  vip.attributes = vip.attributes.map(row => row.tag === tag ? { tag, value } : row);
  return vip;
}

test("offline saved SRP/VIP retains historical successful identity, price, power, body and gallery", () => {
  const result = normalize(listing(), detail());
  assert.equal(result.disposition, "retained_for_preparation");
  assert.deepEqual(result.issues, []);
  const offer = result.offer!;
  assert.deepEqual({ id: offer.id, sourceId: offer.sourceId, sourceOfferId: offer.sourceOfferId, market: offer.market,
    make: offer.make, model: offer.model, year: offer.year, mileageKm: offer.mileageKm, sourcePrice: offer.sourcePrice,
    sourceCurrency: offer.sourceCurrency, engineCc: offer.engineCc, powerKw: offer.powerKw, powerHp: offer.powerHp,
    fuel: offer.fuel, powertrainKind: offer.powertrainKind, bodyType: offer.bodyType, transmission: offer.transmission }, {
    id: "adade09528affa2fe80a15e6", sourceId: "mobile_de_open", sourceOfferId: "462337527", market: "europe",
    make: "Volkswagen", model: "Taigo", year: 2025, mileageKm: 12000, sourcePrice: 23990, sourceCurrency: "EUR",
    engineCc: 999, powerKw: 110, powerHp: 150, fuel: "petrol", powertrainKind: "combustion", bodyType: "suv", transmission: "Automatik",
  });
  assert.equal(offer.images.length, 5);
  assert.equal(offer.operational.galleryVerified, true);
  assert.equal(offer.operational.sourceSpecifications?.capturedAt, sourceObservedAt);
  assert.equal(offer.operational.sourceSpecifications?.groups[0].items.length, 7);
  assert.equal(offer.firstSeenAt, sourceObservedAt);
  assert.equal(offer.updatedAt, sourceObservedAt);
  assert.equal(offer.totalRub, null);
  assert.equal(offer.calculationStatus, "needs_data");
  assert.equal(offer.productionDate, undefined);
  assert.equal(Object.hasOwn(offer, "productionDate"), false);
  assert.equal(offer.operational.yearBasis, "first_registration");
  assert.deepEqual(result.firstRegistration.value, { year: 2025, month: 1 });
});

test("2015 floor has no current-year upper bound or power/displacement scope exclusions", () => {
  for (const year of [2015, 2022, 2027, 2100]) {
    const srp = listing();
    srp.attr.fr = String(year);
    srp.attr.cc = "199 cm³";
    srp.attr.pw = "3000 PS";
    const result = normalize(srp);
    assert.equal(result.offer?.year, year);
    assert.equal(result.disposition, "retained_technical_review");
    assert.equal(result.offer?.engineCc, undefined);
    assert.equal(result.offer?.powerHp, undefined);
    assert.deepEqual(result.raw.srp, srp);
  }
  const old = listing(); old.attr.fr = "12/2014";
  const rejected = normalize(old);
  assert.equal(rejected.disposition, "retained_outside_year");
  assert.equal(rejected.offer, null);
  assert.deepEqual(rejected.raw.srp, old);
});

test("missing and unrecognized registration are retained without inventing a production date or year", () => {
  for (const value of ["", "Neufahrzeug", "0", "13/2025", "31/01/2025", "2025-01-01"]) {
    const srp = listing(); srp.attr.fr = value;
    const result = normalize(srp);
    assert.equal(result.disposition, "retained_unknown_year");
    assert.equal(result.offer, null);
    assert.deepEqual(result.raw.srp, srp);
  }
  const srp = listing(); srp.attr.fr = "";
  const filled = normalize(srp, detail());
  assert.equal(filled.offer?.year, 2025);
  assert.equal(filled.offer?.productionDate, undefined);
  srp.attr.fr = "2025";
  assert.deepEqual(normalize(srp, detail()).firstRegistration.value, { year: 2025, month: 1 });
});

test("unpriced and unknown currency rows keep a draft with typed disposition and null calculation", () => {
  for (const amount of [undefined, null, 0, -1, "upon request", "1e4"]) {
    const srp = { ...listing(), price: { grossAmount: amount, grossCurrency: "EUR" } };
    const result = normalize(srp);
    assert.equal(result.disposition, "retained_unpriced");
    assert.equal(result.offer?.sourcePrice, null);
    assert.equal(result.offer?.totalRub, null);
    assert.equal(result.offer?.calculationStatus, "needs_data");
    assert.deepEqual(result.raw.srp, srp);
  }
  const result = normalize({ ...listing(), price: { grossAmount: 23990 } });
  assert.equal(result.disposition, "retained_unpriced");
  assert.equal(result.offer?.sourceCurrency, null);
  assert.ok(result.issues.includes("currency_missing"));
});

test("technical unknowns, literal zero mileage and ambiguous units are never guessed", () => {
  const srp = listing();
  srp.attr.cc = "1.5 L"; srp.attr.pw = "unknown"; srp.attr.ft = ""; srp.attr.ml = "0 km";
  const result = normalize(srp);
  const offer = result.offer!;
  assert.equal(offer.mileageKm, 0);
  assert.equal(offer.engineCc, undefined);
  assert.equal(offer.powerHp, undefined);
  assert.equal(offer.powerKw, undefined);
  assert.equal(offer.fuel, undefined);
  assert.equal(offer.powertrainKind, "unknown");
  assert.equal((offer.operational.semanticEvidence as any).engineCc.status, "ambiguous");
  assert.equal((offer.operational.semanticEvidence as any).powerHp.status, "ambiguous");
  for (const unsafe of ["-1500 cm³", "1,50 cm³", "1.234,5 cm³"]) {
    srp.attr.cc = unsafe;
    assert.equal(normalize(srp).offer?.engineCc, undefined);
  }
});

test("source IDs remain exact strings and invalid/unsafe identifiers never become offers", () => {
  for (const value of [0, -1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "0", "001", "1e6", "x", null]) {
    const srp = { ...listing(), id: value };
    const result = normalize(srp);
    assert.equal(result.disposition, "retained_invalid_row");
    assert.equal(result.sourceOfferId, null);
    assert.equal(result.offer, null);
  }
  assert.equal(normalize({ ...listing(), id: 462337527 }).offer?.id, "adade09528affa2fe80a15e6");
  const huge = "123456789012345678901234567890";
  assert.equal(normalize({ ...listing(), id: huge }).sourceOfferId, huge);
  assert.equal(normalize({ ...listing(), id: huge }).offer?.sourceOfferId, huge);
  assert.equal(normalize(listing(), { ...detail(), id: "462337528" }).disposition, "retained_detail_conflict");
  assert.equal(normalize(listing(), "not an ad").disposition, "retained_invalid_detail");
  assert.equal(normalize([listing()]).disposition, "retained_invalid_row");
});

test("observed German ccm unit and legacy kW rounding preserve exact source specifications", () => {
  const srp = listing(); srp.attr.cc = "999 ccm"; srp.attr.pw = "110 kW";
  const result = normalize(srp, detail());
  assert.equal(result.disposition, "retained_for_preparation");
  assert.equal(result.offer?.engineCc, 999);
  assert.equal(result.offer?.powerHp, 150);
  assert.equal(result.offer?.powerKw, 110);
});

test("conflicting identity, price, currency, registration year and month cannot silently overwrite the listing", () => {
  const cases = [
    { ...detail(), price: { grossAmount: 23991 } },
    { ...detail(), price: { grossAmount: 23990, grossCurrency: "USD" } },
    { ...detail(), makeKey: "Skoda" }, { ...detail(), modelKey: "Tiguan" },
    changedDetail("firstRegistration", "01/2024"), changedDetail("firstRegistration", "02/2025"),
  ];
  for (const vip of cases) {
    const srp = listing();
    const result = normalize(srp, vip);
    assert.equal(result.disposition, "retained_detail_conflict");
    assert.equal(result.offer, null);
    assert.ok(result.issues.some(issue => issue.includes("conflict")));
    assert.deepEqual(result.raw, { srp, vip });
  }
  const srp = listing(); srp.attr.fr = "2025";
  const vip = detail(); vip.attributes.push({ tag: "firstRegistration", value: "02/2025" });
  assert.equal(normalize(srp, vip).disposition, "retained_detail_conflict");
});

test("historical VIP engine/power/fuel conflicts retain evidence and clear calculation inputs", () => {
  const vip = detail();
  vip.attributes = vip.attributes.map(row => ({ ...row, value: ({ power: "132 kW (180 PS)", cubicCapacity: "1498 cm³", fuel: "Diesel" } as Record<string, string>)[row.tag] ?? row.value }));
  const result = normalize(listing(), vip), offer = result.offer!;
  assert.equal(result.disposition, "retained_technical_review");
  assert.equal(offer.engineCc, undefined); assert.equal(offer.powerKw, undefined);
  assert.equal(offer.powerHp, undefined); assert.equal(offer.fuel, undefined);
  assert.equal(offer.powertrainKind, "unknown"); assert.equal(offer.calculationStatus, "needs_data");
  for (const name of ["engineCc", "powerHp", "fuel"]) {
    assert.equal((offer.operational.semanticEvidence as any)[name].status, "conflict");
    assert.ok(result.issues.includes(name + "_conflict"));
  }
  assert.deepEqual(result.raw.vip, vip);
});

test("duplicate technical tags and conflicting mileage/transmission retain all source rows", () => {
  const vip = detail();
  vip.attributes.push({ tag: "cubicCapacity", value: "1498 cm³" }, { tag: "mileage", value: "0 km" }, { tag: "transmission", value: "Schaltgetriebe" });
  const result = normalize(listing(), vip);
  assert.equal(result.disposition, "retained_technical_review");
  assert.equal(result.offer?.engineCc, undefined);
  assert.equal(result.offer?.mileageKm, undefined);
  assert.equal(result.offer?.transmission, undefined);
  assert.equal(result.offer?.operational.sourceSpecifications?.groups[0].items.length, 10);
  assert.deepEqual(result.raw.vip, vip);
  const unrecognized = changedDetail("cubicCapacity", "unknown");
  assert.equal(normalize(listing(), unrecognized).offer?.engineCc, undefined);
});

test("saved technical table preserves false/zero/omissions and excludes contact fields from display", () => {
  const vip = { ...detail(), attributes: [...detail().attributes, { tag: "sellerPhone", value: "+0-example" },
    { tag: "featureZero", value: 0 }, { tag: "featureFalse", value: false }, { tag: "featureUnknown", value: null }],
    features: ["ABS", "ESP"] };
  const result = normalize(listing(), vip);
  const groups = result.offer!.operational.sourceSpecifications!.groups;
  const items = groups.flatMap(group => group.items);
  assert.ok(items.some(item => item.name === "featureZero" && item.value === "0"));
  assert.ok(items.some(item => item.name === "featureFalse" && item.value === "false"));
  assert.ok(items.some(item => item.name === "featureUnknown" && item.value === "—"));
  assert.ok(!items.some(item => item.name === "sellerPhone"));
  assert.deepEqual(result.raw.vip, vip);
});

test("duplicate rounding tolerance cannot turn disagreeing endpoints into exact power", () => {
  const srp = listing(); srp.attr.pw = "150 PS";
  const vip = changedDetail("power", "150 PS");
  vip.attributes.push({ tag: "power", value: "149 PS" }, { tag: "power", value: "151 PS" });
  const result = normalize(srp, vip);
  assert.equal(result.disposition, "retained_technical_review");
  assert.equal(result.offer?.powerHp, undefined);
  assert.equal((result.offer?.operational.semanticEvidence as any).powerHp.status, "conflict");
  const changedTrim = normalize({ ...listing(), subTitle: "Original trim" }, { ...detail(), subTitle: "Other trim" });
  assert.equal(changedTrim.offer?.trim, undefined);
  assert.ok(changedTrim.issues.includes("trim_conflict"));
});

test("gallery uses identity-bound saved URLs, rejects credentials/foreign hosts and keeps every source photo", () => {
  const vip = detail();
  vip.galleryImages = Array.from({ length: 31 }, (_, i) => ({ src: `https://img.classistatic.de/api/v1/mo-prod/images/full-${i}` }));
  vip.galleryImages.push(vip.galleryImages[0], { src: "https://example.com/vehicle.jpg" },
    { src: "https://user:pass@img.classistatic.de/api/v1/mo-prod/images/private" },
    { src: "https://img.classistatic.de.evil.example/api/v1/mo-prod/images/foreign" });
  assert.equal(normalize(listing(), vip).offer?.images.length, 31);
  const missingPrice = { ...detail(), price: {} };
  const result = normalize(listing(), missingPrice);
  assert.ok(result.issues.includes("detail_price_missing"));
  assert.equal(result.offer?.operational.galleryVerified, false);
  assert.equal(result.offer?.images.length, 5);
});

test("normalization is deterministic, detached and offline with only the supplied timestamp", () => {
  const srp = listing(), vip = detail(), before = structuredClone({ srp, vip });
  const originalDate = globalThis.Date, originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  const ForbiddenClock = class extends Date {
    constructor(...args: any[]) {
      assert.ok(args.length > 0, "ambient clock must not be read");
      super(args[0]);
    }
    static now(): number { throw Error("ambient Date.now forbidden"); }
  };
  try {
    globalThis.Date = ForbiddenClock as DateConstructor;
    globalThis.fetch = async () => { fetchCalls++; throw Error("source request forbidden"); };
    const one = normalize(srp, vip), two = normalize(srp, vip);
    assert.deepEqual(one, two);
    assert.deepEqual({ srp, vip }, before);
    (one.raw.srp as any).attr.fr = "modified result";
    assert.deepEqual({ srp, vip }, before);
    assert.equal(fetchCalls, 0);
    assert.ok(!Object.hasOwn(one, "receipt"));
    assert.ok(!Object.hasOwn(one, "sourceCompleteness"));
    assert.ok(!Object.hasOwn(one, "publicationAuthority"));
  } finally { globalThis.Date = originalDate; globalThis.fetch = originalFetch; }
});

test("invalid configuration fails explicitly before returning a normalization result", () => {
  for (const stamp of ["", "2026-02-30T00:00:00.000Z", "2026-10-29", "2026-10-29T22:32:46Z", null]) {
    assert.throws(() => normalizeEuropeSavedOffer({ policy, srp: listing(), sourceObservedAt: stamp as string }), /europe_saved_normalizer_timestamp/);
  }
  assert.throws(() => normalizeEuropeSavedOffer({ policy: { ...policy, limits: { maximumSourceRows: 100, maximumPages: null } }, srp: listing(), sourceObservedAt }), /europe_policy_limits/);
});
