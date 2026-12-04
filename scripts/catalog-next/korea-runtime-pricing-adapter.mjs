import path from 'node:path';
import {pathToFileURL} from 'node:url';

/** Prepare with the exact runtime's unchanged calculation and city helpers.
 * Caller supplies the captured FX/editorial/encyclopedia and their async scopes. */
export async function createKoreaRuntimePricingAdapter({runtimeRoot,fxBatch,editorial,encyclopedia}) {
  if (!path.isAbsolute(runtimeRoot)) throw Error('korea_pricing_runtime_root');
  const prices = await import(pathToFileURL(path.join(runtimeRoot,'scripts/catalog-next/korea-pricing-worker-prices.mjs')).href);
  return async (inputs,{cities}) => {
    const results = new Array(inputs.length), admittedInputs = [];
    for (let index = 0; index < inputs.length; index++) {
      const admitted = prices.enrichAndAdmitKoreaOffer(inputs[index],{editorial,encyclopedia,pricingAsOf:fxBatch.receipt.pricingAsOf});
      if (admitted.reason) results[index] = {excluded:admitted.reason};
      else admittedInputs.push({index,offer:await prices.prepareKoreaCalculation(admitted.offer)});
    }
    if (admittedInputs.length) {
      const prepared = await prices.freezeKoreaPriceBatch(admittedInputs.map(row => row.offer),fxBatch);
      for (let index = 0; index < prepared.length; index++) {
        const {full,projection} = prepared[index];
        const cityPatches = Object.fromEntries(cities.map(city => [city.key,prices.preparedKoreaCityPatch(full,projection,city.city)]));
        results[admittedInputs[index].index] = {full,projection,cityPatches};
      }
    }
    return results;
  };
}
