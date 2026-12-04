// Separate post-CODE103 inventory. Historical CODE102 observation remains frozen.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {performance} from 'node:perf_hooks';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const KOREA_POSTACCEPT_CAPACITY_OBSERVE = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938',
  workflow: '.github/workflows/catalog-next-korea-postaccept-capacity-observe.yml',
  marker: '.github/market-runs/catalog-next-korea-postaccept-capacity-observe.json',
  operation: 'observe-korea-postaccept-capacity-v1', report: 'catalog-next-korea-postaccept-capacity-observe.json',
  runtime: 'a2305966a5144be2aa3410a3826520bc63b785d4',
  currentImage: 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540',
  retainedRuntime: 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  retainedImage: 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  calculationVersion: '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
  inventory: 'scripts/regcloud-resource-inventory-20261126.py',
  inventorySha256: 'b2c091ace26e5109e0d8271d506b33b1d9a4b13872089b2db6a716e3a4128b1d',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  markerVerifier: 'scripts/lib/readonly-marker-invocation.mjs',
  markerVerifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  outputBytes: 2 * 1024 * 1024, reportBytes: 256 * 1024, hostTimeoutMs: 270000, totalTimeoutMs: 300000,
});
const P = KOREA_POSTACCEPT_CAPACITY_OBSERVE, SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/;
const need = (value, code) => { if (!value) throw Error('korea_postaccept_capacity_observe_' + code); };
const hash = value => createHash('sha256').update(value).digest('hex');
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const CODES = new Set(['arguments', 'invocation', 'source', 'credentials', 'transport', 'response', 'report',
  'runtime', 'retained_runtime', 'freshness', 'read_only', 'metrics', 'deadline', 'report_write']);
export function koreaPostacceptCapacityObserveSafeError(error) {
  if (!error || typeof error !== 'object' || types.isProxy(error)) return 'operation_failed';
  const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
  if (typeof message !== 'string') return 'operation_failed';
  const code = message.startsWith('korea_postaccept_capacity_observe_') ? message.slice('korea_postaccept_capacity_observe_'.length) : '';
  return CODES.has(code) ? code : 'operation_failed';
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, maxBuffer: 256 * 1024,
      env: {PATH: '/usr/bin:/bin'}}); }
  catch { throw Error('korea_postaccept_capacity_observe_source'); }
};
function pinnedFile(root, git, file, expected) {
  const entry = git(['ls-tree', '-z', 'HEAD', '--', file]);
  need(entry.startsWith('100644 blob ') && entry.endsWith('\t' + file + '\0') && entry.split('\0').length === 2, 'source');
  const fd = fs.openSync(path.join(root, file), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd); need(before.isFile() && before.size > 0 && before.size <= 64 * 1024, 'source');
    const bytes = Buffer.alloc(before.size + 1), length = fs.readSync(fd, bytes, 0, bytes.length, 0), after = fs.fstatSync(fd);
    need(length === before.size && before.dev === after.dev && before.ino === after.ino && before.size === after.size
      && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs, 'source');
    const content = bytes.subarray(0, length);
    need(hash(content) === expected && Buffer.from(git(['show', 'HEAD:' + file])).equals(content), 'source');
    return content;
  } finally { fs.closeSync(fd); }
}

/** A marker can authorize only this fixed read-only snapshot. It cannot choose
 * a host, executable, expected runtime, cleanup target or alternate source. */
export function verifyKoreaPostacceptCapacityObserveInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_REPOSITORY === P.repository
    && environment.GITHUB_REPOSITORY_ID === P.repositoryId && environment.GITHUB_REF === 'refs/heads/main'
    && environment.GITHUB_WORKFLOW_REF === P.repository + '/' + P.workflow + '@refs/heads/main'
    && environment.GITHUB_JOB === 'observe' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_RUN_ATTEMPT === '1' && /^[1-9]\d{0,19}$/.test(environment.GITHUB_RUN_ID ?? '')
    && SHA.test(environment.GITHUB_SHA ?? ''), 'invocation');
  const git = gitAt(root);
  need(git(['rev-parse', '--verify', 'HEAD']).trim() === environment.GITHUB_SHA
    && git(['status', '--porcelain', '--untracked-files=no']).trim() === '', 'source');
  pinnedFile(root, git, P.markerVerifier, P.markerVerifierSha256);
  let invocation;
  try { invocation = verifyReadonlyInvocation({root, env: environment, markerPath: P.marker, operation: P.operation}); }
  catch { throw Error('korea_postaccept_capacity_observe_invocation'); }
  need(invocation.event === 'push' && invocation.sourceSha === environment.GITHUB_SHA
    && invocation.markerPath === P.marker && SHA.test(invocation.approvedSourceSha ?? ''), 'invocation');
  const inventory = pinnedFile(root, git, P.inventory, P.inventorySha256);
  const knownHosts = pinnedFile(root, git, P.knownHosts, P.knownHostsSha256);
  return {invocation: {...invocation, runId: environment.GITHUB_RUN_ID, attempt: '1'}, inventory, knownHosts};
}

