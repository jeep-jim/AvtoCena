import {fileURLToPath} from 'node:url';
import {JAPAN_MINI_RELATED_COUNT_PATH, JAPAN_MINI_RELATED_COUNT_OFFER_ID,
  japanMiniRelatedCountRequestScope} from './japan-mini-related-count-live.mjs';

export const SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT = 16 * 1024;
export const SHARING_RESTORATION_LIVE_DIAGNOSTIC_KIND = 'sharing-restoration-live-diagnostic-v1';
const ORIGIN = 'https://avtocena.com';
const MAIN = 'main.ac-offer-page[data-offer-id="' + JAPAN_MINI_RELATED_COUNT_OFFER_ID + '"]';
const PHASES = ['preconditions', 'launch', 'context', 'health', 'navigation', 'header', 'scroll', 'count', 'dom'];
const RESOURCE_TYPES = ['document', 'script', 'stylesheet', 'image', 'font', 'fetch', 'xhr', 'other'];
const SCOPES = ['document', 'asset', 'recommendations', 'public_bootstrap', 'supplier_image',
  'mutation', 'external', 'private', 'unrelated'];
const DOM_COUNTS = ['exactMainCount', 'headerCount', 'relatedLoaderCount', 'relatedMarketCount',
  'countLabelCount', 'busyLoadingCount'];
const DOM_FLAGS = ['exactLocation', 'headerVisible', 'headerIsMini', 'relatedLoaderVisible',
  'countLabelVisible', 'supplierUnavailable', 'offerUnavailable'];
const MAX_COUNT = 100_000;
const CAPTURE_TIMEOUT_MS = 500;
let activeSession;

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value)
  && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort());
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= MAX_COUNT;
const safeCount = value => count(value) ? value : null;
const safeFlag = value => typeof value === 'boolean' ? value : null;
const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value;
const need = value => { if (!value) throw Error('sharing_restoration_live_diagnostic_binding'); };
const counters = names => Object.fromEntries(names.map(name => [name, 0]));
const increment = (values, key) => { values[key] = Math.min(MAX_COUNT, values[key] + 1); };
const phase = (session, entry, name, completed = false) => {
  session.phase = name; session.phaseCompleted = completed;
  if (entry) { entry.phase = name; entry.phaseCompleted = completed; }
};

/** The sidecar has no authority to accept a release. All bindings come from the
 * exact original report and the controller's existing invocation. */
export function checkedSharingRestorationLiveDiagnostic(report, expected) {
  need(keys(report, ['version', 'kind', 'runtimeSha', 'nonceSha256', 'oracleSha256', 'generationManifestSha256',
    'mainReportSha256', 'mainReportBytes', 'mainReportCheckedAt', 'startedAt', 'finishedAt', 'failure', 'viewports'])
    && report.version === 1 && report.kind === SHARING_RESTORATION_LIVE_DIAGNOSTIC_KIND
    && revision(report.runtimeSha) && report.runtimeSha === expected.release
    && ['nonceSha256', 'oracleSha256', 'generationManifestSha256', 'mainReportSha256'].every(name =>
      digest(report[name]) && report[name] === expected[name])
    && Number.isSafeInteger(report.mainReportBytes) && report.mainReportBytes > 0 && report.mainReportBytes <= 64 * 1024
    && report.mainReportBytes === expected.mainReportBytes
    && ['startedAt', 'finishedAt', 'mainReportCheckedAt'].every(name => timestamp(report[name]))
    && Number.isFinite(expected.startedAt) && Number.isFinite(expected.finishedAt)
    && expected.startedAt <= Date.parse(report.startedAt)
    && Date.parse(report.startedAt) <= Date.parse(report.mainReportCheckedAt)
    && Date.parse(report.mainReportCheckedAt) <= Date.parse(report.finishedAt)
    && Date.parse(report.finishedAt) <= expected.finishedAt);
  const failure = report.failure;
  need(keys(failure, ['stage', 'phase', 'phaseCompleted', 'viewportWidth', 'timeout'])
    && ['preconditions', 'mini_related_390', 'mini_related_1440'].includes(failure.stage)
    && PHASES.includes(failure.phase) && typeof failure.phaseCompleted === 'boolean'
    && [null, 390, 1440].includes(failure.viewportWidth) && typeof failure.timeout === 'boolean'
    && Array.isArray(report.viewports) && report.viewports.length <= 2);
  for (const [index, row] of report.viewports.entries()) {
    need(keys(row, ['width', 'height', 'phase', 'phaseCompleted', 'documentStatus', 'exactLocation',
      'domCapture', 'dom', 'network']) && row.width === [390, 1440][index] && row.height === 850
      && PHASES.includes(row.phase) && typeof row.phaseCompleted === 'boolean'
      && (row.documentStatus === null || Number.isInteger(row.documentStatus) && row.documentStatus >= 100 && row.documentStatus <= 599)
      && (row.exactLocation === null || typeof row.exactLocation === 'boolean')
      && ['not-attempted', 'observer', 'snapshot', 'unavailable'].includes(row.domCapture)
      && keys(row.network, ['requests', 'failed', 'scopes'])
      && ['requests', 'failed'].every(name => keys(row.network[name], RESOURCE_TYPES) && Object.values(row.network[name]).every(count))
      && keys(row.network.scopes, SCOPES) && Object.values(row.network.scopes).every(count));
    need(row.dom === null ? ['not-attempted', 'unavailable'].includes(row.domCapture)
      : ['observer', 'snapshot'].includes(row.domCapture) && keys(row.dom, [...DOM_COUNTS, ...DOM_FLAGS])
        && DOM_COUNTS.every(name => row.dom[name] === null || count(row.dom[name]))
        && DOM_FLAGS.every(name => row.dom[name] === null || typeof row.dom[name] === 'boolean'));
  }
  const last = report.viewports.at(-1);
  need(last ? failure.viewportWidth === last.width && failure.phase === last.phase
    && failure.phaseCompleted === last.phaseCompleted
    : failure.viewportWidth === null);
  need(Buffer.byteLength(JSON.stringify(report)) <= SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT);
  return structuredClone(report);
}

