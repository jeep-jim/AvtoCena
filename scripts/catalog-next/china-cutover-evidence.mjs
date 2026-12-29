import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {readChinaLivePublicationPair} from './china-live-publication-pair.mjs';

const historical = Object.freeze({
  activeId: 'gen_china_51984003330_1',
  previousId: 'gen_china_51953799444_1',
  previousManifest: '4a6d0167307d201e0db709f8e089617fa907eb458a6e4e9cfb49fae042b0117f',
  previousReceipt: '78916e881eeeb6008e0497bbdb47389e658ddbef359f6b13ec302b526ba5c5ff',
  previousRows: 226773,
});

export const CHINA_CUTOVER_52121925920 = Object.freeze({
  activeId: 'gen_china_52121925920_1',
  activeManifest: '0d269df09fa1062307b2240acc727e24a3b8fbee50a76c78b42ace15666cd514',
  activeRelease: '61c95691298392332cf16987bd7a3d09f3595689',
  previousId: 'gen_china_51984003330_1',
  previousManifest: '0a0df9c6bc1b1393e70dedf316b3912314a640cd134e7ad799593ae5df5178df',
  previousReceipt: '004d117a828fc1378f8993cc86087085d8b5957ed4d7c02101cf132c28c63d43',
  previousDescriptor: 'd03d54d2bbff5899c7e70092637e3381d802678b82af5e1dddd7fb2809ac11e3',
  previousOwner: Object.freeze({runId: '51984003330', attempt: '1', revision: 'f0c7478bd723e8113d0e62d88548ae1ea7e26862'}),
  previousRuntime: 'c867fbba0115baa8b4013ad40999cc782713e62e',
  previousObservedAt: '2026-12-26T18:05:42.531Z',
  previousRows: 218986,
});
export const CHINA_CUTOVER_52333824895 = Object.freeze({
  activeId: 'gen_china_52333824895_1',
  activeManifest: '22ab67a3d39f35daeb6f5b55c627d1841b3a54d14f3c6860ca94b3e418f42c84',
  activeRelease: 'd082325924a10f159f6aae3a3c0c58ef813e5d6c',
  activeImage: 'sha256:cb0e03086a51b9b571b10a0777345cca0f13aff1337f505ab323dcec22d58946',
  activeReceipt: 'd5b43b3f03d3ae6848b54a28d74b07564bd82954890c4ea7242fce0471bcdc6b',
  activeDescriptor: '2deabdc90ef3dff50b84f6f261d96b50fcc986e5d3d683e38e7ed587c95c8bba',
  activeRuntime: 'c867fbba0115baa8b4013ad40999cc782713e62e',
  activeCursor: 14221047,
  activeObservedAt: '2026-12-28T17:02:09.647Z',
  activeRows: 218533,
  activeOwner: Object.freeze({runId: '52333824895', attempt: '1', revision: 'c424fd51a5449e5f24e488e206cf945b3b812bd0'}),
  previousId: 'gen_china_52121925920_1',
  previousManifest: '0d269df09fa1062307b2240acc727e24a3b8fbee50a76c78b42ace15666cd514',
  previousReceipt: 'a976e2814fe6d680bae03d89752f0ea41c06231518e812c53f26f95752788997',
  previousDescriptor: 'df830f9e82877407c693b82703fcc64c0c217920b917212182bf9a1ec461057d',
  previousRuntime: 'c867fbba0115baa8b4013ad40999cc782713e62e',
  previousCursor: 14199836,
  previousObservedAt: '2026-12-27T14:58:15.317Z',
  previousRows: 217871,
  previousOwner: Object.freeze({runId: '52121925920', attempt: '1', revision: 'c1f08b4c471dd5590d7fc2718934db6140c92023'}),
});
export const CHINA_CUTOVER_52474414565 = Object.freeze({
  activeId: 'gen_china_52474414565_1',
  activeManifest: 'ffc505022ca3b888dbc2d08da28dcc70baed1099bd87c0b319dc235a3485a5f3',
  activeRelease: 'd082325924a10f159f6aae3a3c0c58ef813e5d6c',
  activeImage: 'sha256:cb0e03086a51b9b571b10a0777345cca0f13aff1337f505ab323dcec22d58946',
  activeReceipt: 'd93c7b8ecf16b24a4910523096a073ecc32838809789acdd2b71b8459fc0654c',
  activeDescriptor: '51247bb7949f52a8b3d52b464a37f8d999fed1014573483c86f81dea7078cde5',
  activeRuntime: 'c867fbba0115baa8b4013ad40999cc782713e62e',
  activeCursor: 14230938,
  activeObservedAt: '2026-12-29T08:10:34.119Z',
  activeRows: 222075,
  activeOwner: Object.freeze({runId: '52474414565', attempt: '1', revision: 'f5f2ad8496c823103fc5b7ff964122e119fae9f3'}),
  previousId: CHINA_CUTOVER_52333824895.activeId,
  previousManifest: CHINA_CUTOVER_52333824895.activeManifest,
  previousReceipt: CHINA_CUTOVER_52333824895.activeReceipt,
  previousDescriptor: CHINA_CUTOVER_52333824895.activeDescriptor,
  previousRuntime: CHINA_CUTOVER_52333824895.activeRuntime,
  previousCursor: CHINA_CUTOVER_52333824895.activeCursor,
  previousObservedAt: CHINA_CUTOVER_52333824895.activeObservedAt,
  previousRows: CHINA_CUTOVER_52333824895.activeRows,
  previousOwner: CHINA_CUTOVER_52333824895.activeOwner,
  previousArchiveKind: 'china-active-storage-verification-v1',
});
const profiles = Object.freeze({historical, 52121925920: CHINA_CUTOVER_52121925920,
  52333824895: CHINA_CUTOVER_52333824895, 52474414565: CHINA_CUTOVER_52474414565});
