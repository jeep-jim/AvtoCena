import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage} from './parser-source-storage.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
export const GREEN_SOURCE_MARKER = '.github/market-runs/catalog-next-green-source.json';
export const GREEN_SOURCE_OPERATION = 'capture-green-saved-source-v1';
export const GREEN_SOURCE_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-green-source.yml@refs/heads/main';
export const GREEN_SOURCE_REPORT = 'catalog-next-green-source-report.json';
const ENDPOINTS = new Set(['https://akebono.world/graphql/catalog/open',
  'https://akebono.world/auto/calculator','https://akebono.world/graphql/directory/exchange-rate/open']);
const need = (value,code) => {if (!value) throw Error('green_source_native_' + code);};
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'green_source_native_failed';
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString() === value;

export function verifyGreenSourceInvocation({root = ROOT,environment = process.env} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === GREEN_SOURCE_WORKFLOW && environment.GITHUB_JOB === 'capture'
    && environment.GITHUB_EVENT_NAME === 'push' && /^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? ''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:GREEN_SOURCE_MARKER,operation:GREEN_SOURCE_OPERATION});
}

/** First full source acquisition, with no publisher or host capability. The
 * private immutable collection is reusable by the subsequent preparation.
 * Dependency injection exists only for offline tests; the CLI accepts no URL,
 * storage path, old source pin, credentials or implementation arguments. */
export async function runGreenNativeSourceCapture({root = ROOT,environment = process.env,
  createStorage = createParserSourceStorage,assertEnabled,capture,open,request = globalThis.fetch,
  clock = () => new Date().toISOString()} = {}) {
  const invocation = verifyGreenSourceInvocation({root,environment});
  const identity = {runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report = {version:1,kind:'green-native-saved-source-v1',market:'green',invocation,identity,
    allYears:true,intervalHours:48,passed:false,completed:false,status:'starting',phase:'owner_controls',
    providerRequests:0,storageCreateAttempts:0,sourceCaptureComplete:false,
    publicationStarted:false,marketStateWrites:0,hostRequests:0,runtimeChanged:false,activated:false};
  let ownerFailure;
  try {
    const assertOwner = assertEnabled ?? (await import('../../apps/web/lib/catalog/collection-controls.ts')).assertCollectionEnabled;
    const guard = async () => {
      if (ownerFailure) throw ownerFailure;
      try {await assertOwner('akebono_green');return true;}
      catch (error) {ownerFailure = error;throw error;}
    };
    await guard();
    report.phase = 'private_storage';
    const original = createStorage({market:'green',identity,environment});
    await original.assertPrivateBucket();
    const storage = {root:original.root,assertPrivateBucket:(...args) => original.assertPrivateBucket(...args),
      read:(...args) => original.read(...args),
      create:async (...args) => {await guard();report.storageCreateAttempts++;return original.create(...args);}};
    const sourceRequest = async (url,options) => {
      await guard();
      need(typeof url === 'string' && ENDPOINTS.has(url) && options?.method === 'POST','request_scope');
      const headers = new Headers(options.headers);
      need(!headers.has('authorization') && !headers.has('cookie') && !headers.has('proxy-authorization'),'request_credentials');
      report.providerRequests++;
      return request(url,{...options,redirect:'error',credentials:'omit'});
    };
    const module = capture && open ? null : await import('./green-saved-source.mjs');
    report.phase = 'source_capture';
    const saved = await (capture ?? module.collectGreenSavedSource)({identity,storage,assertAuthority:guard,
      request:sourceRequest,now:clock});
    need(saved?.captureComplete === true && /^[a-f0-9]{64}$/.test(saved.collection?.sha256 ?? '')
      && saved.collection?.key === storage.root + 'collection.json','capture_result');
    report.phase = 'saved_source_readback';
    const verified = await (open ?? module.openGreenSavedSource)({identity,storage,
      expectedCollectionSha256:saved.collection.sha256});
    need(verified?.captureComplete === true && ['sourceCount','pageCount'].every(key =>
      Number.isSafeInteger(saved[key]) && saved[key] >= 0 && saved[key] === verified[key])
      && ['sourceStartedAt','sourceFinishedAt','sourceObservedAt'].every(key =>
        stamp(saved[key]) && saved[key] === verified[key]),'saved_source_result');
    await guard();
    need(same(invocation,verifyGreenSourceInvocation({root,environment})),'source_changed');
    Object.assign(report,{passed:true,completed:true,status:'captured',phase:'complete',sourceCaptureComplete:true,
      sourceCount:saved.sourceCount,pageCount:saved.pageCount,sourceStartedAt:saved.sourceStartedAt,
      sourceObservedAt:saved.sourceObservedAt,sourceFinishedAt:saved.sourceFinishedAt,
      collectionReceiptSha256:saved.collection.sha256});
  } catch (error) {
    report.status = 'failed';report.errorCode = safe(error);
  }
  report.finishedAt = clock();
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  need(process.argv.length === 3 && ['--verify','--capture'].includes(process.argv[2]),'mode');
  if (process.argv[2] === '--verify') {
    process.stdout.write(JSON.stringify({kind:'green-native-source-invocation-v1',verified:true,
      ...verifyGreenSourceInvocation()}) + '\n');
  } else {
    const report = await runGreenNativeSourceCapture(),bytes = Buffer.from(JSON.stringify(report,null,2) + '\n');
    need(bytes.length <= 16384,'report_size');
    await fs.writeFile(GREEN_SOURCE_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GREEN_SOURCE_REPORT + '.sha256',createHash('sha256').update(bytes).digest('hex')
      + '  ' + GREEN_SOURCE_REPORT + '\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report) + '\n');
    if (!report.passed) process.exitCode = 1;
  }
}
