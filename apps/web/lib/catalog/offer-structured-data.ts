import { rankedCatalogImageUrls } from "@/lib/catalog/image-quality";
import { catalogOfferVisibleRub } from "@/lib/catalog/public-priority";
import { absoluteAvtocenaUrl, catalogOfferUrl } from "@/lib/ai-discovery";
import { publicCatalogPowerHp } from "@/lib/catalog/power-sanity";
import { presentCatalogOffer } from "@/lib/catalog/presentation";
import { offerCardPath } from "@/lib/catalog/offer-url";
import { isGreenCornerOffer } from "@/lib/catalog/green-corner-contract";
import { greenLocalOfferGuard, PreparedGreenUnavailable } from "@/lib/catalog/green-local-reader";
import { georgiaLocalOfferGuard, PreparedGeorgiaUnavailable } from "@/lib/catalog/georgia-local-reader";

function clean(value: unknown) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

type StructuredOfferContext = { url?: string; totalRub?: number | null; parameters?: Record<string, unknown> };

/** Pure presentation. A supplied context is already selected and priced by the caller. */
export function offerStructuredData(sourceOffer: any, context?: StructuredOfferContext) {
  const parameters = context?.parameters;
  const offer = parameters ? { ...sourceOffer, ...Object.fromEntries(
    ["year", "engineCc", "powerHp", "fuel"].filter(key => Object.hasOwn(parameters, key)).map(key => [key, parameters[key]])
  ) } : sourceOffer;
  const presented = presentCatalogOffer(offer);
  const make = clean(presented.makeLabel || offer.make);
  const model = clean(presented.modelLabel || offer.model);
  const displayTitle = clean(presented.title) || [make, model, offer.trim, offer.year].filter(Boolean).join(" ");
  const canonical = context?.url || catalogOfferUrl(sourceOffer);
  const totalRub = context?.totalRub !== undefined ? Number(context.totalRub || 0) : offer.market === "japan" ? Number(offer.totalRub || 0) : catalogOfferVisibleRub(offer);
  const mileageKm = Number(offer.mileageKm || 0);
  const engineCc = Number(offer.engineCc || 0);
  const safePowerHp = publicCatalogPowerHp(offer);
  const images = rankedCatalogImageUrls(offer).map(absoluteAvtocenaUrl).filter(Boolean).slice(0, 12);

  return {
    "@context": "https://schema.org",
    "@type": "Car",
    "@id": canonical,
    url: canonical,
    name: displayTitle,
    image: images.length ? images : undefined,
    brand: make ? { "@type": "Brand", name: make } : undefined,
    model: model || undefined,
    vehicleModelDate: offer.year ? String(offer.year) : undefined,
    vehicleConfiguration: clean(offer.trim || offer.generation) || undefined,
    fuelType: clean(offer.fuel) || undefined,
    vehicleTransmission: clean(offer.transmission) || undefined,
    bodyType: clean(offer.bodyType) || undefined,
    driveWheelConfiguration: clean(offer.drive) || undefined,
    vehicleEngine: engineCc > 0 || safePowerHp ? {
      "@type": "EngineSpecification",
      engineDisplacement: engineCc > 0 ? { "@type": "QuantitativeValue", value: Math.round(engineCc), unitCode: "CMQ" } : undefined,
      enginePower: safePowerHp ? { "@type": "QuantitativeValue", value: safePowerHp, unitText: "hp" } : undefined,
    } : undefined,
    mileageFromOdometer: mileageKm > 0 ? {
      "@type": "QuantitativeValue",
      value: Math.round(mileageKm),
      unitCode: "KMT",
    } : undefined,
    offers: totalRub > 0 ? {
      "@type": "Offer",
      url: canonical,
      price: Math.round(totalRub),
      priceCurrency: "RUB",
      availability: "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: "АвтоЦена",
        url: "https://avtocena.com",
      },
    } : undefined,
  };
}

export function safeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** A serialized prepared flag is not authority to skip the legacy calculation. */
export function verifiedPreparedGreenDetail(detail: { prepared?: boolean; offer?: any }) {
  if (detail.prepared !== true || !detail.offer) return false;
  const guard = greenLocalOfferGuard(detail.offer);
  if (!guard && !isGreenCornerOffer(detail.offer)) return false;
  if (guard) guard();
  if (!guard || !isGreenCornerOffer(detail.offer)) throw new PreparedGreenUnavailable("structured_data_context");
  return true;
}

/** Only the leaf reader knows the requested city and current/rollback generation. */
export function preparedGreenStructuredData(offer: any) {
  if (!verifiedPreparedGreenDetail({ prepared: true, offer })) throw new PreparedGreenUnavailable("structured_data_context");
  const saved = offer.preparedGreenCalculation;
  return offerStructuredData(offer, {
    url: absoluteAvtocenaUrl(offerCardPath(offer)),
    totalRub: saved?.calculation.totalRub ?? null,
    parameters: saved?.parameters,
  });
}

/** Only a verified Georgia reader object authorizes the ordinary display path. */
export function verifiedPreparedGeorgiaDetail(detail: { prepared?: boolean; offer?: any }) {
  if (detail.prepared !== true || !detail.offer) return false;
  const guard = georgiaLocalOfferGuard(detail.offer);
  if (!guard && detail.offer.market !== "georgia") return false;
  if (guard) guard();
  if (!guard || detail.offer.market !== "georgia") throw new PreparedGeorgiaUnavailable("structured_data_context");
  return true;
}

/** The leaf's guarded quote carries the actual requested city and immutable cut. */
export function preparedGeorgiaStructuredData(offer: any) {
  if (!verifiedPreparedGeorgiaDetail({ prepared: true, offer })) throw new PreparedGeorgiaUnavailable("structured_data_context");
  const saved = offer.preparedGeorgiaCalculation;
  return offerStructuredData(offer, {
    url: absoluteAvtocenaUrl(offerCardPath(offer)),
    totalRub: saved?.calculation.totalRub ?? null,
    parameters: saved?.parameters,
  });
}
