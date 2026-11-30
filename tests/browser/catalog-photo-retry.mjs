import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const reportPath = process.env.JAPAN_PHOTO_RETRY_REPORT;
if (reportPath) assert.ok(path.isAbsolute(reportPath), 'report path must be absolute');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-photo-retry-'));
const completedWidths = [], checkNames = ['transientRecovery', 'persistentFailureBound',
  'sourceChangeCancellation', 'unmountCancellation', 'exactUrl', 'noExternalRequests',
  'protectedPhotoPreserved', 'lazyLoadRecovery'];
const recoveryCheckNames = ['preHydrationFailure', 'manualRetry', 'decodedPreview', 'onlineBound'];
let passed = false, caseCount = 0, recoveryCaseCount = 0, browser, server, unexpectedRequests = 0;
function writeReport() {
  const report = {version: 1, kind: 'japan-photo-retry-browser-v1', passed,
    widths: [...completedWidths], caseCount,
    checks: Object.fromEntries(checkNames.map(name => [name, passed])), recoveryCaseCount,
    recoveryChecks: Object.fromEntries(recoveryCheckNames.map(name => [name, passed]))};
  if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', {mode: 0o600});
  return report;
}
writeReport();
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#557799"/></svg>';
async function until(check, message) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(10);
  }
  assert.fail(message);
}
async function fixtureReady(page, errors, label) {
  try {
    await until(() => page.evaluate(() => window.__photoRetryFixture?.ready === true), label);
  } catch (error) {
    const bootstrap = await page.evaluate(() => ({readyState: document.readyState,
      fixturePresent: Boolean(window.__photoRetryFixture), fixtureReady: window.__photoRetryFixture?.ready === true,
      rootPresent: Boolean(document.getElementById('root')), rootChildren: document.getElementById('root')?.childElementCount ?? 0,
      scriptCount: document.querySelectorAll('script[src]').length})).catch(() => ({pageUnavailable: true}));
    console.error(JSON.stringify({observation: 'fixture_bootstrap_failed', label, bootstrap,
      pageErrors: errors.slice(0,5).map(message => message.replace(/https?:\/\/\S+/g, '[url]').slice(0,300))}));
    throw error;
  }
}
const state = page => page.evaluate(() => {
  const image = document.querySelector('#photo-cover img[data-photo-primary]');
  return {images: image ? 1 : 0, placeholder: Boolean(document.querySelector('#photo-cover [data-photo-failure]')),
    visible: Boolean(image && getComputedStyle(image).visibility !== 'hidden'),
    decoded: Boolean(image?.complete && image.naturalWidth > 0),
    src: image?.getAttribute('src') ?? null, scheduled: Boolean(image?.dataset.photoRetried),
    errors: window.__photoRetryFixture.errors, loads: window.__photoRetryFixture.loads};
});
const configure = (page, value) => page.evaluate(next => window.__photoRetryFixture.configure(next), value);

