import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import http from 'node:http';
import {createRequire} from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import {build} from 'esbuild';
import sharp from 'sharp';
import {evaluateRobots} from '../../scripts/catalog-source-access-probe-v1.mjs';

const htmlParser = String.raw`
import sys,json
from html.parser import HTMLParser
class Page(HTMLParser):
 def __init__(self):
  super().__init__();self.head=False;self.capture=None;self.meta={};self.outside=[];self.titles=[];self.canonical=[];self.scripts=[];self.main={};self.links=[]
 def handle_starttag(self,tag,items):
  attrs=dict(items)
  if tag=='head':self.head=True
  if tag=='title':self.capture=['title','']
  if tag=='script':self.capture=['script','']
  if tag=='meta':
   key=attrs.get('property') or attrs.get('name')
   if key:
    if self.head:self.meta.setdefault(key,[]).append(attrs.get('content',''))
    else:self.outside.append(key)
  if tag=='link' and attrs.get('rel')=='canonical':self.canonical.append(attrs.get('href'))
  if tag=='main':self.main=attrs
  if tag=='a':self.links.append(attrs.get('href'))
 def handle_endtag(self,tag):
  if tag=='head':self.head=False
  if self.capture and self.capture[0]==tag:
   (self.titles if tag=='title' else self.scripts).append(self.capture[1]);self.capture=None
 def handle_data(self,data):
  if self.capture:self.capture[1]+=data
p=Page();p.feed(sys.stdin.read());print(json.dumps({'meta':p.meta,'outside':p.outside,'titles':p.titles,'canonical':p.canonical,'scripts':p.scripts,'main':p.main,'links':p.links}))
`;
const parse = html => JSON.parse(execFileSync('python3', ['-c', htmlParser], {input: html, encoding: 'utf8'}));
const require = createRequire(import.meta.url);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const publicImage = number => `/api/dealers/external/media/00000000-0000-0000-0000-${String(number).padStart(12, '0')}`;
const imageUrl = number => `https://avtocena.com${publicImage(number)}?format=jpeg`;
const show = () => ({
  dealerId: 'external', name: 'Авто Пример', description: 'Описание компании',
  citySlug: 'sample', slug: 'dealer', banner: publicImage(1), bannerMobile: publicImage(3),
  extraBanners: [{id: 'extra', desktop: publicImage(4), mobile: ''}],
  logoLight: publicImage(2), logoDark: '', headerIcon: publicImage(5),
  profileEnabled: true, buyersEnabled: false, buyerPhotos: [], offices: [],
  specialHeading: '', privateNote: 'PRIVATE_CRM_VALUE',
});

