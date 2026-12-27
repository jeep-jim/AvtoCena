import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const activeId = 'gen_china_51984003330_1';
const previousId = 'gen_china_51953799444_1';
const previousManifest = '4a6d0167307d201e0db709f8e089617fa907eb458a6e4e9cfb49fae042b0117f';
const previousReceipt = '78916e881eeeb6008e0497bbdb47389e658ddbef359f6b13ec302b526ba5c5ff';
const nativeId = 'gen_china_51359439114_1';
const idOk = x => /^gen_china_[0-9]+_[0-9]+$/.test(x);
const hashOk = x => /^[0-9a-f]{64}$/.test(x);
const imageOk = x => /^sha256:[0-9a-f]{64}$/.test(x);
const releaseOk = x => /^[0-9a-f]{40}$/.test(x);

export function bindChinaCutoverEvidence({before, after, host, archive}) {
  assert.deepEqual(after, before, 'native state changed during host observation');
  assert.ok(before.inspection === 'resolved' && before.intentStatus === 'aborted'
    && before.leaseStatus === 'released' && before.pending === false
    && before.current === nativeId, 'native publication must be the known settled predecessor');
  assert.ok(Array.isArray(before.protected) && before.protected.includes(nativeId)
    && before.protected.every(idOk), 'incomplete native protection');
  assert.ok(before.binding && ['accepted', 'intent', 'lease'].every(key => hashOk(before.binding[key])),
    'incomplete native snapshot binding');
  assert.ok(archive.kind === 'china-rollback-storage-verification-v1' && archive.completed === true
    && archive.generationId === previousId && archive.filesVerified === 8 && archive.sqliteVerified === 2
    && archive.rows === 226773 && archive.storageWrites === 0
    && archive.manifestSha256 === previousManifest && archive.receiptSha256 === previousReceipt,
  'archive proof does not bind the actual predecessor');
  assert.ok(host.kind === 'china-host-cutover-bindings-v1' && Array.isArray(host.references)
    && host.references.length > 1 && host.references.length <= 100, 'incomplete host bindings');
  for (const ref of host.references) {
    assert.ok(idOk(ref.generationId) && hashOk(ref.manifestSha256)
      && imageOk(ref.imageId) && releaseOk(ref.webReleaseSha) && ref.readOnly === true
      && typeof ref.imagePresent === 'boolean' && typeof ref.running === 'boolean'
      && typeof ref.active === 'boolean', 'invalid host mount binding');
  }
  const active = host.references.filter(ref => ref.active);
  assert.ok(active.length === 1 && active[0].generationId === activeId
    && active[0].running && active[0].imagePresent, 'expected active China mount changed');
  const previous = host.references.filter(ref => !ref.active && ref.generationId === previousId);
  assert.ok(previous.length > 0 && previous.every(ref => ref.manifestSha256 === previousManifest)
    && previous.some(ref => ref.imagePresent), 'actual predecessor lacks a retained, verified image');
  return {
    kind: 'china-cutover-evidence-v1',
    observedAt: new Date().toISOString(),
    native: before,
    active: active[0],
    predecessor: {generationId: previousId, manifestSha256: previousManifest, archiveReceiptSha256: previousReceipt,
      retained: previous},
    protectedGenerationIds: [...new Set([...before.protected, ...host.references.map(ref => ref.generationId)])].sort(),
    stateWrites: 0,
    cutoverAuthorized: false,
    deletionPermitted: false,
  };
}

async function captureNative() {
  const {createChinaStateStorage, inspectChinaPublicationState, protectedChinaGenerations} = await import('./china-state.mjs');
  const storage = createChinaStateStorage({fetcher: (url, options) => {
    assert.equal(options?.method, 'GET');
    assert.equal(new URL(url).origin, 'https://s3.regru.cloud');
    return fetch(url, {...options, redirect: 'error'});
  }});
  await storage.assertPrivateBucket();
  const [accepted, intent, lease] = await Promise.all(['accepted', 'intent', 'lease'].map(key => storage.read(key)));
  const pair = {accepted, intent};
  const binding = Object.fromEntries(Object.entries({...pair, lease}).map(([key, value]) => {
    assert.ok(value.found && hashOk(value.sha256) && typeof value.etag === 'string');
    return [key, createHash('sha256').update(JSON.stringify([value.sha256, value.etag])).digest('hex')];
  }));
  return {
    current: accepted.value.current?.generationId,
    rollback: accepted.value.rollback?.generationId ?? null,
    pending: accepted.value.pending !== null,
    intentStatus: intent.value.status,
    leaseStatus: lease.value.status,
    inspection: inspectChinaPublicationState(pair).status,
    protected: [...new Set(protectedChinaGenerations(pair).references.map(ref => ref.generationId))].sort(),
    binding,
  };
}

async function run(args) {
  if (args.length === 2 && args[0] === 'capture') {
    await writeFile(args[1], JSON.stringify(await captureNative()), {mode: 0o600, flag: 'wx'});
    return;
  }
  assert.ok(args.length === 6 && args[0] === 'bind');
  const [before, after, host, archive] = await Promise.all(args.slice(1, 5).map(async filename => JSON.parse(await readFile(filename, 'utf8'))));
  const result = bindChinaCutoverEvidence({before, after, host, archive});
  await writeFile(args[5], JSON.stringify(result) + '\n', {mode: 0o600, flag: 'wx'});
  console.log(JSON.stringify(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error => {
    const safe = new Set(['native state changed during host observation', 'native publication must be the known settled predecessor',
      'incomplete native protection', 'incomplete native snapshot binding', 'archive proof does not bind the actual predecessor',
      'incomplete host bindings', 'invalid host mount binding', 'expected active China mount changed',
      'actual predecessor lacks a retained, verified image']);
    console.error(safe.has(error.message) ? error.message : 'bounded China evidence capture failed');
    process.exitCode = 1;
  });
}
