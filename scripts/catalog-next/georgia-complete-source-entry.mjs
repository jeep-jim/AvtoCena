import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {GEORGIA_REQUIRED_SOURCE_IDS} from './georgia-saved-source.mjs';
import {safeGeorgiaSourceStorageDiagnostic,safeGeorgiaSourceImmutableDiagnostic} from './georgia-source-immutable-write.mjs';

export const GEORGIA_COMPLETE_SOURCE_ROOT=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
const ROOT=GEORGIA_COMPLETE_SOURCE_ROOT;
export const GEORGIA_COMPLETE_SOURCE_MARKER='.github/market-runs/catalog-next-georgia-complete-source.json';
export const GEORGIA_COMPLETE_SOURCE_OPERATION='collect-complete-georgia-saved-source-v1';
export const GEORGIA_COMPLETE_SOURCE_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-complete-source.yml@refs/heads/main';
export const GEORGIA_COMPLETE_SOURCE_REPORT='catalog-next-georgia-complete-source-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_complete_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const safe=error=>/^(?:georgia_[a-z0-9_]+|myauto_[a-z0-9_]+|parser_(?:source_storage|market_reg)_[a-z0-9_]+|readonly_invocation_[a-z0-9_]+)$/.test(error?.message??'')
 &&error.message.length<=180?error.message:'georgia_complete_native_failed';
const collectCompleteGeorgiaSource=async args=>(await import('./georgia-complete-source-native.mjs')).collectCompleteGeorgiaSource(args);

export function verifyGeorgiaCompleteSourceInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_COMPLETE_SOURCE_WORKFLOW&&environment.GITHUB_JOB==='collect'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_COMPLETE_SOURCE_MARKER,operation:GEORGIA_COMPLETE_SOURCE_OPERATION});
}

/** Accepted generations use physical provider subtrees of one real native
 * owner. Separate historical provider runs remain diagnostic inputs only. */
export function validateGeorgiaOwnedCompleteSource(source,identity){
 const sourceRoot=parserSourceRoot('georgia',identity);
 need(source?.market==='georgia'&&same(source.identity,identity)&&source.sourceRoot===sourceRoot
  &&source.captureComplete===true&&source.marketCoverageComplete===true
  &&same(source.requiredSourceIds,GEORGIA_REQUIRED_SOURCE_IDS)&&natural(source.sourceCount)
  &&Number.isSafeInteger(source.totalPageCount)&&source.totalPageCount>=2
  &&iso(source.sourceStartedAt)&&iso(source.sourceObservedAt)&&iso(source.sourceFinishedAt)
  &&source.sourceStartedAt<=source.sourceObservedAt&&source.sourceObservedAt<=source.sourceFinishedAt
  &&source.collection?.key===sourceRoot+'collection.json'&&digest(source.collection.sha256)
  &&Number.isSafeInteger(source.collection.bytes)&&source.collection.bytes>0,'complete_result');
 need(Array.isArray(source.providerReferences)&&source.providerReferences.length===2
  &&Array.isArray(source.providers)&&source.providers.length===2,'provider_result');
 let total=0,pages=0;
 for(const [index,sourceId]of GEORGIA_REQUIRED_SOURCE_IDS.entries()){
  const ref=source.providerReferences[index],provider=source.providers[index];
  need(ref?.sourceId===sourceId&&same(ref.identity,identity)
   &&ref.sourceRoot===parserProviderSourceRoot('georgia',identity,sourceId)&&digest(ref.collectionSha256),'provider_binding');
  need(provider?.sourceId===sourceId&&provider.status==='captured_complete'&&natural(provider.sourceCount)
   &&Number.isSafeInteger(provider.pageCount)&&provider.pageCount>0
   &&same(provider.providerReference,ref),'provider_complete');
  total+=provider.sourceCount;pages+=provider.pageCount;
 }
 need(total===source.sourceCount&&pages===source.totalPageCount,'provider_totals');return source;
}

/** No catalog/pointer/deletion/runtime capability. The native composition owns
 * the two fixed transports; the entry owns real invocation and storage roots. */
