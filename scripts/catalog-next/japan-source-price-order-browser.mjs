import {createHash} from 'node:crypto';
import {japanCatalogUiAcceptancePassed} from './japan-catalog-ui-browser.mjs';
import {selectJapanPowerBeforePriceSort, selectJapanPriceSort, japanPriceSortSelectionUrl}
  from './japan-price-sort-browser.mjs';
import {JAPAN_SOURCE_COUNT_ACCEPTANCE, verifyJapanSourceCountSummary, readVisibleSourceCount,
  checkedJapanSourceCountCursor} from './japan-source-count-browser.mjs';
import {japanSourceCountAcceptancePassed, japanA4Power160ContinuationAcceptancePassed,
  japanSourcePriceOrderAcceptancePassed, japanRubPriceDisplayAcceptancePassed} from './japan-stability-code-scope.mjs';
import {japanCrossoverAcceptancePassed} from './japan-crossover-proof.mjs';

const ORIGIN = 'https://avtocena.com', CITY = 'Новокузнецк';
const CARD = 'article.ac-catalog-card,article.ac-catalog-list-row';
const need = (value, code) => { if (!value) throw Error('japan_browser_source_price_' + code); };
const hash = value => createHash('sha256').update(value).digest('hex');
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const normalized = value => value.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
export const JAPAN_SOURCE_PRICE_ORDER_CONTRACT = 'japan-source-price-order-browser-v2';
export const JAPAN_RUB_PRICE_DISPLAY_CONTRACT = 'japan-rub-primary-price-v1';

export function japanSourcePriceOrderRequirement(value) {
  need(value === undefined || value === '0' || value === '1', 'option');
  return value === '1';
}

export function japanRubPriceDisplayRequirement(value) {
  need(value === undefined || value === '0' || value === '1', 'rub_price_option');
  return value === '1';
}

/** Only two independent scalar reads are added to this ordinary UI journey.
 * LIST pages are the actual rendered document and actual append responses. */
export function japanSourcePriceCountApi({power = false, countOnly = true} = {}) {
  need(typeof power === 'boolean' && typeof countOnly === 'boolean', 'count_query');
  const query = new URLSearchParams({market: 'japan', page: '1', pageSize: '24', city: CITY});
  if (power) query.set('powerTo', '160');
  if (countOnly) query.set('countOnly', '1');
  return '/api/catalog/search?' + query;
}

export function japanSourcePriceApiAllowed(value) {
  return typeof value === 'string' && [japanSourcePriceCountApi(), japanSourcePriceCountApi({power: true})].includes(value);
}

export function japanSourcePriceContinuation(value, {sort, expectedCursor} = {}) {
  need(['totalRub', 'totalRubDesc'].includes(sort), 'sort');
  let url; try { url = new URL(value, ORIGIN); } catch { need(false, 'continuation'); }
  const query = url.searchParams;
  need(url.origin === ORIGIN && !url.username && !url.password && !url.hash
    && ['/cars', '/cars/japan', '/api/catalog/search'].includes(url.pathname)
    && [...query.keys()].every(key => ['market', 'page', 'pageSize', 'city', 'powerTo', 'sort', 'after', 'marketPage', 'view'].includes(key)
      && query.getAll(key).length === 1)
    && (url.pathname === '/cars/japan' ? !query.has('market') || query.get('market') === 'japan' : query.get('market') === 'japan')
    && query.get('page') === '2' && query.get('city') === CITY && query.get('powerTo') === '160'
    && query.get('sort') === sort && (!query.has('pageSize') || query.get('pageSize') === '24')
    && (!query.has('marketPage') || query.get('marketPage') === '1')
    && (!query.has('view') || ['grid', 'list'].includes(query.get('view'))), 'continuation');
  const cursor = query.get('after');
  need(checkedJapanSourceCountCursor(cursor).version === 'j2'
    && (expectedCursor === undefined || cursor === expectedCursor), 'emitted_cursor');
  return cursor;
}

/** FINISH may be fractional. Compare its raw positive value within each power
 * phase, including the append boundary. All known rows precede unknown rows;
 * crossing that one phase boundary may restart the source-price sequence. */
