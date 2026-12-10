import assert from "node:assert/strict";
import test from "node:test";
import { editorAgeDisplay, isAgeBandNote, vehicleAgeDisplay } from "../apps/web/components/catalog/vehicle-age-display";
import { calculateRussiaCustomsForIndividual } from "../packages/engine/src/calculation/russiaCustomsV2";

const young = "до 3 лет включительно";
const middle = "свыше 3 до 5 лет включительно";
const old = "старше 5 лет";

test("exact production date keeps the fifth anniversary in the middle band until the next UTC day", () => {
  const draft = { year: "2021", productionMonth: "12", productionDay: "31" };
  assert.equal(editorAgeDisplay(draft, new Date("2026-12-31T23:59:59Z")), `Возраст на 31.12.2026 · ${middle}`);
  assert.equal(editorAgeDisplay(draft, new Date("2027-01-01T00:00:00Z")), `Возраст на 01.01.2027 · ${old}`);
  assert.equal(editorAgeDisplay({ ...draft, customsCalculationDate: "2026-12-31" }, new Date("2027-01-02")), `Возраст на 31.12.2026 · ${middle}`);
});

test("month precision uses V2 on the 15th and 16th, without suggesting a known production day", () => {
  const draft = { year: "2021", productionMonth: "12" };
  assert.equal(editorAgeDisplay({ ...draft, customsCalculationDate: "2026-12-15" }), `Возраст на 15.12.2026 · ${middle} (по месяцу выпуска)`);
  assert.equal(editorAgeDisplay({ ...draft, customsCalculationDate: "2026-12-16" }), `Возраст на 16.12.2026 · ${old} (по месяцу выпуска)`);
  assert.equal(vehicleAgeDisplay("2024-01", "2027-01-15"), `Возраст на 15.01.2027 · ${young} (по месяцу выпуска)`);
  assert.equal(vehicleAgeDisplay("2024-01", "2027-01-16"), `Возраст на 16.01.2027 · ${middle} (по месяцу выпуска)`);
});

test("year precision follows 1 July and the following day, without a January shortcut", () => {
  for (const [year, at, expected] of [
    ["2021", "2026-07-01", middle], ["2021", "2026-07-02", old],
    ["2021", "2027-01-01", old], ["2022", "2027-01-01", middle],
    ["2023", "2027-01-01", middle], ["2024", "2027-01-01", young],
    ["2022", "2027-07-01", middle], ["2022", "2027-07-02", old],
    ["2024", "2027-07-01", young], ["2024", "2027-07-02", middle],
  ]) {
    const label = `Возраст на ${at.split("-").reverse().join(".")} · ${expected} (по году выпуска)`;
    assert.equal(vehicleAgeDisplay(year, at), label);
    assert.equal(editorAgeDisplay({ year, customsCalculationDate: at }), label);
  }
});

test("invalid, incomplete, or future dates never silently lose precision", () => {
  const at = "2027-01-01";
  for (const input of ["", "2022-02-31", "2022-11-31", "2022-00", "2022-13", "2022-02-00", "2022-01-01 extra", "2027-01-02", "2028"]) {
    assert.equal(vehicleAgeDisplay(input, at), null, input);
  }
  for (const draft of [{}, { productionDay: "1" }, { year: "2022", productionDay: "31" },
    { year: "2022", productionMonth: "2", productionDay: "31" }, { year: "2022", productionMonth: "13" },
    { year: "2022", productionMonth: "2-15" }, { year: "2022", productionMonth: "2", productionDay: "0" }]) {
    assert.equal(editorAgeDisplay({ ...draft, customsCalculationDate: at }), null);
  }
  assert.equal(vehicleAgeDisplay("2022", "2027-02-29"), null);
  assert.equal(vehicleAgeDisplay("2022", "not a date"), null);
  assert.equal(vehicleAgeDisplay("20240229", "2027-01-01"), `Возраст на 01.01.2027 · ${young}`);
});

test("a 2027 age is available without granting a 2027 customs quote", () => {
  for (const vehicleCategory of ["M1", "N1"] as const) {
    const result = calculateRussiaCustomsForIndividual({
      vehicleCategory, grossVehicleWeightKg: 2300, productionDate: "2022-01",
      customsValueRub: 2_000_000, eurRateRub: 100, engineCc: 1500, powerHp: 120, fuel: "petrol",
      importedAt: new Date("2027-01-01"),
    });
    assert.equal(result.status, "needs_data");
    assert.ok(result.missing.includes(vehicleCategory === "M1" ? "tariff_year" : "n1_tariff_year"));
    assert.equal(result.totalCustomsRub, undefined);
    assert.equal(vehicleAgeDisplay("2022-01", "2027-01-01"), `Возраст на 01.01.2027 · ${middle} (по месяцу выпуска)`);
  }
});

test("existing price detail age notes are recognized with both historical spellings", () => {
  for (const note of ["from_3_to_5_years", "up to 3 years", "over_5_years"]) assert.equal(isAgeBandNote(note), true);
  for (const note of ["", undefined, "По документам", "ТН ВЭД 8704"]) assert.equal(isAgeBandNote(note), false);
});
