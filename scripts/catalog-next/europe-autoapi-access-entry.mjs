import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const EUROPE_AUTOAPI_ACCESS_MARKER = '.github/market-runs/catalog-next-europe-autoapi-access.json';
export const EUROPE_AUTOAPI_ACCESS_OPERATION = 'observe-europe-autoapi-v2-access-v1';
export const EUROPE_AUTOAPI_ACCESS_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-autoapi-access.yml@refs/heads/main';
export const EUROPE_AUTOAPI_ACCESS_REPORT = 'catalog-next-europe-autoapi-access-observation.json';

export function verifyEuropeAutoApiAccessInvocation({root = ROOT, environment = process.env} = {}) {
  if (environment.GITHUB_WORKFLOW_REF !== EUROPE_AUTOAPI_ACCESS_WORKFLOW
    || environment.GITHUB_JOB !== 'observe' || environment.GITHUB_EVENT_NAME !== 'push'
    || !/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? '')) {
    throw Error('europe_autoapi_access_native_workflow');
  }
  return verifyReadonlyInvocation({root, env: environment,
    markerPath: EUROPE_AUTOAPI_ACCESS_MARKER, operation: EUROPE_AUTOAPI_ACCESS_OPERATION});
}

export async function runEuropeAutoApiAccessObservation({root = ROOT, environment = process.env,
  observe, clock = () => new Date().toISOString()} = {}) {
  // Verify the exact reviewed source before reading the existing credential.
  const invocation = verifyEuropeAutoApiAccessInvocation({root, environment});
  const present = key => typeof environment[key] === 'string' && environment[key].trim().length > 0;
  if (['HTTP_PROXY', 'http_proxy', 'HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy',
    'NODE_EXTRA_CA_CERTS', 'NODE_OPTIONS'].some(present)
    || environment.NODE_USE_ENV_PROXY === '1' || environment.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw Error('europe_autoapi_access_native_transport_environment');
  }
  const observer = observe ?? (await import('./europe-autoapi-access-observer.mjs')).observeEuropeAutoApiAccess;
  if (typeof observer !== 'function') throw Error('europe_autoapi_access_native_module');
  // One configured credential, selected once by the existing supplier's workflow convention.
  // No key rotation or alternate credential after a refusal.
  const observation = await observer({apiKey: environment.AUTO_API_EXISTING_KEY});
  const following = verifyEuropeAutoApiAccessInvocation({root, environment});
  if (JSON.stringify(invocation) !== JSON.stringify(following)) {
    throw Error('europe_autoapi_access_native_source_changed');
  }
  return {
    version: 1, kind: 'europe-autoapi-access-native-observation-v1',
    invocation, runId: environment.GITHUB_RUN_ID, runAttempt: 1,
    nodeVersion: process.versions.node, market: 'europe', provider: 'auto_api',
    platform: 'mobilede', apiVersion: 'v2', purpose: 'existing-credential-filter-access',
    sourceCompleteness: false, listingFreshnessVerified: false,
    marketCollectionStarted: false, marketStateWrites: 0, storageWrites: 0,
    hostRequests: 0, publicSiteRequests: 0, mobileDeRequests: 0,
    accountChanges: 0, subscriptionChanges: 0, publicationWrites: 0, activated: false,
    observation, finishedAt: clock(),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3 || !['--verify', '--observe'].includes(process.argv[2])) {
      throw Error('europe_autoapi_access_native_mode');
    }
    if (process.argv[2] === '--verify') {
      process.stdout.write(JSON.stringify({kind: 'europe-autoapi-access-native-invocation-v1',
        verified: true, ...verifyEuropeAutoApiAccessInvocation()}) + '\n');
    } else {
      const report = await runEuropeAutoApiAccessObservation();
      const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
      if (bytes.length > 16384) throw Error('europe_autoapi_access_native_report_size');
      await fs.writeFile(EUROPE_AUTOAPI_ACCESS_REPORT, bytes, {flag: 'wx', mode: 0o600});
      await fs.writeFile(EUROPE_AUTOAPI_ACCESS_REPORT + '.sha256',
        createHash('sha256').update(bytes).digest('hex') + '  ' + EUROPE_AUTOAPI_ACCESS_REPORT + '\n',
        {flag: 'wx', mode: 0o600});
      process.stdout.write(JSON.stringify(report) + '\n');
      if (report.observation?.passed !== true) process.exitCode = 1;
    }
  } catch {
    // Never print a thrown transport/configuration exception that might contain a key.
    process.stderr.write('europe_autoapi_access_native_failed\n');
    process.exitCode = 1;
  }
}
