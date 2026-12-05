import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const EUROPE_ADAPTER_REQUEST_MARKER = '.github/market-runs/catalog-next-europe-adapter-request.json';
export const EUROPE_ADAPTER_REQUEST_OPERATION = 'observe-europe-adapter-request-v1';
export const EUROPE_ADAPTER_REQUEST_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-adapter-request.yml@refs/heads/main';
export const EUROPE_ADAPTER_REQUEST_REPORT = 'catalog-next-europe-adapter-request-observation.json';
export const EUROPE_ADAPTER_REQUEST_CONFIG = Object.freeze({
  version: 2, purpose: 'adapter-request-compatibility', sourceId: 'mobile_de_open',
  marketSelection: null, requestProfile: 'historical-first-shard-2026',
});

export function europeAdapterExecutionSignals(environment = process.env) {
  const present = key => typeof environment[key] === 'string' && environment[key].trim().length > 0;
  return {
    nodeVersion: process.versions.node,
    httpProxyConfigured: present('HTTP_PROXY') || present('http_proxy'),
    httpsProxyConfigured: present('HTTPS_PROXY') || present('https_proxy'),
    allProxyConfigured: present('ALL_PROXY') || present('all_proxy'),
    nodeUseEnvProxy: environment.NODE_USE_ENV_PROXY === '1',
    extraCaConfigured: present('NODE_EXTRA_CA_CERTS'),
    nodeOptionsConfigured: present('NODE_OPTIONS'),
    tlsVerificationDisabled: environment.NODE_TLS_REJECT_UNAUTHORIZED === '0',
  };
}

/** A separate marker binds one historical adapter SRP request in the same runner environment. It cannot
 * launch a collection, mutate market state, or install a runtime. */
export function verifyEuropeAdapterRequestInvocation({root = ROOT, environment = process.env} = {}) {
  if (environment.GITHUB_WORKFLOW_REF !== EUROPE_ADAPTER_REQUEST_WORKFLOW
    || environment.GITHUB_JOB !== 'observe' || environment.GITHUB_EVENT_NAME !== 'push'
    || !/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? '')) {
    throw Error('europe_adapter_request_native_workflow');
  }
  return verifyReadonlyInvocation({root, env: environment,
    markerPath: EUROPE_ADAPTER_REQUEST_MARKER, operation: EUROPE_ADAPTER_REQUEST_OPERATION});
}

export async function runEuropeAdapterRequestObservation({root = ROOT, environment = process.env,
  observe, clock = () => new Date().toISOString()} = {}) {
  // Verify before loading the network-capable observer or invoking its callback.
  const invocation = verifyEuropeAdapterRequestInvocation({root, environment});
  const executionSignals = europeAdapterExecutionSignals(environment);
  if (executionSignals.tlsVerificationDisabled) {
    throw Error('europe_adapter_request_native_tls_verification_disabled');
  }
  const observer = observe ?? (await import('./europe-source-observer.mjs')).runEuropeSourceObserver;
  if (typeof observer !== 'function') throw Error('europe_adapter_request_native_module');
  const observation = await observer({config: EUROPE_ADAPTER_REQUEST_CONFIG});
  const following = verifyEuropeAdapterRequestInvocation({root, environment});
  if (JSON.stringify(invocation) !== JSON.stringify(following)) {
    throw Error('europe_adapter_request_native_source_changed');
  }
  return {
    version: 1, kind: 'europe-adapter-request-native-observation-v1',
    invocation, runId: environment.GITHUB_RUN_ID, runAttempt: 1, executionSignals,
    market: 'europe', sourceId: 'mobile_de_open', purpose: 'adapter-request-compatibility',
    requestProfile: EUROPE_ADAPTER_REQUEST_CONFIG.requestProfile,
    notMarketSelection: true, sourceCompleteness: false,
    marketCollectionStarted: false, marketStateWrites: 0, storageWrites: 0,
    hostRequests: 0, publicSiteRequests: 0, activated: false,
    observation, finishedAt: clock(),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || !['--verify', '--observe'].includes(process.argv[2])) {
    throw Error('europe_adapter_request_native_mode');
  }
  if (process.argv[2] === '--verify') {
    process.stdout.write(JSON.stringify({kind: 'europe-adapter-request-native-invocation-v1',
      verified: true, ...verifyEuropeAdapterRequestInvocation()}) + '\n');
  } else {
    const report = await runEuropeAdapterRequestObservation();
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
    if (bytes.length > 65536) throw Error('europe_adapter_request_native_report_size');
    await fs.writeFile(EUROPE_ADAPTER_REQUEST_REPORT, bytes, {flag: 'wx', mode: 0o600});
    await fs.writeFile(EUROPE_ADAPTER_REQUEST_REPORT + '.sha256',
      createHash('sha256').update(bytes).digest('hex') + '  ' + EUROPE_ADAPTER_REQUEST_REPORT + '\n',
      {flag: 'wx', mode: 0o600});
    process.stdout.write(JSON.stringify(report) + '\n');
    // The observer owns the result contract; a blocked/invalid response is
    // evidence of this one failed access sample, never of an empty market.
    if (report.observation?.passed !== true) process.exitCode = 1;
  }
}
