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
export const KOREA_OBSOLETE_IMAGES_CLEANUP = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938',
  workflow: '.github/workflows/catalog-next-korea-obsolete-images-cleanup.yml',
  marker: '.github/market-runs/catalog-next-korea-obsolete-images-cleanup.json',
  operation: 'remove-reviewed-korea-obsolete-images-v1',
  report: 'catalog-next-korea-obsolete-images-cleanup-report.json',
  python: 'scripts/catalog-next/korea-obsolete-images-cleanup.py', pythonSha256: '1fcbc7412fa81d8597e1aea881c80f8ada5eed560492f70c9fb9178980038169',
  host: 'scripts/catalog-next/release-host.py', hostSha256: '6b7deffcbf3fe86faa039d8e235e9a3c5595ea7585beb777322e47d28252a36d',
  policy: 'scripts/regcloud-release-retention.py', policySha256: 'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366',
  state: 'scripts/catalog-next/china-state.mjs', stateSha256: 'fde7c47ab4878c042332336aeb760b4e7456c3dac95495d4fc16b2b48657fa4c',
  markerVerifier: 'scripts/lib/readonly-marker-invocation.mjs', markerVerifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts', knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  planSha256: '7d7b9a162dfb219cacf72a5fbc792ab2da74742dcbb7c7d14b13778aae0a4ca8',
  inventoryReportSha256: '7b0524d4ef07a640adb26e0b47795d2c43de019f2af65b6be385691016b59f62',
  current: 'a2305966a5144be2aa3410a3826520bc63b785d4', rollback: 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  currentImage: 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540',
  rollbackImage: 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  currentReceiptSha256: 'dbb0bbdc9dfc7ab1b202a4dbdaaf38da993eaf8092109659f1914358d86c46df',
  rollbackReceiptSha256: 'd1e993118272be18b1123d6a71565857c5e8298c1c2eadce76b4035559ba3337',
  generation: 'gen_china_46910850542_1', manifest: '74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6',
  leaseMs: 15 * 60000, operationMs: 12 * 60000, sessionMs: 510000, messageMs: 120000,
  messageBytes: 2 * 1024 * 1024, replyBytes: 65536, outputBytes: 2 * 1024 * 1024,
});
const freeze = value => value && typeof value === 'object'
  ? Object.freeze(Array.isArray(value) ? value.map(freeze) : Object.fromEntries(Object.entries(value).map(([key, child]) => [key, freeze(child)]))) : value;
