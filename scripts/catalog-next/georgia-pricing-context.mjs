import {m1Binding} from './m1-2027-pricing.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';

const exec = promisify(execFile), SHA = /^[a-f0-9]{64}$/, REV = /^[a-f0-9]{40}$/;
const RECEIPT = 'GEORGIA_PRICING_CONTEXT.json';
const BUNDLED_RECEIPT = 'GEORGIA_BUNDLED_KNOWLEDGE.json';
const systemPath = path.dirname(process.execPath) + ':/usr/local/bin:/usr/bin:/bin';
export const GEORGIA_PRICING_RUNTIME_PATHS = Object.freeze(['apps/web/lib', 'packages', 'scripts', 'data', 'package.json', 'package-lock.json',
  'tsconfig.json', 'apps/web/package.json', 'apps/web/tsconfig.json']);
const runtimePaths=GEORGIA_PRICING_RUNTIME_PATHS;
// Explicitly compare the imported calculation boundary with Git blobs as well
// as git diff: sparse checkouts can hide modified skip-worktree files from diff.
const runtimeInputs = ["apps/web/lib/data.ts", "apps/web/lib/bundled-data.ts", "apps/web/lib/business-settings.ts", "apps/web/lib/effective-market-settings.ts", "apps/web/lib/catalog/customs-pricing.ts", "apps/web/lib/catalog/knowledge-core.ts", "apps/web/lib/catalog/encyclopedia-identity-data.ts", "apps/web/lib/catalog/vehicle-knowledge.ts", "apps/web/lib/catalog/power-reference.ts", "apps/web/lib/catalog/power-knowledge.ts", "apps/web/lib/catalog/explicit-engine-displacement.ts", "apps/web/lib/catalog/modification-contract.ts", "apps/web/lib/catalog/modification-matching.ts", "apps/web/lib/catalog/rates.ts", "apps/web/lib/catalog/editorial.ts", "apps/web/lib/catalog/editorial-specifications.ts", "apps/web/lib/catalog/live-business-pricing.ts", "apps/web/lib/catalog/market-logistics.ts", "apps/web/lib/catalog/estimated-market-config.ts", "apps/web/lib/catalog/spec-normalization.ts", "apps/web/lib/catalog/powertrain-safety.ts", "apps/web/lib/catalog/combustion-power-consistency.ts", "apps/web/lib/encyclopedia/calculation-index.ts", "apps/web/lib/catalog/saved-calculation-previews.ts", "apps/web/lib/catalog/saved-offer-calculation.ts", "apps/web/lib/catalog/saved-calculation-input.ts", "apps/web/lib/catalog/seller-delivered-preview.ts", "apps/web/lib/catalog/management-knowledge.ts", "apps/web/lib/catalog/management-previews.ts", "apps/web/lib/catalog/customer-parameters.ts", "apps/web/lib/catalog/power30-precedent.ts", "apps/web/lib/catalog/card-city-delivery.ts", "apps/web/lib/catalog/city-delivery.ts", "apps/web/lib/catalog/safe-public-pricing.ts", "apps/web/lib/catalog/display-identity.ts", "apps/web/lib/catalog/calculated-price.ts", "apps/web/lib/catalog/saved-calculation-preview.ts", "apps/web/lib/catalog/customer-price-breakdown.ts", "apps/web/lib/catalog/customs-breakdown.ts", "apps/web/lib/catalog/pricing-replay-inputs.ts", "apps/web/lib/catalog/source-model-name.ts", "apps/web/lib/catalog/model-filter.ts", "apps/web/lib/catalog/catalog-color-index.ts", "apps/web/lib/catalog/catalog-sort.ts", "apps/web/lib/catalog/display-order.ts", "apps/web/lib/catalog/power-mix.ts", "packages/engine/src/calculation/calculateAvtocena.ts", "packages/engine/src/calculation/russiaCustomsV2.ts", "data/catalog/refresh-policy-v1.json", "data/catalog/power-reference/reported-power30-precedents.json", "data/catalog/research/public-quote-quarantine-20260916.json"];
const sha = value => createHash('sha256').update(value).digest('hex');
const jsonBytes = value => Buffer.from(JSON.stringify(value));
const need = (value, code) => { if (!value) throw Error('georgia_context_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ordered = value => Array.isArray(value) ? value.map(ordered) : object(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key,ordered(value[key])])) : value;
const exactKeys = (value, keys) => object(value) && same(Object.keys(value).sort(),[...keys].sort());
const bundledFilesystem = name => /^data\/catalog\/vehicle-knowledge\/[A-Za-z0-9_.-]+\.json$/.test(name) || /^data\/catalog\/(?:vehicle-encyclopedia-v2\/(?:manifest\.json|chunks\/(?:brands|models|variants)-\d{4,}\.json)|knowledge-core\/(?:manifest\.json|chunks\/(?:models|variants)-\d{4,}\.json))$/.test(name);
const bundledSeeds = ['data/catalog/power-reference/30-minute-power.json','data/catalog/power-knowledge/vehicles.json'];
const gitBlobSha = bytes => createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const fixed = new Set(['markets/markets.json', 'catalog-editorial/current.json', 'knowledge/encyclopedia/calculation-v1.json',
  'catalog/georgia/current.json','catalog/georgia/semantic-models.json','catalog/georgia/source-descriptor.json', 'offer-calculation-previews/current.json',
  'knowledge/management-vehicle-parameters/v1/current.json', 'fees/exchange-rates.json']);
const collections = ['catalog/power-reference/30-minute-power', 'catalog/power-knowledge/vehicles'];
const georgiaId=value=>typeof value==='string'&&/^[a-f0-9]{24}$/.test(value);
const sources=new Set(['autopapa_georgia_open','myauto_georgia_list']);
const sourceBound=(row,id=row?.id)=>object(row)&&row.market==='georgia'&&sources.has(row.sourceId)
  &&typeof row.sourceOfferId==='string'&&row.sourceOfferId.length>0&&georgiaId(id)&&sha(row.sourceId+':'+row.sourceOfferId).slice(0,24)===id;
const known = value => value !== null && value !== undefined && value !== '' && value !== 0 && value !== 'unknown';
const legacyDonor = fact => object(fact) && typeof fact.offerId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(fact.offerId)
  && !fact.offerId.startsWith('encyclopedia:') && /^[a-f0-9-]{36}$/i.test(fact.version ?? '')
  && fact.values?.vehicleCategory === 'N1' && !fact.calculationFieldsVersion
  && (!known(fact.values.grossVehicleWeightKg) || fact.values.fuel === 'hybrid' && !known(fact.values.n1IceFuel));

/** Paths are derived from stable identities, never accepted from a source row.
 * The collector selects relevant management model/year pairs using the accepted
 * runtime's managementModelKey before calling this helper. */
export function georgiaPricingLinkedInputs({offerIds, savedPreviewIndex, managementKnowledge, modelYears = []}) {
  need(Array.isArray(offerIds) && offerIds.every(georgiaId) && new Set(offerIds).size === offerIds.length, 'source_ids');
  need(savedPreviewIndex?.version === 1 && object(savedPreviewIndex.entries)
    && managementKnowledge?.version === 1 && object(managementKnowledge.models), 'manual_indexes');
  need(Array.isArray(modelYears) && modelYears.every(row => object(row) && typeof row.key === 'string'
    && Number.isInteger(row.year)), 'management_model_years');
  const wanted = new Set(modelYears.map(row => row.key + ':' + row.year));
  const saved = offerIds.filter(id => Object.hasOwn(savedPreviewIndex.entries, id))
    .map(id => ({file:'offer-calculations/' + sha(id) + '.json', offerId:id}));
  const scenarios = new Map();
  for (const [key, group] of Object.entries(managementKnowledge.models)) {
    need(object(group), 'management_group');
    for (const fact of Object.values(group)) if (legacyDonor(fact) && wanted.has(key + ':' + fact.year)) {
      need(fact.key === key, 'management_fact');
      const file = 'offer-calculation-scenarios/' + sha(fact.offerId) + '/' + fact.version + '.json';
      scenarios.set(file, {file, offerId:fact.offerId, version:fact.version});
    }
  }
  return [...saved, ...scenarios.values()].sort((a,b) => a.file.localeCompare(b.file));
}

function allowed(name) {
  return fixed.has(name) || /^catalog\/vehicle-knowledge\/[A-Za-z0-9_.-]+\.json$/.test(name) || /^catalog\/vehicle-encyclopedia-v2\/(?:manifest\.json|chunks\/(?:brands|models|variants)-\d+\.json)$/.test(name)
    || /^catalog\/knowledge-core\/(?:manifest\.json|chunks\/(?:models|variants)-\d+\.json)$/.test(name)
    || /^offer-calculations\/[a-f0-9]{64}\.json$/.test(name)
    || /^offer-calculation-scenarios\/[a-f0-9]{64}\/[a-f0-9-]{36}\.json$/i.test(name)
    || collections.some(base => name === base + '.json' || name === base + '-index.json'
      || new RegExp('^' + base + '-\\d{4}(?:-[a-f0-9-]{36})?\\.json$').test(name));
}
async function exactDirectory(directory) {
  need(path.isAbsolute(directory) && path.normalize(directory) === directory && await fs.realpath(directory) === directory, 'directory');
  const info = await fs.lstat(directory); need(info.isDirectory() && !info.isSymbolicLink(), 'directory');
}
async function readStable(filename) {
  const before = await fs.lstat(filename);
  need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1, 'file_type');
  const bytes = await fs.readFile(filename), after = await fs.lstat(filename);
  need(before.dev === after.dev && before.ino === after.ino && before.size === bytes.length && after.size === bytes.length
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs, 'file_changed');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes)); }
  catch { throw Error('georgia_context_json'); }
  return {bytes, value};
}

