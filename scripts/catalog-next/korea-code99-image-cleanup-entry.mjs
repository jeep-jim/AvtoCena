import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync, spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createChinaState, createChinaStateStorage, inspectChinaPublicationState} from './china-state.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const KOREA_CODE99_IMAGE_CLEANUP = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938',
  workflow: '.github/workflows/catalog-next-korea-code99-image-cleanup.yml',
  marker: '.github/market-runs/catalog-next-korea-code99-image-cleanup.json',
  operation: 'remove-reviewed-korea-code99-image-v1',
  report: 'catalog-next-korea-code99-image-cleanup-report.json',
  python: 'scripts/catalog-next/korea-code99-image-cleanup.py', pythonSha256: '87ded4a1cec0422d4ace657a3ee55fc09d246c8be0f07c1b55c9a2df1ee7d0f3',
  host: 'scripts/catalog-next/release-host.py', hostSha256: '6b7deffcbf3fe86faa039d8e235e9a3c5595ea7585beb777322e47d28252a36d',
  policy: 'scripts/regcloud-release-retention.py', policySha256: 'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366',
  state: 'scripts/catalog-next/china-state.mjs', stateSha256: 'fde7c47ab4878c042332336aeb760b4e7456c3dac95495d4fc16b2b48657fa4c',
  markerVerifier: 'scripts/lib/readonly-marker-invocation.mjs', markerVerifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts', knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  planSha256: '4bd914db1c1be0113c8294032ba6850c413ebd42b075957b8096f995be088fd1',
  inventoryReportSha256: 'a58cc46e9f2a75228e6b6a00dd74af5239f27864056a121a9122df6c911d5507',
  current: 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64', rollback: '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622',
  currentImage: 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  rollbackImage: 'sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227',
  currentReceiptSha256: 'd1e993118272be18b1123d6a71565857c5e8298c1c2eadce76b4035559ba3337',
  rollbackReceiptSha256: '96cd7c2ef842e554dd635d19cbe689dd76942a887f28885825fc5a68c3d6d15a',
  generation: 'gen_china_46910850542_1', manifest: '74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6',
  latestRuntime: 'a2305966a5144be2aa3410a3826520bc63b785d4',
  latestImage: 'sha256:45064a9f89712c4ba4145f4c28deba4bb5261a458d376dea957b6e3dee35d872',
  latestRollbackSha256: '8ea957ca0f577e787dffae92b16580b9eb65842c072b1066acd98c7e58962d95',
  leaseMs: 15 * 60000, operationMs: 8 * 60000, sessionMs: 270000, messageMs: 90000,
  messageBytes: 2 * 1024 * 1024, replyBytes: 65536, outputBytes: 2 * 1024 * 1024,
});
export const KOREA_CODE99_IMAGE_TARGET = Object.freeze({
  id: 'sha256:68bd5875f534e308be8aec4f8256372660d5d956a7e2a4f4fd2fd1e3b35571b7',
  runtimeSha: 'a2305966a5144be2aa3410a3826520bc63b785d4', sizeBytes: 259077346,
  tagCount: 1, digestCount: 1, tagsSha256: 'b13173776c9829687e8eff26b81db4c0eccf3a7215ab32d8aec6a7d3d31daa34',
  digestsSha256: '2addb84f42008d746b817349be52df64040c647c033a28a8891d061ef5bc9f06',
  attemptHash: 'b9fefd1c5e1e88f9',
  proofSha256: Object.freeze({'PLAN.json': '6893a16d432f3d317982a8005e805e77178d24b327694a1a8f89a1cf5d4001be',
    'ROLLED_BACK.json': 'b78afeb05b5f3e7c62037e3fd706e2d9ebf3e1af1606854fa7827e0f98f7242e',
    'FAILED_CODE_CLEANUP.json': 'b8fb1f7665508441795867c5fc0b4019466c0c2d59fc360243f1181fe71f32c2'}),
  retainedRuntimeSha: 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  retainedImageId: 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
});
const P = KOREA_CODE99_IMAGE_CLEANUP, TARGET = KOREA_CODE99_IMAGE_TARGET;
const PREFIX = 'korea_code99_image_cleanup_', SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/, ID = /^[1-9]\d{0,19}$/;
const need = (ok, code) => { if (!ok) throw Error(PREFIX + code); };
const hash = raw => createHash('sha256').update(raw).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const equal = (a, b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const same = (a, b) => a?.found === b?.found && a?.etag === b?.etag && a?.sha256 === b?.sha256;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value) && !types.isProxy(value);
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
const LOCAL_ERRORS = new Set(['arguments', 'binding', 'invocation', 'source', 'ci', 'metadata', 'plan', 'privacy',
  'state', 'state_changed', 'lease_lost', 'lease_write_scope', 'lease_read_scope', 'lease_release', 'deadline',
  'credentials', 'transport', 'transport_timeout', 'transport_output', 'transport_protocol', 'reply', 'preparation',
  'step', 'result', 'remote_exit', 'report', 'authority_unavailable', 'operation_failed']);
