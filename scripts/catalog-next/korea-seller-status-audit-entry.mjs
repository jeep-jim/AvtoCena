import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const KOREA_SELLER_STATUS_AUDIT = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938',
  workflow: '.github/workflows/catalog-next-korea-seller-status-audit.yml',
  marker: '.github/market-runs/catalog-next-korea-seller-status-audit.json',
  operation: 'audit-korea-gen7-seller-status-v1', report: 'catalog-next-korea-seller-status-audit.json',
  generationId: 'gen_korea_47326853981_1',
  manifestSha256: '62facbed91747ae5c061c63bb9fcd7eaa851fc15ef7f9be78e756fea90af81e2',
  pricingRuntimeSha: 'a2305966a5144be2aa3410a3826520bc63b785d4', rows: 120876,
  inventory: 'scripts/korea-seller-status-audit-20261204.py',
  inventorySha256: '713bebd1c2c353f9c43e8c371537b2660b7c829d66c3075c242f3ff01e5e5f86',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  markerVerifier: 'scripts/lib/readonly-marker-invocation.mjs',
  markerVerifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  outputBytes: 32768, reportBytes: 16384, hostTimeoutMs: 270000,
});
const P = KOREA_SELLER_STATUS_AUDIT, SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/;
const need = (value, code) => { if (!value) throw Error('korea_seller_status_audit_' + code); };
const bound = () => need(/^gen_korea_[1-9]\d*_[1-9]\d*$/.test(P.generationId) && HASH.test(P.manifestSha256) && SHA.test(P.pricingRuntimeSha) && P.rows === 120876, 'binding');
const hash = value => createHash('sha256').update(value).digest('hex');
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const CODES = new Set(['binding', 'arguments', 'invocation', 'source', 'credentials', 'transport', 'response', 'report',
  'runtime', 'freshness', 'read_only', 'metrics', 'report_write']);
const HOST_PHASES = new Set(['binding', 'binding_before', 'file_checksum', 'counting', 'binding_after']);
const HOST_CODES = new Set(['binding', 'arguments', 'directory', 'file', 'file_size', 'file_changed', 'lock_busy',
  'pointer', 'pointer_changed', 'manifest', 'descriptor', 'checksum', 'sqlite', 'row_shape', 'row_count',
  'reconciliation', 'deadline', 'output_size', 'failed'].map(value => 'korea_seller_audit_' + value));
function hostFailureDiagnostic(error) {
  try {
    if (!error || typeof error !== 'object' || types.isProxy(error)) return;
    const stdout = Object.getOwnPropertyDescriptor(error, 'stdout')?.value;
    if (!Buffer.isBuffer(stdout) || stdout.length === 0 || stdout.length > P.outputBytes) return;
    const value = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(stdout));
    if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).sort().join(',') !== ['version', 'kind', 'status', 'readOnly', 'phase', 'errorCode',
        'mutations', 'providerRequests', 'networkRequests'].sort().join(',')
      || value.version !== 1 || value.kind !== 'korea-seller-status-audit-host-v1' || value.status !== 'failed'
      || value.readOnly !== true || value.mutations !== 0 || value.providerRequests !== 0 || value.networkRequests !== 0
      || !HOST_PHASES.has(value.phase) || !HOST_CODES.has(value.errorCode)) return;
    return {phase: value.phase, errorCode: value.errorCode};
  } catch { return; }
}
export function koreaSellerStatusAuditSafeError(error) {
  if (!error || typeof error !== 'object' || types.isProxy(error)) return 'operation_failed';
  const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
  if (typeof message !== 'string') return 'operation_failed';
  const code = message.startsWith('korea_seller_status_audit_') ? message.slice('korea_seller_status_audit_'.length) : '';
  return CODES.has(code) ? code : 'operation_failed';
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, maxBuffer: 256 * 1024,
      env: {PATH: '/usr/bin:/bin'}}); }
  catch { throw Error('korea_seller_status_audit_source'); }
};
function pinnedFile(root, git, file, expected) {
  const entry = git(['ls-tree', '-z', 'HEAD', '--', file]);
  need(entry.startsWith('100644 blob ') && entry.endsWith('\t' + file + '\0') && entry.split('\0').length === 2, 'source');
  const fd = fs.openSync(path.join(root, file), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd); need(before.isFile() && before.size > 0 && before.size <= 64 * 1024, 'source');
    const bytes = Buffer.alloc(before.size + 1), length = fs.readSync(fd, bytes, 0, bytes.length, 0), after = fs.fstatSync(fd);
    need(length === before.size && before.dev === after.dev && before.ino === after.ino && before.size === after.size
      && before.mtimeMs === after.mtimeMs, 'source');
    const content = bytes.subarray(0, length);
    need(hash(content) === expected && Buffer.from(git(['show', 'HEAD:' + file])).equals(content), 'source');
    return content;
  } finally { fs.closeSync(fd); }
}

/** A marker can authorize only this fixed read-only snapshot. It cannot choose
 * a host, executable, generation, SQL, cleanup target or alternate source. */
