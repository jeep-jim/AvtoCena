// One reviewed main push after accepted release97, three fixed saved objects.
// The exact accepted marker must be bound before invocation; no provider/site imports.
import {createHash, createHmac} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sanitizeSavedResponseValidation} from './japan-usability-saved-failure-20261126.mjs';

export const BASE_SHA = '864f1795c127a3d6b95d7b9b673228b3093f4338';
export const BRANCH_REF = 'refs/heads/main';
export const SOURCE_PATHS = Object.freeze([
  '.github/workflows/japan-acty-target-cache-read-main-20261203.yml',
  'scripts/catalog-next/japan-acty-target-cache-read-main-20261203.mjs',
  'tests/catalog-next-japan-acty-target-cache-read-main-20261203.test.mjs',
]);
export const REPORT_NAME = 'japan-acty-target-cache-read-main-20261203.json';
export const DEADLINE_MS = 20_000;
export const TOTAL_BYTE_CAP = 2 * 1024 * 1024 + 2 * 64 * 1024;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const REPOSITORY = 'jeep-jim/AvtoCena';
const WORKFLOW_REF = `${REPOSITORY}/${SOURCE_PATHS[0]}@${BRANCH_REF}`;
const TARGET_ID = '08gWV1TjsR3d2Z';
const TARGET_SQL_SHA256 = 'e0aa580aa806bcf1b0dbb3d45bd9f5da0881e11e6b1f7da5295ce84ec842b473';
const ENDPOINT = 'https://s3.regru.cloud';
const BUCKET = 'avtocena-staging-8120751';
const PREFIX = 'migration-staging/full-20261011';
const REGION = 'us-east-1';
const OBJECTS = Object.freeze([
  Object.freeze({slot:'detail', key:`catalog/partner-cache/ajes/stats/${TARGET_ID}.json`, cap:2 * 1024 * 1024}),
  Object.freeze({slot:'detail-failure', key:'integrations/ajes/catalog-failure-pages/stats-detail.json', cap:64 * 1024}),
  Object.freeze({slot:'latest-failure', key:'integrations/ajes/catalog-failure-stats.json', cap:64 * 1024}),
]);
const UNSAFE_ENV = Object.freeze([
  'NODE_OPTIONS', 'NODE_USE_ENV_PROXY', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY',
  'http_proxy', 'https_proxy', 'all_proxy', 'NODE_EXTRA_CA_CERTS', 'NODE_TLS_REJECT_UNAUTHORIZED',
  'REGCLOUD_S3_ENDPOINT', 'REGCLOUD_S3_BUCKET', 'REGCLOUD_S3_PREFIX', 'REGCLOUD_S3_REGION',
  'AWS_ENDPOINT_URL', 'AWS_ENDPOINT_URL_S3', 'AWS_PROFILE', 'AWS_SESSION_TOKEN',
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_PARAMETERS',
  'GIT_REPLACE_REF_BASE', 'GIT_EXEC_PATH',
]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (value, code) => { if (!value) throw Error(`acty_reader_${code}`); };
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const integer = (value, min=0, max=2_097_152) => Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
const timestamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value ? value : null;
const recordObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function verifyEnvironment(env, args) {
  need(Array.isArray(args) && args.length === 1 && ['--verify', '--run'].includes(args[0]), 'arguments');
  need(sha(BASE_SHA) && BASE_SHA !== '0'.repeat(40), 'parent_binding');
  need(UNSAFE_ENV.every(key => env[key] === undefined || env[key] === ''), 'unsafe_environment');
  need(env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY === REPOSITORY
    && env.GITHUB_REPOSITORY_ID === '1289722938' && env.GITHUB_SERVER_URL === 'https://github.com', 'repository');
  need(env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_REF === BRANCH_REF
    && env.GITHUB_RUN_NUMBER === '1' && env.GITHUB_RUN_ATTEMPT === '1', 'event_ref_number_attempt');
  need(sha(env.GITHUB_SHA) && env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA
    && env.GITHUB_WORKFLOW_REF === WORKFLOW_REF, 'workflow_source');
  need(typeof env.GITHUB_RUN_ID === 'string' && /^[1-9]\d{0,19}$/.test(env.GITHUB_RUN_ID), 'run_id');
}

// Pure guard is also exercised with negative source/event facts in the offline test.
export function verifyInvocationFacts({env, args, head, parents, changes, modes, trackedClean, event}) {
  verifyEnvironment(env, args);
  need(head === env.GITHUB_SHA && sha(head), 'head');
  need(Array.isArray(parents) && parents.length === 1 && parents[0] === BASE_SHA, 'sole_parent');
  need(JSON.stringify(changes) === JSON.stringify(SOURCE_PATHS.map(name => ['A', name])), 'three_added_files');
  need(Array.isArray(modes) && modes.length === SOURCE_PATHS.length
    && modes.every((value, index) => value === `100644:${SOURCE_PATHS[index]}`), 'regular_files');
  need(trackedClean === true, 'tracked_changes');
  need(recordObject(event) && event.ref === BRANCH_REF && event.after === head
    && event.before === BASE_SHA && event.created === false
    && event.deleted === false && event.forced === false
    && event.repository?.id === 1289722938 && event.repository?.full_name === REPOSITORY
    && event.head_commit?.id === head, 'main_push');
  return {sourceSha:head, approvedParentSha:BASE_SHA, runId:env.GITHUB_RUN_ID, runNumber:1, attempt:1};
}

export function verifyInvocation({root=ROOT, env=process.env, args=process.argv.slice(2)}={}) {
  // This check precedes Git, event-file access, output creation and credential access.
  verifyEnvironment(env, args);
  const git = argv => {
    try {
      return execFileSync('git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...argv],
        {cwd:root, encoding:'utf8', stdio:['ignore', 'pipe', 'pipe'], maxBuffer:128 * 1024});
    } catch { throw Error('acty_reader_git_unverified'); }
  };
  need(fs.realpathSync(root) === fs.realpathSync(env.GITHUB_WORKSPACE || '')
    && git(['rev-parse', '--show-toplevel']).trim() === fs.realpathSync(root), 'workspace');
  const head = git(['rev-parse', '--verify', 'HEAD']).trim();
  need(head === env.GITHUB_SHA, 'head');
  const header = git(['cat-file', 'commit', head]).split('\n\n', 1)[0];
  const parents = header.split('\n').filter(line => line.startsWith('parent ')).map(line => line.slice(7));
  const fields = git(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-status', '-z', BASE_SHA, head, '--']).split('\0');
  need(fields.pop() === '' && fields.length % 2 === 0, 'diff_format');
  const changes = [];
  for (let index = 0; index < fields.length; index += 2) changes.push([fields[index], fields[index + 1]]);
  const modes = SOURCE_PATHS.map(name => {
    const entry = git(['ls-tree', '-z', head, '--', name]);
    need(/^100644 blob [a-f0-9]{40}\t[^\0]+\0$/.test(entry) && entry.endsWith(`\t${name}\0`), 'regular_files');
    return `100644:${name}`;
  });
  git(['diff', '--quiet', '--no-ext-diff', '--no-textconv', 'HEAD', '--']);
  let event;
  try {
    const fd = fs.openSync(env.GITHUB_EVENT_PATH, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const stat = fs.fstatSync(fd);
      need(stat.isFile() && stat.size > 0 && stat.size <= 128 * 1024, 'event_file');
      const bytes = Buffer.alloc(128 * 1024 + 1);
      const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
      need(count === stat.size, 'event_file');
      event = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, count)));
    } finally { fs.closeSync(fd); }
  } catch { throw Error('acty_reader_event_unverified'); }
  return verifyInvocationFacts({env, args, head, parents, changes, modes, trackedClean:true, event});
}

