import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {greenSavedSourceRoot} from './green-saved-source.mjs';
import {createGreenRuntimeReader} from './green-runtime-context.mjs';
import {checkoutGreenPricingRuntime,greenPricingRuntimeDirectory,readGreenPreparationPlan,prepareGreenPrivateGeneration} from './green-native-prepare.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GREEN_PREPARATION_MARKER='.github/market-runs/catalog-next-green-preparation.json';
export const GREEN_PREPARATION_OPERATION='prepare-green-saved-generation-v1';
export const GREEN_PREPARATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-green-preparation.yml@refs/heads/main';
export const GREEN_PREPARATION_REPORT='catalog-next-green-preparation-report.json';
const need=(value,code)=>{if(!value)throw Error('green_preparation_native_'+code);};
const safe=error=>/^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message??'')?error.message:'green_preparation_native_failed';
const sha=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const COUNT_FIELDS=['sourceRows','processedRows','admittedRows','excludedRows','pricedRows','sellerOnlyRows','unpricedRows',
 'unknownYearRows','missingPhotoRows','missingMakeModelRows','cityCount','cityPriceRows'];
const INITIAL_INPUTS=new Set(['catalog/green-corner/current.json','markets/markets.json','catalog-editorial/current.json',
 'offer-calculation-previews/current.json','knowledge/management-vehicle-parameters/v1/current.json',
 'catalog/vehicle-encyclopedia-v2/manifest.json','catalog/knowledge-core/manifest.json']);

export function verifyGreenPreparationInvocation({root=ROOT,environment=process.env}={}) {
 need(environment.GITHUB_WORKFLOW_REF===GREEN_PREPARATION_WORKFLOW&&environment.GITHUB_JOB==='prepare'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GREEN_PREPARATION_MARKER,operation:GREEN_PREPARATION_OPERATION});
}

/** Native exact-marker gate and owner controls only. A single official CBR GET
 * is the sole external data request; the Akebono source is immutable saved data.
 * Storage writes are fenced to this native owner's private generation subtree.
 * No host/publication/state/delete capability is supplied to preparation.
 */