export function verifyKoreaSellerStatusAuditInvocation({root = ROOT, environment = process.env} = {}) {
  bound();
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_REPOSITORY === P.repository
    && environment.GITHUB_REPOSITORY_ID === P.repositoryId && environment.GITHUB_REF === 'refs/heads/main'
    && environment.GITHUB_WORKFLOW_REF === P.repository + '/' + P.workflow + '@refs/heads/main'
    && environment.GITHUB_JOB === 'audit' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_RUN_ATTEMPT === '1' && /^[1-9]\d{0,19}$/.test(environment.GITHUB_RUN_ID ?? '')
    && SHA.test(environment.GITHUB_SHA ?? ''), 'invocation');
  const git = gitAt(root);
  need(git(['rev-parse', '--verify', 'HEAD']).trim() === environment.GITHUB_SHA
    && git(['status', '--porcelain', '--untracked-files=no']).trim() === '', 'source');
  pinnedFile(root, git, P.markerVerifier, P.markerVerifierSha256);
  let invocation;
  try { invocation = verifyReadonlyInvocation({root, env: environment, markerPath: P.marker, operation: P.operation}); }
  catch { throw Error('korea_seller_status_audit_invocation'); }
  need(invocation.event === 'push' && invocation.sourceSha === environment.GITHUB_SHA
    && invocation.markerPath === P.marker && SHA.test(invocation.approvedSourceSha ?? ''), 'invocation');
  const inventory = pinnedFile(root, git, P.inventory, P.inventorySha256);
  const knownHosts = pinnedFile(root, git, P.knownHosts, P.knownHostsSha256);
  return {invocation: {...invocation, runId: environment.GITHUB_RUN_ID, attempt: '1'}, inventory, knownHosts};
}

/** The fixed numerical collector runs from stdin and only its bounded stdout returns.
 * The child receives no inherited credentials/environment, forwarding or host-key fallback. */
export function readKoreaSellerStatusAuditHost({inventory, knownHosts, environment = process.env,
  execute = execFileSync} = {}) {
  bound();
  need(Buffer.isBuffer(inventory) && hash(inventory) === P.inventorySha256
    && Buffer.isBuffer(knownHosts) && hash(knownHosts) === P.knownHostsSha256, 'source');
  const secret = environment.SSH_PRIVATE_KEY;
  need(typeof secret === 'string' && secret.length > 0 && secret.length <= 16384 && !secret.includes('\0'), 'credentials');
  const directory = fs.mkdtempSync(path.join(environment.RUNNER_TEMP || os.tmpdir(), 'korea-seller-status-audit-'));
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
      timeout: P.hostTimeoutMs, killSignal: 'SIGKILL', maxBuffer: P.outputBytes,
      env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}}); }
    catch (error) {
      const failure = Error('korea_seller_status_audit_transport'), diagnostic = hostFailureDiagnostic(error);
      if (diagnostic) failure.hostDiagnostic = diagnostic;
      throw failure;
    }
    need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
    return bytes;
  } finally { fs.rmSync(directory, {recursive: true, force: true}); }
}

export const SELLER_STATUS_BUCKETS = Object.freeze(['needs_data', 'ready', 'estimated', 'auction_start', 'calculated',
  'needs_currency_rate', 'needs_power_data', 'needs_utilization_power', 'needs_customs_data', 'preliminary_power_pending',
  'missing', 'other']);
const COUNT_KEYS = ['rows', 'pricedRows', 'sellerOnlyRows', 'unpricedRows', 'sellerShapeRows',
  'sellerOnlyShapeMismatchRows', 'nonNeedsDataSellerRows'];
const exact = (value, keys) => record(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',');
function counts(value) {
  need(exact(value, [...COUNT_KEYS, 'statusCounts']) && exact(value.statusCounts, SELLER_STATUS_BUCKETS), 'metrics');
  const result = Object.fromEntries(COUNT_KEYS.map(key => {
    need(integer(value[key]) && value[key] <= P.rows, 'metrics'); return [key, value[key]];
  }));
  result.statusCounts = Object.fromEntries(SELLER_STATUS_BUCKETS.map(key => {
    need(integer(value.statusCounts[key]) && value.statusCounts[key] <= P.rows, 'metrics');
    return [key, value.statusCounts[key]];
  }));
  need(result.rows === P.rows && result.pricedRows + result.sellerOnlyRows + result.unpricedRows === result.rows
    && result.sellerShapeRows + result.sellerOnlyShapeMismatchRows === result.sellerOnlyRows
    && Object.values(result.statusCounts).reduce((a, b) => a + b, 0) === result.sellerShapeRows
    && result.nonNeedsDataSellerRows === result.sellerShapeRows - result.statusCounts.needs_data, 'metrics');
  return result;
}

/** Only counts and exact public artifact identities leave the private host.
 * These observations do not measure rendered cards or the running application. */
