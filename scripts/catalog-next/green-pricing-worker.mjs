import {stageM1} from './m1-2027-pricing.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {openGreenPricingContext, greenPricingLinkedInputs} from './green-pricing-context.mjs';

const need = (value, code) => { if (!value) throw Error('green_context_' + code); };
const sha = value => createHash('sha256').update(value).digest('hex');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
let networkAttempts = 0, storageWrites = 0, unsealedReads = 0, phase = 'input';
globalThis.fetch = async () => { networkAttempts++; throw Error('green_context_network_forbidden'); };
const result = {version:1, kind:'green-pricing-batch-v1', market:'green', pricingMarket:'japan', completed:false};

/** The accepted ATB helper and preview cache keys use the ambient clock. A
 * fresh worker fixes that clock as well as the runtime's official FX scope. */
function freezeClock(at) {
  const NativeDate = globalThis.Date, instant = NativeDate.parse(at);
  globalThis.Date = class PricingDate extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [instant])); }
    static now() { return instant; }
  };
}

function clearDerivedPrices(input) {
  return {...input, totalRub:null, previousTotalRub:null, priceDeltaRub:null, priceChangedAt:undefined,
    publicVisibleRub:undefined, publicSpecificationVerified:false, calculationSnapshot:undefined,
    sellerPriceRub:undefined, catalogPricingMode:'seller', calculationStatus:'needs_data', deliveryCity:undefined,
    savedCalculationPreview:undefined, deliveredCalculationPreview:undefined, japanDeliveredPreview:undefined};
}

function calculationPatch(base, delivered) {
  const patch = {};
  for (const [key,value] of Object.entries(delivered)) if (key !== 'breakdown' && !same(value,base[key])) patch[key] = value;
  if (!same(base.breakdown,delivered.breakdown)) {
    const old = new Map(base.breakdown.map(row => [row.id,row]));
    need(old.size === base.breakdown.length && new Set(delivered.breakdown.map(row => row.id)).size === delivered.breakdown.length,
      'city_ledger_identity');
    patch.breakdownPatch = {replace:delivered.breakdown.filter(row => !same(old.get(row.id),row)),
      order:delivered.breakdown.map(row => row.id)};
  }
  return patch;
}