export function sanitizeDetail(value, checkedAt) {
  need(recordObject(value), 'invalid_shape');
  const observedAt = timestamp(value.observedAt);
  const age = observedAt ? Date.parse(checkedAt) - Date.parse(observedAt) : NaN;
  const ageCategory = !Number.isFinite(age) ? 'unknown' : age < 0 ? 'future'
    : age < 30 * 60 * 1000 ? 'under_30_minutes'
    : age < 7 * 24 * 60 * 60 * 1000 ? '30_minutes_to_under_7_days' : 'at_least_7_days';
  const items = Array.isArray(value.items) ? value.items : null;
  const single = items?.length === 1 && recordObject(items[0]) ? items[0] : null;
  return {
    schemaVersion:integer(value.schemaVersion, 0, 100), observedAt, ageCategory,
    page:integer(value.page, 1, 1_000_000), pageSize:integer(value.pageSize, 1, 500),
    received:integer(value.received), rejected:integer(value.rejected),
    stale:typeof value.stale === 'boolean' ? value.stale : null,
    partial:typeof value.partial === 'boolean' ? value.partial : null,
    itemsCount:items ? items.length : null,
    expectedIdMatches:single?.id === TARGET_ID, expectedTableMatches:single?.table === 'stats',
  };
}

export function sanitizeFailure(value) {
  need(recordObject(value), 'invalid_shape');
  const kinds = ['list', 'detail', 'count', 'models', 'makes', 'colors'];
  const outcome = typeof value.outcome === 'string'
    && /^(?:http_[1-5]\d{2}|visitor_restricted|request_failed|request_timeout|connect_timeout|quota_exhausted|quota_busy|local_busy|invalid_response|empty_response|query_too_large|response_too_large|identity_mismatch)$/.test(value.outcome)
    ? value.outcome : null;
  let responseValidation = sanitizeSavedResponseValidation(value.responseValidation);
  if (responseValidation?.listWindow && (value.kind !== 'list' || value.pageSize !== responseValidation.listWindow.windowSize)) responseValidation = undefined;
  if (responseValidation?.phase === 'http_status' && (integer(value.httpStatus, 300, 599) === null
    || outcome !== (value.httpStatus === 414 ? 'query_too_large' : `http_${value.httpStatus}`))) responseValidation = undefined;
  return {
    startedAt:timestamp(value.startedAt), finishedAt:timestamp(value.finishedAt),
    kind:kinds.includes(value.kind) ? value.kind : null, outcome,
    page:integer(value.page, 1, 1_000_000), pageSize:integer(value.pageSize, 1, 500),
    httpStatus:integer(value.httpStatus, 100, 599),
    providerBot:typeof value.providerCode === 'string' && /^bot\d{0,13}$/.test(value.providerCode),
    providerBan:typeof value.providerCode === 'string' && /^ban\d{0,13}$/.test(value.providerCode),
    targetSqlMatches:value.kind === 'detail' && typeof value.sql === 'string'
      && Buffer.byteLength(value.sql) === 45 && hash(value.sql) === TARGET_SQL_SHA256,
    ...(responseValidation ? {responseValidation} : {}),
  };
}

