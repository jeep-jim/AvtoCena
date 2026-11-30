import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

// There is intentionally no live-origin mode. Every request is either served by
// this local fixture, fulfilled with fixed data, or blocked and fails the test.
const out = 'artifacts/japan-sanctions-guide';
const diagnosticBaseRuntime = '199f2ecbd145bf54f85714fdcec78de0b0d02b40';
const diagnosticActions = [];
const diagnosticTouchSessions = new WeakMap();
const diagnosticLastMobileTrigger = new WeakMap();
const traceAction = (name, details = {}) => diagnosticActions.push({name, at: Date.now(), ...details});
const buildOnly = process.argv.includes('--build-only');
const require = createRequire(import.meta.url);
fs.mkdirSync(out, {recursive: true});
const report = {
  passed: false, browserVerified: false, mode: 'local-fixture',
  diagnostic: true, diagnosticBaseRuntime,
  startedAt: new Date().toISOString(), cases: [],
};
const save = () => fs.writeFileSync(`${out}/results.json`, JSON.stringify(report, null, 2) + '\n');
let server, browser;
let currentCase;

const nextFixture = {
  name: 'local-next-anchor',
  setup(b) {
    b.onResolve({filter: /^next\/(navigation|link)$/}, args => ({path: args.path, namespace: 'next-fixture'}));
    b.onLoad({filter: /.*/, namespace: 'next-fixture'}, args => ({
      loader: 'js', resolveDir: process.cwd(),
      contents: args.path.endsWith('navigation')
        ? `const router={prefetch(href){(window.__fixturePrefetches ||= []).push(href);},push(href){location.assign(href);},replace(href){location.replace(href);}};export const useRouter=()=>router;export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);`
        : `import React from 'react';export default function Link({href,children,prefetch,scroll,replace,...props}){return React.createElement('a',{...props,href},children);}`,
    }));
  },
};

// Diagnostic-only bundle instrumentation. Production files stay byte-identical.
// Each original handler executes once with its original event and return value.
const pointerDiagnostics = {
  name: 'sanctions-pointer-diagnostics',
  setup(b) {
    b.onLoad({filter: /[\\/]useTapActivation\.ts$/}, args => {
      let source = fs.readFileSync(args.path, 'utf8');
      const replaceOnce = (from, to) => {
        assert.equal(source.split(from).length - 1, 1, 'exact diagnostic hook source: ' + from);
        source = source.replace(from, to);
      };
      replaceOnce('export function createTapActivation(getScrollY = () => window.scrollY) {',
        'let diagnosticTapSequence = 0;\nexport function createTapActivation(getScrollY = () => window.scrollY) {\n  const diagnosticTapId = ++diagnosticTapSequence;');
      replaceOnce('  return {\n    onPointerDownCapture', '  const handlers = {\n    onPointerDownCapture');
      replaceOnce('  };\n}\n\nexport function useTapActivation()', `  };
  return Object.fromEntries(Object.entries(handlers).map(([name, handler]) => [name, (event) => {
    const before = {...gesture};
    const scrollBefore = getScrollY();
    try {
      return handler(event);
    } finally {
      const trace = typeof window === 'undefined' ? undefined : window.__sanctionsPointerTrace;
      trace?.record('guard', {
        guardId: diagnosticTapId, handler: name, event: trace.event(event),
        before, after: {...gesture}, scrollBefore, scrollAfter: getScrollY(),
      });
    }
  }]));
}

export function useTapActivation()`);
      return {contents: source, loader: 'ts', resolveDir: path.dirname(args.path)};
    });
    b.onLoad({filter: /[\\/]JapanSanctionsGuide\.tsx$/}, args => {
      let source = fs.readFileSync(args.path, 'utf8');
      const replaceOnce = (from, to) => {
        assert.equal(source.split(from).length - 1, 1, 'exact diagnostic guide source: ' + from);
        source = source.replace(from, to);
      };
      replaceOnce('    setOpen(true);', `    window.__sanctionsPointerTrace?.record('guide-set-open', {
      event: window.__sanctionsPointerTrace.event(event), variant,
    });
    setOpen(true);`);
      replaceOnce('onClose={() => setOpen(false)}', `onClose={() => {
      window.__sanctionsPointerTrace?.record('guide-set-closed', {variant, stack: new Error('guide close call').stack});
      setOpen(false);
    }}`);
      return {contents: source, loader: 'tsx', resolveDir: path.dirname(args.path)};
    });
  },
};

