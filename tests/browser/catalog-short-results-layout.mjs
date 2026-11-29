import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = process.cwd();
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-short-layout-'));
const results = [], errors = [], forbidden = [];
let server, browser;
const next = {name: 'local-next-navigation', setup(builder) {
  builder.onResolve({filter: /^next\/(navigation|link)$/}, args => ({path: args.path, namespace: 'local-next'}));
  builder.onLoad({filter: /.*/, namespace: 'local-next'}, args => ({loader: 'js', resolveDir: root,
    contents: args.path.endsWith('navigation')
      ? `export const useRouter=()=>({refresh(){},push(){},replace(){},prefetch(){}});export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);`
      : `import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children);}` }));
}};
try {
  await build({entryPoints: ['tests/browser/catalog-short-results-layout-fixture.tsx'], bundle: true,
    format: 'iife', platform: 'browser', jsx: 'automatic', outfile: path.join(output, 'fixture.js'),
    tsconfig: 'apps/web/tsconfig.json', define: {'process.env.NODE_ENV': '"production"', 'process.env': '{}'}, plugins: [next]});
  const sources = ['apps/web/app/layout.tsx', 'apps/web/app/(public)/layout.tsx', 'apps/web/components/layout/RoutePreloader.tsx']
    .map(file => ({file, text: fs.readFileSync(file, 'utf8')}));
  const imports = sources.flatMap(({file, text}) => [...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)]
    .map(match => path.resolve(path.dirname(file), match[1])));
  const inline = sources.flatMap(({text}) => [...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicLayoutFixes) = `([\s\S]*?)`;/g)]
    .map(match => match[1])).join('\n');
  const css = await postcss([tailwindcss({content: ['apps/web/components/catalog/**/*.{ts,tsx}',
    'apps/web/components/dealers/**/*.tsx', 'tests/browser/catalog-short-results-layout-fixture.tsx']}), autoprefixer])
    .process(imports.map(file => fs.readFileSync(file, 'utf8')).join('\n') + '\n' + inline, {from: 'apps/web/app/globals.css'});
  fs.writeFileSync(path.join(output, 'app.css'), css.css);
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fixture');
    if (url.pathname === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html lang="ru"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
      return;
    }
    if (!['/app.css', '/fixture.css', '/fixture.js'].includes(url.pathname)) {res.writeHead(404); res.end(); return;}
    res.setHeader('Content-Type', url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript');
    res.end(fs.readFileSync(path.join(output, path.basename(url.pathname))));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox']});
  for (const width of [1024, 1440]) for (const layout of ['ordinary', 'rail', 'dealer']) for (const content of ['error', 'short', 'long']) {
    const context = await browser.newContext({viewport: {width, height: 900}, serviceWorkers: 'block'});
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname.startsWith('/api/')) {forbidden.push({kind: 'external_or_api'}); return route.abort();}
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', () => errors.push({width, layout, content, kind: 'pageerror'}));
    await page.goto(`${origin}/?layout=${layout}&content=${content}`);
    await page.locator('.ac-catalog-toolbar button[aria-pressed="true"]').waitFor();
    const observed = await page.evaluate(() => {
      const rect = selector => {const r = document.querySelector(selector).getBoundingClientRect(); return {top:r.top,bottom:r.bottom,height:r.height,width:r.width};};
      const grid = document.querySelector('.ac-catalog-layout'), header = rect('.ac-catalog-heading'), toolbar = rect('.ac-catalog-toolbar');
      return {gridRows: getComputedStyle(grid).gridTemplateRows, header, toolbar,
        sidebar:rect('.ac-catalog-sidebar'), results:rect('.ac-catalog-results'), toolbarGap:toolbar.top-header.bottom,
        horizontalOverflow:document.documentElement.scrollWidth>innerWidth, unavailable:!!document.querySelector('[data-catalog-unavailable]')};
    });
    const firstRow = Number.parseFloat(observed.gridRows);
    const passed = firstRow <= observed.header.height + 1 && observed.toolbarGap >= -1 && observed.toolbarGap <= 100 && !observed.horizontalOverflow;
    results.push({width, layout, content, ...observed, passed});
    if (content === 'long') {
      await page.evaluate(() => scrollTo(0, 320));
      const sticky = await page.locator('.ac-catalog-toolbar').evaluate(element => ({top:element.getBoundingClientRect().top,position:getComputedStyle(element).position}));
      if (layout !== 'dealer') {
        assert.equal(sticky.position, 'sticky', 'the ordinary toolbar remains sticky');
        assert.ok(sticky.top >= 63 && sticky.top <= 89, 'toolbar remains at its configured header offset');
      } else assert.equal(sticky.position, 'static', 'dealer toolbar without selections retains its existing static placement');
      await page.getByRole('button', {name:'Сбой подборки', exact:true}).click();
      assert.equal(await page.locator('[data-catalog-retained="true"] [data-layout-card]').count(), 18, 'recovery retains previous cards');
    }
    if (process.env.CATALOG_SHORT_LAYOUT_SCREENSHOT && width === 1440 && layout === 'ordinary' && content === 'error')
      await page.screenshot({path: process.env.CATALOG_SHORT_LAYOUT_SCREENSHOT, fullPage: true});
    await context.close();
  }
  for (const layout of ['ordinary', 'rail', 'dealer']) {
    const context = await browser.newContext({viewport: {width:390,height:900},serviceWorkers:'block'});
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : (forbidden.push({kind:'external'}),route.abort()));
    const page = await context.newPage();
    page.on('pageerror', () => errors.push({width:390,layout,kind:'pageerror'}));
    await page.goto(`${origin}/?layout=${layout}&content=error`);
    await page.locator('[data-catalog-unavailable]').waitFor();
    assert.equal(await page.locator('.ac-catalog-toolbar').isVisible(), false, 'mobile toolbar stays hidden');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth>innerWidth), false);
    results.push({width:390,layout,content:'error',passed:true});
    await context.close();
  }
  assert.equal(errors.length, 0, 'no client exceptions');
  assert.equal(forbidden.length, 0, 'no source or external requests');
  assert.ok(results.every(row => row.passed), 'tall filters must not inflate header/count/toolbar tracks above short results');
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  const report = {version:1,kind:'catalog-short-results-layout-v1',passed:results.length===21&&results.every(row=>row.passed)&&!errors.length&&!forbidden.length,
    scope:'Actual CatalogSidebar, error/recovery components and production CSS in local Chromium; static tall filters; no supplier data',
    cases:results,errors,forbiddenRequests:forbidden.length};
  if (process.env.CATALOG_SHORT_LAYOUT_REPORT) fs.writeFileSync(process.env.CATALOG_SHORT_LAYOUT_REPORT, JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
  fs.rmSync(output,{recursive:true,force:true});
}