const nativeId = 'gen_china_51359439114_1';
const idOk = x => /^gen_china_[0-9]+_[0-9]+$/.test(x);
const hashOk = x => /^[0-9a-f]{64}$/.test(x);
const imageOk = x => /^sha256:[0-9a-f]{64}$/.test(x);
const releaseOk = x => /^[0-9a-f]{40}$/.test(x);

function archiveMatches(archive, {kind, id, manifest, receipt, rows, observedAt}) {
  return archive?.kind === kind && archive.completed === true
    && archive.generationId === id && archive.filesVerified === 8 && archive.sqliteVerified === 2
    && archive.rows === rows && archive.storageWrites === 0
    && (!observedAt || archive.sourceObservedAt === observedAt)
    && archive.manifestSha256 === manifest && archive.receiptSha256 === receipt
    && (kind !== 'china-active-storage-verification-v1'
      || archive.cutoverAuthorized === false && archive.deletionPermitted === false);
}

function publicationReference(profile, role) {
  return {
    generationId: profile[role + 'Id'], generationManifestSha256: profile[role + 'Manifest'],
    receiptSha256: profile[role + 'Receipt'], sourceDescriptorSha256: profile[role + 'Descriptor'],
    runtimeSha: profile[role + 'Runtime'], sourceObservedAt: profile[role + 'ObservedAt'],
    sourceCursor: profile[role + 'Cursor'], owner: profile[role + 'Owner'], rows: profile[role + 'Rows'],
  };
}

export function verifyChina52474414565Inputs({publication, report, previousArchive}) {
  const p = CHINA_CUTOVER_52474414565;
  const {status, ...record} = publication ?? {};
  const checked = readChinaLivePublicationPair('CHINA_PUBLICATION_PAIR ' + JSON.stringify(record),
    {generationId: p.activeId, manifest: p.activeManifest});
  assert.ok(status === 'observed' && checked.status === 'observed'
    && checked.webReleaseSha === p.activeRelease && checked.webImageId === p.activeImage
    && isDeepStrictEqual(checked.active, publicationReference(p, 'active'))
    && isDeepStrictEqual(checked.rollback, publicationReference(p, 'previous')), 'China publication evidence does not match the pinned pair');
  assert.ok(report?.market === 'china' && report.generationId === p.activeId && report.rows === p.activeRows
    && report.sourceObservedAt === p.activeObservedAt && report.published === true && report.completed === true,
  'China publication did not confirm the accepted generation');
  assert.ok(archiveMatches(previousArchive, {kind: p.previousArchiveKind, id: p.previousId,
    manifest: p.previousManifest, receipt: p.previousReceipt, rows: p.previousRows, observedAt: p.previousObservedAt}),
  'archive proof does not bind the actual predecessor');
}

