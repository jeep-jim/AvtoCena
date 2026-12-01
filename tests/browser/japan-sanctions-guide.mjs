import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

// There is intentionally no live-origin mode. Every request is either served by
// this local fixture, fulfilled with fixed data, or blocked and fails the test.
const out = 'artifacts/japan-sanctions-guide';
const buildOnly = process.argv.includes('--build-only');
const require = createRequire(import.meta.url);
fs.mkdirSync(out, {recursive: true});
const report = {
  passed: false, browserVerified: false, mode: 'local-fixture',
  runtimeSha: null, runtimeTree: null,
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
        ? `import {useSyncExternalStore} from 'react';const subscribe=notify=>{window.addEventListener('fixture-route-commit',notify);return()=>window.removeEventListener('fixture-route-commit',notify);};const route=()=>location.pathname+location.search;const useRoute=()=>useSyncExternalStore(subscribe,route,route);const router={prefetch(href){(window.__fixturePrefetches ||= []).push(href);},push(href){location.assign(href);},replace(href){location.replace(href);}};export const useRouter=()=>router;export const usePathname=()=>{useRoute();return location.pathname;};export const useSearchParams=()=>{useRoute();return new URLSearchParams(location.search);};`
        : `import React from 'react';export default function Link({href,children,prefetch,scroll,replace,...props}){return React.createElement('a',{...props,href},children);}`,
    }));
  },
};

async function bundle() {
  await build({
    entryPoints: ['tests/browser/japan-sanctions-guide-fixture.tsx'], bundle: true,
    format: 'iife', platform: 'browser', jsx: 'automatic',
    tsconfig: 'apps/web/tsconfig.json', outfile: `${out}/fixture.js`,
    loader: {'.module.css': 'local-css'}, plugins: [nextFixture],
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
      'apps/web/components/layout/RoutePreloader.tsx',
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
const brandLogoPath = /^\/brand-logos\/local\/(light|dark)\/(audi|honda|mazda|mitsubishi|nissan|suzuki|mercedes-benz|volkswagen)\.png$/;

async function startServer(fontDirectory) {
  server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://fixture.local');
    if (url.pathname === '/cars') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(pageHtml()); return;
    }
    if (url.pathname === '/fixture-car.svg') {
      res.setHeader('Content-Type', 'image/svg+xml'); res.end(illustration); return;
    }
    if (brandLogoPath.test(url.pathname)) {
      const file = path.join('apps/web/public', url.pathname.slice(1));
      if (!fs.existsSync(file)) { res.writeHead(404); res.end('Missing brand logo'); return; }
      res.setHeader('Content-Type', 'image/png'); res.end(fs.readFileSync(file)); return;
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

async function openGuide(page, trigger, mobile) {
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const url = page.url();
  if (mobile) await trigger.tap(); else await trigger.click();
  const dialog = page.getByRole('dialog', {name: sheetName, exact: true});
  await dialog.waitFor({state: 'visible'});
  await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'dialog');
  assert.equal(page.url(), url, 'badge click must not follow the containing native anchor');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(await dialog.getAttribute('aria-modal'), 'true');
  await expectNoRouteLoader(page);
  return dialog;
}

async function expectNoRouteLoader(page) {
  // The real header starts its delayed indicator at 100ms. Let that deadline
  // pass so a capture-phase false navigation cannot hide behind a quick check.
  await page.waitForTimeout(160);
  assert.equal(await page.locator('.ac-route-loader').getAttribute('aria-hidden'), 'true', 'local sanctions controls do not start route loading');
  assert.equal(await page.evaluate(() => window.__fixtureRouteLoaderShown), 0);
}

async function inspectBrandLogos(dialog, theme) {
  const brands = dialog.locator('[data-sanctions-brand]');
  assert.equal(await brands.count(), 8);
  const proof = [];
  for (let index = 0; index < 8; index++) {
    const brand = brands.nth(index), logo = brand.locator('img');
    await brand.scrollIntoViewIfNeeded();
    await logo.waitFor({state: 'visible'});
    await logo.evaluate(img => img.complete && img.naturalWidth > 0 ? undefined : new Promise((resolve, reject) => {
      img.addEventListener('load', resolve, {once: true});
      img.addEventListener('error', () => reject(new Error('Brand logo failed to load')), {once: true});
    }));
    const item = await brand.evaluate(el => {
      const img = el.querySelector('img'), label = el.querySelector('[data-sanctions-brand-name]');
      const image = img.getBoundingClientRect(), name = label.getBoundingClientRect();
      return {name: label.textContent, src: img.getAttribute('src'), width: img.naturalWidth,
        nameBelowLogo: name.top >= image.bottom - 1, labelSize: parseFloat(getComputedStyle(label).fontSize),
        imageFitsCell: image.width <= el.getBoundingClientRect().width + 1};
    });
    assert.ok(item.src.startsWith(`/brand-logos/local/${theme}/`));
    assert.ok(item.width > 0 && item.nameBelowLogo && item.imageFitsCell);
    assert.ok(item.labelSize <= 11, 'brand name is a small caption below its logo');
    proof.push(item);
  }
  await dialog.evaluate(el => { el.scrollTop = 0; });
  return proof;
}

async function expectClosed(page, trigger, previousOverflow) {
  await page.getByRole('dialog', {name: sheetName, exact: true}).waitFor({state: 'hidden'});
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await trigger.evaluate(el => document.activeElement === el), true, 'dismissal returns keyboard focus to trigger');
  assert.deepEqual(await page.evaluate(() => [document.documentElement.style.overflow, document.body.style.overflow]), previousOverflow,
    'closing restores the original page scroll state');
}

async function swipeGrip(page, context) {
  const grip = page.getByLabel('Потяните вниз, чтобы закрыть', {exact: true});
  assert.equal(await grip.isVisible(), true, 'mobile uses the unchanged shared sheet grip');
  const box = await grip.boundingBox();
  assert.ok(box && box.y >= 0);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const session = await context.newCDPSession(page);
  try {
    const point = dy => [{x, y: y + dy, radiusX: 5, radiusY: 5, force: 1}];
    await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: point(0)});
    for (const dy of [32, 64, 96, 128, 160]) {
      await session.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: point(dy)});
      await page.waitForTimeout(30);
    }
    await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  } finally { await session.detach(); }
  // Separate the next native tap from the completed swipe gesture.
  await page.waitForTimeout(400);
}