export const KOREA_OBSOLETE_IMAGES_TARGETS = freeze([
  {
    "id": "sha256:349216b80a83a258f9f60fb8b52efb9d0e9d5f7003ef281bf7b02840f25e02a9",
    "runtimeSha": "a4f23e648d3de2a8a23c9a16942a286b91bb39b4",
    "sizeBytes": 258586740,
    "tagCount": 1,
    "digestCount": 1,
    "tagsSha256": "196c996d85d6b5ee40385a79376a51cad4dcc76e1ef6983321622662ff70aad0",
    "digestsSha256": "a6381cfe40c3a7f142ab8c6e4c7301ad3e44a40e285e8a2deb21337c22b85c5f",
    "history": [
      {
        "attemptHash": "417d8bc8a3e87b36",
        "outcome": "rolled_back",
        "generationId": "gen_china_45875678028_1",
        "generationManifestSha256": "58263ea4dc5642c9ff6f544830e9d3536ba702fb729a7a8c33b049b70b737038",
        "proofSha256": {
          "PLAN.json": "587a4b2853b5f3542cd229e5336c913015f5f42e68a1b287461b2c94506d38e6",
          "ROLLED_BACK.json": "4ad4653a70a23f86bc0ba77bfa08b336d3bd9d9a3a8f2bc0107067ea965165db",
          "FAILED_CODE_CLEANUP.json": "2b316d7334afe21911f6468286a62df9746be0a657a2889485ed4592fd992657"
        },
        "retainedRuntimeSha": "a5ca426eec2663eb17c2df69fe2bfed46e2b8740",
        "retainedImageId": "sha256:7fabcde790be0cb6d2549b646178d39ddc235c9fb1def8b66df48f7296d81647"
      }
    ]
  },
  {
    "id": "sha256:5a2b257b33deb80b3e81d30764f820cc14db3e06bacf935d07e1ca5c6e8ad3c8",
    "runtimeSha": "0f624d72525567d9593af5a813f5e878814193b2",
    "sizeBytes": 258583490,
    "tagCount": 1,
    "digestCount": 1,
    "tagsSha256": "2ec50eaf028a31d232d978bde1d84d4d57078f909fa0c01f29040ee38234b93f",
    "digestsSha256": "1dc346795978f48fc1d568bf7f8a32dd4a6057bf790019faac79e0e34af5a617",
    "history": [
      {
        "attemptHash": "6260333cd15764a2",
        "outcome": "rolled_back",
        "generationId": "gen_china_45875678028_1",
        "generationManifestSha256": "58263ea4dc5642c9ff6f544830e9d3536ba702fb729a7a8c33b049b70b737038",
        "proofSha256": {
          "PLAN.json": "eb51ce15abba8ff3f21a7300c59613fa6c98f8a5bf20322c67f7361d268004d7",
          "ROLLED_BACK.json": "0319c982581bce1423317b0405d67a16dff434ac07fc67c532d6112fe28e6818",
          "FAILED_CODE_CLEANUP.json": "fef762a3c8de4e4be753d7e90d812edab593577422837ebc435d889493e32f13"
        },
        "retainedRuntimeSha": "a5ca426eec2663eb17c2df69fe2bfed46e2b8740",
        "retainedImageId": "sha256:7fabcde790be0cb6d2549b646178d39ddc235c9fb1def8b66df48f7296d81647"
      }
    ]
  },
  {
    "id": "sha256:67b7d640bf530e676668f7bd32cd44bcdbdd41fd01db873b1e776860da04ebcc",
    "runtimeSha": "cda60b0cd5967f3fc8ff5c90d0f28dd8e8dd8dec",
    "sizeBytes": 258666553,
    "tagCount": 1,
    "digestCount": 1,
    "tagsSha256": "cfb26d26d8fb9c3a879164b51c70d5680cbcd642b7b1a7bae4bdd364b9ecdbce",
    "digestsSha256": "fdfd7ed9e861a335e54b7428fe0008ea24d934ec606bdb4e8492f3efc5dfa07c",
    "history": [
      {
        "attemptHash": "a5e5ff5ed62c7e9f",
        "outcome": "rolled_back",
        "generationId": "gen_china_46077223993_1",
        "generationManifestSha256": "bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7",
        "proofSha256": {
          "PLAN.json": "4d69720018ef3d9c746d115e367594f4a01d7b6cb6f0d3690fa96493c86208de",
          "ROLLED_BACK.json": "dc6af0f3ba0309d761683d1285b8f4aff8f7c019ba06d54fd3dfa4da4379863e",
          "FAILED_CODE_CLEANUP.json": "d9bdbc50f1aa1fb8419f716202e73651f95e45107fe6235846c65ce3123c4641"
        },
        "retainedRuntimeSha": "5b1e513dc9af3735e3b757c6fe7da763aa92837e",
        "retainedImageId": "sha256:164288e7d6f3836982d440e255727a7bcfa566b2c98acd54f31e0e0f724540d6"
      }
    ]
  },
  {
    "id": "sha256:864996bf09477b19c3939c52605b0459dfc1d17620f766f3f700aead79c99514",
    "runtimeSha": "92f3b904fbc6f58059d30b41361bc3867e9cded2",
    "sizeBytes": 258649528,
    "tagCount": 1,
    "digestCount": 1,
    "tagsSha256": "cab9e717835dc2b0931341278f3f485b7c4e8d43b8f3bd96d1cac4853da9c19b",
    "digestsSha256": "b00f95dd3053f684156833e5dfe32da05094ee2c5e87bed4a5e9b5b80354e216",
    "history": [
      {
        "attemptHash": "641ffada98410d78",
        "outcome": "rolled_back",
        "generationId": "gen_china_46077223993_1",
        "generationManifestSha256": "bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7",
        "proofSha256": {
          "PLAN.json": "d82f96ff930019044380ac131ef2eb55260ef3c644107e0d481555052cda1072",
          "ROLLED_BACK.json": "af680d877d838e5e9825ad43957b7c7ede31bb1c8296ae0b2e694019d3341ed3",
          "FAILED_CODE_CLEANUP.json": "bde59103fbedef5fb6bb13ac99333a10da99676b9a5c339fa583f1b03dc2e62b"
        },
        "retainedRuntimeSha": "5b1e513dc9af3735e3b757c6fe7da763aa92837e",
        "retainedImageId": "sha256:164288e7d6f3836982d440e255727a7bcfa566b2c98acd54f31e0e0f724540d6"
      }
    ]
  },
  {
    "id": "sha256:8ae738b860228534707b17eccf40c57163bd5e08c9aee0aa9cea2a2bd9c9fd6a",
    "runtimeSha": "36c7ea726e7f070d10dbc65afc6538f13c0c1a24",
    "sizeBytes": 258507305,
    "tagCount": 1,
    "digestCount": 1,
    "tagsSha256": "43899b5f6d57fcd8f6754c4f96bf3fde7813a5351ccc82b8ae00f62cd500550a",
    "digestsSha256": "f31e49fd411d12b7770f5531eeadaefb2d592101321c6787436bfbedea3f433a",
    "history": [
      {
        "attemptHash": "d568f2e24271cb73",
        "outcome": "accepted",
        "generationId": "gen_china_45655051136_1",
        "generationManifestSha256": "6711203fb59a70c99cda3c725eb4ee70654142b1871b0784516209d2903c0b8d",
        "proofSha256": {
          "PLAN.json": "dc417eb79f5590df220b4fd9b2c8aab45e0a3d893f65d4c5eda8de2ea84e3114",
          "ACCEPTED.json": "ebef946f0e4cb0650be8931a86cc045958004c93a89af1e26bbaf42837a600d3"
        },
        "retainedRuntimeSha": "d536c1547c4d82a339ed68ced7d8503f09b6810b",
        "retainedImageId": "sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009"
      }
    ]
  },
  {
    "id": "sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009",
    "runtimeSha": "d536c1547c4d82a339ed68ced7d8503f09b6810b",
    "sizeBytes": 258499964,
    "tagCount": 1,
    "digestCount": 1,
    "tagsSha256": "6bc5fbfe249218c4ee3ee53a2fa22bcadadd9c3ccb369f9e23efbc43211b1985",
    "digestsSha256": "8ae482c167a9daa22d75b10852610c434087d2df6e866f23ecee57dcf02a5881",
    "history": [
      {
        "attemptHash": "0ddc276f85ea2d45",
        "outcome": "accepted",
        "generationId": "gen_china_45369451603_1",
        "generationManifestSha256": "d5745797cc162b82e0c0f0b1f49fef65f18f0d6649666562337183b18084dd75",
        "proofSha256": {
          "PLAN.json": "48d94f93a7998b7af275cae1c76afa775d5744a9581dba0694cad0170324f621",
          "ACCEPTED.json": "87d3bdf6648c2122e7f6916673006d98997b4069875362206c91c90b0ea91369"
        },
        "retainedRuntimeSha": null,
        "retainedImageId": null
      },
      {
        "attemptHash": "6126db9e94c745c1",
        "outcome": "accepted",
        "generationId": "gen_china_45655051136_1",
        "generationManifestSha256": "6711203fb59a70c99cda3c725eb4ee70654142b1871b0784516209d2903c0b8d",
        "proofSha256": {
          "PLAN.json": "32c060600be1799350af87f7a47897e935eebf6dac4a32dfd10891a1061174b3",
          "ACCEPTED.json": "e4c05aa966fe34d21d411b8274af6c27e25a033950a3e353779f9599c08b7014"
        },
        "retainedRuntimeSha": "d536c1547c4d82a339ed68ced7d8503f09b6810b",
        "retainedImageId": "sha256:f36ebf373120f0a520d2c1af75ff395fba14383e9955c348193eac5e70846009"
      }
    ]
  }
]);
const P = KOREA_OBSOLETE_IMAGES_CLEANUP, TARGETS = KOREA_OBSOLETE_IMAGES_TARGETS;
const PREFIX = 'korea_obsolete_images_cleanup_', SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/, ID = /^[1-9]\d{0,19}$/;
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
  'target_history', 'history_bound', 'history_match', 'history_pending', 'history_proof', 'history_plan',
  'history_outcome', 'history_previous', 'history_rollback', 'history_cleanup', 'history_acceptance', 'history_manifest', 'history_file_scope',
  'target_container_reference', 'target_bulk_present', 'target_upload_present', 'ingress_changed',
  'container_changed', 'image_changed', 'proof_changed', 'sequence', 'delete_reply', 'finish', 'source',
  'arguments', 'deadline', 'bootstrap', 'resolved_state', 'host_failed']);