async function installPointerTrace(page) {
  await page.addInitScript(() => {
    const entries = [], errors = [];
    let sequence = 0, dropped = 0;
    const describe = node => {
      if (!node) return null;
      if (node === window) return {kind: 'window'};
      if (node === document) return {kind: 'document'};
      if (!(node instanceof Element)) return {kind: node.nodeName || typeof node};
      return {tag: node.tagName.toLowerCase(), id: node.id || undefined,
        className: typeof node.className === 'string' ? node.className : undefined,
        role: node.getAttribute('role'), label: node.getAttribute('aria-label'),
        expanded: node.getAttribute('aria-expanded'), sanctionsTrigger: node.getAttribute('data-japan-sanctions-trigger'),
        card: node.closest('[data-fixture-card]')?.getAttribute('data-fixture-card') || null,
        sheet: Boolean(node.closest('.ac-public-sheet-backdrop')), connected: node.isConnected};
    };
    const describeEvent = event => {
      if (!event) return null;
      const native = event.nativeEvent || event;
      return {type: event.type, target: describe(event.target), currentTarget: describe(event.currentTarget),
        nativeTarget: describe(native.target), nativeCurrentTarget: describe(native.currentTarget),
        phase: event.eventPhase, nativePhase: native.eventPhase,
        isPrimary: event.isPrimary, pointerId: event.pointerId, pointerType: event.pointerType,
        clientX: event.clientX, clientY: event.clientY, pageX: event.pageX, pageY: event.pageY,
        buttons: event.buttons, button: event.button, detail: event.detail, key: event.key,
        isTrusted: event.isTrusted, timeStamp: event.timeStamp, defaultPrevented: event.defaultPrevented,
        propagationStopped: typeof event.isPropagationStopped === 'function' ? event.isPropagationStopped() : undefined,
        firesTouchEvents: native.sourceCapabilities?.firesTouchEvents,
        targetHasPointerCapture: Number.isFinite(event.pointerId) && typeof event.target?.hasPointerCapture === 'function'
          ? event.target.hasPointerCapture(event.pointerId) : undefined,
        touches: native.touches ? Array.from(native.touches, p => ({id: p.identifier, x: p.clientX, y: p.clientY})) : undefined,
        changedTouches: native.changedTouches ? Array.from(native.changedTouches, p => ({id: p.identifier, x: p.clientX, y: p.clientY})) : undefined,
        path: typeof native.composedPath === 'function' ? native.composedPath().slice(0, 7).map(describe) : undefined};
    };
    const record = (kind, details = {}) => {
      try {
        if (entries.length >= 10000) { dropped++; return; }
        entries.push({sequence: ++sequence, at: Date.now(), performanceNow: performance.now(), kind,
          scrollX, scrollY, activeElement: describe(document.activeElement),
          rootOverflow: document.documentElement?.style.overflow,
          bodyOverflow: document.body?.style.overflow, ...details});
      } catch (error) { errors.push(String(error)); }
    };
    window.__sanctionsPointerTrace = {event: describeEvent, record,
      snapshot: () => ({timeOrigin: performance.timeOrigin, dropped, errors, entries})};
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture',
      'touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'dblclick',
      'focusin', 'focusout', 'keydown', 'keyup', 'scroll']) {
      window.addEventListener(type, e => record('native-capture', {event: describeEvent(e)}), {capture: true, passive: true});
      window.addEventListener(type, e => record('native-bubble', {event: describeEvent(e)}), {capture: false, passive: true});
    }
    let previousDialogs = 0;
    new MutationObserver(mutations => {
      const dialogs = document.querySelectorAll('[role="dialog"]').length;
      if (dialogs !== previousDialogs) {
        record('portal-dialog-count', {before: previousDialogs, after: dialogs});
        previousDialogs = dialogs;
      }
      for (const mutation of mutations) {
        if (mutation.type === 'attributes' && mutation.attributeName === 'aria-expanded'
          && mutation.target.hasAttribute('data-japan-sanctions-trigger')) {
          record('trigger-expanded-change', {target: describe(mutation.target), before: mutation.oldValue,
            after: mutation.target.getAttribute('aria-expanded')});
        }
      }
    }).observe(document, {childList: true, subtree: true, attributes: true,
      attributeFilter: ['aria-expanded'], attributeOldValue: true});
    record('trace-installed');
  });
}

