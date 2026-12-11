import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {projectManagementKnowledge} from './runtime-management-context.mjs';

/** Prepare with the exact runtime's unchanged calculation and city helpers.
 * Caller supplies the captured FX/editorial/encyclopedia and their async scopes. */
export async function createEuropeRuntimePricingAdapter({runtimeRoot,fxBatch,editorial,encyclopedia,management}) {
  if (!path.isAbsolute(runtimeRoot)) throw Error('europe_pricing_runtime_root');
  const managementSnapshot=projectManagementKnowledge(management).body;
  const prices = await import(pathToFileURL(path.join(runtimeRoot,'scripts/catalog-next/europe-pricing-worker-prices.mjs')).href);
  return async (inputs,{cities}) => {
    const results = new Array(inputs.length), admittedInputs = [];
    for (let index = 0; index < inputs.length; index++) {
      const admitted = prices.enrichAndAdmitEuropeOffer(inputs[index],{editorial,encyclopedia,pricingAsOf:fxBatch.receipt.pricingAsOf});
      if (admitted.reason) results[index] = {excluded:admitted.reason};
      else admittedInputs.push({index,offer:await prices.prepareEuropeCalculation(admitted.offer,managementSnapshot)});
    }
    if (admittedInputs.length) {
      const prepared = await prices.freezeEuropePriceBatch(admittedInputs.map(row => row.offer),fxBatch);
      for (let index = 0; index < prepared.length; index++) {
        let {full,projection} = prepared[index];
        if (full.catalogPricingMode === 'seller') {
          if (full.totalRub !== null || projection.catalogPricingMode !== 'seller' || projection.totalRub !== null)
            throw Error('europe_pricing_seller_projection');
          // A completed calculation rejected by the public price gate still
          // becomes a seller offer. Keep the saved full/list display status
          // consistent without changing amounts, rates or its calculation.
          full = {...full,calculationStatus:'needs_data'};
          projection = {...projection,calculationStatus:'needs_data'};
        }
        const cityPatches = Object.fromEntries(cities.map(city => [city.key,prices.preparedEuropeCityPatch(full,projection,city.city)]));
        results[admittedInputs[index].index] = {full,projection,cityPatches};
      }
    }
    return results;
  };
}
