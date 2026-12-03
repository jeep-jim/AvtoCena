import test from 'node:test';
import assert from 'node:assert/strict';
import {offerPath, offerRouteId, offerIdFromPath} from '../apps/web/lib/catalog/offer-url';
import {ajesQuery} from '../apps/web/lib/catalog/ajes-query';

test('canonical detail links preserve the entire accepted AJ opaque identity', () => {
  for (const sourceId of ['fixture001', 'fixture--001', 'fixture--ajes-stats-001']) {
    const id = 'ajes-stats-' + sourceId;
    assert.equal(ajesQuery({table: 'stats', id: sourceId}).id, sourceId);
    const href = offerPath({id, market: 'japan', make: 'Toyota', model: 'Passo', year: 2020});
    assert.equal(offerRouteId(id), id);
    assert.equal(offerIdFromPath(href), id);
    assert.equal(offerIdFromPath(href + '?city=fixture'), id);
  }
});

test('legacy title--id links keep AJ double-hyphen identity independently from the title', () => {
  const id = 'ajes-stats-fixture--001';
  for (const title of ['toyota-passo-2020', 'avtomobil']) {
    const legacy = title + '--' + id;
    assert.equal(offerRouteId(legacy), id);
    assert.equal(offerIdFromPath('/cars/offer/' + encodeURIComponent(legacy)), id);
  }
});

test('ordinary stable IDs and legacy titles retain their existing routing behavior', () => {
  for (const id of ['abc123def456', 'green-123', 'special_fixture']) {
    assert.equal(offerRouteId(id), id);
    assert.equal(offerRouteId('fixture-title--' + id), id);
    assert.equal(offerIdFromPath(offerPath({id})), id);
  }
  assert.equal(offerIdFromPath('/cars/offer/ajes-stats-fixture%2Fother'), '');
});
