import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createReadStream, statSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';
import {colorKey} from '../../apps/web/lib/catalog/catalog-color-index.ts';
import {catalogBodyType} from '../../apps/web/lib/catalog/pickup-body.ts';
import {auctionGradeLabel} from '../../apps/web/lib/catalog/japan-export-restriction.ts';
import {matchesCatalogModel} from '../../apps/web/lib/catalog/model-filter.ts';
import {restoreSourceModelName} from '../../apps/web/lib/catalog/source-model-name.ts';
import {vehicleKnowledgeCompact} from '../../apps/web/lib/catalog/vehicle-knowledge.ts';
import {normalizeDeliveryCity} from '../../apps/web/lib/catalog/city-delivery.ts';
import {normalizedCatalogSort} from '../../apps/web/lib/catalog/catalog-sort.ts';
import {catalogDisplayGroup,catalogDisplayPrice} from '../../apps/web/lib/catalog/display-order.ts';
import {catalogPowerBand} from '../../apps/web/lib/catalog/power-mix.ts';



const SHA = /^[a-f0-9]{64}$/;
const ID = /^[a-f0-9]{24}$/;
const SOURCES = new Set(['autopapa_georgia_open','myauto_georgia_list']);
const need = (value, reason) => assert(value, 'georgia_query_' + reason);
const hash = value => createHash('sha256').update(value).digest('hex');
const jsonHash = value => hash(JSON.stringify(value));
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
const nonnegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.length <= 4096 && !/[\x00-\x1f]/.test(value);
const dimensions = ['make', 'color', 'fuel', 'bodyType', 'transmission', 'drive', 'auctionGrade'];
const columns = {make: 'make_key', color: 'color_key', fuel: 'fuel_key', bodyType: 'body_key',
  transmission: 'transmission_key', drive: 'drive_key', auctionGrade: 'grade_key'};
const bindingFields = ['sourceCollectionSha','contextReceiptSha256','pricingReceiptSha256','filterSemanticsSha256'];
const PRICE_SEMANTICS = 'georgia-saved-card-city-price-v1';
const LAYOUT = 'filter-columns-with-separate-payloads-v3';
const HYDRATE_SQL = 'SELECT projection_json,locator_json FROM card_payloads WHERE id=?';

const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const lower = value => clean(value).toLocaleLowerCase('ru-RU');
const split = (value, separator = '|') => [...new Set(String(value ?? '').split(separator).map(clean).filter(Boolean))];
const deepFreeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); } return value; };
export const georgiaModelTerm = (make, model) => JSON.stringify([lower(make), lower(model)]);
export const GEORGIA_UNQUOTED_CITY = '__unquoted__';

/** The accepted runtime's pure projection filter keys. No data reader is called. */
export function buildGeorgiaRowKeys(input) {
  const row = restoreSourceModelName(input);
  const positive = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const kw = positive(row.utilizationPowerKw);
  const electric = ['electric', 'series_hybrid', 'other_hybrid'].includes(lower(row.powertrainKind)) || /electric|hybrid|phev|hev|bev|электро|гибрид/.test(lower(row.fuel));
  return {make: lower(row.make), color: colorKey(row.color), fuel: String(row.fuel ?? '').toLowerCase(),
    bodyType: lower(catalogBodyType(row)), transmission: String(row.transmission ?? '').trim().toLocaleLowerCase('ru-RU'),
    drive: String(row.drive ?? '').trim().toLocaleLowerCase('ru-RU'), auctionGrade: auctionGradeLabel(row.auctionGrade) || '',
    filterPowerHp: kw ? kw * 1.35962 : electric ? null : positive(row.powerHp),
    modelTerms: [georgiaModelTerm(row.make, row.model)]};
}