/** The unchanged inventory runs from stdin and only its bounded stdout returns.
 * The child receives no inherited credentials/environment, forwarding or host-key fallback. */
export function readKoreaPostacceptCapacityObserveHost({inventory, knownHosts, environment = process.env,
  execute = execFileSync, timeoutMs = P.hostTimeoutMs} = {}) {
  need(Buffer.isBuffer(inventory) && hash(inventory) === P.inventorySha256
    && Buffer.isBuffer(knownHosts) && hash(knownHosts) === P.knownHostsSha256, 'source');
  need(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= P.hostTimeoutMs, 'deadline');
  const secret = environment.SSH_PRIVATE_KEY;
  need(typeof secret === 'string' && secret.length > 0 && secret.length <= 16384 && !secret.includes('\0'), 'credentials');
  const directory = fs.mkdtempSync(path.join(environment.RUNNER_TEMP || os.tmpdir(), 'korea-postaccept-capacity-observe-'));
  try {
    const key = path.join(directory, 'key'), hosts = path.join(directory, 'known-hosts');
    fs.writeFileSync(key, secret + '\n', {flag: 'wx', mode: 0o600});
    fs.writeFileSync(hosts, knownHosts, {flag: 'wx', mode: 0o600});
    const args = ['-F', '/dev/null', '-T', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
      '-o', 'ForwardAgent=no', '-o', 'ClearAllForwardings=yes', '-o', 'StrictHostKeyChecking=yes',
      '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UserKnownHostsFile=' + hosts, '-o', 'UpdateHostKeys=no',
      '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3',
      'root@151.248.113.177', '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -'];
    let bytes;
    try { bytes = execute('/usr/bin/ssh', args, {input: inventory, stdio: ['pipe', 'pipe', 'pipe'],
      timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: P.outputBytes,
      env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}}); }
    catch { throw Error('korea_postaccept_capacity_observe_transport'); }
    need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
    return bytes;
  } finally { fs.rmSync(directory, {recursive: true, force: true}); }
}
function metrics(value, keys) {
  need(record(value), 'metrics');
  return Object.fromEntries(keys.map(key => {
    need(integer(value[key]), 'metrics'); return [key, value[key]];
  }));
}
const list = (value, maximum) => { need(Array.isArray(value) && value.length <= maximum, 'metrics'); return value; };
const identity = value => { need(typeof value === 'string' && HASH.test(value), 'metrics'); return value; };
const runtime = value => { need(value === null || typeof value === 'string' && SHA.test(value), 'metrics'); return value; };
const image = value => { need(typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value), 'metrics'); return value; };
const bool = value => { need(typeof value === 'boolean', 'metrics'); return value; };
const attempt = value => { need(typeof value === 'string' && /^[a-f0-9]{16}$/.test(value), 'metrics'); return value; };
const unique = values => { need(new Set(values).size === values.length, 'metrics'); return values; };
const identities = value => unique(list(value, 128).map(identity));
const port = value => { need(integer(value) && value > 0 && value <= 65535, 'metrics'); return value; };
const ports = value => unique(list(value, 128).map(port));
const nullable = (value, check) => value === null ? null : check(value);
const generation = value => {
  need(typeof value === 'string' && /^gen_china_[0-9]{1,20}_[0-9]{1,20}$/.test(value), 'metrics'); return value;
};
const ROOTS = Object.freeze({releases: '/opt/avtocena/releases', docker: '/var/lib/docker',
  containerd: '/var/lib/containerd', logs: '/var/log', temporary: '/tmp'});
const PROOFS = Object.freeze(['PLAN.json', 'ACCEPTED.json', 'ROLLED_BACK.json', 'RETIRED.json', 'FAILED_CODE_CLEANUP.json']);