export function verifyJapanSourcePriceRows(rows, sort) {
  need(['totalRub', 'totalRubDesc'].includes(sort) && Array.isArray(rows) && rows.length > 0 && rows.length <= 48
    && rows.every(row => /^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(row?.id || '') && positive(row.priceJpy)
      && ['known', 'unknown'].includes(row.powerLane))
    && new Set(rows.map(row => row.id)).size === rows.length, 'rows');
  let unknownStarted = false;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (row.powerLane === 'unknown') unknownStarted = true;
    else need(!unknownStarted, 'power_order');
    if (index && rows[index - 1].powerLane === row.powerLane)
      need(sort === 'totalRub' ? rows[index - 1].priceJpy <= row.priceJpy
        : rows[index - 1].priceJpy >= row.priceJpy, 'lane_price_order');
  }
  const powerLanes = rows.map(row => row.powerLane);
  return {shown: rows.length, sourcePrices: rows.map(row => row.priceJpy), powerLanes,
    powerLanesSha256: hash(JSON.stringify(powerLanes)), knownBeforeUnknown: true,
    sourcePriceOrderWithinPowerLanes: true,
    idsSha256: hash(JSON.stringify(rows.map(row => row.id))),
    sourcePricesSha256: hash(JSON.stringify(rows.map(row => row.priceJpy))), sourcePriceOrder: true};
}

export function verifyJapanRubPriceDisplayRows(rows) {
  need(Array.isArray(rows) && [24, 48].includes(rows.length), 'rub_price_rows');
  const failedRows = [], rubPrices = rows.map((row, index) => {
    const text = typeof row.primaryPriceText === 'string' ? normalized(row.primaryPriceText) : '';
    const match = /^([0-9][0-9 ]*) ?₽$/.exec(text);
    const amount = match ? Number(match[1].replace(/ /g, '')) : NaN;
    const checks = {sourceOnCard: row.priceOnCard === true, nestedSourcePriceAbsent: row.nestedSourcePriceNodes === 0,
      onePrimaryPrice: row.primaryPriceNodes === 1, primaryVisible: row.primaryPriceVisible === true,
      noVisibleYen: row.visibleYenPrice === false, positiveIntegerRub: Number.isSafeInteger(amount) && amount > 0,
      fontSize: typeof row.primaryPriceFontPx === 'number' && Number.isFinite(row.primaryPriceFontPx) && row.primaryPriceFontPx >= 18,
      // public-typography.css sets .font-black/.font-extrabold to 600 in the
      // public shell. The rule is unchanged from the accepted e793 runtime.
      fontWeight: row.primaryPriceFontWeight === 600};
    const failedChecks = Object.keys(checks).filter(key => !checks[key]);
    if (failedChecks.length) failedRows.push({index, failedChecks,
      fontPx: Number.isFinite(row.primaryPriceFontPx) ? row.primaryPriceFontPx : null,
      fontWeight: Number.isFinite(row.primaryPriceFontWeight) ? row.primaryPriceFontWeight : null});
    return amount;
  });
  if (failedRows.length) throw Object.assign(Error('japan_browser_source_price_rub_price_display'), {
    // Only bounded positions, predicate names and computed numbers are retained;
    // offer text, IDs, source prices and URLs never enter this diagnostic.
    rubPriceDisplayDiagnostic: {shown: rows.length, failedRows: failedRows.slice(0, 4),
      omittedFailedRows: Math.max(0, failedRows.length - 4)},
  });
  return {shown: rows.length, sourceAttributeOnly: true, oneVisibleRubPricePerCard: true, visibleYenPrices: 0,
    minimumFontPx: Math.min(...rows.map(row => row.primaryPriceFontPx)),
    minimumFontWeight: Math.min(...rows.map(row => row.primaryPriceFontWeight)),
    rubPricesSha256: hash(JSON.stringify(rubPrices))};
}

export function verifyJapanSourcePriceDomRows(rows, {rubPrimary = false} = {}) {
  need(typeof rubPrimary === 'boolean', 'rub_price_option');
  need(Array.isArray(rows) && rows.length > 0 && rows.length <= 48, 'dom_rows');
  if (rubPrimary) verifyJapanRubPriceDisplayRows(rows);
  return rows.map(row => {
    need(/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(row?.id || '') && row.priceNodes === 1
      && typeof row.priceAttribute === 'string' && row.priceAttribute.trim() === row.priceAttribute
      && positive(Number(row.priceAttribute)) && (rubPrimary || typeof row.priceText === 'string'
        && normalized(row.priceText) === normalized('Аукцион: '
          + Number(row.priceAttribute).toLocaleString('ru-RU', {maximumFractionDigits: 2}) + ' ¥')), 'dom_price');
    need(['known', 'unknown'].includes(row.powerPhase) && [0, 1].includes(row.supplierMarkers)
      && (row.powerPhase === 'known' ? row.unknownMarkers === 0
        : row.unknownMarkers === 1 && row.unknownVisible === true
          && normalized(row.unknownText) === 'Мощность не указана' && row.supplierMarkers === 0), 'dom_power');
    return {id: row.id, priceJpy: Number(row.priceAttribute), powerLane: row.powerPhase};
  });
}

