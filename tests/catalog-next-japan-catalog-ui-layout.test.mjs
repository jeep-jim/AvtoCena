import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readJapanCatalogUiLayout, verifyJapanCatalogUiLayout}
  from '../scripts/catalog-next/japan-catalog-ui-browser.mjs';

const CARD = 'article.ac-catalog-card,article.ac-catalog-list-row';

// Execute the actual browser collector against both committed DOM structures.
// Geometry and decode states are controlled independently; a wrapper alone
// cannot stand in for a visible image or the real accessible failure control.
function layoutFixture(options = {}) {
  const element = (textContent = '', {hidden = false, zero = false, attrs = {}} = {}) => ({
    textContent, style: {display: 'block', visibility: hidden ? 'hidden' : 'visible'},
    getBoundingClientRect: () => ({left: 0, top: 0, width: zero ? 0 : 300, height: zero ? 0 : 140}),
    getAttribute: name => attrs[name] ?? null,
  });
  const cards = Array.from({length: 48}, (_, index) => {
    const primary = options.noImage ? null : Object.assign(element('', {
      hidden: options.hiddenPrimary || options.failure || options.preview, zero: options.zeroPrimary,
    }), {complete: !options.pending, naturalWidth: options.broken || options.failure ? 0 : 400});
    const preview = options.preview ? Object.assign(element(), {complete: true, naturalWidth: 400}) : null;
    const status = options.failure ? element(options.failureStatus ?? (options.preview ? 'Показана миниатюра' : 'Фото временно недоступно')) : null;
    const retry = options.failure && !options.noRetry ? element(options.emptyRetry ? '' : '↻', {
      attrs: {'aria-label': 'Повторить фото', tabindex: '0'},
    }) : null;
    const failure = options.failure ? element((status?.textContent ?? '') + (retry?.textContent ?? ''),
      {hidden: options.hiddenFailure}) : null;
    if (failure) failure.querySelector = selector => {
      if (selector === '[role="status"]') return status;
      if (selector === '[role="button"][aria-label="Повторить фото"]') return retry;
      throw Error('Unexpected failure selector: ' + selector);
    };
    const wrapper = options.direct ? null : element();
    if (wrapper) {
      wrapper.querySelector = selector => {
        if (selector === ':scope > img[data-photo-primary="true"]') return options.unmarkedPrimary ? null : primary;
        if (selector === ':scope > img[data-photo-decoded-preview="true"]') return preview;
        if (selector === ':scope > [data-photo-failure]') return failure;
        throw Error('Unexpected wrapper selector: ' + selector);
      };
      wrapper.contains = node => [wrapper, primary, preview, failure, status, retry].includes(node);
    }
    const legacy = options.legacyPlaceholder ? element(options.legacyPlaceholder) : null;
    const media = element('', {zero: options.zeroMedia});
    media.querySelector = selector => {
      if (selector === ':scope > img') return options.direct ? primary : null;
      if (selector === ':scope > [data-recoverable-photo]') return wrapper;
      throw Error('Unexpected media selector: ' + selector);
    };
    media.querySelectorAll = selector => {
      assert.equal(selector, '[role="img"],div,span');
      return [wrapper, failure, status, retry, legacy].filter(Boolean);
    };
    const card = element('Audi A4');
    card.getBoundingClientRect = () => ({left: index % 3 * 316, top: Math.floor(index / 3) * 216,
      bottom: Math.floor(index / 3) * 216 + 200, width: options.zeroCard ? 0 : 300, height: options.zeroCard ? 0 : 200});
    card.matches = selector => selector === '.ac-catalog-list-row' ? options.list === true : selector === CARD;
    card.querySelector = selector => { assert.equal(selector, options.list ? '.ac-list-photo' : 'a>div'); return media; };
    return card;
  });
  const batches = [cards.slice(0, 24), cards.slice(24)].map(children => ({children,
    style: {display: 'grid', gridTemplateColumns: '300px 300px 300px', rowGap: '16px'}}));
  const root = {querySelectorAll: selector => {
    if (selector === '[data-catalog-batch]') return batches;
    assert.equal(selector, CARD); return cards;
  }};
  let scrolls = 0;
  const view = {
    locator: selector => { assert.equal(selector, 'main.ac-ajes-catalog'); return {
      locator: selector => { assert.equal(selector, CARD); return {
        nth: index => ({scrollIntoViewIfNeeded: async () => { assert(index < 48); scrolls++; }}),
      }; },
    }; },
    evaluate: async fn => structuredClone(await runInNewContext('(' + fn.toString() + ')()', {
      document: {querySelector: selector => { assert.equal(selector, 'main.ac-ajes-catalog'); return root; }},
      getComputedStyle: node => node.style, requestAnimationFrame: callback => callback(),
    })),
  };
  return {view, scrolls: () => scrolls};
}

test('the actual layout collector recognizes direct and recoverable images without changing availability semantics', async () => {
  for (const list of [false, true]) for (const [options, category] of [
    [{direct: true}, 'decoded'], [{}, 'decoded'], [{pending: true}, 'pending'],
    [{broken: true}, 'failed'], [{preview: true}, 'decoded'],
    [{direct: true, noImage: true, legacyPlaceholder: 'Нет фото'}, 'placeholder'],
  ]) {
    const fixture = layoutFixture({...options, list});
    const report = await readJapanCatalogUiLayout(fixture.view);
    assert.doesNotThrow(() => verifyJapanCatalogUiLayout(report));
    assert.equal(report.photos[category], 48);
    assert.equal(report.blankPhotoRegions, 0);
    assert.equal(report.photoAvailabilityDiagnosticOnly, true);
    assert.equal(fixture.scrolls(), 16);
  }
});

test('a visible truthful failure panel or decoded preview fills media while the broken primary stays hidden', async () => {
  for (const list of [false, true]) for (const preview of [false, true]) {
    const report = await readJapanCatalogUiLayout(layoutFixture({failure: true, preview, list}).view);
    assert.doesNotThrow(() => verifyJapanCatalogUiLayout(report));
    assert.equal(report.photos[preview ? 'decoded' : 'placeholder'], 48);
    assert.equal(report.photos.failed, 0, 'a hidden broken image is not the visible content');
  }
});

test('empty wrappers, hidden or zero-size images and false failure controls cannot pass the actual layout collector', async () => {
  for (const options of [{noImage: true}, {hiddenPrimary: true}, {zeroPrimary: true}, {unmarkedPrimary: true},
    {failure: true, failureStatus: ''}, {failure: true, noRetry: true}, {failure: true, emptyRetry: true},
    {failure: true, hiddenFailure: true}, {failure: true, failureStatus: 'Показана миниатюра'},
    {zeroMedia: true}, {zeroCard: true}]) {
    const report = await readJapanCatalogUiLayout(layoutFixture(options).view);
    assert.throws(() => verifyJapanCatalogUiLayout(report), /japan_browser_catalog_ui_layout/);
    if (!options.zeroCard) assert.equal(report.blankPhotoRegions, 48);
  }
});
