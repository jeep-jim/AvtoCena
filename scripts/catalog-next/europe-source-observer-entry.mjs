import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const EUROPE_OBSERVER_MARKER = '.github/market-runs/catalog-next-europe-source-observe.json';
export const EUROPE_OBSERVER_OPERATION = 'observe-europe-mobile-source-v1';
export const EUROPE_OBSERVER_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-source-observe.yml@refs/heads/main';
export const EUROPE_OBSERVER_REPORT = 'catalog-next-europe-source-observation.json';
export const EUROPE_OBSERVER_CONFIG = Object.freeze({
  version: 1, purpose: 'access-schema-only', sourceId: 'mobile_de_open', marketSelection: null,
});

/** A separate marker authorizes only one diagnostic SRP request. It cannot
 * launch a collection, mutate market state, or install a runtime. */
export function verifyEuropeObserverInvocation({root = ROOT, environment = process.env} = {}) {
  if (environment.GITHUB_WORKFLOW_REF !== EUROPE_OBSERVER_WORKFLOW
    || environment.GITHUB_JOB !== 'observe' || environment.GITHUB_EVENT_NAME !== 'push'
    || !/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? '')) {
    throw Error('europe_source_observer_native_workflow');
  }
  return verifyReadonlyInvocation({root, env: environment,
    markerPath: EUROPE_OBSERVER_MARKER, operation: EUROPE_OBSERVER_OPERATION});
}

export async function runEuropeNativeObservation({root = ROOT, environment = process.env,
  observe, clock = () => new Date().toISOString()} = {}) {
  // Verify before loading the network-capable observer or invoking its callback.
  const invocation = verifyEuropeObserverInvocation({root, environment});
  const observer = observe ?? (await import('./europe-source-observer.mjs')).runEuropeSourceObserver;
  if (typeof observer !== 'function') throw Error('europe_source_observer_native_module');
  const observation = await observer({config: EUROPE_OBSERVER_CONFIG});
  const following = verifyEuropeObserverInvocation({root, environment});
  if (JSON.stringify(invocation) !== JSON.stringify(following)) {
    throw Error('europe_source_observer_native_source_changed');
  }
  return {
    version: 1, kind: 'europe-source-native-observation-v1',
    invocation, runId: environment.GITHUB_RUN_ID, runAttempt: 1,
    market: 'europe', sourceId: 'mobile_de_open', purpose: 'access-schema-only',
    notMarketSelection: true, sourceCompleteness: false,
    marketCollectionStarted: false, marketStateWrites: 0, storageWrites: 0,
    hostRequests: 0, publicSiteRequests: 0, activated: false,
    observation, finishedAt: clock(),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || !['--verify', '--observe'].includes(process.argv[2])) {
    throw Error('europe_source_observer_native_mode');
  }
  if (process.argv[2] === '--verify') {
    process.stdout.write(JSON.stringify({kind: 'europe-source-observer-native-invocation-v1',
      verified: true, ...verifyEuropeObserverInvocation()}) + '\n');
  } else {
    const report = await runEuropeNativeObservation();
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
    if (bytes.length > 65536) throw Error('europe_source_observer_native_report_size');
    await fs.writeFile(EUROPE_OBSERVER_REPORT, bytes, {flag: 'wx', mode: 0o600});
    await fs.writeFile(EUROPE_OBSERVER_REPORT + '.sha256',
      createHash('sha256').update(bytes).digest('hex') + '  ' + EUROPE_OBSERVER_REPORT + '\n',
      {flag: 'wx', mode: 0o600});
    process.stdout.write(JSON.stringify(report) + '\n');
    // The observer owns the result contract; a blocked/invalid response is
    // evidence of this one failed access sample, never of an empty market.
    if (report.observation?.passed !== true) process.exitCode = 1;
  }
}
