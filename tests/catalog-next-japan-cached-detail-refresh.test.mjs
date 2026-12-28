import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {signRawGcS3Request} from '../scripts/lib/catalog-raw-gc-s3.mjs';
import {DETAIL_REFRESH as P, DETAIL_REFRESH_PROOF_OPERATION, existingDetailId, inspectExistingJapanDetail, parseDetailRefreshCheckpoint,
  createDetailRefreshCapabilities, runJapanCachedDetailRefresh} from '../scripts/catalog-next/japan-cached-detail-refresh.mjs';
import {DETAIL_REFRESH_INVOCATION as I, verifyJapanDetailRefreshInvocation} from '../scripts/catalog-next/japan-cached-detail-refresh-entry.mjs';

const AT = Date.parse('2026-11-29T12:00:00.000Z'), DAY = 86400000, SHA = 'a'.repeat(40);
const key = id => P.detailPrefix + id + '.json';
const record = (id, at, extra = {}) => Buffer.from(JSON.stringify({schemaVersion: 2, stale: false,
  items: [{id, table: 'stats', sourcePower: '150', sourceFuel: 'P'}], page: 1, pageSize: 1,
  received: 1, rejected: 0, observedAt: new Date(at).toISOString(), ...extra}));
const invocation = (event = 'push', runId = '123') => ({event: event === 'proof' ? 'push' : event, runId, sourceSha: SHA,
  operation: event === 'proof' ? DETAIL_REFRESH_PROOF_OPERATION : P.kind});

function harness(rows = [], options = {}) {
  let clock = options.at ?? AT, checkpoint = options.checkpoint ?? null, etag = checkpoint ? '"1"' : null, revision = 1;
  let runStarted = clock;
  const objects = new Map(rows.map(([id, age, extra]) => [key(id), record(id, clock - age, extra)]));
  const calls = {lists: [], reads: [], requests: [], writes: []};
  const keys = options.keys ?? [...objects.keys()];
  const cap = {
    assertPrivate: async () => {},
    budget: () => ({remainingMs: P.totalMs - (clock - runStarted), storageRemaining: 500}),
    readCheckpoint: async () => checkpoint ? {found: true, etag, bytes: Buffer.from(JSON.stringify(checkpoint))} : {found: false},
    saveCheckpoint: async (value, prior) => {
      await options.beforeSave?.(value, prior, calls);
      assert.equal(prior, etag, 'checkpoint update must use the observed ETag');
      parseDetailRefreshCheckpoint(Buffer.from(JSON.stringify(value)));
      checkpoint = structuredClone(value); etag = '"' + (++revision) + '"'; calls.writes.push(structuredClone(value)); return etag;
    },
    listDetails: async token => {
      calls.lists.push(token); const offset = token === null ? 0 : Number(token.slice(1));
      assert(Number.isSafeInteger(offset)); const page = keys.slice(offset, offset + P.listKeys), next = offset + page.length;
      return {objects: page.map(key => ({key})), truncated: next < keys.length, next: next < keys.length ? 'c' + next : null};
    },
    readDetail: async name => {
      assert(existingDetailId(name)); calls.reads.push(name);
      return objects.has(name) ? {found: true, etag: '"record"', bytes: objects.get(name)} : {found: false};
    },
    requestExistingDetail: async id => {
      assert(objects.has(key(id)), 'no source request for an absent existing detail'); calls.requests.push(id);
      if (options.onRequest) return options.onRequest(id, {objects, now: () => clock, advance: ms => { clock += ms; }});
      clock++; objects.set(key(id), record(id, clock)); return {status: 308};
    },
  };
  return {cap, calls, objects, checkpoint: () => structuredClone(checkpoint), now: () => clock,
    advance: ms => { clock += ms; },
    run: (event = 'push', runId = '123') => { runStarted = clock; return runJapanCachedDetailRefresh({invocation: invocation(event, runId), capabilities: cap,
      now: () => clock, delay: async ms => { clock += ms; }}); }};
}

test('eligibility uses exact successful schema2 identity and original observedAt, never TIME', () => {
  for (const [age, status] of [[29 * 60000, 'fresh'], [30 * 60000, 'notDue'], [P.dueMs, 'due'], [P.retentionMs - 1, 'due'], [P.retentionMs, 'expired']]) {
    assert.equal(inspectExistingJapanDetail(record('A', AT - age), key('A'), AT).status, status);
  }
  for (const value of [record('A', AT + 1), record('B', AT - DAY), record('A', AT - DAY, {schemaVersion: 1}),
    record('A', AT - DAY, {stale: true}), record('A', AT - DAY, {partial: true}), record('A', AT - DAY, {partial: 'false'}),
    record('A', AT - DAY, {received: 2}), Buffer.from('{broken')]) {
    assert.equal(inspectExistingJapanDetail(value, key('A'), AT).status, 'invalid');
  }
  for (const name of ['catalog/partner-cache/ajes/main/A.json', P.detailPrefix + '../A.json', P.detailPrefix + 'A/B.json', P.detailPrefix + '%41.json']) assert.equal(existingDetailId(name), null);
});

test('only a due retained existing detail triggers GET; expired records are missed, not fresh coverage', async () => {
  const h = harness([['fresh', 10 * 60000], ['young', 2 * DAY], ['due', 6 * DAY], ['expired', 7 * DAY], ['wrong', 6 * DAY, {items: [{id: 'other', table: 'stats'}]}]]);
  const r = await h.run();
  assert.deepEqual(h.calls.requests, ['due']); assert.equal(r.status, 'inventory_sweep_completed');
  assert.equal(r.counts.freshReadback, 1); assert.equal(r.counts.expired, 1); assert.equal(r.counts.invalid, 1);
  assert.equal(r.sweep.refreshCoverageComplete, false); assert.equal(r.sweep.oldestObservedMissedAt, new Date(AT - 7 * DAY).toISOString());
  assert.equal(r.leaseReleased, true); assert.equal(r.scope.listCountDirectoryRefreshed, false);
  assert.equal(r.scope.supplierAttemptAttribution, 'not_proven');
  assert(!JSON.stringify(r).includes('"sourcePower"')); assert(!JSON.stringify(r).includes(key('due')));
});