/** Shared canonical receipt for the exact Git knowledge inventory. Both seed
 * files remain bound even when captured REG collections take read precedence. */
export function checkedGeorgiaBundledKnowledge(value, {runtimeSha,runtimeTree} = {}) {
  need(exactKeys(value,['receipt','receiptSha256']) && SHA.test(value.receiptSha256 ?? ''), 'bundled_receipt');
  const receipt=value.receipt;
  need(exactKeys(receipt,['version','kind','runtimeSha','runtimeTree','files']) && receipt.version===1
    && receipt.kind==='georgia-bundled-knowledge-v1' && REV.test(receipt.runtimeSha ?? '') && REV.test(receipt.runtimeTree ?? '')
    && receipt.runtimeSha===runtimeSha && receipt.runtimeTree===runtimeTree
    && Array.isArray(receipt.files) && receipt.files.length>0, 'bundled_receipt');
  const names=receipt.files.map(row=>row?.path);
  need(names.every(name=>typeof name==='string' && (bundledFilesystem(name)||bundledSeeds.includes(name)))
    && new Set(names).size===names.length && same(names,[...names].sort())
    && ['data/catalog/vehicle-encyclopedia-v2/manifest.json','data/catalog/knowledge-core/manifest.json',...bundledSeeds]
      .every(name=>names.includes(name)), 'bundled_files');
  for(const row of receipt.files) need(exactKeys(row,['path','gitBlobSha1','bytes','sha256']) && REV.test(row.gitBlobSha1 ?? '')
    && SHA.test(row.sha256 ?? '') && Number.isSafeInteger(row.bytes) && row.bytes>0 && row.bytes<=64*1024**2, 'bundled_file');
  need(sha(jsonBytes(ordered(receipt)))===value.receiptSha256, 'bundled_digest');
  return value;
}

