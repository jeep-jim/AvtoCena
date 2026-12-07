import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {georgiaSavedSourceRoot} from './georgia-saved-source.mjs';
import {createGeorgiaRuntimeReader} from './georgia-runtime-context.mjs';
import {createGeorgiaPresentationRequest} from './georgia-presentation-request.mjs';
import {checkoutGeorgiaPricingRuntime,georgiaPricingRuntimeDirectory,readGeorgiaPreparationPlan,prepareGeorgiaPrivateGeneration,georgiaPreparationSourceRoots,
 GEORGIA_PREPARATION_SOURCE_IDS,isGeorgiaPreservingReference,georgiaSourceMatchesReference} from './georgia-native-prepare.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_PREPARATION_MARKER='.github/market-runs/catalog-next-georgia-preparation.json';
export const GEORGIA_PREPARATION_OPERATION='prepare-georgia-saved-generation-v1';
export const GEORGIA_PREPARATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-preparation.yml@refs/heads/main';
export const GEORGIA_PREPARATION_REPORT='catalog-next-georgia-preparation-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_preparation_native_'+code);};
const safe=error=>/^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message??'')?error.message:'georgia_preparation_native_failed';
const sha=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const COUNT_FIELDS=['sourceRows','processedRows','admittedRows','excludedRows','pricedRows','sellerOnlyRows','unpricedRows',
 'unknownYearRows','before2015Rows','missingPhotoRows','missingMakeModelRows','cityCount','cityPriceRows'];
const INITIAL_INPUTS=new Set(['catalog/internal/manifest.json','markets/markets.json','catalog-editorial/current.json',
 'offer-calculation-previews/current.json','knowledge/management-vehicle-parameters/v1/current.json',
 'catalog/vehicle-encyclopedia-v2/manifest.json','catalog/knowledge-core/manifest.json']);

export function verifyGeorgiaPreparationInvocation({root=ROOT,environment=process.env}={}) {
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_PREPARATION_WORKFLOW&&environment.GITHUB_JOB==='prepare'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_PREPARATION_MARKER,operation:GEORGIA_PREPARATION_OPERATION});
}

/** Native exact-marker gate and owner controls. The source collections remain
 * immutable saved data and the pricing context has one current official CBR GET.
 * Presentation completes only the saved gallery identities and one separately
 * counted older official quote; it cannot change that pricing context.
 * Storage writes are fenced to this native owner's private generation subtree.
 * No host/publication/state/delete capability is supplied to preparation.
 */