async function savePointerTrace(page, result) {
  const file = `${result.width}-${result.theme}-pointer-trace.json`;
  const trace = await page.evaluate(() => window.__sanctionsPointerTrace?.snapshot() || null);
  fs.writeFileSync(`${out}/${file}`, JSON.stringify({kind: 'japan-sanctions-pointer-diagnostic-v1',
    baseRuntime: diagnosticBaseRuntime, width: result.width, theme: result.theme,
    actions: diagnosticActions, trace}, null, 2) + '\n');
  result.pointerTrace = file;
}

async function bundle() {
  await build({
    entryPoints: ['tests/browser/japan-sanctions-guide-fixture.tsx'], bundle: true,
    format: 'iife', platform: 'browser', jsx: 'automatic',
    tsconfig: 'apps/web/tsconfig.json', outfile: `${out}/fixture.js`,
    loader: {'.module.css': 'local-css'}, plugins: [nextFixture, pointerDiagnostics],
    // Match the existing catalog-sidebar fixture: no server environment leaks into the browser.
    define: {'process.env.NODE_ENV': '"production"', 'process.env': '{}'},
  });
  const layouts = ['apps/web/app/layout.tsx', 'apps/web/app/(public)/layout.tsx']
    .map(file => ({file, text: fs.readFileSync(file, 'utf8')}));
  const imports = layouts.flatMap(({file, text}) => [...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)]
    .map(match => path.resolve(path.dirname(file), match[1])));
  const inline = layouts.flatMap(({text}) => [...text.matchAll(/const (?:publicUiCorrections|publicPageFixes) = `([\s\S]*?)`;/g)]
    .map(match => match[1])).join('\n');
  const fontPath = require.resolve('@fontsource-variable/onest/wght.css');
  const fontCss = fs.readFileSync(fontPath, 'utf8').replace(/url\((['"]?)\.\/files\//g, 'url($1/fixture-fonts/');
  const css = await postcss([
    tailwindcss({content: [
      'apps/web/components/catalog/**/*.{ts,tsx}', 'apps/web/components/ui/**/*.tsx',
      'tests/browser/japan-sanctions-guide-fixture.tsx',
    ]}), autoprefixer,
  ]).process(fontCss + '\n' + imports.map(file => fs.readFileSync(file, 'utf8')).join('\n') + '\n' + inline,
    {from: 'apps/web/app/globals.css'});
  fs.writeFileSync(`${out}/app.css`, css.css);
  return path.join(path.dirname(fontPath), 'files');
}

function pageHtml() {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>document.documentElement.dataset.theme=new URLSearchParams(location.search).get('theme')||'light'</script><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"><link rel="icon" href="data:,"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`;
}
const illustration = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520"><rect width="800" height="520" fill="#526273"/><path d="M145 335 195 253 280 210H510L606 283 665 314V370H136V337Z" fill="#bcc9d4"/><path d="M222 264 292 225H491L556 280H214Z" fill="#344250"/><circle cx="244" cy="366" r="41" fill="#252c35"/><circle cx="571" cy="366" r="41" fill="#252c35"/><text x="400" y="95" font-size="24" text-anchor="middle" fill="white" font-family="sans-serif">Тестовая карточка</text></svg>`;

async function startServer(fontDirectory) {
  server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://fixture.local');
    if (url.pathname === '/cars') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(pageHtml()); return;
    }
    if (url.pathname === '/fixture-car.svg') {
      res.setHeader('Content-Type', 'image/svg+xml'); res.end(illustration); return;
    }
    const asset = ['/fixture.js', '/fixture.css', '/app.css'].includes(url.pathname)
      ? path.join(out, path.basename(url.pathname))
      : url.pathname.startsWith('/fixture-fonts/')
        ? path.join(fontDirectory, path.basename(url.pathname)) : null;
    if (asset && fs.existsSync(asset)) {
      res.setHeader('Content-Type', asset.endsWith('.css') ? 'text/css' : asset.endsWith('.js') ? 'application/javascript' : 'font/woff2');
      res.end(fs.readFileSync(asset)); return;
    }
    res.writeHead(404); res.end('Fixture route not found');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

const sheetName = 'Санкции и исключения';
const triggerName = 'Санкции: условия и исключения';
const searchName = 'Поиск марки, модели или кода кузова';
const normalize = value => value.replace(/\s+/g, ' ').trim();

async function fitWithinViewport(page, dialog) {
  const geometry = await dialog.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const table = el.querySelector('[data-sanctions-reference]');
    return {
      left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
      clientWidth: el.clientWidth, scrollWidth: el.scrollWidth,
      tableWidth: table.getBoundingClientRect().width, tableScrollWidth: table.scrollWidth,
      viewportWidth: innerWidth, viewportHeight: innerHeight,
      rootWidth: document.documentElement.scrollWidth,
      parentIsBody: el.closest('.ac-public-sheet-backdrop')?.parentElement === document.body,
      rootOverflow: document.documentElement.style.overflow, bodyOverflow: document.body.style.overflow,
    };
  });
  assert.ok(geometry.left >= -1 && geometry.right <= geometry.viewportWidth + 1, 'sheet stays within viewport');
  assert.ok(geometry.top >= -1 && geometry.bottom <= geometry.viewportHeight + 1, 'sheet fits vertically');
  assert.ok(geometry.scrollWidth <= geometry.clientWidth + 1, 'sheet has no horizontal overflow');
  assert.ok(geometry.tableScrollWidth <= Math.ceil(geometry.tableWidth) + 1, 'table wraps its longest body codes');
  assert.ok(geometry.rootWidth <= geometry.viewportWidth + 1, 'document has no horizontal overflow');
  assert.equal(geometry.parentIsBody, true, 'real PublicSheet portal escapes the card anchor');
  assert.equal(geometry.rootOverflow, 'hidden');
  assert.equal(geometry.bodyOverflow, 'hidden');
  return geometry;
}

// Control 3: every mobile tap and grip swipe uses one public CDP session.
// Real hit-tested coordinates and native touch events; no synthetic DOM click.
async function getDiagnosticTouchSession(page) {
  const context = page.context();
  const existing = diagnosticTouchSessions.get(context)?.[0];
  if (existing) return existing;
  const session = await context.newCDPSession(page);
  diagnosticTouchSessions.set(context, [session]);
  traceAction('nativeTouch:session-created');
  return session;
}

async function nativeTouchTap(page, x, y) {
  const session = await getDiagnosticTouchSession(page);
  traceAction('nativeTouch:tap-start', {x, y});
  await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
  traceAction('nativeTouch:tap-start-replied');
  await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  traceAction('nativeTouch:tap-end-replied');
}

async function nativeLocatorTap(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'native tap target has visible bounds');
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  assert.equal(await locator.evaluate((node, point) => {
    const hit = node.ownerDocument.elementFromPoint(point.x, point.y);
    return hit === node || node.contains(hit);
  }, {x, y}), true, 'native tap hit-tests the actual target without bypass');
  await nativeTouchTap(page, x, y);
}

async function recoveryProbe(page, result, mobile) {
  const trigger = diagnosticLastMobileTrigger.get(page);
  if (!mobile || !trigger) { result.recoveryProbe = {attempted: false}; return; }
  const state = () => page.evaluate(() => {
    const trace = window.__sanctionsPointerTrace?.snapshot();
    return {url: location.href, dialogs: document.querySelectorAll('[role="dialog"]').length,
      clicks: trace?.entries.filter(row => row.kind === 'native-capture' && row.event?.type === 'click').length || 0,
      guideOpens: trace?.entries.filter(row => row.kind === 'guide-set-open').length || 0,
      lastTraceSequence: trace?.entries.at(-1)?.sequence || 0};
  });
  const probe = {attempted: true, input: 'original-playwright-locator-tap', before: await state()};
  result.recoveryProbe = probe;
  traceAction('recoveryProbe:original-locator-tap-start');
  try {
    await trigger.tap({timeout: 5_000});
    traceAction('recoveryProbe:original-locator-tap-finished');
    try {
      await page.getByRole('dialog', {name: sheetName, exact: true}).waitFor({state: 'visible', timeout: 1_000});
    } catch (error) { probe.dialogWaitError = String(error); }
  } catch (error) { probe.inputError = String(error); }
  probe.after = await state();
  traceAction('recoveryProbe:recorded', {dialogs: probe.after.dialogs, clicks: probe.after.clicks});
  // Diagnostic evidence only: caller rethrows the original failure unchanged.
}

async function openGuide(page, trigger, mobile) {
  traceAction('openGuide:start', {mobile});
  if (mobile) diagnosticLastMobileTrigger.set(page, trigger);
  await trigger.scrollIntoViewIfNeeded();
  traceAction('openGuide:scrolled');
  await trigger.focus();
  traceAction('openGuide:focused');
  const url = page.url();
  traceAction('openGuide:input-start', {mobile});
  if (mobile) await nativeLocatorTap(page, trigger); else await trigger.click();
  traceAction('openGuide:input-finished', {mobile});
  const dialog = page.getByRole('dialog', {name: sheetName, exact: true});
  await dialog.waitFor({state: 'visible'});
  traceAction('openGuide:dialog-visible');
  await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'dialog');
  assert.equal(page.url(), url, 'badge click must not follow the containing native anchor');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(await dialog.getAttribute('aria-modal'), 'true');
  return dialog;
}

