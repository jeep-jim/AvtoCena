import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {build} from 'esbuild';

test('selection preview keeps current public dealer photo fallbacks and does not expose unpublished or private details', async () => {
  const state = globalThis as any;
  const mocks:Record<string,string> = {
    react: 'export const cache=fn=>fn;',
    './showcase-store': 'export const readShowcase=async()=>globalThis.__previewShowcase;',
    './program-store': 'export const availableShowcase=async value=>value;',
  };
  const built = await build({stdin: {
    contents: `export {readDealerSelection} from './apps/web/lib/dealers/selection-share-server.ts';export {defaultShowcase} from './apps/web/lib/dealers/showcase-model.ts';export {cleanShareTarget} from './apps/web/lib/catalog/short-share.ts';`,
    resolveDir: process.cwd(), sourcefile: 'preview-contract.ts', loader: 'ts',
  }, bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false, plugins: [{name: 'synthetic-dealer-storage', setup(builder) {
    builder.onResolve({filter: /.*/}, args => Object.hasOwn(mocks,args.path) && (args.path === 'react' || args.importer.endsWith('/dealers/selection-share-server.ts')) ? {path: args.path, namespace: 'fixture'} : undefined);
    builder.onLoad({filter: /.*/, namespace: 'fixture'}, args => ({contents: mocks[args.path], resolveDir: process.cwd()}));
  }}]});
  const module = {exports: {} as any};
  new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
  const {readDealerSelection, defaultShowcase, cleanShareTarget} = module.exports;
  const base = {...defaultShowcase('fixture', 'Синтетическая компания'), profileEnabled: true, citySlug: 'sample', slug: 'dealer', privateNote: 'PRIVATE_FIXTURE',
    banner: '/dealers/topavto-banner-v3.webp', bannerMobile: '/api/dealers/fixture/media/mobile',
    extraBanners: [{id: 'extra', desktop: '/api/dealers/fixture/media/extra', mobile: ''}],
    logoLight: '/api/dealers/fixture/media/logo', logoDark: '', headerIcon: '/api/dealers/fixture/media/icon'};
  const target = cleanShareTarget('/dealers/fixture?city=Новосибирск&make=Audi&market=china&token=PRIVATE_TOKEN', false);
  try {
    for (const [overrides, image] of [
      [{}, 'https://avtocena.com/api/dealers/social-image/topavto-banner-v3.jpg'],
      [{banner: ''}, 'https://avtocena.com/api/dealers/fixture/media/mobile?format=jpeg'],
      [{banner: '', bannerMobile: ''}, 'https://avtocena.com/api/dealers/fixture/media/extra?format=jpeg'],
      [{banner: '', bannerMobile: '', extraBanners: []}, 'https://avtocena.com/api/dealers/fixture/media/logo?format=jpeg'],
      [{banner: '', bannerMobile: '', extraBanners: [], logoLight: ''}, 'https://avtocena.com/api/dealers/fixture/media/icon?format=jpeg'],
      [{banner: '', bannerMobile: '', extraBanners: [], logoLight: '', headerIcon: ''}, null],
    ] as const) {
      state.__previewShowcase = {...base, ...overrides};
      const selection = await readDealerSelection(target);
      assert.deepEqual(selection.images, image ? [image] : []);
      assert.equal(selection.description, 'Синтетическая компания. Доставка: Новосибирск. Выбранные параметры и актуальные автомобили — в каталоге компании.');
      const destination = new URL(selection.path, 'https://avtocena.com');
      assert.equal(destination.pathname, '/sample/dealer'); assert.equal(destination.hash, '#catalog');
      assert.equal(destination.searchParams.get('city'), 'Новосибирск'); assert.equal(destination.searchParams.get('make'), 'Audi');
      assert.doesNotMatch(JSON.stringify(selection), /PRIVATE_/);
    }
    state.__previewShowcase = {...base, profileEnabled: false}; assert.equal(await readDealerSelection(target), null);
    state.__previewShowcase = null; assert.equal(await readDealerSelection(target), null);
  } finally {delete state.__previewShowcase;}
});