export async function runSelectionSocialPreviewFixture() {
  const startedAt = new Date().toISOString();
  const state = {records: new Map(), showcase: show(), storageFailure: false, offerCalls: [], showcaseReads: 0, externalRequests: []};
  state.storage = {
    readJson: async (key, fallback) => {
      if (state.storageFailure) throw Error('PRIVATE_STORAGE_FAILURE');
      return state.records.get(key) ?? fallback;
    },
    writeJson: async (key, value) => {assert.equal(state.records.has(key), false); state.records.set(key, value);},
  };
  const globalKey = '__selectionSocialPreviewFixture';
  const previousState = globalThis[globalKey], previousFetch = globalThis.fetch;
  globalThis[globalKey] = state;
  globalThis.fetch = async input => {
    state.externalRequests.push({origin: new URL(typeof input === 'string' ? input : input.url).origin});
    throw Error('selection_fixture_external_request_forbidden');
  };
  const stateRef = `globalThis.${globalKey}`;
  const mocks = {
    react: 'export const cache=fn=>fn;',
    '@/lib/catalog/short-share': `import {readShortShare as readShortShareRecord,createShortShare as createShortShareRecord,cleanShareTarget} from ${JSON.stringify(path.resolve('apps/web/lib/catalog/short-share.ts'))};export {cleanShareTarget,readShortShareRecord,createShortShareRecord};export const readShortShare=token=>readShortShareRecord(token,${stateRef}.storage);`,
    'fixture:data': 'export class StorageConflictError extends Error{};export const getJsonStorage=()=>{throw Error("unexpected_default_storage")};',
    'fixture:showcase': `export const readShowcase=async()=>{${stateRef}.showcaseReads++;return ${stateRef}.showcase;};`,
    'fixture:program': 'export const availableShowcase=async stored=>stored;',
    '@/lib/catalog/offer-metadata': `export async function generateOfferMetadata(input){const id=(await input.params).id,query=await input.searchParams;${stateRef}.offerCalls.push({id,query});return {title:'Синтетический автомобиль',description:'Сохранённый расчёт: '+query.calculation,alternates:{canonical:'https://avtocena.com/cars/offer/'+id+'/model-2024'},openGraph:{type:'website',title:'Синтетический автомобиль',description:'Сохранённый расчёт: '+query.calculation,url:'https://avtocena.com/cars/offer/'+id,images:[{url:'https://avtocena.com/fixture-car.jpg',alt:'Синтетический автомобиль'}]},twitter:{card:'summary_large_image',title:'Синтетический автомобиль',images:['https://avtocena.com/fixture-car.jpg']}};}`,
  };
  // Keep the actual token validation/storage, public field projection, metadata and route response.
  const built = await build({
    stdin: {
      contents: `export {GET,HEAD} from ${JSON.stringify(path.resolve('apps/web/app/(public)/s/[token]/route.ts'))};export {GET as imageGET,HEAD as imageHEAD} from ${JSON.stringify(path.resolve('apps/web/app/(public)/api/dealers/social-image/[asset]/route.ts'))};export {GET as robotsGET} from ${JSON.stringify(path.resolve('apps/web/app/robots.txt/route.ts'))};export {DEALER_STATIC_SOCIAL_ASSETS} from ${JSON.stringify(path.resolve('apps/web/lib/dealers/social-preview-assets.ts'))};export {cleanShareTarget,createShortShareRecord} from '@/lib/catalog/short-share';`,
      resolveDir: process.cwd(), sourcefile: 'selection-social-fixture-entry.ts', loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
    tsconfig: 'apps/web/tsconfig.json',
    plugins: [{name: 'selection-public-fixtures', setup(builder) {
      builder.onResolve({filter: /.*/}, args => {
        if (Object.hasOwn(mocks, args.path)) return {path: args.path, namespace: 'fixture'};
        if (args.path === '../data' && args.importer.endsWith('/catalog/short-share.ts')) return {path: 'fixture:data', namespace: 'fixture'};
        if (args.path === './showcase-store' && args.importer.endsWith('/dealers/selection-share-server.ts')) return {path: 'fixture:showcase', namespace: 'fixture'};
        if (args.path === './program-store' && args.importer.endsWith('/dealers/selection-share-server.ts')) return {path: 'fixture:program', namespace: 'fixture'};
      });
      builder.onLoad({filter: /.*/, namespace: 'fixture'}, args => ({contents: mocks[args.path], resolveDir: process.cwd()}));
    }}],
  });
  const module = {exports: {}};
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, module, module.exports);
  const {GET, HEAD, imageGET, imageHEAD, robotsGET, DEALER_STATIC_SOCIAL_ASSETS, cleanShareTarget, createShortShareRecord} = module.exports;
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const token = decodeURIComponent(url.pathname.slice('/s/'.length));
      const incoming = new Request('https://avtocena.com' + request.url, {method: request.method, headers: request.headers});
      const imagePrefix = '/api/dealers/social-image/';
      const result = url.pathname === '/robots.txt' ? robotsGET() : url.pathname.startsWith(imagePrefix)
        ? await (request.method === 'HEAD' ? imageHEAD : imageGET)(incoming, {params: Promise.resolve({asset: decodeURIComponent(url.pathname.slice(imagePrefix.length))})})
        : await (request.method === 'HEAD' ? HEAD : GET)(incoming, {params: Promise.resolve({token})});
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch {response.writeHead(500); response.end('fixture_handler_failure');}
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const request = (url, method = 'GET', userAgent = 'Mozilla/5.0') => new Promise((resolve, reject) => {
    const req = http.request({host: '127.0.0.1', port, path: url, method, headers: {'User-Agent': userAgent}}, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {const bytes = Buffer.concat(chunks); resolve({status: response.statusCode, headers: response.headers, html: bytes.toString('utf8'), bytes});});
      response.on('error', reject);
    });
    req.on('error', reject); req.end();
  });
  const cases = [], evidence = [];
  const passed = (id, checks) => cases.push({id, passed: true, checks: Object.fromEntries(checks.map(key => [key, true]))});
  const expectPreview = (response, expectedTitle, expectedImage = imageUrl(1)) => {
    assert.equal(response.status, 200);
    assert.match(response.headers['content-type'], /^text\/html; charset=utf-8$/);
    assert.equal(response.headers.location, undefined);
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(response.headers['cache-control'], 'no-store');
    const page = parse(response.html);
    assert.deepEqual(page.titles, [expectedTitle]);
    assert.deepEqual(page.meta['og:title'], [expectedTitle]);
    assert.deepEqual(page.meta['twitter:title'], [expectedTitle]);
    assert.deepEqual(page.outside, []);
    assert.deepEqual(page.meta['og:site_name'], ['Авто Пример']);
    assert.deepEqual(page.meta['og:locale'], ['ru_RU']);
    assert.deepEqual(page.meta['og:description'], ['Авто Пример. Доставка: Новосибирск. Выбранные параметры и актуальные автомобили — в каталоге компании.']);
    assert.deepEqual(page.meta['twitter:description'], page.meta['og:description']);
    assert.deepEqual(page.meta['og:image'], expectedImage ? [expectedImage] : undefined);
    assert.deepEqual(page.meta['twitter:image'], expectedImage ? [expectedImage] : undefined);
    assert.deepEqual(page.meta['twitter:card'], [expectedImage ? 'summary_large_image' : 'summary']);
    if (expectedImage) {
      assert.deepEqual(page.meta['og:image:secure_url'], [expectedImage]);
      assert.deepEqual(page.meta['og:image:type'], ['image/jpeg']);
      assert.deepEqual(page.meta['og:image:alt'], ['Авто Пример — подборка автомобилей']);
    }
    assert.equal(page.meta['og:image:width'], undefined, 'unknown image size is not invented');
    assert.equal(page.meta['og:image:height'], undefined);
    assert.equal(page.scripts.length, 1);
    assert.doesNotMatch(response.html, /http-equiv=["']refresh|__next|PRIVATE_CRM_VALUE|PRIVATE_STORAGE_FAILURE/);
    assert.ok(Buffer.byteLength(response.html) < 16000);
    return page;
  };
  const defaultTitle = 'Подборка вариантов по вашему запросу';
  const target = cleanShareTarget('/dealers/external?city=Новосибирск&market=china&make=Audi&model=Q5&budget=2500000&token=PRIVATE_TOKEN', false);
  let defaultUrl, defaultPage;
  try {
    defaultUrl = await createShortShareRecord(target, state.storage);
    let firstHash;
    for (const [name, userAgent] of [
      ['browser', 'Mozilla/5.0'], ['telegram', 'TelegramBot (like TwitterBot)'],
      ['whatsapp', 'WhatsApp/2.24.20.78 A'], ['max', 'MaxBot'],
      ['vk', 'vkShare'], ['discord', 'Discordbot/2.0'], ['unknown', 'UnidentifiedPreview/1.0'], ['empty', ''],
    ]) {
      const response = await request(defaultUrl, 'GET', userAgent);
      defaultPage = expectPreview(response, defaultTitle);
      assert.deepEqual(defaultPage.canonical, ['https://avtocena.com' + defaultUrl]);
      assert.deepEqual(defaultPage.meta['og:url'], defaultPage.canonical);
      const hash = sha256(response.html); if (firstHash) assert.equal(hash, firstHash); else firstHash = hash;
      evidence.push({id: name, bytes: Buffer.byteLength(response.html), sha256: hash, status: response.status});
    }
    passed('default-all-agents', ['completeHead', 'allUserAgents', 'sameHtml', 'noServerRedirect', 'compactHtml']);

    const custom = cleanShareTarget(target.path, false, '  Для Марии & «Audi» <script>alert("x")</script>\u2028\u2029  ');
    const customUrl = await createShortShareRecord(custom, state.storage);
    const customResponse = await request(customUrl);
    const customPage = expectPreview(customResponse, custom.title);
    assert.notEqual(customUrl, defaultUrl); assert.equal(customPage.scripts.length, 1);
    assert.doesNotMatch(customPage.scripts[0], /Марии|alert|Audi|<\/script/);
    assert.match(customResponse.html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.equal(state.records.get(`public-share-links/${customUrl.slice(3, 5)}/${customUrl.slice(3)}.json`).title, custom.title);
    passed('custom-title', ['storedTitle', 'headTitle', 'escapedHtml', 'noScriptInjection']);

    for (const salt of ['', ':selection-preview-v1']) {
      const token = createHash('sha256').update(JSON.stringify(target) + salt).digest('base64url').slice(0, 16);
      const key = `public-share-links/${token.slice(0, 2)}/${token}.json`;
      state.records.set(key, structuredClone(target));
      const before = JSON.stringify(state.records.get(key));
      const response = await request('/s/' + token);
      const page = expectPreview(response, defaultTitle);
      assert.notEqual('/s/' + token, defaultUrl);
      assert.equal(JSON.stringify(state.records.get(key)), before);
      const destination = new URL(page.main['data-share-target'], 'https://avtocena.com');
      assert.equal(destination.pathname, '/sample/dealer');
      assert.equal(destination.hash, '#catalog');
      for (const [key, value] of new URL(target.path, 'https://avtocena.com').searchParams) assert.equal(destination.searchParams.get(key), value);
      assert.equal(destination.searchParams.has('token'), false);
    }
    assert.equal(await createShortShareRecord(target, state.storage), defaultUrl);
    passed('legacy-links', ['originalTokens', 'previousRevision', 'newRevision', 'unchangedRecords', 'filtersPreserved']);

    for (const [overrides, expected] of [
      [{}, 1], [{banner: ''}, 3], [{banner: '', bannerMobile: ''}, 4],
      [{banner: '', bannerMobile: '', extraBanners: []}, 2],
      [{banner: '', bannerMobile: '', extraBanners: [], logoLight: '', logoDark: ''}, 5],
      [{banner: '', bannerMobile: '', extraBanners: [], logoLight: '', logoDark: '', headerIcon: ''}, null],
    ]) {
      state.showcase = {...show(), ...overrides};
      expectPreview(await request(defaultUrl), defaultTitle, expected ? imageUrl(expected) : null);
    }
    for (const [asset, source] of Object.entries(DEALER_STATIC_SOCIAL_ASSETS)) {
      state.showcase = {...show(), banner: source};
      const url = `/api/dealers/social-image/${asset}`;
      expectPreview(await request(defaultUrl), defaultTitle, 'https://avtocena.com' + url);
      const get = await request(url), head = await request(url, 'HEAD');
      assert.equal(get.status, 200); assert.equal(head.status, 200);
      assert.equal(get.headers['content-type'], 'image/jpeg');
      assert.equal(Number(get.headers['content-length']), get.bytes.length);
      assert.deepEqual([...get.bytes.subarray(0, 3)], [255, 216, 255]);
      assert.ok(get.bytes.length > 0 && get.bytes.length <= 2 * 1024 * 1024);
      const decoded = await sharp(get.bytes).metadata();
      assert.equal(decoded.format, 'jpeg'); assert.equal(decoded.hasAlpha, false);
      assert.ok(decoded.width > 0 && decoded.width <= 1200 && decoded.height > 0 && decoded.height <= 1200);
      assert.equal(head.bytes.length, 0);
      for (const key of ['content-type', 'content-length', 'cache-control', 'x-content-type-options']) assert.equal(head.headers[key], get.headers[key]);
    }
    for (const asset of ['unknown.jpg', '__proto__', '..%2F..%2F.env', '%2Fetc%2Fpasswd', 'https%3A%2F%2Fevil.example%2Fimage.jpg']) {
      const response = await request('/api/dealers/social-image/' + asset);
      assert.equal(response.status, 404); assert.equal(response.bytes.length, 0);
    }
    state.showcase = show();
    passed('dealer-photo-fallbacks', ['banner', 'mobileBanner', 'extraBanner', 'logo', 'headerIcon', 'noInventedImage', 'jpegMetadata', 'staticAssetJpeg', 'staticAssetBounds', 'staticAssetTraversal', 'staticAssetHeadParity']);

    for (const url of ['/s/0000000000000000', '/s/not-a-token']) {
      const response = await request(url); const page = parse(response.html);
      assert.equal(response.status, 404); assert.equal(page.meta['og:title'], undefined); assert.equal(page.meta['og:image'], undefined);
      assert.deepEqual(page.scripts, []);
    }
    state.showcase = {...show(), profileEnabled: false, name: 'PRIVATE_UNPUBLISHED_COMPANY'};
    const unavailable = await request(defaultUrl);
    assert.equal(unavailable.status, 404); assert.doesNotMatch(unavailable.html, /PRIVATE_|Авто Пример|api\/dealers|sample\/dealer/);
    assert.deepEqual(parse(unavailable.html).meta.robots, ['noindex, nofollow']);
    state.showcase = show(); state.storageFailure = true;
    const failed = await request(defaultUrl);
    assert.equal(failed.status, 503); assert.equal(failed.headers['retry-after'], '30');
    assert.doesNotMatch(failed.html, /PRIVATE_|Авто Пример|api\/dealers|sample\/dealer/);
    state.storageFailure = false;
    passed('unavailable-private', ['missing404', 'unpublished404', 'noPrivateLeak', 'storageFailure503']);

    let offerPage;
    for (const legacyPath of ['/cars/offer/abc/model-2024', '/cars/offer/model-2024--abc', '/cars/offer/abc']) {
      for (const mini of [true, false]) {
        const car = cleanShareTarget(legacyPath + '?calculation=saved-version&dealer=external&powerHp=150&estimate=&direct=1', mini);
        const url = await createShortShareRecord(car, state.storage);
        const prior = state.showcaseReads;
        const response = await request(url + '?open=web');
        offerPage = parse(response.html);
        assert.equal(response.status, 200); assert.equal(state.showcaseReads, prior);
        assert.deepEqual(offerPage.canonical, ['https://avtocena.com/cars/offer/abc/model-2024']);
        assert.deepEqual(offerPage.meta['og:url'], ['https://avtocena.com' + url]);
        assert.deepEqual(offerPage.meta['og:title'], ['Синтетический автомобиль']);
        assert.deepEqual(offerPage.meta['og:description'], ['Сохранённый расчёт: saved-version']);
        assert.equal(offerPage.main['data-share-target'], car.path);
        assert.equal(offerPage.main['data-share-selection'], 'false');
        assert.doesNotMatch(response.html, /t\.me|tg:\/\/|Telegram\.WebApp/);
        assert.deepEqual(state.offerCalls.at(-1), {id: 'abc', query: Object.fromEntries(new URL(car.path, 'https://avtocena.com').searchParams)});
      }
    }
    passed('legacy-offer', ['stableIdentity', 'calculationContext', 'canonicalPreserved', 'websiteDestination', 'noSelectionLookup']);

    const runRedirect = (page, options = {}) => {
      const replacements = [], storage = [], cookies = [], events = [];
      const attributes = {...page.main, ...(options.attributes || {})};
      const document = {querySelector: () => ({getAttribute: name => attributes[name]})};
      Object.defineProperty(document, 'cookie', {set: value => {if (options.storageBlocked) throw Error('blocked_cookie'); cookies.push(value);}});
      const context = {
        document, URL, Event, localStorage: {setItem: (key, value) => {if (options.storageBlocked) throw Error('blocked_storage'); storage.push([key, value]);}},
        window: {location: {origin: 'https://avtocena.com', replace: value => replacements.push(value)}, dispatchEvent: event => events.push(event.type)},
      };
      vm.runInNewContext(page.scripts[0], context, {timeout: 1000});
      return {replacements, storage, cookies, events};
    };
    const ordinary = runRedirect(defaultPage);
    assert.deepEqual(ordinary.replacements, [defaultPage.main['data-share-target']]);
    assert.deepEqual(ordinary.storage, [['avtocena_city', 'Новосибирск']]);
    assert.match(ordinary.cookies[0], /^avtocena_city=%D0/);
    assert.deepEqual(ordinary.events, ['avtocena:city-changed']);
    assert.deepEqual(runRedirect(defaultPage, {storageBlocked: true}).replacements, ordinary.replacements);
    const offered = runRedirect(offerPage); assert.deepEqual(offered.storage, []); assert.deepEqual(offered.cookies, []);
    assert.deepEqual(offered.replacements, [offerPage.main['data-share-target']]);
    const invalidCity = runRedirect(defaultPage, {attributes: {'data-share-target': '/dealers/external?selection=1&city=%3Cscript%3E#catalog'}});
    assert.deepEqual(invalidCity.storage, []); assert.equal(invalidCity.replacements.length, 1);
    for (const target of ['https://evil.example', '//evil.example', 'javascript:alert(1)']) {
      assert.deepEqual(runRedirect(defaultPage, {attributes: {'data-share-target': target}}).replacements, []);
    }
    assert.equal(defaultPage.links.includes(defaultPage.main['data-share-target']), true);
    passed('redirect-city-fallbacks', ['selectionCity', 'blockedStorage', 'offerPreserved', 'invalidCity', 'unsafeTargetRejected']);

    for (const [url, status, unavailable] of [[defaultUrl, 200, false], ['/s/0000000000000000', 404, false], [defaultUrl, 503, true]]) {
      state.storageFailure = unavailable;
      const get = await request(url), head = await request(url, 'HEAD');
      assert.equal(get.status, status); assert.equal(head.status, status); assert.equal(head.html, '');
      for (const key of ['content-type', 'content-language', 'cache-control', 'x-content-type-options', 'retry-after', 'location', 'set-cookie']) assert.equal(head.headers[key], get.headers[key], key);
    }
    state.storageFailure = false;
    passed('head-parity', ['success', 'missing', 'unavailable', 'noBody', 'sameHeaders']);

    // A successful direct image GET does not establish that a crawler may fetch it.
    // Evaluate the actual public policy with the existing independent REP reader.
    const robots = await request('/robots.txt');
    assert.equal(robots.status, 200);
    assert.match(robots.headers['content-type'], /^text\/plain; charset=utf-8$/);
    for (const userAgent of ['TelegramBot', 'WhatsApp', 'MaxBot', 'vkShare', 'Discordbot',
      'UnidentifiedPreview', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot']) {
      const allowed = url => evaluateRobots(robots.html, new URL(url, 'https://avtocena.com').href, userAgent).allowed;
      assert.equal(allowed(defaultUrl), true, 'short selection page remains crawlable');
      assert.equal(allowed(defaultPage.meta['og:image'][0]), true, 'uploaded dealer preview image must be crawlable');
      assert.equal(allowed(publicImage(1)), true, 'the original public dealer media remains crawlable');
      for (const asset of Object.keys(DEALER_STATIC_SOCIAL_ASSETS))
        assert.equal(allowed('/api/dealers/social-image/' + asset), true, 'static dealer preview image must be crawlable');
      for (const url of ['/api/catalog/images/example.jpg', '/api/catalog/photo/example.jpg'])
        assert.equal(allowed(url), true, 'existing catalogue image policy is preserved');
      for (const url of ['/api/', '/api/share', '/api/dealers/external', '/api/dealers/external/showcase',
        '/api/dealers/external/staff', '/api/dealers/external/media', '/api/crm/clients',
        '/crm', '/login', '/favorites', '/mcp'])
        assert.equal(allowed(url), false, 'private and administrative routes remain excluded');
    }
    assert.deepEqual(robots.html.split(/\r?\n/).filter(line => line.startsWith('Sitemap: ')), [
      'Sitemap: https://avtocena.com/sitemap.xml',
      'Sitemap: https://avtocena.com/cars/autocatalog/sitemap.xml',
      'Sitemap: https://avtocena.com/cars/models-sitemap.xml',
      'Sitemap: https://avtocena.com/cars/sitemap.xml',
    ]);
    passed('public-preview-robots', ['shortLinkAllowed', 'uploadedDealerPhotoAllowed', 'staticDealerPhotoAllowed',
      'catalogPhotosPreserved', 'privateApiBlocked', 'sitemapsPreserved']);
    assert.deepEqual(state.externalRequests, []);
    return {startedAt, finishedAt: new Date().toISOString(), cases, evidence, externalRequests: state.externalRequests};
  } finally {
    await new Promise(resolve => server.close(resolve));
    globalThis.fetch = previousFetch;
    if (previousState === undefined) delete globalThis[globalKey]; else globalThis[globalKey] = previousState;
  }
}
