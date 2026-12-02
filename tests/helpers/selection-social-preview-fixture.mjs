import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync, openSync, closeSync, readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync, spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';
import {evaluateRobots} from '../../scripts/catalog-source-access-probe-v1.mjs';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const htmlParser = String.raw`
import sys,json
from html.parser import HTMLParser
class Page(HTMLParser):
 def __init__(self):
  super().__init__();self.head=False;self.capture=False;self.meta={};self.outside=[];self.titles=[];self.canonical=[];self.links=[]
 def handle_starttag(self,tag,items):
  attrs=dict(items)
  if tag=='head':self.head=True
  if tag=='title':self.capture=True;self.titles.append('')
  if tag=='meta':
   key=attrs.get('property') or attrs.get('name')
   if key:
    if self.head:self.meta.setdefault(key,[]).append(attrs.get('content',''))
    else:self.outside.append(key)
  if tag=='link' and attrs.get('rel')=='canonical':self.canonical.append(attrs.get('href'))
  if tag=='a':self.links.append(attrs.get('href'))
 def handle_endtag(self,tag):
  if tag=='head':self.head=False
  if tag=='title':self.capture=False
 def handle_data(self,data):
  if self.capture:self.titles[-1]+=data
p=Page();p.feed(sys.stdin.read());print(json.dumps({'meta':p.meta,'outside':p.outside,'titles':p.titles,'canonical':p.canonical,'links':p.links}))
`;
const parse = html => JSON.parse(execFileSync('python3', ['-c', htmlParser], {input: html, encoding: 'utf8'}));
const agents = ['TelegramBot (like TwitterBot)', 'WhatsApp/2.24.20.78 A', 'MAX'];