function mount(value) {
  need(record(value) && ['bind', 'volume', 'tmpfs', 'other'].includes(value.type), 'metrics');
  const result = {type: value.type, readOnly: bool(value.readOnly), sourceSha256: identity(value.sourceSha256),
    destinationSha256: identity(value.destinationSha256), metrics: bool(value.metrics)};
  if (Object.hasOwn(value, 'release')) {
    const release = value.release;
    need(record(release) && SHA.test(release.runtimeSha ?? '')
      && ['china-next', 'china-private', 'aj-private', 'aj-resources', 'other'].includes(release.category), 'metrics');
    result.release = {runtimeSha: release.runtimeSha, category: release.category, pathSha256: identity(release.pathSha256)};
    need(result.release.pathSha256 === result.sourceSha256, 'metrics');
    if (Object.hasOwn(release, 'attemptHash')) {
      need(release.category === 'china-next', 'metrics'); result.release.attemptHash = attempt(release.attemptHash);
    }
  }
  return result;
}
function container(value) {
  need(record(value), 'metrics');
  const ownPorts = ports(value.ports), referencedPorts = ports(value.nginxReferencedPorts);
  need(referencedPorts.every(number => ownPorts.includes(number)) && record(value.establishedConnectionsToPort), 'metrics');
  const connections = Object.fromEntries(ownPorts.map(number => {
    need(integer(value.establishedConnectionsToPort[String(number)]), 'metrics');
    return [String(number), value.establishedConnectionsToPort[String(number)]];
  }));
  const serviceDefinitionReferences = list(value.serviceDefinitionReferences, 512).map(row => {
    need(record(row) && integer(row.identityReferences) && row.identityReferences >= 1 && row.identityReferences <= 2, 'metrics');
    return {configurationPathSha256: identity(row.configurationPathSha256), contentSha256: identity(row.contentSha256),
      identityReferences: row.identityReferences};
  });
  return {id: identity(value.id), runtimeSha: runtime(value.runtimeSha), imageId: image(value.imageId),
    configurationSha256: identity(value.configurationSha256), running: bool(value.running), oomKilled: bool(value.oomKilled),
    ...metrics(value, ['restartCount', 'writableBytes', 'rootfsBytes', 'volumesFromCount']),
    ports: ownPorts, nginxReferencedPorts: referencedPorts, establishedConnectionsToPort: connections,
    mounts: list(value.mounts, 128).map(mount), dependentContainerIds: identities(value.dependentContainerIds),
    serviceDefinitionReferences, nonDefaultNamespace: bool(value.nonDefaultNamespace), privileged: bool(value.privileged)};
}
function proof(value, name) {
  need(record(value) && typeof value.validJson === 'boolean', 'metrics');
  if (!value.validJson) return {validJson: false};
  need(integer(value.bytes) && value.bytes > 0 && value.bytes <= 256 * 1024, 'metrics');
  const result = {validJson: true, sha256: identity(value.sha256), bytes: value.bytes};
  const fields = {generationId: generation, runtimeSha: runtime, release: runtime, generationManifestSha256: identity,
    retainedRuntimeSha: runtime, retainedContainerId: identity, retainedImageId: image, imageId: image};
  for (const [key, check] of Object.entries(fields))
    if (Object.hasOwn(value, key)) result[key] = nullable(value[key], check);
  if (name === 'PLAN.json') {
    need(record(value.previous), 'metrics');
    result.previous = Object.fromEntries(['current', 'rollback'].map(kind => {
      const row = value.previous[kind]; need(record(row), 'metrics');
      return [kind, {runtimeSha: runtime(row.runtimeSha), generationId: nullable(row.generationId, generation),
        imageId: nullable(row.imageId, image)}];
    }));
  }
  return result;
}
function history(value) {
  need(record(value) && SHA.test(value.runtimeSha ?? '') && record(value.proofs), 'metrics');
  need(Object.keys(value.proofs).every(name => PROOFS.includes(name)), 'metrics');
  return {runtimeSha: value.runtimeSha, attemptHash: attempt(value.attemptHash),
    proofs: Object.fromEntries(PROOFS.filter(name => Object.hasOwn(value.proofs, name)).map(name => [name, proof(value.proofs[name], name)])),
    mountedBy: identities(value.mountedBy)};
}
function imageSummary(value) {
  need(record(value), 'metrics');
  return {id: image(value.id), runtimeSha: runtime(value.runtimeSha), ownedApplication: bool(value.ownedApplication),
    ...metrics(value, ['sizeBytes', 'tagCount', 'digestCount']), tagsSha256: identity(value.tagsSha256),
    digestsSha256: identity(value.digestsSha256), referencedBy: identities(value.referencedBy)};
}
function dockerStorage(value) {
  const count = input => {
    need(integer(input) || typeof input === 'string' && /^(?:0|[1-9][0-9]{0,15})$/.test(input), 'metrics');
    const result = Number(input); need(integer(result), 'metrics'); return result;
  };
  // Docker's display units are preserved, not converted into exclusive or
  // safely reclaimable bytes. Neither the strings nor their percentages are a deletion proof.
  const quantity = (input, reclaimable = false) => {
    need(typeof input === 'string' && input.length <= 80 && (input === 'N/A'
      || new RegExp('^[0-9]+(?:\\.[0-9]+)? ?(?:B|kB|KB|MB|GB|TB|PB|EB|KiB|MiB|GiB|TiB|PiB|EiB)'
        + (reclaimable ? '(?: \\((?:100|[0-9]{1,2})(?:\\.[0-9]+)?%\\))?' : '') + '$').test(input)), 'metrics');
    return input;
  };
  const result = list(value, 4).map(row => {
    need(record(row) && ['Images', 'Containers', 'Local Volumes', 'Build Cache'].includes(row.Type), 'metrics');
    const totalCount = count(row.TotalCount), active = count(row.Active); need(active <= totalCount, 'metrics');
    return {type: row.Type, totalCount, active, sizeDisplay: quantity(row.Size),
      dockerReportedReclaimableDisplay: quantity(row.Reclaimable, true)};
  });
  unique(result.map(row => row.type)); return result;
}

