import {aleadoReportedVolume} from './aleado-volume-draft';
import {hasPreparedGreenPresentation} from './green-prepared-guard';
import {applyJapanOwnerSpecifications} from './japan-owner-specifications';
import {applyUaeManualSpecifications} from './uae-manual-specifications';
import {ajesPowerEstimateHp} from './ajes-power-estimate';
import {commercialParameters} from './commercial-parameters';
import {completePowerUnitDraft} from './power-parameter-draft';
import type {VehicleOffer} from './types';
import {confirmedProductionMonth,confirmedProductionDay} from './production-month';
import {proAuctionsReportedVolume,proAuctionsHybridDraft} from './proauctions-source-parameters';
import {readCatalogPowerScenario} from './power-scenario';
import {publicCatalogPowerHp} from './power-sanity';
import {recyclingPowerInfo} from './recycling-power';
import {catalogPowerDisplay} from './power-display';
export function offerParameterDraft(offer:VehicleOffer,raw:VehicleOffer=offer):Record<string,string>{
 if(!hasPreparedGreenPresentation(offer))offer=applyJapanOwnerSpecifications(offer);if(!hasPreparedGreenPresentation(raw))raw=applyJapanOwnerSpecifications(raw);
 offer=applyUaeManualSpecifications(offer);raw=applyUaeManualSpecifications(raw);
 const sourceHybridDraft=proAuctionsHybridDraft(offer),powerScenario=readCatalogPowerScenario(raw),safePowerHp=publicCatalogPowerHp(raw);
 const draft={vehicleCategory:offer.vehicleCategory === "unknown" ? "" : offer.vehicleCategory||"",grossVehicleWeightKg:String(offer.grossVehicleWeightKg||""),n1IceFuel:offer.n1IceFuel||"",year:String(offer.year||""),productionMonth:confirmedProductionMonth(offer),productionDay:confirmedProductionDay(offer),transportToBorderRub:offer.transportToBorderRub == null ? "" : String(offer.transportToBorderRub),engineCc:String(offer.engineCc||aleadoReportedVolume(offer)||proAuctionsReportedVolume(offer)||""),fuel:sourceHybridDraft.fuel||offer.fuel||"",powerHp:powerScenario?.source==="fallback_100"?"":String(safePowerHp||ajesPowerEstimateHp(raw)||ajesPowerEstimateHp(offer)||""),powerKw:powerScenario?"":String(raw.powerKw||recyclingPowerInfo(raw)?.kw||""),hybridKind:["series_hybrid","other_hybrid"].includes(offer.powertrainKind||"")?offer.powertrainKind!:"",power30MinKw:String(catalogPowerDisplay(offer)?.thirtyMinutePowerKw||""),icePowerKw:sourceHybridDraft.icePowerKw||String(offer.icePowerKw||"")};
 draft.vehicleCategory=commercialParameters(offer).vehicleCategory;
 return completePowerUnitDraft(draft);
}
