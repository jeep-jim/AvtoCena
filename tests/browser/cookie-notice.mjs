import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const reportPath = process.env.COOKIE_NOTICE_REPORT;
if (reportPath) assert(path.isAbsolute(reportPath), 'report path must be absolute');
const artifacts = process.env.COOKIE_NOTICE_ARTIFACT_DIR || 'artifacts/cookie-notice';
fs.mkdirSync(artifacts, {recursive: true});
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'cookie-notice-fixture-'));
const widths = [], themes = ['light', 'dark'];
const checkNames = ['firstVisit', 'acknowledgement', 'reloadPersistence', 'storageSync',
  'memoryFallback', 'headerGeometry', 'resizeGeometry', 'noExternalRequests'];
let passed = false, caseCount = 0, externalRequests = 0, browser, server;
function writeReport() {
  const report = {version: 1, kind: 'cookie-notice-browser-v1', passed, widths: [...widths], themes,
    caseCount, checks: Object.fromEntries(checkNames.map(name => [name, passed]))};
  if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', {mode: 0o600});
  return report;
}
writeReport();
async function until(check, message) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) { if (await check()) return; await delay(10); }
  assert.fail(message);
}
async function geometry(page, width, shown) {
  return page.evaluate(({width, shown}) => {
    const header = document.querySelector('.ac-public-header').getBoundingClientRect();
    const notice = document.querySelector('.ac-cookie-notice')?.getBoundingClientRect();
    const spacer = document.querySelector('[data-cookie-notice-spacer]')?.getBoundingClientRect();
    const sticky = document.querySelector('.ac-catalog-sticky')?.getBoundingClientRect();
    const legacyDock = document.querySelector('.ac-ency-filter-dock')?.getBoundingClientRect();
    const directoryMargin = parseFloat(getComputedStyle(document.querySelector('.ac-directory-browser')).scrollMarginTop);
    const sidebarStyle = getComputedStyle(document.querySelector('[data-cookie-legacy-sidebar]'));
    const sidebarTop = parseFloat(sidebarStyle.top), sidebarMaxHeight = parseFloat(sidebarStyle.maxHeight);
    const expected = shown && width < 768 ? Math.ceil(notice?.height || 0) : 0;
    const near = (first, second) => Math.abs(first - second) <= 1.1;
    const noticePosition = !shown || Boolean(notice && (width < 768
      ? near(notice.y, 0) && near(notice.bottom, header.y)
      : near(notice.left, 12) && near(innerHeight - notice.bottom, 12) && notice.right <= width - 11));
    return {ok: near(header.y, expected) && near(spacer?.height || 0, expected)
        && Boolean(sticky && near(sticky.top, Math.round(header.bottom)))
        && Boolean(legacyDock && near(legacyDock.top, header.bottom)
          && near(directoryMargin, header.bottom + legacyDock.height + 16)
          && near(sidebarTop, header.bottom + legacyDock.height + 16)
          && near(sidebarMaxHeight, innerHeight - header.bottom - legacyDock.height - 32)) && noticePosition
        && document.documentElement.scrollWidth <= innerWidth,
      viewportWidth: innerWidth, headerTop: header.y, headerBottom: header.bottom, noticeHeight: notice?.height || 0,
      spacerHeight: spacer?.height || 0, stickyTop: sticky?.top ?? null, legacyDockTop: legacyDock?.top ?? null,
      directoryMargin, sidebarTop, sidebarMaxHeight, expected};
  }, {width, shown});
}
async function verifyGeometry(page, width, shown) {
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.evaluate(() => scrollTo({top: 650, behavior: 'instant'}));
  await until(async () => (await geometry(page, width, shown)).ok, `notice/header/sticky geometry ${width}/${shown}`);
  return geometry(page, width, shown);
}
async function verifyTypography(page) {
  const typography = await page.evaluate(async () => {
    const loaded = await document.fonts.load('12px "Onest Variable"', 'Файлы cookie');
    await document.fonts.ready;
    return {markerCount: document.querySelectorAll('[data-public-typography="onest"]').length,
      pageWrapper: Boolean(document.querySelector('main.ac-page-copy')),
      bodyFont: getComputedStyle(document.body).fontFamily,
      headerFont: getComputedStyle(document.querySelector('.ac-public-header')).fontFamily,
      noticeFont: getComputedStyle(document.querySelector('.ac-cookie-notice')).fontFamily,
      probeWeight: getComputedStyle(document.querySelector('[data-cookie-typography-probe]')).fontWeight,
      loadedFaces: loaded.filter(face => face.status === 'loaded').length};
  });
  assert.equal(typography.markerCount, 1);
  assert(typography.pageWrapper && typography.loadedFaces > 0, JSON.stringify(typography));
  for (const key of ['bodyFont', 'headerFont', 'noticeFont']) assert.match(typography[key], /Onest Variable/);
  assert.equal(typography.probeWeight, '600', 'the real public typography override is active');
  return typography;
}

