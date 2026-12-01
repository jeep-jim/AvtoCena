import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const require = createRequire(import.meta.url);
const out = path.resolve('artifacts/prepared-china-detail-city');
fs.mkdirSync(out, {recursive:true});
const report = {
  contract:'prepared-china-detail-city-browser-v1', mode:'local-fixture',
  passed:false, browserVerified:false, runtimeSha:null, runtimeTree:null,
  startedAt:new Date().toISOString(), totalCaseCount:0,
  scope:'Actual offer editor, price components and city picker: SSR, hydration and local interactions. Synthetic offer and intercepted calculation responses; no live catalog or supplier requests.',
  cases:[], blockedRequests:[], pageErrors:[],
};
let browser, server, temporary;
const css = `:root{--ac-surface:#fff;--ac-surface-2:#f1f3f6;--ac-text:#18202b;--ac-muted:#506074;--ac-border:#d4dce6}*{box-sizing:border-box}body{margin:0;font:16px Arial,sans-serif;background:#f4f6f8;color:var(--ac-text)}main{max-width:540px;margin:24px auto;padding:18px;background:#fff;border-radius:20px}button,input{font:inherit}button{cursor:pointer;min-height:44px}input{min-height:44px;max-width:100%}.ac-offer-price-panel{padding:20px;border-radius:20px;background:#edf2f8}.ac-price{font-size:32px;font-weight:800}.ac-price-trend-label{font-weight:700;margin-bottom:10px}.ac-city-selector{display:inline-flex;margin:16px 0}.ac-city-selector svg{width:18px;height:18px}.ac-city-selector button{border:0;border-bottom:1px dotted;background:none;font-weight:700}[data-prepared-breakdown],.ac-offer-breakdown{margin-top:20px;padding:14px;background:#f4f6f8;border-radius:12px}[data-city-picker]{position:fixed;inset:0;z-index:100;display:flex;justify-content:center;align-items:flex-start;padding:16px;background:#18202b99}[data-city-picker] section{width:min(560px,100%);max-height:90vh;overflow:auto;border-radius:20px;padding:18px;background:#fff}[data-city-picker] button{padding:10px;margin:4px;border:1px solid #d4dce6;border-radius:10px;background:#f4f6f8}[data-city-picker] input{width:100%;padding:12px}[data-city-picker] svg{display:none}[data-city-picker] .grid{display:grid;grid-template-columns:1fr 1fr}[data-city-picker] .flex{display:flex;align-items:center;justify-content:space-between}[data-city-picker] h2{font-size:22px}[data-city-picker] p{font-size:13px}.ac-cost-row{display:grid;grid-template-columns:1fr auto;gap:12px}.ac-cost-amount{margin:0}summary{cursor:pointer} @media(max-width:600px){main{margin:12px 8px;padding:14px}.ac-price{font-size:30px}}`;

function readGit(object) {
  const value = execFileSync('git', ['rev-parse', object], {encoding:'utf8'}).trim();
  assert.match(value, /^[0-9a-f]{40}$/);
  return value;
}
async function activate(locator, width) { if (width === 390) await locator.tap(); else await locator.click(); }
async function visiblePrice(page) {
  return Number((await page.locator('.ac-offer-price-panel .ac-price').first().innerText()).replace(/[^0-9]/g, ''));
}
async function visibleBreakdown(page) {
  return page.locator('[data-prepared-breakdown] [data-price-line], .ac-offer-breakdown [data-price-line]').evaluateAll(nodes => nodes.map(node => ({
    id:node.getAttribute('data-price-line'), amountRub:Number(node.getAttribute('data-price-amount-rub')), text:node.textContent,
  })));
}
async function cityStore(page) {
  return page.evaluate(() => ({
    local:localStorage.getItem('avtocena_city'),
    cookie:decodeURIComponent(document.cookie.split(';').map(v => v.trim()).find(v => v.startsWith('avtocena_city='))?.slice('avtocena_city='.length) || ''),
  }));
}
async function chooseCity(page, city, width) {
  await activate(page.getByRole('button', {name:/^Выбрать город\. Сейчас:/}), width);
  const dialog = page.getByRole('dialog', {name:'Выбор города', exact:true});
  if (city === 'Казань') {
    await activate(dialog.getByRole('button', {name:'Казань', exact:true}), width);
  } else {
    await dialog.getByRole('textbox', {name:'Поиск города', exact:true}).fill(city);
    await activate(dialog.getByRole('button', {name:new RegExp(`^${city}(?:\\s|$)`)}).first(), width);
  }
  await dialog.waitFor({state:'detached'});
}

