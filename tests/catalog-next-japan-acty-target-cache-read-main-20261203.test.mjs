import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import * as productionReader from '../scripts/catalog-next/japan-acty-target-cache-read-main-20261203.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const nativeFetch = globalThis.fetch;
let accidentalNetworkAttempts = 0;
globalThis.fetch = () => {accidentalNetworkAttempts++; throw Error('offline_test_network_forbidden');};
const temporaryModules = [];
const UNBOUND_PARENT = 'ACTUAL_ACCEPTED_RELEASE97_MARKER_REQUIRED';
// This existing Git object is used only by local synthetic fixtures while the
// future accepted marker is unknown. It cannot configure the production reader.
const SYNTHETIC_PREPARATION_PARENT = '796642447d947235244f48bfd3daafc3f614770c';
const isBound = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && value !== '0'.repeat(40);
async function fixtureReader(parent) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'acty-main-test-module-'));
  temporaryModules.push(root);
  const filename = path.join(root, 'scripts/catalog-next/reader.mjs');
  let source = fs.readFileSync(path.join(ROOT, productionReader.SOURCE_PATHS[1]), 'utf8');
  const declaration = `export const BASE_SHA = '${productionReader.BASE_SHA}';`;
  assert.equal(source.split(declaration).length, 2);
  source = source.replace(declaration, `export const BASE_SHA = '${parent}';`);
  const helper = pathToFileURL(path.join(ROOT, 'scripts/catalog-next/japan-usability-saved-failure-20261126.mjs')).href;
  source = source.replace("from './japan-usability-saved-failure-20261126.mjs'", `from ${JSON.stringify(helper)}`);
  fs.mkdirSync(path.dirname(filename), {recursive:true}); fs.writeFileSync(filename, source);
  return import(pathToFileURL(filename).href);
}
const reader = isBound(productionReader.BASE_SHA) ? productionReader : await fixtureReader(SYNTHETIC_PREPARATION_PARENT);
const {
  BASE_SHA, BRANCH_REF, SOURCE_PATHS, REPORT_NAME, DEADLINE_MS, TOTAL_BYTE_CAP,
  verifyEnvironment, verifyInvocationFacts, verifyInvocation, sanitizeDetail,
  sanitizeFailure, readFixedSavedObjects, runCli,
} = reader;
test.after(() => {
  globalThis.fetch = nativeFetch;
  for (const root of temporaryModules) fs.rmSync(root, {recursive:true, force:true});
  assert.equal(accidentalNetworkAttempts, 0);
});
const NOW = new Date('2026-12-03T06:00:00.000Z');
const SOURCE = 'a'.repeat(40);
const PRIVATE = 'PRIVATE_CANARY_DO_NOT_OUTPUT';
const SQL = "select * from stats where id='08gWV1TjsR3d2Z'";
const CREDENTIALS = {REGCLOUD_S3_ACCESS_KEY_ID:'TEST_ACCESS', REGCLOUD_S3_SECRET_ACCESS_KEY:'TEST_SECRET'};
const ENV = {
  GITHUB_ACTIONS:'true', GITHUB_REPOSITORY:'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID:'1289722938',
  GITHUB_SERVER_URL:'https://github.com', GITHUB_EVENT_NAME:'push', GITHUB_REF:BRANCH_REF,
  GITHUB_RUN_NUMBER:'1', GITHUB_RUN_ATTEMPT:'1', GITHUB_RUN_ID:'47000000001', GITHUB_SHA:SOURCE,
  GITHUB_WORKFLOW_SHA:SOURCE,
  GITHUB_WORKFLOW_REF:`jeep-jim/AvtoCena/${SOURCE_PATHS[0]}@${BRANCH_REF}`,
};
const eventFor = head => ({ref:BRANCH_REF, after:head, before:BASE_SHA, created:false,
  deleted:false, forced:false, repository:{id:1289722938, full_name:'jeep-jim/AvtoCena'}, head_commit:{id:head}});