const HOST_ERRORS = new Set(['fixed_plan', 'target_identity', 'inventory_identity', 'reference_depth', 'reference_proof',
  'reference_proof_hash', 'reference_image', 'image_identity', 'image_owner', 'protected_image', 'image_aliases',
  'input_bound', 'input_object', 'output_bound', 'lock_identity', 'authority_changed', 'state', 'private_reference',
  'lease', 'container_count', 'container_id', 'container_pin', 'image_bound', 'image_set_changed',
  'protected_history_identity', 'protected_history_proof', 'protected_manifest', 'protected_container',
  'closed_candidate_bound', 'closed_candidate_match', 'closed_candidate_accepted', 'closed_candidate_proof',
  'closed_candidate_plan', 'closed_candidate_rollback', 'closed_candidate_cleanup', 'closed_candidate_manifest',
  'target_container_reference', 'target_bulk_present', 'target_upload_present', 'ingress_changed',
  'container_changed', 'image_changed', 'proof_changed', 'sequence', 'delete_reply', 'finish', 'source',
  'arguments', 'deadline', 'bootstrap', 'resolved_state', 'latest_rollback_proof', 'latest_rollback_hash', 'latest_rollback_binding', 'host_failed']);
export function koreaCode99CleanupSafeError(error) {
  if (!record(error)) return 'operation_failed';
  const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
  if (typeof message !== 'string') return 'operation_failed';
  if (message.startsWith(PREFIX) && LOCAL_ERRORS.has(message.slice(PREFIX.length))) return message.slice(PREFIX.length);
  if (/^china_state_/.test(message)) return 'authority_unavailable';
  return 'operation_failed';
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, maxBuffer: 2 * 1024 * 1024,
      env: {PATH: '/usr/bin:/bin'}}); }
  catch { throw Error(PREFIX + 'source'); }
};
function pinnedFile(root, git, filename, digest) {
  const entry = git(['ls-tree', '-z', 'HEAD', '--', filename]);
  need(entry.startsWith('100644 blob ') && entry.endsWith('\t' + filename + '\0') && entry.split('\0').length === 2, 'source');
  const fd = fs.openSync(path.join(root, filename), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd); need(before.isFile() && before.nlink === 1 && before.size > 0 && before.size <= 1024 * 1024, 'source');
    const bytes = Buffer.alloc(before.size + 1), length = fs.readSync(fd, bytes, 0, bytes.length, 0), after = fs.fstatSync(fd);
    need(length === before.size && ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs', 'nlink'].every(key => before[key] === after[key]), 'source');
    const content = bytes.subarray(0, length);
    need((digest === undefined || hash(content) === digest) && Buffer.from(git(['show', 'HEAD:' + filename])).equals(content), 'source');
    return content.toString('utf8');
  } finally { fs.closeSync(fd); }
}
function sources(root) {
  need(HASH.test(P.pythonSha256), 'binding');
  const git = gitAt(root), output = {};
  for (const key of ['python', 'host', 'policy', 'state', 'markerVerifier', 'knownHosts'])
    output[key] = pinnedFile(root, git, P[key], P[key + 'Sha256']);
  for (const file of [P.workflow, 'scripts/catalog-next/korea-code99-image-cleanup-entry.mjs',
    'tests/catalog-next-korea-code99-image-cleanup.test.mjs', 'tests/catalog-next-korea-code99-image-cleanup.test.py'])
    pinnedFile(root, git, file);
  return output;
}
async function githubJson(suffix, {environment, fetcher}) {
  need(typeof environment.GITHUB_TOKEN === 'string' && environment.GITHUB_TOKEN.length > 0, 'metadata');
  const response = await fetcher('https://api.github.com/repos/' + P.repository + '/' + suffix, {
    headers: {accept: 'application/vnd.github+json', authorization: 'Bearer ' + environment.GITHUB_TOKEN,
      'x-github-api-version': '2022-11-28'}, redirect: 'error', signal: AbortSignal.timeout(15000)});
  need(response.status === 200, 'metadata');
  const chunks = []; let size = 0;
  for await (const chunk of response.body ?? []) { size += chunk.byteLength; need(size <= 1024 * 1024, 'metadata'); chunks.push(Buffer.from(chunk)); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Error(PREFIX + 'metadata'); }
}
export async function verifyKoreaCode99CleanupCi(sourceSha, {environment = process.env, fetcher = globalThis.fetch} = {}) {
  need(SHA.test(sourceSha ?? ''), 'ci');
  const results = [];
  for (const workflow of ['.github/workflows/catalog-next-korea-ci.yml', '.github/workflows/verify-china-photo-code.yml']) {
    const collection = await githubJson('actions/workflows/' + path.basename(workflow)
      + '/runs?branch=main&event=push&head_sha=' + sourceSha + '&per_page=20', {environment, fetcher});
    need(collection?.total_count === 1 && collection.workflow_runs?.length === 1, 'ci');
    const run = collection.workflow_runs[0];
    need(ID.test(String(run?.id ?? '')) && run.head_sha === sourceSha && run.path === workflow
      && run.repository?.id === Number(P.repositoryId) && run.repository.full_name === P.repository
      && run.head_repository?.id === Number(P.repositoryId) && run.head_repository.full_name === P.repository
      && run.head_branch === 'main' && run.event === 'push' && run.run_attempt === 1
      && run.status === 'completed' && run.conclusion === 'success', 'ci');
    const jobs = await githubJson('actions/runs/' + run.id + '/jobs?filter=latest&per_page=100', {environment, fetcher});
    need(jobs?.total_count === 1 && jobs.jobs?.length === 1, 'ci');
    const job = jobs.jobs[0];
    need(ID.test(String(job?.id ?? '')) && String(job.run_id) === String(run.id) && job.run_attempt === 1
      && job.head_sha === sourceSha && job.name === 'verify' && job.status === 'completed' && job.conclusion === 'success'
      && Number.isFinite(Date.parse(job.started_at)) && Number.isFinite(Date.parse(job.completed_at))
      && Date.parse(job.completed_at) >= Date.parse(job.started_at), 'ci');
    results.push({workflow, runId: String(run.id), jobId: String(job.id), sourceSha, attempt: 1, conclusion: 'success'});
  }
  return results;
}
export async function verifyKoreaCode99CleanupInvocation({root = ROOT, environment = process.env, fetcher = globalThis.fetch} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_WORKFLOW_REF === P.repository + '/' + P.workflow + '@refs/heads/main'
    && environment.GITHUB_JOB === 'cleanup' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_RUN_ATTEMPT === '1' && ID.test(environment.GITHUB_RUN_ID ?? ''), 'invocation');
  const pinned = sources(root);
  const invocation = verifyReadonlyInvocation({root, env: environment, markerPath: P.marker, operation: P.operation});
  let plan;
  try { plan = JSON.parse(execFileSync('/usr/bin/python3', ['-I', '-B', '-c', pinned.python, '--verify-targets'],
    {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000, maxBuffer: 65536, env: {PATH: '/usr/bin:/bin'}})); }
  catch { throw Error(PREFIX + 'plan'); }
  need(equal(plan, {imagesPlanned: 1, planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256,
    hostSourceSha256: P.hostSha256, policySourceSha256: P.policySha256}), 'plan');
  return {...invocation, planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256,
    requiredCi: await verifyKoreaCode99CleanupCi(invocation.approvedSourceSha, {environment, fetcher})};
}
export function verifyKoreaCode99CleanupPublication(view) {
  need(inspectChinaPublicationState(view).status === 'resolved' && view.accepted.found && view.intent.found, 'state');
  const accepted = view.accepted.value, intent = view.intent.value;
  need(accepted.pending === null && accepted.current?.runtimeSha === P.current && accepted.current?.imageId === P.currentImage
    && accepted.current.generationId === P.generation && accepted.current.generationManifestSha256 === P.manifest
    && accepted.current.proof?.hostReceiptSha256 === P.currentReceiptSha256
    && accepted.rollback?.runtimeSha === P.rollback && accepted.rollback?.imageId === P.rollbackImage
    && accepted.rollback.generationId === P.generation && accepted.rollback.generationManifestSha256 === P.manifest
    && accepted.rollback.proof?.hostReceiptSha256 === P.rollbackReceiptSha256
    && intent.status === 'aborted' && intent.transition === 'code-update' && intent.candidate?.runtimeSha === P.latestRuntime
    && intent.candidate.imageId === P.latestImage && intent.candidate.generationId === P.generation
    && intent.candidate.generationManifestSha256 === P.manifest && intent.resolution?.kind === 'rolled_back'
    && intent.resolution.rollbackProof?.hostRollbackSha256 === P.latestRollbackSha256
    && equal(accepted, {...intent.previous.value, revision: intent.previous.value.revision + 2, pending: null}), 'state');
}
export function koreaCode99LeaseOnlyStorage(storage) {
  return Object.freeze({assertPrivateBucket: () => storage.assertPrivateBucket(),
    read(name) { need(['accepted', 'intent', 'lease'].includes(name), 'lease_read_scope'); return storage.read(name); },
    compareAndSwap(name, previous, value) { need(name === 'lease', 'lease_write_scope'); return storage.compareAndSwap(name, previous, value); }});
}
function envelope(value, kind) {
  need(record(value) && value.kind === kind && value.planSha256 === P.planSha256
    && value.inventoryReportSha256 === P.inventoryReportSha256 && value.containersPreserved === 4 && value.otherImagesPreserved === 12, 'reply');
}
export function checkedKoreaCode99Prepared(value) {
  envelope(value, 'korea-code99-image-prepared-v1');
  need(value.imagesPlanned === 1 && equal(value.target, TARGET) && integer(value.diskFreeBytesBefore)
    && Object.keys(value).sort().join(',') === 'containersPreserved,diskFreeBytesBefore,imagesPlanned,inventoryReportSha256,kind,otherImagesPreserved,planSha256,target', 'preparation');
  return structuredClone(value);
}
function disk(value) {
  need(integer(value.diskFreeBytesBefore) && integer(value.diskFreeBytesAfter) && Number.isSafeInteger(value.measuredFreeBytesChange)
    && value.measuredFreeBytesChange === value.diskFreeBytesAfter - value.diskFreeBytesBefore, 'reply');
}
export function checkedKoreaCode99Step(value) {
  envelope(value, 'korea-code99-image-removed-v1'); disk(value);
  need(value.index === 0 && value.imageId === TARGET.id && Object.keys(value).sort().join(',') ===
    'containersPreserved,diskFreeBytesAfter,diskFreeBytesBefore,imageId,index,inventoryReportSha256,kind,measuredFreeBytesChange,otherImagesPreserved,planSha256', 'step');
  return structuredClone(value);
}
export function checkedKoreaCode99Result(value) {
  envelope(value, 'korea-code99-image-result-v1'); disk(value);
  need(value.completed === true && equal(value.imagesRemoved, [TARGET.id]) && value.liveRuntimeSha === P.current
    && value.rollbackRuntimeSha === P.rollback && value.generationId === P.generation
    && ['containersDeleted', 'filesDeleted', 'volumesDeleted', 'acceptedStateWrites', 'intentStateWrites'].every(key => value[key] === 0)
    && Object.keys(value).sort().join(',') === 'acceptedStateWrites,completed,containersDeleted,containersPreserved,diskFreeBytesAfter,diskFreeBytesBefore,filesDeleted,generationId,imagesRemoved,intentStateWrites,inventoryReportSha256,kind,liveRuntimeSha,measuredFreeBytesChange,otherImagesPreserved,planSha256,rollbackRuntimeSha,volumesDeleted', 'result');
  return structuredClone(value);
}
export function checkedKoreaCode99Failure(value, phase, knownRemoved) {
  need(record(value) && Object.keys(value).sort().join(',') === 'errorCode,imagesRemoved,inventoryReportSha256,kind,phase,planSha256,uncertain'
    && value.kind === 'korea-code99-image-error-v1' && value.phase === phase && ['prepare', 'remove', 'finish'].includes(phase)
    && value.planSha256 === P.planSha256 && value.inventoryReportSha256 === P.inventoryReportSha256
    && typeof value.uncertain === 'boolean' && integer(value.imagesRemoved) && value.imagesRemoved <= 1
    && value.imagesRemoved >= knownRemoved && (phase !== 'prepare' || value.imagesRemoved === 0 && !value.uncertain)
    && (phase !== 'finish' || value.imagesRemoved === 1) && typeof value.errorCode === 'string' && value.errorCode.length <= 180, 'reply');
  const suffix = value.errorCode.startsWith(PREFIX) ? value.errorCode.slice(PREFIX.length) : '';
  need(HOST_ERRORS.has(suffix) || /^china_host_[a-z0-9_]{1,140}$/.test(value.errorCode), 'reply');
  return {phase, imagesRemoved: value.imagesRemoved, uncertain: value.uncertain,
    errorCode: HOST_ERRORS.has(suffix) ? suffix : 'host_failed'};
}