test('late website persistence is confirmed without another request or extra storage read', async () => {
  const h = harness([['A', 6 * DAY]], {onRequest: async () => ({status:308})});
  const read=h.cap.readDetail;
  h.cap.readDetail=async name=>{
    if(h.now()-AT>=15000) h.objects.set(name,record('A',h.now()));
    return read(name);
  };
  const r=await h.run();
  assert.equal(r.counts.freshReadback,1);
  assert.deepEqual(r.lastReadback,{reads:4,status:'fresh',change:'newer'});
  assert.equal(h.calls.reads.length,5);
  assert.deepEqual(h.calls.requests,['A']);
});
test('low remaining time keeps the original read window and checkpoint',async()=>{
  const h=harness([['A',6*DAY]],{onRequest:async()=>({status:308})});
  h.cap.budget=()=>({remainingMs:60000,storageRemaining:100});
  const r=await h.run();
  assert.equal(h.now()-AT,10000);
  assert.deepEqual(r.lastReadback,{reads:4,status:'due',change:'unchanged'});
  assert.equal(r.leaseReleased,true);
});

test('308 with unchanged retained response stops the batch, never retries the site or replaces source dates', async () => {
  const h = harness([['A', 6 * DAY], ['B', 6 * DAY]], {onRequest: async () => ({status: 308})});
  const before = Buffer.from(h.objects.get(key('A'))), r = await h.run();
  assert.equal(r.status, 'stopped_unconfirmed'); assert.equal(r.error, 'japan_detail_refresh_fresh_readback_missing');
  assert.deepEqual(h.calls.requests, ['A']); assert(h.objects.get(key('A')).equals(before));
  assert.equal(r.counts.freshReadback, 0); assert.equal(r.sweep.pendingInCurrentPage, 1); assert.equal(r.leaseReleased, true);
});

test('new dates with stale, partial, future or wrong-ID data never confirm refresh', async t => {
  for (const variant of ['stale', 'partial', 'wrong_id', 'future']) await t.test(variant, async () => {
    const h = harness([['A', 6 * DAY], ['B', 6 * DAY]], {onRequest: async (id, x) => {
      x.objects.set(key(id), record(variant === 'wrong_id' ? 'B' : id, x.now() + (variant === 'future' ? DAY : 0),
        variant === 'stale' ? {stale: true} : variant === 'partial' ? {partial: true} : {})); return {status: 308};
    }});
    const r = await h.run(); assert.equal(r.status, 'stopped_unconfirmed'); assert.equal(r.counts.freshReadback, 0); assert.equal(h.calls.requests.length, 1);
  });
});

test('a late best-effort save is checked by storage readback; concurrent visitor freshness is not robot attribution', async () => {
  const h = harness([['A', 6 * DAY]], {onRequest: async () => ({status: 308})});
  const read = h.cap.readDetail; let after = 0;
  h.cap.readDetail = async k => { if (h.calls.requests.length && ++after === 3) h.objects.set(k, record('A', h.now())); return read(k); };
  const r = await h.run(); assert.equal(r.counts.freshReadback, 1); assert.equal(h.calls.requests.length, 1);
  assert.equal(r.scope.supplierAttemptAttribution, 'not_proven');
});

test('owner-off, transport or provider refusal hidden by the endpoint cannot lead to further GETs', async () => {
  const h = harness([['A', 6 * DAY], ['B', 6 * DAY]], {onRequest: async () => { throw Error('private upstream text 192.0.2.42'); }});
  const r = await h.run(); assert.equal(r.status, 'stopped_unconfirmed'); assert.equal(h.calls.requests.length, 1);
  assert(!JSON.stringify(r).includes('192.0.2.42')); assert.equal(r.counts.freshReadback, 0);
});

test('the examination budget resumes the next inventory page; it is not a catalog limit', async () => {
  const h = harness(Array.from({length: 120}, (_, i) => ['ID' + i, DAY]));
  const a = await h.run(); assert.equal(a.status, 'paused_budget'); assert.equal(a.counts.examined, 100);
  assert.equal(a.sweep.inventoryComplete, false); assert.equal(a.sweep.unreadBacklogAge, 'unknown');
  assert.equal(h.checkpoint().nextCursor, 'c100');
  const b = await h.run('schedule', '124');
  assert.deepEqual(h.calls.lists, [null, 'c100']); assert.equal(b.counts.examined, 20);
  assert.equal(b.sweep.counts.examined, 120); assert.equal(b.status, 'inventory_sweep_completed');
  const c = await h.run('schedule', '125'); assert.equal(c.status, 'daily_sweep_already_complete');
  assert.deepEqual(h.calls.lists, [null, 'c100']);
});

test('a page remainder survives a 20-GET batch and resumes without repeating confirmed IDs', async () => {
  const h = harness(Array.from({length: 25}, (_, i) => ['ID' + i, 6 * DAY]));
  const a = await h.run(); assert.equal(a.siteRequests, 20); assert.equal(a.sweep.pendingInCurrentPage, 5);
  const b = await h.run('schedule', '124'); assert.equal(b.siteRequests, 5); assert.equal(b.sweep.counts.freshReadback, 25);
  assert.equal(new Set(h.calls.requests).size, 25); assert.deepEqual(h.calls.lists, [null]);
});