const facts = () => ({env:{...ENV}, args:['--verify'], head:SOURCE, parents:[BASE_SHA],
  changes:SOURCE_PATHS.map(name => ['A', name]), modes:SOURCE_PATHS.map(name => `100644:${name}`),
  trackedClean:true, event:eventFor(SOURCE)});
const detail = extra => ({schemaVersion:2, observedAt:'2026-12-03T05:50:00.000Z', page:1, pageSize:1,
  received:1, rejected:0, stale:false, items:[{id:'08gWV1TjsR3d2Z', table:'stats', frameNumber:PRIVATE,
    sourceEvidence:PRIVATE, images:[`https://private.invalid/${PRIVATE}`]}], ...extra});
const failure = extra => ({kind:'detail', page:1, pageSize:1, sql:SQL, outcome:'http_500', httpStatus:500,
  startedAt:'2026-12-03T05:00:00.000Z', finishedAt:'2026-12-03T05:00:01.000Z',
  clientIp:PRIVATE, authorization:PRIVATE, sourceUrl:PRIVATE, ...extra});
const response = (value, headers={}) => {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
  return new Response(bytes, {status:200, headers:{'content-length':String(bytes.length), ...headers}});
};
async function inspect(responses, extra={}) {
  const requests = [];
  const report = await readFixedSavedObjects({env:CREDENTIALS, now:() => NOW, fetcher:async (url, options) => {
    requests.push({url, options});
    const next = responses[requests.length - 1];
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next() : next;
  }, ...extra});
  return {report, requests};
}

test('invocation admits only the first main push, exact before/sole parent and three regular additions', () => {
  assert.equal(BRANCH_REF, 'refs/heads/main');
  assert.deepEqual(verifyInvocationFacts(facts()), {sourceSha:SOURCE, approvedParentSha:BASE_SHA, runId:ENV.GITHUB_RUN_ID, runNumber:1, attempt:1});
  const edits = [
    value => {value.head = 'b'.repeat(40);},
    value => {value.parents = [BASE_SHA, 'b'.repeat(40)];},
    value => {value.parents = ['b'.repeat(40)];},
    value => {value.parents = [];},
    value => {value.changes.push(['M', 'apps/web/lib/catalog/ajes-client.ts']);},
    value => {value.changes[0][0] = 'M';},
    value => {value.changes.pop();},
    value => {value.modes[0] = `120000:${SOURCE_PATHS[0]}`;},
    value => {value.trackedClean = false;},
    value => {value.event.created = true;},
    value => {delete value.event.created;},
    value => {value.event.before = '0'.repeat(40);},
    value => {value.event.before = SOURCE;},
    value => {value.event.before = 'b'.repeat(40);},
    value => {value.event.forced = true;},
    value => {value.event.deleted = true;},
    value => {value.event.after = BASE_SHA;},
    value => {value.event.ref = 'refs/heads/work/japan-acty-cache-read-20261203';},
    value => {value.event.head_commit.id = BASE_SHA;},
    value => {value.event.repository.id = 1;},
    value => {value.event.repository.full_name = 'other/repo';},
  ];
  for (const edit of edits) { const value = facts(); edit(value); assert.throws(() => verifyInvocationFacts(value), /^Error: acty_reader_/); }
});

test('unbound and zero parent refuse before Git, event, output, credentials or any GET', async () => {
  for (const parent of [UNBOUND_PARENT, '0'.repeat(40)]) {
    const unbound = parent === productionReader.BASE_SHA ? productionReader : await fixtureReader(parent);
    let credentialReads = 0, eventReads = 0, requests = 0;
    const env = {...ENV};
    Object.defineProperty(env, 'GITHUB_EVENT_PATH', {get() {eventReads++; throw Error(PRIVATE);}});
    Object.defineProperty(env, 'REGCLOUD_S3_SECRET_ACCESS_KEY', {get() {credentialReads++; throw Error(PRIVATE);}});
    await assert.rejects(unbound.runCli({root:'/nonexistent/acty-unbound-fixture', env, args:['--run'],
      fetcher() {requests++; throw Error(PRIVATE);}}), /^Error: acty_reader_parent_binding$/);
    assert.equal(credentialReads, 0); assert.equal(eventReads, 0); assert.equal(requests, 0);
  }
});

