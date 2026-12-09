import {parseEngineCc} from './engine-input';
import {normalizeDeliveryCity} from './city-delivery';

// The same persisted input keys as savedCalculationDraft. A partial edit is
// neither a calculation nor evidence that an estimated measurement is certified.
const fields = ['year','productionMonth','productionDay','customsCalculationDate','fuel','engineCc','powerHp','powerKw',
  'hybridKind','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub','deliveryCity'] as const;
type Field = typeof fields[number];
const labels:Record<Field,string>={year:'Год',productionMonth:'Месяц выпуска',productionDay:'День выпуска',
  customsCalculationDate:'Дата расчёта',fuel:'Топливо',engineCc:'Объём двигателя, см³',powerHp:'Мощность, л.с.',
  powerKw:'Мощность, кВт',hybridKind:'Тип гибрида',power30MinKw:'30-минутная мощность, кВт',icePowerKw:'Мощность ДВС, кВт',
  vehicleCategory:'Категория автомобиля',grossVehicleWeightKg:'Разрешённая максимальная масса, кг',
  n1IceFuel:'Топливо коммерческого автомобиля',transportToBorderRub:'Доставка до границы, ₽',deliveryCity:'Город доставки'};
const invalidField=(key:Field)=>new Error(`Проверьте поле «${labels[key]}».`);

/** Validate supplied facts without requiring missing calculation inputs.
 * Empty values stay empty; no power, production date, category or quote is inferred.
 * The complete engine validator remains the separate authority for calculation. */
export function cleanPartialSavedDraft(input: unknown): Record<string,string> {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || ![Object.prototype,null].includes(Object.getPrototypeOf(input))) throw new Error('Проверьте характеристики автомобиля.');
  const source = input as Record<string,unknown>;
  const draft = Object.fromEntries(fields.map(key => {
    const value = Object.hasOwn(source,key) ? source[key] : undefined;
    if (value == null) return [key,''];
    if (typeof value !== 'string' && typeof value !== 'number') throw invalidField(key);
    const text = String(value).trim();
    if (text.length > 100 || /[\u0000-\u001f\u007f]/.test(text)) throw invalidField(key);
    return [key,text];
  })) as Record<Field,string>;
  const numeric = (key:Field,min:number,max:number,integer=false) => {
    if (!draft[key]) return;
    const value = Number(draft[key].replace(',','.'));
    if (!Number.isFinite(value) || value < min || value > max || integer && !Number.isInteger(value)) throw invalidField(key);
    draft[key] = String(value);
  };
  numeric('year',1990,new Date().getUTCFullYear()+1,true);
  numeric('productionMonth',1,12,true);
  numeric('productionDay',1,31,true);
  numeric('powerHp',1,2500);
  for (const key of ['powerKw','power30MinKw','icePowerKw'] as const) numeric(key,0.1,2000);
  if (draft.engineCc) {
    const parsed = parseEngineCc(draft.engineCc);
    if (parsed !== undefined) draft.engineCc = String(parsed);
    numeric('engineCc',300,10000,true);
  }
  numeric('grossVehicleWeightKg',1,3500,true);
  numeric('transportToBorderRub',0,10000000);
  const choice = (key:Field,values:readonly string[]) => {
    if (draft[key] && !values.includes(draft[key])) throw invalidField(key);
  };
  // Source offers use this explicit sentinel; the editor forwards it unchanged.
  // It is an unknown input, never a fuel choice or a guessed replacement.
  if (draft.fuel === 'unknown') draft.fuel = '';
  choice('fuel',['petrol','diesel','lpg','cng','electric','hybrid']);
  choice('hybridKind',['series_hybrid','other_hybrid']);
  choice('vehicleCategory',['M1','N1']);
  choice('n1IceFuel',['petrol','diesel']);

  if (draft.productionMonth && draft.productionDay) {
    const month = Number(draft.productionMonth),day = Number(draft.productionDay),year = Number(draft.year);
    const february = !draft.year || year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
    const lastDay = [31,february,31,30,31,30,31,31,30,31,30,31][month-1];
    if (day > lastDay) throw new Error('Укажите существующий день и месяц выпуска.');
  }
  if (draft.customsCalculationDate) {
    const date = draft.customsCalculationDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
      || new Date(date).toISOString().slice(0,10) !== date) throw new Error('Укажите существующую дату расчёта.');
  }
  draft.deliveryCity = normalizeDeliveryCity(draft.deliveryCity);
  return draft;
}
