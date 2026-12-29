import test from 'node:test';
import assert from 'node:assert/strict';
import {observeEuropeG450d} from '../scripts/catalog-next/europe-g450d-serving.mjs';

const generation = 'gen_europe_52475597378_1';
const manifest = '1'.repeat(64);
const sourceObservedAt = '2026-12-29T09:50:58.800Z';
const totals = {'G-Class':41, 'G 63':8, 'G 450':18, 'G 450 d':16, 'G 500':6};
const city = 'Новокузнецк';

function fixture(change = () => {}) {
  const requests = [];
  return {requests, fetcher:async (url, options) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://avtocena.com');
    assert.equal(parsed.pathname, '/api/catalog/search');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    requests.push(parsed);
    const params = parsed.searchParams;
    assert.equal(params.get('market'), 'europe');
    assert.equal(params.get('city'), city);
    const model = params.get('model');
    const count = params.get('countOnly') === '1';
    const total = params.has('powerTo') || params.has('budgetTo') ? 0 : (totals[model] ?? 160000);
    const headers = {'x-avtocena-europe-generation':generation, 'x-avtocena-europe-manifest':manifest};
    const value = {ok:true, total};
    if (!count) {
      value.generationId = generation;
      value.preparedEurope = {generationId:generation, manifestSha256:manifest, sourceObservedAt};
      value.items = Array.from({length:Math.min(total, 3)}, (_, i) => ({
        id:i.toString(16).padStart(24,'0'), market:'europe', paidMobilede:true, make:'Mercedes-Benz',
        model:model === 'G 450 d' ? 'G 450' : model, fuel:'diesel',
        preparedEuropeSelection:{generationId:generation, city},
      }));
    }
    change({value, headers, count, model, index:requests.length});
    return Response.json(value, {headers});
  }};
}

test('reads exact serving references and compares model list, totals and empty filters', async () => {
  const {fetcher, requests} = fixture();
  const report = await observeEuropeG450d({fetcher});
  assert.equal(report.verified, true);
  assert.equal(report.generationId, generation);
  assert.equal(report.requests, 16);
  assert.equal(requests.length, 16);
  assert.equal(report.cases.find(row => row.name === 'g450d').listTotal, 16);
  assert.deepEqual(report.cases.slice(-2).map(row => row.countTotal), [0, 0]);
  assert.equal(requests.filter(url => url.searchParams.has('budgetTo')).length, 2);
});

test('rejects count/list disagreement and retains the differing totals', async () => {
  const {fetcher} = fixture(({value, count, model}) => {
    if (model === 'G 450 d' && count) value.total--;
  });
  const report = await observeEuropeG450d({fetcher});
  assert.equal(report.verified, false);
  assert.equal(report.error, 'count');
  assert.equal(report.cases.at(-1).listTotal, 16);
  assert.equal(report.cases.at(-1).countTotal, 15);
});

test('rejects a changed generation and stops the sample', async () => {
  const {fetcher} = fixture(({headers, count}) => {
    if (count) headers['x-avtocena-europe-generation'] = 'gen_europe_123_1';
  });
  const report = await observeEuropeG450d({fetcher});
  assert.equal(report.error, 'changed');
  assert.equal(report.requests, 3);
});

test('cannot accept a petrol model or a partial response as a diesel result', async () => {
  const wrong = fixture(({value, count, model}) => {
    if (model === 'G 450 d' && !count) value.items[0].fuel = 'petrol';
  });
  assert.equal((await observeEuropeG450d(wrong)).error, 'diesel_alias');
  const partial = fixture(({value, count}) => {
    if (count) value.countIncomplete = true;
  });
  assert.equal((await observeEuropeG450d(partial)).error, 'shape');
});

test('stops on transport failure without a retry', async () => {
  let calls = 0;
  const report = await observeEuropeG450d({fetcher:async () => {
    calls++;
    throw new Error('network');
  }});
  assert.equal(report.error, 'request');
  assert.equal(calls, 1);
});