async function expectClosed(page, trigger, previousOverflow) {
  traceAction('expectClosed:start');
  await page.getByRole('dialog', {name: sheetName, exact: true}).waitFor({state: 'hidden'});
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await trigger.evaluate(el => document.activeElement === el), true, 'dismissal returns keyboard focus to trigger');
  assert.deepEqual(await page.evaluate(() => [document.documentElement.style.overflow, document.body.style.overflow]), previousOverflow,
    'closing restores the original page scroll state');
  traceAction('expectClosed:passed');
}

async function swipeGrip(page, context) {
  traceAction('swipeGrip:start');
  const grip = page.getByLabel('Потяните вниз, чтобы закрыть', {exact: true});
  assert.equal(await grip.isVisible(), true, 'mobile uses the unchanged shared sheet grip');
  const box = await grip.boundingBox();
  assert.ok(box && box.y >= 0);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const session = await getDiagnosticTouchSession(page);
  traceAction('swipeGrip:shared-session-selected', {x, y});
  try {
    const point = dy => [{x, y: y + dy, radiusX: 5, radiusY: 5, force: 1}];
    traceAction('swipeGrip:touchStart-send');
    await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: point(0)});
    traceAction('swipeGrip:touchStart-replied');
    for (const dy of [32, 64, 96, 128, 160]) {
      traceAction('swipeGrip:touchMove-send', {dy});
      await session.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: point(dy)});
      traceAction('swipeGrip:touchMove-replied', {dy});
      await page.waitForTimeout(30);
    }
    traceAction('swipeGrip:touchEnd-send');
    await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    traceAction('swipeGrip:touchEnd-replied');
  } finally {
    // Control: keep the touch input session alive until its context closes.
    traceAction('swipeGrip:session-retained-until-context-close');
  }
}