test('schedule cannot initialize itself; a current holder or conflicting checkpoint stops before ingress', async () => {
  const h = harness([['A', 6 * DAY]]); const r = await h.run('schedule');
  assert.equal(r.status, 'uninitialized'); assert.equal(h.calls.writes.length, 0); assert.equal(h.calls.requests.length, 0);
  const seed = harness(); await seed.run(); const state = seed.checkpoint();
  state.holder = {runId: '777', until: new Date(AT + 60000).toISOString()};
  const busy = harness([['A', 6 * DAY]], {checkpoint: state});
  assert.equal((await busy.run('schedule')).status, 'lease_busy'); assert.equal(busy.calls.writes.length, 0);
  const conflict = harness([['A', 6 * DAY]], {beforeSave: async () => { throw Error('japan_detail_refresh_checkpoint_conflict'); }});
  assert.equal((await conflict.run()).error, 'japan_detail_refresh_checkpoint_conflict'); assert.equal(conflict.calls.requests.length, 0);
});

test('an expired execution cannot start a website request and does not renew source timestamps', async () => {
  const h = harness([['A', 6 * DAY]]); const read = h.cap.readDetail;
  h.cap.readDetail = async k => { const result = await read(k); h.advance(P.totalMs + 1); return result; };
  const r = await h.run(); assert.equal(r.error, 'japan_detail_refresh_time_budget'); assert.equal(h.calls.requests.length, 0);
  assert.equal(r.leaseReleased, false); assert(h.checkpoint().holder);
});

test('budget reservation conflict prevents GET; an uncertain claim is not overwritten by cleanup', async () => {
  const h = harness([['A', 6 * DAY]], {beforeSave: async (_value, _etag, calls) => {
    if (calls.writes.length === 2) throw Error('japan_detail_refresh_checkpoint_conflict');
  }});
  assert.equal((await h.run()).error, 'japan_detail_refresh_checkpoint_conflict'); assert.equal(h.calls.requests.length, 0);
  const uncertain = harness([['A', 6 * DAY]]), write = uncertain.cap.saveCheckpoint;
  uncertain.cap.saveCheckpoint = async (...args) => { await write(...args); throw Error('japan_detail_refresh_checkpoint_readback'); };
  const failed = await uncertain.run(); assert.equal(failed.leaseAcquired, false); assert.equal(uncertain.calls.requests.length, 0);
  assert(uncertain.checkpoint().holder); assert.equal(uncertain.calls.writes.length, 1);
  uncertain.cap.saveCheckpoint = write;
  assert.equal((await uncertain.run('schedule', '124')).status, 'lease_busy');
});

test('the separate daily background budget is durable, applies to proof mode and resets only on a new day', async () => {
  const seed = harness(); await seed.run(); const state = seed.checkpoint();
  state.daily.siteAttempts = P.dailySiteRequests;
  const h = harness([['A', 2 * DAY]], {checkpoint: state});
  assert.equal((await h.run('proof')).status, 'paused_daily_budget'); assert.equal(h.calls.requests.length, 0);
  h.advance(DAY); const next = await h.run('proof', '124');
  assert.equal(next.status, 'proof_fresh_saved'); assert.equal(h.checkpoint().daily.siteAttempts, 1);
});

test('failed final checkpoint release cannot advertise complete refresh coverage', async () => {
  const h = harness([['A', 6 * DAY]], {beforeSave: async value => {
    if (value.holder === null) throw Error('japan_detail_refresh_checkpoint_conflict');
  }});
  const r = await h.run(); assert.equal(r.counts.freshReadback, 1); assert.equal(r.status, 'failed');
  assert.equal(r.checkpointVerified, false); assert.equal(r.leaseReleased, false); assert.equal(r.sweep.refreshCoverageComplete, false);
});

test('proof marker refreshes at most one 30-minute-to-7-day cached ID and preserves the normal sweep', async () => {
  const seed = harness(); await seed.run(); const state = seed.checkpoint();
  const h = harness([['fresh', 10 * 60000], ['A', DAY], ['B', DAY]], {checkpoint: state});
  const r = await h.run('proof'); assert.deepEqual(h.calls.requests, ['A']);
  assert.equal(r.status, 'proof_fresh_saved'); assert.equal(r.sweep.refreshCoverageComplete, false);
  const after = h.checkpoint(); for (const field of ['cycleStartedAt', 'cycleCompletedAt', 'nextCursor', 'pending', 'cycleCounts', 'oldestMissedObservedAt']) assert.deepEqual(after[field], state[field]);
  assert.equal(after.daily.siteAttempts, 1); assert.equal(after.holder, null);
});