async function assertBundledKnowledge(directory, expectedSha256, runtimeSha, runtimeTree, inputs) {
  const file=path.join(directory,BUNDLED_RECEIPT);
  if(expectedSha256===undefined) {
    try {await fs.lstat(file);throw Error('georgia_context_bundled_binding_missing');}
    catch(error){if(error?.code==='ENOENT')return;throw error;}
  }
  need(SHA.test(expectedSha256 ?? ''),'bundled_digest');
  const {bytes,value}=await readStable(file);need(bytes.length<=2*1024**2,'bundled_receipt_size');
  const saved=checkedGeorgiaBundledKnowledge(value,{runtimeSha,runtimeTree});
  need(saved.receiptSha256===expectedSha256,'bundled_digest');
  const filesystem=saved.receipt.files.filter(row=>bundledFilesystem(row.path));
  const captured=inputs.files.filter(row=>bundledFilesystem('data/'+row.file));
  need(same(captured.map(row=>'data/'+row.file),filesystem.map(row=>row.path)), 'bundled_files');
  const data=new Map(captured.map(row=>['data/'+row.file,row]));
  for(const row of saved.receipt.files) {
    const evidence=path.join(directory,'evidence/bundled',sha(row.path.slice(5))+'.bin');
    const raw=await readStable(evidence);
    need(raw.bytes.length===row.bytes && sha(raw.bytes)===row.sha256 && gitBlobSha(raw.bytes)===row.gitBlobSha1,'bundled_evidence_changed');
    if(bundledFilesystem(row.path))need(data.get(row.path)?.sha256===row.sha256 && data.get(row.path)?.bytes===row.bytes,'bundled_data_changed');
  }
}
async function inventory(dataRoot) {
  await exactDirectory(dataRoot);
  const files = [], values = new Map();
  async function walk(directory, prefix = '') {
    const names = await fs.readdir(directory); names.sort();
    for (const name of names) {
      need(name !== '.' && name !== '..' && !name.includes('\\'), 'file_path');
      const relative = prefix + name, filename = path.join(directory, name), info = await fs.lstat(filename);
      need(!info.isSymbolicLink(), 'file_type');
      if (info.isDirectory()) await walk(filename, relative + '/');
      else {
        need(allowed(relative), 'file_scope');
        const {bytes, value} = await readStable(filename);
        files.push({file:relative, bytes:bytes.length, sha256:sha(bytes)}); values.set(relative, value);
      }
    }
  }
  await walk(dataRoot);
  return {files:files.sort((a,b) => a.file < b.file ? -1 : 1), values};
}
function valueAt(values, name) { need(values.has(name), 'required_input'); return values.get(name); }
function countChunks(values, prefix, names, schemaVersion, entityType) {
  const selected = [...values.keys()].filter(name => name.startsWith(prefix) && names.test(name.slice(prefix.length))).sort();
  need(selected.length > 0, 'knowledge_chunks');
  let count = 0;
  for (const name of selected) {
    const value = values.get(name);
    need(value?.schemaVersion === schemaVersion && value.entityType === entityType && Array.isArray(value.records), 'knowledge_chunk');
    count += value.records.length;
  }
  return count;
}
function collection(values, base) {
  const indexName = base + '-index.json', index = values.get(indexName), directory = path.posix.dirname(base);
  if (!values.has(indexName)) {
    need(Array.isArray(valueAt(values, base + '.json')), 'reference_collection');
    return {count:values.get(base + '.json').length, absent:[indexName]};
  }
  need(index?.version === 1 && index.collection === path.posix.basename(base) && natural(index.total)
    && Number.isSafeInteger(index.maxRecordsPerChunk) && index.maxRecordsPerChunk > 0 && Array.isArray(index.chunks), 'reference_index');
  let count = 0; const seen = new Set();
  for (const item of index.chunks) {
    need(object(item) && typeof item.file === 'string' && path.posix.basename(item.file) === item.file
      && !item.file.includes('\\') && natural(item.count) && !seen.has(item.file), 'reference_chunk_path');
    const name = directory + '/' + item.file;
    need(allowed(name) && (name === base + '.json' || name.startsWith(base + '-')), 'reference_chunk_path');
    const rows = valueAt(values, name); need(Array.isArray(rows) && rows.length === item.count, 'reference_chunk_count');
    seen.add(item.file); count += rows.length;
  }
  need(count === index.total, 'reference_total');
  return {count, absent:values.has(base + '.json') ? [] : [base + '.json']};
}
function bundledCollection(values,base){
  const indexName=base+'-index.json',index=values.get(indexName),baseName=base+'.json';
  if(!values.has(indexName)){
    const rows=valueAt(values,baseName);need(Array.isArray(rows),'bundled_collection');
    return {count:rows.length,absent:[indexName]};
  }
  need(index?.version===1&&natural(index.total)&&Array.isArray(index.chunks),'bundled_collection_index');
  let count=0;const names=new Set();
  for(const chunk of index.chunks){
    need(object(chunk)&&typeof chunk.file==='string'&&/^[A-Za-z0-9_.-]+\.json$/.test(chunk.file)
      &&!chunk.file.includes('..')&&!names.has(chunk.file)&&natural(chunk.count),'bundled_collection_chunk');
    names.add(chunk.file);const rows=valueAt(values,'catalog/vehicle-knowledge/'+chunk.file);
    need(Array.isArray(rows)&&rows.length===chunk.count,'bundled_collection_count');count+=rows.length;
  }
  need(count===index.total,'bundled_collection_total');
  return {count,absent:values.has(baseName)?[]:[baseName]};
}

