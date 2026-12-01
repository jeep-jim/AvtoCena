import assert from 'node:assert/strict';
import test from 'node:test';
import {japanMiniPresentation} from '../apps/web/lib/catalog/japan-mini-presentation';
import {catalogOfferTitle,presentCatalogOffer} from '../apps/web/lib/catalog/presentation';
import {offerBrandPath,offerPath,offerIdFromPath} from '../apps/web/lib/catalog/offer-url';
import {applyEncyclopediaDisplayIdentity} from '../apps/web/lib/catalog/display-identity';
import {EncyclopediaIdentityResolver} from '../apps/web/lib/catalog/encyclopedia-identity';
import {applyEncyclopediaIdentityMaster} from '../apps/web/lib/catalog/encyclopedia-identity-master';
import {ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';

const sourceOffer = () => ({
  id: 'ajes-stats-mini_fixture', sourceId: 'ajes_japan_feed', market: 'japan',
  make: 'BMW', model: 'MINI', trim: 'ワン', sourceTitle: 'BMW MINI ワン',
  year: 2013, engineCc: 1600, mileageKm: 71000, fuel: 'petrol', sellerPriceRub: 37699, totalRub: null,
  images: [], operational: {chassisCode: 'SR16', raw: {chassisCode: 'SR16'}},
});

test('Japanese BMW/MINI source pair displays MINI without inventing a model or changing inputs', () => {
  const offer = sourceOffer(), before = structuredClone(offer);
  const shown = presentCatalogOffer(offer);
  assert.equal(shown.title, 'MINI');
  assert.equal(shown.makeLabel, 'MINI');
  assert.equal(shown.modelLabel, '');
  assert.equal(catalogOfferTitle(offer), 'MINI');
  assert.deepEqual(offer, before);
  for (const field of ['make','model','trim','sourceTitle','id','year','engineCc','mileageKm','sellerPriceRub','totalRub','operational']) {
    assert.deepEqual(shown[field], (before as any)[field]);
  }
  assert.equal(shown.powerHp, undefined);
  assert.doesNotMatch(shown.title, /BMW|Cooper/i);
  // Public DTOs omit sourceId but retain their typed AJ identity.
  const {sourceId: _sourceId, ...publicOffer} = offer;
  assert.equal(presentCatalogOffer(publicOffer).title, 'MINI');
});

test('MINI source suffixes and explicit editorial titles remain intact', () => {
  const offer = {...sourceOffer(), make: 'bmw', model: 'ＭＩＮＩ Cooper S', trim: 'Chili'};
  const shown = presentCatalogOffer(offer);
  assert.equal(shown.makeLabel, 'MINI');
  assert.equal(shown.modelLabel, 'Cooper S');
  assert.equal(shown.title, 'MINI Cooper S Chili');
  assert.equal(catalogOfferTitle({...offer, editorialTitle: 'MINI, проверено редактором'}), 'MINI, проверено редактором');
  const resolved = {...sourceOffer(), operational: {encyclopediaIdentity: {
    rawMake: 'BMW', rawModel: 'MINI Cooper S', modelSource: 'safe_alias',
  }}};
  const before = structuredClone(resolved);
  assert.equal(presentCatalogOffer(resolved).title, 'MINI Cooper S');
  assert.equal(presentCatalogOffer(resolved).modelLabel, 'Cooper S');
  assert.equal(offerPath(resolved), '/cars/offer/ajes-stats-mini_fixture/bmw-mini-cooper-s-2013');
  assert.deepEqual(resolved, before);
  assert.equal(presentCatalogOffer({...resolved, operational: {encyclopediaIdentity: {
    ...resolved.operational.encyclopediaIdentity, modelSource: 'unverified',
  }}}).title, 'MINI', 'an unverified suffix must not become a model');
});

test('ordinary BMW models, unrelated MINI words and other source identities keep their labels', () => {
  for (const change of [
    {model: '3 SERIES'}, {model: 'MINIVAN'}, {model: 'X1', trim: 'Mini package'},
    {market: 'china'}, {market: 'korea'}, {sourceId: 'another_japan_source'},
    {sourceId: undefined, id: 'ordinary-id'}, {make: 'ROVER'},
  ]) {
    const offer = {...sourceOffer(), ...change};
    assert.equal(japanMiniPresentation(offer), null);
    assert.equal(presentCatalogOffer(offer).makeLabel, offer.make);
  }
  assert.equal(presentCatalogOffer({...sourceOffer(), make: 'MINI', model: 'Cooper'}).title, 'MINI Cooper');
});

test('MINI display correction preserves old offer URLs and links to the existing exact supplier selection', () => {
  const offer = sourceOffer();
  const oldPath = '/cars/offer/ajes-stats-mini_fixture/bmw-mini-2013';
  assert.equal(offerPath(offer), oldPath);
  assert.equal(offerIdFromPath(oldPath), offer.id);
  const selected = new URL(offerBrandPath(offer), 'https://avtocena.com');
  assert.equal(selected.pathname, '/cars');
  assert.deepEqual(Object.fromEntries(selected.searchParams), {market: 'japan', make: 'BMW', model: 'MINI'});
  const sql = ajesQuery(ajesCatalogQuery(Object.fromEntries(selected.searchParams))).sql;
  assert.match(sql, /marka_name='BMW'/);
  assert.match(sql, /model_name='MINI'/);
  assert.doesNotMatch(sql, /marka_name='MINI'/);
  assert.equal(offerBrandPath({...offer, model: '3 SERIES'}), '/cars/brand/bmw');
  assert.equal(offerBrandPath({...offer, market: 'china', make: 'Audi', model: 'A4'}), '/cars/brand/audi');
});

test('display labels do not become encyclopedia or technical identity authority', async () => {
  const offer = sourceOffer();
  const display = await applyEncyclopediaDisplayIdentity(offer);
  assert.equal(display.make, 'BMW');
  assert.equal(display.model, 'MINI');
  assert.deepEqual(display.operational, offer.operational);
  const resolver = new EncyclopediaIdentityResolver({
    brands: [{id: 'bmw', canonicalName: 'BMW', aliases: []}, {id: 'mini', canonicalName: 'MINI', aliases: []}],
    models: [{id: 'mini/cooper', brandId: 'mini', canonicalName: 'Cooper', aliases: [], sourceNames: [{value: 'MINI', safe: true, kind: 'source_spelling'}]}],
  });
  const resolved = applyEncyclopediaIdentityMaster(resolver, offer);
  assert.equal(resolved.make, 'BMW');
  assert.equal(resolved.model, 'MINI');
  assert.equal((resolved.operational as any).encyclopediaIdentity.canonicalModelId, null);
  assert.deepEqual((resolved.operational as any).raw, offer.operational.raw);
  assert.equal(resolved.sellerPriceRub, offer.sellerPriceRub);
});
