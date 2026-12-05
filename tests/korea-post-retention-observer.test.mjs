import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {checkedGc} from '../docs/operations/2026-12-05-korea-post-retention-observer.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OBSERVER = path.join(ROOT, 'docs/operations/2026-12-05-korea-post-retention-observer.mjs');
const ZERO = {acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0};
function group(kind, children, reviewed, extra) {
  const row = () => ({version:1,kind,market:'korea',completed:true,status:'already_empty',remainingObjects:0,
    deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,...ZERO,...extra});
  return {...row(),[reviewed]:2,[children]:[row(),row()]};
}
// Synthetic contract fixtures only; these are not native completion evidence.
function completedBeforeThisRun() {
  return {version:1,kind:'korea-retention-report-v1',market:'korea',completed:true,status:'nothing_to_retire',
    published:false,pending:0,collected:0,deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,
    completionReceiptsWritten:0,completionReceiptsReused:0,leaseReleased:true,...ZERO,
    enqueue:{completed:true,enqueued:0,pending:0,completedReceiptsSkipped:2},
    failedSourceCleanup:group('korea-failed-source-retention-report-v1','sources','reviewedSources',{hostWrites:0}),
    abandonedGenerationCleanup:group('korea-abandoned-generation-retention-report-v1','generations','reviewedGenerations',
      {sourceWrites:0,hostWrites:0}),finishedAt:new Date(Date.now()-1000).toISOString()};
}
test('keeps the original completed-generation contract and admits exact empty-queue outcomes', () => {
  const old = completedBeforeThisRun();
  Object.assign(old,{status:'complete',stage:'complete',collected:2});
  delete old.enqueue;
  assert.equal(checkedGc(old).stage,'complete');
  const empty = checkedGc(completedBeforeThisRun());
  assert.equal(empty.status,'nothing_to_retire');
  assert.equal(Object.hasOwn(empty,'stage'),false);
  const deleted = completedBeforeThisRun();
  Object.assign(deleted,{status:'complete',deletedObjects:1,deletedBytes:17});
  for (const row of [deleted.failedSourceCleanup,deleted.failedSourceCleanup.sources[0]])
    Object.assign(row,{status:'complete',deletedObjects:1,deletedBytes:17});
  const result = checkedGc(deleted);
  assert.equal(result.status,'complete');
  assert.equal(Object.hasOwn(result,'stage'),false);
});
const invalid = [
  ['incomplete',v=>{v.completed=false;}],
  ['error',v=>{v.errorCode='korea_storage_transport';}],
  ['lease_unreleased',v=>{v.leaseReleased=false;}],
  ['host_unclosed',v=>{v.hostSessionClosed=false;}],
  ['pending',v=>{v.pending=1;}],
  ['wrong_stage',v=>{v.stage='generation_collection';}],
  ['own_undefined_stage',v=>{v.stage=undefined;}],
  ['empty_collected',v=>{v.collected=1;}],
  ['receipt_written',v=>{v.completionReceiptsWritten=1;}],
  ['receipt_reused',v=>{v.completionReceiptsReused=1;}],
  ['enqueue_missing',v=>{delete v.enqueue;}],
  ['enqueue_incomplete',v=>{v.enqueue.completed=false;}],
  ['enqueue_wrong_boolean',v=>{v.enqueue.enqueued=false;}],
  ['enqueue_pending',v=>{v.enqueue.pending=1;}],
  ['receipts_not_two',v=>{v.enqueue.completedReceiptsSkipped=1;}],
  ['complete_without_delete',v=>{v.status='complete';}],
  ['noop_with_deleted',v=>{v.deletedObjects=1;}],
  ['noop_with_deleted_bytes',v=>{v.deletedBytes=1;}],
  ['failed_source_incomplete',v=>{v.failedSourceCleanup.completed=false;}],
  ['abandoned_remaining',v=>{v.abandonedGenerationCleanup.remainingObjects=1;}],
  ['child_error',v=>{v.failedSourceCleanup.sources[0].errorCode='korea_storage_transport';}],
  ['forbidden_counter',v=>{v.providerRequests=1;}],
];
test('refuses incomplete authority, forged empty-queue shape and failed auxiliary cleanup', () => {
  for (const [name,mutate] of invalid) {
    const value=completedBeforeThisRun();mutate(value);
    assert.throws(()=>checkedGc(value),/^Error: korea_post_retention_gc_/,name);
  }
});
test('actual CLI refuses incomplete, error, lease and auxiliary failures before any GET', () => {
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'korea-post-retention-offline-'));
  try {
    for (const name of ['incomplete','error','lease_unreleased','failed_source_incomplete']) {
      const value=completedBeforeThisRun();invalid.find(row=>row[0]===name)[1](value);
      const raw=JSON.stringify(value)+'\n',filename=path.join(temporary,name+'.json'),output=path.join(temporary,name+'-output');
      fs.writeFileSync(filename,raw,{flag:'wx',mode:0o600});
      const sha=createHash('sha256').update(raw).digest('hex');
      const child=spawnSync(process.execPath,['--import',
        'data:text/javascript,globalThis.fetch=async()=>{throw Error("offline_public_fetch_forbidden")};',
        OBSERVER,'--gc-report',filename,'--gc-report-sha256',sha,'--output-dir',output],
      {cwd:ROOT,encoding:'utf8',timeout:10000,maxBuffer:65536,env:{PATH:process.env.PATH,NODE_OPTIONS:''}});
      assert.equal(child.error,undefined,name);
      assert.equal(child.signal,null,name);
      assert.equal(child.status,1,name);
      const report=JSON.parse(child.stdout);
      assert.equal(report.passed,false,name);
      assert.match(report.failure,/^korea_post_retention_gc_(not_complete|known_cleanup)$/);
      assert.equal(report.actualGetRequests,0,name);
      assert.deepEqual(report.requests,[],name);
      assert.deepEqual(report.checks,[],name);
      assert.equal(fs.existsSync(output),false,name);
    }
  } finally { fs.rmSync(temporary,{recursive:true,force:true}); }
});