/** Project only the fixed capacity evidence. Names, raw paths, tags, nonce,
 * process data and arbitrary fields do not leave this boundary. Empty observed
 * references are not evidence of accepted/rollback/pin or ancestor-mount safety. */
export function projectKoreaPostacceptCapacityObserve(bytes, {now = Date.now} = {}) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw Error('korea_postaccept_capacity_observe_response'); }
  need(record(value) && value.kind === 'regcloud-resource-inventory-20261126-v1' && value.status === 'observed', 'report');
  need(value.mutations === 0 && value.providerRequests === 0 && value.runtimeLockHeld === true
    && value.healthAndContainersUnchanged === true && Array.isArray(value.containerStabilityDifferences)
    && value.containerStabilityDifferences.length === 0, 'read_only');
  const nowMs = now();
  need(Number.isFinite(nowMs) && instant(value.measuredAtUtc) && nowMs - Date.parse(value.measuredAtUtc) >= -60000
    && nowMs - Date.parse(value.measuredAtUtc) < 15 * 60000, 'freshness');
  need(value.health?.ok === true && value.health.status === 200 && value.health.releaseSha === P.runtime
    && value.health.calculationVersion === P.calculationVersion, 'runtime');
  const servingPort = port(value.health.port), servingContainerId = identity(value.servingContainerId);
  const containers = list(value.containers, 128).map(container); need(containers.length > 0, 'metrics');
  const containerIds = new Set(unique(containers.map(row => row.id)));
  const serving = containers.filter(row => row.running && row.ports.includes(servingPort));
  need(serving.length === 1 && serving[0].id === servingContainerId && serving[0].runtimeSha === P.runtime
    && serving[0].imageId === P.currentImage && serving[0].nginxReferencedPorts.includes(servingPort), 'runtime');
  need(record(value.nginx), 'metrics');
  const nginx = {configurationSha256: identity(value.nginx.configurationSha256), localPorts: ports(value.nginx.localPorts)};
  need(nginx.localPorts.includes(servingPort), 'runtime');
  const diskBefore = metrics(value.diskBefore, ['totalBytes', 'availableBytes', 'freeBytes']);
  const diskAfter = metrics(value.diskAfter, ['totalBytes', 'availableBytes', 'freeBytes']);
  for (const row of [diskBefore, diskAfter]) need(row.totalBytes > 0 && row.availableBytes <= row.freeBytes
    && row.freeBytes <= row.totalBytes, 'metrics');
  need(record(value.storageBytes), 'metrics');
  const storageBytes = Object.fromEntries(Object.entries(ROOTS).map(([key, source]) => {
    need(integer(value.storageBytes[source]), 'metrics'); return [key, value.storageBytes[source]];
  }));
  const releaseBytes = list(value.releaseBytes, 4096).map(row => {
    need(record(row) && SHA.test(row.runtimeSha ?? ''), 'metrics');
    return {runtimeSha: row.runtimeSha, ...metrics(row, ['allocatedBytes'])};
  });
  unique(releaseBytes.map(row => row.runtimeSha));
  const images = list(value.images, 128).map(imageSummary), imageIds = new Set(unique(images.map(row => row.id)));
  need(images.some(row => row.id === P.currentImage && row.runtimeSha === P.runtime && row.ownedApplication), 'runtime');
  need(images.some(row => row.id === P.retainedImage && row.runtimeSha === P.retainedRuntime && row.ownedApplication), 'retained_runtime');
  const localHistory = list(value.localHistory, 256).map(history);
  unique(localHistory.map(row => row.runtimeSha + ':' + row.attemptHash));
  for (const row of containers) need(imageIds.has(row.imageId)
    && row.dependentContainerIds.every(id => id !== row.id && containerIds.has(id)), 'metrics');
  for (const row of images) {
    const actual = containers.filter(container => container.imageId === row.id).map(container => container.id).sort();
    need(JSON.stringify([...row.referencedBy].sort()) === JSON.stringify(actual), 'metrics');
  }
  for (const row of localHistory) need(row.mountedBy.every(id => containerIds.has(id)), 'metrics');
  return {measuredAtUtc: value.measuredAtUtc, runtimeSha: P.runtime, calculationVersion: P.calculationVersion,
    runtimeLockHeld: true, healthAndContainersUnchanged: true, mutations: 0, providerRequests: 0,
    health: {ok: true, status: 200, releaseSha: P.runtime, calculationVersion: P.calculationVersion, port: servingPort},
    servingContainerId, currentImageId: P.currentImage,
    retainedImage: {runtimeSha: P.retainedRuntime, imageId: P.retainedImage, observed: true},
    nginx, diskBefore, diskAfter, storageBytes, releaseBytes, containers, images, localHistory,
    dockerStorage: dockerStorage(value.dockerStorage), inventorySha256: hash(bytes), inventorySourceSha256: P.inventorySha256};
}