/** Inspect an already materialized, private local snapshot. No supplier or
 * object-storage client exists here. Missing knowledge cannot silently become
 * an empty fallback; an intentionally empty captured collection is explicit. */
export async function inspectGeorgiaPricingInputs(directory) {
  await exactDirectory(directory);
  const {files, values} = await inventory(path.join(directory, 'data'));
  for (const name of fixed) valueAt(values, name);
  const markets = values.get('markets/markets.json'), editorial = values.get('catalog-editorial/current.json');
  need(Array.isArray(markets) && markets.length === 1 && markets[0]?.id === 'georgia'
    && Array.isArray(markets[0].versions) && markets[0].versions.every(object), 'market_scope');
  need(object(editorial) && typeof editorial.revision === 'string' && object(editorial.entries)
    && Object.entries(editorial.entries).every(([id,row]) => object(row) && row.id === id && georgiaId(id)
      && sourceBound(row,id)), 'editorial_scope');
  const source = values.get('catalog/georgia/current.json');
  need(source?.version === 1 && iso(source.updatedAt) && natural(source.sourceCount)
    && Array.isArray(source.items) && source.items.length === source.sourceCount, 'source_snapshot');
  const ids = new Set();
  for (const row of source.items) {
    need(sourceBound(row)
      && row.offerType === 'fixed' && !ids.has(row.id), 'source_identity');
    ids.add(row.id);
  }
  const previews = values.get('offer-calculation-previews/current.json');
  need(previews?.version === 1 && object(previews.entries), 'preview_index');
  for (const [id, entry] of Object.entries(previews.entries)) {
    need(ids.has(id) && sourceBound(entry,id), 'preview_scope');
    const record = valueAt(values, 'offer-calculations/' + sha(id) + '.json');
    need(record?.offerId === id && object(record.draft) && /^[a-f0-9-]{36}$/i.test(record.version ?? '')
      && record.identity === sha(jsonBytes([id,'georgia',entry.sourceId,entry.sourceOfferId])), 'saved_record_binding');
  }
  const management = values.get('knowledge/management-vehicle-parameters/v1/current.json');
  need(management?.version === 1 && typeof management.revision === 'string' && object(management.models)
    && Object.values(management.models).every(object), 'management_index');
  const permittedSaved = new Set(Object.keys(previews.entries).map(id => 'offer-calculations/' + sha(id) + '.json'));
  const permittedScenarios = new Map(Object.values(management.models).flatMap(Object.values).filter(legacyDonor)
    .map(fact => ['offer-calculation-scenarios/' + sha(fact.offerId) + '/' + fact.version + '.json', fact]));
  for (const [name, value] of values) {
    if (name.startsWith('offer-calculations/')) need(permittedSaved.has(name), 'saved_record_scope');
    if (name.startsWith('offer-calculation-scenarios/')) {
      const fact = permittedScenarios.get(name);
      need(fact && (value === null || value?.offerId === fact.offerId && value.version === fact.version && object(value.draft)), 'scenario_binding');
    }
  }
  const index = values.get('knowledge/encyclopedia/calculation-v1.json');
  need(index?.version === 1 && object(index.models) && SHA.test(index.digest ?? '') && sha(jsonBytes(index.models)) === index.digest, 'encyclopedia_digest');
  const root = 'catalog/vehicle-encyclopedia-v2/', manifest = valueAt(values, root + 'manifest.json');
  need(manifest?.schemaVersion === 2 && manifest.workspace === 'vehicle-encyclopedia-v2', 'identity_manifest');
  const brands = countChunks(values, root + 'chunks/', /^brands-\d+\.json$/, 2, 'brand');
  const models = countChunks(values, root + 'chunks/', /^models-\d+\.json$/, 2, 'model');
  const variants = countChunks(values, root + 'chunks/', /^variants-\d+\.json$/, 2, 'variant');
  need(manifest.collections?.brand?.records === brands && manifest.collections?.model?.records === models
    && manifest.collections?.variant?.records === variants, 'identity_counts');
  const core = valueAt(values, 'catalog/knowledge-core/manifest.json');
  need(core?.schemaVersion === 1 && core.status === 'ready' && object(core.runtimeContract) && core.runtimeContract.power30Min !== undefined, 'core_manifest');
  const compiledModels = countChunks(values, 'catalog/knowledge-core/chunks/', /^models-\d+\.json$/, 1, 'compiled_model');
  const compiledVariants = countChunks(values, 'catalog/knowledge-core/chunks/', /^variants-\d+\.json$/, 1, 'compiled_variant');
  need(core.counts?.compiledCanonicalModels === compiledModels && core.counts?.compiledSourceVariants === compiledVariants, 'core_counts');
  const certified = collection(values, collections[0]), powerKnowledge = collection(values, collections[1]);
  const legacyModels=bundledCollection(values,'catalog/vehicle-knowledge/models');
  const legacyVariants=bundledCollection(values,'catalog/vehicle-knowledge/variants');
  const bridgeVariants=bundledCollection(values,'catalog/vehicle-knowledge/v2-bridge-variants');
  need(Array.isArray(valueAt(values,'catalog/vehicle-knowledge/v2-bridge-models.json')),'bundled_bridge_models');
  const semanticModels=valueAt(values,'catalog/georgia/semantic-models.json');
  need(Array.isArray(semanticModels)&&semanticModels.every(row=>object(row)&&typeof row.make==='string'
    &&typeof row.model==='string'&&Array.isArray(row.aliases)&&Array.isArray(row.makeAliases)),'semantic_models');
  const descriptor=valueAt(values,'catalog/georgia/source-descriptor.json');
  if(isGeorgiaProviderPreservingSource(descriptor)){
    georgiaProviderPreservingDescriptor(descriptor);
    need(descriptor.sourceCount===source.items.length&&descriptor.sourceObservedAt===source.updatedAt,'source_descriptor');
  }else need(descriptor?.version===1&&descriptor.kind==='georgia-generation-source-v1'&&descriptor.market==='georgia'
    &&descriptor.sourceCount===source.items.length&&descriptor.sourceObservedAt===source.updatedAt
    &&SHA.test(descriptor.sourceCollectionSha??'')&&descriptor.captureComplete===true
    &&typeof descriptor.marketCoverageComplete==='boolean','source_descriptor');
  return {files, absentPaths:[...certified.absent, ...powerKnowledge.absent,...legacyModels.absent,...legacyVariants.absent,...bridgeVariants.absent].sort(), inputsSha256:sha(jsonBytes(files)),
    encyclopediaDigest:index.digest, sourceOffersSha256:sha(jsonBytes(source.items)), sourceSnapshotSha256:sha(jsonBytes(source)),
    semanticModelsSha256:sha(jsonBytes(semanticModels)),sourceDescriptorSha256:sha(jsonBytes(descriptor)),
    sourceUpdatedAt:source.updatedAt,
    counts:{brands, models, variants, compiledModels, compiledVariants,
      legacyModels:legacyModels.count,legacyVariants:legacyVariants.count,bridgeVariants:bridgeVariants.count,semanticModels:semanticModels.length,
      certifiedPowerReferences:certified.count, powerKnowledge:powerKnowledge.count, sourceOffers:source.items.length,
      savedCalculations:Object.keys(previews.entries).length, managementModels:Object.keys(management.models).length,
      savedDonorScenarios:[...values.keys()].filter(name => name.startsWith('offer-calculation-scenarios/')).length}};
}

