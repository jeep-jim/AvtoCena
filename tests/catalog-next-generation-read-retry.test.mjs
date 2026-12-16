import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkedChinaGenerationStorageFailure, createPrivateChinaGenerationStorage}
  from '../scripts/catalog-next/generation-storage.mjs';

const owner = {runId: '1234567', attempt: '1', revision: 'a'.repeat(40)};
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'test-secret'};
const ownerAcl = name => `<AccessControlPolicy><Owner><ID>${name}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${name}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;
const bytes = Buffer.from('complete immutable generation part');
const hash = data => createHash('sha256').update(data).digest('hex');
const transient = code => Object.assign(Error('private upstream exception must not be reported'), {cause: {code}});

async function fixture({verifyLostPartAck = false, retryTransientReads = true, retryTimedOutObjects = false, failObject, failAcl, failPut} = {}) {
  let at = Date.UTC(2026, 11, 1), reads = 0, writes = 0, objectAcls = 0;
  const calls = [], pauses = [];
  const storage = createPrivateChinaGenerationStorage({owner, environment, verifyLostPartAck, retryTransientReads, retryTimedOutObjects,
    clock: () => at, pause: async ms => { pauses.push(ms); at += ms; },
    fetcher: async (url, options) => {
      const u = new URL(url);
      calls.push({path: u.pathname, query: u.search, method: options.method, signedAt: options.headers['x-amz-date']});
      assert.equal(options.redirect, 'error'); assert(options.signal instanceof AbortSignal);
      if (u.searchParams.has('acl')) {
        if (u.pathname.includes('/generation/')) {
          objectAcls++;
          const response = await failAcl?.({attempt: objectAcls, signal: options.signal, advance: ms => {at += ms;}});
          if (response) return response;
        }
        return new Response(ownerAcl('verified-owner'));
      }
      if (u.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
      if (options.method === 'PUT') {
        writes++; assert.equal(options.headers['if-none-match'], '*');
        assert.equal(options.headers['x-amz-acl'], 'private');
        const response = await failPut?.({attempt: writes,signal:options.signal});
        return response ?? new Response('', {status: 200});
      }
      reads++;
      const response = await failObject?.({attempt: reads, signal: options.signal, advance: ms => { at += ms; }});
      return response ?? new Response(bytes);
    }});
  await storage.assertPrivateBucket();
  return {storage, calls, pauses, key: storage.root + '/files/source.sqlite/0-' + hash(bytes),
    counts: () => ({reads, writes, objectAcls})};
}

test('transient immutable GET failures recover with freshly signed bounded reads and no writes', async () => {
  const f = await fixture({failObject: ({attempt, advance}) => {
    if (attempt < 3) { advance(1000); throw transient('ECONNRESET'); }
  }});
  const result = await f.storage.getBinary(f.key);
  assert.deepEqual(result, {data: bytes, size: bytes.length, checksum: hash(bytes)});
  assert.deepEqual(f.counts(), {reads: 3, writes: 0, objectAcls: 1});
  assert.deepEqual(f.pauses, [250, 250]);
  const reads = f.calls.filter(call => call.query === '' && call.method === 'GET');
  assert.equal(new Set(reads.map(call => call.path)).size, 1);
  assert.equal(new Set(reads.map(call => call.signedAt)).size, 3);
});

test('a partial failed body is discarded before the complete immutable part is read again', async () => {
  const f = await fixture({failObject: ({attempt}) => attempt === 1 ? {
    status: 200,
    body: (async function* () { yield Buffer.from('discard me'); throw transient('UND_ERR_SOCKET'); })(),
  } : undefined});
  const result = await f.storage.getBinary(f.key);
  assert.deepEqual(result.data, bytes); assert.equal(result.checksum, hash(bytes));
  assert.equal(f.counts().reads, 2);
});

test('persistent transport failures stop at three attempts with only finite diagnostic fields', async () => {
  const f = await fixture({failObject: () => { throw transient('EAI_AGAIN'); }});
  await assert.rejects(f.storage.getBinary(f.key), error => {
    assert.equal(error.message, 'china_generation_storage_transport');
    assert.deepEqual(error.generationStorageFailure, {version: 1, kind: 'china-generation-storage-failure-v1',
      method: 'GET', target: 'generation', part: 'object', phase: 'headers', attempts: 3, cause: 'EAI_AGAIN'});
    assert(!JSON.stringify(error).includes(f.key));
    assert(!JSON.stringify(error).includes('private upstream'));
    return true;
  });
  assert.equal(f.counts().reads, 3); assert.equal(f.counts().writes, 0);
});

test('retries share the original one-minute request budget instead of extending it', async () => {
  const f = await fixture({failObject: ({advance}) => { advance(60000); throw transient('ETIMEDOUT'); }});
  await assert.rejects(f.storage.getBinary(f.key), error => {
    assert.equal(error.generationStorageFailure.attempts, 1);
    assert.equal(error.generationStorageFailure.cause, 'ETIMEDOUT'); return true;
  });
  assert.equal(f.counts().reads, 1); assert.deepEqual(f.pauses, []);
});

test('legacy default, unknown exceptions and HTTP errors are not automatically retried', async t => {
  await t.test('explicit opt-out retains a single transport attempt', async () => {
    const f = await fixture({retryTransientReads: false, failObject: () => { throw transient('ECONNRESET'); }});
    await assert.rejects(f.storage.getBinary(f.key), /china_generation_storage_transport/);
    assert.equal(f.counts().reads, 1);
  });
  await t.test('unknown transport text does not become a retry hint', async () => {
    const f = await fixture({failObject: () => { throw Error('ECONNRESET https://private.invalid/?secret'); }});
    await assert.rejects(f.storage.getBinary(f.key), error => {
      assert.equal(error.generationStorageFailure.cause, 'UNKNOWN'); return true;
    });
    assert.equal(f.counts().reads, 1);
  });
  for (const status of [301, 403, 404, 429, 500, 503]) await t.test('HTTP ' + status, async () => {
    const f = await fixture({failObject: () => new Response('private response', {status})});
    await assert.rejects(f.storage.getBinary(f.key), /china_generation_storage_read/);
    assert.equal(f.counts().reads, 1);
  });
});

test('object ACL validation remains mandatory and is not retried as a transport failure', async () => {
  const f = await fixture({failAcl: () => new Response(ownerAcl('different-owner'))});
  await assert.rejects(f.storage.getBinary(f.key), /china_generation_storage_object_acl/);
  assert.deepEqual(f.counts(), {reads: 0, writes: 0, objectAcls: 1});
});

test('body limits remain fail-closed with no retry or partial result', async () => {
  const f = await fixture({failObject: () => ({status: 200,
    body: (async function* () { yield Buffer.alloc(8 * 1024 * 1024 + 1); })()})});
  await assert.rejects(f.storage.getBinary(f.key), error => {
    assert.equal(error.message, 'china_generation_storage_incomplete');
    assert.equal(error.generationStorageFailure.cause, 'UNKNOWN'); return true;
  });
  assert.equal(f.counts().reads, 1);
});

test('create-only PUT is never replayed after an uncertain transport acknowledgement', async t => {
  for (const bodyFailure of [false, true]) await t.test(bodyFailure ? 'response body lost' : 'headers lost', async () => {
    const f = await fixture({failPut: () => {
      if (!bodyFailure) throw transient('ECONNRESET');
      return {status: 200, body: (async function* () { throw transient('UND_ERR_SOCKET'); })()};
    }});
    await assert.rejects(f.storage.putBinary(f.key, bytes, 'application/octet-stream', {ifNoneMatch: '*'}), error => {
      assert.equal(error.generationStorageFailure.method, 'PUT');
      assert.equal(error.generationStorageFailure.attempts, 1); return true;
    });
    assert.equal(f.counts().writes, 1); assert.equal(f.counts().reads, 0); assert.deepEqual(f.pauses, []);
  });
});

test('generation diagnostic rejects private extras, getters, proxies and invalid method scope', () => {
  const valid = {version: 1, kind: 'china-generation-storage-failure-v1', method: 'GET', target: 'generation',
    part: 'object', phase: 'headers', attempts: 2, cause: 'ECONNRESET'};
  assert.deepEqual(checkedChinaGenerationStorageFailure(valid), valid);
  assert(Object.isFrozen(checkedChinaGenerationStorageFailure(valid)));
  let accessed = 0;
  const getter = {...valid}; Object.defineProperty(getter, 'cause', {get() { accessed++; return 'ECONNRESET'; }, enumerable: true});
  for (const bad of [{...valid, url: 'private'}, {...valid, method: 'DELETE'}, {...valid, method: 'PUT'},
    {...valid, part: 'policy'}, {...valid, cause: 'raw private text'}, getter,
    new Proxy(valid, {getOwnPropertyDescriptor() { accessed++; throw Error('private'); }})])
    assert.throws(() => checkedChinaGenerationStorageFailure(bad), /china_generation_storage_failure_evidence/);
  assert.equal(accessed, 0);
});

test('lost part acknowledgement requires private exact readback without replay', async () => {
  for (const mode of ['ok','bad','missing','wrongOwner','receipt','conflict','wrongHash']) {
    const f = await fixture({verifyLostPartAck: true, failPut() {
      if (mode === 'conflict') return new Response('', {status: 412});
      throw Object.assign(Error('timeout'), {name:'TimeoutError'});
    }, failAcl: () => mode === 'wrongOwner' ? new Response(ownerAcl('other')) : undefined,
    failObject: () => mode === 'bad' ? new Response('x'.repeat(bytes.length)) :
      mode === 'missing' ? new Response('', {status:404}) : undefined});
    const key = mode === 'receipt' ? f.storage.root + '/complete.json' :
      mode === 'wrongHash' ? f.key.replace(hash(bytes), '0'.repeat(64)) : f.key;
    const write = f.storage.putBinary(key,bytes,'application/octet-stream',{ifNoneMatch:'*'});
    if (mode === 'ok') assert.deepEqual(await write,{size:bytes.length,checksum:hash(bytes)});
    else await assert.rejects(write,/china_generation_storage_/);
    assert.equal(f.counts().writes,1);
    assert.equal(f.counts().reads,['ok','bad','missing'].includes(mode)?1:0);
  }
});

function timeoutFixture(t) {
  const deadlines = new WeakMap();
  t.mock.method(AbortSignal, 'timeout', ms => {
    const controller = new AbortController();
    deadlines.set(controller.signal, {controller, ms});
    return controller.signal;
  });
  return (signal, advance) => {
    const {controller,ms}=deadlines.get(signal);
    assert.equal(ms,60000);
    advance(ms);
    controller.abort(new DOMException('timeout','TimeoutError'));
    signal.throwIfAborted();
  };
}

test('China #64: a full minute lost mid-body still permits a fresh signed read without another PUT', async t => {
  const expire=timeoutFixture(t);
  const signals = [];
  const f = await fixture({retryTimedOutObjects: true, failObject: ({attempt, advance, signal}) => {
    signals.push(signal);
    if (attempt < 3) return {status: 200, body: (async function* () {
      yield bytes.subarray(0, 3);
      expire(signal,advance);
    })()};
  }});
  await f.storage.putBinary(f.key, bytes, 'application/octet-stream', {ifNoneMatch:'*'});
  assert.deepEqual(await f.storage.getBinary(f.key), {data:bytes,size:bytes.length,checksum:hash(bytes)});
  assert.deepEqual(f.counts(), {reads:3,writes:1,objectAcls:1});
  assert.equal(new Set(signals).size,3);
  assert.equal(new Set(f.calls.filter(c=>c.method==='GET'&&!c.query).map(c=>c.signedAt)).size,3);
  assert.deepEqual(f.pauses,[250,250]);
});

test('China generation stalls terminate after three attempts with no partial payload',async t=>{
  const expire=timeoutFixture(t);
  const f=await fixture({retryTimedOutObjects:true,failObject:({advance,signal})=>({status:200,
    body:(async function*(){yield bytes; expire(signal,advance);})()})});
  await assert.rejects(f.storage.getBinary(f.key),error=>{
    const diagnostic=error.generationStorageFailure;
    return diagnostic?.cause==='TIME_LIMIT' && diagnostic.phase==='body' && diagnostic.attempts===3;
  });
  assert.deepEqual(f.counts(),{reads:3,writes:0,objectAcls:1});
  assert.deepEqual(f.pauses,[250,250]);
});

test('the China readback window cannot replay a PUT or turn a failed HTTP response into success',async()=>{
  const stalled=status=>({status,body:(async function*(){throw new DOMException('timeout','TimeoutError');})()});
  const f=await fixture({retryTimedOutObjects:true,failPut:()=>stalled(200),failObject:()=>stalled(404)});
  await assert.rejects(f.storage.putBinary(f.key,bytes,'application/octet-stream',{ifNoneMatch:'*'}),/incomplete/);
  await assert.rejects(f.storage.getBinary(f.key),/incomplete/);
  assert.deepEqual(f.counts(),{reads:1,writes:1,objectAcls:1});
});

test('China 61 and 63 give a single hash-bound part PUT time to finish and leave the final receipt deadline alone',async t=>{
  const times=new WeakMap(), seen=[];
  t.mock.method(AbortSignal,'timeout',ms=>{
    const signal=new AbortController().signal;times.set(signal,ms);return signal;
  });
  const f=await fixture({verifyLostPartAck:true,retryTimedOutObjects:true,failPut:({signal})=>{seen.push(times.get(signal));}});
  for(const key of [f.key,f.storage.root+'/complete.json']){
    await f.storage.putBinary(key,bytes,'application/octet-stream',{ifNoneMatch:'*'});
  }
  assert.deepEqual(seen,[120000,60000]);
  assert.equal(f.counts().writes,2);
});

for (const outcome of ['ok', 'denied', 'timeout']) {
  test('China 65 ACL header timeout followed by ' + outcome, async t => {
    const expire = timeoutFixture(t);
    const f = await fixture({retryTimedOutObjects: true, failAcl: ({attempt, signal, advance}) => {
      if (attempt === 1 || outcome === 'timeout') {
        expire(signal, advance);
        signal.throwIfAborted();
      }
      if (outcome === 'denied') return new Response('', {status: 403});
    }});
    const read = f.storage.getBinary(f.key);
    if (outcome === 'ok') assert.deepEqual((await read).data, bytes);
    else if (outcome === 'denied') await assert.rejects(read, /storage_object_acl/);
    else await assert.rejects(read, e => {
      const d = e.generationStorageFailure;
      return d?.attempts === 3 && d.part === 'acl' && d.phase === 'headers' && d.cause === 'TIME_LIMIT';
    });
    assert.equal(f.counts().objectAcls, outcome === 'timeout' ? 3 : 2);
    assert.equal(f.counts().writes, 0);
  });
}