const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function wire(options = {}) {
  let clock = AT; const calls = [], objects = new Map([[key('A'), record('A', AT - 6 * DAY)]]); let rev = 1;
  const fetcher = async (input, init) => {
    const u = new URL(input); calls.push({url: u, init});
    if (options.response) {
      const response = await options.response(u, init, {objects, calls});
      if (response !== undefined) return response;
    }
    if (u.origin === P.origin) return options.site?.(u, init) ?? new Response(null, {status: 308, headers: {location: '/cars/offer/ajes-stats-A/toyota-test-2015', 'cache-control': 'no-store'}});
    assert.equal(u.origin, P.endpoint); assert.equal(init.redirect, 'error');
    const name = decodeURIComponent(u.pathname).slice(('/' + P.bucket + '/' + P.storagePrefix).length);
    if (u.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
    if (u.searchParams.has('acl')) return new Response(options.acl ?? acl, {status: 200});
    if (init.method === 'PUT') {
      assert.equal(name, P.checkpointKey); assert.equal(new Headers(init.headers).get('x-amz-acl'), 'private');
      const headers = new Headers(init.headers), prior = headers.get('if-match'), absent = headers.get('if-none-match');
      // Model native REG's existing adapter contract: GET ETag is quoted, but
      // conditional PUT compares the exact bare opaque tag. No wildcard update.
      if (options.conflict || (absent === '*' ? objects.has(name) || prior !== null
          : absent !== null || !objects.has(name) || prior !== String(rev))) return new Response('', {status: 412});
      const expected = signRawGcS3Request({method: 'PUT', host: 's3.regru.cloud', path: u.pathname, query: {},
        body: init.body, headers: {'accept-encoding': 'identity', 'content-type': 'application/json', 'x-amz-acl': 'private',
          ...(absent === '*' ? {'if-none-match': '*'} : {'if-match': String(rev)})},
        region: P.region, accessKeyId: 'test-key', secretAccessKey: 'test-secret', at: clock});
      assert.equal(headers.get('authorization'), expected.headers.authorization, 'sign precisely the transmitted CAS condition');
      objects.set(name, Buffer.from(init.body)); rev++;
      await options.afterPut?.(u, init);
      return new Response('', {status: 200});
    }
    if (u.searchParams.get('list-type') === '2') {
      assert.equal(u.searchParams.get('prefix'), P.storagePrefix + P.detailPrefix);
      assert.equal(u.searchParams.get('max-keys'), '100');
      const body = '<ListBucketResult><Name>' + P.bucket + '</Name><Prefix>' + encodeURIComponent(P.storagePrefix + P.detailPrefix)
        + '</Prefix><EncodingType>url</EncodingType><MaxKeys>100</MaxKeys><KeyCount>1</KeyCount><IsTruncated>false</IsTruncated><Contents><Key>'
        + encodeURIComponent(P.storagePrefix + key('A')) + '</Key><Size>100</Size><LastModified>2026-11-29T12:00:00.000Z</LastModified><ETag>"record"</ETag></Contents></ListBucketResult>';
      return new Response(body, {status: 200});
    }
    if (!objects.has(name)) return new Response('', {status: 404});
    return new Response(options.corruptCheckpoint && name === P.checkpointKey ? '{}' : objects.get(name), {status: 200, headers: {etag: '"' + rev + '"'}});
  };
  const freshCap = () => createDetailRefreshCapabilities({environment: {REGCLOUD_S3_ACCESS_KEY_ID: 'test-key', REGCLOUD_S3_SECRET_ACCESS_KEY: 'test-secret'}, fetcher, now: () => clock});
  return {cap: freshCap(), freshCap, calls, objects, now: () => clock, advance: ms => { clock += ms; }};
}

test('transport only permits existing retained stats IDs and ordinary nofollow GET with no forwarding identity or photos', async () => {
  const w = wire(); await w.cap.assertPrivate();
  await assert.rejects(w.cap.requestExistingDetail('NEW'), /detail_not_observed/);
  await assert.rejects(w.cap.readDetail(P.detailPrefix + '../new.json'), /detail_scope/);
  assert.equal((await w.cap.listDetails(null)).objects[0].key, key('A'));
  await w.cap.readDetail(key('A')); await w.cap.requestExistingDetail('A');
  const requests = w.calls.filter(c => c.url.origin === P.origin); assert.equal(requests.length, 1);
  const {url, init} = requests[0]; assert.equal(url.pathname, '/api/catalog/offer-redirect/ajes-stats-A');
  assert.equal(url.search, ''); assert.equal(init.redirect, 'manual'); assert.equal(init.method, 'GET'); assert.equal(init.body, undefined);
  const headers = new Headers(init.headers);
  for (const name of ['x-real-ip', 'x-forwarded-for', 'forwarded', 'authorization', 'cookie']) assert.equal(headers.has(name), false);
  await assert.rejects(w.cap.requestExistingDetail('A'), /detail_not_observed/);
  assert(w.calls.every(c => [P.origin, P.endpoint].includes(c.url.origin)));
});

test('wrong redirect, 307, 429, external Location, and excessive bodies stop with no redirect follow or retry', async t => {
  for (const [name, response] of [
    ['307', () => new Response(null, {status: 307, headers: {location: '/cars/offer/avtomobil--ajes-stats-A'}})],
    ['429', () => new Response(null, {status: 429})],
    ['external', () => new Response(null, {status: 308, headers: {location: 'https://example.com/cars/offer/ajes-stats-A'}})],
    ['wrong_id', () => new Response(null, {status: 308, headers: {location: '/cars/offer/ajes-stats-B/toyota'}})],
    ['oversize', () => new Response('x', {status: 308, headers: {'content-length': '40000'}})],
  ]) await t.test(name, async () => {
    const w = wire({site: response}); await w.cap.assertPrivate(); await w.cap.readDetail(key('A'));
    await assert.rejects(w.cap.requestExistingDetail('A'), /japan_detail_refresh_/);
    assert.equal(w.calls.filter(c => c.url.origin === P.origin).length, 1);
  });
});

test('checkpoint writes are conditional/private, require exact readback and cannot write a vehicle object', async () => {
  const h = harness(); await h.run(); const value = h.checkpoint();
  const w = wire(); await w.cap.assertPrivate(); const etag = await w.cap.saveCheckpoint(value, null);
  assert.equal(etag, '"2"'); assert.equal((await w.cap.readCheckpoint()).found, true);
  assert.equal(new Headers(w.calls.find(c => c.init.method === 'PUT').init.headers).get('if-none-match'), '*');
  assert(w.calls.filter(c => c.init.method === 'PUT').every(c => decodeURIComponent(c.url.pathname).endsWith(P.checkpointKey)));
  const conflict = wire({conflict: true}); await conflict.cap.assertPrivate();
  await assert.rejects(conflict.cap.saveCheckpoint(value, '"prior"'), /checkpoint_conflict/);
  assert.equal(conflict.calls.filter(c => c.init.method === 'PUT').length, 1);
  const corrupted = wire({corruptCheckpoint: true}); await corrupted.cap.assertPrivate();
  await assert.rejects(corrupted.cap.saveCheckpoint(value, null), /checkpoint_readback/);
});

test('native REG CAS creates, updates with the exact bare signed ETag, and refuses stale or ambiguous conditions', async () => {
  const h = harness(); await h.run(); const first = h.checkpoint();
  const w = wire(); await w.cap.assertPrivate();
  const etag = await w.cap.saveCheckpoint(first, null);
  assert.equal(etag, '"2"', 'GET/readback identity remains HTTP-quoted');
  const next = structuredClone(first); next.daily.siteAttempts++;
  const updated = await w.cap.saveCheckpoint(next, etag);
  assert.equal(updated, '"3"');
  assert.deepEqual(JSON.parse((await w.cap.readCheckpoint()).bytes), next);
  let puts = w.calls.filter(c => c.init.method === 'PUT');
  assert.equal(new Headers(puts[1].init.headers).get('if-match'), '2');
  assert.match(new Headers(puts[1].init.headers).get('authorization'), /SignedHeaders=[^,]*;if-match;/);
  await assert.rejects(w.cap.saveCheckpoint(first, etag), /checkpoint_conflict/);
  puts = w.calls.filter(c => c.init.method === 'PUT');
  assert.equal(puts.length, 3, 'stale ETag gets exactly one failed PUT, without retry');
  assert.equal(new Headers(puts[2].init.headers).get('if-match'), '2', 'never substitute a newly read tag');
  assert.deepEqual(JSON.parse((await w.cap.readCheckpoint()).bytes), next, 'conflict leaves newer content intact');
  for (const invalid of ['*', '"*"', '"2,3"', '3', '" 3"', '"3\n"', '""']) {
    await assert.rejects(w.cap.saveCheckpoint(first, invalid), /checkpoint_condition/);
  }
  assert.equal(w.calls.filter(c => c.init.method === 'PUT').length, 3, 'unsafe conditions never reach storage');
});

test('native REG proof reserves budget before its single GET and releases the lease after fresh same-ID readback', async () => {
  const w = wire({site: () => {
    const reserved = JSON.parse(w.objects.get(P.checkpointKey));
    assert.equal(reserved.daily.siteAttempts, 1, 'durable reservation precedes ordinary ingress');
    assert.equal(reserved.holder.runId, '123');
    w.advance(1); w.objects.set(key('A'), record('A', w.now()));
    return new Response(null, {status: 308, headers: {location: '/cars/offer/ajes-stats-A/toyota-test-2015'}});
  }});
  const result = await runJapanCachedDetailRefresh({invocation: invocation('proof'), capabilities: w.cap,
    now: w.now, delay: async ms => { w.advance(ms); }});
  assert.equal(result.status, 'proof_fresh_saved'); assert.equal(result.error, null);
  assert.equal(result.siteRequests, 1); assert.equal(result.counts.freshReadback, 1);
  assert.equal(result.leaseAcquired, true); assert.equal(result.leaseReleased, true); assert.equal(result.checkpointVerified, true);
  assert.equal(result.scope.supplierAttemptAttribution, 'not_proven');
  const saved = JSON.parse(w.objects.get(P.checkpointKey));
  assert.equal(saved.holder, null); assert.equal(saved.daily.siteAttempts, 1);
  const puts = w.calls.filter(c => c.init.method === 'PUT');
  assert.equal(puts.length, 4, 'claim, reservation, result, release each use exactly one PUT');
  assert.deepEqual(puts.map(c => new Headers(c.init.headers).get('if-match')), [null, '2', '3', '4']);
  assert.equal(w.calls.filter(c => c.url.origin === P.origin).length, 1);
  assert.equal(Object.hasOwn(result, 'failureDiagnostic'), false);
  assert.equal(Object.hasOwn(result, 'cleanupFailureDiagnostic'), false);
  assert.equal(result.transport.storageRequests, 21);
  assert.equal(result.transport.checkpointPutAttempts, 4);
  assert.deepEqual(w.calls.map(({url, init}) => {
    if (url.origin === P.origin) return 'existing-detail-get';
    if (url.searchParams.has('policy')) return 'bucket-policy';
    if (url.searchParams.has('list-type')) return 'inventory-list';
    if (url.pathname === '/' + P.bucket) return 'bucket-acl';
    const checkpoint = decodeURIComponent(url.pathname).endsWith(P.checkpointKey);
    if (init.method === 'PUT') return 'checkpoint-write';
    return (checkpoint ? 'checkpoint-' : 'detail-') + (url.searchParams.has('acl') ? 'acl' : 'read');
  }), ['bucket-acl', 'bucket-policy', 'checkpoint-acl', 'checkpoint-read',
    'checkpoint-write', 'checkpoint-acl', 'checkpoint-read', 'inventory-list', 'detail-acl', 'detail-read',
    'checkpoint-write', 'checkpoint-acl', 'checkpoint-read', 'existing-detail-get', 'detail-acl', 'detail-read',
    'checkpoint-write', 'checkpoint-acl', 'checkpoint-read', 'checkpoint-write', 'checkpoint-acl', 'checkpoint-read']);
});

test('public/foreign ACL is refused before any website request', async () => {
  const w = wire({acl: acl.replace('<ID>owner</ID></Grantee>', '<ID>foreign</ID></Grantee>')});
  await assert.rejects(w.cap.assertPrivate()); assert.equal(w.calls.filter(c => c.url.origin === P.origin).length, 0);
});

test('network deadline aborts a stalled header read and does not leave a blocking cancellation', async () => {
  let clock = AT, calls = 0;
  const cap = createDetailRefreshCapabilities({environment: {REGCLOUD_S3_ACCESS_KEY_ID: 'test-key', REGCLOUD_S3_SECRET_ACCESS_KEY: 'test-secret'},
    now: () => clock, fetcher: (_url, {signal}) => { calls++; return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(Error('aborted')), {once: true})); }});
  clock += P.totalMs - 1; const start = performance.now(); await assert.rejects(cap.assertPrivate(), /japan_detail_refresh_/);
  assert.equal(calls, 1); assert(performance.now() - start < 1000);
});