async function runCase(origin, width, theme) {
  diagnosticActions.length = 0;
  traceAction('case:start', {width, theme});
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: {width, height: mobile ? 900 : 1000}, deviceScaleFactor: 1,
    hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const page = await context.newPage();
  await installPointerTrace(page);
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(30_000);
  const apiRequests = [], blockedRequests = [], errors = [], navigations = [];
  const result = {width, theme, passed: false, screenshots: []};
  currentCase = result;
  report.cases.push(result);
  page.on('pageerror', error => errors.push(String(error)));
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations.push(frame.url()); });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) {
      blockedRequests.push({kind: 'external', url: request.url()}); await route.abort('blockedbyclient'); return;
    }
    if (url.pathname.startsWith('/api/')) {
      apiRequests.push({method: request.method(), path: url.pathname, query: url.search});
      if (request.method() === 'GET' && url.pathname === '/api/catalog/rates') {
        await route.fulfill({json: {rates: [{currency: 'JPY', effectiveRate: 0.6, previousEffectiveRate: 0.6, rateSource: 'cbr', rateDate: '2026-11-30', previousRateDate: '2026-11-27'}]}}); return;
      }
      if (request.method() === 'GET' && url.pathname === '/api/catalog/saved-previews') {
        const previews = Object.fromEntries((url.searchParams.get('ids') || '').split(',').filter(Boolean).map(id => [id, null]));
        await route.fulfill({json: {previews}}); return;
      }
      blockedRequests.push({kind: 'unexpected-api', path: url.pathname}); await route.abort('blockedbyclient'); return;
    }
    if (['/cars', '/fixture.js', '/fixture.css', '/app.css', '/fixture-car.svg'].includes(url.pathname)
      || /^\/fixture-fonts\/[^/]+\.woff2$/.test(url.pathname)) {
      await route.continue(); return;
    }
    blockedRequests.push({kind: 'unexpected-local', path: url.pathname}); await route.abort('blockedbyclient');
  });
  if (typeof context.routeWebSocket === 'function') await context.routeWebSocket('**/*', socket => {
    blockedRequests.push({kind: 'websocket', url: socket.url()}); socket.close();
  });
  const screenshot = async name => {
    const file = `${width}-${theme}-${name}.png`;
    await page.screenshot({path: `${out}/${file}`, fullPage: name === 'cards-closed'});
    result.screenshots.push(file);
  };
  try {
    await page.goto(`${origin}/cars?theme=${theme}`, {waitUntil: 'networkidle'});
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator('[data-fixture-card]');
    assert.equal(await cards.locator('.ac-catalog-card').count(), 4, 'all four real cards survive their unchanged price/publication gates');
    for (const key of ['seller-sanctions', 'calculated-sanctions', 'seller-sold', 'calculated-sold']) {
      const card = page.locator(`[data-fixture-card="${key}"]`);
      const text = normalize(await card.innerText());
      assert.match(text, key.startsWith('seller') ? /600 000\s*₽/ : /2 186 000\s*₽/, 'price is retained');
      assert.match(text, /Оценка 4.5/, 'auction grade is retained');
      const restricted = key.endsWith('sanctions');
      assert.equal(await card.getByRole('button', {name: triggerName, exact: true}).count(), restricted ? 1 : 0);
      if (restricted) assert.doesNotMatch(text, /Лот продан/); else assert.match(text, /Лот продан/);
      assert.equal(await card.locator('a[data-intent-prefetch="true"]').count(), 1, 'real card link remains present');
    }
    const sellerCard = page.locator('[data-fixture-card="seller-sanctions"]');
    const supplierPower = sellerCard.locator('[data-japan-supplier-power="true"]');
    assert.equal(await supplierPower.count(), 1, 'source horsepower appears once');
    assert.equal((normalize(await sellerCard.innerText()).match(/88 л\.с\./g) || []).length, 1, 'no repeated horsepower above the price');
    assert.equal(await supplierPower.evaluate(el => Boolean(el.closest('article').querySelector('.ac-price').compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)), true,
      'the retained horsepower chip follows the price');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await screenshot('cards-closed');

    // Initial rates/saved-preview reads belong to the real cards. The guide must
    // add none, and fixture routing cannot silently proxy a supplier request.
    assert.ok(apiRequests.some(request => request.path === '/api/catalog/saved-previews'));
    assert.ok(apiRequests.some(request => request.path === '/api/catalog/rates'));
    const initialApiCount = apiRequests.length;
    const originalUrl = page.url(), initialNavigations = navigations.length;
    const previousOverflow = await page.evaluate(() => [document.documentElement.style.overflow, document.body.style.overflow]);
    const initialCardTexts = await cards.allInnerTexts();
    const trigger = sellerCard.getByRole('button', {name: triggerName, exact: true});
    assert.ok(await trigger.evaluate(el => Boolean(el.closest('a[href]'))), 'badge is exercised inside the actual card anchor');
    const dialog = await openGuide(page, trigger, mobile);
    result.geometry = await fitWithinViewport(page, dialog);
    assert.match(await dialog.locator('[data-sanctions-description]').innerText(), /гибрид/);
    const table = dialog.locator('[data-sanctions-reference]');
    assert.equal(await table.locator('tbody tr').count(), 36);
    assert.equal(await table.locator('tbody th[scope="rowgroup"]').count(), 8);
    const bodyCodes = await table.locator('tbody td:last-child > span').allTextContents();
    assert.equal(bodyCodes.length, 75);
    assert.equal(new Set(bodyCodes.map(code => code.replace(/,$/, '').trim())).size, 75);
    assert.equal(await table.getByText('MM53S,', {exact: true}).count(), 1, 'source transcription is preserved');
    assert.equal(await table.getByText('GOLV VARIANT', {exact: true}).count(), 1);
    assert.match(await dialog.innerText(), /Совпадение кода кузова не подтверждает разрешение на экспорт/);
    await screenshot(mobile ? 'sheet-mobile' : 'modal-desktop');

    const search = dialog.getByRole('searchbox', {name: searchName, exact: true});
    await search.fill('3aa gydla');
    assert.equal(await table.locator('tbody tr').count(), 1, 'code search ignores case, whitespace and hyphen');
    assert.match(await table.innerText(), /AUDI[\s\S]*A3[\s\S]*3AA-GYDLA/);
    await search.fill('ma37s');
    assert.equal(await table.locator('tbody tr').count(), 1);
    assert.match(await table.innerText(), /SUZUKI[\s\S]*SOLIO[\s\S]*MA37S/);
    await screenshot('code-search');
    await search.fill('NO-MATCH-TEST');
    assert.equal(await table.locator('tbody tr').count(), 0);
    assert.match(await dialog.getByRole('status').innerText(), /Совпадений в таблице нет/);
    await search.clear();
    assert.equal(await table.locator('tbody tr').count(), 36);

    const close = dialog.getByRole('button', {name: 'Закрыть санкции и исключения', exact: true});
    const lastLink = dialog.getByRole('link', {name: 'Классификация гибридов', exact: true});
    const pageY = await page.evaluate(() => scrollY);
    await lastLink.focus();
    assert.ok(await dialog.evaluate(el => el.scrollTop > 0), 'keyboard focus scrolls through the long table');
    assert.equal(await page.evaluate(() => scrollY), pageY, 'table scroll does not move the locked document');
    await fitWithinViewport(page, dialog);
    await screenshot('table-bottom');
    await page.keyboard.press('Tab');
    assert.equal(await close.evaluate(el => el === document.activeElement), true, 'Tab wraps to the first dialog control');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await lastLink.evaluate(el => el === document.activeElement), true, 'Shift+Tab wraps to the last dialog control');
    await page.keyboard.press('Escape');
    await expectClosed(page, trigger, previousOverflow);

    await trigger.press('Enter');
    await dialog.waitFor({state: 'visible'});
    assert.equal(await table.locator('tbody tr').count(), 36, 'reopening resets only the local search');
    assert.equal(page.url(), originalUrl, 'Enter on badge does not activate its parent link');
    if (mobile) await nativeTouchTap(page, 4, 4); else await page.mouse.click(4, 4);
    await expectClosed(page, trigger, previousOverflow);

    await trigger.press('Space');
    await dialog.waitFor({state: 'visible'});
    assert.equal(page.url(), originalUrl, 'Space on badge does not activate its parent link');
    await close.click();
    await expectClosed(page, trigger, previousOverflow);

    if (mobile) {
      // Exercise the portal while it still belongs to the real SellerPrice
      // capture handlers. A completed drag must not poison the next tap.
      await openGuide(page, trigger, true);
      await swipeGrip(page, context);
      await expectClosed(page, trigger, previousOverflow);
      await openGuide(page, trigger, true);
      await nativeLocatorTap(page, dialog.getByRole('searchbox', {name: searchName, exact: true}));
      await nativeLocatorTap(page, close);
      await expectClosed(page, trigger, previousOverflow);
    }

    const calculatedTrigger = page.locator('[data-fixture-card="calculated-sanctions"]').getByRole('button', {name: triggerName, exact: true});
    const calculatedDialog = await openGuide(page, calculatedTrigger, mobile);
    assert.match(await calculatedDialog.locator('[data-sanctions-description]').innerText(), /1 900 см³/);
    await screenshot('calculated-guide');
    await page.keyboard.press('Escape');
    await expectClosed(page, calculatedTrigger, previousOverflow);

    const detailTrigger = page.locator('[data-fixture-detail] [data-japan-sanctions-trigger="detail"]');
    const detailDialog = await openGuide(page, detailTrigger, mobile);
    assert.equal(await detailDialog.locator('[data-sanctions-reference] tbody tr').count(), 36);
    await screenshot('detail-guide');
    if (mobile) await swipeGrip(page, context); else await page.keyboard.press('Escape');
    await expectClosed(page, detailTrigger, previousOverflow);

    assert.deepEqual(await cards.allInnerTexts(), initialCardTexts, 'opening/searching/closing never changes card prices, status or power');
    assert.equal(page.url(), originalUrl);
    assert.equal(navigations.length, initialNavigations, 'no card navigation occurred');
    assert.deepEqual(await page.evaluate(() => window.__fixturePrefetches || []), [], 'auction badge interactions do not prefetch detail URLs');
    assert.equal(apiRequests.length, initialApiCount, 'guide open/search/close adds zero API requests');
    assert.deepEqual(blockedRequests, [], 'no unexpected source, external or local requests');
    assert.deepEqual(errors, []);
    Object.assign(result, {
      passed: true, realCatalogCard: true, realCatalogPriceVariants: ['seller', 'calculated'],
      soldHiddenWithSanctions: true, soldPreservedWithoutSanctions: true,
      duplicatePowerAbsent: true, cardLinkPreserved: true, cardNavigationPrevented: true,
      rows: 36, codes: 75, brands: 8, codeSearch: true, unknownCodeEmptyState: true,
      focusTrap: true, focusRestored: true, escape: true, backdrop: true, closeButton: true,
      mobileGripSwipe: mobile ? true : 'not-applicable',
      mobileCardGripSwipe: mobile ? true : 'not-applicable', detailGuide: true,
      verticalTableScroll: true, horizontalOverflow: false,
      initialApiRequests: apiRequests, interactionApiRequests: 0,
      supplierRequests: 0, externalRequests: 0, blockedRequests, pageErrors: errors,
    });
  } catch (error) {
    Object.assign(result, {error: String(error?.stack || error), apiRequests, blockedRequests, pageErrors: errors});
    await screenshot('failure').catch(() => {});
    await recoveryProbe(page, result, mobile).catch(probeError => { result.recoveryProbeError = String(probeError); });
    throw error;
  } finally {
    traceAction('case:finished', {passed: result.passed});
    await savePointerTrace(page, result);
    save(); await context.close();
    diagnosticTouchSessions.delete(context);
    diagnosticLastMobileTrigger.delete(page);
  }
}

try {
  const fontDirectory = await bundle();
  report.bundleBuilt = true;
  if (buildOnly) {
    report.status = 'built-not-browser-verified';
    console.log(JSON.stringify({bundleBuilt: true, browserVerified: false, passed: false, report: `${out}/results.json`}));
  } else {
    const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
    const origin = await startServer(fontDirectory);
    browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox']});
    for (const width of [390, 1440]) for (const theme of ['light', 'dark']) await runCase(origin, width, theme);
    assert.equal(report.cases.length, 4);
    report.passed = true; report.browserVerified = true; report.status = 'passed';
    console.log(JSON.stringify({passed: true, browserVerified: true, cases: report.cases.length, report: `${out}/results.json`}));
  }
} catch (error) {
  report.error = String(error?.stack || error);
  report.failedCase = currentCase ? {width: currentCase.width, theme: currentCase.theme} : null;
  throw error;
} finally {
  report.finishedAt = new Date().toISOString(); save();
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
