import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const ORIGIN = 'https://avtocena.com';
const CITY = 'Новокузнецк';
const BASE_QUERY = {market:'europe', city:CITY, page:'1', pageSize:'3'};
const CASES = [
  ['g_class', {model:'G-Class'}],
  ['g63', {model:'G 63'}],
  ['g450', {model:'G 450'}],
  ['g450d', {model:'G 450 d'}],
  ['g500', {model:'G 500'}],
  ['g450d_power_limit', {model:'G 450 d', powerTo:'160'}],
  ['g450d_price_limit', {model:'G 450 d', hasPrice:'yes', budgetTo:'1'}],
];
const REQUEST_LIMIT = 2 + CASES.length * 2;
const PAGE_SIZE = Number(BASE_QUERY.pageSize);
const codes = new Set(['request', 'http', 'bytes', 'json', 'identity', 'changed', 'shape', 'rows',
  'count', 'diesel_alias', 'provider', 'limits', 'budget']);

function need(value, code) {
  if (!value) throw new Error(code);
}

async function readJson(response) {
  const reader = response.body?.getReader();
  need(reader, 'json');
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      need(bytes <= 768 * 1024, 'bytes');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8'));
  } catch {
    throw new Error('json');
  }
}

function readIdentity(headers, value) {
  const generation = headers.get('x-avtocena-europe-generation');
  const manifest = headers.get('x-avtocena-europe-manifest');
  need(/^gen_europe_[1-9]\d{0,19}_[1-9]\d{0,5}$/.test(generation) && /^[a-f0-9]{64}$/.test(manifest), 'identity');
  need(value?.generationId === undefined || value.generationId === generation, 'identity');
  need(value?.preparedEurope === undefined ||
    value.preparedEurope?.generationId === generation && value.preparedEurope?.manifestSha256 === manifest, 'identity');
  return {generation, manifest};
}

function verifyList(value, target, makeRequired) {
  const items = value?.items;
  const metadata = value?.preparedEurope;
  need(metadata?.generationId === target.generation && metadata.manifestSha256 === target.manifest
    && typeof metadata.sourceObservedAt === 'string' && Number.isFinite(Date.parse(metadata.sourceObservedAt)),
  'identity');
  need(Array.isArray(items) && items.length === Math.min(value.total, PAGE_SIZE)
    && new Set(items.map(row => row.id)).size === items.length, 'rows');
  need(items.every(row => /^[a-f0-9]{24}$/.test(row?.id) && row.market === 'europe'
    && row.paidMobilede === true && row.preparedEuropeSelection?.generationId === target.generation
    && row.preparedEuropeSelection?.city === CITY
    && (!makeRequired || /^mercedes[- ]benz$/i.test(row.make))), 'provider');
  return items;
}

export async function observeEuropeG450d({fetcher = fetch, now = Date.now} = {}) {
  const started = now();
  const result = {version:1, kind:'europe-g450d-serving-observation-v1', verified:false,
    generationId:null, manifestSha256:null, sourceObservedAt:null, city:CITY, cases:[], requests:0, error:null};
  let target;
  try {
    async function get(filters, countOnly = false) {
      const remaining = 150000 - (now() - started);
      need(result.requests < REQUEST_LIMIT && remaining > 0, 'budget');
      const params = new URLSearchParams({...BASE_QUERY, ...filters, ...(countOnly ? {countOnly:'1'} : {})});
      const url = ORIGIN + '/api/catalog/search?' + params;
      result.requests++;
      const response = await fetcher(url, {method:'GET', redirect:'error', credentials:'omit', cache:'no-store',
        headers:{accept:'application/json'}, signal:AbortSignal.timeout(Math.min(20000, remaining))})
        .catch(() => { throw new Error('request'); });
      need(response instanceof Response && response.status === 200 && !response.redirected
        && (!response.url || response.url === url), 'http');
      const value = await readJson(response);
      need(value?.ok === true && Number.isSafeInteger(value.total) && value.total >= 0
        && !['partial','stale','interrupted','countIncomplete'].some(key => value[key] === true), 'shape');
      const identity = readIdentity(response.headers, value);
      need(!target || (identity.generation === target.generation && identity.manifest === target.manifest), 'changed');
      return {identity, value};
    }

    const base = await get({});
    target = base.identity;
    result.generationId = target.generation;
    result.manifestSha256 = target.manifest;
    need(base.value.total > 0, 'rows');
    verifyList(base.value, target, false);
    result.sourceObservedAt = base.value.preparedEurope.sourceObservedAt;

    for (const [name, filters] of CASES) {
      const query = {make:'Mercedes-Benz', ...filters};
      const {value:list} = await get(query);
      const rows = verifyList(list, target, true);
      const {value:count} = await get(query, true);
      result.cases.push({name, listTotal:list.total, countTotal:count.total, sampled:rows.length});
      need(list.total === count.total, 'count');
      if (name === 'g450d') {
        const baseG450 = result.cases.find(row => row.name === 'g450').listTotal;
        need(list.total > 0 && list.total <= baseG450
          && rows.every(row => /^g\s*450\s*d?$/i.test(row.model) && /^(diesel|дизель)$/i.test(row.fuel)), 'diesel_alias');
      }
      if (name.endsWith('_limit')) need(list.total === 0, 'limits');
    }

    const {value:after} = await get({});
    verifyList(after, target, false);
    need(after.total === base.value.total && after.preparedEurope.sourceObservedAt === result.sourceObservedAt, 'changed');
    result.verified = true;
  } catch (error) {
    result.error = codes.has(error?.message) ? error.message : 'request';
  }
  return {...result, observedAt:new Date(now()).toISOString()};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [out] = process.argv.slice(2);
  if (!out || process.argv.length !== 3) process.exitCode = 2;
  else {
    const result = await observeEuropeG450d();
    await writeFile(out, JSON.stringify(result) + '\n', {flag:'wx', mode:0o600});
    console.log(JSON.stringify(result));
    if (!result.verified) process.exitCode = 1;
  }
}