test('two real storage GET header timeouts recover within the same budgets without another site request or PUT', async t => {
  const realTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => realTimeout(fn, ms === P.storageMs ? 1 : ms, ...args));
  let attempts = 0;
  const w = wire({response: (url, init) => {
    if (url.origin === P.endpoint && init.method === 'GET' && url.searchParams.has('acl')
      && decodeURIComponent(url.pathname).endsWith(key('A')) && ++attempts <= 2)
      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Error('aborted')), {once: true}));
  }, site: () => {
    w.advance(1); w.objects.set(key('A'), record('A', w.now()));
    return new Response(null, {status: 308, headers: {location: '/cars/offer/ajes-stats-A/toyota-test-2015'}});
  }});
  const result = await runJapanCachedDetailRefresh({invocation: invocation('proof'), capabilities: w.cap, now: w.now});
  assert.equal(result.status, 'proof_fresh_saved'); assert.equal(result.error, null);
  assert.equal(result.transport.storageRequests, 23); assert.equal(result.transport.checkpointPutAttempts, 4);
  assert.equal(w.calls.filter(c => c.url.origin === P.origin).length, 1);
  assert.equal(w.calls.filter(c => c.init.method === 'PUT').length, 4);
  assert.equal(result.leaseReleased, true); assert.equal(result.checkpointVerified, true);
});

