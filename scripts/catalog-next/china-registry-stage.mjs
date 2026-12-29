import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {buildChinaRegistryMigrationPlan} from './china-cutover-plan.mjs';
import {createPrivateChinaRegistryStageStorage} from './private-storage.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const WITNESS_MAX_AGE_MS=180_000;
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const MARKER='.github/market-runs/china-registry-migration-stage.json';
const OPERATION='stage-china-registry-migration-v1';

function withoutObservationTime(plan) {
  const {observedAt, ...web}=plan.web;
  return {...plan, web};
}

/** Stage an immutable proposal. Neither accepted/intent nor any reader or cleanup policy consumes it. */
export async function stageChinaRegistryMigration({publication, historicalWitness, freshWitness,
  activeArchive, rollbackArchive, storage, assertCurrent, now=Date.now}) {
  const proofs={publication, activeArchive, rollbackArchive};
  const prior=withoutObservationTime(buildChinaRegistryMigrationPlan({...proofs,witness:historicalWitness}));
  const fresh=withoutObservationTime(buildChinaRegistryMigrationPlan({...proofs,witness:freshWitness}));
  assert.deepEqual(fresh,prior,'stage_precondition_changed');
  const observed=Date.parse(freshWitness.observedAt);
  const requireFresh=()=>{
    const age=now()-observed;
    assert.ok(Number.isSafeInteger(age)&&age>=0&&age<=WITNESS_MAX_AGE_MS,'stage_observation_stale');
  };
  requireFresh();
  assert.equal((await storage.assertPrivateBucket()).verified,true,'stage_privacy');
  await assertCurrent();
  requireFresh();
  const record={...fresh,kind:'china-registry-migration-stage-v1',status:'staged'};
  const bytes=Buffer.from(JSON.stringify(record)+'\n');
  let created=false;
  try {
    await storage.create(bytes);
    created=true;
  } catch {
    // An existing immutable object or a lost acknowledgement is resolved by exact readback.
  }
  const stored=await storage.read();
  assert.ok(Buffer.isBuffer(stored.data)&&stored.data.equals(bytes),'stage_readback_mismatch');
  await assertCurrent();
  return {version:1,kind:'china-registry-migration-staged-receipt-v1',status:'staged',
    recordSha256:digest(bytes),created,observedAt:freshWitness.observedAt,
    current:record.proposed.current.generationId,rollback:record.proposed.rollback.generationId,
    protectedGenerationIds:record.protectedGenerationIds,
    cutoverAuthorized:false,deletionPermitted:false};
}

async function readJson(filename) {
  const raw=await readFile(filename);
  assert.ok(raw.length>0&&raw.length<=128*1024,'stage_input_size');
  return JSON.parse(raw);
}

export function verifyChinaRegistryStageInvocation({env=process.env,root=ROOT,verifyMarker=verifyReadonlyInvocation}={}) {
  assert.ok(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'
    &&env.GITHUB_REPOSITORY_ID==='1289722938'&&env.GITHUB_REF==='refs/heads/main'
    &&env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/.github/workflows/china-registry-migration-plan.yml@refs/heads/main'
    &&env.GITHUB_JOB==='plan'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1','stage_invocation');
  return verifyMarker({root,env,markerPath:MARKER,operation:OPERATION});
}

async function run(args) {
  const invocation=verifyChinaRegistryStageInvocation();
  if(args.length===1&&args[0]==='--verify') {
    console.log(JSON.stringify({verified:true,approvedSourceSha:invocation.approvedSourceSha}));
    return;
  }
  assert.ok(args.length===7,'stage_arguments');
  const [publication,historicalWitness,freshWitness,activeArchive,rollbackArchive,nativeSnapshot]=
    await Promise.all(args.slice(0,6).map(readJson));
  assert.deepEqual(nativeSnapshot,freshWitness.native,'stage_precondition_changed');
  const {captureChinaNativeSnapshot}=await import('./china-cutover-evidence.mjs');
  const assertCurrent=async()=>assert.deepEqual(await captureChinaNativeSnapshot(),nativeSnapshot,'stage_precondition_changed');
  const receipt=await stageChinaRegistryMigration({publication,historicalWitness,freshWitness,activeArchive,rollbackArchive,
    storage:createPrivateChinaRegistryStageStorage({runId:publication.active?.owner?.runId}),assertCurrent});
  await writeFile(args[6],JSON.stringify(receipt)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify(receipt));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error=>{
    const safe=new Set(['stage_arguments','stage_invocation','stage_input_size','stage_precondition_changed',
      'stage_observation_stale','stage_privacy','stage_readback_mismatch','china_private_storage_readback_failed']);
    console.error(safe.has(error.message)||/^readonly_invocation_[a-z_]+$/.test(error.message)
      ?error.message:'china_registry_stage_failed');
    process.exitCode=1;
  });
}