try {
  report.runtimeSha = readGit('HEAD');
  report.runtimeTree = readGit('HEAD^{tree}');
  for (const [name, actual] of [['PREPARED_CHINA_CITY_RUNTIME_SHA',report.runtimeSha], ['PREPARED_CHINA_CITY_RUNTIME_TREE',report.runtimeTree]]) {
    if (process.env[name]) assert.equal(actual, process.env[name], `${name} must match the checked-out runtime`);
  }
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'prepared-china-detail-city-'));
  const next = {name:'fixture-next-transport', setup(builder) {
    builder.onResolve({filter:/^next\/(navigation|link)$/}, args => ({path:args.path, namespace:'next-fixture'}));
    builder.onLoad({filter:/.*/, namespace:'next-fixture'}, args => ({loader:'jsx', resolveDir:process.cwd(), contents:args.path.endsWith('navigation')
      ? `export const useRouter=()=>({push(){},replace(){},refresh(){},back(){}});export const usePathname=()=>'/cars/offer/qa-prepared-city';export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
      : `import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`,
    }));
  }};
  const common = {bundle:true, jsx:'automatic', tsconfig:'apps/web/tsconfig.json', loader:{'.module.css':'local-css'}, define:{'process.env.NODE_ENV':'"production"', 'process.env':'{}'}, plugins:[next]};
  await build({...common, entryPoints:['tests/browser/prepared-china-detail-city-fixture.tsx'], platform:'browser', format:'iife', outfile:path.join(temporary, 'fixture.js')});
  await build({...common, stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {PreparedChinaDetailCityFixture} from './tests/browser/prepared-china-detail-city-fixture';export const render=options=>renderToString(React.createElement(PreparedChinaDetailCityFixture,{options}));export {quoteCityDelivery} from './apps/web/lib/catalog/city-delivery';`, resolveDir:process.cwd(), loader:'tsx'}, platform:'node', format:'cjs', outfile:path.join(temporary, 'server.cjs')});
  const {render, quoteCityDelivery} = require(path.join(temporary, 'server.cjs'));
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fixture');
    if (['/fixture.js','/fixture.css'].includes(url.pathname)) {
      const file = path.join(temporary, url.pathname.slice(1));
      res.setHeader('Content-Type', url.pathname.endsWith('.js') ? 'application/javascript' : 'text/css');
      res.end(fs.existsSync(file) ? fs.readFileSync(file) : ''); return;
    }
    if (url.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (url.pathname !== '/cars/offer/qa-prepared-city') { res.writeHead(404); res.end(); return; }
    const options = {audience:url.searchParams.get('audience'), scenario:url.searchParams.get('scenario')};
    if (!['guest','staff'].includes(options.audience) || !['pinned','preliminary','no-city'].includes(options.scenario)) { res.writeHead(400); res.end(); return; }
    const markup = render(options).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_all, open, body, close) => open + body.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&') + close);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><link rel="stylesheet" href="/fixture.css"></head><body><div id="root">${markup}</div><script>window.__preparedCityOptions=${JSON.stringify(options).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  browser = await chromium.launch({executablePath:process.env.CHROME_BIN || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args:['--no-sandbox']});
  for (const width of [390,1440]) for (const audience of ['guest','staff']) for (const scenario of ['pinned','preliminary','no-city']) {
    const oldStoredCity = audience === 'guest' ? 'Москва' : 'Омск';
    const pinned = scenario !== 'no-city';
    const result = {width, audience, scenario, passed:false, oldStoredCity, screenshots:[], unexpectedRequests:[], pageErrors:[]};
    report.cases.push(result);
    const context = await browser.newContext({viewport:{width,height:1000}, locale:'ru-RU', isMobile:width === 390, hasTouch:width === 390, serviceWorkers:'block'});
    await context.addCookies([{name:'avtocena_city', value:encodeURIComponent(oldStoredCity), url:origin}]);
    await context.addInitScript(city => localStorage.setItem('avtocena_city', city), oldStoredCity);
    const page = await context.newPage();
    const calculations = [];
    page.on('pageerror', error => { result.pageErrors.push(error.message); report.pageErrors.push(error.message); });
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === origin && url.pathname === '/api/catalog/rates' && request.method() === 'GET') {
        await route.fulfill({contentType:'application/json', body:JSON.stringify({rates:[{currency:'CNY', effectiveRate:15, rateDate:'2026-11-01', rateSource:'fixture-current'}]})}); return;
      }
      if (url.origin === origin && url.pathname === '/api/catalog/offer/qa-prepared-city/calculate' && request.method() === 'POST') {
        const parameters = request.postDataJSON();
        const quote = quoteCityDelivery(parameters.deliveryCity, 'china');
        const totalRub = parameters.deliveryCity === 'Казань' ? 2600000 : 2550000;
        calculations.push({path:url.pathname, method:request.method(), parameters});
        await route.fulfill({contentType:'application/json', body:JSON.stringify({totalRub, deliveryQuote:quote, currencyRate:{currency:'CNY', effectiveRate:15, rateSource:'fixture-current', rateDate:'2026-11-01', sourcePrice:100000}, breakdown:[
          {id:'car', title:'Цена автомобиля', amountRub:1600000},
          {id:'other', title:'Остальные платежи', amountRub:totalRub - 1600000 - quote.amountRub},
          {id:'delivery-russia', title:`Доставка по России · ${parameters.deliveryCity}`, amountRub:quote.amountRub},
        ]})}); return;
      }
      if (url.origin === origin && ['/cars/offer/qa-prepared-city','/fixture.js','/fixture.css','/favicon.ico'].includes(url.pathname) && request.method() === 'GET') { await route.continue(); return; }
      const rejected = {method:request.method(), origin:url.origin === origin ? 'fixture' : url.origin, path:url.pathname};
      result.unexpectedRequests.push(rejected); report.blockedRequests.push(rejected); await route.abort();
    });
    let releaseScript;
    const scriptReady = new Promise(resolve => { releaseScript = resolve; });
    await page.route('**/fixture.js', route => { releaseScript(route); });
    try {
      const query = new URLSearchParams({audience,scenario,market:'china',preparedCut:'fixture-prepared-cut'});
      if (pinned) query.set('city','Новокузнецк');
      await page.goto(`${origin}/cars/offer/qa-prepared-city?${query}`, {waitUntil:'commit'});
      const cityTrigger = page.getByRole('button', {name:/^Выбрать город\. Сейчас:/});
      await cityTrigger.waitFor({state:'attached'});
      const expectedSsrCity = pinned ? 'Новокузнецк' : 'Ваш город';
      assert.equal(await cityTrigger.getAttribute('aria-label'), `Выбрать город. Сейчас: ${expectedSsrCity}`);
      const expectedPreparedTotal = pinned ? 2500000 : 2380000;
      assert.equal(await visiblePrice(page), expectedPreparedTotal, 'server output retains the prepared total');
      const serverBreakdown = await visibleBreakdown(page);
      assert.equal(serverBreakdown.reduce((sum, row) => sum + row.amountRub, 0), expectedPreparedTotal);
      const expectedLabel = scenario === 'preliminary' ? 'Предварительно под ключ' : pinned ? 'Стоимость под ключ' : 'Ориентир без доставки';
      assert.equal(await page.locator('.ac-offer-price-panel .ac-price-trend-label').innerText(), expectedLabel);
      const initialCalculationReady = pinned ? null : page.waitForResponse(response => response.url().endsWith('/api/catalog/offer/qa-prepared-city/calculate') && response.request().method() === 'POST');
      await (await scriptReady).continue();
      await page.waitForFunction(() => window.__preparedCityReady && !document.querySelector('button[aria-label^="Выбрать город. Сейчас:"]').disabled);
      if (pinned) {
        // Exceed the editor's real 600ms debounce to detect an unwanted mount calculation.
        await page.waitForTimeout(850);
        assert.equal(calculations.length, 0);
        assert.equal(await cityTrigger.getAttribute('aria-label'), 'Выбрать город. Сейчас: Новокузнецк');
        assert.equal(await visiblePrice(page), expectedPreparedTotal);
        assert.deepEqual(await visibleBreakdown(page), serverBreakdown);
        assert.deepEqual(await cityStore(page), {local:oldStoredCity,cookie:oldStoredCity});
        Object.assign(result, {pinnedCityPreserved:true,pinnedPricePreserved:true,pinnedBreakdownPreserved:true,oldCookieIgnored:true,initialCalculateRequests:0});
      } else {
        await initialCalculationReady;
        await page.waitForFunction(() => !document.querySelector('[data-share-pending]') && !document.querySelector('[data-prepared-price]'));
        assert.equal(calculations.length, 1);
        assert.equal(calculations[0].parameters.deliveryCity, oldStoredCity);
        assert.equal(await cityTrigger.getAttribute('aria-label'), `Выбрать город. Сейчас: ${oldStoredCity}`);
        Object.assign(result, {noCityPreserved:true,storedCityApplied:true,initialCalculateRequests:1});
      }
      Object.assign(result, {ssrCity:pinned ? 'Новокузнецк' : '', hydratedCity:pinned ? 'Новокузнецк' : oldStoredCity, initialTotalRub:expectedPreparedTotal, initialDeliveryRub:pinned ? 120000 : 0, initialBreakdown:serverBreakdown, priceLabel:expectedLabel, preliminaryLabelPreserved:scenario !== 'preliminary' || expectedLabel === 'Предварительно под ключ'});
      const initialScreenshot = `${width}-${audience}-${scenario}-initial.png`;
      await page.screenshot({path:path.join(out,initialScreenshot),fullPage:true}); result.screenshots.push(initialScreenshot);
      const beforeSame = calculations.length, beforePrice = await visiblePrice(page), beforeBreakdown = await visibleBreakdown(page);
      await chooseCity(page, pinned ? 'Новокузнецк' : oldStoredCity, width);
      await page.waitForTimeout(850);
      assert.equal(calculations.length, beforeSame, 'choosing the displayed city again must not recalculate');
      assert.equal(await visiblePrice(page), beforePrice);
      assert.deepEqual(await visibleBreakdown(page), beforeBreakdown);
      result.sameCity = {calculateRequests:0,priceUnchanged:true,breakdownUnchanged:true};
      const beforeChanged = calculations.length;
      const responseReady = page.waitForResponse(response => response.url().endsWith('/api/catalog/offer/qa-prepared-city/calculate') && response.request().method() === 'POST');
      await chooseCity(page, 'Казань', width);
      await responseReady;
      await page.waitForFunction(() => !document.querySelector('[data-share-pending]') && !document.querySelector('[data-prepared-price]'));
      await page.waitForTimeout(850);
      assert.equal(calculations.length - beforeChanged, 1, 'one actual city change uses one existing explicit calculation');
      const changed = calculations.at(-1);
      assert.equal(changed.parameters.deliveryCity, 'Казань');
      assert.equal(changed.path, '/api/catalog/offer/qa-prepared-city/calculate');
      assert.equal(changed.method, 'POST');
      assert.equal(await visiblePrice(page), 2600000);
      assert.equal(await cityTrigger.getAttribute('aria-label'), 'Выбрать город. Сейчас: Казань');
      const expectedStore = pinned || audience === 'staff' ? oldStoredCity : 'Казань';
      assert.deepEqual(await cityStore(page), {local:expectedStore,cookie:expectedStore});
      result.changedCity = {calculateRequests:1,requestedCity:'Казань',existingCalculatePath:true,totalRub:2600000};
      result.storagePreserved = true;
      assert.deepEqual(await page.evaluate(() => window.__preparedCityHydrationErrors), []);
      assert.deepEqual(result.pageErrors, []); assert.deepEqual(result.unexpectedRequests, []);
      const changedScreenshot = `${width}-${audience}-${scenario}-changed.png`;
      await page.screenshot({path:path.join(out,changedScreenshot),fullPage:true}); result.screenshots.push(changedScreenshot);
      result.passed = true;
    } catch (error) {
      result.error = String(error.stack || error);
      const failureScreenshot = `${width}-${audience}-${scenario}-failure.png`;
      await page.screenshot({path:path.join(out,failureScreenshot),fullPage:true}).then(() => result.screenshots.push(failureScreenshot), () => {});
      throw error;
    } finally { await context.close(); }
  }
  assert.equal(report.cases.length, 12); assert.ok(report.cases.every(result => result.passed));
  assert.deepEqual(report.blockedRequests, []); assert.deepEqual(report.pageErrors, []);
  report.totalCaseCount = report.cases.length; report.browserVerified = true; report.passed = true;
} catch (error) { report.error = String(error.stack || error); process.exitCode = 1; }
finally {
  await browser?.close(); if (server) await new Promise(resolve => server.close(resolve));
  if (temporary) fs.rmSync(temporary,{recursive:true,force:true});
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out,'results.json'), JSON.stringify(report,null,2) + '\n');
  console.log(JSON.stringify(report));
}