export async function runKoreaPostacceptCapacityObserve({root = ROOT, environment = process.env, now = Date.now,
  monotonic = () => performance.now(), verify = verifyKoreaPostacceptCapacityObserveInvocation, readHost = readKoreaPostacceptCapacityObserveHost,
  writeReport = bytes => fs.writeFileSync(path.join(root, P.report), bytes, {flag: 'wx', mode: 0o600})} = {}) {
  const deadline = monotonic() + P.totalTimeoutMs;
  const remaining = () => { const left = Math.floor(deadline - monotonic()); need(left > 0, 'deadline'); return left; };
  const report = {version: 1, kind: 'avtocena-korea-postaccept-capacity-observation-v1', status: 'failed', readOnly: true,
    mutations: 0, providerRequests: 0, expectedRuntimeSha: P.runtime, expectedImageId: P.currentImage,
    expectedRetainedRuntimeSha: P.retainedRuntime, expectedRetainedImageId: P.retainedImage,
    scope: {singleSnapshot: true, diskFilesystem: 'root', historicalCoverage: false, releaseBytesScope: 'whole_runtime_directory',
      perAttemptBytesObserved: false, imageSizesAreExclusive: false, imageStateUnchangedVerified: false,
      referenceListsAreProtectionProof: false, dockerReportedReclaimableAuthorizesDeletion: false,
      privatePublicationAuthorityRead: false, capacityAdmissionPerformed: false, cleanupPerformed: false}, observation: null};
  try {
    const checked = await verify({root, environment}); report.invocation = checked.invocation;
    const bytes = await readHost({...checked, environment, timeoutMs: Math.min(P.hostTimeoutMs, remaining())});
    remaining(); report.observation = projectKoreaPostacceptCapacityObserve(bytes, {now}); report.status = 'observed';
  } catch (error) { report.errorCode = koreaPostacceptCapacityObserveSafeError(error); }
  report.finishedAt = new Date(now()).toISOString();
  const bytes = Buffer.from(JSON.stringify(report) + '\n'); need(bytes.length <= P.reportBytes, 'report');
  try { await writeReport(bytes); } catch { throw Error('korea_postaccept_capacity_observe_report_write'); }
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify', '--observe'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify') {
      const checked = verifyKoreaPostacceptCapacityObserveInvocation();
      process.stdout.write(JSON.stringify({verified: true, invocation: checked.invocation,
        expectedRuntimeSha: P.runtime, expectedImageId: P.currentImage,
        expectedRetainedRuntimeSha: P.retainedRuntime, expectedRetainedImageId: P.retainedImage, inventorySourceSha256: P.inventorySha256, readOnly: true}) + '\n');
    } else {
      const report = await runKoreaPostacceptCapacityObserve(); process.stdout.write(JSON.stringify(report) + '\n');
      if (report.status !== 'observed') process.exitCode = 1;
    }
  } catch (error) { process.stderr.write(koreaPostacceptCapacityObserveSafeError(error) + '\n'); process.exitCode = 1; }
}