/** Uses a built, unmodified Next application with fresh synthetic local storage. */
export async function runSelectionSocialPreviewFixture({out = 'artifacts/selection-social-preview'} = {}) {
  const root = process.cwd(), web = path.join(root, 'apps/web'), data = path.join(web, 'data');
  const buildIdFile = path.join(web, '.next/BUILD_ID');
  assert.ok(existsSync(buildIdFile), 'Build the candidate Next application before this fixture');
  assert.equal(existsSync(data), false, 'Refusing to overwrite existing web data');
  const nextBuildId = readFileSync(buildIdFile, 'utf8').trim();
  assert.match(nextBuildId, /^[A-Za-z0-9_-]{1,128}$/);
  const startedAt = new Date().toISOString(), cases = [], evidence = [], screenshots = [], pageErrors = [];
  const passed = (id, checks) => cases.push({id, passed: true, checks: Object.fromEntries(checks.map(key => [key, true]))});
  await fs.mkdir(out, {recursive: true});
  const built = await build({stdin: {
    contents: `export {defaultShowcase} from './apps/web/lib/dealers/showcase-model.ts';export {cleanShareTarget} from './apps/web/lib/catalog/short-share.ts';export {SELECTION_TITLE} from './apps/web/lib/dealers/selection-share.ts';`,
    resolveDir: root, sourcefile: 'selection-preview-seed.ts', loader: 'ts',
  }, bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false, tsconfig: 'apps/web/tsconfig.json'});
  const module = {exports: {}};
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const {defaultShowcase, cleanShareTarget, SELECTION_TITLE} = module.exports;
  const write = async (file, value) => {
    const target = path.join(data, file); await fs.mkdir(path.dirname(target), {recursive: true});
    await fs.writeFile(target, JSON.stringify(value)); return target;
  };
  const id = 'fixture_preview', hiddenId = 'fixture_hidden', name = 'Синтетический дилер';
  const showcase = {...defaultShowcase(id, name), citySlug: 'fixture', slug: 'preview',
    profileEnabled: true, banner: '/dealers/topavto-banner-v3.webp', privateNote: 'PRIVATE_FIXTURE_CRM'};
  const target = cleanShareTarget(`/dealers/${id}?city=Новосибирск&market=china&make=Audi&model=Q5&budget=2500000&preview=1&token=PRIVATE_FIXTURE_TOKEN`, false);
  const customTitle = 'Для Марии & «Audi» <script>alert("fixture")</script>';
  const customTarget = cleanShareTarget(target.path, false, customTitle);
  const recordFiles = new Map();
  const seed = async (record, salt = '') => {
    const token = createHash('sha256').update(JSON.stringify(record) + salt).digest('base64url').slice(0, 16);
    const file = await write(`public-share-links/${token.slice(0, 2)}/${token}.json`, record);
    recordFiles.set(file, await fs.readFile(file, 'utf8')); return `/s/${token}`;
  };
  let server, browser, serverLog;
  const externalLog = path.resolve(out, 'server-external-attempts.jsonl');
  await fs.writeFile(externalLog, '');
  const guard = path.resolve(out, 'server-network-guard.mjs');
  await fs.writeFile(guard, `import fs from 'node:fs';\nglobalThis.fetch=async input=>{let origin;try{origin=new URL(typeof input==='string'||input instanceof URL?input:input.url).origin;}catch{origin='invalid';}fs.appendFileSync(${JSON.stringify(externalLog)},JSON.stringify({origin})+'\\n');throw Error('synthetic_preview_external_fetch_blocked');};\n`);
  try {
    await write('dealers/dealers.json', [{id, name, status: 'verified'}, {id: hiddenId, name: 'PRIVATE_FIXTURE_COMPANY', status: 'verified'}]);
    await write(`dealers/showcases/${id}.json`, showcase);
    await write(`dealers/showcases/${hiddenId}.json`, {...defaultShowcase(hiddenId, 'PRIVATE_FIXTURE_COMPANY'), profileEnabled: false});
    for (const dealer of [id, hiddenId]) await write(`dealers/memberships/${dealer}.json`, {version: 0, partnerUntil: '2300-01-01T00:00:00Z', history: []});
    await write('settings/public-features.json', {version: 0, affiliatesEnabled: false});
    const original = await seed(target), revised = [await seed(target, ':selection-preview-v1'), await seed(target, ':selection-preview-v2')];
    const custom = await seed(customTarget), hidden = await seed(cleanShareTarget(`/dealers/${hiddenId}?city=Новосибирск`, false));
    const reservation = net.createServer();
    await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
    const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
    const origin = `http://127.0.0.1:${port}`;
    serverLog = openSync(path.resolve(out, 'next-server.log'), 'w');
    server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: web, env: {...process.env, JSON_STORAGE_DRIVER: 'local', AVTOCENA_RELEASE_SHA: '', NEXT_TELEMETRY_DISABLED: '1', NODE_OPTIONS: `--import=${guard}`},
      stdio: ['ignore', serverLog, serverLog],
    });
    const request = (url, {method = 'GET', userAgent = agents[0]} = {}) => new Promise((resolve, reject) => {
      const req = http.request({host: '127.0.0.1', port, path: url, method, headers: {'User-Agent': userAgent}}, response => {
        const chunks = []; response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => {const bytes = Buffer.concat(chunks); resolve({status: response.statusCode, headers: response.headers, bytes, html: bytes.toString('utf8')});});
        response.on('error', reject);
      }); req.setTimeout(30000, () => req.destroy(Error('preview_fixture_request_timeout'))); req.on('error', reject); req.end();
    });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw Error(`Next stopped before ready (${server.exitCode})`);
      try {if ((await request('/api/health')).status === 200) {ready = true; break;}} catch {}
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal(ready, true, 'Next server must become ready');
    const expectedImage = 'https://avtocena.com/api/dealers/social-image/topavto-banner-v3.jpg';
    const expectedDescription = `${name}. Доставка: Новосибирск. Выбранные параметры и актуальные автомобили — в каталоге компании.`;
    const destination = '/fixture/preview' + new URL(target.path, 'https://avtocena.com').search + '#catalog';
    const expectPreview = (response, title, shortPath) => {
      assert.equal(response.status, 200); assert.match(response.headers['content-type'], /^text\/html/);
      assert.equal(response.headers.location, undefined); assert.equal(response.headers['set-cookie'], undefined);
      const page = parse(response.html);
      assert.deepEqual(page.titles, [title]); assert.deepEqual(page.meta['og:title'], [title]); assert.deepEqual(page.meta['twitter:title'], [title]);
      assert.deepEqual(page.meta['og:description'], [expectedDescription]); assert.deepEqual(page.meta['twitter:description'], [expectedDescription]);
      assert.deepEqual(page.meta['og:image'], [expectedImage]); assert.deepEqual(page.meta['twitter:image'], [expectedImage]);
      assert.deepEqual(page.meta['og:site_name'], [name]); assert.deepEqual(page.meta['og:locale'], ['ru_RU']);
      assert.deepEqual(page.meta['og:image:secure_url'], [expectedImage]); assert.deepEqual(page.meta['og:image:type'], ['image/jpeg']);
      assert.deepEqual(page.meta['og:image:alt'], [name]); assert.match((page.meta.robots || []).join(', '), /max-image-preview:large/);
      assert.deepEqual(page.meta['twitter:card'], ['summary_large_image']);
      assert.deepEqual(page.canonical, ['https://avtocena.com' + shortPath]); assert.deepEqual(page.meta['og:url'], page.canonical);
      assert.ok(page.links.includes(destination));
      assert.equal(page.outside.some(key => key.startsWith('og:') || key.startsWith('twitter:')), false, 'crawler metadata must be in the initial head');
      assert.doesNotMatch(response.html, /PRIVATE_FIXTURE_|<script>alert\("fixture"\)<\/script>/);
      return page;
    };
    for (const userAgent of agents) {
      const response = await request(original, {userAgent}); expectPreview(response, SELECTION_TITLE, original);
      evidence.push({case: 'default-crawler-head', userAgent, status: response.status, bytes: response.bytes.length, sha256: sha256(response.bytes)});
    }
    passed('default-crawler-head', ['realNext', 'crawlerHead', 'defaultTitle', 'description', 'canonical']);
    for (const userAgent of agents) {
      const response = await request(custom, {userAgent}); expectPreview(response, customTitle, custom);
      evidence.push({case: 'custom-crawler-head', userAgent, status: response.status, bytes: response.bytes.length, sha256: sha256(response.bytes)});
    }
    passed('custom-crawler-head', ['realNext', 'crawlerHead', 'storedTitle', 'escapedText', 'photoPreserved']);
    for (const shortPath of [original, ...revised]) expectPreview(await request(shortPath), SELECTION_TITLE, shortPath);
    for (const [file, originalBytes] of recordFiles) assert.equal(await fs.readFile(file, 'utf8'), originalBytes);
    passed('issued-token-compatibility', ['originalTokens', 'previousRevision', 'currentRevision', 'unchangedRecords', 'filtersPreserved']);
    const imagePath = new URL(expectedImage).pathname, photo = await request(imagePath), photoHead = await request(imagePath, {method: 'HEAD'});
    assert.equal(photo.status, 200); assert.equal(photo.headers['content-type'], 'image/jpeg');
    const decoded = await sharp(photo.bytes).metadata(); assert.equal(decoded.format, 'jpeg'); assert.equal(decoded.hasAlpha, false);
    assert.ok(decoded.width > 0 && decoded.width <= 1200); assert.ok(decoded.height > 0 && decoded.height <= 1200);
    assert.equal(photoHead.status, 200); assert.equal(photoHead.bytes.length, 0); assert.equal(photoHead.headers['content-type'], photo.headers['content-type']);
    assert.equal(photoHead.headers['content-length'], photo.headers['content-length']); assert.match(photo.headers['cache-control'], /^public,/);
    passed('public-jpeg', ['actualRoute', 'jpegDecoded', 'headParity', 'publicCache']);
    for (const url of ['/s/0000000000000000', hidden]) {
      const response = await request(url);
      // The original Next page streams HTTP 200 before its not-found UI; preserve that historical status.
      assert.equal(response.status, 200);
      const unavailable = parse(response.html), robots = (unavailable.meta.robots || []).join(', ');
      assert.match(robots, /(?:^|[, ])noindex(?:$|[, ])/); assert.match(robots, /(?:^|[, ])nofollow(?:$|[, ])/);
      assert.doesNotMatch(response.html, /PRIVATE_FIXTURE_|topavto-banner-v3\.jpg/);
      assert.deepEqual(unavailable.canonical, []);
      assert.equal((unavailable.meta['og:url'] || []).some(value => value.startsWith('https://avtocena.com/s/')), false);
      assert.equal(unavailable.meta['og:image'], undefined); assert.equal(unavailable.meta['twitter:image'], undefined);
      assert.notDeepEqual(unavailable.meta['og:description'], [expectedDescription]);
    }
    passed('unavailable-private', ['legacySoft404Status', 'noindexNofollow', 'noPrivateLeak', 'noSelectionMetadata']);
    for (const [url, status] of [[original, 200], ['/s/0000000000000000', 200], [hidden, 200]]) {
      const get = await request(url), head = await request(url, {method: 'HEAD'});
      assert.equal(get.status, status); assert.equal(head.status, status); assert.equal(head.bytes.length, 0);
      assert.equal(head.headers['content-type'], get.headers['content-type']); assert.equal(head.headers.location, undefined);
    }
    passed('head-parity', ['success', 'missing', 'unpublished', 'noBody']);
    const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
    browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_BIN || '/usr/bin/chromium', args: ['--no-sandbox']});
    const externalRequests = [];
    const protect = async context => context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {externalRequests.push({origin: url.origin}); return route.abort();}
      // The real global shell contains catalogue links. Do not let unrelated NextLink prefetches
      // turn this isolated sharing check into market/rate reads. Actual navigation stays untouched.
      if (route.request().headers()['next-router-prefetch'] === '1' || route.request().headers().purpose === 'prefetch') return route.abort();
      // Existing optional global chart labels request rates on mount; this test does not refresh FX.
      if (url.pathname === '/api/catalog/rates') return route.fulfill({json: {rates: []}});
      if (url.pathname === '/fixture/preview') return route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="ru"><body><h1>Синтетическая целевая страница</h1></body></html>'});
      return route.continue();
    });
    for (const width of [390, 1440]) {
      const noJs = await browser.newContext({viewport: {width, height: 850}, javaScriptEnabled: false}); await protect(noJs);
      const visible = await noJs.newPage(); await visible.goto(origin + original, {waitUntil: 'domcontentloaded'});
      // Next can stream this safe server anchor inside a hidden fragment without JavaScript.
      // Verify the historical href without claiming that the fragment is visible.
      assert.equal(await visible.locator('a').filter({hasText: /^Открыть подборку автомобилей$/}).getAttribute('href'), destination);
      await noJs.close();
      for (const blocked of [false, true]) {
        const context = await browser.newContext({viewport: {width, height: 850}}); await protect(context);
        await context.addCookies([{name: 'avtocena_city', value: encodeURIComponent('Омск'), url: origin}]);
        await context.addInitScript(blocked => {
          if (location.pathname.startsWith('/s/')) localStorage.setItem('avtocena_city', 'Омск');
          if (blocked) Storage.prototype.setItem = () => {throw new Error('fixture_storage_denied');};
        }, blocked);
        const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin + original, {waitUntil: 'domcontentloaded'}); await page.waitForURL(url => url.pathname === '/fixture/preview');
        assert.equal(page.url(), origin + destination); assert.equal(await page.getByRole('heading', {name: 'Синтетическая целевая страница'}).isVisible(), true);
        const cookies = await context.cookies(); assert.equal(decodeURIComponent(cookies.find(cookie => cookie.name === 'avtocena_city').value), 'Новосибирск');
        if (!blocked) {
          assert.equal(await page.evaluate(() => localStorage.getItem('avtocena_city')), 'Новосибирск');
          const screenshotPath = `${out}/${width}-next-preview.png`; await page.screenshot({path: screenshotPath});
          screenshots.push({width, height: 850, path: path.basename(screenshotPath), sha256: sha256(await fs.readFile(screenshotPath))});
        }
        assert.deepEqual(errors, []); pageErrors.push(...errors); await context.close();
      }
      passed(`redirect-city-${width}`, ['realHydration', 'exactDestination', 'selectionCity', 'priorCityReplaced', 'blockedLocalStorage', 'noScriptLink', 'noPageErrors']);
    }
    const robots = await request('/robots.txt'); assert.equal(robots.status, 200);
    for (const ua of ['TelegramBot', 'WhatsApp', 'MAX', 'UnidentifiedPreview']) {
      const allowed = url => evaluateRobots(robots.html, new URL(url, 'https://avtocena.com').href, ua).allowed;
      assert.equal(allowed(original), true); assert.equal(allowed(imagePath), true);
      assert.equal(allowed('/api/dealers/fixture/media/00000000-0000-0000-0000-000000000001'), true);
      for (const url of ['/api/share', '/api/crm/clients', '/api/dealers/fixture/showcase', '/crm', '/login']) assert.equal(allowed(url), false);
    }
    assert.deepEqual(robots.html.split(/\r?\n/).filter(line => line.startsWith('Sitemap: ')), [
      'Sitemap: https://avtocena.com/sitemap.xml', 'Sitemap: https://avtocena.com/cars/autocatalog/sitemap.xml',
      'Sitemap: https://avtocena.com/cars/models-sitemap.xml', 'Sitemap: https://avtocena.com/cars/sitemap.xml',
    ]);
    passed('public-preview-robots', ['shortLinkAllowed', 'dealerPhotoAllowed', 'privateApiBlocked', 'sitemapsPreserved']);
    externalRequests.push(...(await fs.readFile(externalLog, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line)));
    assert.deepEqual(externalRequests, []); assert.deepEqual(pageErrors, []);
    return {startedAt, finishedAt: new Date().toISOString(), nextBuildId, cases, evidence, screenshots, externalRequests, pageErrors};
  } finally {
    await browser?.close();
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await Promise.race([new Promise(resolve => server.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 3000))]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    if (serverLog !== undefined) closeSync(serverLog);
    await fs.rm(data, {recursive: true, force: true});
  }
}