test('unsafe invocation, arguments and environment fail before reading credentials or issuing a request', async () => {
  const badEnv = [
    ['GITHUB_ACTIONS', 'false'], ['GITHUB_REPOSITORY', 'other/repo'], ['GITHUB_REPOSITORY_ID', '1'],
    ['GITHUB_SERVER_URL', 'https://private.invalid'], ['GITHUB_EVENT_NAME', 'workflow_dispatch'],
    ['GITHUB_REF', 'refs/heads/work/japan-acty-cache-read-20261203'],
    ['GITHUB_RUN_NUMBER', '2'], ['GITHUB_RUN_NUMBER', ''], ['GITHUB_RUN_ATTEMPT', '2'], ['GITHUB_RUN_ID', '0'],
    ['GITHUB_SHA', 'bad'], ['GITHUB_WORKFLOW_SHA', BASE_SHA], ['GITHUB_WORKFLOW_REF', 'other'],
    ['HTTPS_PROXY', PRIVATE], ['http_proxy', PRIVATE], ['NODE_OPTIONS', PRIVATE],
    ['NODE_EXTRA_CA_CERTS', PRIVATE], ['NODE_TLS_REJECT_UNAUTHORIZED', '0'],
    ['REGCLOUD_S3_ENDPOINT', PRIVATE], ['REGCLOUD_S3_BUCKET', PRIVATE], ['REGCLOUD_S3_PREFIX', PRIVATE],
    ['AWS_ENDPOINT_URL', PRIVATE], ['GIT_DIR', PRIVATE], ['GIT_CONFIG_COUNT', '1'],
  ];
  let credentialReads = 0, requests = 0;
  for (const [key, value] of badEnv) {
    const env = {...ENV, [key]:value};
    Object.defineProperty(env, 'REGCLOUD_S3_SECRET_ACCESS_KEY', {get() {credentialReads++; throw Error(PRIVATE);}});
    await assert.rejects(runCli({env, args:['--run'], fetcher:() => {requests++; throw Error(PRIVATE);}}), /^Error: acty_reader_/);
  }
  for (const args of [[], ['--run', '--run'], ['--run', PRIVATE], ['--help'], ['--key', PRIVATE]]) {
    assert.throws(() => verifyEnvironment(ENV, args), /^Error: acty_reader_arguments$/);
  }
  assert.equal(credentialReads, 0); assert.equal(requests, 0);
});

