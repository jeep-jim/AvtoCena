import { assessJapanExportRestriction, japanRestrictionDescription, type JapanExportRestriction } from "./japan-export-restriction";
import type { VehicleOffer } from "./types";

export type JapanSanctionsDisplayOffer = {
  market?: unknown; vehicleCategory?: unknown; engineCc?: unknown;
  fuel?: unknown; powertrainKind?: unknown;
  japanExportRestriction?: JapanExportRestriction;
};

/** Display only: a declared parameter can warrant review, never export clearance.
 * The accepted assessment, vehicle data, calculations and catalog admission stay unchanged.
 */
export function japanSanctionsDescription(offer: JapanSanctionsDisplayOffer): string {
  const assessed = japanRestrictionDescription(offer.japanExportRestriction || assessJapanExportRestriction(offer as Partial<VehicleOffer>));
  if (assessed) return assessed;
  if (offer.market !== "japan" || offer.vehicleCategory === "N1") return "";
  const fuel = String(offer.fuel || "").trim().toLowerCase();
  const kind = String(offer.powertrainKind || "").trim().toLowerCase();
  if (["electric", "bev", "электро", "электромобиль"].includes(fuel) || kind === "electric") {
    return "В характеристиках указан электромобиль. Экспорт из Японии в РФ ограничен; силовую установку и документы необходимо проверить.";
  }
  if (["hybrid", "hev", "phev", "mhev", "reev", "erev", "гибрид"].includes(fuel) || ["series_hybrid", "other_hybrid"].includes(kind)) {
    return "В характеристиках указан гибрид. Возможность экспорта из Японии в РФ зависит от классификации силовой установки; комплектацию и документы необходимо проверить.";
  }
  const engineCc = Number(offer.engineCc);
  if (Number.isFinite(engineCc) && engineCc > 1900 && engineCc <= 10_000) {
    return "В характеристиках указан ДВС свыше 1 900 см³. Экспорт из Японии в РФ ограничен; точный объём и документы необходимо проверить.";
  }
  return "";
}
