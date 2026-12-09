import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {preparedChinaDetailPresentation, detailCityStoragePolicy} from '../apps/web/lib/catalog/prepared-china-detail-city.ts';

const draft = Object.freeze({year:'2022', fuel:'petrol', engineCc:'1498', powerHp:'150'});
const context = {prepared:true, market:'china', requestedCity:'Новокузнецк', draft, deliveryQuoteStatus:'estimated'};

test('the prepared China URL city seeds the initial editor without changing vehicle parameters', () => {
  const view = preparedChinaDetailPresentation(context);
  assert.equal(view.pinnedCity, true);
  assert.deepEqual(view.initialDraft, {...draft, deliveryCity:'Новокузнецк'});
  assert.equal(view.priceLabel, 'Стоимость под ключ');
  assert.equal(Object.hasOwn(draft, 'deliveryCity'), false);
  assert.equal(preparedChinaDetailPresentation({...context, requestedCity:'  Новокузнецк  '}).initialDraft.deliveryCity, 'Новокузнецк');
});

test('a preliminary prepared price remains explicitly preliminary when delivery is included', () => {
  const view = preparedChinaDetailPresentation({...context, preliminaryPricing:true});
  assert.equal(view.priceLabel, 'Предварительно под ключ');
  assert.equal(view.initialDraft.deliveryCity, 'Новокузнецк');
});

test('an unquoted or missing delivery quote cannot become an included-delivery label', () => {
  for (const deliveryQuoteStatus of [undefined, 'needs_quote', 'not_selected']) {
    assert.equal(preparedChinaDetailPresentation({...context, deliveryQuoteStatus}).priceLabel, 'Ориентир без доставки');
    assert.equal(preparedChinaDetailPresentation({...context, deliveryQuoteStatus, preliminaryPricing:true}).priceLabel, 'Предварительно от');
  }
});

for (const market of ['japan', 'korea', 'uae', 'europe', 'georgia', undefined, null]) {
  test(`${market ?? 'absent'} context keeps the original draft and labels`, () => {
    const view = preparedChinaDetailPresentation({...context, market});
    assert.equal(view.pinnedCity, false);
    assert.strictEqual(view.initialDraft, draft);
    assert.equal(view.priceLabel, 'Ориентир без доставки');
    assert.equal(preparedChinaDetailPresentation({...context, market, preliminaryPricing:true}).priceLabel, 'Предварительно от');
  });
}

test('no-city and non-prepared China retain their existing draft, including a saved local city', () => {
  for (const requestedCity of [undefined, null, '', '   ']) {
    const view = preparedChinaDetailPresentation({...context, requestedCity});
    assert.equal(view.pinnedCity, false);
    assert.strictEqual(view.initialDraft, draft);
    assert.equal(view.priceLabel, 'Ориентир без доставки');
  }
  const original = {...draft, deliveryCity:'Москва'};
  const view = preparedChinaDetailPresentation({...context, prepared:false, draft:original});
  assert.equal(view.pinnedCity, false);
  assert.strictEqual(view.initialDraft, original);
  assert.equal(view.initialDraft.deliveryCity, 'Москва');
});

for (const audience of [
  {name:'guest', localCitySelection:false, canSave:false},
  {name:'member', localCitySelection:true, canSave:false},
  {name:'staff', localCitySelection:true, canSave:true},
]) {
  test(`${audience.name}: the existing pinned policy ignores stale global city before and after manual input`, () => {
    for (const localCityEdited of [false, true]) {
      assert.deepEqual(detailCityStoragePolicy({...audience, pinnedPreparedCity:true, localCityEdited}), {
        syncStored:false, syncStoredOnMount:false, persistSelection:false,
      });
    }
  });
  test(`${audience.name}: the no-city storage policy remains unchanged`, () => {
    assert.deepEqual(detailCityStoragePolicy({...audience}), {
      syncStored:true, syncStoredOnMount:true, persistSelection:audience.name === 'guest',
    });
  });
}

test('the offer page passes the prepared city, draft and unchanged preliminary classification to the real editor', () => {
  const page = fs.readFileSync(new URL('../apps/web/app/(public)/cars/offer/[id]/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /\(detail\.prepared&&offer\.market==='georgia'\?preparedGeorgiaDetailPresentation:detail\.prepared&&isGreenCornerOffer\(offer\) \? preparedGreenDetailPresentation : offer\.market === "europe" \? preparedEuropeDetailPresentation : offer\.market === "uae" \? preparedUaeDetailPresentation : offer\.market === "korea" \? preparedKoreaDetailPresentation : preparedChinaDetailPresentation\)\(\{[\s\S]*?prepared: detail\.prepared === true, market: offer\.market, requestedCity: query\.city,[\s\S]*?draft: offerParameterDraft\(offer,raw\), preliminaryPricing,[\s\S]*?deliveryQuoteStatus: raw\.preparedGeorgiaCalculation\?\.calculation\.deliveryQuote\?\.status \|\| raw\.preparedGreenCalculation\?\.calculation\.deliveryQuote\?\.status \|\| raw\.calculationSnapshot\?\.deliveryQuote\?\.status/);
  assert.ok(page.includes('preparedChinaCityContext={detail.prepared === true && offer.market === "china" || offer.market === "china" && preparedCity.pinnedCity}'),
    'every prepared China snapshot keeps the ordinary pricing fence, including the no-city saved-edit view');
  assert.match(page, /initial=\{preparedCity\.initialDraft\}/);
  assert.match(page, /<PreliminaryPrice offer=\{o\} label=\{preparedCity\.priceLabel\}/);
  assert.match(page, /<PriceTrend hideAuctionGrade offer=\{o\} label=\{preparedCity\.priceLabel\}/);
  assert.match(page, /const preliminaryPricing = Boolean\(powerScenario\)[\s\S]*?calculationStatus[\s\S]*?preliminary_power_pending[\s\S]*?pricingConfidence === "preliminary"/);
});