function projectDom(value) {
  return {...Object.fromEntries(DOM_COUNTS.map(name => [name, safeCount(value?.[name])])),
    ...Object.fromEntries(DOM_FLAGS.map(name => [name, safeFlag(value?.[name])]))};
}

// This callback performs only synchronous DOM reads. It cannot navigate,
// fetch, read storage, return text, or expose request/header/body values.
function readSafeDom({selector, target}) {
  const nodes = document.querySelectorAll(selector), main = nodes[0];
  const header = main?.querySelector('header h1');
  const loader = main?.querySelector('[data-deferred-recommendations="related"]');
  const label = main?.querySelector('[data-related-section="market"] [data-japan-count-label]');
  const visible = node => Boolean(node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
  return {exactLocation: location.href === target, exactMainCount: nodes.length,
    headerCount: main?.querySelectorAll('header h1').length || 0, headerVisible: visible(header),
    headerIsMini: header?.textContent?.trim() === 'MINI',
    relatedLoaderCount: main?.querySelectorAll('[data-deferred-recommendations="related"]').length || 0,
    relatedLoaderVisible: visible(loader), relatedMarketCount: main?.querySelectorAll('[data-related-section="market"]').length || 0,
    countLabelCount: main?.querySelectorAll('[data-related-section="market"] [data-japan-count-label]').length || 0,
    countLabelVisible: visible(label), supplierUnavailable: Boolean(document.querySelector('[data-supplier-unavailable]')),
    offerUnavailable: Boolean(document.querySelector('.ac-unavailable-page')),
    busyLoadingCount: document.querySelectorAll('main[aria-busy="true"]').length};
}

function proxy(target, overrides) {
  return new Proxy(target, {get(value, name) {
    if (Object.hasOwn(overrides, name)) return overrides[name];
    const member = Reflect.get(value, name, value);
    return typeof member === 'function' ? member.bind(value) : member;
  }});
}

async function observedCall(session, entry, name, target, method, args) {
  phase(session, entry, name);
  const result = await Reflect.apply(target[method], target, args);
  phase(session, entry, name, true);
  return result;
}

async function captureBeforeClose(page, entry) {
  // Successful cases already supplied an original DOM observation. Do not add
  // another evaluation on that path or change its measured wait sequence.
  if (!page || entry.dom !== null) return;
  let timer;
  try {
    const unavailable = Symbol('unavailable');
    const result = await Promise.race([
      Promise.resolve().then(() => page.evaluate(readSafeDom, {selector: MAIN, target: ORIGIN + JAPAN_MINI_RELATED_COUNT_PATH}))
        .catch(() => unavailable),
      new Promise(resolve => { timer = setTimeout(() => resolve(unavailable), CAPTURE_TIMEOUT_MS); })
    ]);
    if (result === unavailable) { entry.domCapture = 'unavailable'; return; }
    entry.dom = projectDom(result); entry.domCapture = 'snapshot';
  } catch { entry.domCapture = 'unavailable'; }
  finally { clearTimeout(timer); }
}

function wrapPage(page, session, entry) {
  page.on('request', request => {
    try {
      const type = RESOURCE_TYPES.includes(request.resourceType()) ? request.resourceType() : 'other';
      increment(entry.network.requests, type);
      const scope = japanMiniRelatedCountRequestScope(request.url(), request.method(), request.resourceType());
      if (SCOPES.includes(scope)) increment(entry.network.scopes, scope);
    } catch { /* Diagnostics never alter a request or observer outcome. */ }
  });
  page.on('requestfailed', request => {
    try { increment(entry.network.failed, RESOURCE_TYPES.includes(request.resourceType()) ? request.resourceType() : 'other'); } catch {}
  });
  page.on('response', response => {
    try {
      const request = response.request();
      if (request.resourceType() === 'document' && request.isNavigationRequest() && request.frame() === page.mainFrame()) {
        const status = response.status();
        entry.documentStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
      }
    } catch {}
  });
  return proxy(page, {
    async goto(...args) {
      const result = await observedCall(session, entry, 'navigation', page, 'goto', args);
      try {
        const status = result?.status();
        entry.documentStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
        entry.exactLocation = page.url() === ORIGIN + JAPAN_MINI_RELATED_COUNT_PATH;
      } catch { /* An optional diagnostic read cannot replace this response. */ }
      return result;
    },
    locator(...args) {
      const locator = Reflect.apply(page.locator, page, args), selector = args[0];
      const name = selector === MAIN + ' header h1' ? 'header'
        : selector === MAIN + ' [data-deferred-recommendations="related"]' ? 'scroll'
          : selector === MAIN + ' [data-related-section="market"] [data-japan-count-label]' ? 'count' : null;
      if (!name) return locator;
      const method = name === 'scroll' ? 'scrollIntoViewIfNeeded' : 'waitFor';
      return proxy(locator, {[method]: (...values) => observedCall(session, entry, name, locator, method, values)});
    },
    async evaluate(...args) {
      if (args[1] !== MAIN) return Reflect.apply(page.evaluate, page, args);
      const result = await observedCall(session, entry, 'dom', page, 'evaluate', args);
      // The existing observer already read these fields. Retain only finite
      // identity flags/counts; never keep its title, href or count text.
      entry.dom = projectDom({exactLocation: result?.path === JAPAN_MINI_RELATED_COUNT_PATH,
        exactMainCount: result?.offerMainCount, headerCount: result?.titleCount,
        headerIsMini: result?.title === 'MINI', countLabelCount: result?.countLabelCount});
      entry.domCapture = 'observer';
      return result;
    }
  });
}

function wrapBrowser(browser, session) {
  return proxy(browser, {async newContext(...args) {
    const entry = {width: args[0]?.viewport?.width, height: args[0]?.viewport?.height,
      phase: 'context', phaseCompleted: false, documentStatus: null, exactLocation: null,
      domCapture: 'not-attempted', dom: null,
      network: {requests: counters(RESOURCE_TYPES), failed: counters(RESOURCE_TYPES), scopes: counters(SCOPES)}};
    // The unchanged observer opens exactly two contexts. An unexpected caller
    // still delegates normally; only its diagnostic will fail validation.
    if (session.viewports.length < 2) session.viewports.push(entry);
    phase(session, entry, 'context');
    const context = await Reflect.apply(browser.newContext, browser, args);
    phase(session, entry, 'health');
    let page;
    return proxy(context, {
      async newPage(...values) {
        page = await Reflect.apply(context.newPage, context, values);
        return wrapPage(page, session, entry);
      },
      async close(...values) {
        await captureBeforeClose(page, entry);
        return Reflect.apply(context.close, context, values);
      }
    });
  }});
}

/** Configure one observer invocation. The adapter is a separate module so the
 * original dynamic import cannot wait for its own still-running entry point. */
export function beginSharingRestorationLiveDiagnostics(playwrightModule) {
  if (activeSession) throw Error('sharing_restoration_live_diagnostic_active');
  const session = {playwrightModule: playwrightModule || 'playwright', startedAt: new Date().toISOString(),
    phase: 'preconditions', phaseCompleted: false, viewports: []};
  activeSession = session;
  return {snapshot: () => ({startedAt: session.startedAt, phase: session.phase,
    phaseCompleted: session.phaseCompleted, viewports: structuredClone(session.viewports)}),
  close: () => { if (activeSession === session) activeSession = undefined; }};
}

export const chromium = {async launch(...args) {
  const session = activeSession;
  if (!session) throw Error('sharing_restoration_live_diagnostic_inactive');
  phase(session, null, 'launch');
  const resolved = import.meta.resolve(session.playwrightModule);
  if (resolved.startsWith('file:') && [import.meta.url, new URL('./sharing-restoration-live.mjs', import.meta.url).href]
    .some(url => fileURLToPath(resolved) === fileURLToPath(url))) throw Error('sharing_restoration_live_adapter_recursion');
  const actual = await import(resolved);
  const browser = await Reflect.apply(actual.chromium.launch, actual.chromium, args);
  phase(session, null, 'launch', true);
  return wrapBrowser(browser, session);
}};