async function runCase(origin, width, theme) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: {width, height: mobile ? 900 : 1000}, deviceScaleFactor: 1,
    hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const page = await context.newPage();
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
      || brandLogoPath.test(url.pathname)
      || /^\/fixture-fonts\/[^/]+\.woff2$/.test(url.pathname)) {
      await route.continue(); return;
    }
    blockedRequests.push({kind: 'unexpected-local', path: url.pathname}); await route.abort('blockedbyclient');
  });
  if (typeof context.routeWebSocket === 'function') await context.routeWebSocket('**/*', socket => {
    blockedRequests.push({kind: 'websocket', url: socket.url()}); socket.close();
  });
  const screenshot = async (name, additional = false) => {
    const file = `${width}-${theme}-${name}.png`;
    await page.screenshot({path: `${out}/${file}`, fullPage: name === 'cards-closed'});
    if (additional) result.normalNavigationScreenshot = file; else result.screenshots.push(file);
  };
  try {
    await page.goto(`${origin}/cars?theme=${theme}`, {waitUntil: 'networkidle'});
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('.ac-route-loader').getAttribute('aria-hidden'), 'true');
    await page.evaluate(() => {
      window.__fixtureRouteLoaderShown = 0;
      new MutationObserver(() => {
        if (document.querySelector('.ac-route-loader')?.getAttribute('aria-hidden') === 'false') window.__fixtureRouteLoaderShown++;
      }).observe(document.querySelector('.ac-route-loader'), {attributes: true, attributeFilter: ['aria-hidden']});
    });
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
    result.brandLogoProof = await inspectBrandLogos(dialog, theme);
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
    await expectNoRouteLoader(page);
    assert.equal(await table.locator('tbody tr').count(), 36, 'reopening resets only the local search');
    assert.equal(page.url(), originalUrl, 'Enter on badge does not activate its parent link');
    if (mobile) await page.touchscreen.tap(4, 4); else await page.mouse.click(4, 4);
    await expectClosed(page, trigger, previousOverflow);

    await trigger.press('Space');
    await dialog.waitFor({state: 'visible'});
    await expectNoRouteLoader(page);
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
      await dialog.getByRole('searchbox', {name: searchName, exact: true}).tap();
      await close.tap();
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

    // The opt-out belongs to the local button, never its containing card.
    // Model Next's client navigation only for this positive control: the real
    // document-capture handler runs before the link prevents a full-page load.
    // The earlier guide cases still use an ordinary anchor so accidental
    // navigation cannot be hidden by this fixture transport.
    const anchor = sellerCard.locator('a[data-intent-prefetch="true"]');
    const cardHref = await anchor.getAttribute('href');
    assert.ok(cardHref.startsWith('/cars/offer/'));
    await anchor.evaluate(el => el.addEventListener('click', event => {
      event.preventDefault();
      window.__fixtureClientNavigation = el.getAttribute('href');
    }, {once: true}));
    await anchor.click({position: {x: 10, y: 10}});
    assert.equal(await page.evaluate(() => window.__fixtureClientNavigation), cardHref);
    await page.waitForFunction(() => document.querySelector('.ac-route-loader')?.getAttribute('aria-hidden') === 'false');
    assert.ok(await page.evaluate(() => window.__fixtureRouteLoaderShown > 0));
    await screenshot('normal-card-navigation', true);
    await page.evaluate(href => {
      history.pushState({}, '', href);
      window.dispatchEvent(new Event('fixture-route-commit'));
    }, cardHref);
    assert.equal(page.url(), new URL(cardHref, origin).toString());
    await page.waitForFunction(() => document.querySelector('.ac-route-loader')?.getAttribute('aria-hidden') === 'true');
    Object.assign(result, {
      passed: true, realCatalogCard: true, realCatalogPriceVariants: ['seller', 'calculated'],
      soldHiddenWithSanctions: true, soldPreservedWithoutSanctions: true,
      duplicatePowerAbsent: true, cardLinkPreserved: true, cardNavigationPrevented: true,
      realRoutePreloader: true, sanctionsRouteLoaderAbsent: true, normalCardNavigationLoader: true,
      brandLogos: true, smallBrandLabels: true,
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
    throw error;
  } finally { save(); await context.close(); }
}

try {
  report.runtimeSha = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
  report.runtimeTree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], {encoding: 'utf8'}).trim();
  assert.match(report.runtimeSha, /^[0-9a-f]{40}$/);
  assert.match(report.runtimeTree, /^[0-9a-f]{40}$/);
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