export function verifyJapanSourcePriceAppend({before, items, after, sort}) {
  need(Array.isArray(before) && before.length === 24 && Array.isArray(items) && items.length === 24
    && Array.isArray(after) && after.length === 48, 'append_rows');
  const added = items.map(row => {
    need(row?.market === 'japan' && row.japanCatalogPriceOrder === 'auction'
      && positive(row.japanAuctionPriceJpy), 'source_price');
    const supplier = row.japanSupplierPower;
    const known = positive(row.powerHp) || supplier?.offerId === row.id && supplier.unit === 'hp'
      && supplier.source === 'ajes_pw' && Number.isSafeInteger(supplier.hp) && supplier.hp > 0;
    need(row.japanPowerUnknown === true ? !known : known, 'source_power');
    return {id: row.id, priceJpy: row.japanAuctionPriceJpy,
      powerLane: row.japanPowerUnknown === true ? 'unknown' : 'known'};
  });
  const expected = [...before, ...added];
  need(JSON.stringify(after) === JSON.stringify(expected), 'append_identity_order');
  const proof = verifyJapanSourcePriceRows(after, sort);
  return {...proof, loadedBefore: 24, added: 24, loadedAfter: 48, duplicateIds: 0,
    oldIdsPreserved: true, orderPreserved: true, sourcePricesMatchApi: true,
    beforeIdsSha256: hash(JSON.stringify(before.map(row => row.id))),
    addedIdsSha256: hash(JSON.stringify(added.map(row => row.id))),
    afterIdsSha256: proof.idsSha256};
}

export function verifyJapanSourcePriceFreshReceipts(evidence, {ssr = false, reads, observedAt, now = Date.now()} = {}) {
  need(typeof ssr === 'boolean' && evidence?.status === 'recorded' && evidence.limited === false
    && evidence.omitted === 0 && evidence.reason === undefined && Array.isArray(evidence.receipts)
    && evidence.receipts.length >= 1 && evidence.receipts.length <= 8
    && evidence.received === evidence.receipts.length
    && evidence.receipts.every(receipt => receipt.table === 'stats' && receipt.kind === 'list' && receipt.pageSize === 24
      && receipt.outcome === 'fresh' && receipt.reason === undefined && Number.isFinite(Date.parse(receipt.observedAt))
      && Date.parse(receipt.observedAt) <= now && now - Date.parse(receipt.observedAt) < 30 * 60_000), 'fresh_receipts');
  const firstObservation = Math.min(...evidence.receipts.map(receipt => Date.parse(receipt.observedAt)));
  if (ssr) need(evidence.page === 1 && evidence.afterSha256 === hash('') && evidence.bindingMatched === true, 'ssr_binding');
  else need(Number.isSafeInteger(reads) && reads === evidence.receipts.length
    && Date.parse(observedAt) === firstObservation, 'append_receipts');
  return {kind: ssr ? 'rendered-ssr' : 'append-api', observedAt: new Date(firstObservation).toISOString(),
    sourcePages: evidence.receipts.length, receiptsSha256: hash(JSON.stringify(evidence.receipts)),
    sourceReceiptsFresh: true, ...(ssr ? {page: 1, afterSha256: evidence.afterSha256, ssrBindingMatched: true} : {})};
}