function checkFx(batch, sourceObservedAt) {
  const r = batch?.receipt;
  need(object(r) && batch.receiptSha256 === sha(jsonBytes(r)) && SHA.test(batch.receiptSha256)
    && r.version === 1 && r.market === 'georgia' && /^[a-f0-9-]{36}$/.test(r.runId ?? '')
    && iso(r.pricingAsOf) && iso(r.observedAt) && r.observedAt >= r.pricingAsOf
    && iso(sourceObservedAt) && sourceObservedAt <= r.pricingAsOf && object(r.rates)
    && ['EUR','USD','RUB'].every(code => Object.hasOwn(r.rates, code)), 'fx_binding');
  for (const [code, rate] of Object.entries(r.rates)) need(/^[A-Z]{3}$/.test(code) && rate?.currency === code
    && ['cbr','cbr_live'].includes(rate.rateSource) && /^\d{4}-\d{2}-\d{2}$/.test(rate.rateDate ?? '')
    && Number.isFinite(Date.parse(rate.rateDate))
    && [rate.cbrRate, rate.nominal, rate.effectiveRate].every(n => typeof n === 'number' && Number.isFinite(n) && n > 0)
    && rate.effectiveRate === rate.cbrRate / rate.nominal && (code !== 'RUB' || rate.effectiveRate === 1), 'fx_rate');
}