export async function runGeorgiaCompleteSource({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
 createControls=createParserMarketRegStorage,collect=collectCompleteGeorgiaSource,assertEnabled,
 clock=()=>new Date().toISOString(),onProgress=async()=>{}}={}){
 const invocation=verifyGeorgiaCompleteSourceInvocation({root,environment}),identity={runId:environment.GITHUB_RUN_ID,
  attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const report={version:1,kind:'georgia-native-complete-source-v1',identity,invocation,minimumYear:2015,
  passed:false,completed:false,phase:'owner_controls',captureComplete:false,marketCoverageComplete:false,
  sourceRequests:0,hostSessions:0,storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,
  priceCalculations:0,officialFxRequests:0,runtimeChanged:false,activated:false};
 let directory,ownerFailure;
 try{
  const fresh=()=>need(same(invocation,verifyGeorgiaCompleteSourceInvocation({root,environment})),'source_changed');
  let enabledScope;
  if(!assertEnabled){const controls=createControls({market:'georgia',environment});await controls.assertPrivateBucket();
   const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
    import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
   // One fresh owner object is the authority for this one operation. No result
   // survives into a later source request or mutation and no TTL is used.
   enabledScope=async ids=>{const current=validateCollectionControls(await controls.readControls());
    return ids.every(id=>collectionEnabled(current,id));};
  }else enabledScope=async ids=>{for(const id of ids)if(await assertEnabled(id)===false)return false;return true;};
  const guard=async sourceId=>{
   need(sourceId===undefined||GEORGIA_REQUIRED_SOURCE_IDS.includes(sourceId),'owner_scope');if(ownerFailure)throw ownerFailure;
   try{need(await enabledScope(sourceId?[sourceId]:GEORGIA_REQUIRED_SOURCE_IDS)!==false,'owner_disabled');
    fresh();return true;
   }catch(error){ownerFailure=Error(error?.message==='georgia_complete_native_owner_disabled'
    ||/^collection_disabled_by_owner:/.test(error?.message??'')?'georgia_complete_native_owner_disabled':'georgia_complete_native_owner_unverified');throw ownerFailure;}
  };
  await guard();report.startedAt=clock();report.phase='private_source';
  const ownRoot=parserSourceRoot('georgia',identity),children=new Map();
  const wrap=(original,expected,sourceId)=>{
   need(original?.root===expected,'storage_root');
   const key=value=>{need(typeof value==='string'&&value.startsWith(expected),'storage_scope');
    if(!sourceId)need(['invocation.json','collection.json'].includes(value.slice(expected.length)),'aggregate_scope');return value;};
   const createAuthorized=async(value,bytes,condition,options)=>{options?.signal?.throwIfAborted();key(value);need(condition?.ifNoneMatch==='*'&&Object.keys(condition).length===1,'immutable_condition');
    await guard();options?.signal?.throwIfAborted();report.storageCreateAttempts++;return original.create(value,bytes,condition,options);};
   // Reads retain the real private ACL/body checks. Only this closed-over
   // capability can mutate, and it always obtains fresh owner authority.
   return Object.freeze({root:expected,assertPrivateBucket:options=>original.assertPrivateBucket(options),
    read:async(value,options)=>{options?.signal?.throwIfAborted();key(value);return original.read(value,options);},create:createAuthorized,createAuthorized});
  };
  const storage=wrap(createStorage({market:'georgia',identity,environment}),ownRoot,null);await storage.assertPrivateBucket();
  const createProviderStorage=async({sourceId,identity:childIdentity,sourceRoot})=>{
   need(GEORGIA_REQUIRED_SOURCE_IDS.includes(sourceId)&&same(childIdentity,identity)
    &&sourceRoot===parserProviderSourceRoot('georgia',identity,sourceId)&&!children.has(sourceId),'provider_scope');
   await guard();const child=wrap(createStorage({market:'georgia',identity,providerSourceId:sourceId,environment}),sourceRoot,sourceId);
   await child.assertPrivateBucket();children.set(sourceId,child);return child;
  };
  directory=await fs.mkdtemp(path.join(await fs.realpath(environment.RUNNER_TEMP),'georgia-complete-source-'));
  report.phase='source_collection';
  const progress=async value=>{
   const row={phase:'georgia_source_progress'};
   if(GEORGIA_REQUIRED_SOURCE_IDS.includes(value?.sourceId))row.sourceId=value.sourceId;
   for(const key of ['pageNumber','pageCount','sourceCount','rawRows','sourceRequests','hostSessions','httpStatus','attempt'])
    if(natural(value?.[key]))row[key]=value[key];
   for(const key of ['sourceRequests','hostSessions'])if(natural(value?.[key]))report[key]=Math.max(report[key],value[key]);
   await onProgress(row);
  };
  const result=await collect({root,directory,privateKey:environment.SSH_PRIVATE_KEY,identity,storage,createProviderStorage,
   assertAuthority:guard,now:clock,onProgress:progress});
  const source=validateGeorgiaOwnedCompleteSource(result?.source,identity);
  need(natural(result.providerRequests)&&result.providerRequests>=source.totalPageCount
   &&Number.isSafeInteger(result.hostSessions)&&result.hostSessions===2
   &&same(result.sourceRoots,[ownRoot,...source.providerReferences.map(row=>row.sourceRoot)]),'transport_result');
  need(result.inventory?.sourceRoot===ownRoot&&result.inventory.collectionSha256===source.collection.sha256
   &&result.inventory.captureComplete===true&&result.inventory.marketCoverageComplete===true
   &&result.inventory.sourceCount===source.sourceCount&&result.inventory.sourceObservedAt===source.sourceObservedAt
   &&same(result.inventory.providerReferences,source.providerReferences)
   &&natural(result.inventory.objectCount)&&result.inventory.objectCount>=6+2*source.totalPageCount,'verified_inventory');
  await guard();
  Object.assign(report,{passed:true,completed:true,phase:'complete',captureComplete:true,marketCoverageComplete:true,
   sourceRequests:result.providerRequests,hostSessions:result.hostSessions,sourceCount:source.sourceCount,
   pageCount:source.totalPageCount,sourceStartedAt:source.sourceStartedAt,sourceObservedAt:source.sourceObservedAt,
   sourceFinishedAt:source.sourceFinishedAt,verifiedSourceObjects:result.inventory.objectCount,
   providers:source.providers.map(row=>({sourceId:row.sourceId,status:row.status,sourceCount:row.sourceCount,pageCount:row.pageCount,
    rawRows:row.rawRows,sourceStartedAt:row.sourceStartedAt,sourceObservedAt:row.sourceObservedAt,sourceFinishedAt:row.sourceFinishedAt})),
   sourceReference:{identity,collectionSha256:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,
    sourceCount:source.sourceCount,providerReferences:source.providerReferences}});
 }catch(error){report.errorCode=safe(error);
  for(const key of ['sourceRequests','hostSessions'])if(natural(error?.report?.[key]))report[key]=Math.max(report[key],error.report[key]);
  const storageDiagnostic=safeGeorgiaSourceStorageDiagnostic(error?.storageDiagnostic),immutableDiagnostic=safeGeorgiaSourceImmutableDiagnostic(error?.immutableDiagnostic);
  if(storageDiagnostic)report.storageDiagnostic=storageDiagnostic;if(immutableDiagnostic)report.immutableDiagnostic=immutableDiagnostic;
  if(Array.isArray(error?.report?.cleanupFailures))report.cleanupFailures=error.report.cleanupFailures.filter(value=>['host_close','directory_remove'].includes(value));
 }finally{if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});report.finishedAt=clock();}
 return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--collect','--collect-on-host'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation:verifyGeorgiaCompleteSourceInvocation()})+'\n');
 else{const onProgress=row=>process.stdout.write(JSON.stringify(row)+'\n');
  const report=process.argv[2]==='--collect-on-host'
   ?await (await import('./georgia-complete-source-host-controller.mjs')).runGeorgiaCompleteSourceOnHost({root:ROOT,
    verifyInvocation:verifyGeorgiaCompleteSourceInvocation,onProgress})
   :await runGeorgiaCompleteSource({onProgress});
  const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
  need(bytes.length<=32768,'report_size');await fs.writeFile(GEORGIA_COMPLETE_SOURCE_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_COMPLETE_SOURCE_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_COMPLETE_SOURCE_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
