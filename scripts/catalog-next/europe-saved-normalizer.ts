import { mobileDeBodyEvidence, mobileDeSpecificationEvidence } from "../../apps/web/lib/catalog/mobile-de-exact-source";
import { canonicalSourceModelIdentity } from "../../apps/web/lib/catalog/open-source-normalizer";
import { hasCredibleCatalogIdentity } from "../../apps/web/lib/catalog/offer-quality";
import { namedTechnicalGroups } from "../../apps/web/lib/catalog/source-table-capture";
import { reviewedCatalogImageExclusion } from "../../apps/web/lib/catalog/source-gallery-review";
import { stableOfferId } from "../../apps/web/lib/catalog/storage";
import type { CatalogImage, VehicleOffer } from "../../apps/web/lib/catalog/types";
import { checkedEuropeSourcePolicy } from "./europe-source-policy.mjs";

type RecordValue = Record<string, unknown>;
type EvidenceStatus = "exact" | "missing" | "ambiguous" | "conflict";
type Field<T> = { status: EvidenceStatus; value?: T; rawValues: unknown[] };
type Registration = { year: number; month?: number };
type Power = { hp: number; kw?: number };
export type EuropeSavedDisposition = "retained_invalid_row" | "retained_invalid_detail"
  | "retained_detail_conflict" | "retained_unknown_identity" | "retained_unknown_year"
  | "retained_outside_year" | "retained_unpriced" | "retained_technical_review"
  | "retained_for_preparation";
export type EuropeSavedNormalization = {
  kind: "europe-saved-normalization-v1";
  sourceOfferId: string | null;
  sourceObservedAt: string;
  disposition: EuropeSavedDisposition;
  issues: string[];
  firstRegistration: Field<Registration>;
  offer: VehicleOffer | null;
  raw: { srp: unknown; vip?: unknown };
};

const record = (value: unknown): value is RecordValue => value !== null && typeof value === "object" && !Array.isArray(value);
const clean = (value: unknown) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
const present = (value: unknown) => value !== undefined && value !== null && value !== "";
const id = (value: unknown): string | null => typeof value === "string" && /^[1-9]\d*$/.test(value) ? value
  : typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? String(value) : null;
const positive = (value: unknown): number | undefined => {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value))) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};
const currency = (value: unknown) => /^[A-Z]{3}$/.test(clean(value)) ? clean(value) : undefined;
const text = (value: unknown) => clean(value) || undefined;
const equalText = (a: string, b: string) => a.toLocaleLowerCase("en-US") === b.toLocaleLowerCase("en-US");

