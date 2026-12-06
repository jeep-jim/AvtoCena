import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const EUROPE_SAVED_MARKER = '.github/market-runs/catalog-next-europe-saved-source-inspect.json';
export const EUROPE_SAVED_OPERATION = 'inspect-europe-exact-saved-sources-v1';
export const EUROPE_SAVED_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-saved-source-inspect.yml@refs/heads/main';
export const EUROPE_SAVED_REPORT = 'catalog-next-europe-saved-source-inspection.json';

export function verifyEuropeSavedSourceInvocation({root = ROOT, environment = process.env} = {}) {
  if (environment.GITHUB_WORKFLOW_REF !== EUROPE_SAVED_WORKFLOW || environment.GITHUB_JOB !== 'inspect'
    || environment.GITHUB_EVENT_NAME !== 'push' || !/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? ''))
    throw Error('europe_saved_native_workflow');
  return verifyReadonlyInvocation({root, env: environment, markerPath: EUROPE_SAVED_MARKER, operation: EUROPE_SAVED_OPERATION});
}

export async function runEuropeNativeSavedSourceInspection({root = ROOT, environment = process.env,
  inspect, clock = () => new Date().toISOString()} = {}) {
  const invocation = verifyEuropeSavedSourceInvocation({root, environment});
  const assertAuthority = async () => {
    if (JSON.stringify(invocation) !== JSON.stringify(verifyEuropeSavedSourceInvocation({root, environment})))
      throw Error('europe_saved_native_source_changed');
  };
  const observer = inspect ?? (await import('./europe-saved-source-inspector.mjs')).observeEuropeSavedSources;
  if (typeof observer !== 'function') throw Error('europe_saved_native_module');
  const inspection = await observer({environment, assertAuthority});
  await assertAuthority();
  return {version: 1, kind: 'europe-saved-source-native-inspection-v1', invocation,
    runId: environment.GITHUB_RUN_ID, runAttempt: 1, inspection, finishedAt: clock(),
    collectionStarted: false, publicationStarted: false, activated: false};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || !['--verify', '--inspect'].includes(process.argv[2])) throw Error('europe_saved_native_mode');
  if (process.argv[2] === '--verify') {
    process.stdout.write(JSON.stringify({kind: 'europe-saved-source-native-invocation-v1', verified: true,
      ...verifyEuropeSavedSourceInvocation()}) + '\n');
  } else {
    let report;
    try {report = await runEuropeNativeSavedSourceInspection();}
    catch (error) {report = {version: 1, kind: 'europe-saved-source-native-inspection-v1', passed: false,
      errorCode: /^(?:europe_saved|readonly_invocation)_[a-z0-9_]+$/.test(error?.message ?? '')
        ? error.message : 'europe_saved_native_failed', collectionStarted: false, publicationStarted: false, activated: false};}
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
    if (bytes.length > 65536) throw Error('europe_saved_native_report_size');
    await fs.writeFile(EUROPE_SAVED_REPORT, bytes, {flag: 'wx', mode: 0o600});
    await fs.writeFile(EUROPE_SAVED_REPORT + '.sha256', createHash('sha256').update(bytes).digest('hex')
      + '  ' + EUROPE_SAVED_REPORT + '\n', {flag: 'wx', mode: 0o600});
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.inspection?.passed !== true) process.exitCode = 1;
  }
}
