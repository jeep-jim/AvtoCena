import {japanSupplierPower} from './japan-source-power';
import {aleadoIdentity} from './aleado-identity';
import {ajesPowerEstimateHp} from './ajes-power-estimate';
import { restoreProAuctionsPower, proAuctionsReportedVolume } from "./proauctions-source-parameters";
import { safePublicPricing } from "./safe-public-pricing";
import { confirmedProductionMonth, confirmedProductionDay } from "./production-month";
import { validateCustomerParameters } from "./customer-parameters";
import { readCatalogPowerScenario } from "./power-scenario";
import { publicCatalogPowerHp } from "./power-sanity";
import { catalogPowerDisplay } from "./power-display";
import { recyclingPowerInfo } from "./recycling-power";
import type { VehicleOffer } from "./types";

// The same editable, reported parameters as the detail calculator. This does
// not promote rounded auction specifications to verified publication data.
export function japanPreviewParameters(input: VehicleOffer) {
  const offer = safePublicPricing(restoreProAuctionsPower(input));
  const scenario = readCatalogPowerScenario(offer);
  return validateCustomerParameters({
    year: offer.year, productionMonth: confirmedProductionMonth(offer), productionDay: confirmedProductionDay(offer),
    fuel: offer.fuel, engineCc: offer.engineCc || aleadoReportedVolume(offer) || proAuctionsReportedVolume(offer),
    powerHp: scenario?.source === "fallback_100" ? undefined : publicCatalogPowerHp(offer)||ajesPowerEstimateHp(offer), powerKw: scenario ? undefined : recyclingPowerInfo(offer)?.kw, hybridKind: offer.powertrainKind,
    power30MinKw: catalogPowerDisplay(offer)?.thirtyMinutePowerKw, icePowerKw: offer.icePowerKw,
    vehicleCategory: /pickup|pick-up|пикап/i.test(String(offer.bodyType || "")) ? "N1" : offer.vehicleCategory === "unknown" ? "" : offer.vehicleCategory,
    grossVehicleWeightKg: offer.grossVehicleWeightKg, n1IceFuel: offer.n1IceFuel, transportToBorderRub: offer.transportToBorderRub,
  });
}

// Display-only auction value, never used to certify specifications.
export function aleadoReportedVolume(offer:VehicleOffer){
 const evidence=(offer.operational as any)?.semanticEvidence?.engineCc;
 const reported=(offer.operational?.raw as {aleadoVolume?:{id?:string;cc?:number}})?.aleadoVolume;
 if(!aleadoIdentity(offer)||!offer.id.startsWith('aleado-sold-')||offer.engineCc||offer.fuel==='electric'||
    offer.powertrainKind==='electric'||!reported||reported.id!==offer.id||
    ['exact','verified','conflict'].includes(evidence?.status)||
    (evidence?.value!=null&&Number(evidence.value)!==reported.cc))return undefined;
 const cc=reported.cc;
 const ref=(offer.operational as any)?.aleadoReference;
 const factory=ref?.factoryCc;
 if(typeof cc==='number'&&Number.isSafeInteger(cc)&&cc>=300&&cc<=10000&&
    Number.isSafeInteger(factory)&&factory>=300&&factory<=10000&&ref?.ids?.length&&
    Math.abs(factory-cc)<=(cc%100===0?25:cc%10===0?5:0)&&japanSupplierPower(offer)?.cc===cc)return factory;
 return typeof cc==='number'&&Number.isSafeInteger(cc)&&cc>=300&&cc<=10000?cc:undefined;
}