try {
  need(process.argv.length === 2 && process.env.JSON_STORAGE_DRIVER === 'local' && !process.env.AVTOCENA_RELEASE_SHA, 'worker_scope');
  const chunks = []; for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  need(input?.version === 1 && process.cwd() === input.directory && Array.isArray(input.offers), 'worker_input');
  phase = 'open';
  const {receipt} = await openGreenPricingContext(input);
  need(input.offers.length > 0 || receipt.counts.sourceOffers === 0, 'empty_batch_scope');
  const calculator = receipt.m1 ? stageM1(input.runtimeRoot,receipt.runtimeSha,path.dirname(path.dirname(input.directory))) : null;
  if(calculator) need(JSON.stringify(calculator.proof)===JSON.stringify(receipt.m1),'calculator_binding');
  const load = name => import(pathToFileURL(path.join(calculator?.target ?? input.runtimeRoot,name)).href);
  freezeClock(receipt.pricingAsOf);
  phase = 'data';
  const data = await load('apps/web/lib/data.ts');
  need(data.getDataRoot() === path.join(input.directory,'data'), 'data_root');
  const storage = data.getJsonStorage(), readable = new Set([...receipt.files.map(row => row.file), ...receipt.absentPaths]);
  need(storage.driver === 'local', 'storage_driver');
  for (const method of ['writeJson','putBinary','deleteJson','deleteBinary']) if (typeof storage[method] === 'function')
    storage[method] = async () => { storageWrites++; throw Error('green_context_write_forbidden'); };
  const read = storage.readJsonWithMeta.bind(storage);
  storage.readJsonWithMeta = async (name,...args) => {
    if (!readable.has(name)) { unsealedReads++; throw Error('green_context_read_scope'); }
    return read(name,...args);
  };
  const captured = async name => JSON.parse(await fs.readFile(path.join(input.directory,'data',name),'utf8'));
  const source = await captured('catalog/green-corner/current.json');
  const sourceById = new Map(source.items.map(row => [row.id,row])), ids = new Set();
  for (const offer of input.offers) {
    need(offer?.market === 'japan' && offer.sourceId === 'akebono_green_japan_open' && offer.offerType === 'fixed'
      && typeof offer.sourceOfferId === 'string' && /^\d+$/.test(offer.sourceOfferId)
      && offer.id === 'green-' + offer.sourceOfferId && !ids.has(offer.id), 'offer_scope');
    need(same(offer,sourceById.get(offer.id)), 'offer_source_binding');
    ids.add(offer.id);
  }
  phase = 'runtime';
  const rates = await load('apps/web/lib/catalog/rates.ts');
  const editorialRuntime = await load('apps/web/lib/catalog/editorial.ts');
  const business = await load('apps/web/lib/catalog/live-business-pricing.ts');
  const display = await load('apps/web/lib/catalog/display-identity.ts');
  const customs = await load('apps/web/lib/catalog/customs-pricing.ts');
  const previewParameters = await load('apps/web/lib/catalog/japan-preview-parameters.ts');
  const customerParameters = await load('apps/web/lib/catalog/customer-parameters.ts');
  const savedRuntime = await load('apps/web/lib/catalog/saved-offer-calculation.ts');
  const savedPreviews = await load('apps/web/lib/catalog/saved-calculation-previews.ts');
  const savedOverlay = await load('apps/web/lib/catalog/saved-calculation-preview.ts');
  const management = await load('apps/web/lib/catalog/management-knowledge.ts');
  const precedent = await load('apps/web/lib/catalog/power30-precedent.ts');
  const restrictions = await load('apps/web/lib/catalog/japan-export-restriction.ts');
  const city = await load('apps/web/lib/catalog/city-delivery.ts');
  const cardCity = await load('apps/web/lib/catalog/card-city-delivery.ts');
  const visiblePrice = await load('apps/web/lib/catalog/calculated-price.ts');
  const greenSearch = await load('apps/web/lib/catalog/green-corner-search.ts');
  const encyclopedia = await load('apps/web/lib/encyclopedia/calculation-index.ts');
  need(encyclopedia.readCalculationIndex()?.digest === receipt.encyclopediaDigest, 'encyclopedia_digest');
  const editorial = await captured('catalog-editorial/current.json');
  const previewIndex = await captured('offer-calculation-previews/current.json');
  const managementIndex = await captured('knowledge/management-vehicle-parameters/v1/current.json');
  const offers = [], dispositions = [], calculations = {}, cityPrices = {};
  const enrichment = {savedScenarioRows:0, managementScenarioRows:0, japanPreviewRows:0, unpricedRows:0};

  function assertOfficial(rate) {
    if (!rate) return;
    const expected = receipt.fxBatch.receipt.rates[rate.currency];
    need(expected && ['currency','cbrRate','nominal','effectiveRate','rateDate'].every(key => rate[key] === expected[key])
      && (rate.rateSource === expected.rateSource || rate.rateSource === 'cbr' && expected.rateSource === 'cbr_live'), 'unsealed_rate');
  }
  function assertPayment(rate, offer) {
    if (!rate) return;
    if (rate.rateSource !== 'atb_akebono') return assertOfficial(rate);
    const quote = offer.greenCornerInvoice?.paymentQuote;
    need(quote && rate.currency === 'JPY' && rate.cbrRate === quote.sell && rate.nominal === quote.nominal
      && rate.effectiveRate === quote.sell / quote.nominal && rate.rateDate === quote.fetchedAt
      && rate.sourcePrice === offer.sourcePrice && Math.abs(Date.now() - Date.parse(quote.fetchedAt)) <= 4 * 86400000,
      'unsealed_payment_rate');
  }
  function assertCalculation(calculation, offer) {
    // The accepted ATB conversion preserves kopecks and the accepted engine
    // sums that value without rounding the whole calculation to rubles.
    need(positive(calculation?.totalRub) && calculation.totalRub <= Number.MAX_SAFE_INTEGER, 'calculation_total');
    need(Array.isArray(calculation.breakdown) && calculation.breakdown.every(row =>
      typeof row?.amountRub === 'number' && Number.isFinite(row.amountRub)), 'calculation_breakdown');
    need(calculation.breakdown.reduce((sum,row) => sum + row.amountRub,0) === calculation.totalRub, 'calculation_balance');
    need(calculation.customs?.status === 'ready', 'calculation_customs');
    assertPayment(calculation.currencyRate,offer);
  }
  async function calculate(offer,parameters) {
    const priced = await customs.calculateOfferWithCustomerParametersDetailed(offer,parameters);
    if (priced.ok) assertCalculation(priced.calculation,offer);
    return priced;
  }

  phase = 'calculate';
  for (const currency of Object.keys(receipt.fxBatch.receipt.rates)) assertOfficial(await rates.convertToRub(1,currency));
  await editorialRuntime.withCatalogEditorialSnapshot(editorial, async () => {
    // Same order as readGreenCornerPage/currentGreenCornerPrices: source-bound
    // editorial and identity, existing seller/business pricing, then identity.
    const fresh = await display.applyEncyclopediaDisplayIdentityBatch(input.offers.map(row =>
      editorialRuntime.applyCatalogEditorial(clearDerivedPrices(row),editorial)));
    need(fresh.every(row => !positive(row.sourcePrice) || Object.hasOwn(receipt.fxBatch.receipt.rates,row.sourceCurrency)), 'offer_currency_scope');
    const rated = await business.applyActiveBusinessPriceBatch(fresh,{readOnly:true});
    const identified = await display.applyEncyclopediaDisplayIdentityBatch(rated);
    const modelYears = [...fresh,...identified,...input.offers].filter(row => Number.isInteger(row.year))
      .map(row => ({key:management.managementModelKey(row.make,row.model),year:row.year}));
    const linked = greenPricingLinkedInputs({offerIds:input.offers.map(row => row.id),savedPreviewIndex:previewIndex,
      managementKnowledge:managementIndex,modelYears});
    for (const dependency of linked) need(readable.has(dependency.file), 'linked_input_missing');

    for (let index = 0; index < identified.length; index++) {
      const original = input.offers[index];
      let offer = identified[index], selected = null, selectedParameters = null, selectedOffer = offer, selectedPath = null, missing = [];
      assertPayment(offer.calculationSnapshot?.currencyRate,offer);
      // The saved record is replayed with the accepted managementSavedDraft and
      // current rates. Its immutable historical result is never a price input.
      if (Object.hasOwn(previewIndex.entries,offer.id)) {
        const record = await savedRuntime.getSavedOfferCalculation(offer,undefined,managementIndex);
        const entry = record && savedPreviews.savedPreviewEntry(record,offer);
        if (entry) {
          offer = {...offer,savedCalculationPreview:entry.preview};
          selected = record.calculation;
          selectedParameters = customerParameters.validateCustomerParameters(record.draft);
          selectedPath = 'saved_scenario'; enrichment.savedScenarioRows++;
          assertCalculation(selected,offer);
        }
      }
      if (!selected) {
        let parameters;
        try { parameters = previewParameters.japanPreviewParameters(offer); }
        catch { missing = ['validated_japan_preview_parameters']; }
        if (parameters) {
          const quote = await calculate(offer,parameters);
          if (quote.ok) {
            selected = quote.calculation; selectedParameters = parameters; selectedPath = 'japan_preview';
            offer = {...offer,japanDeliveredPreview:{totalRub:selected.totalRub,currencyRate:selected.currencyRate,
              deliveryPricingBasis:selected.deliveryPricingBasis,engineCc:parameters.engineCc,estimated:true,
              japanExportRestriction:restrictions.assessJapanExportRestriction(offer)}};
          } else missing = quote.missing;
        }
      }
      // Existing management preview precedence is after the ordinary Japanese
      // preview, and never replaces a matching saved scenario.
      [offer] = await management.attachManagementKnowledge([offer]);
      const learned = offer.operational?.managementKnowledge;
      if (learned && !offer.savedCalculationPreview) {
        const [detail] = await management.attachManagementKnowledge([
          editorialRuntime.applyCatalogEditorial(clearDerivedPrices(original),editorial)]);
        let parameters;
        try {
          parameters = {...customerParameters.validateCustomerParameters(precedent.offerPrecedentParameterDraft(detail)),
            ...Object.fromEntries(Object.entries(detail.operational?.managementKnowledge?.parameters || {})
              .filter(([key]) => ['drive','bodyType','transmission'].includes(key)))};
        } catch { missing = ['validated_management_parameters']; }
        const quote = parameters ? await calculate(detail,parameters) : null;
        if (quote?.ok) {
          const c = quote.calculation;
          offer = {...offer,savedCalculationPreview:{version:'management:' + learned.revision,managementLearned:true,
            totalRub:c.totalRub,parameters,deliveryCity:'',currencyRate:c.currencyRate,deliveryPricingBasis:c.deliveryPricingBasis,
            utilizationPowerKw:c.customs?.utilizationPowerKw,power30Precedent:c.power30Precedent}};
          selected = c; selectedParameters = parameters; selectedOffer = detail; selectedPath = 'management_scenario';
          enrichment.managementScenarioRows++;
        } else {
          offer = management.invalidateManagementPrice(offer);
          if (learned.correctedFields?.length) { selected = null; selectedParameters = null; selectedPath = null; }
          if (quote && !quote.ok) missing = quote.missing;
        }
      }
      if (selectedPath === 'japan_preview') enrichment.japanPreviewRows++;
      if (!selected) enrichment.unpricedRows++;
      need(offer.id === original.id && offer.sourceOfferId === original.sourceOfferId && offer.market === 'japan'
        && offer.sourceId === original.sourceId && offer.updatedAt === original.updatedAt, 'calculation_identity');
      const publicCard = savedOverlay.offerWithSavedPreview(offer);
      const prices = {baseRub:visiblePrice.calculatedCatalogPrice(publicCard) || null, values:{}, quoteStatuses:{},
        legacyBudgetValues:{}, patches:{}};
      if (selected) {
        need(prices.baseRub === selected.totalRub, 'selected_price');
        calculations[offer.id] = {path:selectedPath,parameters:selectedParameters,calculation:selected};
      }
      for (const destination of [...city.DELIVERY_CITIES,'__unquoted__']) {
        const next = cardCity.priceCardForCity(publicCard,destination);
        const rub = visiblePrice.calculatedCatalogPrice(next.offer) || null;
        prices.values[destination] = rub; prices.quoteStatuses[destination] = next.quote.status;
        prices.legacyBudgetValues[destination] = greenSearch.greenCornerBudgetPrice(offer,destination) || null;
        if (selected) {
          const delivered = await calculate(selectedOffer,{...selectedParameters,deliveryCity:destination});
          need(delivered.ok && delivered.calculation.totalRub === rub, 'city_parity');
          prices.patches[destination] = calculationPatch(selected,delivered.calculation);
        }
      }
      cityPrices[offer.id] = prices;
      const hidden = editorialRuntime.editorialHidden(offer,editorial);
      const state = selected ? 'priced' : positive(offer.sellerPriceRub) ? 'seller_only' : 'unpriced';
      dispositions.push({id:offer.id,sourceOfferId:offer.sourceOfferId,state,admitted:!hidden && offer.status === 'active',
        reason:hidden ? 'editorial_hidden' : offer.status !== 'active' ? 'source_inactive' : selected ? selectedPath : 'needs_data',
        missing:selected ? [] : [...new Set(missing.length ? missing : ['complete_calculation_inputs'])]});
      offers.push(offer);
    }
  });
  need(networkAttempts === 0 && storageWrites === 0 && unsealedReads === 0, 'unexpected_io');
  phase = 'reopen'; await openGreenPricingContext(input);
  Object.assign(result,{completed:true,contextReceiptSha256:input.expectedReceiptSha256,runtimeSha:receipt.runtimeSha,
    sourceCollectionSha:receipt.sourceBinding.sourceCollectionSha,sourceObservedAt:receipt.sourceObservedAt,pricingAsOf:receipt.pricingAsOf,
    calculationPath:receipt.calculationPath,ratesMode:receipt.ratesMode,networkAttempts,storageWrites,unsealedReads,enrichment,
    deliveryTariffVersion:city.DELIVERY_TARIFF_VERSION,deliveryCities:[...city.DELIVERY_CITIES],offers,dispositions,calculations,cityPrices});
} catch (error) {
  result.errorCode = /^green_context_[a-z_]{1,64}$/.test(error?.message ?? '') ? error.message : 'green_context_worker_' + phase;
  Object.assign(result,{networkAttempts,storageWrites,unsealedReads}); process.exitCode = 1;
}
process.stdout.write(JSON.stringify(result));
