import test from 'node:test';
import assert from 'node:assert/strict';
import {createAjesClient, AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {ajesLot} from '../apps/web/lib/catalog/ajes-query';

const start = Date.parse('2026-12-03T04:45:00Z');
const id = 'fixture001', ip = '203.0.113.1';
const query = {table: 'stats' as const, id};
const row = {ID: id, MARKA_NAME: 'TOYOTA', MODEL_NAME: 'PASSO', YEAR: '2020',
  AUCTION_TYPE: '2', STATUS: 'Sold', FINISH: '430000', ENG_V: '996', PW: '69', TIME: 'gasoline'};
const base = {password: () => 'offline-fixture', assertEnabled: async () => {}, reserve: async () => {}};
const empty = (error: unknown) => error instanceof AjesUnavailable && error.reason === 'empty_response';
const saved = (age = 31 * 60000) => ({schemaVersion: 2, items: [ajesLot(row, 'stats', true)],
  page: 1, pageSize: 1, received: 1, rejected: 0, stale: false,
  observedAt: new Date(Date.now() - age).toISOString()});
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

test('unconfirmed empty detail is typed unavailable, then one ordinary read recovers after the original cooldown', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  let calls = 0, reservations = 0, writes = 0;
  const client = createAjesClient({...base, reserve: async () => {reservations++;},
    fetcher: async () => Response.json(++calls === 1 ? [] : [row]),
    saveDetail: async () => {writes++;}});
  await assert.rejects(client.read(query, ip), empty);
  await assert.rejects(client.read(query, ip), empty);
  assert.equal(calls, 1, 'no automatic detail retry or COUNT request');
  assert.equal(reservations, 1);
  assert.equal(writes, 0, 'an unconfirmed empty must never replace a saved detail');
  t.mock.timers.setTime(start + 30001);
  const recovered = await client.read(query, ip);
  assert.equal(recovered.items[0].id, id);
  assert.equal(recovered.stale, false);
  assert.equal(calls, 2);
  assert.equal(reservations, 2);
  await settle(); assert.equal(writes, 1);
  assert.equal((await client.read(query, '203.0.113.2')).items[0].id, id);
  assert.equal(calls, 2, 'a verified positive keeps ordinary shared freshness');
});

test('empty detail preserves an exact saved response and its original observation without fresh promotion', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  const retained = saved(), before = structuredClone(retained);
  let calls = 0, writes = 0;
  const client = createAjesClient({...base, readDetail: async () => retained,
    fetcher: async () => {calls++; return Response.json([]);}, saveDetail: async () => {writes++;}});
  const result = await client.read(query, ip);
  assert.equal(result.items[0].id, id);
  assert.equal(result.stale, true);
  assert.equal(result.observedAt, before.observedAt);
  assert.equal(result.sourceReceipt.reason, 'empty_response');
  assert.deepEqual(retained, before);
  t.mock.timers.setTime(start + 1000);
  assert.equal((await client.read(query, ip)).observedAt, before.observedAt);
  assert.equal(calls, 1); assert.equal(writes, 0);
});

test('unconfirmed empty can use only the already requested exact listed detail, explicitly partial and stale', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  const retained = saved(); let calls = 0, listReads = 0;
  const client = createAjesClient({...base, fetcher: async () => {calls++; return Response.json([]);},
    readListedDetail: async (table, wanted) => {assert.equal(table, 'stats'); assert.equal(wanted, id); listReads++; return retained;}});
  const result = await client.read(query, ip);
  assert.equal(result.items[0].id, id); assert.equal(result.stale, true); assert.equal(result.partial, true);
  assert.equal(result.observedAt, retained.observedAt); assert.equal(calls, 1); assert.equal(listReads, 1);
});

test('empty detail cannot resurrect expired, future, foreign or wrong-identity saved rows', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  for (const retained of [saved(7 * 86400000), saved(8 * 86400000), saved(-1),
    {...saved(), items: [{...ajesLot(row, 'stats', true), id: 'other'}]},
    {...saved(), items: [{...ajesLot(row, 'stats', true), table: 'china'}]}]) {
    let calls = 0;
    const client = createAjesClient({...base, readDetail: async () => retained, readListedDetail: async () => retained,
      fetcher: async () => {calls++; return Response.json([]);}});
    await assert.rejects(client.read(query, ip), empty); assert.equal(calls, 1);
  }
});

test('one visitor empty response cannot poison another visitor or a subsequent shared positive', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start}); let calls = 0;
  const client = createAjesClient({...base, fetcher: async () => Response.json(++calls === 1 ? [] : [row])});
  await assert.rejects(client.read(query, ip), empty);
  const other = await client.read(query, '203.0.113.2');
  assert.equal(other.items[0].id, id); assert.equal(other.stale, false); assert.equal(calls, 2);
  assert.equal((await client.read(query, ip)).items[0].id, id); assert.equal(calls, 2);
});

test('the visitor recovery cache cannot extend a detail beyond the seven-day source boundary', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  const retained = saved(7 * 86400000 - 1000); let calls = 0;
  const client = createAjesClient({...base, readDetail: async () => retained,
    fetcher: async () => {calls++; return Response.json([]);}});
  const beforeExpiry = await client.read(query, ip);
  assert.equal(beforeExpiry.stale, true); assert.equal(beforeExpiry.observedAt, retained.observedAt);
  t.mock.timers.setTime(start + 1000);
  await assert.rejects(client.read(query, ip), empty);
  assert.equal(calls, 1, 'expiry must not bypass the original visitor cooldown');
  t.mock.timers.setTime(start + 30001);
  await assert.rejects(client.read(query, ip), empty);
  assert.equal(calls, 2); assert.equal(retained.observedAt, beforeExpiry.observedAt);
});

test('an actual row rejected by the existing year policy is not replaced by stale admitted inventory', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start}); let calls = 0;
  const client = createAjesClient({...base, readDetail: async () => saved(),
    fetcher: async () => {calls++; return Response.json([{...row, YEAR: '2007'}]);}});
  const result = await client.read(query, ip);
  assert.equal(result.received, 1); assert.equal(result.rejected, 1);
  assert.deepEqual(result.items, []); assert.equal(result.stale, false); assert.equal(calls, 1);
});