/** The accepted Georgia worker imports this exact receipt as a CatalogFxBatch.
 * The equivalent stored file is sealed as well for unchanged rate readers.
 * No rate is downloaded, guessed, or substituted while preparing prices. */
export function georgiaPricingStoredRates(fxBatch) {
  checkFx(fxBatch,fxBatch?.receipt?.pricingAsOf);
  return {updatedAt:fxBatch.receipt.observedAt,...structuredClone(fxBatch.receipt.rates)};
}

async function assertStoredRates(directory,fxBatch) {
  const {value} = await readStable(path.join(directory,'data/fees/exchange-rates.json'));
  need(same(value,georgiaPricingStoredRates(fxBatch)), 'stored_rate_binding');
}
async function checkedRuntime(runtimeRoot, expectedSha, expectedTree) {
  await exactDirectory(runtimeRoot); need(REV.test(expectedSha ?? '') && REV.test(expectedTree ?? ''), 'runtime_binding');
  const git = async args => {
    try { return (await exec('/usr/bin/git', ['--no-optional-locks', ...args], {cwd:runtimeRoot,
      env:{PATH:systemPath, GIT_TERMINAL_PROMPT:'0'}, timeout:60000, maxBuffer:32*1024**2})).stdout; }
    catch { throw Error('georgia_context_runtime_source'); }
  };
  need((await git(['rev-parse','HEAD'])).trim() === expectedSha && (await git(['rev-parse','HEAD^{tree}'])).trim() === expectedTree, 'runtime_binding');
  await git(['diff','--quiet','--no-ext-diff','HEAD','--', ...runtimePaths]);
  need((await git(['ls-files','--others','--exclude-standard','--', ...runtimePaths])).trim() === '', 'runtime_untracked');
  const inputs = [];
  for (const file of runtimeInputs) {
    const original = Buffer.from(await git(['show',expectedSha + ':' + file]));
    const filename = path.join(runtimeRoot,file), info = await fs.lstat(filename);
    need(info.isFile() && !info.isSymbolicLink() && await fs.realpath(filename) === filename, 'runtime_file');
    const actual = await fs.readFile(filename);
    need(actual.equals(original), 'runtime_file_changed');
    inputs.push({file,bytes:actual.length,sha256:sha(actual)});
  }
  return inputs;
}