function field<T>(input: unknown[], parse: (value: unknown) => T | undefined, equal = (a: T, b: T) => a === b): Field<T> {
  const rawValues = input.filter(present);
  if (!rawValues.length) return { status: "missing", rawValues };
  const parsed = rawValues.map(parse);
  const known = parsed.filter((value): value is T => value !== undefined);
  if (known.some((value, index) => known.slice(0, index).some(previous => !equal(value, previous)))) return { status: "conflict", rawValues };
  if (parsed.some(value => value === undefined)) return { status: "ambiguous", rawValues };
  return { status: "exact", value: known[0], rawValues };
}
function integer(value: unknown, unit: "km" | "cc") {
  if (typeof value === "number") return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const raw = clean(value).replace(unit === "km" ? /\s*km$/i : /\s*(?:cm³|cm3|ccm|cc)$/i, "").trim();
  // Decimal litres, minus signs and mixed grouping must not become digit-only integers.
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+)$/.test(raw)) return undefined;
  const number = Number(raw.replace(/[,. ]/g, ""));
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
}
function registration(value: unknown): Registration | undefined {
  const match = /^(?:(0?[1-9]|1[0-2])[/.])?([1-9]\d{3})$/.exec(clean(value));
  return match ? { year: Number(match[2]), ...(match[1] ? { month: Number(match[1]) } : {}) } : undefined;
}
function power(value: unknown): Power | undefined {
  const raw = clean(value);
  const decimal = "([0-9]+(?:[.,][0-9]+)?)";
  const pair = new RegExp(`^${decimal}\\s*kW(?:\\s*\\(${decimal}\\s*(?:PS|hp)\\))?$`, "i").exec(raw);
  const onlyHp = new RegExp(`^${decimal}\\s*(?:PS|hp)$`, "i").exec(raw);
  const number = (part: string | undefined) => part === undefined ? undefined : positive(part.replace(",", "."));
  const kw = number(pair?.[1]);
  const statedHp = number(pair?.[2] ?? onlyHp?.[1]);
  const derivedHp = kw === undefined ? undefined : Math.round(kw * 1.3596216173 * 10) / 10;
  if (derivedHp !== undefined && statedHp !== undefined && Math.abs(derivedHp - statedHp) > 1) return undefined;
  const hp = statedHp ?? derivedHp;
  return hp === undefined ? undefined : { hp: Math.round(hp * 10) / 10, ...(kw === undefined ? {} : { kw: Math.round(kw * 10) / 10 }) };
}
function attributes(ad: RecordValue | null) {
  const rows = Array.isArray(ad?.attributes) ? ad.attributes.filter(record) : [];
  const get = (tag: string) => rows.filter(row => row.tag === tag).map(row => row.value);
  return { rows, get };
}
function withParseStatus<T extends { status: EvidenceStatus; value?: unknown }>(evidence: T, fields: Field<unknown>[]): T {
  const status = fields.some(item => item.status === "conflict") ? "conflict"
    : fields.some(item => item.status === "ambiguous") ? "ambiguous" : evidence.status;
  if (status === "exact") return evidence;
  const { value: _value, ...rest } = evidence;
  return { ...rest, status } as T;
}
function gallery(ad: RecordValue | null): CatalogImage[] {
  const allowed = (value: unknown) => {
    const raw = clean(value);
    try {
      const url = new URL(raw);
      return ["https:", "http:"].includes(url.protocol) && url.hostname === "img.classistatic.de"
        && !url.username && !url.password && !url.port && url.pathname.startsWith("/api/v1/mo-prod/images/")
        && !reviewedCatalogImageExclusion(raw) ? raw : "";
    } catch { return ""; }
  };
  const urls = (Array.isArray(ad?.galleryImages) ? ad.galleryImages : []).filter(record).map(row => {
    const candidates = clean(row.srcSet).split(",").map(part => {
      const [url, descriptor] = part.trim().split(/\s+/);
      return { url: allowed(url), width: Number(descriptor?.match(/^(\d+)w$/)?.[1] ?? url?.match(/[?&]rule=mo-(\d+)/)?.[1] ?? 0) };
    }).filter(item => item.url).sort((a, b) => b.width - a.width);
    return candidates[0]?.url || allowed(row.src);
  }).filter(Boolean);
  // Retain the entire saved gallery. Presentation/storage limits belong to their own stage.
  return [...new Set(urls)].map(url => ({ id: "", url, objectKey: "", checksum: "", size: 0, mimeType: "image/jpeg" }));
}

/** Pure interpretation of already-captured JSON values, never a capture or receipt verifier.
 * The wrapper must validate the SRP/VIP request, immutable bytes and timestamps first.
 * `year` follows the historical first-registration field; it is NOT production-date evidence.
 * No clock, source request, editorial application, pricing, or publication takes place here.
 * The old technical credibility thresholds remain evidence rules, not source-scope filters:
 * every invalid/unknown/out-of-range observation remains available with its disposition.
 */