// Same ranking and exact-match preference as resolveVehicleModelQuery and
// storage.projectionModelKeys, evaluated on a captured normalized directory.
function modelCandidates(models, query, makes) {
  const requested = vehicleKnowledgeCompact(query);
  if (!requested) return [];
  const matches = (makes.length ? makes : [undefined]).flatMap(make => {
    const makeRequested = vehicleKnowledgeCompact(make);
    return models.map(model => {
      if (makeRequested && ![model.make, ...model.makeAliases].map(vehicleKnowledgeCompact).includes(makeRequested)) return null;
      let score = 0;
      for (const value of [model.model, ...model.aliases]) {
        const compact = vehicleKnowledgeCompact(value); if (!compact) continue;
        if (compact === requested) score = Math.max(score, 100);
        else if (compact.startsWith(requested)) score = Math.max(score, 80 - Math.min(20, compact.length - requested.length));
        else if (compact.includes(requested)) score = Math.max(score, 60 - Math.min(20, compact.indexOf(requested)));
      }
      return score ? {model, score: score + Math.max(0, 11 - Number(model.popularityDecile || 10))} : null;
    }).filter(Boolean).sort((a, b) => b.score - a.score || a.model.make.localeCompare(b.model.make, 'ru') || a.model.model.localeCompare(b.model.model, 'ru')).slice(0, 100).map(row => row.model);
  });
  const exact = matches.filter(model => [model.model, ...model.aliases].some(name => vehicleKnowledgeCompact(name) === requested));
  const selected = exact.length ? exact : matches;
  return selected.length ? selected.flatMap(model => [model.model, ...model.aliases].map(name => ({make: lower(model.make), model: name}))) : makes.map(make => ({make: lower(make), model: query}));
}