/** The capture/normalization controller verifies this same clean exact runtime
 * before importing its pure identity functions in a separate read-only child. */
export async function inspectGeorgiaPricingRuntime({runtimeRoot,runtimeSha,runtimeTree}) {
  return checkedRuntime(runtimeRoot,runtimeSha,runtimeTree);
}

/** Seal, without changing any captured input. Caller supplies the saved source
 * observation and an already captured official Georgia FX receipt. All source
 * years are retained; the generation ledger applies the 2015 admission rule. */
export async function sealGeorgiaPricingContext({directory, runtimeRoot, runtimeSha, runtimeTree, applyM1, sourceObservedAt, fxBatch,
  verifiedNormalizedSnapshot, sourceCollectionSha, sourceDescriptor, semanticModels, georgiaBundledKnowledgeReceiptSha256}) {
  need(directory !== runtimeRoot && !directory.startsWith(runtimeRoot + path.sep), 'workspace_scope');
  checkFx(fxBatch, sourceObservedAt);
  await assertStoredRates(directory,fxBatch);
  const importedFiles = await checkedRuntime(runtimeRoot, runtimeSha, runtimeTree);
  const first = await inspectGeorgiaPricingInputs(directory), second = await inspectGeorgiaPricingInputs(directory);
  need(same(first, second), 'inputs_changed');
  await assertBundledKnowledge(directory,georgiaBundledKnowledgeReceiptSha256,runtimeSha,runtimeTree,first);
  need(first.sourceUpdatedAt === sourceObservedAt, 'source_time');
  need(SHA.test(sourceCollectionSha ?? '') && verifiedNormalizedSnapshot?.version === 1
    && verifiedNormalizedSnapshot.updatedAt === sourceObservedAt
    && sha(jsonBytes(verifiedNormalizedSnapshot)) === first.sourceSnapshotSha256, 'derived_source_binding');
  need(sourceDescriptor?.sourceCollectionSha===sourceCollectionSha&&sha(jsonBytes(sourceDescriptor))===first.sourceDescriptorSha256
    &&Array.isArray(semanticModels)&&sha(jsonBytes(semanticModels))===first.semanticModelsSha256,'derived_context_binding');
  const receipt = {...(applyM1?{m1:m1Binding(runtimeSha)}:{}),version:1, kind:'georgia-pricing-context-v1', market:'georgia', pricingMarket:'georgia', runtimeSha, runtimeTree,
    sourceObservedAt, pricingAsOf:fxBatch.receipt.pricingAsOf, fxBatch:structuredClone(fxBatch),
    ratesMode:'accepted-catalog-fx-batch-v1',
    sourceBinding:{kind:'normalized-from-georgia-saved-source-v1',sourceCollectionSha,
      sourceSnapshotSha256:first.sourceSnapshotSha256,sourceDescriptorSha256:first.sourceDescriptorSha256},
    calculationPath:'georgia-active-price-saved-seller-management-preview', knowledgePath:'encyclopedia+saved-calculations+management-knowledge',
    runtimeInputs:importedFiles, ...first,
    ...(georgiaBundledKnowledgeReceiptSha256===undefined?{}:{georgiaBundledKnowledgeReceiptSha256})};
  const bytes = jsonBytes(receipt);
  await fs.writeFile(path.join(directory, RECEIPT), bytes, {flag:'wx', mode:0o600});
  return {receipt, receiptSha256:sha(bytes)};
}

export async function openGeorgiaPricingContext({directory, runtimeRoot, expectedReceiptSha256}) {
  await exactDirectory(directory); need(SHA.test(expectedReceiptSha256 ?? ''), 'receipt_digest');
  const {bytes, value:receipt} = await readStable(path.join(directory, RECEIPT));
  need(sha(bytes) === expectedReceiptSha256 && receipt?.version === 1 && receipt.kind === 'georgia-pricing-context-v1'
    && receipt.market === 'georgia' && receipt.pricingMarket === 'georgia' && receipt.calculationPath === 'georgia-active-price-saved-seller-management-preview'
    && receipt.knowledgePath === 'encyclopedia+saved-calculations+management-knowledge', 'receipt_binding');
  checkFx(receipt.fxBatch, receipt.sourceObservedAt);
  need(receipt.ratesMode === 'accepted-catalog-fx-batch-v1', 'rates_mode');
  await assertStoredRates(directory,receipt.fxBatch);
  need(receipt.pricingAsOf === receipt.fxBatch.receipt.pricingAsOf, 'fx_binding');
  need(receipt.sourceUpdatedAt === receipt.sourceObservedAt, 'source_time');
  need(receipt.sourceBinding?.kind === 'normalized-from-georgia-saved-source-v1'
    && SHA.test(receipt.sourceBinding.sourceCollectionSha ?? '')
    && receipt.sourceBinding.sourceSnapshotSha256 === receipt.sourceSnapshotSha256
    && receipt.sourceBinding.sourceDescriptorSha256 === receipt.sourceDescriptorSha256, 'derived_source_binding');
  need(same(await checkedRuntime(runtimeRoot, receipt.runtimeSha, receipt.runtimeTree), receipt.runtimeInputs), 'runtime_inputs');
  const inputs = await inspectGeorgiaPricingInputs(directory);
  for (const key of Object.keys(inputs)) need(same(inputs[key], receipt[key]), 'inputs_changed');
  await assertBundledKnowledge(directory,receipt.georgiaBundledKnowledgeReceiptSha256,receipt.runtimeSha,receipt.runtimeTree,inputs);
  return {receipt, receiptSha256:expectedReceiptSha256};
}

