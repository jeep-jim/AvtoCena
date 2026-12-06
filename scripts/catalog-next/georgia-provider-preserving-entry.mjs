import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {createGeorgiaRetainedReader,captureGeorgiaRetainedMyAuto} from './georgia-retained-provider.mjs';
import {assembleGeorgiaProviderPreservingSource,enumerateGeorgiaProviderPreservingObjects} from './georgia-provider-preserving-source.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),AUTO='autopapa_georgia_open';
export const GEORGIA_ASSEMBLY_MARKER='.github/market-runs/catalog-next-georgia-provider-preserving-source.json';
export const GEORGIA_ASSEMBLY_PLAN='.github/market-plans/georgia-provider-preserving-source.json';
export const GEORGIA_ASSEMBLY_OPERATION='assemble-georgia-provider-preserving-source-v1';
export const GEORGIA_ASSEMBLY_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-provider-preserving-source.yml@refs/heads/main';
export const GEORGIA_ASSEMBLY_REPORT='catalog-next-georgia-provider-preserving-source-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_assembly_native_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=value=>createHash('sha256').update(value).digest('hex');
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const safe=error=>/^(?:georgia_[a-z0-9_]+|autopapa_[a-z0-9_]+|parser_(?:source_storage|market_reg)_[a-z0-9_]+|readonly_invocation_[a-z0-9_]+)$/.test(error?.message??'')
 &&error.message.length<=180?error.message:'georgia_assembly_native_failed';

export function verifyGeorgiaAssemblyInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_ASSEMBLY_WORKFLOW&&environment.GITHUB_JOB==='assemble'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_ASSEMBLY_MARKER,operation:GEORGIA_ASSEMBLY_OPERATION});
}
export function readGeorgiaAssemblyPlan({root=ROOT,invocation}={}){
 need(/^[a-f0-9]{40}$/.test(invocation?.approvedSourceSha??''),'plan_authority');let tree,bytes,value;
 try{const git=args=>execFileSync('git',['--no-replace-objects','--no-optional-locks',...args],
   {cwd:root,stdio:['ignore','pipe','ignore'],maxBuffer:16384});
  tree=git(['ls-tree','-z',invocation.approvedSourceSha,'--',GEORGIA_ASSEMBLY_PLAN]).toString('utf8');
  bytes=git(['show',invocation.approvedSourceSha+':'+GEORGIA_ASSEMBLY_PLAN]);value=JSON.parse(bytes.toString('utf8'));
 }catch{throw Error('georgia_assembly_native_plan_unverified');}
 need(tree.startsWith('100644 blob ')&&tree.endsWith('\t'+GEORGIA_ASSEMBLY_PLAN+'\0')&&tree.split('\0').length===2,'plan_regular_file');
 need(exact(value,['version','kind','autoPapaReference'])&&value.version===1&&value.kind==='georgia-provider-preserving-assembly-plan-v1','plan');
 if(value.autoPapaReference!==null){const ref=value.autoPapaReference;
  need(exact(ref,['sourceId','identity','sourceRoot','collectionSha256'])&&ref.sourceId===AUTO&&ref.identity?.attempt==='1'
   &&ref.sourceRoot===parserProviderSourceRoot('georgia',ref.identity,AUTO)&&digest(ref.collectionSha256),'plan_provider_reference');}
 return value;
}

/** This entry reads an existing complete provider archive and the verified
 * published baseline, then writes only this native owner's new source archive.
 * No supplier, SSH, FX, market state, generation or publication capability is
 * passed to assembly. Retained MyAuto remains explicitly unfresh/incomplete. */