function semanticsApi(receipt) {
  const modelCache = new Map();
  return Object.freeze({receipt, receiptSha256: jsonHash(receipt), cityKeys: receipt.cities.map(row => row.key), cities: receipt.cities, buildGeorgiaRowKeys,
    compileRequest(params = {}) {
      need(!params.market || ['georgia', 'any'].includes(params.market), 'market');
      const out = {};
      const makes = split(params.make, ',');
      if (makes.length) out.makeKeys = makes.map(lower);
      if (params.model) {
        const cacheKey = JSON.stringify([makes, params.model]);
        let terms = modelCache.get(cacheKey);
        if (!terms) {
          const queries = split(params.model), candidates = queries.flatMap(query => modelCandidates(receipt.models, query, makes));
          terms = receipt.modelPairs.filter(pair => (!makes.length || makes.some(make => lower(make) === lower(pair.make))) &&
            (matchesCatalogModel(pair.model, params.model, pair.make) || candidates.some(candidate => candidate.make === lower(pair.make) && matchesCatalogModel(pair.model, candidate.model, pair.make))))
            .map(pair => georgiaModelTerm(pair.make, pair.model));
          if (modelCache.size >= 256) modelCache.delete(modelCache.keys().next().value);
          modelCache.set(cacheKey, terms);
        }
        out.modelTerms = terms;
      }
      if (params.color) out.colorKeys = split(params.color).map(colorKey);
      if (params.fuel) out.fuelKeys = split(params.fuel).flatMap(value => value === 'electrified' ? ['electric', 'hybrid'] : [value.toLowerCase()]);
      for (const field of ['bodyType', 'transmission', 'drive']) if (params[field]) out[field + 'Keys'] = split(params[field]).map(value => value.toLocaleLowerCase('ru-RU'));
      if (params.auctionGrade) out.auctionGradeKeys = split(params.auctionGrade).map(auctionGradeLabel).filter(Boolean);
      for (const field of ['hasPrice', 'budgetFrom', 'budgetTo', 'yearFrom', 'yearTo', 'mileageFrom', 'mileageTo', 'engineFrom', 'engineTo', 'powerFrom', 'powerTo', 'auctionDateFrom', 'auctionDateTo', 'page', 'pageSize'])
        if (params[field] !== undefined && params[field] !== '') out[field] = params[field];
      if(params.clampPage!==undefined)out.clampPage=Boolean(params.clampPage);
      if (params.city) {
        const normalized = normalizeDeliveryCity(params.city).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
        out.cityKey = receipt.cities.find(row => row.city.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е') === normalized)?.key ?? GEORGIA_UNQUOTED_CITY;
      }
      out.sort = normalizedCatalogSort(params.sort) || 'updatedAt';
      return out;
    },
  });
}

/** models must come from the exact runtime's normalized bundled directory;
 * modelPairs are distinct identities of the frozen projected generation. */
export function createGeorgiaQuerySemantics({models, modelPairs, pricingAsOf,deliveryCities,deliveryTariffVersion,deliveryQuoteStatuses}) {
  need(Array.isArray(models) && Array.isArray(modelPairs) && Number.isFinite(Date.parse(pricingAsOf))
    && Array.isArray(deliveryCities) && deliveryCities.length>0 && deliveryCities.every(text)
    && new Set(deliveryCities).size===deliveryCities.length && typeof deliveryTariffVersion==='string'
    && deliveryTariffVersion.length>0 && deliveryCities.every(city=>['estimated','needs_quote'].includes(deliveryQuoteStatuses?.[city])), 'input');
  const receipt = {version: 1, kind: 'georgia-query-semantics-v1', market:'georgia',minimumYear:2015,
    defaultOrder:'runtime-display-price-power-freshness-id-v1',priceSemantics:PRICE_SEMANTICS,pricingAsOf,deliveryTariffVersion,
    models: models.map(model => {
      need(model && clean(model.make) && clean(model.model) && Array.isArray(model.aliases ?? []) && Array.isArray(model.makeAliases ?? []), 'model');
      return {make: clean(model.make), model: clean(model.model), aliases: [...(model.aliases || [])], makeAliases: [...(model.makeAliases || [])], popularityDecile: model.popularityDecile ?? null};
    }),
    modelPairs: [...new Map(modelPairs.map(pair => { const restored = restoreSourceModelName(pair); return [georgiaModelTerm(restored.make, restored.model), {make: clean(restored.make), model: clean(restored.model)}]; })).values()],
    cities: [...deliveryCities.map(city=>({key:city,city,status:deliveryQuoteStatuses[city]})),
      {key:GEORGIA_UNQUOTED_CITY,city:'',status:'needs_quote'}],
  };
  // Preserve the accepted Georgia tariff's explicitly unquoted named cities.
  // Preparation records needs_quote; it must not invent a delivery amount.
  need(receipt.cities.every(row => ['estimated','needs_quote'].includes(row.status)), 'directory');
  return semanticsApi(deepFreeze(receipt));
}

export function openGeorgiaQuerySemantics(receipt, expectedSha256) {
  need(/^[a-f0-9]{64}$/.test(expectedSha256 ?? '') && jsonHash(receipt) === expectedSha256 && receipt?.version === 1 && receipt.kind === 'georgia-query-semantics-v1' && receipt.market==='georgia' && receipt.minimumYear===2015
    && receipt.defaultOrder==='runtime-display-price-power-freshness-id-v1' && receipt.priceSemantics===PRICE_SEMANTICS, 'receipt');
  need(Array.isArray(receipt.models) && Array.isArray(receipt.modelPairs) && Array.isArray(receipt.cities)
    && receipt.cities.every(row => typeof row?.key === 'string' && row.key.length > 0 && typeof row.city === 'string'
      && ['estimated','needs_quote'].includes(row.status))
    && new Set(receipt.cities.map(row => row.key)).size === receipt.cities.length
    && receipt.cities.some(row => row.key === GEORGIA_UNQUOTED_CITY && row.city === '' && row.status === 'needs_quote'), 'receipt_shape');
  return semanticsApi(deepFreeze(structuredClone(receipt)));
}


function validateBinding(binding) {
  need(binding?.version === 1 && binding.market === 'georgia' && binding.minimumYear === 2015 &&
    /^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(binding.generationId ?? '') && bindingFields.every(name => SHA.test(binding[name] ?? '')) &&
    /^[a-f0-9]{40}$/.test(binding.pricingRuntimeSha ?? '') && Number.isFinite(Date.parse(binding.sourceObservedAt)) &&
    Number.isFinite(Date.parse(binding.pricingAsOf)), 'binding');
}

async function fileHash(filename) {
  const stat = await fs.lstat(filename);
  need(stat.isFile() && !stat.isSymbolicLink(), 'file_type');
  const digest = createHash('sha256'); let bytes = 0;
  for await (const chunk of createReadStream(filename)) { digest.update(chunk); bytes += chunk.length; }
  const after = await fs.lstat(filename);
  need(bytes === stat.size && after.ino === stat.ino && after.dev === stat.dev && after.size === stat.size &&
    after.mtimeMs === stat.mtimeMs, 'file_changed');
  return {bytes, sha256: digest.digest('hex'), ino: stat.ino, dev: stat.dev, mtimeMs: stat.mtimeMs};
}

function price(value) {
  need(value && (value.totalRub === null || typeof value.totalRub === 'number' && Number.isFinite(value.totalRub) && value.totalRub > 0 && value.totalRub <= Number.MAX_SAFE_INTEGER) &&
    (value.totalRub === null ? value.ledgerSha256 === null : SHA.test(value.ledgerSha256 ?? '')), 'frozen_price');
  return value.totalRub;
}

/** rows supplies already frozen projections and semantic keys from the exact
 * runtime/encyclopedia context. No alias, quote, power or price is guessed here.
 * canonicalOrdinal is the accepted preliminary comparator order. Default
 * source balancing runs after each query's filters and before pagination.
 * This function only creates a NEW local file; no storage/network API exists. */
export async function buildGeorgiaQueryIndex({filename, binding, rows, expectedRows, cityKeys = [], assertAuthority = () => {}}) {
  validateBinding(binding);
  need(path.isAbsolute(filename) && integer(expectedRows) && Array.isArray(cityKeys) &&
    cityKeys.every(value => text(value) && value.length > 0) && new Set(cityKeys).size === cityKeys.length, 'configuration');
  await assertAuthority();
  const reservation = await fs.open(filename, 'wx', 0o600); await reservation.close();
  const db = new DatabaseSync(filename, {allowExtension: false});
  let count = 0, closed = false;
  const rowsHash = createHash('sha256').update('georgia-query-index-rows-v1\n');
  const priceHash = createHash('sha256').update('georgia-query-index-prices-v1\n');
  try {
    db.exec(`PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; PRAGMA temp_store=FILE;
      CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE cards(id TEXT PRIMARY KEY, canonical_ordinal INTEGER NOT NULL UNIQUE,
        make_key TEXT NOT NULL,color_key TEXT NOT NULL,fuel_key TEXT NOT NULL,body_key TEXT NOT NULL,
        transmission_key TEXT NOT NULL,drive_key TEXT NOT NULL,grade_key TEXT NOT NULL,
        year REAL,mileage_filter REAL,mileage_sort REAL,engine_cc REAL,filter_power_hp REAL,
        auction_time REAL,auction_date TEXT,filter_rub INTEGER,seller_price_rub REAL,
        source_group TEXT NOT NULL,display_calculated INTEGER NOT NULL,display_group INTEGER NOT NULL,
        display_expensive_price REAL NOT NULL,display_low_power INTEGER NOT NULL);
      CREATE TABLE card_payloads(id TEXT PRIMARY KEY,projection_json TEXT NOT NULL,
        locator_json TEXT NOT NULL,price_ledger_sha256 TEXT) WITHOUT ROWID;
      CREATE TABLE facet_labels(id TEXT PRIMARY KEY,make TEXT NOT NULL,model TEXT NOT NULL,
        color TEXT NOT NULL,fuel TEXT NOT NULL,bodyType TEXT NOT NULL,transmission TEXT NOT NULL,drive TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE model_terms(term TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(term,id));
      CREATE TABLE city_prices(city TEXT NOT NULL,id TEXT NOT NULL,filter_rub INTEGER,
        ledger_sha256 TEXT,PRIMARY KEY(city,id));
      BEGIN;`);
    const put = db.prepare('INSERT INTO cards VALUES(' + Array.from({length: 23}, () => '?').join(',') + ')');
    const payloads = db.prepare('INSERT INTO card_payloads VALUES(?,?,?,?)');
    const labels = db.prepare('INSERT INTO facet_labels VALUES(?,?,?,?,?,?,?,?)');
    const model = db.prepare('INSERT INTO model_terms VALUES(?,?)');
    const city = db.prepare('INSERT INTO city_prices VALUES(?,?,?,?)');
    for await (const row of rows) {
      const projection = row?.projection, keys = row?.keys;
      need(projection?.market === 'georgia' && SOURCES.has(projection.sourceId) && typeof projection.sourceOfferId === 'string' &&
        ID.test(projection.id ?? '') && hash(projection.sourceId+':'+projection.sourceOfferId).slice(0,24) === projection.id &&
        Number.isInteger(projection.year) && projection.year >= 2015 && row.canonicalOrdinal === count &&
        keys && dimensions.every(name => text(keys[name])) && Array.isArray(keys.modelTerms) &&
        keys.modelTerms.every(value => text(value) && value.length > 0) && new Set(keys.modelTerms).size === keys.modelTerms.length &&
        (keys.filterPowerHp === null || typeof keys.filterPowerHp === 'number' && Number.isFinite(keys.filterPowerHp) && keys.filterPowerHp > 0),
      'row_identity');
      need(row.detailLocator && typeof row.detailLocator === 'object' && !Array.isArray(row.detailLocator), 'detail_locator');
      const rub = price(row.frozenPrice);
      need(positive(calculatedCatalogPrice(projection)) === rub, 'projection_price_disagrees');
      // A displayed numeric total is not necessarily an automatic delivered
      // quote. Reuse the exact runtime's pure rule ONCE at offline preparation:
      // seller-only and unresolved modification rows do not match budgets.
      const filterRub = positive(calculatedCatalogPrice(projection));
      need(filterRub === null || filterRub === rub, 'frozen_filter_price_disagrees');
      const cities = row.cityPrices ?? {};
      need(Object.keys(cities).sort().join('\n') === [...cityKeys].sort().join('\n'), 'city_price_coverage');
      const payload = JSON.stringify(projection), locator = JSON.stringify(row.detailLocator);
      need(Buffer.byteLength(payload) <= 1024 * 1024 && Buffer.byteLength(locator) <= 8192, 'single_record_size');
      const group=catalogDisplayGroup(projection);
      put.run(projection.id, count, keys.make, keys.color, keys.fuel, keys.bodyType, keys.transmission, keys.drive, keys.auctionGrade,
        positive(projection.year), positive(projection.mileageKm), nonnegative(projection.mileageKm), positive(projection.engineCc), keys.filterPowerHp,
        positive(Date.parse(projection.auctionDate ?? '')), typeof projection.auctionDate === 'string' ? projection.auctionDate : null,
        filterRub, positive(projection.sellerPriceRub),projection.sourceId,Number(filterRub!==null),group,
        group===2?catalogDisplayPrice(projection):0,group===2?0:Number(catalogPowerBand(projection)==='low'));
      payloads.run(projection.id, payload, locator, row.frozenPrice.ledgerSha256);
      labels.run(projection.id, ...['make', 'model', 'color', 'fuel', 'bodyType', 'transmission', 'drive'].map(key => String(projection[key] ?? '').replace(/\s+/g, ' ').trim()));
      for (const term of keys.modelTerms) model.run(term, projection.id);
      for (const key of cityKeys) {
        const cityRub = price(cities[key]);
        need(filterRub === null || cityRub !== null, 'city_filter_price_missing');
        city.run(key, projection.id, filterRub === null ? null : cityRub, cities[key].ledgerSha256);
      }
      rowsHash.update(JSON.stringify([projection.id, count, jsonHash(projection), jsonHash(keys), jsonHash(row.detailLocator)]) + '\n');
      priceHash.update(JSON.stringify([projection.id, row.frozenPrice, cities]) + '\n');
      count++;
      if (count % 1000 === 0) { db.exec('COMMIT; BEGIN;'); await assertAuthority(); }
    }
    need(count === expectedRows, 'row_count');
    db.exec(`COMMIT;
      CREATE INDEX cards_price ON cards(filter_rub,id);
      CREATE INDEX cards_power ON cards(filter_power_hp,id);
      CREATE INDEX cards_make ON cards(make_key,canonical_ordinal);
      CREATE INDEX cards_year ON cards(year,id);
      CREATE INDEX cards_mileage ON cards(mileage_filter,id);
      CREATE INDEX cards_engine ON cards(engine_cc,id);
      CREATE INDEX facet_labels_model ON facet_labels(make,model,id);
      CREATE INDEX city_prices_price ON city_prices(city,filter_rub,id);
      ANALYZE;`);
    const metadata = {version: 1, kind: 'georgia-query-index-v1', layout: LAYOUT, priceSemantics: PRICE_SEMANTICS, binding, rows: count, cityKeys: [...cityKeys],
      orderedRowsSha256: rowsHash.digest('hex'), frozenPricesSha256: priceHash.digest('hex')};
    db.prepare('INSERT INTO metadata VALUES(?,?)').run('manifest', JSON.stringify(metadata));
    need(db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok', 'integrity');
    db.close(); closed = true;
    await assertAuthority();
    await fs.chmod(filename, 0o400);
    const {bytes, sha256} = await fileHash(filename);
    return {...metadata, file: {name: path.basename(filename), bytes, sha256}};
  } catch (error) {
    // No completed manifest is returned; callers cannot activate this file.
    throw error;
  } finally { if (!closed) db.close(); }
}

function compileQuery(params, manifest) {
  const allowed = new Set([...dimensions.map(name => name + 'Keys'), 'modelTerms', 'hasPrice', 'budgetFrom', 'budgetTo',
    'yearFrom', 'yearTo', 'mileageFrom', 'mileageTo', 'engineFrom', 'engineTo', 'powerFrom', 'powerTo',
    'auctionDateFrom', 'auctionDateTo', 'cityKey', 'sort', 'page', 'pageSize', 'countOnly', 'clampPage']);
  need(params && typeof params === 'object' && Object.keys(params).every(key => allowed.has(key)), 'unsupported_filter');
  need(params.countOnly === undefined || typeof params.countOnly === 'boolean', 'count_only');
  const filters = [], values = [];
  const clause = (sql, ...args) => { filters.push(sql); values.push(...args); };
  for (const dimension of dimensions) {
    const selected = params[dimension + 'Keys'];
    if (selected === undefined) continue;
    need(Array.isArray(selected) && selected.length <= 1000 && selected.every(text), 'selection');
    clause(`c.${columns[dimension]} IN (SELECT value FROM json_each(?))`, JSON.stringify(selected));
  }
  if (params.modelTerms !== undefined) {
    need(Array.isArray(params.modelTerms) && params.modelTerms.every(text), 'model_selection');
    clause('c.id IN (SELECT id FROM model_terms WHERE term IN (SELECT value FROM json_each(?)))', JSON.stringify(params.modelTerms));
  }
  const cityKey = params.cityKey;
  need(cityKey === undefined || manifest.cityKeys.includes(cityKey), 'city_not_prepared');
  const rub = cityKey === undefined ? 'c.filter_rub' : 'p.filter_rub';
  const numeric = (name, sql, adjustment = 0) => {
    if (params[name] === undefined || params[name] === 0) return;
    need(typeof params[name] === 'number' && Number.isFinite(params[name]) && params[name] >= 0, 'numeric_filter');
    clause(sql, params[name] + adjustment);
  };
  if (params.hasPrice !== undefined) {
    need(['yes', 'no'].includes(params.hasPrice), 'has_price');
    clause(`${rub} IS ${params.hasPrice === 'yes' ? 'NOT ' : ''}NULL`);
  }
  numeric('budgetFrom', `${rub}>=?`); numeric('budgetTo', `${rub}<=?`);
  // Source rows with unknown years or years before 2015 remain in details and
  // dispositions. Only the explicitly admitted 2015+ rows enter this index.
  numeric('yearFrom', 'c.year>=?'); numeric('yearTo', 'c.year<=?');
  numeric('mileageFrom', 'c.mileage_filter>=?'); numeric('mileageTo', 'c.mileage_filter<=?');
  numeric('engineFrom', 'c.engine_cc>=?'); numeric('engineTo', 'c.engine_cc<=?');
  numeric('powerFrom', 'c.filter_power_hp>=?'); numeric('powerTo', 'c.filter_power_hp<=?', 0.01);
  for (const name of ['auctionDateFrom', 'auctionDateTo']) if (params[name] !== undefined) {
    need(typeof params[name] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params[name]), 'auction_date');
    clause(`c.auction_date${name.endsWith('From') ? '>=' : '<='}?`, params[name]);
  }
  const terms = params.sort === undefined || params.sort === 'updatedAt' ? [] : String(params.sort).split(',');
  const orders = {totalRub: [rub, 'ASC', 'price'], totalRubDesc: [rub, 'DESC', 'price'], year: ['c.year', 'DESC', 'year'],
    yearAsc: ['c.year', 'ASC', 'year'], mileage: ['c.mileage_sort', 'ASC', 'mileage'], mileageDesc: ['c.mileage_sort', 'DESC', 'mileage'],
    auctionDateAsc: ['c.auction_time', 'ASC', 'auction'], auctionDateDesc: ['c.auction_time', 'DESC', 'auction']};
  need(terms.length <= 4 && terms.every(term => Object.hasOwn(orders, term)) &&
    new Set(terms.map(term => orders[term][2])).size === terms.length, 'sort');
  const order = terms.length ? terms.map(term => {
    const [column, direction, field] = orders[term];
    const primary = `(${column} IS NULL) ASC,${column} ${direction}`;
    // The existing comparator considers seller prices only when BOTH delivered
    // totals are absent, before moving to the next requested sort term.
    const seller = `CASE WHEN ${column} IS NULL THEN c.seller_price_rub END`;
    return primary + (field === 'price' ? `,(${seller} IS NULL) ASC,${seller} ${direction}` : '');
  }).join(',') + ',c.id COLLATE BINARY' : null;
  const page = params.page ?? 1, pageSize = params.pageSize ?? 24;
  need(Number.isSafeInteger(page) && page > 0 && Number.isSafeInteger(pageSize) && pageSize > 0 && pageSize <= 48 &&
    Number.isSafeInteger(page * pageSize), 'pagination');
  const from = 'cards c' + (cityKey === undefined ? '' : ' JOIN city_prices p ON p.id=c.id AND p.city=?');
  const bound = cityKey === undefined ? values : [cityKey, ...values];
  const where = filters.length ? ' WHERE ' + filters.join(' AND ') : '';
  // Accepted specific-market default: comparator -> balance source groups ->
  // stable display priority. The windows run on the matching subset, because
  // filtering can change both source ranks and which source appears first.
  // Only compact scalar columns participate; page payloads are hydrated later.
  const selectSql=order===null?`WITH filtered AS (
    SELECT c.id,${rub} query_rub,c.canonical_ordinal,c.source_group,c.display_calculated,c.display_group,
      c.display_expensive_price,c.display_low_power FROM ${from}${where}
    ), balanced AS (
    SELECT *,ROW_NUMBER() OVER(PARTITION BY source_group ORDER BY canonical_ordinal) source_rank,
      MIN(canonical_ordinal) OVER(PARTITION BY source_group) source_first FROM filtered
    ) SELECT id,query_rub FROM balanced ORDER BY display_calculated DESC,display_group ASC,
      display_expensive_price ASC,display_low_power DESC,source_rank ASC,source_first ASC LIMIT ? OFFSET ?`
    :'SELECT c.id,'+rub+' query_rub FROM '+from+where+' ORDER BY '+order+' LIMIT ? OFFSET ?';
  return {from, where, values: bound, page, pageSize, offset: (page - 1) * pageSize,
    countSql: 'SELECT COUNT(*) n FROM ' + from + where,
    selectSql};
}

/** Opening performs the full local hash/integrity check BEFORE serving. Query
 * calls run only SQLite SELECTs plus an in-memory authority callback; they do
 * not download a generation, fetch FX or rebuild any index. */
export async function openGeorgiaQueryIndex({filename, manifest, assertAuthority = () => {}}) {
  manifest = structuredClone(manifest);
  validateBinding(manifest?.binding);
  need(manifest.version === 1 && manifest.kind === 'georgia-query-index-v1' && manifest.layout === LAYOUT &&
    manifest.priceSemantics === PRICE_SEMANTICS && integer(manifest.rows) &&
    manifest.file?.name === path.basename(filename) && SHA.test(manifest.file?.sha256 ?? ''), 'manifest');
  need(assertAuthority.constructor?.name !== 'AsyncFunction', 'async_request_authority');
  const authority = () => need(assertAuthority()?.then === undefined, 'async_request_authority');
  authority();
  const actual = await fileHash(filename);
  need(actual.sha256 === manifest.file.sha256 && actual.bytes === manifest.file.bytes, 'file_checksum');
  const db = new DatabaseSync(filename, {readOnly: true, allowExtension: false});
  let closed = false;
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const {file, ...expected} = manifest;
    const sealed = JSON.parse(db.prepare("SELECT value FROM metadata WHERE key='manifest'").get()?.value ?? 'null');
    need(jsonHash(sealed) === jsonHash(expected) && db.prepare('PRAGMA quick_check').get().quick_check === 'ok' &&
      db.prepare('SELECT COUNT(*) n FROM cards').get().n === manifest.rows &&
      db.prepare('SELECT COUNT(*) n FROM card_payloads').get().n === manifest.rows &&
      db.prepare('SELECT COUNT(*) n FROM facet_labels').get().n === manifest.rows, 'metadata');
    authority();
  } catch (error) { db.close(); throw error; }
  const localIdentity = () => {
    const current = statSync(filename);
    need(current.ino === actual.ino && current.dev === actual.dev && current.size === actual.bytes &&
      current.mtimeMs === actual.mtimeMs, 'open_file_changed');
  };
  const freeze = value => {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  };
  freeze(manifest);
  const hydrate = db.prepare(HYDRATE_SQL);
  const hydrated = row => {
    const payload = hydrate.get(row.id);
    need(payload, 'payload_missing');
    return {id: row.id, projection: JSON.parse(payload.projection_json), detailLocator: JSON.parse(payload.locator_json), queryRub: row.query_rub};
  };
  const facetCache = new Map();
  return Object.freeze({
    manifest,
    query(params = {}) {
      need(!closed, 'reader_closed');
      // A network-backed callback here would put storage on the visitor path;
      // asynchronous callbacks are explicitly refused.
      authority(); localIdentity();
      const sql = compileQuery(params, manifest);
      const total = Number(db.prepare(sql.countSql).get(...sql.values).n);
      // Filtering/sorting handles only compact scalar columns. JSON is read
      // in a separate point lookup AFTER LIMIT, never by the sorting cursor.
      const page=params.clampPage===false?sql.page:Math.min(sql.page,Math.max(1,Math.ceil(total/sql.pageSize)));
      const selected = params.countOnly ? [] : db.prepare(sql.selectSql).all(...sql.values, sql.pageSize, (page-1)*sql.pageSize);
      const items = selected.map(hydrated);
      authority(); localIdentity();
      return {generationId: manifest.binding.generationId, total, page, pageSize: sql.pageSize, items};
    },
    get(id, cityKey) {
      need(!closed, 'reader_closed'); authority(); localIdentity();
      need(ID.test(id ?? '') && (cityKey === undefined || manifest.cityKeys.includes(cityKey)), 'detail_identity');
      const row = cityKey === undefined
        ? db.prepare('SELECT id,filter_rub query_rub FROM cards WHERE id=?').get(id)
        : db.prepare('SELECT c.id,p.filter_rub query_rub FROM cards c JOIN city_prices p ON p.id=c.id WHERE c.id=? AND p.city=?').get(id, cityKey);
      const result = row ? hydrated(row) : null;
      authority(); localIdentity(); return result;
    },
    cityPrices(id) {
      need(!closed && ID.test(id ?? ''), 'detail_identity'); authority(); localIdentity();
      const rows = db.prepare('SELECT city,filter_rub FROM city_prices WHERE id=?').all(id);
      need(rows.length === manifest.cityKeys.length, 'city_price_coverage');
      authority(); localIdentity(); return Object.fromEntries(rows.map(row => [row.city, row.filter_rub]));
    },
    facets(params = {}) {
      need(!closed, 'reader_closed'); authority(); localIdentity();
      const filters = {...params}; delete filters.page; delete filters.pageSize; delete filters.sort; delete filters.countOnly;
      const key = JSON.stringify(filters);
      if (facetCache.has(key)) return facetCache.get(key);
      const sql = compileQuery(filters, manifest), from = sql.from + ' JOIN facet_labels f ON f.id=c.id' + sql.where;
      const labels = column => db.prepare(`SELECT f.${column} value,COUNT(*) n FROM ${from} GROUP BY f.${column}`).all(...sql.values)
        .filter(row => row.value).sort((a, b) => a.value.localeCompare(b.value, 'ru'));
      const makes = labels('make');
      const models = db.prepare(`SELECT f.make,f.model,COUNT(*) count FROM ${from} GROUP BY f.make,f.model`).all(...sql.values)
        .filter(row => row.make && row.model).sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`, 'ru'));
      const result = freeze({generationId: manifest.binding.generationId, makes: makes.map(row => row.value),
        models, colors: labels('color').map(row => row.value), fuels: labels('fuel').map(row => row.value),
        bodyTypes: labels('bodyType').map(row => row.value), transmissions: labels('transmission').map(row => row.value), drives: labels('drive').map(row => row.value),
        counts: Object.fromEntries(makes.map(row => [row.value, row.n])),
        modelCounts: Object.fromEntries(makes.map(row => [row.value, models.filter(model => model.make === row.value).length]))});
      authority(); localIdentity();
      if (facetCache.size >= 32) facetCache.delete(facetCache.keys().next().value);
      facetCache.set(key, result); return result;
    },
    /** Operator/test inspection of the exact statements used above. No vehicle
     * payload is read or exposed by EXPLAIN. This is not a public route. */
    explainQuery(params = {}) {
      need(!closed, 'reader_closed'); authority(); localIdentity();
      const sql = compileQuery(params, manifest);
      const explain = (statement, values) => ({sql: statement,
        plan: db.prepare('EXPLAIN QUERY PLAN ' + statement).all(...values),
        bytecode: db.prepare('EXPLAIN ' + statement).all(...values)});
      const result = {count: explain(sql.countSql, sql.values),
        selection: params.countOnly ? null : explain(sql.selectSql, [...sql.values, sql.pageSize, sql.offset]),
        hydration: params.countOnly ? null : explain(HYDRATE_SQL, ['0'.repeat(24)])};
      authority(); localIdentity(); return result;
    },
    close() { if (!closed) { db.close(); closed = true; } },
  });
}