export function bindChinaCutoverEvidence({before, after, host, archive}, run = 'historical') {
  assert.ok(Object.hasOwn(profiles, run));
  const {activeId, activeManifest, activeRelease, activeImage, previousId, previousManifest,
    previousReceipt, previousRows, previousObservedAt, previousArchiveKind = 'china-rollback-storage-verification-v1'} = profiles[run];
  assert.deepEqual(after, before, 'native state changed during host observation');
  assert.ok(before.inspection === 'resolved' && before.intentStatus === 'aborted'
    && before.leaseStatus === 'released' && before.pending === false
    && before.current === nativeId, 'native publication must be the known settled predecessor');
  assert.ok(Array.isArray(before.protected) && before.protected.includes(nativeId)
    && before.protected.every(idOk), 'incomplete native protection');
  assert.ok(before.binding && ['accepted', 'intent', 'lease'].every(key => hashOk(before.binding[key])),
    'incomplete native snapshot binding');
  assert.ok(archiveMatches(archive, {kind: previousArchiveKind, id: previousId, manifest: previousManifest,
    receipt: previousReceipt, rows: previousRows, observedAt: previousObservedAt}),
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
    && active[0].running && active[0].imagePresent
    && (!activeManifest || active[0].manifestSha256 === activeManifest)
    && (!activeRelease || active[0].webReleaseSha === activeRelease)
    && (!activeImage || active[0].imageId === activeImage), 'expected active China mount changed');
  const previous = host.references.filter(ref => !ref.active && ref.generationId === previousId);
  assert.ok(previous.length > 0 && previous.every(ref => ref.manifestSha256 === previousManifest)
    && previous.some(ref => ref.imagePresent && (!activeManifest || ref.storageLayout === 'verified')
      && (!activeImage || ref.imageId === activeImage && ref.webReleaseSha === activeRelease)),
    'actual predecessor lacks a retained, verified image');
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

export async function captureChinaNativeSnapshot() {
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
    await writeFile(args[1], JSON.stringify(await captureChinaNativeSnapshot()), {mode: 0o600, flag: 'wx'});
    return;
  }
  if (args.length === 4 && args[0] === 'verify-52474414565') {
    const [publication, report, previousArchive] = await Promise.all(args.slice(1).map(async filename =>
      JSON.parse(await readFile(filename, 'utf8'))));
    verifyChina52474414565Inputs({publication, report, previousArchive});
    return;
  }
  assert.ok(args.length === 6 && ['bind', 'bind-52121925920', 'bind-52333824895', 'bind-52474414565'].includes(args[0]));
  const [before, after, host, archive] = await Promise.all(args.slice(1, 5).map(async filename => JSON.parse(await readFile(filename, 'utf8'))));
  const result = bindChinaCutoverEvidence({before, after, host, archive},
    args[0] === 'bind' ? 'historical' : args[0].slice(5));
  await writeFile(args[5], JSON.stringify(result) + '\n', {mode: 0o600, flag: 'wx'});
  console.log(JSON.stringify(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error => {
    const safe = new Set(['native state changed during host observation', 'native publication must be the known settled predecessor',
      'incomplete native protection', 'incomplete native snapshot binding', 'archive proof does not bind the actual predecessor',
      'incomplete host bindings', 'invalid host mount binding', 'expected active China mount changed',
      'actual predecessor lacks a retained, verified image', 'China publication evidence does not match the pinned pair',
      'China publication did not confirm the accepted generation']);
    console.error(safe.has(error.message) ? error.message : 'bounded China evidence capture failed');
    process.exitCode = 1;
  });
}