test('source verifier reads real Git objects and run output prevents a second GET sequence', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'acty-fixed-reader-'));
  const git = (args, input) => execFileSync('git', ['--no-optional-locks', ...args], {cwd:root, input,
    encoding:'utf8', stdio:['pipe', 'pipe', 'pipe'], env:{...process.env,
      GIT_AUTHOR_NAME:'Offline fixture', GIT_AUTHOR_EMAIL:'fixture@example.invalid',
      GIT_COMMITTER_NAME:'Offline fixture', GIT_COMMITTER_EMAIL:'fixture@example.invalid'}}).trim();
  try {
    git(['init', '--quiet']);
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {cwd:ROOT, encoding:'utf8'}).trim();
    fs.writeFileSync(path.join(root, '.git/objects/info/alternates'), `${path.join(common, 'objects')}\n`);
    git(['read-tree', BASE_SHA]);
    for (const name of SOURCE_PATHS) {
      const blob = git(['hash-object', '-w', '--stdin'], fs.readFileSync(path.join(ROOT, name)));
      git(['update-index', '--add', '--cacheinfo', `100644,${blob},${name}`]);
    }
    const tree = git(['write-tree']);
    const head = git(['commit-tree', tree, '-p', BASE_SHA], 'offline fixture only\n');
    git(['update-ref', 'HEAD', head]);
    git(['config', 'core.sparseCheckout', 'true']);
    fs.writeFileSync(path.join(root, '.git/info/sparse-checkout'), SOURCE_PATHS.map(name => `/${name}`).join('\n') + '\n');
    git(['read-tree', '--reset', '-u', 'HEAD']);
    const eventPath = path.join(root, 'event.json');
    fs.writeFileSync(eventPath, JSON.stringify(eventFor(head)));
    const env = {...ENV, ...CREDENTIALS, GITHUB_SHA:head, GITHUB_WORKFLOW_SHA:head, GITHUB_WORKSPACE:root, GITHUB_EVENT_PATH:eventPath};
    assert.equal(verifyInvocation({root, env, args:['--verify']}).sourceSha, head);
    let requests = 0;
    const fetcher = async () => {requests++; return new Response(null, {status:404});};
    fs.writeFileSync(eventPath, JSON.stringify({...eventFor(head), before:'0'.repeat(40), created:true}));
    await assert.rejects(runCli({root, env, args:['--run'], fetcher}), /^Error: acty_reader_main_push$/);
    assert.equal(requests, 0); assert.equal(fs.existsSync(path.join(root, REPORT_NAME)), false);
    fs.writeFileSync(eventPath, JSON.stringify(eventFor(head)));
    await runCli({root, env, args:['--run'], fetcher});
    assert.equal(requests, 3);
    const saved = JSON.parse(fs.readFileSync(path.join(root, REPORT_NAME), 'utf8'));
    assert.equal(saved.sourceSha, head); assert.equal(saved.runNumber, 1); assert.equal(saved.records.length, 3);
    await assert.rejects(runCli({root, env, args:['--run'], fetcher}), /EEXIST/);
    assert.equal(requests, 3);
    fs.appendFileSync(path.join(root, SOURCE_PATHS[1]), '\n// tracked mutation\n');
    assert.throws(() => verifyInvocation({root, env, args:['--verify']}), /acty_reader_git_unverified/);
  } finally { fs.rmSync(root, {recursive:true, force:true}); }
});

test('exact fixed GET identities, signing origin, no redirects, no credentials forwarding and sanitized metadata', async () => {
  assert.equal(Buffer.byteLength(SQL), 45);
  assert.equal(createHash('sha256').update(SQL).digest('hex'), 'e0aa580aa806bcf1b0dbb3d45bd9f5da0881e11e6b1f7da5295ce84ec842b473');
  const {report, requests} = await inspect([response(detail()), response(failure()), response(failure({kind:'models', providerCode:'bot123'}))]);
  assert.equal(requests.length, 3);
  assert.deepEqual(requests.map(({url}) => url.pathname), [
    '/avtocena-staging-8120751/migration-staging/full-20261011/catalog/partner-cache/ajes/stats/08gWV1TjsR3d2Z.json',
    '/avtocena-staging-8120751/migration-staging/full-20261011/integrations/ajes/catalog-failure-pages/stats-detail.json',
    '/avtocena-staging-8120751/migration-staging/full-20261011/integrations/ajes/catalog-failure-stats.json',
  ]);
  for (const {url, options} of requests) {
    assert.equal(url.origin, 'https://s3.regru.cloud'); assert.equal(url.search, '');
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit'); assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.host, url.host); assert.equal(options.headers['accept-encoding'], 'identity');
    assert.match(options.headers.authorization, /^AWS4-HMAC-SHA256 Credential=TEST_ACCESS\/20261203\/us-east-1\/s3\/aws4_request, /);
  }
  assert.equal(new Set(requests.map(value => value.options.signal)).size, 1);
  const [saved, failed, latest] = report.records;
  assert.equal(saved.expectedIdMatches, true); assert.equal(saved.expectedTableMatches, true);
  assert.equal(saved.itemsCount, 1); assert.equal(saved.ageCategory, 'under_30_minutes');
  assert.equal(saved.partial, null); assert.equal(failed.targetSqlMatches, true);
  assert.equal(latest.targetSqlMatches, false); assert.equal(latest.providerBot, true);
  for (const forbidden of [PRIVATE, SQL, 'https://', 'authorization', 'TEST_ACCESS', 'TEST_SECRET', '08gWV1TjsR3d2Z', 'catalog/partner-cache']) {
    assert.equal(JSON.stringify(report).includes(forbidden), false, 'report privacy allowlist');
  }
  assert.equal(report.supplierRequests, 0); assert.equal(report.siteRequests, 0);
  assert.equal(report.storageWrites, 0); assert.equal(report.historyReads, 0);
  assert.equal(report.attribution, 'saved_objects_without_visitor_request_binding');
});

