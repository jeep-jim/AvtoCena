import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage} from './parser-source-storage.mjs';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot,
  collectGeorgiaSourceObservations,openGeorgiaSourceObservations} from './georgia-source-observation.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_OBSERVATION_MARKER = '.github/market-runs/catalog-next-georgia-source-observation.json';
export const GEORGIA_OBSERVATION_OPERATION = 'observe-georgia-public-listings-v1';
export const GEORGIA_OBSERVATION_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-source-observation.yml@refs/heads/main';
export const GEORGIA_OBSERVATION_REPORT = 'catalog-next-georgia-source-observation-report.json';
const need = (value,code) => {if (!value) throw Error('georgia_observation_native_' + code);};
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const safe = error => /^(?:georgia_source_observation|georgia_observation_native|parser_source_storage|readonly_invocation)_[a-z0-9_]{1,120}$/.test(error?.message ?? '')
  ? error.message : 'georgia_observation_native_failed';

export function verifyGeorgiaObservationInvocation({root = ROOT,environment = process.env} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === GEORGIA_OBSERVATION_WORKFLOW && environment.GITHUB_JOB === 'observe'
    && environment.GITHUB_EVENT_NAME === 'push' && /^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? ''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_OBSERVATION_MARKER,operation:GEORGIA_OBSERVATION_OPERATION});
}

/** Native, marker-bound diagnostic only. No URL, source implementation, old pin,
 * host, state, publication or credential arguments are accepted by the CLI. */
export async function runGeorgiaNativeObservation({root = ROOT,environment = process.env,createStorage = createParserSourceStorage,
  assertEnabled,collect = collectGeorgiaSourceObservations,open = openGeorgiaSourceObservations,
  request = globalThis.fetch,clock = () => new Date().toISOString()} = {}) {
  const invocation = verifyGeorgiaObservationInvocation({root,environment});
  const identity = {runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report = {version:1,kind:'georgia-native-source-observation-v1',market:'georgia',invocation,identity,
    diagnosticOnly:true,requestsPerSource:1,targetMinimumModelYear:2015,passed:false,completed:false,status:'starting',phase:'owner_controls',
    providerRequests:0,storageCreateAttempts:0,observationComplete:false,sourceCompleteness:false,
    publicationAuthority:false,withdrawalAuthority:false,publicationStarted:false,marketStateWrites:0,
    hostRequests:0,runtimeChanged:false,activated:false,observations:[]};
  try {
    const assertOwner = assertEnabled ?? (await import('../../apps/web/lib/catalog/collection-controls.ts')).assertCollectionEnabled;
    const disabled = new Set();let ownerFailure;
    const guard = async sourceId => {
      need(GEORGIA_OBSERVATION_SOURCES.some(source => source.sourceId === sourceId),'owner_scope');
      if (ownerFailure) throw ownerFailure;
      if (disabled.has(sourceId)) return false;
      try {
        if (await assertOwner(sourceId) === false) {disabled.add(sourceId);return false;}
        return true;
      } catch (error) {
        if (error?.message === 'collection_disabled_by_owner:' + sourceId) {disabled.add(sourceId);return false;}
        ownerFailure = Error('georgia_observation_native_owner_unverified');throw ownerFailure;
      }
    };
    const anyOwner = async () => {
      let permitted = false;
      for (const source of GEORGIA_OBSERVATION_SOURCES) permitted = await guard(source.sourceId) || permitted;
      need(permitted,'all_sources_disabled');
    };
    await anyOwner();report.phase = 'private_storage';
    const original = createStorage({market:'georgia',identity,environment});
    need(original?.root === georgiaObservationRoot(identity),'storage_scope');
    await original.assertPrivateBucket();
    const ownerForKey = key => {
      need(typeof key === 'string' && key.startsWith(original.root),'storage_key');
      const tail = key.slice(original.root.length);
      if (['invocation.json','collection.json'].includes(tail)) return null;
      const match = /^(raw|response-receipts)\/(myauto-list|autopapa-list)\/1\.(bin|json)$/.exec(tail);
      need(match && (match[1] === 'raw' ? match[3] === 'bin' : match[3] === 'json'),'storage_key');
      return GEORGIA_OBSERVATION_SOURCES.find(source => source.route === match[2]).sourceId;
    };
    const storage = {root:original.root,assertPrivateBucket:(...args) => original.assertPrivateBucket(...args),
      read:(key,...args) => {ownerForKey(key);return original.read(key,...args);},
      create:async (key,...args) => {
        const sourceId = ownerForKey(key);
        if (sourceId) need(await guard(sourceId),'owner_disabled');else await anyOwner();
        report.storageCreateAttempts++;return original.create(key,...args);
      }};
    const requested = new Set();
    const sourceRequest = async (url,options) => {
      const source = GEORGIA_OBSERVATION_SOURCES.find(candidate => candidate.url === url);
      need(source && options?.method === 'GET' && options.body === undefined,'request_scope');
      need(await guard(source.sourceId),'owner_disabled');
      const headers = new Headers(options.headers),expected = new Headers(source.headers);
      need(same([...headers],[...expected]),'request_headers');
      need(!requested.has(source.sourceId),'request_already_attempted');requested.add(source.sourceId);
      report.providerRequests++;
      return request(url,{...options,redirect:'manual',credentials:'omit'});
    };
    report.phase = 'source_observation';
    const saved = await collect({identity,storage,assertAuthority:guard,request:sourceRequest,now:clock});
    need(saved?.observationComplete === true && saved.diagnosticOnly === true && saved.sourceCompleteness === false
      && saved.publicationAuthority === false && saved.withdrawalAuthority === false,'capture_result');
    report.phase = 'saved_response_readback';
    const verified = await open({identity,storage,expectedCollection:saved.collection});
    need(same(saved,verified),'saved_response_result');
    need(verified.observations.length === 2 && verified.observations.filter(item => item.requestAttempted).length === report.providerRequests,'request_count');
    await anyOwner();
    need(same(invocation,verifyGeorgiaObservationInvocation({root,environment})),'source_changed');
    Object.assign(report,{passed:true,completed:true,status:'observed',phase:'complete',observationComplete:true,
      startedAt:verified.startedAt,observedUntil:verified.finishedAt,collectionReceiptSha256:verified.collection.sha256,
      observations:verified.observations});
  } catch (error) {report.status = 'failed';report.errorCode = safe(error);}
  report.finishedAt = clock();return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  need(process.argv.length === 3 && ['--verify','--observe'].includes(process.argv[2]),'mode');
  if (process.argv[2] === '--verify') process.stdout.write(JSON.stringify({kind:'georgia-native-observation-invocation-v1',
    verified:true,...verifyGeorgiaObservationInvocation()}) + '\n');
  else {
    const report = await runGeorgiaNativeObservation(),bytes = Buffer.from(JSON.stringify(report,null,2) + '\n');
    need(bytes.length <= 32768,'report_size');
    await fs.writeFile(GEORGIA_OBSERVATION_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GEORGIA_OBSERVATION_REPORT + '.sha256',createHash('sha256').update(bytes).digest('hex')
      + '  ' + GEORGIA_OBSERVATION_REPORT + '\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report) + '\n');if (!report.passed) process.exitCode = 1;
  }
}
