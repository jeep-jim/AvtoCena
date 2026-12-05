import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {openEuropePricingContext} from './europe-pricing-context.mjs';

const need = (value, code) => { if (!value) throw Error('europe_context_' + code); };
const sha = value => createHash('sha256').update(value).digest('hex');
let networkAttempts = 0, storageWrites = 0, unsealedReads = 0, phase = 'input';
globalThis.fetch = async () => { networkAttempts++; throw Error('europe_context_network_forbidden'); };
const result = {version:1, kind:'europe-pricing-batch-v1', market:'europe', completed:false};
try {
  need(process.argv.length === 2 && process.env.JSON_STORAGE_DRIVER === 'local' && !process.env.AVTOCENA_RELEASE_SHA, 'worker_scope');
  const chunks = []; for await (const chunk of process.stdin) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  need(input?.version === 1 && process.cwd() === input.directory && Array.isArray(input.offers) && input.offers.length > 0, 'worker_input');
  phase = 'open';
  const {receipt} = await openEuropePricingContext(input), load = name => import(pathToFileURL(path.join(input.runtimeRoot, name)).href);
  phase = 'data';
  const data = await load('apps/web/lib/data.ts');
  need(data.getDataRoot() === path.join(input.directory, 'data'), 'data_root');
  const storage = data.getJsonStorage(), readable = new Set([...receipt.files.map(row => row.file), ...receipt.absentPaths]);
  need(storage.driver === 'local', 'storage_driver');
  for (const method of ['writeJson','putBinary','deleteJson','deleteBinary']) if (typeof storage[method] === 'function')
    storage[method] = async () => { storageWrites++; throw Error('europe_context_write_forbidden'); };
  const read = storage.readJsonWithMeta.bind(storage);
  storage.readJsonWithMeta = async (name, ...args) => {
    if (!readable.has(name)) { unsealedReads++; throw Error('europe_context_read_scope'); }
    return read(name, ...args);
  };
  phase = 'rates'; const rates = await load('apps/web/lib/catalog/rates.ts');
  phase = 'editorial'; const editorialRuntime = await load('apps/web/lib/catalog/editorial.ts');
  phase = 'customs'; const customs = await load('apps/web/lib/catalog/customs-pricing.ts');
  const {withoutDeliveredPrice} = await load('apps/web/lib/catalog/modification-contract.ts');
  phase = 'business'; const business = await load('apps/web/lib/catalog/live-business-pricing.ts');
  phase = 'encyclopedia';
  const encyclopedia = await load('apps/web/lib/encyclopedia/calculation-index.ts');
  need(encyclopedia.readCalculationIndex()?.digest === receipt.encyclopediaDigest, 'encyclopedia_digest');
  const editorial = JSON.parse(await fs.readFile(path.join(input.directory, 'data/catalog-editorial/current.json'), 'utf8'));
  phase = 'fx'; const batch = rates.importCatalogFxBatch(receipt.fxBatch, receipt.fxBatch.receiptSha256);
  phase = 'offers';
  const ids = new Set();
  for (const offer of input.offers) {
    need(offer?.market === 'europe' && offer.sourceId === 'mobile_de_open' && typeof offer.sourceOfferId === 'string'
      && offer.sourceOfferId.length > 0 && offer.id === sha('mobile_de_open:' + offer.sourceOfferId).slice(0,24)
      && !ids.has(offer.id), 'offer_scope');
    ids.add(offer.id);
  }
  phase = 'calculate'; const enrichment = {knowledgeCoreRows:0, certifiedPowerRows:0, powerKnowledgeRows:0};
  const offers = await rates.withCatalogFxBatch(batch, () => editorialRuntime.withCatalogEditorialSnapshot(editorial, async () => {
    const calculated = [];
    for (const original of input.offers) {
      const edited = editorialRuntime.applyCatalogEditorial(original, editorial);
      // Use the existing Europe importer entry point. Its own knowledge-core,
      // certified-reference and power-knowledge stages remain fully intact.
      const fresh = {...withoutDeliveredPrice(edited), catalogPricingMode:undefined, sellerPriceRub:undefined,
        savedCalculationPreview:undefined, deliveredCalculationPreview:undefined, japanDeliveredPreview:undefined};
      const prepared = await customs.calculateOfferWithRussiaCustoms(fresh);
      need(prepared.id === original.id && prepared.market === 'europe' && prepared.updatedAt === original.updatedAt, 'calculation_identity');
      if (prepared.operational?.knowledgeCore?.variantId) enrichment.knowledgeCoreRows++;
      if (prepared.operational?.raw?.certifiedPowerReference) enrichment.certifiedPowerRows++;
      if (prepared.operational?.raw?.powerKnowledgeReference) enrichment.powerKnowledgeRows++;
      calculated.push(prepared);
    }
    return business.applyActiveBusinessPriceBatch(calculated, {readOnly:true, retainFullSnapshot:true});
  }));
  need(networkAttempts === 0 && storageWrites === 0 && unsealedReads === 0, 'unexpected_io');
  await openEuropePricingContext(input);
  Object.assign(result, {completed:true, contextReceiptSha256:input.expectedReceiptSha256, runtimeSha:receipt.runtimeSha,
    sourceObservedAt:receipt.sourceObservedAt, pricingAsOf:receipt.pricingAsOf,
    calculationPath:receipt.calculationPath, networkAttempts, storageWrites, unsealedReads, enrichment, offers});
} catch (error) {
  result.errorCode = /^europe_context_[a-z_]{1,64}$/.test(error?.message ?? '') ? error.message : 'europe_context_worker_' + phase;
  Object.assign(result, {networkAttempts, storageWrites, unsealedReads}); process.exitCode = 1;
}
process.stdout.write(JSON.stringify(result));