export async function runGeorgiaProviderPreservingAssembly({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserSourceStorage,createControls=createParserMarketRegStorage,createRetainedReader=createGeorgiaRetainedReader,
 captureRetained=captureGeorgiaRetainedMyAuto,assemble=assembleGeorgiaProviderPreservingSource,enumerate=enumerateGeorgiaProviderPreservingObjects}={}){
 const invocation=verifyGeorgiaAssemblyInvocation({root,environment}),plan=readGeorgiaAssemblyPlan({root,invocation});
 need(plan.autoPapaReference!==null,'plan_unbound');
 const identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha},ownRoot=parserSourceRoot('georgia',identity);
 need(plan.autoPapaReference.sourceRoot!==parserProviderSourceRoot('georgia',identity,AUTO),'provider_owner');
 const report={version:1,kind:'georgia-native-provider-preserving-assembly-v1',market:'georgia',identity,invocation,
  passed:false,completed:false,assemblyComplete:false,captureComplete:false,marketCoverageComplete:false,phase:'owner_controls',
  sourceRequests:0,myautoRequests:0,officialFxRequests:0,hostRequests:0,storageCreateAttempts:0,sourceReadCalls:0,baselineReadCalls:0,
  ownerControlReads:0,privacyChecks:0,marketStateWrites:0,hostCatalogWrites:0,priceCalculations:0,deletions:0,
  publicationAuthority:false,withdrawalAuthority:false,published:false,activated:false,runtimeChanged:false};
 let failure;
 try{
  const controls=createControls({market:'georgia',environment});report.privacyChecks++;
  need((await controls.assertPrivateBucket())?.verified===true,'private_bucket');
  const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
   import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
  const guard=async()=>{
   if(failure)throw failure;
   try{need(same(invocation,verifyGeorgiaAssemblyInvocation({root,environment})),'native_changed');
    report.ownerControlReads++;need(collectionEnabled(validateCollectionControls(await controls.readControls()),AUTO),'owner_disabled');
    need(same(invocation,verifyGeorgiaAssemblyInvocation({root,environment})),'native_changed');return true;
   }catch(error){failure=error;throw error;}
  };
  await guard();report.startedAt=clock();need(iso(report.startedAt),'clock');report.phase='published_baseline';
  const originalReader=createRetainedReader({environment});
  const retainedCapture=await captureRetained({now:clock,assertAuthority:guard,storage:Object.freeze({
   assertPrivateBucket:async(...args)=>{report.privacyChecks++;return originalReader.assertPrivateBucket(...args);},
   read:async(...args)=>{report.baselineReadCalls++;return originalReader.read(...args);}})});
  await guard();report.phase='private_assembly';
  const own=createStorage({market:'georgia',identity,environment});need(own?.root===ownRoot,'storage_root');
  const ownKey=key=>{need(typeof key==='string'&&key.startsWith(ownRoot),'storage_scope');const tail=key.slice(ownRoot.length);
   if(['invocation.json','collection.json'].includes(tail))return;
   const match=/^(raw|response-receipts)\/retained-myauto\/([1-9]\d*)\.(bin|json)$/.exec(tail);
   need(match&&Number.isSafeInteger(Number(match[2]))&&String(Number(match[2]))===match[2]
    &&(match[1]==='raw'?match[3]==='bin':match[3]==='json'),'storage_scope');};
  const create=async(key,bytes,condition,options)=>{ownKey(key);
   need(exact(condition,['ifNoneMatch'])&&condition.ifNoneMatch==='*'&&bytes instanceof Uint8Array,'storage_create');
   await guard();if(options?.signal?.aborted)throw options.signal.reason;
   report.storageCreateAttempts++;return own.create(key,bytes,condition,options);};
  const storage=Object.freeze({root:ownRoot,
   assertPrivateBucket:async(...args)=>{report.privacyChecks++;return own.assertPrivateBucket(...args);},
   read:async(key,...args)=>{ownKey(key);report.sourceReadCalls++;return own.read(key,...args);},create,createAuthorized:create});
  const provider=createStorage({market:'georgia',identity:plan.autoPapaReference.identity,providerSourceId:AUTO,environment});
  need(provider?.root===plan.autoPapaReference.sourceRoot,'provider_storage_root');
  const openProviderStorage=async ref=>{need(same(ref,plan.autoPapaReference),'provider_reference');await guard();
   return Object.freeze({root:provider.root,
    assertPrivateBucket:async(...args)=>{report.privacyChecks++;return provider.assertPrivateBucket(...args);},
    read:async(key,...args)=>{need(typeof key==='string'&&key.startsWith(provider.root),'provider_read_scope');
     report.sourceReadCalls++;return provider.read(key,...args);}});};
  const args={identity,storage,autoPapaReference:plan.autoPapaReference,openProviderStorage,retainedCapture,assertAuthority:guard,now:clock};
  const source=georgiaProviderPreservingDescriptor(await assemble(args));
  need(same(source.sourceIdentity,identity)&&source.sourceRoot===ownRoot&&same(source.providerReferences,[plan.autoPapaReference]),'assembly_binding');
  const assertFresh=()=>{const observed=Date.parse(source.sourceObservedAt),finished=clock();need(iso(finished)&&finished>=report.startedAt
   &&observed<=Date.parse(finished)&&Date.parse(finished)-observed<=48*3600000,'source_age');};assertFresh();
  report.phase='complete_replay';
  const inventory=await enumerate({identity,storage,expectedCollectionSha256:source.collection.sha256,openProviderStorage});
  need(inventory?.version===2&&inventory.kind==='georgia-provider-preserving-inventory-v2'&&same(inventory.identity,identity)
   &&inventory.sourceRoot===ownRoot&&inventory.collectionSha256===source.collection.sha256&&inventory.sourceCount===source.sourceCount
   &&inventory.sourceDescriptorSha256===hash(JSON.stringify(source))
   &&inventory.sourceObservedAt===source.sourceObservedAt&&inventory.assemblyComplete===true&&inventory.captureComplete===false
   &&inventory.marketCoverageComplete===false&&inventory.deletionAuthority===false&&same(inventory.providerReferences,source.providerReferences)
   &&Array.isArray(inventory.objects)&&natural(inventory.objectCount)&&inventory.objectCount===inventory.objects.length,'inventory');
  await guard();need(same(plan,readGeorgiaAssemblyPlan({root,invocation})),'plan_changed');assertFresh();
  Object.assign(report,{passed:true,completed:true,phase:'complete',assemblyComplete:true,sourceCount:source.sourceCount,
   freshAutoPapaRows:source.providers[0].sourceCount,retainedMyAutoRows:source.providers[1].sourceCount,
   sourceObservedAt:source.sourceObservedAt,retainedBaseline:structuredClone(source.retainedBaseline),verifiedSourceObjects:inventory.objectCount,
   sourceReference:{version:2,kind:'georgia-provider-preserving-reference-v2',identity,collectionSha256:source.collection.sha256,
    sourceObservedAt:source.sourceObservedAt,sourceCount:source.sourceCount,providerReferences:structuredClone(source.providerReferences)}});
 }catch(error){report.phase='failed';report.errorCode=safe(error);}
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--assemble'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify'){
  const invocation=verifyGeorgiaAssemblyInvocation(),plan=readGeorgiaAssemblyPlan({invocation});need(plan.autoPapaReference!==null,'plan_unbound');
  process.stdout.write(JSON.stringify({verified:true,invocation,autoPapaReference:plan.autoPapaReference})+'\n');
 }else{
  const report=await runGeorgiaProviderPreservingAssembly(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
  need(bytes.length<=32768,'report_size');await fs.writeFile(GEORGIA_ASSEMBLY_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_ASSEMBLY_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_ASSEMBLY_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