test('permanent storage GET header timeout stops at three charged attempts and preserves continuation', async t => {
  const realTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => realTimeout(fn, ms === P.storageMs ? 1 : ms, ...args));
  let attempts = 0;
  const w = wire({response: (url, init) => {
    if (url.origin === P.endpoint && init.method === 'GET' && url.searchParams.has('acl')
      && decodeURIComponent(url.pathname).endsWith(key('A'))) {
      attempts++;
      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Error('aborted')), {once: true}));
    }
  }});
  const result = await runJapanCachedDetailRefresh({invocation: invocation(), capabilities: w.cap, now: w.now});
  assert.equal(result.status, 'failed'); assert.equal(result.error, 'japan_detail_refresh_transport_timeout');
  assert.equal(attempts, 3); assert.equal(result.siteRequests, 0);
  assert.equal(result.transport.storageRequests, w.calls.filter(c => c.url.origin === P.endpoint).length);
  assert.deepEqual(result.failureDiagnostic, {operation: 'detail-acl', method: 'GET', requestOrdinal: 14, phase: 'headers'});
  assert.equal(result.leaseReleased, true); assert.equal(result.sweep.continuationPersisted, true);
  assert.deepEqual(JSON.parse(w.objects.get(P.checkpointKey)).pending, [key('A')]);
});

test('an unknown checkpoint PUT is never retried; a new execution reads the holder and resumes only after expiry', async t => {
  const realTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => realTimeout(fn, ms === P.storageMs ? 1 : ms, ...args));
  let loseFirst = true;
  const w = wire({afterPut: (_url, init) => {
    if (loseFirst) {
      loseFirst = false;
      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Error('lost PUT acknowledgement')), {once: true}));
    }
  }, site: () => {
    w.advance(1); w.objects.set(key('A'), record('A', w.now()));
    return new Response(null, {status: 308, headers: {location: '/cars/offer/ajes-stats-A/toyota-test-2015'}});
  }});
  const first = await runJapanCachedDetailRefresh({invocation: invocation(), capabilities: w.cap, now: w.now});
  assert.equal(first.error, 'japan_detail_refresh_transport_timeout'); assert.equal(first.leaseAcquired, false);
  assert.equal(first.checkpointVerified, false); assert.equal(first.leaseReleased, false);
  assert.equal(w.calls.filter(c => c.init.method === 'PUT').length, 1); assert.equal(first.siteRequests, 0);
  const busy = await runJapanCachedDetailRefresh({invocation: invocation('schedule', '124'), capabilities: w.freshCap(), now: w.now});
  assert.equal(busy.status, 'lease_busy'); assert.equal(w.calls.filter(c => c.init.method === 'PUT').length, 1);
  w.advance(P.leaseMs + 1);
  const resumed = await runJapanCachedDetailRefresh({invocation: invocation('schedule', '125'), capabilities: w.freshCap(), now: w.now});
  assert.equal(resumed.status, 'inventory_sweep_completed'); assert.equal(resumed.leaseReleased, true);
  const puts = w.calls.filter(c => c.init.method === 'PUT');
  assert.equal(new Headers(puts[1].init.headers).get('if-match'), '2', 'fresh readback ETag, never replay the uncertain create');
  assert.equal(JSON.parse(puts[1].init.body).holder.runId, '125');
  assert.equal(w.calls.filter(c => c.url.origin === P.origin).length, 1);
});

test('failure diagnostics distinguish real header and body timeouts with only fixed request-local fields', async t => {
  for (const phase of ['headers', 'body']) await t.test(phase, async () => {
    let clock = AT, calls = 0, signal;
    const cap = createDetailRefreshCapabilities({environment: {REGCLOUD_S3_ACCESS_KEY_ID: 'test-key', REGCLOUD_S3_SECRET_ACCESS_KEY: 'private-secret'},
      now: () => clock, fetcher: (_url, init) => {
        calls++; signal = init.signal;
        if (phase === 'headers') return new Promise((_resolve, reject) => signal.addEventListener('abort',
          () => reject(Error('https://private.invalid/?credential=private-secret')), {once: true}));
        return new Response(new ReadableStream({start(controller) {
          controller.enqueue(new TextEncoder().encode('private-response-body'));
        }}));
      }});
    // Exercise the existing real abort timer without waiting eight seconds or
    // changing any production budget. This capability has one millisecond left.
    clock += P.totalMs - 1;
    const result = await runJapanCachedDetailRefresh({invocation: invocation(), capabilities: cap, now: () => clock});
    assert.equal(result.status, 'failed'); assert.equal(result.error, 'japan_detail_refresh_transport_timeout');
    assert.deepEqual(result.failureDiagnostic, {operation: 'bucket-acl', method: 'GET', requestOrdinal: 1, phase});
    assert(Object.isFrozen(result.failureDiagnostic));
    assert.equal(Object.hasOwn(result, 'cleanupFailureDiagnostic'), false);
    assert.equal(result.transport.storageRequests, 1); assert.equal(result.siteRequests, 0);
    assert.equal(result.leaseAcquired, false); assert.equal(result.leaseReleased, false); assert.equal(result.sweep, null);
    assert.equal(calls, 1); assert.equal(signal.aborted, true);
    assert(!/private-|credential|response-body|s3\.regru|catalog\/partner-cache/.test(JSON.stringify(result)));
  });
});