export function koreaObsoleteImagesCleanupSafeError(error) {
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
  for (const file of [P.workflow, 'scripts/catalog-next/korea-obsolete-images-cleanup-entry.mjs',
    'tests/catalog-next-korea-obsolete-images-cleanup.test.mjs', 'tests/catalog-next-korea-obsolete-images-cleanup.test.py'])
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
export async function verifyKoreaObsoleteImagesCleanupCi(sourceSha, {environment = process.env, fetcher = globalThis.fetch} = {}) {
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
export async function verifyKoreaObsoleteImagesCleanupInvocation({root = ROOT, environment = process.env, fetcher = globalThis.fetch} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_WORKFLOW_REF === P.repository + '/' + P.workflow + '@refs/heads/main'
    && environment.GITHUB_JOB === 'cleanup' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_RUN_ATTEMPT === '1' && ID.test(environment.GITHUB_RUN_ID ?? ''), 'invocation');
  const pinned = sources(root);
  const invocation = verifyReadonlyInvocation({root, env: environment, markerPath: P.marker, operation: P.operation});
  let plan;
  try { plan = JSON.parse(execFileSync('/usr/bin/python3', ['-I', '-B', '-c', pinned.python, '--verify-targets'],
    {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000, maxBuffer: 65536, env: {PATH: '/usr/bin:/bin'}})); }
  catch { throw Error(PREFIX + 'plan'); }
  need(equal(plan, {imagesPlanned: 6, planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256,
    hostSourceSha256: P.hostSha256, policySourceSha256: P.policySha256}), 'plan');
  return {...invocation, planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256,
    requiredCi: await verifyKoreaObsoleteImagesCleanupCi(invocation.approvedSourceSha, {environment, fetcher})};
}
export function verifyKoreaObsoleteImagesCleanupPublication(view) {
  need(inspectChinaPublicationState(view).status === 'resolved' && view.accepted.found && view.intent.found, 'state');
  const accepted = view.accepted.value, intent = view.intent.value;
  const {proof: _proof, ...candidate} = accepted.current ?? {};
  need(accepted.pending === null && accepted.current?.runtimeSha === P.current && accepted.current?.imageId === P.currentImage
    && accepted.current.generationId === P.generation && accepted.current.generationManifestSha256 === P.manifest
    && accepted.current.proof?.hostReceiptSha256 === P.currentReceiptSha256
    && accepted.rollback?.runtimeSha === P.rollback && accepted.rollback?.imageId === P.rollbackImage
    && accepted.rollback.generationId === P.generation && accepted.rollback.generationManifestSha256 === P.manifest
    && accepted.rollback.proof?.hostReceiptSha256 === P.rollbackReceiptSha256
    && intent.status === 'committed' && intent.transition === 'code-update' && intent.resolution?.kind === 'accepted'
    && intent.resolution.hostReceiptSha256 === P.currentReceiptSha256
    && equal(candidate, intent.candidate) && intent.previous.found
    && equal(accepted.rollback, intent.previous.value.current)
    && accepted.revision === intent.previous.value.revision + 2
    && accepted.commit.nonce === intent.nonce
    && accepted.commit.intentSha256 === hash(JSON.stringify(ordered({...intent, status: 'pending', resolution: null})))
    && accepted.commit.previousETag === intent.previous.etag
    && accepted.commit.previousStateSha256 === intent.previous.sha256, 'state');
}
export function koreaObsoleteImagesLeaseOnlyStorage(storage) {
  return Object.freeze({assertPrivateBucket: () => storage.assertPrivateBucket(),
    read(name) { need(['accepted', 'intent', 'lease'].includes(name), 'lease_read_scope'); return storage.read(name); },
    compareAndSwap(name, previous, value) { need(name === 'lease', 'lease_write_scope'); return storage.compareAndSwap(name, previous, value); }});
}
function envelope(value, kind) {
  need(record(value) && value.kind === kind && value.planSha256 === P.planSha256
    && value.inventoryReportSha256 === P.inventoryReportSha256 && value.containersPreserved === 4 && value.otherImagesPreserved === 6
    && value.currentHealthVerified === true && value.containersUnchanged === true, 'reply');
}
export function checkedKoreaObsoleteImagesPrepared(value) {
  envelope(value, 'korea-obsolete-images-prepared-v1');
  need(value.imagesPlanned === 6 && equal(value.targets, TARGETS) && integer(value.diskFreeBytesBefore)
    && Object.keys(value).sort().join(',') === 'containersPreserved,containersUnchanged,currentHealthVerified,diskFreeBytesBefore,imagesPlanned,inventoryReportSha256,kind,otherImagesPreserved,planSha256,targets', 'preparation');
  return structuredClone(value);
}
function disk(value) {
  need(integer(value.diskFreeBytesBefore) && integer(value.diskFreeBytesAfter) && Number.isSafeInteger(value.measuredFreeBytesChange)
    && value.measuredFreeBytesChange === value.diskFreeBytesAfter - value.diskFreeBytesBefore, 'reply');
}
export function checkedKoreaObsoleteImagesStep(value, index) {
  envelope(value, 'korea-obsolete-images-removed-v1'); disk(value);
  need(integer(index) && index < TARGETS.length && value.index === index && value.imageId === TARGETS[index].id && Object.keys(value).sort().join(',') ===
    'containersPreserved,containersUnchanged,currentHealthVerified,diskFreeBytesAfter,diskFreeBytesBefore,imageId,index,inventoryReportSha256,kind,measuredFreeBytesChange,otherImagesPreserved,planSha256', 'step');
  return structuredClone(value);
}
export function checkedKoreaObsoleteImagesResult(value) {
  envelope(value, 'korea-obsolete-images-result-v1'); disk(value);
  need(value.completed === true && equal(value.imagesRemoved, TARGETS.map(row => row.id)) && value.liveRuntimeSha === P.current
    && value.rollbackRuntimeSha === P.rollback && value.generationId === P.generation
    && ['containersDeleted', 'filesDeleted', 'volumesDeleted', 'acceptedStateWrites', 'intentStateWrites'].every(key => value[key] === 0)
    && Object.keys(value).sort().join(',') === 'acceptedStateWrites,completed,containersDeleted,containersPreserved,containersUnchanged,currentHealthVerified,diskFreeBytesAfter,diskFreeBytesBefore,filesDeleted,generationId,imagesRemoved,intentStateWrites,inventoryReportSha256,kind,liveRuntimeSha,measuredFreeBytesChange,otherImagesPreserved,planSha256,rollbackRuntimeSha,volumesDeleted', 'result');
  return structuredClone(value);
}
export function checkedKoreaObsoleteImagesFailure(value, phase, knownRemoved) {
  need(record(value) && Object.keys(value).sort().join(',') === 'errorCode,imagesRemoved,inventoryReportSha256,kind,phase,planSha256,uncertain'
    && value.kind === 'korea-obsolete-images-error-v1' && value.phase === phase && ['prepare', 'remove', 'finish'].includes(phase)
    && value.planSha256 === P.planSha256 && value.inventoryReportSha256 === P.inventoryReportSha256
    && typeof value.uncertain === 'boolean' && integer(value.imagesRemoved) && value.imagesRemoved <= TARGETS.length
    && value.imagesRemoved >= knownRemoved && (phase !== 'remove' || value.imagesRemoved <= knownRemoved + 1) && (phase !== 'prepare' || value.imagesRemoved === 0 && !value.uncertain)
    && (phase !== 'finish' || value.imagesRemoved === TARGETS.length) && typeof value.errorCode === 'string' && value.errorCode.length <= 180, 'reply');
  const suffix = value.errorCode.startsWith(PREFIX) ? value.errorCode.slice(PREFIX.length) : '';
  need(HOST_ERRORS.has(suffix) || /^china_host_[a-z0-9_]{1,140}$/.test(value.errorCode), 'reply');
  return {phase, imagesRemoved: value.imagesRemoved, uncertain: value.uncertain,
    errorCode: HOST_ERRORS.has(suffix) ? suffix : 'host_failed'};
}

/** Fixed host and fixed reviewed source only. The bounded channel never logs raw output. */
export async function openKoreaObsoleteImagesCleanupSession({root = ROOT, environment = process.env, source = sources(root), spawnProcess = spawn} = {}) {
  need(typeof environment.SSH_PRIVATE_KEY === 'string' && environment.SSH_PRIVATE_KEY.length > 0
    && environment.SSH_PRIVATE_KEY.length <= 32768 && typeof environment.RUNNER_TEMP === 'string', 'credentials');
  const directory = await fsp.mkdtemp(path.join(await fsp.realpath(environment.RUNNER_TEMP), 'korea-obsolete-images-'));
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
export async function runKoreaObsoleteImagesCleanup({root = ROOT, environment = process.env, fetcher = globalThis.fetch,
  now = () => new Date().toISOString(), capabilities = {}} = {}) {
  const start = Date.parse(now()), deadline = start + P.operationMs;
  need(Number.isFinite(start), 'deadline');
  const checkTime = () => need(Date.parse(now()) < deadline, 'deadline');
  const boundedFetch = (url, options = {}) => { checkTime(); return fetcher(url, {...options,
    signal: AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(Math.max(1, deadline - Date.parse(now())))])}); };
  const cap = {verifyInvocation: verifyKoreaObsoleteImagesCleanupInvocation, readSources: sources,
    createStorage: createChinaStateStorage, openSession: openKoreaObsoleteImagesCleanupSession,
    writeReport: report => fsp.writeFile(path.join(root, P.report), JSON.stringify(report, null, 2) + '\n', {mode: 0o600, flag: 'wx'}), ...capabilities};
  const invocation = await cap.verifyInvocation({root, environment, fetcher: boundedFetch});
  checkTime();
  const storage = koreaObsoleteImagesLeaseOnlyStorage(cap.createStorage({environment, fetcher: boundedFetch}));
  const state = createChinaState({storage, now}), owner = {runId: environment.GITHUB_RUN_ID, attempt: environment.GITHUB_RUN_ATTEMPT, revision: invocation.sourceSha};
  const nonce = randomBytes(16).toString('hex');
  const report = {version: 1, kind: 'korea-obsolete-images-cleanup-v1', invocation, completed: false,
    planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256, imagesRemoved: [], steps: [],
    leaseRelease: 'not_acquired', sourceRequests: 0, generationWrites: 0, acceptedStateWrites: 0, intentStateWrites: 0};
  let expected, lease, session, attemptedAcquire = false, uncertain = false, failure;
  const pair = async () => { checkTime(); const [accepted, intent] = await Promise.all([state.read('accepted'), state.read('intent')]); return {accepted, intent}; };
  const authority = async () => {
    checkTime(); const before = await state.read('lease');
    need(same(before, lease) && before.value?.status === 'held' && Date.parse(before.value.expiresAt) > Date.parse(now()), 'lease_lost');
    const view = await pair(); verifyKoreaObsoleteImagesCleanupPublication(view);
    need(same(view.accepted, expected.accepted) && same(view.intent, expected.intent), 'state_changed');
    const after = await state.read('lease'); checkTime();
    need(same(after, lease) && after.value?.status === 'held' && Date.parse(after.value.expiresAt) > Date.parse(now()), 'lease_lost');
    return {publicationState: view, lease};
  };
  const call = async (payload, phase, checker) => {
    checkTime(); uncertain = true;
    const raw = await session.call(payload);
    if (raw?.kind === 'korea-obsolete-images-error-v1') {
      report.hostFailure = checkedKoreaObsoleteImagesFailure(raw, phase, report.imagesRemoved.length);
      uncertain = report.hostFailure.uncertain;
      throw Error(PREFIX + 'reply');
    }
    const result = checker(raw); uncertain = false; return result;
  };
  try {
    need((await storage.assertPrivateBucket())?.verified === true, 'privacy');
    expected = await pair(); verifyKoreaObsoleteImagesCleanupPublication(expected);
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
        policySourceSha256: P.policySha256, authority: initialAuthority}, 'prepare', checkedKoreaObsoleteImagesPrepared);
      for (let index = 0; index < TARGETS.length; index++) {
        const step = await call({action: 'remove', index, authority: await authority()}, 'remove',
          value => checkedKoreaObsoleteImagesStep(value, index));
        report.steps.push(step); report.imagesRemoved.push(step.imageId);
      }
      const result = await call({action: 'finish', authority: await authority()}, 'finish', checkedKoreaObsoleteImagesResult);
      need(result.diskFreeBytesBefore === report.plan.diskFreeBytesBefore, 'result');
      uncertain = true; await session.finish(); uncertain = false;
      await authority(); report.result = result; report.completed = true; report.status = 'completed';
    }
  } catch (error) { failure = error; report.status = 'failed'; report.errorCode = koreaObsoleteImagesCleanupSafeError(error); }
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
    const report = process.argv[2] === '--verify' ? await verifyKoreaObsoleteImagesCleanupInvocation() : await runKoreaObsoleteImagesCleanup();
    process.stdout.write(JSON.stringify(report) + '\n');
  } catch (error) { process.stderr.write(koreaObsoleteImagesCleanupSafeError(error) + '\n'); process.exitCode = 1; }
}