export function normalizeEuropeSavedOffer(input: {
  policy: unknown; srp: unknown; vip?: unknown; sourceObservedAt: string;
}): EuropeSavedNormalization {
  const policy = checkedEuropeSourcePolicy(input.policy);
  const years = policy.scope.years;
  if (years.mode !== "range") throw Error("europe_saved_normalizer_year_scope");
  const observedAt = input.sourceObservedAt;
  if (typeof observedAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(observedAt)
    || !Number.isFinite(Date.parse(observedAt)) || new Date(observedAt).toISOString() !== observedAt) {
    throw Error("europe_saved_normalizer_timestamp");
  }
  const raw = structuredClone({ srp: input.srp, ...(input.vip === undefined ? {} : { vip: input.vip }) });
  const srp = record(raw.srp) ? raw.srp : null;
  const vipSupplied = raw.vip !== undefined && raw.vip !== null;
  const vip = record(raw.vip) ? raw.vip : null;
  const sourceOfferId = srp ? id(srp.id) : null;
  const issues: string[] = [];
  let firstRegistration: Field<Registration> = { status: "missing", rawValues: [] };
  const result = (disposition: EuropeSavedDisposition, offer: VehicleOffer | null = null): EuropeSavedNormalization => ({
    kind: "europe-saved-normalization-v1", sourceOfferId, sourceObservedAt: observedAt,
    disposition, issues: [...new Set(issues)], firstRegistration, offer, raw,
  });
  if (!srp || sourceOfferId === null) {
    issues.push(srp ? "source_id_invalid" : "row_not_object");
    return result("retained_invalid_row");
  }
  if (vipSupplied && !vip) { issues.push("detail_not_object"); return result("retained_invalid_detail"); }
  if (vip && id(vip.id) !== sourceOfferId) { issues.push("detail_identity_mismatch"); return result("retained_detail_conflict"); }
  const attr = record(srp.attr) ? srp.attr : {};
  const detail = attributes(vip);
  firstRegistration = field([attr.fr, srp.firstRegistration, ...detail.get("firstRegistration"), vip?.firstRegistration], registration,
    (a, b) => a.year === b.year && (a.month === undefined || b.month === undefined || a.month === b.month));
  // A year-only value can agree with a dated value, but two differing known months cannot.
  if (firstRegistration.status === "exact") {
    const known = firstRegistration.rawValues.map(registration).filter((value): value is Registration => value !== undefined);
    const months = [...new Set(known.map(value => value.month).filter(value => value !== undefined))];
    if (months.length > 1) firstRegistration = { status: "conflict", rawValues: firstRegistration.rawValues };
    else firstRegistration.value = { year: known[0].year, ...(months.length ? { month: months[0] } : {}) };
  }
  if (firstRegistration.status !== "exact") issues.push("first_registration_" + firstRegistration.status);

  const listingPrice = record(srp.price) ? srp.price : {};
  const detailPrice = record(vip?.price) ? vip.price : {};
  const amount = field([listingPrice.grossAmount, detailPrice.grossAmount], positive);
  const money = field([listingPrice.grossCurrency, detailPrice.grossCurrency], currency);
  if (amount.status !== "exact") issues.push("price_" + amount.status);
  if (money.status !== "exact") issues.push("currency_" + money.status);
  if (vip && !present(detailPrice.grossAmount)) issues.push("detail_price_missing");
  if (!present(listingPrice.grossAmount)) issues.push("listing_price_missing");
  const title = clean(srp.title) || [clean(srp.make), clean(srp.model), clean(srp.subTitle)].filter(Boolean).join(" ");
  const listingMake = clean(srp.make), detailMake = clean(vip?.makeKey);
  const listingModel = canonicalSourceModelIdentity(title, listingMake, clean(srp.model));
  const detailTitle = clean(vip?.title);
  const detailModel = vip && (present(vip.modelKey) || detailTitle)
    ? canonicalSourceModelIdentity(detailTitle || title, detailMake || listingMake, clean(vip.modelKey)) : "";
  const make = field([srp.make, vip?.makeKey], text, equalText);
  const model = field([listingModel, detailModel], text, equalText);
  if (make.status === "conflict") issues.push("make_conflict");
  if (model.status === "conflict") issues.push("model_conflict");
  if (detailTitle && title && detailTitle !== title) issues.push("detail_title_differs");
  if ([amount.status, money.status, make.status, model.status].includes("conflict") || firstRegistration.status === "conflict") {
    return result("retained_detail_conflict");
  }
  if (!make.value || !model.value || !hasCredibleCatalogIdentity({ make: make.value, model: model.value })) {
    issues.push("credible_identity_missing"); return result("retained_unknown_identity");
  }
  const vehicleClass = field([srp.vc, srp.segment], text, equalText);
  if (vehicleClass.status === "conflict" || vehicleClass.value && !/^car$/i.test(vehicleClass.value)) {
    issues.push("vehicle_class_not_car"); return result("retained_invalid_row");
  }
  if (!firstRegistration.value) return result("retained_unknown_year");
  if (firstRegistration.value.year < years.min) return result("retained_outside_year");

  const listingEngine = field([attr.cc], value => integer(value, "cc"));
  const detailEngine = field(detail.get("cubicCapacity"), value => integer(value, "cc"));
  const samePower = (a: Power, b: Power) => Math.abs(a.hp - b.hp) <= 1 && (a.kw === undefined || b.kw === undefined || Math.abs(a.kw - b.kw) <= 1 / 1.3596216173);
  const listingPower = field([attr.pw], power, samePower), detailPower = field(detail.get("power"), power, samePower);
  const listingFuel = field([attr.ft], text), detailFuel = field(detail.get("fuel"), text);
  const previous = mobileDeSpecificationEvidence({
    listingEngineCc: listingEngine.value, detailEngineCc: detailEngine.value,
    listingPowerHp: listingPower.value?.hp, detailPowerHp: detailPower.value?.hp,
    listingFuel: listingFuel.value, detailFuel: detailFuel.value,
  });
  const engine = withParseStatus(previous.engineCc, [listingEngine, detailEngine]);
  const fuel = withParseStatus(previous.fuel, [listingFuel, detailFuel]);
  let hp = withParseStatus(previous.powerHp, [listingPower, detailPower]);
  if (listingPower.value && detailPower.value && !samePower(listingPower.value, detailPower.value)) {
    hp = { status: "conflict", rawValues: previous.powerHp.rawValues };
  }
  const body = mobileDeBodyEvidence([attr.c, srp.category, ...detail.get("category"), vip?.category]);
  const mileage = field([attr.ml, ...detail.get("mileage")], value => integer(value, "km"));
  const transmission = field([attr.tr, ...detail.get("transmission")], text, equalText);
  const trim = field([srp.subTitle, vip?.subTitle], text, equalText);
  for (const [name, evidence] of Object.entries({ engineCc: engine, fuel, powerHp: hp, bodyType: body, mileageKm: mileage, transmission, trim })) {
    if (["conflict", "ambiguous"].includes(evidence.status)) issues.push(name + "_" + evidence.status);
  }
  const technicalReview = [engine, fuel, hp, body, mileage, transmission, trim].some(value => ["ambiguous", "conflict"].includes(value.status));
  const exactFuel = fuel.status === "exact" ? fuel.value : undefined;
  const exactHp = hp.status === "exact" ? hp.value : undefined;
  const sourceUrl = `https://suchen.mobile.de/fahrzeuge/details.html?id=${sourceOfferId}`;
  const images = gallery(vip);
  const sameQuotedPrice = positive(listingPrice.grossAmount) !== undefined
    && positive(listingPrice.grossAmount) === positive(detailPrice.grossAmount) && money.status === "exact";
  const photosVerified = vip !== null && sameQuotedPrice && images.length >= 5;
  const groups = [
    ...namedTechnicalGroups(detail.rows.map(row => ({ name: row.tag,
      value: Array.isArray(row.value) ? row.value.map(value => value === null ? "—" : String(value)).join(" / ") : row.value })), "Технические характеристики"),
    ...namedTechnicalGroups(vip?.features, "Оснащение"),
  ];
  const fieldCount = groups.reduce((sum, group) => sum + group.items.length, 0);
  const offer: VehicleOffer = {
    id: stableOfferId(policy.sourceId, sourceOfferId), sourceId: policy.sourceId, sourceOfferId,
    market: "europe", offerType: "fixed", status: "active", make: make.value, model: model.value,
    sourceTitle: detailTitle || title, trim: trim.value,
    year: firstRegistration.value.year, mileageKm: mileage.value, transmission: transmission.value,
    engineCc: exactFuel === "electric" || engine.status !== "exact" ? undefined : engine.value,
    fuel: exactFuel, powertrainKind: exactFuel === "electric" ? "electric" : exactFuel === "hybrid" ? "other_hybrid" : exactFuel ? "combustion" : "unknown",
    powerHp: exactHp, powerKw: exactHp === undefined ? undefined : detailPower.value?.kw ?? listingPower.value?.kw,
    bodyType: body.status === "exact" ? body.value : undefined,
    powerDataConfidence: exactHp === undefined ? undefined : "source_exact",
    powerDataSource: exactHp === undefined ? undefined : detailPower.value ? "mobile.de consumer VIP attributes" : "mobile.de consumer SRP",
    sourcePrice: amount.value ?? null, sourceCurrency: money.value ?? null, priceMode: "fixed", images,
    totalRub: null, calculationStatus: "needs_data", firstSeenAt: observedAt, updatedAt: observedAt,
    operational: {
      sourceUrl, sourceVenueName: "mobile.de Europe", sourceTitle: detailTitle || title,
      yearBasis: "first_registration", firstRegistration, normalizationIssues: [...new Set(issues)],
      priceEvidence: { amount, currency: money }, exactDetail: vip !== null,
      exactPhotos: photosVerified, photoIdentityVerified: photosVerified, galleryVerified: photosVerified,
      galleryImageCount: images.length, gallerySafetyMode: vip ? "mobile_consumer_bff_exact_v1" : "mobile_consumer_bff_pending_detail_v1",
      galleryStoredAs: "json_urls", raw,
      semanticEvidence: {
        year: { ...firstRegistration, source: "mobile.de first registration; not production date" },
        engineCc: { ...engine, source: "mobile.de consumer SRP/VIP attributes" },
        fuel: { ...fuel, source: "mobile.de consumer SRP/VIP attributes" },
        powerHp: { ...hp, source: "mobile.de consumer SRP/VIP attributes" },
        bodyType: { ...body, source: "mobile.de consumer SRP/VIP category" },
      },
      ...(fieldCount ? { sourceSpecifications: { version: 1, sourceId: policy.sourceId, sourceOfferId,
        specificationId: sourceOfferId, sourceUrl, capturedAt: observedAt, groups } } : {}),
      specificationCollection: { status: fieldCount ? "received" : "table_not_in_detail", kind: "specification_table", groupCount: groups.length, fieldCount },
    },
  };
  return result(amount.status !== "exact" || money.status !== "exact" ? "retained_unpriced"
    : technicalReview ? "retained_technical_review" : "retained_for_preparation", offer);
}