test('original exchange identity survives another exchange and an independent cleanup failure', async t => {
  for (const cleanupFails of [false, true]) await t.test(cleanupFails ? 'cleanup failure' : 'cleanup succeeds', async () => {
    let injected = false;
    const w = wire({response: async (url, init) => {
      if (!injected && url.searchParams.has('acl') && decodeURIComponent(url.pathname).endsWith(key('A'))) {
        injected = true;
        // Two other exchanges complete before this request rejects. A mutable
        // global "current request" would incorrectly report their identity.
        await w.cap.readCheckpoint();
        throw Error('https://private.invalid/private-key?credential=private-secret');
      }
      if (cleanupFails && init.method === 'PUT' && JSON.parse(init.body).holder === null)
        return new Response('', {status: 200, headers: {'content-encoding': 'gzip'}});
    }});
    const result = await runJapanCachedDetailRefresh({invocation: invocation(), capabilities: w.cap, now: w.now});
    assert.equal(result.status, 'failed'); assert.equal(result.error, 'japan_detail_refresh_failed');
    assert.deepEqual(result.failureDiagnostic, {operation: 'detail-acl', method: 'GET', requestOrdinal: 12, phase: 'headers'});
    assert(Object.isFrozen(result.failureDiagnostic));
    if (cleanupFails) assert.deepEqual(result.cleanupFailureDiagnostic,
      {operation: 'checkpoint-write', method: 'PUT', requestOrdinal: 15, phase: 'response-validation'});
    else assert.equal(Object.hasOwn(result, 'cleanupFailureDiagnostic'), false);
    assert.equal(result.transport.storageRequests, cleanupFails ? 15 : 17);
    assert.equal(result.transport.checkpointPutAttempts, 3); assert.equal(result.siteRequests, 0);
    assert.equal(result.leaseAcquired, true); assert.equal(result.leaseReleased, !cleanupFails);
    assert.equal(result.checkpointVerified, !cleanupFails); assert.equal(result.sweep.continuationPersisted, !cleanupFails);
    assert.equal(result.counts.listed, 1); assert.equal(result.counts.examined, 0);
    assert.equal(result.sweep.pendingInCurrentPage, 1); assert.equal(result.sweep.inventoryComplete, false);
    assert.equal(result.sweep.refreshCoverageComplete, false);
    const saved = JSON.parse(w.objects.get(P.checkpointKey));
    assert.deepEqual(saved.pending, [key('A')]); assert.equal(saved.daily.siteAttempts, 0);
    assert.equal(saved.holder?.runId ?? null, cleanupFails ? '123' : null);
    assert(!/private-|credential|response-body|s3\.regru|catalog\/partner-cache/.test(JSON.stringify(result)));
  });
});

test('a later nontransport failure clears stale diagnostic identity and ignores forged error metadata', async () => {
  const w = wire({site: () => { throw Error('private-site-error'); }});
  let writes = 0, metadataReads = 0;
  const cap = {...w.cap, saveCheckpoint: async (...args) => {
    if (++writes === 3) {
      const error = Error('japan_detail_refresh_checkpoint_conflict');
      for (const field of ['failureDiagnostic', 'cleanupFailureDiagnostic', 'operation', 'phase', 'cause', 'stack'])
        Object.defineProperty(error, field, {get() { metadataReads++; throw Error('private-forged-payload'); }});
      throw error;
    }
    return w.cap.saveCheckpoint(...args);
  }};
  const result = await runJapanCachedDetailRefresh({invocation: invocation('proof'), capabilities: cap, now: w.now});
  assert.equal(result.status, 'failed'); assert.equal(result.error, 'japan_detail_refresh_checkpoint_conflict');
  assert.equal(result.counts.unconfirmed, 1); assert.equal(result.siteRequests, 1);
  assert.equal(Object.hasOwn(result, 'failureDiagnostic'), false);
  assert.equal(Object.hasOwn(result, 'cleanupFailureDiagnostic'), false); assert.equal(metadataReads, 0);
  assert.equal(result.leaseReleased, true); assert.equal(result.checkpointVerified, true);
  assert.equal(result.sweep.refreshCoverageComplete, false);
  assert(!JSON.stringify(result).includes('private-'));
});

