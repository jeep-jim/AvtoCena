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

test('a complete detail rejected by existing admission is not replaced by stale admitted inventory', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  for (const rejectedFields of [{YEAR: '2007'}, {AUCTION_TYPE: '1'}, {STATUS: 'Unsold'}, {FINISH: '0'}]) {
    let calls = 0;
    const client = createAjesClient({...base, readDetail: async () => saved(),
      fetcher: async () => {calls++; return Response.json([{...row, ...rejectedFields}]);}});
    const result = await client.read(query, ip);
    assert.equal(result.received, 1); assert.equal(result.rejected, 1);
    assert.deepEqual(result.items, []); assert.equal(result.stale, false);
    assert.deepEqual((await client.read(query, '203.0.113.2')).items, []); assert.equal(calls, 1);
  }
});

test('missing or invalid detail names are unconfirmed, visitor-local and never a shared negative success', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  for (const field of ['MARKA_NAME', 'MODEL_NAME']) for (const bad of [undefined, null, '', ' &nbsp; ', {}, []]) {
    let calls = 0, writes = 0;
    const client = createAjesClient({...base,
      fetcher: async () => Response.json(++calls === 1 ? [{...row, [field]: bad}] : [row]),
      saveDetail: async () => {writes++;}});
    const unavailable = (error: unknown) => error instanceof AjesUnavailable && error.reason === 'invalid_response';
    await assert.rejects(client.read(query, ip), unavailable);
    await assert.rejects(client.read(query, ip), unavailable);
    assert.equal(calls, 1); assert.equal(writes, 0);
    assert.equal((await client.read(query, '203.0.113.2')).items[0].id, id);
    assert.equal((await client.read(query, ip)).items[0].id, id);
    assert.equal(calls, 2, 'ordinary other-visitor success wins without an automatic retry');
    await settle(); assert.equal(writes, 1);
  }
});

test('detail name validation uses exactly the existing parser text and type rules', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  for (const names of [{MARKA_NAME: ' ＨＯＮＤＡ ', MODEL_NAME: 'ＡＣＴＹ'},
    {MARKA_NAME: 'HONDA &amp; Co', MODEL_NAME: '&#65;CTY'}, {MARKA_NAME: 123, MODEL_NAME: 456}]) {
    let calls = 0;
    const source = {...row, ...names}, expected = ajesLot(source, 'stats', true)!;
    const client = createAjesClient({...base, fetcher: async () => {calls++; return Response.json([source]);}});
    const result = await client.read(query, ip);
    assert.equal(result.items[0].make, expected.make); assert.equal(result.items[0].model, expected.model);
    assert.equal(result.stale, false); assert.equal(calls, 1);
  }
});

test('malformed names keep only an eligible exact saved detail and do not advance its observation', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  const retained = saved(), before = structuredClone(retained); let calls = 0, writes = 0;
  const client = createAjesClient({...base, readDetail: async () => retained,
    fetcher: async () => {calls++; return Response.json([{...row, MODEL_NAME: null}]);},
    saveDetail: async () => {writes++;}});
  const result = await client.read(query, ip);
  assert.equal(result.items[0].id, id); assert.equal(result.stale, true);
  assert.equal(result.sourceReceipt.reason, 'invalid_response'); assert.equal(result.observedAt, before.observedAt);
  assert.equal((await client.read(query, ip)).observedAt, before.observedAt);
  assert.deepEqual(retained, before); assert.equal(calls, 1); assert.equal(writes, 0);
});

test('LIST, COUNT and name recovery cannot extend the original source observation beyond seven days', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  for (const [input, fields, pageSize] of [
    [{table: 'stats' as const, page: 1, pageSize: 24}, {items: [ajesLot(row, 'stats', false)]}, 24],
    [{table: 'stats' as const, aggregate: 'count'}, {items: [], total: 1}, 1],
    [{table: 'stats' as const, aggregate: 'makes'}, {items: [], makes: [{make: 'TOYOTA', total: 1}]}, 500],
    [{table: 'stats' as const, aggregate: 'models', make: 'TOYOTA'}, {items: [], models: [{make: 'TOYOTA', model: 'PASSO', total: 1}]}, 500],
  ] as const) {
    t.mock.timers.setTime(start);
    const retained = {schemaVersion: 2, page: 1, pageSize, received: 1, rejected: 0, stale: false,
      observedAt: new Date(start - 7 * 86400000 + 1000).toISOString(), ...fields};
    let calls = 0;
    const client = createAjesClient({...base, readQuery: async () => retained,
      fetcher: async () => {calls++; return new Response('bot offline-fixture');}});
    const first = await client.read(input, ip);
    assert.equal(first.stale, true); assert.equal(first.observedAt, retained.observedAt);
    t.mock.timers.setTime(start + 1000);
    await assert.rejects(client.read(input, ip), (error: unknown) => error instanceof AjesUnavailable && error.reason === 'visitor_restricted');
    assert.equal(calls, 1, 'expiry cannot bypass the existing visitor cooldown');
  }
});

test('the final guard also covers a fast recovered LIST whose owner check crosses the seven-day boundary', async t => {
  t.mock.timers.enable({apis: ['Date'], now: start});
  const retained = {...saved(7 * 86400000 - 1000), pageSize: 24}; let calls = 0, checks = 0, cross = false;
  const client = createAjesClient({...base, readQuery: async () => retained,
    assertEnabled: async () => {if (cross && ++checks === 2) t.mock.timers.setTime(start + 1000);},
    fetcher: async () => {calls++; return new Response('bot offline-fixture');}});
  const list = {table: 'stats' as const, page: 1, pageSize: 24};
  assert.equal((await client.read(list, ip)).stale, true);
  t.mock.timers.setTime(start + 999); cross = true;
  await assert.rejects(client.read(list, ip), (error: unknown) => error instanceof AjesUnavailable && error.reason === 'visitor_restricted');
  assert.equal(checks, 2); assert.equal(calls, 1);
});

test('validated detail gets the write slot before optional evidence', async () => {
  const writes:string[]=[];
  const client=createAjesClient({...base,fetcher:async()=>Response.json([row]),
    saveDetail:async()=>{writes.push('detail');},
    saveEvidence:async()=>{writes.push('evidence');}});
  const result=await client.read(query,ip);
  await settle();
  assert.equal(result.items[0].id,id);
  assert.deepEqual(writes,['detail','evidence']);
});