test('partial/missing/incorrect identity fields are reported without implying admission or manufacturing completeness', () => {
  const partial = sanitizeDetail(detail({partial:true, stale:true, received:undefined, rejected:undefined,
    observedAt:'2026-12-02T06:00:00.000Z'}), NOW.toISOString());
  assert.equal(partial.partial, true); assert.equal(partial.received, null); assert.equal(partial.stale, true);
  assert.equal(partial.ageCategory, '30_minutes_to_under_7_days');
  for (const items of [[], [{id:'different', table:'stats'}], [{id:'08gWV1TjsR3d2Z', table:'main'}], [null], null]) {
    const result = sanitizeDetail(detail({items}), NOW.toISOString());
    assert.equal(result.expectedIdMatches && result.expectedTableMatches, false);
  }
  const unknown = sanitizeDetail({items:[{id:'08gWV1TjsR3d2Z', table:'stats'}], observedAt:PRIVATE}, NOW.toISOString());
  assert.equal(unknown.schemaVersion, null); assert.equal(unknown.ageCategory, 'unknown');
  assert.equal(unknown.partial, null); assert.equal(unknown.stale, null); assert.equal(unknown.page, null);
  assert.equal(sanitizeDetail(detail({observedAt:'2026-11-26T06:00:00.000Z'}), NOW.toISOString()).ageCategory, 'at_least_7_days');
  assert.equal(sanitizeDetail(detail({observedAt:'2026-12-03T06:00:00.001Z'}), NOW.toISOString()).ageCategory, 'future');
  assert.equal(sanitizeDetail(detail({observedAt:'2026-12-03T05:30:00.000Z'}), NOW.toISOString()).ageCategory, '30_minutes_to_under_7_days');
});

test('only detail kind plus exact SQL bytes/hash matches; failure bodies and unsafe validation are not disclosed', () => {
  for (const extra of [{kind:'list'}, {sql:SQL + ' '}, {sql:SQL.replace('08gWV1TjsR3d2Z', '08gWV1TjsR3d2X')}, {sql:null}]) {
    assert.equal(sanitizeFailure(failure(extra)).targetSqlMatches, false);
  }
  const body = {inspectedBytes:0, truncated:false, stop:'no_body', gzip:false,
    sqlSyntax:false, unknownColumn:false, unsupportedQuery:false, accessRefusal:false, credentialError:false, shortBotOrBan:false};
  const validation = {version:1, phase:'http_status', code:'non_success_status', httpBody:body};
  assert.deepEqual(sanitizeFailure(failure({responseValidation:validation})).responseValidation, validation);
  assert.equal(sanitizeFailure(failure({httpStatus:200, responseValidation:validation})).responseValidation, undefined);
  assert.equal(sanitizeFailure(failure({responseValidation:{...validation, payload:PRIVATE}})).responseValidation, undefined);
  assert.equal(sanitizeFailure(failure({providerCode:PRIVATE, outcome:PRIVATE})).outcome, null);
  assert.equal(JSON.stringify(sanitizeFailure(failure({providerCode:PRIVATE}))).includes(PRIVATE), false);
});

