import {parseSpecialId,specialTitle} from "@/lib/dealers/showcase-model";
import {getSpecialOffer} from "@/lib/dealers/public-showcase";
import { offerPath, offerRouteId } from "@/lib/catalog/offer-url";
import { getSavedOfferEditForEditor } from "@/lib/catalog/saved-offer-calculation";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { OfferSpecGridStabilizer } from "@/components/catalog/OfferSpecGridStabilizer";
import { money } from "@/lib/avtocena";
import { catalogOfferUrl } from "@/lib/ai-discovery";
import { offerStructuredData, safeJsonLd, verifiedPreparedGreenDetail, verifiedPreparedGeorgiaDetail } from "@/lib/catalog/offer-structured-data";
import { readOfferDetailForPage } from "@/lib/catalog/offer-page-data";
import { normalizeVehicleOfferSpecs } from "@/lib/catalog/spec-normalization";
import { catalogMarketLabel } from "@/lib/catalog/runtime-config";
import {editorialCalculationOffer} from '@/lib/catalog/prepared-editorial-detail';
import {withCatalogEditorialSnapshot} from '@/lib/catalog/editorial';

export default async function OfferLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const id = offerRouteId((await params).id);
  if (parseSpecialId(id)) return <>{children}</>;
  const detail = await readOfferDetailForPage(id);
  const storedOffer = detail.offer;
  const preparedGreen = verifiedPreparedGreenDetail(detail);
  const preparedGeorgia = verifiedPreparedGeorgiaDetail(detail);
  // This layout has no city/cut searchParams. The leaf emits every prepared
  // quote and saved edit; the ID-only legacy getter would recalculate fresh FX.
  const prepared=detail.prepared===true||preparedGreen||preparedGeorgia;
  const editorial = storedOffer && !prepared ? await editorialCalculationOffer(storedOffer) : null;
  const source = editorial?.sourceResetPending ? null : editorial?.offer;
  const offer = source ? normalizeVehicleOfferSpecs(source) : null;
  const saved = source ? await withCatalogEditorialSnapshot(editorial!.snapshot,()=>getSavedOfferEditForEditor(source)) : null;
  const structuredData = offer ? offerStructuredData(offer) : null;
  if (saved && structuredData) {
    structuredData.vehicleModelDate = saved.draft.year;
    structuredData.offers = saved.calculation?{"@type":"Offer",url:catalogOfferUrl(offer),price:Math.round(saved.calculation.totalRub),priceCurrency:"RUB",availability:"https://schema.org/InStock",seller:{"@type":"Organization",name:"АвтоЦена",url:"https://avtocena.com"}}:undefined;
  }

  return <>
    {structuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }} /> : null}
    <style dangerouslySetInnerHTML={{ __html: `
      html body .ac-offer-page .ac-offer-spec-grid{display:flex!important;flex-wrap:wrap!important;gap:10px!important;grid-template-columns:none!important;grid-auto-flow:row!important}
      html body .ac-offer-page .ac-offer-spec-grid>.ac-offer-spec-tile{flex:0 0 calc(50% - 5px)!important;width:calc(50% - 5px)!important;max-width:calc(50% - 5px)!important;grid-column:auto!important}
      html body .ac-offer-page .ac-offer-spec-grid>.ac-offer-spec-tile:last-child:nth-child(odd){flex-basis:100%!important;width:100%!important;max-width:100%!important}
    ` }} />
    {children}
    <OfferSpecGridStabilizer />
  </>;
}