try {
  // Render the real card media, overlays and link without unrelated price reads.
  const mockNext = {name: 'next', setup(builder) {
    builder.onResolve({filter: /^next\/(link|navigation)$|(?:^|\/)useSavedCalculationPreview$|(?:^|\/)CatalogPrice$/}, args => ({path: args.path, namespace: 'mock-next'}));
    builder.onLoad({filter: /.*/, namespace: 'mock-next'}, args => ({contents: args.path === 'next/link'
      ? `import React from 'react';export default function Link({prefetch,...props}){return React.createElement('a',props)}`
      : args.path.endsWith('useSavedCalculationPreview') ? `export const useSavedCalculationPreview=()=>undefined;`
      : args.path.endsWith('CatalogPrice') ? `import React from 'react';export const CatalogPrice=()=>React.createElement('span',null,'84 500 ₽');`
      : `export const usePathname=()=>typeof window==='undefined'?'/':window.location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof window==='undefined'?'':window.location.search);export const useRouter=()=>({push:()=>{},replace:()=>{},prefetch:()=>{}});`,
      loader: 'jsx', resolveDir: process.cwd()}));
  }};
  await build({entryPoints: ['tests/browser/catalog-photo-retry-fixture.tsx'], bundle: true,
    format: 'iife', platform: 'browser', jsx: 'automatic', tsconfig: 'apps/web/tsconfig.json',
    outfile: path.join(temporary, 'fixture.js'), define: {'process.env.NODE_ENV': '"production"', 'process.env': '{}'}, plugins: [mockNext]});
  await build({stdin: {contents: `import React from 'react';import {renderToString} from 'react-dom/server';import {PhotoRetryFixture} from './tests/browser/catalog-photo-retry-fixture';export const render=initial=>renderToString(React.createElement(PhotoRetryFixture,{initial}));`, resolveDir: process.cwd()},
    bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic', tsconfig: 'apps/web/tsconfig.json',
    outfile: path.join(temporary, 'fixture-server.cjs'), define: {'process.env.NODE_ENV': '"production"', 'process.env': '{}'}, plugins: [mockNext]});
  const renderFixture = createRequire(import.meta.url)(path.join(temporary, 'fixture-server.cjs')).render;
  const hydrationSource = 'https://7.tru.ru/img/fixture_early_gallery&w=320';
  const hydrationInitial = {mode: 'gallery', src: hydrationSource, shown: true};
  const serializedMarkup = renderFixture(hydrationInitial);
  // Standalone React 18 escapes this raw-text style's selector; Next's compiled
  // renderer preserves its quotes. Match that exact gallery style for hydration.
  const hydratedMarkup = serializedMarkup.replace(
    /<style>(@media\(max-width:639px\)\{\.ac-offer-page button\[aria-label=&quot;Открыть фотографии автомобиля&quot;\][^<]*)<\/style>/,
    (_tag, css) => `<style>${css.replace('[aria-label=&quot;Открыть фотографии автомобиля&quot;]', '[aria-label="Открыть фотографии автомобиля"]')}</style>`);
  assert.notEqual(hydratedMarkup, serializedMarkup, 'normalize only the known React 18 gallery style serialization');
  const utilities = await postcss([tailwindcss({content: [
    'tests/browser/catalog-photo-retry-fixture.tsx', 'apps/web/components/catalog/CatalogCover.tsx',
    'apps/web/components/catalog/CatalogCard.tsx', 'apps/web/components/catalog/FavoriteToggle.tsx',
    'apps/web/components/catalog/CatalogSelectionContext.tsx',
    'apps/web/components/catalog/RecoverablePhoto.tsx', 'apps/web/components/catalog/VehicleGallery.tsx',
    'apps/web/components/catalog/PhotoBrowser.tsx']})]).process('@tailwind base;@tailwind components;@tailwind utilities;', {from: undefined});
  const appCss = utilities.css + 'body{margin:16px;color:#223;background:#eef;--ac-surface-2:#e7eaf0;--ac-muted:#68758a}#photo-cover{width:320px;height:240px}#photo-cover[data-mode=gallery]{width:min(100%,900px);height:auto}#photo-cover[data-mode=card]{width:min(320px,calc((100vw - 44px)/2));height:auto}#photo-cover[data-mode=list]{width:100%;height:auto}';
  const javascript = fs.readFileSync(path.join(temporary, 'fixture.js'));
  const moduleCss = fs.readFileSync(path.join(temporary, 'fixture.css'));
  server = http.createServer((request, response) => {
    if (request.url === '/fixture.js') {
      response.writeHead(200, {'content-type': 'application/javascript'}); response.end(javascript); return;
    }
    if (request.url === '/app.css' || request.url === '/fixture.css') {
      response.writeHead(200, {'content-type': 'text/css'}); response.end(request.url === '/app.css' ? appCss : moduleCss); return;
    }
    if (!['/', '/hydrate'].includes(request.url)) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    const hydrate = request.url === '/hydrate';
    response.end('<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"><div id="root">'
      + (hydrate ? hydratedMarkup : '') + '</div>' + (hydrate ? `<script>window.__photoRetryInitial=${JSON.stringify(hydrationInitial)};window.__photoRetryHydrate=true;</script>` : '')
      + '<script defer src="/fixture.js"></script></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_BIN || undefined,
    args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync']});

  for (const width of [1440, 390]) {
    for (const scenario of ['transient', 'persistent', 'source-change', 'unmount', 'protected', 'lazy']) {
      const context = await browser.newContext({viewport: {width, height: 900}, serviceWorkers: 'block'});
      const page = await context.newPage(), errors = [], targets = new Map();
      page.on('pageerror', error => errors.push(error.message));
      const source = scenario === 'protected' ? '/api/catalog/photo/fixture?url=fixture&market=china'
        : `https://7.tru.ru/img/fixture_${scenario.replaceAll('-', '_')}&w=320`;
      const requested = scenario === 'protected' ? origin + source + '&view=card' : source;
      const replacement = 'https://8.ajes.com/img/fixture_replacement&w=320';
      const initial = {count: 0, failures: scenario === 'persistent' ? Infinity : 1, urls: []};
      const next = {count: 0, failures: 0, urls: []};
      targets.set(requested, initial);
      if (scenario === 'source-change') targets.set(replacement, next);
      await page.route('**/*', async route => {
        const request = route.request(), url = request.url();
        if (request.method() === 'GET' && ['/', '/fixture.js', '/fixture.css', '/app.css'].some(path => origin + path === url)) return route.continue();
        const target = request.method() === 'GET' && request.resourceType() === 'image' ? targets.get(url) : null;
        if (!target) { unexpectedRequests++; return route.abort('blockedbyclient'); }
        // These exact fake AJ-shaped requests never leave Playwright. A source
        // URL, query or host change is blocked and fails the fixture.
        target.count++; target.urls.push(url);
        if (target.count <= target.failures) return route.abort('failed');
        return route.fulfill({status: 200, contentType: 'image/svg+xml',
          headers: {'cache-control': 'no-store'}, body: svg});
      });
      try {
        await page.addInitScript(() => { Math.random = () => 0; });
        await page.clock.install({time: new Date('2026-11-26T10:00:00.000Z')});
        await page.goto(origin + '/', {waitUntil: 'load'});
        await fixtureReady(page, errors, 'fixture mounted');
        await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10);
        await configure(page, {src: source, shown: true, eager: scenario !== 'lazy', belowFold: scenario === 'lazy'});
        if (scenario === 'lazy') {
          await page.clock.runFor(16);
          assert.equal(await page.locator('#photo-cover img').getAttribute('loading'), 'lazy');
          assert.equal(initial.count, 0, 'below-fold image is not eagerly fetched');
          await page.evaluate(() => document.getElementById('photo-cover').scrollIntoView());
        }
        await until(async () => (await state(page)).errors >= 1, 'initial locally aborted image reached CatalogCover');
        const failed = await state(page);
        console.log(JSON.stringify({width, scenario, observation: 'initial_failure', requests: initial.count,
          images: failed.images, placeholder: failed.placeholder}));
        assert.equal(failed.images, 1, 'transient direct-image failure must retain the image for its bounded retry');
        assert.equal(failed.placeholder, true, 'show a useful status while retrying');
        assert.equal(failed.visible, false, 'hide the broken image icon and raw alternative text');
        assert.equal(failed.scheduled, true);
        assert.equal(failed.src, scenario === 'protected' ? source + '&view=card' : source);

        if (scenario === 'source-change') {
          await configure(page, {src: replacement});
          await until(async () => (await state(page)).decoded, 'replacement photo decoded');
          await page.clock.runFor(120_000);
          assert.equal(initial.count, 1, 'replaced source has no stale retry');
          assert.equal(next.count, 1); assert.equal((await state(page)).src, replacement);
        } else if (scenario === 'unmount') {
          await configure(page, {shown: false});
          await page.clock.runFor(120_000);
          assert.equal(initial.count, 1, 'unmounted photo has no stale retry');
          assert.equal((await state(page)).images, 0);
        } else {
          await page.clock.runFor(14_999);
          assert.equal(initial.count, 1, 'first retry is not early');
          await page.clock.runFor(1);
          await until(async () => initial.count === 2 && (scenario === 'persistent'
            ? (await state(page)).errors >= 2 : (await state(page)).decoded), 'first bounded retry completed');
          if (scenario === 'persistent') {
            assert.equal((await state(page)).placeholder, true);
            await page.clock.runFor(34_999);
            assert.equal(initial.count, 2, 'second retry is not early');
            await page.clock.runFor(1);
            await until(async () => initial.count === 3 && (await state(page)).placeholder,
              'persistent failure stops after two retries');
            assert.equal((await state(page)).images, 1, 'retain the exact image element for explicit user recovery');
            assert.equal((await state(page)).visible, false);
            await page.clock.runFor(120_000);
            assert.equal(initial.count, 3, 'no unbounded retries');
          } else {
            assert.equal((await state(page)).placeholder, false);
            await page.clock.runFor(120_000);
            assert.equal(initial.count, 2, 'successful photo does not retry again');
            assert.equal((await state(page)).decoded, true);
          }
        }
        assert.deepEqual(initial.urls, Array(initial.count).fill(requested), 'same exact URL, no cache-buster or source replacement');
        assert.deepEqual(next.urls, Array(next.count).fill(replacement));
        assert.equal(unexpectedRequests, 0, 'all non-fixture requests are forbidden');
        assert.deepEqual(errors, []);
        caseCount++;
        console.log(JSON.stringify({width, scenario, passed: true, imageRequests: initial.count,
          replacementRequests: next.count, externalRequests: 0}));
      } finally { await context.close(); }
    }
    for (const scenario of ['pre-hydration', 'manual', 'preview', 'online']) {
      const context = await browser.newContext({viewport: {width, height: 900}, serviceWorkers: 'block'});
      const page = await context.newPage(), errors = [], targets = new Map();
      page.on('pageerror', error => errors.push(error.message));
      const medium = scenario === 'pre-hydration' ? hydrationSource : `https://7.tru.ru/img/fixture_${scenario}&w=320`;
      const original = medium.replace('&w=320', '');
      const second = 'https://8.ajes.com/img/fixture_compact&w=320';
      const primary = {count: 0, failures: scenario === 'pre-hydration' ? 1 : Infinity, urls: []};
      const thumbnail = {count: 0, failures: 0, urls: []};
      const compactThumbnail = {count: 0, failures: Infinity, urls: []};
      if (['preview', 'online'].includes(scenario)) {
        targets.set(medium, thumbnail); targets.set(original, primary);
      } else targets.set(medium, primary);
      if (scenario === 'preview') targets.set(second, compactThumbnail);
      let releaseHydration;
      const hydrationGate = new Promise(resolve => { releaseHydration = resolve; });
      await page.route('**/*', async route => {
        const request = route.request(), url = request.url();
        if (request.method() === 'GET' && ['/', '/hydrate', '/fixture.js', '/fixture.css', '/app.css'].some(path => origin + path === url)) {
          if (scenario === 'pre-hydration' && url === origin + '/fixture.js') await hydrationGate;
          return route.continue();
        }
        const target = request.method() === 'GET' && request.resourceType() === 'image' ? targets.get(url) : null;
        if (!target) { unexpectedRequests++; return route.abort('blockedbyclient'); }
        target.count++; target.urls.push(url);
        if (target.count <= target.failures) return route.abort('failed');
        return route.fulfill({status: 200, contentType: 'image/svg+xml',
          headers: {'cache-control': 'public, max-age=3600'}, body: svg});
      });
      try {
        await page.addInitScript(() => { Math.random = () => 0; });
        await page.clock.install({time: new Date('2026-11-26T10:00:00.000Z')});
        if (scenario === 'pre-hydration') {
          await page.goto(origin + '/hydrate', {waitUntil: 'commit'});
          const hero = page.locator('button[aria-label="Открыть фотографии автомобиля"] [data-photo-primary]');
          await until(() => hero.evaluate(image => image.complete && image.naturalWidth === 0).catch(() => false),
            'the real SSR gallery image failed before hydration');
          await hero.evaluate(image => { window.__preHydrationImage = image; });
          assert.equal(primary.count, 1);
          assert.equal(await page.evaluate(() => Boolean(window.__photoRetryFixture)), false, 'React handlers are not installed yet');
          releaseHydration();
          await fixtureReady(page, errors, 'SSR gallery hydrated');
          // Parent effects can signal readiness before the child's state update
          // commits. Let the real failure UI render before pausing its timers.
          await until(() => hero.evaluate(image => getComputedStyle(image).visibility === 'hidden'), 'early broken image is hidden');
          await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10);
          assert.equal(await page.locator('[data-photo-failure]').count(), 1);
          assert.equal((await page.evaluate(() => window.__photoRetryFixture.errors)), 0, 'the initial error was missed, not artificially replayed');
          assert.equal(await hero.evaluate(image => image === window.__preHydrationImage), true, 'hydration preserves the actual failed SSR image node');
          assert.equal(primary.count, 1, 'hydration keeps the original image rather than remounting it');
          await page.clock.runFor(15_100);
          await until(() => hero.evaluate(image => image.complete && image.naturalWidth > 0), 'early SSR failure recovered');
          assert.equal(primary.count, 2);
          assert.equal(await page.locator('[data-photo-failure]').count(), 0);
        } else {
          await page.goto(origin + '/', {waitUntil: 'load'});
          await fixtureReady(page, errors, 'fixture mounted');
          await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10);
          await configure(page, {src: medium, secondSrc: scenario === 'preview' ? second : '', shown: true,
            mode: scenario === 'preview' ? 'gallery' : scenario === 'online' ? 'browser' : 'card'});
          if (scenario === 'preview') {
            const heroButton = page.getByRole('button', {name: 'Открыть фотографии автомобиля', exact: true});
            const hero = heroButton.locator('[data-photo-primary]');
            await until(() => hero.evaluate(image => image.complete && image.naturalWidth > 0), 'medium hero decoded');
            await hero.evaluate(image => { window.__decodedMediumElement = image; });
            const secondButton = page.getByRole('button', {name: 'Открыть фото 2', exact: true}).filter({visible: true});
            await until(() => secondButton.locator('[data-photo-failure]').count().then(value => value === 1), 'compact thumbnail failure is visible');
            const retryControl = secondButton.getByRole('button', {name: 'Повторить фото', exact: true});
            const dimensions = await retryControl.evaluate(control => {
              const box = control.getBoundingClientRect(), frame = control.closest('[data-recoverable-photo]').getBoundingClientRect();
              return {inside: box.left >= frame.left && box.top >= frame.top && box.right <= frame.right + 1 && box.bottom <= frame.bottom + 1,
                width: box.width, height: box.height, scrollWidth: control.scrollWidth, clientWidth: control.clientWidth};
            });
            assert(dimensions.inside, JSON.stringify({width, dimensions}));
            assert(dimensions.scrollWidth <= dimensions.clientWidth + 1, 'compact label fits horizontally');
            compactThumbnail.failures = compactThumbnail.count;
            await retryControl.focus(); await page.keyboard.press(width === 390 ? 'Space' : 'Enter');
            await until(() => secondButton.locator('[data-photo-primary]').evaluate(image => image.complete && image.naturalWidth > 0), 'compact manual retry decoded');
            assert.equal(await hero.getAttribute('src'), medium, 'retry must not activate its parent thumbnail');
            assert.equal(await page.getByRole('dialog').count(), 0);
            await page.getByRole('button', {name: 'Открыть фото 1', exact: true}).filter({visible: true}).click();
            await until(() => heroButton.locator('[data-photo-failure]').count().then(value => value === 1), 'original image failed');
            const preview = heroButton.locator('[data-photo-decoded-preview]');
            assert.equal(await preview.evaluate(image => image === window.__decodedMediumElement), true, 'retain the already decoded image node');
            assert.equal(await preview.evaluate(image => image.complete && image.naturalWidth > 0 && getComputedStyle(image).visibility === 'visible'), true);
            assert.equal(await heroButton.locator('[data-photo-primary]').getAttribute('src'), original, 'the retry target remains the exact original URL');
            await heroButton.click({position: {x: 20, y: 20}});
            const dialog = page.getByRole('dialog', {name: 'Фотографии Тестовый автомобиль', exact: true});
            await until(() => dialog.locator('[data-zoom-image]').evaluate(image => image.complete && image.naturalWidth === 0), 'enlarged photo failed');
            await until(() => dialog.locator('[data-back-layer] [data-photo-decoded-preview]').evaluate(image => image.complete && image.naturalWidth > 0 && getComputedStyle(image).visibility === 'visible'), 'photo browser preserves the decoded medium rendition');
            primary.failures = primary.count;
            await dialog.locator('[data-back-layer]').getByRole('button', {name: 'Повторить фото', exact: true}).click();
            await until(() => dialog.locator('[data-zoom-image]').evaluate(image => image.complete && image.naturalWidth > 0), 'full photo recovers by explicit retry');
            assert.equal(await dialog.locator('[data-zoom-image]').getAttribute('src'), original);
          } else {
            const root = scenario === 'manual' ? page.locator('#photo-cover') : page.locator('[data-back-layer]');
            const photo = root.locator('[data-photo-primary]');
            await until(() => photo.evaluate(image => image.complete && image.naturalWidth === 0), 'initial failure settled');
            await until(() => root.locator('[data-photo-failure]').count().then(value => value === 1), 'status shown');
            await page.clock.runFor(15_000);
            await until(() => primary.count === 2, 'first retry reached the same source');
            await until(() => photo.evaluate(image => image.complete && image.naturalWidth === 0), 'first retry failed');
            await page.clock.runFor(35_000);
            await until(() => primary.count === 3 && root.locator('[data-photo-state="unavailable"]').count().then(Boolean), 'second retry exhausts the budget');
            if (scenario === 'online') await page.evaluate(() => {
              for (let index = 0; index < 20; index++) {
                window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online'));
              }
            });
            await page.clock.runFor(120_000);
            assert.equal(primary.count, 3, 'time and online events never create an unbounded new budget');
            const control = root.getByRole('button', {name: 'Повторить фото', exact: true});
            if (scenario === 'manual') {
              const geometry = await root.evaluate(frame => {
                const photo = frame.querySelector('[data-recoverable-photo]');
                const retry = frame.querySelector('[role="button"][aria-label="Повторить фото"]');
                const overlays = [...frame.querySelectorAll('.ac-on-image')];
                const hit = element => {
                  const box = element.getBoundingClientRect();
                  return box.width > 0 && box.height > 0 && element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
                };
                return {height: photo.getBoundingClientRect().height, isolation: getComputedStyle(photo).isolation,
                  retryHit: hit(retry), overlays: overlays.map(element => ({text: element.textContent.trim() || element.getAttribute('aria-label'), hit: hit(element)}))};
              });
              assert.equal(geometry.height, width === 390 ? 96 : 176, 'exercise the real dense media height');
              assert.equal(geometry.isolation, 'isolate');
              assert.equal(geometry.overlays.length, 3, 'market, title and favorite are real CatalogCard overlays');
              assert(geometry.overlays.every(overlay => overlay.hit), JSON.stringify({width, geometry}));
              assert(geometry.retryHit, JSON.stringify({width, geometry}));
              for (const action of ['click', 'Enter', 'Space']) {
                const count = primary.count;
                if (action === 'Space') primary.failures = count;
                if (action === 'click') await control.click();
                else { await control.focus(); await page.keyboard.press(action); }
                await until(() => primary.count === count + 1, `${action} requests the same photo once`);
                await until(() => photo.evaluate(image => image.complete), `${action} image request settled`);
                assert.equal(new URL(page.url()).pathname, '/', `${action} retry must not activate the card link`);
                if (action !== 'Space') assert.equal(await root.locator('[data-photo-failure]').count(), 1);
              }
            } else {
              primary.failures = primary.count;
              await control.focus(); await page.keyboard.press(width === 390 ? 'Space' : 'Enter');
            }
            await until(() => photo.evaluate(image => image.complete && image.naturalWidth > 0), 'manual retry decoded');
            const recoveredCount = scenario === 'manual' ? 6 : 4;
            assert.equal(primary.count, recoveredCount);
            assert.equal(await root.locator('[data-photo-failure]').count(), 0);
            assert.equal(new URL(page.url()).pathname, '/', 'retry control must not navigate through its parent link');
            await page.clock.runFor(120_000);
            assert.equal(primary.count, recoveredCount, 'successful explicit recovery cancels pending work');
            if (scenario === 'manual') {
              // The real provider exposes list mode from 768px for dealers.
              // Cover all three production photo sizes within this same case.
              for (const listWidth of width === 390 ? [800] : [1100,1440]) {
                const listSource = `https://8.ajes.com/img/fixture_list_${listWidth}&w=320`;
                const listTarget = {count: 0, failures: Infinity, urls: []};
                targets.set(listSource, listTarget);
                await page.setViewportSize({width:listWidth,height:900});
                await configure(page, {mode:'list',shown:false,src:listSource});
                await page.clock.runFor(16);
                const listToggle = page.getByRole('button', {name:'Список',exact:true});
                await listToggle.click();
                await until(() => listToggle.getAttribute('aria-pressed').then(value => value === 'true'), 'real list view selected');
                await configure(page, {shown:true});
                const listPhoto = page.locator('.ac-catalog-list-row .ac-list-photo');
                const listImage = listPhoto.locator('[data-photo-primary]');
                const retry = listPhoto.getByRole('button', {name:'Повторить фото',exact:true});
                await until(() => retry.isVisible(), 'list failure exposes its retry control');
                const fit = await retry.evaluate(control => {
                  const box=control.getBoundingClientRect(),frame=control.closest('.ac-list-photo').getBoundingClientRect();
                  return {width:frame.width,height:frame.height,controlWidth:box.width,controlHeight:box.height,
                    inside:box.left>=frame.left&&box.top>=frame.top&&box.right<=frame.right&&box.bottom<=frame.bottom,
                    textFits:control.scrollWidth<=control.clientWidth&&control.scrollHeight<=control.clientHeight,
                    hit:control.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))};
                });
                assert.deepEqual([fit.width,fit.height],listWidth===800?[84,72]:listWidth===1100?[86,70]:[100,76]);
                assert.deepEqual([fit.controlWidth,fit.controlHeight],[32,32]);
                assert(fit.inside&&fit.textFits&&fit.hit,JSON.stringify({listWidth,fit}));
                assert.equal(listTarget.count,1,'list starts with one exact image request');
                for (const action of ['click','Enter','Space']) {
                  const count=listTarget.count;
                  if(action==='Space')listTarget.failures=count;
                  if(action==='click')await retry.click();
                  else {await retry.focus();await page.keyboard.press(action);}
                  await until(() => listTarget.count===count+1,`list ${action} requests the same photo once`);
                  await until(() => listImage.evaluate(image => image.complete),`list ${action} settled`);
                  assert.equal(new URL(page.url()).pathname,'/',`list ${action} must not follow its parent link`);
                  if(action!=='Space')assert.equal(await listPhoto.locator('[data-photo-failure]').count(),1);
                }
                await until(() => listImage.evaluate(image => image.complete&&image.naturalWidth>0),'list manual retry decoded');
                assert.equal(await listPhoto.locator('[data-photo-failure]').count(),0);
                await page.clock.runFor(120_000);
                assert.equal(listTarget.count,4,'list recovery cancels its pending retry');
              }
              await page.setViewportSize({width,height:900});
            }
          }
        }
        for (const [url, target] of targets) assert.deepEqual(target.urls, Array(target.count).fill(url), 'all requests retain their exact URLs');
        assert.equal(unexpectedRequests, 0);
        assert.deepEqual(errors, []);
        recoveryCaseCount++;
        console.log(JSON.stringify({width, scenario, recoveryPassed: true, imageRequests: primary.count, externalRequests: 0}));
      } catch (error) {
        const recovery = await page.evaluate(() => ({
          ready: window.__photoRetryFixture?.ready === true,
          imageErrors: window.__photoRetryFixture?.errors ?? null, imageLoads: window.__photoRetryFixture?.loads ?? null,
          failureCount: document.querySelectorAll('[data-photo-failure]').length,
          images: [...document.querySelectorAll('img[data-photo-primary],img[data-photo-decoded-preview]')].slice(0,12).map(image => ({
            primary: image.hasAttribute('data-photo-primary'), complete: image.complete, naturalWidth: image.naturalWidth,
            visibility: getComputedStyle(image).visibility, inlineVisibility: image.style.visibility,
            state: image.closest('[data-recoverable-photo]')?.getAttribute('data-photo-state') ?? null,
            retainedSsrNode: image === window.__preHydrationImage,
          })),
        })).catch(() => ({pageUnavailable: true}));
        console.error(JSON.stringify({observation: 'photo_recovery_failed', width, scenario,
          requests: {primary: primary.count, thumbnail: thumbnail.count, compact: compactThumbnail.count}, recovery,
          pageErrors: errors.slice(0,5).map(message => message.replace(/https?:\/\/\S+/g, '[url]').slice(0,300))}));
        throw error;
      } finally { releaseHydration(); await context.close(); }
    }
    completedWidths.push(width);
  }
  assert.equal(caseCount, 12);
  assert.equal(recoveryCaseCount, 8);
  passed = true;
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.stack : 'photo retry fixture failed');
} finally {
  try { await browser?.close(); }
  catch { passed = false; process.exitCode = 1; }
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  console.log(JSON.stringify(writeReport()));
  fs.rmSync(temporary, {recursive: true, force: true});
}