export function projectKoreaSellerStatusAudit(bytes, {now = Date.now} = {}) {
  bound();
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw Error('korea_seller_status_audit_response'); }
  need(exact(value, ['version', 'kind', 'status', 'readOnly', 'generationId', 'manifestSha256', 'pricingRuntimeSha',
    'measuredAtUtc', 'detailsSha256', 'detailsBytes', 'generationLockHeld', 'pointerAndFilesUnchanged',
    'fullFileSha256Verified', 'activeApplicationObserved', 'renderabilityMeasured', 'mutations', 'providerRequests',
    'networkRequests', 'metrics']) && value.version === 1 && value.kind === 'korea-seller-status-audit-host-v1'
    && value.status === 'observed', 'report');
  need(value.readOnly === true && value.mutations === 0 && value.providerRequests === 0 && value.networkRequests === 0
    && value.generationLockHeld === true && value.pointerAndFilesUnchanged === true && value.fullFileSha256Verified === true
    && value.activeApplicationObserved === false && value.renderabilityMeasured === false, 'read_only');
  need(value.generationId === P.generationId && value.manifestSha256 === P.manifestSha256
    && value.pricingRuntimeSha === P.pricingRuntimeSha && HASH.test(value.detailsSha256)
    && integer(value.detailsBytes) && value.detailsBytes > 0, 'binding');
  const nowMs = now();
  need(instant(value.measuredAtUtc) && nowMs - Date.parse(value.measuredAtUtc) >= -60000
    && nowMs - Date.parse(value.measuredAtUtc) < 15 * 60000, 'freshness');
  const crossKeys = ['fullProjectionSellerShapeMismatchRows', 'fullProjectionSellerStatusMismatchRows'];
  need(exact(value.metrics, ['full', 'projection', ...crossKeys]), 'metrics');
  const metrics = {full: counts(value.metrics.full), projection: counts(value.metrics.projection)};
  for (const key of crossKeys) {
    need(integer(value.metrics[key]) && value.metrics[key] <= P.rows, 'metrics');
    metrics[key] = value.metrics[key];
  }
  return {generationId: P.generationId, manifestSha256: P.manifestSha256, pricingRuntimeSha: P.pricingRuntimeSha,
    measuredAtUtc: value.measuredAtUtc, detailsSha256: value.detailsSha256, detailsBytes: value.detailsBytes,
    generationLockHeld: true, pointerAndFilesUnchanged: true, fullFileSha256Verified: true,
    activeApplicationObserved: false, renderabilityMeasured: false, metrics,
    observationSha256: hash(bytes), collectorSourceSha256: P.inventorySha256};
}

export async function runKoreaSellerStatusAudit({root = ROOT, environment = process.env, now = Date.now,
  verify = verifyKoreaSellerStatusAuditInvocation, readHost = readKoreaSellerStatusAuditHost,
  writeReport = bytes => {
    fs.writeFileSync(path.join(root, P.report), bytes, {flag: 'wx', mode: 0o600});
    fs.writeFileSync(path.join(root, P.report + '.sha256'), hash(bytes) + '  ' + P.report + '\n', {flag: 'wx', mode: 0o600});
  }} = {}) {
  const report = {version: 1, kind: 'korea-seller-status-audit-v1', status: 'failed', readOnly: true,
    mutations: 0, providerRequests: 0, scope: {savedGenerationOnly: true, activeApplicationObserved: false,
      renderabilityMeasured: false, sourceIntake: false, repricing: false}, observation: null};
  try {
    const checked = await verify({root, environment});
    report.invocation = checked.invocation;
    const bytes = await readHost({...checked, environment});
    report.observation = projectKoreaSellerStatusAudit(bytes, {now}); report.status = 'observed';
  } catch (error) {
    report.errorCode = koreaSellerStatusAuditSafeError(error);
    if (error && typeof error === 'object' && !types.isProxy(error)) {
      const diagnostic = Object.getOwnPropertyDescriptor(error, 'hostDiagnostic')?.value;
      if (diagnostic && !types.isProxy(diagnostic)) {
        const fields = Object.getOwnPropertyDescriptors(diagnostic);
        if (Object.keys(fields).sort().join(',') === 'errorCode,phase'
          && HOST_PHASES.has(fields.phase?.value) && HOST_CODES.has(fields.errorCode?.value))
          report.hostDiagnostic = {phase: fields.phase.value, errorCode: fields.errorCode.value};
      }
    }
  }
  report.finishedAt = new Date(now()).toISOString();
  const bytes = Buffer.from(JSON.stringify(report) + '\n'); need(bytes.length <= P.reportBytes, 'report');
  try { await writeReport(bytes); } catch { throw Error('korea_seller_status_audit_report_write'); }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    bound();
    need(process.argv.length === 3 && ['--verify', '--audit'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify') {
      const checked = verifyKoreaSellerStatusAuditInvocation();
      process.stdout.write(JSON.stringify({verified: true, invocation: checked.invocation, generationId: P.generationId,
        manifestSha256: P.manifestSha256, pricingRuntimeSha: P.pricingRuntimeSha,
        collectorSourceSha256: P.inventorySha256, readOnly: true}) + '\n');
    } else {
      const report = await runKoreaSellerStatusAudit(); process.stdout.write(JSON.stringify(report) + '\n');
      if (report.status !== 'observed') process.exitCode = 1;
    }
  } catch (error) { process.stderr.write(koreaSellerStatusAuditSafeError(error) + '\n'); process.exitCode = 1; }
}
