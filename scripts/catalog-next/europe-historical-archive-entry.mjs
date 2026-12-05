import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const EUROPE_ARCHIVE_MARKER = '.github/market-runs/catalog-next-europe-historical-archive-observe.json';
export const EUROPE_ARCHIVE_OPERATION = 'observe-europe-historical-archive-v1';
export const EUROPE_ARCHIVE_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-historical-archive-observe.yml@refs/heads/main';
export const EUROPE_ARCHIVE_REPORT = 'catalog-next-europe-historical-archive-observation.json';

export function verifyEuropeArchiveInvocation({root = ROOT, environment = process.env} = {}) {
  if (environment.GITHUB_WORKFLOW_REF !== EUROPE_ARCHIVE_WORKFLOW || environment.GITHUB_JOB !== 'observe'
    || environment.GITHUB_EVENT_NAME !== 'push' || !/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? ''))
    throw Error('europe_archive_native_workflow');
  return verifyReadonlyInvocation({root, env: environment, markerPath: EUROPE_ARCHIVE_MARKER,
    operation: EUROPE_ARCHIVE_OPERATION});
}

export async function runEuropeNativeArchiveObservation({root = ROOT, environment = process.env,
  observe, clock = () => new Date().toISOString()} = {}) {
  const invocation = verifyEuropeArchiveInvocation({root, environment});
  const observer = observe ?? (await import('./europe-historical-archive-observer.mjs')).observeEuropeHistoricalArchive;
  if (typeof observer !== 'function') throw Error('europe_archive_native_module');
  const observation = await observer({environment});
  if (JSON.stringify(invocation) !== JSON.stringify(verifyEuropeArchiveInvocation({root, environment})))
    throw Error('europe_archive_native_source_changed');
  return {version: 1, kind: 'europe-historical-archive-native-observation-v1', invocation,
    runId: environment.GITHUB_RUN_ID, runAttempt: 1, availabilityScope: 'manifest_report_only',
    collectionStarted: false, publicationStarted: false, activated: false, observation, finishedAt: clock()};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || !['--verify', '--observe'].includes(process.argv[2]))
    throw Error('europe_archive_native_mode');
  if (process.argv[2] === '--verify') {
    process.stdout.write(JSON.stringify({kind: 'europe-historical-archive-native-invocation-v1',
      verified: true, ...verifyEuropeArchiveInvocation()}) + '\n');
  } else {
    const report = await runEuropeNativeArchiveObservation(), bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
    if (bytes.length > 65536) throw Error('europe_archive_native_report_size');
    await fs.writeFile(EUROPE_ARCHIVE_REPORT, bytes, {flag: 'wx', mode: 0o600});
    await fs.writeFile(EUROPE_ARCHIVE_REPORT + '.sha256',
      createHash('sha256').update(bytes).digest('hex') + '  ' + EUROPE_ARCHIVE_REPORT + '\n', {flag: 'wx', mode: 0o600});
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.observation?.passed !== true) process.exitCode = 1;
  }
}
