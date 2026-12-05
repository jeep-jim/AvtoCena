import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const EUROPE_ADMIN_MARKER = '.github/market-runs/catalog-next-europe-admin-state-observe.json';
export const EUROPE_ADMIN_OPERATION = 'observe-europe-admin-state-v1';
export const EUROPE_ADMIN_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-admin-state-observe.yml@refs/heads/main';
export const EUROPE_ADMIN_REPORT = 'catalog-next-europe-admin-state-observation.json';

/** Approves only a read of fixed saved admin state, never an importer or toggle. */
export function verifyEuropeAdminInvocation({root = ROOT, environment = process.env} = {}) {
  if (environment.GITHUB_WORKFLOW_REF !== EUROPE_ADMIN_WORKFLOW
    || environment.GITHUB_JOB !== 'observe' || environment.GITHUB_EVENT_NAME !== 'push'
    || !/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? '')) {
    throw Error('europe_admin_native_workflow');
  }
  return verifyReadonlyInvocation({root, env: environment,
    markerPath: EUROPE_ADMIN_MARKER, operation: EUROPE_ADMIN_OPERATION});
}

export async function runEuropeNativeAdminObservation({root = ROOT, environment = process.env,
  observe, clock = () => new Date().toISOString()} = {}) {
  const invocation = verifyEuropeAdminInvocation({root, environment});
  const observer = observe ?? (await import('./europe-admin-state-observer.mjs')).observeEuropeAdminState;
  if (typeof observer !== 'function') throw Error('europe_admin_native_module');
  const observation = await observer({environment});
  const following = verifyEuropeAdminInvocation({root, environment});
  if (JSON.stringify(invocation) !== JSON.stringify(following)) throw Error('europe_admin_native_source_changed');
  return {version: 1, kind: 'europe-admin-state-native-observation-v1',
    invocation, runId: environment.GITHUB_RUN_ID, runAttempt: 1, market: 'europe',
    savedAdminStateOnly: true, providerHealthChecked: false,
    collectionStarted: false, settingsChanged: false, activated: false,
    observation, finishedAt: clock()};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || !['--verify', '--observe'].includes(process.argv[2])) {
    throw Error('europe_admin_native_mode');
  }
  if (process.argv[2] === '--verify') {
    process.stdout.write(JSON.stringify({kind: 'europe-admin-state-native-invocation-v1',
      verified: true, ...verifyEuropeAdminInvocation()}) + '\n');
  } else {
    const report = await runEuropeNativeAdminObservation();
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
    if (bytes.length > 65536) throw Error('europe_admin_native_report_size');
    await fs.writeFile(EUROPE_ADMIN_REPORT, bytes, {flag: 'wx', mode: 0o600});
    await fs.writeFile(EUROPE_ADMIN_REPORT + '.sha256',
      createHash('sha256').update(bytes).digest('hex') + '  ' + EUROPE_ADMIN_REPORT + '\n',
      {flag: 'wx', mode: 0o600});
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.observation?.passed !== true) process.exitCode = 1;
  }
}