export async function runGeorgiaNativePreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,createInputReader=createGeorgiaRuntimeReader,assertEnabled,
 prepare=prepareGeorgiaPrivateGeneration,request=globalThis.fetch,onProgress=async()=>{}}={}) {
 const invocation=verifyGeorgiaPreparationInvocation({root,environment}),plan=await readGeorgiaPreparationPlan(root);
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 need(plan.bootstrapSource!==null,'bootstrap_source_missing');
 const enabledSourceIds=isGeorgiaPreservingReference(plan.bootstrapSource)?GEORGIA_PREPARATION_SOURCE_IDS.slice(0,1):GEORGIA_PREPARATION_SOURCE_IDS;
 const sourceRoots=georgiaPreparationSourceRoots(plan.bootstrapSource);
 const scope=parserMarketScope('georgia'),generationRoot=scope.generationRoot(owner),sourceRoot=sourceRoots[0];
 const report={version:1,kind:'georgia-native-private-preparation-v1',market:'georgia',invocation,owner,
  passed:false,completed:false,status:'starting',phase:'owner_controls',minimumYear:2015,intervalHours:48,
  sourceRequests:0,officialFxRequests:0,galleryRequests:0,historicalFxRequests:0,
  presentationPrepared:false,presentationStatus:'not_requested',pricingInputReadCalls:0,storageReadCalls:0,storageWriteCalls:0,
  privacyChecks:0,marketStateWrites:0,hostRequests:0,deletions:0,published:false,activated:false,runtimeChanged:false};
 let ownerFailure;const inputAvailability=new Map();
 try {
  const original=createStorage({market:'georgia',environment});
  let enabledScope;
  if(!assertEnabled){
   report.privacyChecks++;need((await original.assertPrivateBucket())?.verified===true,'private_bucket');
   const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
    import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
   // This one actual controls object authorizes this one boundary for both
   // sources. It is never retained as authority for a later operation.
   enabledScope=async()=>{const controls=validateCollectionControls(await original.readControls());
    return enabledSourceIds.every(id=>collectionEnabled(controls,id));};
  }else enabledScope=async()=>{for(const id of enabledSourceIds)if(await assertEnabled(id)===false)return false;return true;};
  const guard=async()=>{
   if(ownerFailure)throw ownerFailure;
   try{need(await enabledScope()!==false,'owner_disabled');return true;}catch(error){ownerFailure=error;throw error;}
  };
  await guard();report.phase='private_storage';
  const storage={market:'georgia',root:scope.root,
   assertPrivateBucket:async()=>{report.privacyChecks++;return original.assertPrivateBucket();},
   read:async(key,...args)=>{scope.key(key);need(sourceRoots.some(prefix=>key.startsWith(prefix))||key.startsWith(generationRoot+'/'),'storage_read_scope');
    report.storageReadCalls++;return original.read(key,...args);},
   write:async(key,bytes,condition,...args)=>{scope.immutable(key);
    need(key.startsWith(generationRoot+'/')&&condition&&Object.keys(condition).length===1&&condition.ifNoneMatch==='*','storage_write_scope');
    await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,...args);}};
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
  const originalReader=createInputReader({environment});
  const readObject=async input=>{await guard();report.pricingInputReadCalls++;const result=await originalReader(input);
   if(INITIAL_INPUTS.has(input?.key)&&['HEAD','GET'].includes(input.method)){
    const row=inputAvailability.get(input.key)??{key:input.key};row[input.method.toLowerCase()]=result===null?'absent':'present';
    inputAvailability.set(input.key,row);
   }return result;};
  const officialRequest=async(url,options)=>{
   need(url==='https://www.cbr.ru/scripts/XML_daily.asp'&&options?.method==='GET'&&report.officialFxRequests===0,'official_request_scope');
   const headers=new Headers(options.headers);need(!headers.has('authorization')&&!headers.has('cookie')&&!headers.has('proxy-authorization'),'official_credentials');
   await guard();report.officialFxRequests++;return request(url,{...options,redirect:'error',credentials:'omit'});
  };
  const unchanged=async()=>{
   need(same(invocation,verifyGeorgiaPreparationInvocation({root,environment})),'source_changed');
   need(same(plan,await readGeorgiaPreparationPlan(root)),'plan_changed');
  };
  const requestPresentation=createGeorgiaPresentationRequest({request,unchanged,assertAuthority:guard,report,
   sourceCount:plan.bootstrapSource.sourceCount,errorPrefix:'georgia_preparation_native_'});
  report.phase='preparation';
  const progress=async value=>{if(typeof value?.phase==='string'&&/^georgia_[a-z_]+$/.test(value.phase))report.phase=value.phase;await onProgress({phase:report.phase,
   sourceRequests:report.sourceRequests,officialFxRequests:report.officialFxRequests,
   galleryRequests:report.galleryRequests,historicalFxRequests:report.historicalFxRequests,
   pricingInputReadCalls:report.pricingInputReadCalls,storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls});};
  const result=await prepare({root,runtimeRoot:georgiaPricingRuntimeDirectory(environment.RUNNER_TEMP),runnerTemp:environment.RUNNER_TEMP,
   plan,owner,storage,sourceReference:plan.bootstrapSource,assertAuthority:guard,onProgress:progress,environment,readObject,
   requestFx:officialRequest,requestPresentation,now:clock});
  need(result?.prepared===true&&result.published===false&&result.sourceRequests===0&&result.officialFxRequests===1
   &&report.officialFxRequests===1&&result.reference?.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt
   &&result.reference.sourceRoot===sourceRoot&&result.reference.sourceReceiptSha256===plan.bootstrapSource.collectionSha256
   &&result.reference.runtimeSha===plan.runtimeSha&&same(result.reference.owner,owner)
   &&[result.reference.receiptSha256,result.reference.manifestSha256].every(value=>/^[a-f0-9]{64}$/.test(value??''))
   &&(isGeorgiaPreservingReference(plan.bootstrapSource)?georgiaSourceMatchesReference(result.manifest?.source,plan.bootstrapSource)
    :result.manifest?.source?.marketCoverageComplete===true)&&result.manifest?.minimumYear===2015
   &&result.sourceRows===plan.bootstrapSource.sourceCount&&Number.isSafeInteger(result.rows)&&result.rows>=0&&result.rows<=result.sourceRows
   &&result.sourceObservedAt===plan.bootstrapSource.sourceObservedAt&&iso(result.pricingAsOf)
   &&result.reference.sourceObservedAt===result.sourceObservedAt&&result.reference.pricingAsOf===result.pricingAsOf,'prepared_result');
  const emptyPresentation=result.sourceRows===0&&result.rows===0&&plan.bootstrapSource.sourceCount===0;
  need(natural(result.galleryRequests)&&result.galleryRequests===report.galleryRequests
   &&result.historicalFxRequests===report.historicalFxRequests
   &&(emptyPresentation?result.presentationPrepared===false&&result.presentationStatus==='not_applicable_empty_source'
     &&result.galleryRequests===0&&result.historicalFxRequests===0
    :result.presentationPrepared===true&&result.galleryRequests>0&&result.historicalFxRequests===1),'prepared_presentation_result');
  const receipt=result.receipt;
  need(receipt?.kind==='georgia-private-generation-v1'&&receipt.market==='georgia'&&receipt.published===false
   &&receipt.liveCatalogWrites===0&&receipt.deletions===0&&same(receipt.owner,owner)
   &&Array.isArray(receipt.files)&&receipt.files.some(file=>file.name==='PRICING_CONTEXT.tar.gz')
   &&sha(JSON.stringify(receipt))===result.reference.receiptSha256,'private_archive_result');
  await guard();await unchanged();
  const reference=Object.fromEntries(['generationId','manifestSha256','sourceObservedAt','pricingAsOf','sourceRoot','receiptSha256',
   'runtimeSha','sourceReceiptSha256'].map(key=>[key,result.reference[key]]));reference.owner=owner;
  const reconciliation=Object.fromEntries(COUNT_FIELDS.filter(key=>Number.isSafeInteger(result.manifest?.reconciliation?.[key])
   &&result.manifest.reconciliation[key]>=0).map(key=>[key,result.manifest.reconciliation[key]]));
  Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',sourceRows:result.sourceRows,rows:result.rows,
   sourceObservedAt:result.sourceObservedAt,pricingAsOf:result.pricingAsOf,reference,
   privateFiles:receipt.files.length,privateParts:receipt.files.reduce((sum,file)=>sum+file.parts.length,0),
   privateRawBytes:receipt.totalBytes,privateStoredBytes:receipt.storedBytes,
   presentationPrepared:result.presentationPrepared,presentationStatus:emptyPresentation?'not_applicable_empty_source':'prepared',
   reconciliation});
 }catch(error){report.status='failed';report.errorCode=safe(error);
  if(report.galleryRequests+report.historicalFxRequests>0)report.presentationStatus='failed';}
 report.initialInputAvailability=[...inputAvailability.values()].sort((a,b)=>a.key.localeCompare(b.key));
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 need(process.argv.length===3&&['--verify','--checkout','--prepare'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify') {
  const invocation=verifyGeorgiaPreparationInvocation(),plan=await readGeorgiaPreparationPlan(ROOT);need(plan.bootstrapSource!==null,'bootstrap_source_missing');
  process.stdout.write(JSON.stringify({verified:true,invocation,runtimeSha:plan.runtimeSha,sourceRows:plan.bootstrapSource?.sourceCount??null})+'\n');
 }else if(process.argv[2]==='--checkout') {
  // Also used in the isolated CI job, which has no invocation marker or data
  // credentials. This operation can only fetch/install the fixed public code.
  const result=await checkoutGeorgiaPricingRuntime({root:ROOT,runnerTemp:process.env.RUNNER_TEMP});
  process.stdout.write(JSON.stringify({checkedOut:true,runtimeSha:result.plan.runtimeSha,runtimeTree:result.plan.runtimeTree,verifiedInputs:result.inputs.length})+'\n');
 }else{
  const report=await runGeorgiaNativePreparation({onProgress:value=>process.stdout.write(JSON.stringify(value)+'\n')}),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
  need(bytes.length<=32768,'report_size');await fs.writeFile(GEORGIA_PREPARATION_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_PREPARATION_REPORT+'.sha256',sha(bytes)+'  '+GEORGIA_PREPARATION_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
