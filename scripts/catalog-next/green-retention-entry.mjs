import {acceptsInvoiceWebReader} from './catalog-search-readers.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {createParserMarketLeaseManager} from './parser-market-cycle.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserMarketRetentionModel} from './parser-market-retention.mjs';
import {parserMarketGenerationCollector} from './parser-market-generation-gc.mjs';
import {parserRetentionFailure} from './parser-market-retention-diagnostics.mjs';
import {safeParserStorageDiagnostic,safeParserImmutableDiagnostic} from './parser-market-immutable-write.mjs';
import {openParserMarketDataSsh} from './parser-market-data-ssh.mjs';
import {greenSavedSourceInventory} from './green-source-inventory.mjs';
import {readGreenCyclePlans,verifyGreenNativeHead} from './green-cycle-entry.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GREEN_RETENTION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-green-retention.yml@refs/heads/main';
export const GREEN_RETENTION_REPORT='catalog-next-green-retention-report.json';
const need=(value,code)=>{if(!value)throw Error('green_retention_native_'+code);};
const log=value=>process.stdout.write(JSON.stringify(value)+'\n');
const hash=value=>createHash('sha256').update(value).digest('hex');
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const samePair=(a,b)=>a?.generationId===b?.generationId&&a?.manifestSha256===b?.manifestSha256;
const counterFields=['pending','collected','deletedObjects','deletedBytes','alreadyAbsentObjects',
 'completionReceiptsWritten','completionReceiptsReused','acceptedStateWrites','intentStateWrites','providerRequests','applicationBuilds'];
function failure(error){
 const result=parserRetentionFailure(error,'green_retention_native_failed');
 let message;try{message=Object.getOwnPropertyDescriptor(error??{},'message')?.value;}catch{}
 if(typeof message==='string'&&/^green_retention_native_[a-z0-9_]{1,100}$/.test(message))result.errorCode=message;
 return result;
}
function aggregate(value){
 const result={};
 for(const key of counterFields)if(natural(value?.[key]))result[key]=value[key];
 for(const key of ['completed','published'])if(typeof value?.[key]==='boolean')result[key]=value[key];
 if(['complete','nothing_to_retire','no_accepted_green','publication_pending','needs_reconciliation'].includes(value?.status))result.status=value.status;
 if(['generation_collection','completion_checkpoint','queue_checkpoint','complete'].includes(value?.stage))result.stage=value.stage;
 if(value?.errorCode)Object.assign(result,failure(Error(value.errorCode)));
 const storageDiagnostic=safeParserStorageDiagnostic(value?.storageDiagnostic),immutableDiagnostic=safeParserImmutableDiagnostic(value?.immutableDiagnostic);
 if(storageDiagnostic)result.storageDiagnostic=storageDiagnostic;if(immutableDiagnostic)result.immutableDiagnostic=immutableDiagnostic;
 return result;
}

export async function verifyGreenRetentionInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GREEN_RETENTION_WORKFLOW&&environment.GITHUB_JOB==='cleanup'
  &&['schedule','workflow_dispatch','workflow_run'].includes(environment.GITHUB_EVENT_NAME),'workflow');
 const invocation=verifyGreenNativeHead({root,environment});
 if(environment.GITHUB_EVENT_NAME==='workflow_dispatch')need(environment.EXPECTED_CONTROLLER_SHA===invocation.sourceSha,'manual_source');
 if(environment.GITHUB_EVENT_NAME==='workflow_run'){
  let event;try{event=JSON.parse(await fs.readFile(environment.GITHUB_EVENT_PATH,'utf8'));}catch{throw Error('green_retention_native_event');}
  const run=event?.workflow_run;
  need(run?.name==='Refresh independent Green catalog'&&run.path==='.github/workflows/catalog-next-green-cycle.yml'
   &&run.conclusion==='success'&&run.head_branch==='main'&&run.run_attempt===1
   &&run.head_repository?.id===1289722938&&run.head_repository?.full_name==='jeep-jim/AvtoCena','follower');
 }
 return invocation;
}

/** A single SSH lane, with a fresh observation for each completion fence.
 * Failure is latched so no queued caller can turn a failed pin read into []. */
export function createGreenRetentionPinReader(host){
 need(typeof host?.call==='function','host');let lane=Promise.resolve();
 return ()=>{
  const observed=lane.then(async()=>{
   const value=await host.call('pins');
   need(value?.version===1&&value.kind==='green-reader-pins-v1'&&Array.isArray(value.generations)
    &&new Set(value.generations).size===value.generations.length,'reader_pins');
   for(const id of value.generations){need(typeof id==='string','reader_pins');parserMarketStateModel('green').generationRoot(id);}
   return value.generations;
  });
  lane=observed.then(()=>undefined);lane.catch(()=>{});return observed;
 };
}

/** Data-only follower. Collection switches do not grant cleanup authority;
 * only immutable accepted witnesses, the market lease and live reader pins do.
 * No provider, FX, runtime checkout, calculation or application build is called. */