export async function runGreenNativePreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,createInputReader=createGreenRuntimeReader,assertEnabled,
 prepare=prepareGreenPrivateGeneration,request=globalThis.fetch,onProgress=async()=>{}}={}) {
 const invocation=verifyGreenPreparationInvocation({root,environment}),plan=await readGreenPreparationPlan(root);
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const scope=parserMarketScope('green'),generationRoot=scope.generationRoot(owner),sourceRoot=greenSavedSourceRoot(plan.bootstrapSource.identity);
 const report={version:1,kind:'green-native-private-preparation-v1',market:'green',invocation,owner,
  passed:false,completed:false,status:'starting',phase:'owner_controls',minimumYear:null,intervalHours:48,
  sourceRequests:0,officialFxRequests:0,pricingInputReadCalls:0,storageReadCalls:0,storageWriteCalls:0,
  privacyChecks:0,marketStateWrites:0,hostRequests:0,deletions:0,published:false,activated:false,runtimeChanged:false};
 let ownerFailure;const inputAvailability=new Map();
 try {
  const assertOwner=assertEnabled??(await import('../../apps/web/lib/catalog/collection-controls.ts')).assertCollectionEnabled;
  const guard=async()=>{
   if(ownerFailure)throw ownerFailure;
   try{await assertOwner('akebono_green');return true;}catch(error){ownerFailure=error;throw error;}
  };
  await guard();report.phase='private_storage';
  const original=createStorage({market:'green',environment});
  const storage={market:'green',root:scope.root,
   assertPrivateBucket:async()=>{await guard();report.privacyChecks++;return original.assertPrivateBucket();},
   read:async(key,...args)=>{await guard();scope.key(key);need(key.startsWith(sourceRoot)||key.startsWith(generationRoot+'/'),'storage_read_scope');
    report.storageReadCalls++;return original.read(key,...args);},
   write:async(key,bytes,condition,...args)=>{await guard();scope.immutable(key);
    need(key.startsWith(generationRoot+'/')&&condition&&Object.keys(condition).length===1&&condition.ifNoneMatch==='*','storage_write_scope');
    report.storageWriteCalls++;return original.write(key,bytes,condition,...args);}};
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
  const originalReader=createInputReader({environment});
  const readObject=async input=>{await guard();report.pricingInputReadCalls++;const result=await originalReader(input);
   if(INITIAL_INPUTS.has(input?.key)&&['HEAD','GET'].includes(input.method)){
    const row=inputAvailability.get(input.key)??{key:input.key};row[input.method.toLowerCase()]=result===null?'absent':'present';
    inputAvailability.set(input.key,row);
   }return result;};
  const officialRequest=async(url,options)=>{
   await guard();need(url==='https://www.cbr.ru/scripts/XML_daily.asp'&&options?.method==='GET'&&report.officialFxRequests===0,'official_request_scope');
   const headers=new Headers(options.headers);need(!headers.has('authorization')&&!headers.has('cookie')&&!headers.has('proxy-authorization'),'official_credentials');
   report.officialFxRequests++;return request(url,{...options,redirect:'error',credentials:'omit'});
  };
  report.phase='preparation';
  const progress=async value=>{if(typeof value?.phase==='string'&&/^green_[a-z_]+$/.test(value.phase))report.phase=value.phase;await onProgress({phase:report.phase,
   pricingInputReadCalls:report.pricingInputReadCalls,storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls});};
  const result=await prepare({root,runtimeRoot:greenPricingRuntimeDirectory(environment.RUNNER_TEMP),runnerTemp:environment.RUNNER_TEMP,
   plan,owner,storage,sourceReference:plan.bootstrapSource,assertAuthority:guard,onProgress:progress,environment,readObject,
   requestFx:officialRequest,now:clock});
  need(result?.prepared===true&&result.published===false&&result.sourceRequests===0&&result.officialFxRequests===1
   &&report.officialFxRequests===1&&result.reference?.generationId==='gen_green_'+owner.runId+'_'+owner.attempt
   &&result.reference.sourceRoot===sourceRoot&&result.reference.sourceReceiptSha256===plan.bootstrapSource.collectionSha256
   &&result.reference.runtimeSha===plan.runtimeSha&&same(result.reference.owner,owner)
   &&[result.reference.receiptSha256,result.reference.manifestSha256].every(value=>/^[a-f0-9]{64}$/.test(value??''))
   &&result.sourceRows===plan.bootstrapSource.sourceCount&&Number.isSafeInteger(result.rows)&&result.rows>=0&&result.rows<=result.sourceRows
   &&result.sourceObservedAt===plan.bootstrapSource.sourceObservedAt&&iso(result.pricingAsOf)
   &&result.reference.sourceObservedAt===result.sourceObservedAt&&result.reference.pricingAsOf===result.pricingAsOf,'prepared_result');
  const receipt=result.receipt;
  need(receipt?.kind==='green-private-generation-v1'&&receipt.market==='green'&&receipt.published===false
   &&receipt.liveCatalogWrites===0&&receipt.deletions===0&&same(receipt.owner,owner)
   &&Array.isArray(receipt.files)&&receipt.files.some(file=>file.name==='PRICING_CONTEXT.tar.gz')
   &&sha(JSON.stringify(receipt))===result.reference.receiptSha256,'private_archive_result');
  await guard();need(same(invocation,verifyGreenPreparationInvocation({root,environment})),'source_changed');
  need(same(plan,await readGreenPreparationPlan(root)),'plan_changed');
  const reference=Object.fromEntries(['generationId','manifestSha256','sourceObservedAt','pricingAsOf','sourceRoot','receiptSha256',
   'runtimeSha','sourceReceiptSha256'].map(key=>[key,result.reference[key]]));reference.owner=owner;
  const reconciliation=Object.fromEntries(COUNT_FIELDS.filter(key=>Number.isSafeInteger(result.manifest?.reconciliation?.[key])
   &&result.manifest.reconciliation[key]>=0).map(key=>[key,result.manifest.reconciliation[key]]));
  Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',sourceRows:result.sourceRows,rows:result.rows,
   sourceObservedAt:result.sourceObservedAt,pricingAsOf:result.pricingAsOf,reference,
   privateFiles:receipt.files.length,privateParts:receipt.files.reduce((sum,file)=>sum+file.parts.length,0),
   privateRawBytes:receipt.totalBytes,privateStoredBytes:receipt.storedBytes,
   reconciliation});
 }catch(error){report.status='failed';report.errorCode=safe(error);}
 report.initialInputAvailability=[...inputAvailability.values()].sort((a,b)=>a.key.localeCompare(b.key));
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 need(process.argv.length===3&&['--verify','--checkout','--prepare'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify') {
  const invocation=verifyGreenPreparationInvocation(),plan=await readGreenPreparationPlan(ROOT);
  process.stdout.write(JSON.stringify({verified:true,invocation,runtimeSha:plan.runtimeSha,sourceRows:plan.bootstrapSource.sourceCount})+'\n');
 }else if(process.argv[2]==='--checkout') {
  // Also used in the isolated CI job, which has no invocation marker or data
  // credentials. This operation can only fetch/install the fixed public code.
  const result=await checkoutGreenPricingRuntime({root:ROOT,runnerTemp:process.env.RUNNER_TEMP});
  process.stdout.write(JSON.stringify({checkedOut:true,runtimeSha:result.plan.runtimeSha,runtimeTree:result.plan.runtimeTree,verifiedInputs:result.inputs.length})+'\n');
 }else{
  const report=await runGreenNativePreparation({onProgress:value=>process.stdout.write(JSON.stringify(value)+'\n')}),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
  need(bytes.length<=32768,'report_size');await fs.writeFile(GREEN_PREPARATION_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GREEN_PREPARATION_REPORT+'.sha256',sha(bytes)+'  '+GREEN_PREPARATION_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