function signature(key, env, now) {
  const url = new URL(`/${BUCKET}/${[PREFIX, key].join('/').split('/').map(encodeURIComponent).join('/')}`, ENDPOINT);
  need(url.origin === ENDPOINT && !url.search && !url.hash && !url.username && !url.password, 'fixed_origin');
  const date = now.toISOString().replace(/[:-]|\.\d{3}/g, ''), day = date.slice(0, 8), payload = hash('');
  const headers = {host:url.host, 'x-amz-content-sha256':payload, 'x-amz-date':date, 'accept-encoding':'identity'};
  const names = Object.keys(headers).sort(), signed = names.join(';');
  const canonical = names.map(name => `${name}:${headers[name].trim()}\n`).join('');
  const scope = `${day}/${REGION}/s3/aws4_request`;
  const requestHash = hash(['GET', url.pathname, '', canonical, signed, payload].join('\n'));
  const message = ['AWS4-HMAC-SHA256', date, scope, requestHash].join('\n');
  const hmac = (keyBytes, text) => createHmac('sha256', keyBytes).update(text).digest();
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${env.REGCLOUD_S3_SECRET_ACCESS_KEY}`, day), REGION), 's3'), 'aws4_request');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${env.REGCLOUD_S3_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signed}, Signature=${createHmac('sha256', signingKey).update(message).digest('hex')}`;
  return {url, headers};
}

const cancel = body => { try { Promise.resolve(body?.cancel()).catch(() => {}); } catch {} };
function withinDeadline(promise, signal) {
  if (signal.aborted) {
    Promise.resolve(promise).then(value => cancel(value?.body), () => {});
    return Promise.reject(Error('acty_reader_deadline'));
  }
  return new Promise((resolve, reject) => {
    const aborted = () => reject(Error('acty_reader_deadline'));
    signal.addEventListener('abort', aborted, {once:true});
    Promise.resolve(promise).then(value => { signal.removeEventListener('abort', aborted); resolve(value); }, () => {
      signal.removeEventListener('abort', aborted); reject(Error('acty_reader_unavailable'));
    });
  });
}

/** Testable transport: fixed keys/caps are private constants. externalSignal can
 * only shorten the fixed deadline. The CLI verifies source before entering. */