test('schedule is always the normal operation and is bound to exact GitHub context and controller SHA', async () => {
  const env = {GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: I.repository, GITHUB_REPOSITORY_ID: I.repositoryId,
    GITHUB_REF: I.ref, GITHUB_WORKFLOW_REF: I.workflowRef, GITHUB_JOB: I.job, GITHUB_RUN_ATTEMPT: '1',
    GITHUB_RUN_ID: '123', GITHUB_SHA: SHA, GITHUB_EVENT_NAME: 'schedule'};
  const git = args => args[0] === 'rev-parse' ? SHA : '';
  const scheduled = await verifyJapanDetailRefreshInvocation({environment: env, git, event: {schedule: I.schedule, operation: I.proofOperation}});
  const recovery = {...env,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR:'github-actions[bot]'};
  const event = {inputs:{controller_sha:SHA}};
  assert.equal((await verifyJapanDetailRefreshInvocation({environment:recovery,git,event})).operation,I.operation);
  await assert.rejects(verifyJapanDetailRefreshInvocation({environment:{...recovery,GITHUB_ACTOR:'other'},git,event}));
  await assert.rejects(verifyJapanDetailRefreshInvocation({environment:recovery,git,event:{inputs:{controller_sha:'bad'}}}));
  assert.equal(scheduled.event, 'schedule'); assert.equal(scheduled.operation, I.operation);
  await assert.rejects(verifyJapanDetailRefreshInvocation({environment: env, git, event: {schedule: '0 * * * *'}}), /schedule/);
  await assert.rejects(verifyJapanDetailRefreshInvocation({environment: {...env, GITHUB_RUN_ATTEMPT: '2'}, git, event: {schedule: I.schedule}}), /attempt/);
  await assert.rejects(verifyJapanDetailRefreshInvocation({environment: {...env, GITHUB_EVENT_NAME: 'workflow_dispatch'}, git}), /event/);
});

test('actual marker verifier accepts only the exact parent marker push, never bundled code', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'japan-detail-invocation-'));
  const git = args => execFileSync('/usr/bin/git', args, {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  const commit = message => git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', message]);
  try {
    git(['init', '-b', 'main']); await fs.writeFile(path.join(root, 'base.txt'), 'base\n'); git(['add', 'base.txt']); commit('controller');
    const parent = git(['rev-parse', 'HEAD']).trim(); await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true});
    await fs.writeFile(path.join(root, I.markerPath), JSON.stringify({version: 1, operation: I.operation, approvedSourceSha: parent}));
    git(['add', I.markerPath]); commit('marker'); const head = git(['rev-parse', 'HEAD']).trim();
    const eventPath = path.join(root, 'event.json'); await fs.writeFile(eventPath, JSON.stringify({before: parent, after: head, ref: I.ref, created: false, deleted: false, forced: false}));
    const environment = {GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: I.repository, GITHUB_REPOSITORY_ID: I.repositoryId,
      GITHUB_REF: I.ref, GITHUB_WORKFLOW_REF: I.workflowRef, GITHUB_JOB: I.job, GITHUB_RUN_ATTEMPT: '1',
      GITHUB_RUN_ID: '123', GITHUB_SHA: head, GITHUB_EVENT_NAME: 'push', GITHUB_EVENT_PATH: eventPath};
    const good = await verifyJapanDetailRefreshInvocation({root, environment}); assert.equal(good.approvedSourceSha, parent);
    assert.equal(Object.hasOwn(good, 'readOnly'), false);
    assert.equal(good.operation, I.operation);
    await fs.writeFile(path.join(root, I.markerPath), JSON.stringify({version: 1, operation: I.proofOperation, approvedSourceSha: head}));
    git(['add', I.markerPath]); commit('one existing detail proof'); const proofHead = git(['rev-parse', 'HEAD']).trim();
    await fs.writeFile(eventPath, JSON.stringify({before: head, after: proofHead, ref: I.ref, created: false, deleted: false, forced: false}));
    const proof = await verifyJapanDetailRefreshInvocation({root, environment: {...environment, GITHUB_SHA: proofHead}});
    assert.equal(proof.operation, I.proofOperation); assert.equal(proof.approvedSourceSha, head);
    await fs.writeFile(path.join(root, 'base.txt'), 'changed\n'); git(['add', 'base.txt']); commit('unapproved code');
    await assert.rejects(verifyJapanDetailRefreshInvocation({root, environment: {...environment, GITHUB_SHA: git(['rev-parse', 'HEAD']).trim()}}));
  } finally { await fs.rm(root, {recursive: true, force: true}); }
});

test('workflow separates offline checks and credentials, fixed marker, legacy schedule disabled and no runtime rebuild', async () => {
  const source = await fs.readFile(new URL('../.github/workflows/japan-cached-detail-refresh.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(source,/^\s*schedule:|^\s*-\s*cron:/m);
  assert.match(source,/^  workflow_dispatch:/m); assert(source.includes(I.markerPath));
  assert(source.indexOf('--verify') < source.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));
  assert(source.includes('controller_sha:')); assert(!/X-Real-IP|X-Forwarded-For|npm run build|docker build|dispatch.*release/.test(source));
});

test('bucket ACL retries allow 8, 16 and 32 seconds with no extra requests or writes on outage', async t => {
  const timers = [], realTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
    if (ms >= P.storageMs) timers.push(ms);
    return realTimeout(fn, 1, ...args);
  });
  const w = wire({response: (url, init) => {
    if (url.pathname === '/' + P.bucket && url.searchParams.has('acl'))
      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Error('slow')), {once: true}));
  }});
  const result = await runJapanCachedDetailRefresh({invocation: invocation(), capabilities: w.cap, now: w.now});
  assert.deepEqual(timers, [8000, 16000, 32000]);
  assert.equal(result.transport.storageRequests, 3);
  assert.equal(result.transport.checkpointPutAttempts, 0);
  assert.equal(result.siteRequests, 0);
  assert.equal(result.error, 'japan_detail_refresh_transport_timeout');
});

test('site age is bounded diagnostic data and cannot replace storage verification', async () => {
  for (const observation of ['recent', 'retained', 'arbitrary value', undefined]) {
    const h = harness([['A', 6 * DAY]], {onRequest: async () => ({status: 308, observation})});
    const r = await h.run();
    assert.equal(r.lastSiteObservation, ['recent', 'retained'].includes(observation) ? observation : 'unknown');
    assert.equal(r.status, 'stopped_unconfirmed');
    assert.equal(r.counts.freshReadback, 0);
    assert.deepEqual(h.calls.requests, ['A']);
  }
});