test('declared oversize is cancelled before reading and malformed lengths/encodings are rejected', async () => {
  let cancelled = 0, reads = 0;
  const tooLarge = {status:200, headers:new Headers({'content-length':String(2 * 1024 * 1024 + 1)}),
    body:{cancel() {cancelled++;}, getReader() {reads++; throw Error(PRIVATE);}}};
  const {report} = await inspect([tooLarge, response({}, {'content-length':'-1'}), response({}, {'content-encoding':'gzip'})]);
  assert.deepEqual(report.records.map(value => value.readStatus), ['byte_limit', 'length_invalid', 'encoding_rejected']);
  assert.equal(cancelled, 1); assert.equal(reads, 0); assert.equal(report.bufferedBytes, 0);
});

test('stream caps apply when length is missing or false, with no re-read or fallback', async () => {
  let cancelled = 0;
  const overflowing = cap => ({status:200, headers:new Headers(), body:{getReader() {
    return {async read() {return {done:false, value:new Uint8Array(cap + 1)};}, cancel() {cancelled++;}, releaseLock() {}};
  }}});
  const {report, requests} = await inspect([overflowing(2 * 1024 * 1024), overflowing(64 * 1024), response({}, {'content-length':'1'})]);
  assert.deepEqual(report.records.map(value => value.readStatus), ['byte_limit', 'byte_limit', 'length_mismatch']);
  assert.equal(cancelled, 2); assert.equal(requests.length, 3); assert.ok(report.bufferedBytes <= TOTAL_BYTE_CAP);
});

test('per-object and aggregate exact upper boundaries are bounded, parsed and hashed', async () => {
  const filled = cap => Buffer.from('{}' + ' '.repeat(cap - 2));
  const {report} = await inspect([response(filled(2 * 1024 * 1024)), response(filled(64 * 1024)), response(filled(64 * 1024))]);
  assert.deepEqual(report.records.map(value => value.readStatus), ['ok', 'ok', 'ok']);
  assert.equal(report.bufferedBytes, TOTAL_BYTE_CAP);
  assert.equal(report.records.reduce((sum, value) => sum + value.objectBytes, 0), TOTAL_BYTE_CAP);
  assert.ok(report.records.every(value => /^[a-f0-9]{64}$/.test(value.objectSha256)));
});

test('malformed UTF-8, JSON and non-object roots expose only status, hash and bytes', async () => {
  const {report} = await inspect([response(Buffer.from([0xff])), response(Buffer.from(PRIVATE)), response([])]);
  assert.deepEqual(report.records.map(value => value.readStatus), ['invalid_json', 'invalid_json', 'invalid_shape']);
  assert.equal(JSON.stringify(report).includes(PRIVATE), false);
  assert.ok(report.records.every(value => /^[a-f0-9]{64}$/.test(value.objectSha256)));
});

test('404 and HTTP errors do not consume private bodies, redirect results cannot escape fixed origin', async () => {
  let cancelled = 0;
  const body = {cancel() {cancelled++;}, getReader() {throw Error(PRIVATE);}};
  const {report, requests} = await inspect([{status:404, body}, {status:500, body},
    {status:200, redirected:true, url:`https://private.invalid/${PRIVATE}`, body}]);
  assert.deepEqual(report.records.map(value => value.readStatus), ['missing', 'unavailable', 'redirect_rejected']);
  assert.equal(cancelled, 3); assert.equal(requests.length, 3);
  assert.ok(report.limitations.includes('missing_failure_metadata_does_not_prove_no_failure'));
  assert.equal(JSON.stringify(report).includes(PRIVATE), false);
});

test('transport exceptions are sanitized and never retried', async () => {
  const {report, requests} = await inspect([new Error(`https://private.invalid/${PRIVATE}`), new Error(PRIVATE), new Error(PRIVATE)]);
  assert.deepEqual(report.records.map(value => value.readStatus), ['unavailable', 'unavailable', 'unavailable']);
  assert.equal(requests.length, 3); assert.equal(JSON.stringify(report).includes(PRIVATE), false);
});