export async function runGreenNativeRetention({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,createManager=createParserMarketLeaseManager,openHost=openParserMarketDataSsh,
 retention=parserMarketRetentionModel('green'),collector=parserMarketGenerationCollector('green'),
 readSourceInventory=greenSavedSourceInventory,onProgress=async()=>{}}={}){
 const invocation=await verifyGreenRetentionInvocation({root,environment}),plans=await readGreenCyclePlans(root);
 const {plan,servingRuntimeShas}=plans,storage=createStorage({market:'green',environment});
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const report={version:1,kind:'green-native-retention-report-v1',market:'green',invocation,owner,
  completed:false,status:'starting',published:false,providerRequests:0,applicationBuilds:0,acceptedStateWrites:0,intentStateWrites:0,
  deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,hostSessions:0,leaseReleased:false};
 let manager,host,directory,enqueued;
 const unchanged=async()=>{
  const current=await verifyGreenRetentionInvocation({root,environment});
  need(JSON.stringify(current)===JSON.stringify(invocation),'invocation_changed');
  need(parserMarketStateModel('green').digest(await readGreenCyclePlans(root))===parserMarketStateModel('green').digest(plans),'plan_changed');
 };
 try{
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
  manager=await createManager({market:'green',storage,owner});
  const {state,lease}=manager;
  const [accepted,intent]=await Promise.all([state.read('accepted'),state.read('intent')]);
  if(!accepted.found){report.completed=true;report.status='no_accepted_green';return report;}
  if(intent.value?.status==='prepared'){report.completed=true;report.status='publication_pending';return report;}
  enqueued=await retention.enqueue({state:manager.retentionState,lease,storage,intent,accepted});
  if(enqueued.completed!==true)throw Object.assign(Error(enqueued.errorCode??'green_retention_native_enqueue_pending'),
   {storageDiagnostic:enqueued.storageDiagnostic,immutableDiagnostic:enqueued.immutableDiagnostic});
  if(!enqueued.cleanupPending){Object.assign(report,{completed:true,status:'nothing_to_retire',pending:0,collected:0,
   completionReceiptsWritten:0,completionReceiptsReused:0});return report;}
  await unchanged();await manager.assertAuthority();
  directory=await fs.mkdtemp(path.join(await fs.realpath(environment.RUNNER_TEMP),'green-retention-ssh-'));
  host=await openHost({market:'green',root,directory,privateKey:environment.SSH_PRIVATE_KEY});report.hostSessions++;
  const observed=await host.call('observe',servingRuntimeShas.length===1
   ?{runtimeSha:servingRuntimeShas[0]}:{runtimeShas:servingRuntimeShas});
  need(observed?.version===1&&observed.kind==='green-host-observation-v1'
   &&acceptsInvoiceWebReader(servingRuntimeShas,observed.runtimeSha),'serving_runtime_observation');
  host.runtimeSha=observed.runtimeSha;
  if(servingRuntimeShas.length>1)report.servingRuntimeSha=host.runtimeSha;
  need(samePair(observed.pointer?.current,accepted.value.current)&&samePair(observed.pointer?.rollback,accepted.value.rollback),'host_accepted');
  const readPins=createGreenRetentionPinReader(host),pins=await readPins();
  const result=await retention.maintain({state:manager.retentionState,lease,storage,readPinnedGenerations:async()=>pins,
   readCompletionPinnedGenerations:readPins,collectGeneration:async args=>{
    await unchanged();await manager.assertAuthority();
    return collector.collect({...args,storage,host,readSourceInventory,onProgress:async value=>{
     await onProgress({phase:'green_retention_progress',...aggregate(value)});
    }});
   },onProgress:async value=>onProgress({phase:'green_retention_progress',...aggregate(value)})});
  Object.assign(report,aggregate(result));await unchanged();return report;
 }catch(error){Object.assign(report,{completed:false,status:'needs_reconciliation',...failure(error)});return report;}
 finally{
  if(host)try{await host.close();}catch{report.hostSessionClosed=false;}
  if(manager)try{report.leaseReleased=await manager.close();}catch{report.leaseReleased=false;}
  if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});
  if(enqueued)report.enqueue={completed:enqueued.completed===true,...Object.fromEntries(['enqueued','pending','completedReceiptsSkipped']
   .filter(key=>natural(enqueued[key])).map(key=>[key,enqueued[key]]))};
  report.finishedAt=clock();
 }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--verify','--run'].includes(process.argv[2]),'arguments');
  if(process.argv[2]==='--verify'){
   const invocation=await verifyGreenRetentionInvocation(),{plan}=await readGreenCyclePlans();
   log({verified:true,invocation,runtimeSha:plan.runtimeSha,providerRequests:0,applicationBuilds:0});
  }else{
   const report=await runGreenNativeRetention({onProgress:log}),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
   need(bytes.length<=32768,'report_size');await fs.writeFile(path.join(ROOT,GREEN_RETENTION_REPORT),bytes,{flag:'wx',mode:0o600});
   await fs.writeFile(path.join(ROOT,GREEN_RETENTION_REPORT+'.sha256'),hash(bytes)+'  '+GREEN_RETENTION_REPORT+'\n',{flag:'wx',mode:0o600});
   log(report);if(!report.completed)process.exitCode=1;
  }
 }catch(error){log({phase:'green_retention_failed',...failure(error)});process.exitCode=1;}
}