/** One caller-sized batch in a fresh process. No inherited credentials, CWD or
 * data caches; no global inventory limit. The future generation worker can use
 * the same context once for its stream. This boundary does not capture data. */
export async function runGeorgiaPricingContextBatch({directory, runtimeRoot, expectedReceiptSha256, offers, timeoutMs = 120000}) {
  need(Array.isArray(offers) && Number.isSafeInteger(timeoutMs) && timeoutMs > 0, 'batch_arguments');
  const {receipt} = await openGeorgiaPricingContext({directory, runtimeRoot, expectedReceiptSha256});
  need(offers.length > 0 || receipt.counts.sourceOffers === 0, 'empty_batch_scope');
  const loader = createRequire(path.join(runtimeRoot, 'package.json')).resolve('tsx');
  const worker = fileURLToPath(new URL('./georgia-pricing-worker.mjs', import.meta.url));
  const input = jsonBytes({version:1, directory, runtimeRoot, expectedReceiptSha256, offers});
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', pathToFileURL(loader).href, worker], {cwd:directory,
      env:{PATH:systemPath, JSON_STORAGE_DRIVER:'local', CATALOG_LIVE_RATE_DISABLED:'1', NODE_ENV:'production', TZ:'UTC'},
      stdio:['pipe','pipe','pipe']});
    const chunks = []; let timedOut = false, killTimer;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM');
      killTimer = setTimeout(() => child.kill('SIGKILL'), 1000); killTimer.unref(); }, timeoutMs);
    child.stdout.on('data', chunk => chunks.push(chunk)); child.stderr.resume();
    child.on('error', () => { clearTimeout(timer); clearTimeout(killTimer); reject(Error('georgia_context_worker_start')); });
    child.stdin.on('error', () => {}); child.stdin.end(input);
    child.on('close', code => {
      clearTimeout(timer); clearTimeout(killTimer);
      if (timedOut) return reject(Error('georgia_context_worker_timeout'));
      let output; try { output = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return reject(Error('georgia_context_worker_protocol')); }
      if (code !== 0 || output?.completed !== true) {
        const safe = /^georgia_context_[a-z_]{1,64}$/.test(output?.errorCode ?? '') ? output.errorCode : 'georgia_context_worker_failed';
        return reject(Error(safe));
      }
      resolve(output);
    });
  });
  await openGeorgiaPricingContext({directory, runtimeRoot, expectedReceiptSha256});
  return checkedGeorgiaPricingBatchResult(result,{receipt,expectedReceiptSha256,offers});
}

export function checkedGeorgiaPricingBatchResult(result,{receipt,expectedReceiptSha256,offers}){
  need(result?.completed === true && result.kind === 'georgia-pricing-batch-v1' && result.market === 'georgia' && result.pricingMarket === 'georgia'
    && result.ratesMode === receipt.ratesMode && result.contextReceiptSha256 === expectedReceiptSha256
    && result.runtimeSha === receipt.runtimeSha && result.sourceObservedAt === receipt.sourceObservedAt && result.pricingAsOf === receipt.pricingAsOf
    && result.sourceCollectionSha === receipt.sourceBinding.sourceCollectionSha
    && result.networkAttempts === 0 && result.storageWrites === 0 && result.unsealedReads === 0
    && Array.isArray(result.offers) && same(result.offers.map(row => row.id),offers.map(row => row.id))
    && Array.isArray(result.dispositions) && same(result.dispositions.map(row => row.id),offers.map(row => row.id))
    && object(result.cityPrices) && same(Object.keys(result.cityPrices).sort(),offers.map(row => row.id).sort())
    && object(result.calculations) && Object.keys(result.calculations).every(id => offers.some(row => row.id === id)), 'worker_result');
  return result;
}