/** Fixed host and fixed reviewed source only. The bounded channel never logs raw output. */
export async function openKoreaCode99CleanupSession({root = ROOT, environment = process.env, source = sources(root), spawnProcess = spawn} = {}) {
  need(typeof environment.SSH_PRIVATE_KEY === 'string' && environment.SSH_PRIVATE_KEY.length > 0
    && environment.SSH_PRIVATE_KEY.length <= 32768 && typeof environment.RUNNER_TEMP === 'string', 'credentials');
  const directory = await fsp.mkdtemp(path.join(await fsp.realpath(environment.RUNNER_TEMP), 'korea-code99-image-'));
  await fsp.chmod(directory, 0o700);
  const key = path.join(directory, 'key');
  let child, pending, failure, closing = false, closeStatus, resolveClose, total = 0, stderrSize = 0, buffer = Buffer.alloc(0);
  const closed = new Promise(resolve => { resolveClose = resolve; });
  const fail = code => {
    failure ??= Error(PREFIX + code);
    if (pending) { const current = pending; pending = null; clearTimeout(current.timer); current.reject(failure); }
    child?.kill('SIGTERM');
  };
  try {
    await fsp.writeFile(key, environment.SSH_PRIVATE_KEY + '\n', {mode: 0o600, flag: 'wx'});
    child = spawnProcess('/usr/bin/ssh', ['-F', '/dev/null', '-T', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
      '-o', 'ForwardAgent=no', '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + path.join(root, P.knownHosts),
      '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no', '-o', 'ConnectTimeout=15', '-o', 'ClearAllForwardings=yes',
      '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2', 'root@151.248.113.177',
      '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c ' + quote(source.python)],
    {env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}, stdio: ['pipe', 'pipe', 'pipe']});
  } catch { await fsp.rm(directory, {recursive: true, force: true}); throw Error(PREFIX + 'transport'); }
  const operationTimer = setTimeout(() => fail('transport_timeout'), P.sessionMs);
  child.once('close', (code, signal) => { closeStatus = {code, signal}; clearTimeout(operationTimer);
    if (pending) fail('transport'); resolveClose(closeStatus); });
  child.on('error', () => fail('transport')); child.stdin.on('error', () => fail('transport'));
  child.stderr.on('data', chunk => { stderrSize += chunk.byteLength; if (stderrSize > P.replyBytes) fail('transport_output'); });
  child.stdout.on('data', chunk => {
    if (failure) return;
    total += chunk.byteLength;
    if (total > P.outputBytes || buffer.length + chunk.byteLength > P.replyBytes * 2) return fail('transport_output');
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const end = buffer.indexOf(10);
      if (end < 0) { if (buffer.length > P.replyBytes) fail('transport_output'); return; }
      if (!pending || end > P.replyBytes) return fail('transport_protocol');
      const raw = buffer.subarray(0, end); buffer = buffer.subarray(end + 1);
      let value;
      try { value = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(raw)); }
      catch { return fail('transport_protocol'); }
      const current = pending; pending = null; clearTimeout(current.timer); current.resolve(value);
    }
  });
  const waitClosed = async () => {
    if (closeStatus) return closeStatus;
    let timer;
    try { return await Promise.race([closed, new Promise(resolve => { timer = setTimeout(() => {
      child.kill('SIGKILL'); resolve({code: null, signal: 'unconfirmed'});
    }, 5000); })]); }
    finally { clearTimeout(timer); }
  };
  return {
    async call(value) {
      need(!failure && !closing && !pending && !closeStatus, 'transport');
      const line = JSON.stringify(value) + '\n'; need(Buffer.byteLength(line) <= P.messageBytes, 'transport_output');
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => fail('transport_timeout'), P.messageMs);
        pending = {resolve, reject, timer};
        try { child.stdin.write(line); } catch { fail('transport'); }
      });
    },
    async finish() { closing = true; child.stdin.end(); const result = await waitClosed();
      need(!failure && buffer.length === 0 && result.code === 0, 'remote_exit'); },
    async close() { closing = true; clearTimeout(operationTimer); if (!closeStatus) { child.stdin.end(); child.kill('SIGTERM'); }
      const status = await waitClosed(); await fsp.rm(directory, {recursive: true, force: true}); return status.signal !== 'unconfirmed'; },
  };
}

