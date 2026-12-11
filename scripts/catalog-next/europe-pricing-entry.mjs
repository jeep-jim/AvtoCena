import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {readSealedManagementContext} from './runtime-management-context.mjs';
import {createEuropeRuntimePricingAdapter} from './europe-runtime-pricing-adapter.mjs';
import {openEuropeSourceDisk} from './europe-source-disk.mjs';
import {openEuropeSavedSource} from './europe-intake.mjs';
import {buildEuropeGeneration} from './europe-generation.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (v,c) => { if (!v) throw Error('europe_pricing_entry_' + c); };
let config,phase = 'input';
const result = {version:1,kind:'europe-pricing-result-v1',market:'europe',completed:false,published:false};
try {
  need(process.argv.length === 3 && process.env.JSON_STORAGE_DRIVER === 'local','arguments');
  const input = await fs.readFile(process.argv[2]);
  need(hash(input) === process.env.EUROPE_PRICING_INPUT_SHA256,'input_hash');
  config = JSON.parse(input);
  need(config.version === 1 && process.cwd() === config.contextDirectory && path.isAbsolute(config.runtimeRoot)
    && /^[a-f0-9]{40}$/.test(config.runtimeSha) && /^gen_europe_[1-9]\d*_[1-9]\d*$/.test(config.generationId),'scope');
  const raw = await fs.readFile(path.join(config.contextDirectory,'RUNTIME_CONTEXT.json'));
  need(hash(raw) === config.contextReceiptSha256,'context_hash');
  const receipt = JSON.parse(raw);
  need(receipt.kind === 'europe-verified-pricing-context-v1' && receipt.market === 'europe'
    && receipt.runtimeSha === config.runtimeSha && receipt.effectiveInputsRechecked === true,'context');
  for (const file of receipt.files) {
    need(typeof file.file === 'string' && file.file.startsWith('data/') && !file.file.split('/').some(part => ['.','..',''].includes(part)),'context_path');
    const value = await fs.readFile(path.join(config.contextDirectory,file.file));
    need(value.length === file.bytes && hash(value) === file.sha256,'context_file');
  }
  const management = await readSealedManagementContext(config.contextDirectory,receipt);
  const runtimeImport = relative => import(pathToFileURL(path.join(config.runtimeRoot,relative)).href);
  phase = 'source';
  const local = await openEuropeSourceDisk({filename:config.sourceInput,expectedSha256:config.sourceInputSha256});
  const source = await openEuropeSavedSource({identity:local.identity,storage:local.storage,now:() => new Date().toISOString()});
  const semanticRuntime = await runtimeImport('scripts/catalog-next/europe-query-semantics.mjs');
  const semantics = await semanticRuntime.createSemanticSnapshotFromRuntime(config.runtimeRoot);
  // Older exact runtimes retain their original normalization. A newer verified
  // runtime supplies the pure title/directory resolver before knowledge/pricing.
  const resolveSourceIdentity=typeof semanticRuntime.createSourceTitleIdentityResolver==='function'
    ?semanticRuntime.createSourceTitleIdentityResolver(semantics.models):undefined;
  const delivery = await runtimeImport('apps/web/lib/catalog/city-delivery.ts');
  phase = 'capture_fx';
  const {captureCatalogFxBatch,withCatalogFxBatch} = await runtimeImport('apps/web/lib/catalog/rates.ts');
  const {withCatalogEditorialSnapshot,readCatalogEditorialFresh} = await runtimeImport('apps/web/lib/catalog/editorial.ts');
  const {readCalculationIndex} = await runtimeImport('apps/web/lib/encyclopedia/calculation-index.ts');
  const fxBatch = await captureCatalogFxBatch('europe',receipt.currencies);
  const editorial = await readCatalogEditorialFresh(), encyclopedia = readCalculationIndex();
  need(encyclopedia?.digest === receipt.encyclopedia.digest,'encyclopedia');
  let blockedRequests = 0;
  globalThis.fetch = async () => { blockedRequests++; throw Error('europe_pricing_unexpected_network'); };
  phase = 'prepare';
  const prepareOffers = await createEuropeRuntimePricingAdapter({runtimeRoot:config.runtimeRoot,fxBatch,editorial,encyclopedia,management});
  const prepared = await withCatalogFxBatch(fxBatch,() => withCatalogEditorialSnapshot(editorial,() =>
    buildEuropeGeneration({source,context:{receipt,receiptSha256:config.contextReceiptSha256},fxBatch,
      semanticModels:semantics.models,generationId:config.generationId,outputDirectory:config.outputDirectory,
      prepareOffers,createSemantics:semanticRuntime.createEuropeQuerySemantics,resolveSourceIdentity,
      deliveryTariff:{version:delivery.DELIVERY_TARIFF_VERSION,quote:city => delivery.quoteCityDelivery(city,'europe')},
      onProgress:value => process.stdout.write(JSON.stringify(value) + '\n')})));
  need(blockedRequests === 0,'network_after_capture');
  Object.assign(result,{completed:true,runtimeSha:config.runtimeSha,generationId:config.generationId,
    manifestSha256:prepared.manifestSha256,sourceObservedAt:source.sourceObservedAt,
    pricingAsOf:fxBatch.receipt.pricingAsOf,reconciliation:prepared.reconciliation,networkAfterFxCapture:0});
} catch (error) {
  result.phase = phase;
  result.errorCode = /^[a-z][a-z0-9_:-]{2,160}$/i.test(error?.message ?? '') ? error.message : 'europe_pricing_failed';
  process.exitCode = 1;
} finally {
  result.finishedAt = new Date().toISOString();
  if (config?.outputDirectory) {
    await fs.mkdir(config.outputDirectory,{recursive:true,mode:0o700});
    await fs.writeFile(path.join(config.outputDirectory,'PRICING_RESULT.json'),JSON.stringify(result),{mode:0o600});
  }
  process.stdout.write(JSON.stringify(result) + '\n');
}