try {
  const mockNext = {name: 'next-fixture', setup(builder) {
    builder.onResolve({filter: /^next\/(link|navigation)$/}, args => ({path: args.path, namespace: 'mock-next'}));
    builder.onLoad({filter: /.*/, namespace: 'mock-next'}, args => ({loader: 'jsx', resolveDir: process.cwd(),
      contents: args.path === 'next/link'
        ? `import React from 'react';export default function Link({prefetch,...props}){return React.createElement('a',props);}`
        : `export const usePathname=()=>typeof window==='undefined'?'/':location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof window==='undefined'?'':location.search);export const useRouter=()=>({push:()=>{},replace:()=>{},prefetch:()=>{}});`}));
  }};
  await build({entryPoints: ['tests/browser/cookie-notice-fixture.tsx'], bundle: true, platform: 'browser', format: 'iife',
    jsx: 'automatic', tsconfig: 'apps/web/tsconfig.json', outfile: path.join(temporary, 'fixture.js'),
    define: {'process.env.NODE_ENV': '"production"', 'process.env': '{}'}, loader: {'.woff2': 'dataurl'}, plugins: [mockNext]});
  const utilities = await postcss([tailwindcss({content: [
    'tests/browser/cookie-notice-fixture.tsx', 'apps/web/components/catalog/StickyCatalogControls.tsx',
    'apps/web/components/catalog/CatalogSortSelect.tsx', 'apps/web/components/catalog/SelectedFilterChip.tsx',
    'apps/web/components/catalog/CatalogFilterIcon.tsx']})]).process('@tailwind base;@tailwind components;@tailwind utilities;', {from: undefined});
  const css = utilities.css + fs.readFileSync(path.join(temporary, 'fixture.css'), 'utf8') + `
:root{font-family:Arial,sans-serif;--ac-surface:#fff;--ac-surface-2:#edf0f5;--ac-text:#202633;--ac-muted:#687286;--ac-border:#d7dde5}
html[data-theme=dark]{--ac-surface:#181f2b;--ac-surface-2:#293245;--ac-text:#f3f5f9;--ac-muted:#b7c1d0;--ac-border:#3d485c}
body{margin:0;background:var(--ac-surface);color:var(--ac-text)}
html body .ac-public-header{position:fixed;inset:0!important;bottom:auto!important;height:64px;z-index:5000;display:flex;align-items:center;padding:0 20px;background:var(--ac-surface);border-bottom:1px solid var(--ac-border)}
main{margin-top:64px;padding:20px}h1{font-size:24px;font-weight:700}button{cursor:pointer}
.fixture-filter-overlay{position:fixed;inset:0;z-index:10040;background:#0007;display:flex;align-items:flex-end;justify-content:center}
.fixture-filter-overlay>.ac-mobile-filter-sheet{width:min(100%,560px);padding:24px;display:grid;gap:24px;background:var(--ac-surface);border-radius:20px 20px 0 0}
.fixture-filter-overlay button{padding:12px;border:1px solid var(--ac-border);border-radius:10px}
`;
  const javascript = fs.readFileSync(path.join(temporary, 'fixture.js'));
  server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://fixture.local');
    if (url.pathname === '/fixture.js') { response.writeHead(200, {'content-type':'application/javascript'}); response.end(javascript); return; }
    if (url.pathname === '/fixture.css') { response.writeHead(200, {'content-type':'text/css'}); response.end(css); return; }
    if (!['/cars','/cars/japan'].includes(url.pathname)) { response.writeHead(404); response.end(); return; }
    const theme = url.searchParams.get('theme') === 'dark' ? 'dark' : 'light';
    response.writeHead(200, {'content-type':'text/html; charset=utf-8'});
    response.end(`<!doctype html><html lang="ru" data-theme="${theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_BIN || process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync']});

  for (const width of [390,1440]) {
    for (const theme of themes) for (const scenario of ['persistent','storage-unavailable']) {
      const context = await browser.newContext({viewport:{width,height:900}, colorScheme:theme, serviceWorkers:'block'});
      const errors = [];
      context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
      await context.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'GET' && url.origin === origin && ['/cars','/cars/japan','/fixture.js','/fixture.css'].includes(url.pathname)) return route.continue();
        externalRequests++;
        return route.abort('blockedbyclient');
      });
      if (scenario === 'storage-unavailable') await context.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {configurable:true, get() { throw new DOMException('Unavailable', 'SecurityError'); }});
      });
      const page = await context.newPage();
      try {
        await page.goto(`${origin}/cars?theme=${theme}`, {waitUntil:'load'});
        const notice = page.getByRole('region', {name:'Файлы cookie',exact:true});
        await until(() => notice.isVisible(), 'first visit shows the cookie notice');
        assert.match(await notice.innerText(), /необходимые cookie и хранилище браузера/);
        assert.equal(await notice.getByRole('link', {name:'Подробнее о cookie'}).getAttribute('href'), '/cookies');
        const typography = await verifyTypography(page);
        const initialGeometry = await verifyGeometry(page, width, true);
        await page.screenshot({path:path.join(artifacts, `${width}-${theme}-${scenario}.png`)});

        if (scenario === 'persistent') {
          const otherWidth = width === 390 ? 1440 : 390;
          for (const resizedWidth of [otherWidth,744,width]) {
            await page.setViewportSize({width:resizedWidth,height:900}); await verifyGeometry(page, resizedWidth, true);
          }
          const openFilters = page.getByRole('button', {name:'Открыть фильтры каталога',exact:true});
          await openFilters.click();
          await page.getByRole('dialog', {name:'Фильтры каталога'}).getByRole('button', {name:'Закрыть фильтры'}).click();
          await openFilters.click();
          await page.getByRole('dialog', {name:'Фильтры каталога'}).getByRole('button', {name:'Показать автомобили'}).click();
          assert.equal(await page.evaluate(() => window.__cookieNoticeFixture.applied), 1, 'notice does not block the filter controls');
          const other = await context.newPage();
          await other.goto(`${origin}/cars?theme=${theme}`, {waitUntil:'load'});
          await until(() => other.getByRole('region', {name:'Файлы cookie'}).isVisible(), 'second tab starts unacknowledged');
          await page.bringToFront();
          const button = notice.getByRole('button', {name:'Хорошо',exact:true});
          await button.focus(); await page.keyboard.press(width === 390 ? 'Space' : 'Enter');
          await until(() => notice.count().then(count => count === 0), 'acknowledgement closes the notice');
          await until(() => other.getByRole('region', {name:'Файлы cookie'}).count().then(count => count === 0), 'storage event closes the second tab');
          await verifyGeometry(page, width, false);
          await other.close();
          await page.reload({waitUntil:'load'});
          await until(() => page.evaluate(() => window.__cookieNoticeFixture?.ready === true), 'reloaded fixture is ready');
          assert.equal(await notice.count(), 0, 'reload preserves acknowledgement');
          await verifyGeometry(page, width, false);
        } else {
          await notice.getByRole('button', {name:'Хорошо',exact:true}).click();
          await until(() => notice.count().then(count => count === 0), 'blocked storage still allows closing');
          await verifyGeometry(page, width, false);
          await page.evaluate(() => window.__cookieNoticeFixture.remount());
          await delay(30);
          assert.equal(await notice.count(), 0, 'in-memory acknowledgement survives a route and component remount');
          await verifyGeometry(page, width, false);
          await page.reload({waitUntil:'load'});
          await until(() => notice.isVisible(), 'unavailable storage cannot persist across a full reload');
          await verifyGeometry(page, width, true);
        }
        assert.equal(externalRequests, 0);
        assert.deepEqual(errors, []);
        caseCount++;
        console.log(JSON.stringify({width,theme,scenario,passed:true,initialGeometry,typography,externalRequests:0}));
      } catch (error) {
        const state = await geometry(page, width, await page.locator('.ac-cookie-notice').count() > 0).catch(() => ({pageUnavailable:true}));
        console.error(JSON.stringify({width,theme,scenario,state,pageErrors:errors.slice(0,5).map(message => message.replace(/https?:\/\/\S+/g,'[url]').slice(0,300))}));
        throw error;
      } finally { await context.close(); }
    }
    widths.push(width);
  }
  assert.equal(caseCount, 8);
  passed = true;
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.stack : 'cookie notice fixture failed');
} finally {
  try { await browser?.close(); } catch { passed = false; process.exitCode = 1; }
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  console.log(JSON.stringify(writeReport()));
  fs.rmSync(temporary, {recursive:true,force:true});
}