export async function readFixedSavedObjects({env, fetcher=globalThis.fetch, now=() => new Date(), externalSignal}={}) {
  need(UNSAFE_ENV.every(key => env?.[key] === undefined || env[key] === ''), 'unsafe_environment');
  need(typeof env?.REGCLOUD_S3_ACCESS_KEY_ID === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(env.REGCLOUD_S3_ACCESS_KEY_ID)
    && typeof env.REGCLOUD_S3_SECRET_ACCESS_KEY === 'string' && /^[\x21-\x7E]{1,512}$/.test(env.REGCLOUD_S3_SECRET_ACCESS_KEY), 'credentials_unavailable');
  const signal = externalSignal ? AbortSignal.any([AbortSignal.timeout(DEADLINE_MS), externalSignal]) : AbortSignal.timeout(DEADLINE_MS);
  const observedAt = now().toISOString();
  const records = [];
  let storageGets = 0, bufferedBytes = 0;
  for (const {slot, key, cap} of OBJECTS) {
    if (signal.aborted) { records.push({slot, readStatus:'deadline'}); continue; }
    if (bufferedBytes >= TOTAL_BYTE_CAP) { records.push({slot, readStatus:'byte_limit'}); continue; }
    let reader;
    try {
      const {url, headers} = signature(key, env, now());
      storageGets++;
      const response = await withinDeadline(fetcher(url, {method:'GET', headers, redirect:'error', credentials:'omit', cache:'no-store', signal}), signal);
      if (response.redirected || (response.url && response.url !== url.href)) { cancel(response.body); records.push({slot, readStatus:'redirect_rejected'}); continue; }
      if (response.status !== 200) { cancel(response.body); records.push({slot, readStatus:response.status === 404 ? 'missing' : 'unavailable'}); continue; }
      const encoding = response.headers.get('content-encoding');
      if (encoding && encoding.toLowerCase() !== 'identity') { cancel(response.body); records.push({slot, readStatus:'encoding_rejected'}); continue; }
      const lengthHeader = response.headers.get('content-length');
      if (lengthHeader !== null && !/^(?:0|[1-9]\d{0,7})$/.test(lengthHeader)) { cancel(response.body); records.push({slot, readStatus:'length_invalid'}); continue; }
      const length = lengthHeader === null ? null : Number(lengthHeader);
      const limit = Math.min(cap, TOTAL_BYTE_CAP - bufferedBytes);
      if (length !== null && length > limit) { cancel(response.body); records.push({slot, readStatus:'byte_limit'}); continue; }
      reader = response.body?.getReader();
      need(reader, 'unavailable');
      const chunks = [];
      let bytes = 0, overflow = false;
      while (true) {
        need(!signal.aborted, 'deadline');
        const next = await withinDeadline(reader.read(), signal);
        if (next.done) break;
        if (!(next.value instanceof Uint8Array) || next.value.byteLength > limit - bytes) { overflow = true; cancel(reader); break; }
        bytes += next.value.byteLength;
        bufferedBytes += next.value.byteLength;
        chunks.push(next.value);
      }
      if (overflow) { records.push({slot, readStatus:'byte_limit'}); continue; }
      if (length !== null && bytes !== length) { records.push({slot, readStatus:'length_mismatch'}); continue; }
      const buffer = Buffer.concat(chunks, bytes);
      const object = {objectSha256:hash(buffer), objectBytes:bytes};
      let value;
      try { value = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(buffer)); }
      catch { records.push({slot, readStatus:'invalid_json', ...object}); continue; }
      if (!recordObject(value)) { records.push({slot, readStatus:'invalid_shape', ...object}); continue; }
      records.push({slot, readStatus:'ok', ...object, ...(slot === 'detail' ? sanitizeDetail(value, observedAt) : sanitizeFailure(value))});
    } catch {
      cancel(reader);
      records.push({slot, readStatus:signal.aborted ? 'deadline' : 'unavailable'});
    } finally { try { reader?.releaseLock(); } catch {} }
  }
  return {
    schemaVersion:1, kind:'japan-acty-target-cache-read-v1', observedAt, records, storageGets, bufferedBytes,
    supplierRequests:0, siteRequests:0, storageWrites:0, historyReads:0,
    attribution:'saved_objects_without_visitor_request_binding',
    limitations:['failure_slots_are_global_and_volatile', 'missing_failure_metadata_does_not_prove_no_failure',
      'saved_detail_is_not_a_current_provider_response', 'age_and_identity_do_not_prove_full_admission'],
  };
}

export async function runCli({root=ROOT, env=process.env, args=process.argv.slice(2), fetcher=globalThis.fetch}={}) {
  const invocation = verifyInvocation({root, env, args});
  if (args[0] === '--verify') return {schemaVersion:1, verified:true, ...invocation};
  // Exclusive output doubles as a once marker. It is created before credential
  // access/network and never overwritten by a repeated invocation.
  const fd = fs.openSync(path.join(root, REPORT_NAME), 'wx', 0o600);
  try {
    const report = {...await readFixedSavedObjects({env, fetcher}), ...invocation};
    fs.writeFileSync(fd, `${JSON.stringify(report, null, 2)}\n`);
    return report;
  } catch {
    fs.writeFileSync(fd, `${JSON.stringify({schemaVersion:1, kind:'japan-acty-target-cache-read-v1',
      readStatus:'configuration_or_execution_unavailable', ...invocation,
      supplierRequests:0, siteRequests:0, storageWrites:0}, null, 2)}\n`);
    throw Error('acty_reader_execution_unavailable');
  } finally { fs.closeSync(fd); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = await runCli();
    console.log(JSON.stringify(report));
    if (report.records?.some(record => !['ok', 'missing'].includes(record.readStatus))) process.exitCode = 1;
  } catch {
    // Deliberately no exception message/stack: they may contain private URLs,
    // credentials, filesystem paths or source payloads.
    console.log(JSON.stringify({schemaVersion:1, readStatus:'invocation_or_configuration_rejected', supplierRequests:0, siteRequests:0, storageWrites:0}));
    process.exitCode = 1;
  }
}
