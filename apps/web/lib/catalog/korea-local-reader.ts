import {inventoryMakeResolver,presentMakes} from './inventory-make-resolver';
import {registerPreparedPricingContext} from './prepared-pricing-context';
import fs from 'node:fs/promises';
import {createReadStream, statSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {openKoreaQueryIndex} from '../../../../scripts/catalog-next/korea-query-index.mjs';
import {openKoreaQuerySemantics} from '../../../../scripts/catalog-next/korea-query-semantics.mjs';
import {queryKoreaWithPreparedCity} from './korea-city-query.mjs';
import {protectedPhotoUrl} from './photo-proxy-policy';
import {PUBLIC_CATALOG_MARKETS} from './runtime-config';
import type {CatalogSearchParams, VehicleOffer} from './types';
import {AsyncLocalStorage} from 'node:async_hooks';

const SHA = /^[a-f0-9]{64}$/;
const GENERATION = /^gen_korea_[1-9]\d*_[1-9]\d*$/;
const ID = /^[a-f0-9]{24}$/;
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const fail = (reason: string): never => { throw new PreparedKoreaUnavailable(reason); };
const need = (value: unknown, reason: string) => { if (!value) fail(reason); };
const stateKey = Symbol.for('avtocena.korea.local-generation.v1');
const guardKey = Symbol.for('avtocena.korea.local-offer-guards.v1');
const stateStore = globalThis as any;
const guards: WeakMap<object, () => void> = stateStore[guardKey] ||= new WeakMap();
const offerStates: WeakMap<object, State> = stateStore[Symbol.for('avtocena.korea.local-offer-states.v1')] ||= new WeakMap();
type Identity = {ino: number; dev: number; size: number; mtimeMs: number; ctimeMs: number};
const identity = (name: string): Identity => {
  const s = statSync(name); need(s.isFile(), 'file_type');
  return {ino: s.ino, dev: s.dev, size: s.size, mtimeMs: s.mtimeMs, ctimeMs: s.ctimeMs};
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function cityLedgerCache() {
  const entries = new Map<string, WeakRef<Record<string, any>>>();
  const owners = new WeakMap<object, Record<string, any>>();
  const collected = new FinalizationRegistry<{id: string; ref: WeakRef<Record<string, any>>}>(({id, ref}) => {
    if (entries.get(id) === ref) entries.delete(id);
  });
  return {
    get: (id: string) => entries.get(id)?.deref(),
    put(id: string, ledger: Record<string, any>) {
      const ref = new WeakRef(ledger); entries.set(id, ref); collected.register(ledger, {id, ref});
    },
    own(row: object, ledger: Record<string, any>) { owners.set(row, ledger); },
    carry(source: object, row: object) { const ledger = owners.get(source); if (ledger) owners.set(row, ledger); },
  };
}

function configured() { return process.env.CATALOG_KOREA_LOCAL_ROOT || ''; }
export const koreaLocalRuntimeConfigured = () => Boolean(configured());
export const koreaLocalOfferGuard = (offer: object) => guards.get(offer);
export class PreparedKoreaUnavailable extends Error {
  constructor(reason = 'unavailable') { super('korea_local_' + reason); }
}
type GenerationReference = {generationId: string; manifestSha256: string};
type LocalAccepted = {version: 1; kind: 'korea-local-accepted-v1'; market: 'korea'; current: GenerationReference; rollback: GenerationReference | null};
const validReference = (value: any): value is GenerationReference => value && typeof value === 'object'
  && Object.keys(value).sort().join(',') === 'generationId,manifestSha256'
  && GENERATION.test(value.generationId) && SHA.test(value.manifestSha256);
async function readAccepted(): Promise<{root: string; accepted: LocalAccepted}> {
  const root = configured(); need(path.isAbsolute(root), 'configuration');
  need(await fs.realpath(root) === root, 'root');
  const filename = path.join(root, 'accepted.json');
  const stat = await fs.lstat(filename); need(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 65536, 'accepted_type');
  // rename(2) may replace this document during a request. The opened complete
  // bytes select one immutable generation; a later switch does not invalidate it.
  const raw = await fs.readFile(filename); need(raw.length <= 65536, 'accepted_size');
  let accepted: any; try { accepted = JSON.parse(raw.toString('utf8')); } catch { fail('accepted_json'); }
  need(accepted?.version === 1 && accepted.kind === 'korea-local-accepted-v1' && accepted.market === 'korea'
    && validReference(accepted.current) && (accepted.rollback === null || validReference(accepted.rollback))
    && (!accepted.rollback || accepted.rollback.generationId !== accepted.current.generationId), 'accepted');
  return {root, accepted};
}

async function digestFile(filename: string, expected: {bytes: number; sha256: string}) {
  const stat = await fs.lstat(filename); need(stat.isFile() && !stat.isSymbolicLink(), 'file_type');
  const before = identity(filename), hash = createHash('sha256'); let bytes = 0;
  for await (const chunk of createReadStream(filename)) { hash.update(chunk); bytes += chunk.length; }
  need(bytes === expected.bytes && hash.digest('hex') === expected.sha256 && same(before, identity(filename)), 'file_checksum');
  return before;
}

async function openGeneration(config: {root: string; directory: string; generationId: string; manifestSha256: string}) {
  need(path.isAbsolute(config.directory) && SHA.test(config.manifestSha256) && GENERATION.test(config.generationId), 'configuration');
  need(await fs.realpath(config.directory) === config.directory, 'directory');
  const manifestPath = path.join(config.directory, 'GENERATION.json');
  const manifestStat = await fs.lstat(manifestPath); need(manifestStat.isFile() && !manifestStat.isSymbolicLink(), 'manifest_type');
  const manifestIdentity = identity(manifestPath);
  const raw = await fs.readFile(manifestPath);
  need(raw.length <= 1024 * 1024 && sha(raw) === config.manifestSha256 && same(manifestIdentity, identity(manifestPath)), 'manifest_checksum');
  let manifest: any; try { manifest = JSON.parse(raw.toString('utf8')); } catch { fail('manifest_json'); }
  need(manifest?.version === 1 && manifest.kind === 'korea-local-generation-v1' && manifest.market === 'korea' &&
    manifest.schemaVersion === 1 && manifest.minimumYear === 2015 && manifest.generationId === config.generationId && manifest.cityLedgerCodec === 'gzip-city-map-v1' && manifest.queryIndex?.binding?.generationId === manifest.generationId &&
    manifest.queryIndex?.binding?.filterSemanticsSha256 === manifest.filterSemanticsSha256 && SHA.test(manifest.filterSemanticsSha256) &&
    manifest.source?.identity?.market === 'korea' && manifest.source.identity.provider === 'auto_api_encar' &&
    manifest.source.identity.scope?.year_from === 2015 && SHA.test(manifest.source.receiptSha256) &&
    manifest.queryIndex.binding.sourceRunId === manifest.source.identity.runId && manifest.queryIndex.binding.sourceAttempt === manifest.source.identity.attempt &&
    manifest.queryIndex.binding.sourceReceiptSha256 === manifest.source.receiptSha256 &&
    manifest.queryIndex.binding.sourceObservedAt === manifest.sourceObservedAt && manifest.queryIndex.binding.pricingAsOf === manifest.pricingAsOf &&
    manifest.queryIndex.binding.calculationVersion === manifest.calculationVersion &&
    manifest.source.identity.version === 2 && manifest.source.identity.scope.platform === 'encar' && manifest.source.identity.scope.endpoint === 'offers' &&
    manifest.source.identity.scope.for_sale === 1 && Object.keys(manifest.source.identity.scope).sort().join(',') === 'endpoint,for_sale,platform,year_from' &&
    manifest.source.identity.scopeSha256 === sha(JSON.stringify({platform:'encar',endpoint:'offers',year_from:2015,for_sale:1})), 'manifest');
  const resolve = (descriptor: any, name: string) => {
    need(descriptor?.name === name && Number.isSafeInteger(descriptor.bytes) && descriptor.bytes > 0 && SHA.test(descriptor.sha256), 'file_descriptor');
    return path.join(config.directory, name);
  };
  const queryFile = resolve(manifest.queryIndex.file, 'query.sqlite');
  const detailsFile = resolve(manifest.files?.details, 'details.sqlite');
  const semanticsFile = resolve(manifest.files?.semantics, 'FILTER_SEMANTICS.json');
  const fxFile = resolve(manifest.files?.fx, 'FX_RECEIPT.json');
  const reportsFile = resolve(manifest.files?.reports, 'reports.sqlite');
  const pins = new Map<string, Identity>([[manifestPath, manifestIdentity]]);
  const [detailsIdentity, semanticsIdentity, fxIdentity, reportsIdentity] = await Promise.all([
    digestFile(detailsFile, manifest.files.details), digestFile(semanticsFile, manifest.files.semantics), digestFile(fxFile, manifest.files.fx), digestFile(reportsFile, manifest.files.reports),
  ]);
  pins.set(reportsFile, reportsIdentity); pins.set(detailsFile, detailsIdentity); pins.set(semanticsFile, semanticsIdentity); pins.set(fxFile, fxIdentity);
  const semanticsBytes = await fs.readFile(semanticsFile);
  need(sha(semanticsBytes) === manifest.files.semantics.sha256, 'semantics_changed');
  let semanticsReceipt: any; try { semanticsReceipt = JSON.parse(semanticsBytes.toString('utf8')); } catch { fail('semantics_json'); }
  const compiler = openKoreaQuerySemantics(semanticsReceipt, manifest.filterSemanticsSha256);
  const resolveMake=inventoryMakeResolver(compiler.receipt.modelPairs);
  const semantics={...compiler,compileRequest(params:Record<string,any>={}){
    return compiler.compileRequest(params.make?{...params,make:resolveMake(params.make)}:params);
  }};
  need(same(semantics.cityKeys, manifest.queryIndex.cityKeys), 'cities');
  const fxBytes = await fs.readFile(fxFile);
  need(sha(fxBytes) === manifest.files.fx.sha256, 'fx_changed');
  let fx: any; try { fx = JSON.parse(fxBytes.toString('utf8')); } catch { fail('fx_json'); }
  need(fx?.receipt?.market === 'korea' && sha(JSON.stringify(fx.receipt)) === fx.receiptSha256 &&
    fx.receiptSha256 === manifest.pricingReceiptSha256 && manifest.queryIndex.binding.pricingReceiptSha256 === fx.receiptSha256 &&
    fx.receipt.pricingAsOf === manifest.pricingAsOf, 'fx_binding');
  const publicRates = Object.values(fx.receipt.rates as Record<string, any>).map((rate: any) => ({
    currency: String(rate.currency), effectiveRate: Number(rate.effectiveRate), rateDate: String(rate.rateDate), history: [],
  }));
  need(publicRates.every(rate => /^[A-Z]{3}$/.test(rate.currency) && Number.isFinite(rate.effectiveRate) && rate.effectiveRate > 0), 'fx_quotes');
  const assertCurrent = () => {
    need(configured() === config.root, 'generation_changed');
    for (const [name, expected] of pins) need(same(identity(name), expected), 'generation_changed');
  };
  const query = await openKoreaQueryIndex({filename: queryFile, manifest: manifest.queryIndex, assertAuthority: assertCurrent});
  pins.set(queryFile, identity(queryFile));
  const details = new DatabaseSync(detailsFile, {readOnly: true, allowExtension: false});
  let cityPriceDb: DatabaseSync; let reports: DatabaseSync;
  try {
    details.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    reports = new DatabaseSync(reportsFile, {readOnly: true, allowExtension: false});
    reports.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    need(reports.prepare('PRAGMA quick_check').get()?.quick_check === 'ok', 'reports_integrity');
    const report = reports.prepare('SELECT json,sha256 FROM reports WHERE kind=? AND prefix=?');
    need(details.prepare('PRAGMA quick_check').get()?.quick_check === 'ok' &&
      Number(details.prepare('SELECT COUNT(*) n FROM offers').get()?.n) === manifest.queryIndex.rows, 'details_integrity');
    const offer = details.prepare('SELECT full_json,full_sha256,projection_json,projection_sha256 FROM offers WHERE id=?');
    const city = details.prepare('SELECT patches_gzip,patches_sha256 FROM city_ledgers WHERE id=?');
    // The query reader has already verified this exact file's hash, metadata
    // and integrity. A second read-only connection batches only scalar prices
    // for the selected IDs, without changing the producer or its indexes.
    cityPriceDb = new DatabaseSync(queryFile, {readOnly: true, allowExtension: false});
    cityPriceDb.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const cityKeys: string[] = manifest.queryIndex.cityKeys;
    const citySet = new Set(cityKeys);
    const cityPricesForIds = (ids: string[]) => {
      assertCurrent();
      need(ids.every(id => ID.test(id)) && new Set(ids).size === ids.length, 'city_price_identity');
      const rowsById = new Map(ids.map(id => [id, new Map<string, number | null>()]));
      if (ids.length) {
        const placeholders = (values: unknown[]) => values.map(() => '?').join(',');
        const rows = cityPriceDb.prepare('SELECT id,city,filter_rub FROM city_prices WHERE city IN (' +
          placeholders(cityKeys) + ') AND id IN (' + placeholders(ids) + ')').all(...cityKeys, ...ids);
        for (const row of rows) {
          const prices = rowsById.get(row.id as string), key = row.city as string;
          need(prices && citySet.has(key) && !prices.has(key), 'city_price_identity');
          prices!.set(key, row.filter_rub as number | null);
        }
      }
      const result = new Map(ids.map(id => {
        const prices = rowsById.get(id)!;
        need(prices.size === cityKeys.length, 'city_price_coverage');
        return [id, Object.fromEntries(prices)] as const;
      }));
      assertCurrent(); return result;
    };
    assertCurrent();
    // Only live returned cards/details retain expanded city ledgers strongly.
    // The generation's lookup is weak, so visiting more cars cannot pin the
    // entire all-city inventory in memory. Collection simply causes a reread.
    const cityLedgers = cityLedgerCache();
    return {config, manifest, fx, query, semantics, details, offer, city, cityLedgers, cityPriceDb, cityPricesForIds, reports, report, assertCurrent, publicRates};
  } catch (error) { reports?.close(); cityPriceDb?.close(); details.close(); query.close(); throw error; }
}

type State = Awaited<ReturnType<typeof openGeneration>>;
const requestState: AsyncLocalStorage<State> = stateStore[Symbol.for('avtocena.korea.local-request.v1')] ||= new AsyncLocalStorage<State>();
type StateRegistry = {states: Map<string, WeakRef<State>>; retained: Map<string, State>; opening: Map<string, Promise<State>>; finalizer: FinalizationRegistry<{query: any; details: DatabaseSync; cityPriceDb: DatabaseSync; reports: DatabaseSync}>};
function registry(): StateRegistry {
  return stateStore[stateKey] ||= {states: new Map(), retained: new Map(), opening: new Map(), finalizer: new FinalizationRegistry((files: any) => {
    for (const file of [files.query, files.details, files.cityPriceDb, files.reports]) try { file.close(); } catch {}
  })};
}
export async function initializeLocalKoreaReader(expectedGeneration?: string | null): Promise<State | null> {
  if (!koreaLocalRuntimeConfigured()) return null;
  const pinned = requestState.getStore();
  if (pinned) { checkCut(pinned, expectedGeneration); return pinned; }
  const {root, accepted} = await readAccepted().catch(error => { if(error instanceof PreparedKoreaUnavailable)throw error; throw new PreparedKoreaUnavailable('accepted_unavailable'); });
  const reference = !expectedGeneration || accepted.current.generationId === expectedGeneration ? accepted.current
    : accepted.rollback?.generationId === expectedGeneration ? accepted.rollback : null;
  need(reference, 'cut_changed');
  const config = {root, directory: path.join(root, 'generations', reference!.generationId), ...reference!};
  const key = JSON.stringify(config), store = registry();
  const retainedKeys = new Set([accepted.current,accepted.rollback].filter(Boolean).map(ref => JSON.stringify({root,directory:path.join(root,'generations',ref!.generationId),...ref!})));
  for(const old of store.retained.keys())if(!retainedKeys.has(old))store.retained.delete(old);
  for(const [old,ref] of store.states)if(!ref.deref())store.states.delete(old);
  const existing = store.states.get(key)?.deref();
  if (existing) { existing.assertCurrent(); store.retained.set(key,existing); return existing; }
  if (!store.opening.has(key)) {
    const promise = openGeneration(config).then(state => {
      store.states.set(key, new WeakRef(state));
      store.retained.set(key,state);
      store.finalizer.register(state, {query: state.query, details: state.details, cityPriceDb: state.cityPriceDb, reports: state.reports}, state);
      return state;
    }).finally(() => store.opening.delete(key));
    store.opening.set(key, promise);
  }
  return store.opening.get(key)!;
}
/** Pin a generation across composed reads. Switching accepted.json starts new
 * requests on the new generation; existing readers keep their own handles. */
export async function withPinnedKoreaGeneration<T>(work: () => Promise<T>, expectedGeneration?: string | null): Promise<T> {
  const state = await initializeLocalKoreaReader(expectedGeneration);
  return state ? requestState.run(state, work) : work();
}
export function listPinnedKoreaGenerations(): string[] {
  return [...new Set([...registry().states.values()].map(ref => ref.deref()?.manifest.generationId).filter(Boolean))] as string[];
}
export async function localKoreaGenerationId() { return (await initializeLocalKoreaReader())?.manifest.generationId ?? null; }

function publicProjection(row: any) {
  const {sourceId: _source, sourceGroup: _group, operational: _operational, vin: _vin, frameNumber: _frame, ...value} = row;
  const image = protectedPhotoUrl(String(value.cardImageUrl || ''), 'korea');
  return {...value, market: 'korea', paidEncar: true, cardImageUrl: image, status: 'active', offerType: 'fixed', priceMode: value.priceMode || 'fixed',
    calculationStatus: value.calculationStatus || 'needs_data', sourcePrice: value.sourcePrice ?? null, sourceCurrency: value.sourceCurrency ?? null,
    images: image ? [{id: '', url: image, size: 0, mimeType: 'image/jpeg'}] : [],
    firstSeenAt: value.firstSeenAt || value.updatedAt || '', updatedAt: value.updatedAt || value.firstSeenAt || ''};
}

function cityLedger(state: State, id: string) {
  // Only called inside search/detail's fresh cut and file-identity fences.
  const cached = state.cityLedgers.get(id); if (cached) return cached;
  const found = state.city.get(id);
  need(found && found.patches_gzip instanceof Uint8Array, 'city_patch');
  let text: Buffer; try { text = gunzipSync(found!.patches_gzip as Uint8Array, {maxOutputLength: 64 * 1024 * 1024}); } catch { fail('city_patch_gzip'); }
  need(sha(text!) === found!.patches_sha256, 'city_patch_checksum');
  let ledger: Record<string, any>; try { ledger = JSON.parse(text!.toString('utf8')); } catch { fail('city_patch_json'); }
  need(ledger! && typeof ledger! === 'object' && !Array.isArray(ledger!), 'city_patch_json');
  state.assertCurrent(); state.cityLedgers.put(id, ledger!); return ledger!;
}
function cityPatch(state: State, id: string, base: any, cityKey?: string, requestedCity?: string, fullDetails = false) {
  if (!cityKey) return base;
  const ledger = cityLedger(state, id), patch = structuredClone(ledger[cityKey]);
  need(patch && typeof patch.offer === 'object' && typeof patch.snapshot === 'object' &&
    !Object.hasOwn(patch.offer, 'id') && !Object.hasOwn(patch.offer, 'market') && !Object.hasOwn(patch.offer, 'sourcePrice') && !Object.hasOwn(patch.offer, 'sourceCurrency'), 'city_patch_scope');
  const snapshot = {...base.calculationSnapshot, ...patch.snapshot};
  if (patch.breakdownPatch && fullDetails) {
    const lines = new Map((base.calculationSnapshot?.breakdown || []).map((line: any) => [line.id, line]));
    for (const line of patch.breakdownPatch.replace || []) { need(typeof line?.id === 'string', 'city_line'); lines.set(line.id, line); }
    need(Array.isArray(patch.breakdownPatch.order) && patch.breakdownPatch.order.every((id: any) => typeof id === 'string' && lines.has(id)), 'city_line_order');
    snapshot.breakdown = patch.breakdownPatch.order.map((id: string) => lines.get(id));
  }
  if (cityKey === '__unquoted__' && requestedCity && snapshot.deliveryQuote) snapshot.deliveryQuote = {...snapshot.deliveryQuote, city: requestedCity, status: 'needs_quote'};
  const result = {...base, ...patch.offer, deliveryCity: requestedCity || patch.offer.deliveryCity, calculationSnapshot: snapshot};
  state.cityLedgers.own(result, ledger); return result;
}

function mark<T extends object>(state: State, row: T, city?: string, baseRub?: number | null,
  preparedPrices?: Record<string, number | null>, ledgerSource: object = row): T {
  const data = row as any;
  const result = {...row, preparedKoreaSelection: {version: 1, generationId: state.manifest.generationId, ...(city ? {city} : {})},
    preparedKoreaCityPrices: {version: 1, generationId: state.manifest.generationId, baseRub: baseRub === undefined ? data.totalRub ?? null : baseRub, values: preparedPrices ?? state.query.cityPrices(data.id)}};
  state.cityLedgers.carry(ledgerSource, result); guards.set(result, () => { state.assertCurrent(); }); offerStates.set(result, state); registerPreparedPricingContext(result,state); return result;
}
function checkCut(state: State, expected?: string | null) { if (expected && expected !== state.manifest.generationId) fail('cut_changed'); state.assertCurrent(); }

export async function searchLocalKorea(params: CatalogSearchParams, options: {countOnly?: boolean; includeFacets?: boolean; navigationFacets?: boolean; marketPage?: boolean; includeRates?: boolean; expectedGeneration?: string | null} = {}) {
  const state = await initializeLocalKoreaReader(options.expectedGeneration || params.preparedCut); if (!state) return null;
  checkCut(state, options.expectedGeneration || params.preparedCut);
  const pageSize = options.marketPage ? 24 : Math.max(1, Math.min(48, Number(params.pageSize) || 24));
  const query = state.semantics.compileRequest({...params, pageSize});
  const cityPricesById = new Map<string, Record<string, number | null>>();
  const result = queryKoreaWithPreparedCity(state.query, {...query, countOnly: Boolean(options.countOnly)},
    cityPricesById, state.cityPricesForIds);
  if (cityPricesById.size !== result.items.length) {
    for (const [id, prices] of state.cityPricesForIds(result.items.map((item: any) => item.id))) cityPricesById.set(id, prices);
  }
  const items = result.items.map((item: any) => {
    need(item.projection?.market === 'korea' && Number.isSafeInteger(item.projection.year) && item.projection.year >= 2015, 'projection_admission');
    const projection = cityPatch(state, item.id, item.projection, query.cityKey, params.city);
    if (item.queryRub !== null) need(projection.totalRub === item.queryRub, 'city_query_price');
    return mark(state, publicProjection(projection), params.city, item.projection.totalRub ?? null, cityPricesById.get(item.id), projection);
  });
  const facets = options.includeFacets || options.navigationFacets ? localFacets(state, options.navigationFacets ? {} : query) : undefined;
  state.assertCurrent();
  return {...result, items, usedIndexShards: [], marketCountInfo: {}, preparedKorea: {generationId: state.manifest.generationId, manifestSha256: state.config.manifestSha256, sourceObservedAt: state.manifest.sourceObservedAt, pricingAsOf: state.manifest.pricingAsOf},
    ...(options.includeRates ? {rates: state.publicRates.map(rate => ({...rate, history: []})), ratesUpdatedAt: state.manifest.pricingAsOf} : {}), ...(facets ? {facets} : {})};
}
function localFacets(state: State, query: any) {
  const value = state.query.facets(query);
  return {...value, makes: presentMakes(value.makes,value.counts), models: value.models.map(({make, model}: any) => ({make, model})),
    bodyTypes: [...value.bodyTypes], fuels: [...value.fuels], transmissions: [...value.transmissions], drives: [...value.drives], markets: [...PUBLIC_CATALOG_MARKETS]};
}
export async function localKoreaFacets(params: CatalogSearchParams = {}) {
  const state = await initializeLocalKoreaReader(); if (!state) return null;
  return localFacets(state, state.semantics.compileRequest({...params, market: 'korea'}));
}
export async function localKoreaCounts(params: CatalogSearchParams = {}) {
  const state = await initializeLocalKoreaReader(); if (!state) return null;
  return state.query.facets(state.semantics.compileRequest({...params, market: 'korea'}));
}
export async function localKoreaPublicRates() {
  const state = await initializeLocalKoreaReader(); if (!state) return null;
  state.assertCurrent();
  return {rates: state.publicRates.map(rate => ({...rate, history: []})), ratesUpdatedAt: state.manifest.pricingAsOf};
}
export async function readLocalKoreaOffer(id: string, city?: string, expectedGeneration?: string) {
  const state = await initializeLocalKoreaReader(expectedGeneration); if (!state || !ID.test(id)) return null;
  checkCut(state, expectedGeneration);
  const query = state.semantics.compileRequest({market: 'korea', city});
  const locator = state.query.get(id, query.cityKey);
  if (!locator) return {offer: null, assertCurrent: state.assertCurrent};
  need(locator.detailLocator?.version === 1 && locator.detailLocator.file === 'details.sqlite' && locator.detailLocator.id === id, 'locator');
  const found = state.offer.get(id);
  need(found && typeof found.full_json === 'string' && sha(found.full_json) === found.full_sha256 && found.full_sha256 === locator.detailLocator.sha256, 'detail_checksum');
  let offer: any; try { offer = JSON.parse(String(found!.full_json)); } catch { fail('detail_json'); }
  need(offer?.id === id && offer.market === 'korea' && offer.sourceId === 'encar_direct' && offer.operational?.provider === 'auto_api_encar'
    && Number.isSafeInteger(offer.year) && offer.year >= 2015, 'detail_identity');
  const baseRub = offer.totalRub ?? null;
  offer = cityPatch(state, id, offer, query.cityKey, city, true);
  if (locator.queryRub !== null) need(offer.totalRub === locator.queryRub, 'detail_price');
  state.assertCurrent();
  return {offer: mark(state, offer, city, baseRub) as VehicleOffer, assertCurrent: state.assertCurrent};
}

export async function resetLocalKoreaReaderForTests() {
  const store = registry();
  await Promise.allSettled([...store.opening.values()]);
  for (const ref of store.states.values()) {
    const state = ref.deref(); if (!state) continue;
    store.finalizer.unregister(state);
    for (const file of [state.query, state.details, state.cityPriceDb, state.reports]) file.close();
  }
  delete stateStore[stateKey];
}

export function carryKoreaOfferGuard<T extends object>(source: object, result: T): T {
  const guard = guards.get(source); if (guard) { guard(); guards.set(result, guard); const state=offerStates.get(source); if(state)offerStates.set(result,state); } return result;
}

export async function resolvePreparedKoreaReportContext(input: {offerId: string; lot: string; kind: 'history' | 'inspection'; preparedCut?: string}) {
  if (!koreaLocalRuntimeConfigured()) return null;
  const state = await initializeLocalKoreaReader(input.preparedCut); need(state, 'report_generation');
  return requestState.run(state!, async () => {
    const result = await readLocalKoreaOffer(input.offerId), offer = result?.offer;
    need(offer && offer.sourceOfferId === input.lot && sha('encar_direct:' + input.lot).slice(0, 24) === input.offerId, 'report_identity');
    const read = async (kind: string, prefix: string): Promise<unknown> => {
      state!.assertCurrent();
      need(kind === 'complete' ? prefix === '' : ['history', 'inspection'].includes(kind) && /^[a-f0-9]{2,24}$/.test(prefix), 'report_key');
      const row = state!.report.get(kind, prefix);
      need(row && typeof row.json === 'string' && Buffer.byteLength(row.json) <= 4 * 1024 * 1024
        && sha(row.json) === row.sha256, 'report_checksum');
      let value: unknown; try { value = JSON.parse(row!.json as string); } catch { fail('report_json'); }
      state!.assertCurrent(); return value;
    };
    return {offer, generationId: state!.manifest.generationId, manifestSha256: state!.config.manifestSha256, observedAt: state!.manifest.sourceObservedAt,
      sourceRunId: state!.manifest.source.identity.runId, sourceRunAttempt: state!.manifest.source.identity.attempt,
      readComplete: () => read('complete', ''),
      readBucket: (kind: 'history' | 'inspection', prefix: string) => read(kind, prefix),
      assertCurrent: async () => { state!.assertCurrent(); }};
  });
}

export async function withKoreaOfferSnapshot<T>(offer:object,work:()=>Promise<T>):Promise<T>{
 const state=offerStates.get(offer);need(state,'offer_not_verified');state!.assertCurrent();return requestState.run(state!,work);
}