/** Only the lease has a write capability. Unknown remote outcomes are never retried. */
export async function runKoreaCode99ImageCleanup({root = ROOT, environment = process.env, fetcher = globalThis.fetch,
  now = () => new Date().toISOString(), capabilities = {}} = {}) {
  const start = Date.parse(now()), deadline = start + P.operationMs;
  need(Number.isFinite(start), 'deadline');
  const checkTime = () => need(Date.parse(now()) < deadline, 'deadline');
  const boundedFetch = (url, options = {}) => { checkTime(); return fetcher(url, {...options,
    signal: AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(Math.max(1, deadline - Date.parse(now())))])}); };
  const cap = {verifyInvocation: verifyKoreaCode99CleanupInvocation, readSources: sources,
    createStorage: createChinaStateStorage, openSession: openKoreaCode99CleanupSession,
    writeReport: report => fsp.writeFile(path.join(root, P.report), JSON.stringify(report, null, 2) + '\n', {mode: 0o600, flag: 'wx'}), ...capabilities};
  const invocation = await cap.verifyInvocation({root, environment, fetcher: boundedFetch});
  checkTime();
  const storage = koreaCode99LeaseOnlyStorage(cap.createStorage({environment, fetcher: boundedFetch}));
  const state = createChinaState({storage, now}), owner = {runId: environment.GITHUB_RUN_ID, attempt: environment.GITHUB_RUN_ATTEMPT, revision: invocation.sourceSha};
  const nonce = randomBytes(16).toString('hex');
  const report = {version: 1, kind: 'korea-code99-image-cleanup-v1', invocation, completed: false,
    planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256, imagesRemoved: [], steps: [],
    leaseRelease: 'not_acquired', sourceRequests: 0, generationWrites: 0, acceptedStateWrites: 0, intentStateWrites: 0};
  let expected, lease, session, attemptedAcquire = false, uncertain = false, failure;
  const pair = async () => { checkTime(); const [accepted, intent] = await Promise.all([state.read('accepted'), state.read('intent')]); return {accepted, intent}; };
  const authority = async () => {
    checkTime(); const before = await state.read('lease');
    need(same(before, lease) && before.value?.status === 'held' && Date.parse(before.value.expiresAt) > Date.parse(now()), 'lease_lost');
    const view = await pair(); verifyKoreaCode99CleanupPublication(view);
    need(same(view.accepted, expected.accepted) && same(view.intent, expected.intent), 'state_changed');
    need(same(await state.read('lease'), lease), 'lease_lost');
    return {publicationState: view, lease};
  };
  const call = async (payload, phase, checker) => {
    checkTime(); uncertain = true;
    const raw = await session.call(payload);
    if (raw?.kind === 'korea-code99-image-error-v1') {
      report.hostFailure = checkedKoreaCode99Failure(raw, phase, report.imagesRemoved.length);
      uncertain = report.hostFailure.uncertain;
      throw Error(PREFIX + 'reply');
    }
    const result = checker(raw); uncertain = false; return result;
  };
  try {
    need((await storage.assertPrivateBucket())?.verified === true, 'privacy');
    expected = await pair(); verifyKoreaCode99CleanupPublication(expected);
    const previous = await state.read('lease');
    if (previous.found && previous.value.status === 'held' && Date.parse(previous.value.expiresAt) > Date.parse(now())) {
      report.status = 'lease_busy';
    } else {
      checkTime(); attemptedAcquire = true;
      lease = await state.acquireLease({previous, owner, nonce, expiresAt: new Date(Date.parse(now()) + P.leaseMs).toISOString()});
      report.leaseRelease = 'held';
      const source = cap.readSources(root), initialAuthority = await authority();
      session = await cap.openSession({root, environment, source});
      report.plan = await call({hostSource: source.host, hostSourceSha256: P.hostSha256, policySource: source.policy,
        policySourceSha256: P.policySha256, authority: initialAuthority}, 'prepare', checkedKoreaCode99Prepared);
      const step = await call({action: 'remove', index: 0, authority: await authority()}, 'remove', checkedKoreaCode99Step);
      report.steps.push(step); report.imagesRemoved.push(step.imageId);
      const result = await call({action: 'finish', authority: await authority()}, 'finish', checkedKoreaCode99Result);
      need(result.diskFreeBytesBefore === report.plan.diskFreeBytesBefore, 'result');
      uncertain = true; await session.finish(); uncertain = false;
      await authority(); report.result = result; report.completed = true; report.status = 'completed';
    }
  } catch (error) { failure = error; report.status = 'failed'; report.errorCode = koreaCode99CleanupSafeError(error); }
  finally {
    if (session) { try { if (await session.close() !== true) uncertain = true; } catch { uncertain = true; } }
    if (!lease && attemptedAcquire) {
      report.leaseRelease = 'unconfirmed';
      try { const observed = await state.read('lease');
        if (observed.found && observed.value?.nonce === nonce && equal(observed.value.owner, owner)
          && observed.value.status === 'held') lease = observed;
      } catch { /* A lost CAS result grants no release authority. */ }
    }
    if (lease) {
      if (uncertain) report.leaseRelease = 'expires';
      else {
        try { await state.releaseLease({lease}); report.leaseRelease = 'released'; }
        catch { report.leaseRelease = 'unconfirmed'; report.completed = false; report.status = 'failed';
          report.errorCode ??= 'lease_release'; failure ??= Error(PREFIX + 'lease_release'); }
      }
    }
    if (uncertain) { report.completed = false; report.status = 'failed'; report.outcomeUncertain = true; }
    report.finishedAt = now();
    try { await cap.writeReport(report); } catch { throw Error(PREFIX + 'report'); }
  }
  if (failure || report.status === 'failed') { const error = Error(PREFIX + (report.errorCode ?? 'operation_failed')); error.report = report; throw error; }
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify', '--run'].includes(process.argv[2]), 'arguments');
    const report = process.argv[2] === '--verify' ? await verifyKoreaCode99CleanupInvocation() : await runKoreaCode99ImageCleanup();
    process.stdout.write(JSON.stringify(report) + '\n');
  } catch (error) { process.stderr.write(koreaCode99CleanupSafeError(error) + '\n'); process.exitCode = 1; }
}