test('one global deadline stops a stalled stream and prevents subsequent fixed reads', async () => {
  assert.equal(DEADLINE_MS, 20_000);
  const abort = new AbortController();
  let cancelled = 0;
  const stalled = {status:200, headers:new Headers(), body:{getReader() {
    return {read() {queueMicrotask(() => abort.abort()); return new Promise(() => {});}, cancel() {cancelled++;}, releaseLock() {}};
  }}};
  const {report, requests} = await inspect([stalled], {externalSignal:abort.signal});
  assert.equal(requests.length, 1); assert.equal(cancelled, 1);
  assert.deepEqual(report.records.map(value => value.readStatus), ['deadline', 'deadline', 'deadline']);
});

test('the same deadline also bounds a stalled GET before response headers', async () => {
  const abort = new AbortController();
  let requests = 0;
  const report = await readFixedSavedObjects({env:CREDENTIALS, now:() => NOW, externalSignal:abort.signal,
    fetcher() {requests++; queueMicrotask(() => abort.abort()); return new Promise(() => {});}});
  assert.equal(requests, 1);
  assert.deepEqual(report.records.map(value => value.readStatus), ['deadline', 'deadline', 'deadline']);
});

test('missing credentials and endpoint/proxy overrides fail before any fixed GET', async () => {
  let requests = 0;
  for (const env of [{}, {...CREDENTIALS, REGCLOUD_S3_ENDPOINT:'https://private.invalid'},
    {...CREDENTIALS, HTTPS_PROXY:PRIVATE}, {...CREDENTIALS, REGCLOUD_S3_ACCESS_KEY_ID:'bad\nvalue'}]) {
    await assert.rejects(readFixedSavedObjects({env, fetcher:() => {requests++; throw Error(PRIVATE);}}), /^Error: acty_reader_/);
  }
  assert.equal(requests, 0);
});

test('workflow has one push, reviewed source verification before credentials, fixed artifact and no deployment capability', () => {
  const text = fs.readFileSync(path.join(ROOT, SOURCE_PATHS[0]), 'utf8');
  assert.match(text, /branches: \[main\]/);
  assert.ok(text.includes("github.ref == 'refs/heads/main'"));
  assert.ok(text.includes("github.run_number == '1' && github.run_attempt == '1'"));
  assert.ok(text.includes('github.event.created == false && github.event.deleted == false'));
  assert.ok(text.includes('github.event.forced == false'));
  assert.ok(text.includes(`github.event.before == '${productionReader.BASE_SHA}'`));
  assert.ok(text.includes('github.event.head_commit.id == github.sha'));
  assert.doesNotMatch(text, /workflow_dispatch:|schedule:|workflow_run:|pull_request:|secrets: inherit|ssh|npm|pnpm|docker|environment: production/);
  assert.match(text, /permissions:\n  contents: read\n/);
  assert.match(text, /timeout-minutes: 3\n    environment: regcloud-staging/);
  assert.match(text, /fetch-depth: 2\n          persist-credentials: false/);
  assert.ok(text.indexOf('mjs --verify') < text.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.ok(text.indexOf('node --test ') < text.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.equal((text.match(/\$\{\{ secrets\./g) || []).length, 2);
  const readStart = text.indexOf('- name: Read only three fixed saved objects');
  const uploadStart = text.indexOf('- name: Preserve only sanitized saved-object evidence');
  for (const match of text.matchAll(/\$\{\{ secrets\./g)) assert.ok(match.index > readStart && match.index < uploadStart);
  assert.deepEqual([...text.matchAll(/uses: ([^\n]+)/g)].map(match => match[1]), [
    'actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683',
    'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020',
    'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02',
  ]);
  assert.match(text, /node-version: '24\.22\.3'/);
  assert.match(text, new RegExp(`path: ${REPORT_NAME.replaceAll('.', '\\.')}`));
  assert.equal((text.match(/mjs --run/g) || []).length, 1);
});
