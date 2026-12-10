import { legalProductionReference, legalVehicleAgeBand } from "../../../../packages/engine/src/calculation/russiaCustomsV2";

const bands = {
  up_to_3_years: "до 3 лет включительно",
  from_3_to_5_years: "свыше 3 до 5 лет включительно",
  over_5_years: "старше 5 лет",
};

export function isAgeBandNote(note?: string) {
  return Object.hasOwn(bands, String(note || "").trim().toLowerCase().replace(/\s+/g, "_"));
}

/** Display only. A valid age does not imply that tariffs or a quote are available. */
export function vehicleAgeDisplay(productionDate: string, calculationDate?: string, now = new Date()) {
  const value = productionDate.trim();
  const precision = /^\d{4}$/.test(value) ? "year_midpoint"
    : /^\d{4}(?:[-/.]\d{1,2}|\d{2})$/.test(value) ? "month_midpoint"
    : /^(?:\d{4}(?:[-/.]\d{1,2}){2}|\d{8})$/.test(value) ? "exact_date" : null;
  const reference = precision && legalProductionReference({ productionDate: value });
  if (!reference || reference.basis !== precision) return null;
  const day = calculationDate || now.toISOString().slice(0, 10);
  const at = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(at.getTime()) || at.toISOString().slice(0, 10) !== day ||
      Date.UTC(reference.year, reference.month - 1, reference.day) > at.getTime()) return null;
  const group = bands[legalVehicleAgeBand(reference, at)];
  const basis = reference.basis === "year_midpoint" ? " (по году выпуска)"
    : reference.basis === "month_midpoint" ? " (по месяцу выпуска)" : "";
  return `Возраст на ${day.split("-").reverse().join(".")} · ${group}${basis}`;
}

export function editorAgeDisplay(draft: Record<string, string>, now = new Date()) {
  const { year, productionMonth: month, productionDay: day, customsCalculationDate } = draft;
  if (!/^\d{4}$/.test(year) || (month && !/^\d{1,2}$/.test(month)) ||
      (day && (!month || !/^\d{1,2}$/.test(day)))) return null;
  return vehicleAgeDisplay([year, month, day].filter(Boolean).join("-"), customsCalculationDate, now);
}