export async function readJapanSourcePriceDomRows(view, expectedCount, sort, {rubPrimary = false, onDisplay, onDisplayFailure} = {}) {
  need(typeof rubPrimary === 'boolean' && (onDisplay === undefined || typeof onDisplay === 'function')
    && (onDisplayFailure === undefined || typeof onDisplayFailure === 'function'), 'rub_price_option');
  need([24, 48].includes(expectedCount), 'dom_count');
  await view.waitForFunction(({selector, expectedCount, sort, rubPrimary}) => {
    const root = document.querySelector('main.ac-ajes-catalog'), rows = [...(root?.querySelectorAll(selector) || [])];
    const selected = document.querySelector('form.ac-catalog-filter-panel .ac-sidebar-sort input[name="sort"]');
    return selected?.value === sort && rows.length === expectedCount
      && rows.every(row => rubPrimary ? row.hasAttribute('data-japan-auction-price-jpy')
        && row.querySelectorAll('[data-japan-auction-price-jpy]').length === 0
        : row.querySelectorAll('[data-japan-auction-price-jpy]').length === 1)
      && root?.querySelector('[data-japan-loaded-count="' + expectedCount + '"]');
  }, {selector: CARD, expectedCount, sort, rubPrimary}, {timeout: 60_000});
  const rows = await view.locator('main.ac-ajes-catalog').locator(CARD).evaluateAll((nodes, rubPrimary) => nodes.map(node => {
    const ids = [...new Set([...node.querySelectorAll('a[href]')].flatMap(link => {
      const match = /\/cars\/offer\/([^/?#]+)/.exec(link.getAttribute('href') || ''); return match ? [match[1]] : [];
    }))];
    const nested = [...node.querySelectorAll('[data-japan-auction-price-jpy]')];
    const prices = rubPrimary && node.hasAttribute('data-japan-auction-price-jpy') ? [node] : nested;
    const primary = rubPrimary ? [...node.querySelectorAll('.ac-price')] : [], style = primary.length === 1 ? getComputedStyle(primary[0]) : null;
    const unknown = [...node.querySelectorAll('[data-japan-power-unknown="true"]')];
    return {id: ids.length === 1 ? ids[0] : null, priceNodes: prices.length,
      priceAttribute: prices[0]?.getAttribute('data-japan-auction-price-jpy') ?? null,
      priceText: prices[0]?.textContent ?? null, powerPhase: node.getAttribute('data-japan-power-phase'),
      unknownMarkers: unknown.length, unknownVisible: unknown.length === 1 && unknown[0].getClientRects().length > 0,
      unknownText: unknown.length === 1 ? unknown[0].textContent || '' : '',
      supplierMarkers: node.querySelectorAll('[data-japan-supplier-power="true"]').length,
      ...(rubPrimary ? {priceOnCard: prices.length === 1 && prices[0] === node, nestedSourcePriceNodes: nested.length,
        primaryPriceNodes: primary.length, primaryPriceText: primary[0]?.textContent ?? null,
        primaryPriceVisible: primary.length === 1 && primary[0].getClientRects().length > 0
          && style.display !== 'none' && style.visibility === 'visible' && Number(style.opacity) > 0,
        primaryPriceFontPx: style ? parseFloat(style.fontSize) : null,
        primaryPriceFontWeight: style ? Number(style.fontWeight) : null,
        visibleYenPrice: /[¥￥]|\bJPY\b/.test(node.innerText)} : {})};
  }), rubPrimary);
  try {
    const result = verifyJapanSourcePriceDomRows(rows, {rubPrimary});
    if (rubPrimary && onDisplay) onDisplay(verifyJapanRubPriceDisplayRows(rows));
    need(result.length === expectedCount, 'dom_count');
    return result;
  } catch (error) {
    if (rubPrimary && error?.rubPriceDisplayDiagnostic && onDisplayFailure) {
      try { onDisplayFailure(error.rubPriceDisplayDiagnostic); } catch { /* Diagnostics cannot replace the failed gate. */ }
    }
    throw error;
  }
}

/** Observe only the already rendered UI and its existing bounded SSR receipts.
 * This diagnostic does not authorize a request or replace any acceptance gate. */
export async function observeJapanSourcePriceReadiness(view, readSsrPageEvidence) {
  const unavailable = () => ({status: 'unavailable'});
  const [dom, sourceReadEvidence] = await Promise.all([
    Promise.resolve().then(() => view.evaluate(({selector}) => {
      const roots = document.querySelectorAll('main.ac-ajes-catalog'), root = roots.length === 1 ? roots[0] : null;
      const cards = [...(root?.querySelectorAll(selector) || [])], inspected = cards.slice(0, 48);
      const form = document.querySelector('form.ac-catalog-filter-panel');
      const selected = form?.querySelector('.ac-sidebar-sort input[name="sort"]')?.value;
      const count = root?.querySelector('[data-japan-loaded-count]');
      const integer = value => typeof value === 'string' && /^\d{1,7}$/.test(value) ? Number(value) : null;
      const status = count?.getAttribute('data-japan-count-status');
      const more = [...(root?.querySelectorAll('a.ac-catalog-more[role="button"]') || [])];
      let continuation = {controls: more.length};
      if (more.length === 1) try {
        const url = new URL(more[0].getAttribute('href'), location.origin), cursor = url.searchParams.get('after');
        const partitioned = /^j3\.([ku])\.([pt])\.([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.[a-f0-9]{64}\.[a-f0-9]{64}\.(-|[a-f0-9]{64})$/.exec(cursor || '');
        const power = partitioned
          ? [partitioned[0], partitioned[1], partitioned[3], partitioned[4], partitioned[5], partitioned[6]]
          : /^j2\.([ku])\.([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.[a-f0-9]{64}\.[a-f0-9]{64}\.(-|[a-f0-9]{64})$/.exec(cursor || '');
        const boundedPower = power && Number(power[2]) <= 1_000_000 && Number(power[3]) <= 48
          && Number(power[4]) >= 2 && Number(power[4]) <= 1_000_000
          && Number(power[4]) === integer(url.searchParams.get('page'))
          && (Number(power[3]) === 0 ? power[5] === '-' : power[5] !== '-');
        continuation = {...continuation, sameOrigin: url.origin === location.origin,
          sort: ['totalRub', 'totalRubDesc'].includes(url.searchParams.get('sort')) ? url.searchParams.get('sort') : null,
          page: integer(url.searchParams.get('page')), cursorPresent: Boolean(cursor),
          cursorVersion: /^j[123]\./.test(cursor || '') ? cursor.slice(0, 2) : null,
          powerPhase: /^j[23]\.[ku]\./.test(cursor || '') ? cursor[3] : null,
          sourcePartition: boundedPower && partitioned ? partitioned[2] : null,
          sourcePage: boundedPower ? Number(power[2]) : null,
          withinPageSkip: boundedPower ? Number(power[3]) : null};
      } catch { continuation.invalid = true; }
      const incomplete = [...(root?.querySelectorAll('p[role="status"]') || [])].some(node =>
        ['Показана часть автомобилей. Полный список пока недоступен.',
          'Показаны сохранённые автомобили. Полный список пока недоступен.']
          .includes((node.textContent || '').replace(/\s+/g, ' ').trim()));
      return {status: 'recorded', roots: roots.length, shown: cards.length, inspected: inspected.length,
        selectedSort: ['totalRub', 'totalRubDesc'].includes(selected) ? selected : null,
        power160Checked: form?.querySelector('input[name="powerTo"][value="160"]')?.checked === true,
        loadedCount: integer(count?.getAttribute('data-japan-loaded-count')),
        countStatus: ['exact', 'stale', 'bounded', 'source', 'partial', 'pending'].includes(status) ? status : null,
        knownPowerCards: inspected.filter(node => node.getAttribute('data-japan-power-phase') === 'known').length,
        unknownPowerCards: inspected.filter(node => node.getAttribute('data-japan-power-phase') === 'unknown').length,
        auctionPriceCards: inspected.filter(node => node.getAttribute('data-japan-auction-price-jpy') !== null
          ? node.querySelectorAll('[data-japan-auction-price-jpy]').length === 0
          : node.querySelectorAll('[data-japan-auction-price-jpy]').length === 1).length,
        incompleteNotice: incomplete, alerts: root?.querySelectorAll('[role="alert"]').length ?? 0, continuation};
    }, {selector: CARD})).catch(unavailable),
    Promise.resolve().then(() => readSsrPageEvidence(view, {page: 1, after: ''})).catch(unavailable),
  ]);
  return {checkedAt: new Date().toISOString(), dom, sourceReadEvidence};
}

export async function readJapanSourcePriceFirstPage(view, {sort, previousCursor, progress, readSsrPageEvidence, rubPrimary = false, onDisplay}) {
  const diagnostic = {sort, beforeWait: await observeJapanSourcePriceReadiness(view, readSsrPageEvidence)};
  progress.firstPageReadiness ??= []; progress.firstPageReadiness.push(diagnostic);
  try {
    // The URL/control can update before the result. Keep the existing 24-card,
    // changed-cursor and DOM-value gates even when the observation is incomplete.
    await view.waitForFunction(({sort, previousCursor}) => {
      const root = document.querySelector('main.ac-ajes-catalog');
      const href = root?.querySelector('a.ac-catalog-more[role="button"]')?.getAttribute('href');
      try { const query = new URL(href, location.origin).searchParams;
        return query.get('sort') === sort && query.get('after')?.startsWith('j2.') && query.get('after') !== previousCursor
          && root.querySelectorAll('article.ac-catalog-card,article.ac-catalog-list-row').length === 24; }
      catch { return false; }
    }, {sort, previousCursor}, {timeout: 60_000});
    return await readJapanSourcePriceDomRows(view, 24, sort, {rubPrimary, onDisplay,
      onDisplayFailure: value => { diagnostic.rubPriceDisplayFailure = value; }});
  } catch (error) {
    diagnostic.failure = {timeout: error?.name === 'TimeoutError',
      observation: await observeJapanSourcePriceReadiness(view, readSsrPageEvidence)};
    throw error;
  }
}

/** Verify the source order in the same bounded visitor journey, preserving
 * known-before-unknown phases. Both directions include their actual page-two
 * response; a price restart inside a phase at the page boundary must fail. */
export async function runJapanSourcePriceOrderBrowser({context, report, read, capture, onStage, onPage,
  verifyPage, verifyFullPage, verifyPowerPage, verifyVehiclePolicy, pageReadEvidence, readSsrPageEvidence,
  observeResponse = () => {}}) {
  need(report.countAcceptance === JAPAN_SOURCE_COUNT_ACCEPTANCE && report.japanSourcePriceOrderRequired === true,
    'profile');
  const rubPrimary = report.japanRubPriceDisplayRequired === true;
  const countOptions = {auctionDatabaseLabel: true, numericCountLabel: report.japanNumericCountRequired === true,
    numericLabelOnly: report.japanNumericLabelOnlyRequired === true};
  const progress = report.checks.priceSortProgress = {phase: 'navigate', explicitApiReads: 0};
  const pages = [], counts = [], checks = [];
  const view = await context.newPage(); onPage(view); let errors = 0;
  view.on('pageerror', () => { errors++; });
  await view.setViewportSize({width: 1440, height: 1000});
  onStage('stability_source_price_plain_count');
  const initialResponse = await view.goto(ORIGIN + '/cars/japan?' + new URLSearchParams({city: CITY}),
    {waitUntil: 'domcontentloaded', timeout: 90_000});
  need(initialResponse?.status() === 200 && japanPriceSortSelectionUrl(view.url(), {power: false}), 'document');
  const count = async power => {
    const query = japanSourcePriceCountApi({power, countOnly: false});
    need(progress.explicitApiReads < 2, 'read_limit'); progress.explicitApiReads++;
    const received = await read(japanSourcePriceCountApi({power}));
    progress.countStatus = received.status;
    need(received.status === 200 && received.data?.ok === true && received.data.total === null
      && received.data.countIncomplete === true && Array.isArray(received.data.items) && received.data.items.length === 0,
    'count_response');
    const summary = verifyJapanSourceCountSummary(received.data.countSummary, {query, positive: true, fresh: true});
    const ui = await readVisibleSourceCount(view, summary, 24, query, countOptions);
    const value = {selection: power ? 'power160' : 'plain', query, summary, ui,
      independentCount: true, queryHashVerified: true, admittedTotal: null};
    counts.push(value); progress.counts = counts; return value;
  };
  await count(false);
  onStage('stability_source_price_power_count');
  await selectJapanPowerBeforePriceSort(view, progress);
  const powerCount = await count(true);
  need(counts[0].summary.sourceCountProof.requestedQueryHash !== powerCount.summary.sourceCountProof.requestedQueryHash
    && counts[0].summary.sourceCountProof.sourceQueryHash === powerCount.summary.sourceCountProof.sourceQueryHash,
  'power_count_query');
  for (const sort of ['totalRubDesc', 'totalRub']) {
    onStage(sort === 'totalRubDesc' ? 'stability_source_price_desc' : 'stability_source_price_asc');
    const previousHref = await view.locator('main.ac-ajes-catalog a.ac-catalog-more[role="button"]').getAttribute('href');
    const previousCursor = previousHref ? new URL(previousHref, ORIGIN).searchParams.get('after') : null;
    await selectJapanPriceSort(view, sort, progress, {sourcePriceOrder: true});
    const display = {};
    const before = await readJapanSourcePriceFirstPage(view, {sort, previousCursor, progress, readSsrPageEvidence,
      rubPrimary, onDisplay: value => { display.initial = value; }});
    verifyJapanSourcePriceRows(before, sort);
    const firstPage = verifyJapanSourcePriceFreshReceipts(await readSsrPageEvidence(view, {page: 1, after: ''}), {ssr: true});
    const catalog = view.locator('main.ac-ajes-catalog'), more = catalog.locator('a.ac-catalog-more[role="button"]');
    need(await more.count() === 1, 'append_control');
    const cursor = japanSourcePriceContinuation(await more.getAttribute('href'), {sort});
    const cursorProof = checkedJapanSourceCountCursor(cursor);
    const initialCount = await readVisibleSourceCount(view, powerCount.summary, 24, powerCount.query, countOptions);
    Object.assign(progress, {phase: 'append', sort, cursor, beforeIdsSha256: hash(JSON.stringify(before.map(row => row.id))), firstPage});
    onStage(sort === 'totalRubDesc' ? 'stability_source_price_desc_append' : 'stability_source_price_asc_append');
    const requestedAt = Date.now();
    const pending = view.waitForResponse(response => {
      try { return response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/catalog/search'
        && japanSourcePriceContinuation(response.url(), {sort, expectedCursor: cursor}) === cursor; }
      catch { return false; }
    }, {timeout: 60_000});
    pending.catch(() => {}); await more.click(); const response = await pending;
    const received = {status: response.status(), data: await response.json().catch(() => null),
      headers: await response.allHeaders(), requestedAt, receivedAt: Date.now(), durationMs: Date.now() - requestedAt};
    observeResponse(received); progress.appendStatus = received.status;
    const next = received.data;
    const observation = verifyPage(next, received.status); verifyFullPage(next);
    verifyPowerPage(next, 2, {countAcceptance: JAPAN_SOURCE_COUNT_ACCEPTANCE, query: response.url()});
    need(next.page === 2 && next.pageSize === 24 && next.items.length === 24 && next.total === null && next.countSummary === null,
      'append_page');
    const nextPage = verifyJapanSourcePriceFreshReceipts(pageReadEvidence(next), {reads: next.reads, observedAt: next.observedAt});
    if (next.hasMore) {
      const following = checkedJapanSourceCountCursor(next.nextCursor, 3);
      need(following.version === 'j2' && following.queryHash === cursorProof.queryHash
        && following.evidenceEpoch === cursorProof.evidenceEpoch
        && (!cursor.startsWith('j2.u.') || next.nextCursor.startsWith('j2.u.')), 'next_cursor');
    } else need(next.nextCursor === null, 'next_cursor');
    const after = await readJapanSourcePriceDomRows(view, 48, sort,
      {rubPrimary, onDisplay: value => { display.final = value; },
        onDisplayFailure: value => { progress.rubPriceDisplayFailure = {sort, phase: 'append', ...value}; }});
    const append = verifyJapanSourcePriceAppend({before, items: next.items, after, sort});
    const finalCount = await readVisibleSourceCount(view, powerCount.summary, 48, powerCount.query, countOptions);
    need(japanPriceSortSelectionUrl(view.url(), {sort})
      && await catalog.getByRole('alert').count() === 0, 'append_selection');
    checks.push({sort, status: received.status, ...append, firstPage: {...firstPage, shown: 24},
      nextPage: {...nextPage, ...observation, shown: 24}, cursor, continuationCursor: cursor,
      sameFilter: true, followedEmittedCursor: true, initialCount, finalCount,
      ...(rubPrimary ? {rubPriceDisplay: display} : {})});
    progress.checks = checks; pages.push(next); verifyVehiclePolicy([next]);
    await capture(view, 'japan-source-price-' + (sort === 'totalRubDesc' ? 'descending' : 'ascending') + '-append-desktop');
  }
  need(errors === 0 && progress.explicitApiReads === 2 && checks.length === 2, 'complete');
  report.checks.priceSort = {contract: JAPAN_SOURCE_PRICE_ORDER_CONTRACT, selectedThroughUi: true, city: CITY, powerTo: 160,
    directions: ['totalRubDesc', 'totalRub'], priceBasis: 'source_FINISH_JPY', priceOrderScope: 'source_order_within_power_lanes_across_append',
    sourcePriceOrderAcrossPages: true, globalDeliveredPriceOrderClaimed: false, powerLanesReordered: false,
    counts, countRequestedQueryChangesWithPower: true, countSourceQueryPreservedWithPower: true,
    ...(rubPrimary ? {priceDisplay: JAPAN_RUB_PRICE_DISPLAY_CONTRACT} : {}),
    explicitApiReads: 2, ordinaryAppendRequests: 2,
    liveExhaustiveScan: false, pageErrors: errors, checks};
  report.checks.countDisplay = {loadedCounts: [24, 24, 24, 48, 24, 48],
    visibleAfterEverySelection: true, appendUpdatesLoadedCount: true, supplierCountNotPresentedAsExact: true,
    broadCountVisible: true, powerCountBoundToNewQuery: true};
  report.japanPriceSortPassed = true; report.japanCountDisplayPassed = true; report.japanSourcePriceOrderPassed = true;
  if (rubPrimary) report.japanRubPriceDisplayPassed = true;
  progress.phase = 'complete'; await view.close(); onPage(null); return pages;
}

function requiredFinalProofs(report) {
  const options = {auctionDatabaseLabel: report.japanSourcePriceOrderRequired === true,
    numericCountLabel: report.japanNumericCountRequired === true,
    numericLabelOnly: report.japanNumericLabelOnlyRequired === true};
  return {
    ...(report.japanSourceCountRequired === true
      ? {japanSourceCountPassed: japanSourceCountAcceptancePassed(report, options)} : {}),
    ...(report.japanA4Power160ContinuationRequired === true
      ? {japanA4Power160ContinuationPassed: japanA4Power160ContinuationAcceptancePassed(report, options)} : {}),
    ...(report.japanSourcePriceOrderRequired === true
      ? {japanSourcePriceOrderPassed: japanSourcePriceOrderAcceptancePassed(report)} : {}),
    ...(report.japanRubPriceDisplayRequired === true
      ? {japanRubPriceDisplayPassed: japanRubPriceDisplayAcceptancePassed(report)} : {}),
    ...(report.japanCrossoverPower160Required === true
      ? {japanCrossoverPower160Passed: japanCrossoverAcceptancePassed(report)} : {}),
    ...(report.japanCatalogUiRequired === true
      ? {japanCatalogUiPassed: japanCatalogUiAcceptancePassed(report)} : {}),
  };
}

/** Keep the common, real final-validation timestamp. Closing Chromium is not
 * another observation and must not silently age an already sealed proof. */
export function validateJapanBrowserFinalProofs(report, requiredGates) {
  const proofs = requiredFinalProofs(report);
  for (const [flag, passed] of Object.entries(proofs)) report[flag] = passed;
  report.checks.finalProofValidation = {checkedAt: report.checkedAt, proofs};
  report.passed = !report.error && Number.isFinite(Date.parse(report.checkedAt))
    && requiredGates.every(flag => report[flag] === true) && Object.values(proofs).every(Boolean);
  return report.passed;
}

/** The two COUNTs and all six UI observations are one bound proof. If COUNT
 * expires during a later successful journey, repeat that existing bounded UI
 * scenario once; never replace dates in old DOM observations or relax TTL. */
export async function finalizeJapanSourcePriceProof({report, requiredGates, rerun, health, now = Date.now}) {
  const stamp = () => {
    const value = now(); need(Number.isSafeInteger(value) && value >= 0, 'final_clock');
    report.checkedAt = new Date(value).toISOString(); return value;
  };
  const checked = stamp(), proofs = requiredFinalProofs(report), counts = report.checks.priceSort?.counts;
  const expired = report.japanSourcePriceOrderRequired === true && Array.isArray(counts) && counts.length === 2
    && counts.every((value, index) => value?.selection === (index ? 'power160' : 'plain')
      && value.summary?.stale === false && Number.isFinite(Date.parse(value.summary.observedAt))
      && Date.parse(value.summary.observedAt) <= checked
      && value.summary.sourceCountProof?.sourceObservedAt === value.summary.observedAt)
    ? counts.filter(value => checked - Date.parse(value.summary.observedAt) >= 30 * 60_000)
      .map(value => ({selection: value.selection, observedAt: value.summary.observedAt,
        ageMs: checked - Date.parse(value.summary.observedAt)})) : [];
  const priorPassed = !report.error && requiredGates.every(flag => report[flag] === true);
  const otherProofsPassed = Object.entries(proofs).every(([flag, passed]) => flag === 'japanSourcePriceOrderPassed' || passed);
  if (priorPassed && otherProofsPassed && expired.length && !report.checks.priceSortFreshnessRecheck) {
    need(typeof rerun === 'function' && typeof health === 'function', 'final_recheck');
    const recheck = report.checks.priceSortFreshnessRecheck = {version: 1,
      kind: 'japan-source-price-freshness-recheck-v1', reason: 'count_proof_expired_before_final_validation',
      attempts: 1, detectedAt: report.checkedAt, expiredCounts: expired,
      priorProofSha256: hash(JSON.stringify(report.checks.priceSort)),
      explicitCountReadLimit: 2, ordinaryAppendRequestLimit: 2, status: 'running'};
    report.japanSourcePriceOrderPassed = false;
    try {
      await rerun();
      await health();
      stamp();
      recheck.status = 'completed'; recheck.finishedAt = report.checkedAt;
    } catch (error) {
      report.japanSourcePriceOrderPassed = false; report.passed = false;
      stamp(); recheck.status = 'failed'; recheck.finishedAt = report.checkedAt;
      throw error;
    }
  }
  return validateJapanBrowserFinalProofs(report, requiredGates);
}
