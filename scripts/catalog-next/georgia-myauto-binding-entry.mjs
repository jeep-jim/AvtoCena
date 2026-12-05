import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {MYAUTO_MODERN_SOURCE_ID,MYAUTO_MODERN_NO_AUTHORITY} from './georgia-myauto-modern-scope.mjs';
import {MYAUTO_BINDING_SAVED_SOURCE,discoverSavedMyAutoListingBindings} from './georgia-myauto-binding.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_binding_native_'+code);};
const safe=error=>{
 let value;try{value=Object.getOwnPropertyDescriptor(error??{},'message')?.value;}catch{}
 return typeof value==='string'&&/^(?:georgia_myauto_binding|georgia_myauto_modern_(?:scope|observation|analysis)|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,120}$/.test(value)
  ?value:'georgia_myauto_binding_native_failed';
};
export const MYAUTO_BINDING_MARKER='.github/market-runs/catalog-next-georgia-myauto-binding.json';
export const MYAUTO_BINDING_OPERATION='discover-saved-myauto-listing-bindings-v1';
export const MYAUTO_BINDING_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-myauto-binding.yml@refs/heads/main';
export const MYAUTO_BINDING_REPORT='catalog-next-georgia-myauto-binding-report.json';

export function serializeMyAutoBindingReport(report){
 const value=JSON.stringify(report);need(typeof value==='string'&&Buffer.byteLength(value)<=512*1024,'report_size');
 return Buffer.from(value+'\n');
}

export function verifyMyAutoBindingInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===MYAUTO_BINDING_WORKFLOW&&environment.GITHUB_JOB==='discover'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')
  &&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MYAUTO_BINDING_MARKER,operation:MYAUTO_BINDING_OPERATION});
}

/** Native saved-data diagnostic: controls plus exact private source reads only.
 * The reviewed source collection is a code constant, never a marker selector. */
export async function runMyAutoBindingDiscovery({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
 createControls=createParserMarketRegStorage,assertEnabled,discover=discoverSavedMyAutoListingBindings,clock=()=>new Date().toISOString()}={}){
 const invocation=verifyMyAutoBindingInvocation({root,environment}),pin=MYAUTO_BINDING_SAVED_SOURCE;
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const report={version:1,kind:'georgia-native-myauto-listing-bindings-v1',owner,invocation,...MYAUTO_MODERN_NO_AUTHORITY,
  providerRequests:0,hostSessions:0,storageReadCalls:0,storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,
  officialFxRequests:0,runtimeChanged:false,activated:false,evaluatedScripts:0,passed:false,completed:false,
  phase:'owner_controls',result:null};
 let ownerFailure;
 const fresh=()=>need(same(invocation,verifyMyAutoBindingInvocation({root,environment})),'source_changed');
 try{
  if(!assertEnabled){
   const controls=createControls({market:'georgia',environment});need((await controls.assertPrivateBucket())?.verified===true,'private_controls');
   const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
    import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
   assertEnabled=async()=>collectionEnabled(validateCollectionControls(await controls.readControls()),MYAUTO_MODERN_SOURCE_ID);
  }
  const guard=async(sourceId=MYAUTO_MODERN_SOURCE_ID)=>{
   need(sourceId===MYAUTO_MODERN_SOURCE_ID,'owner_scope');if(ownerFailure)throw ownerFailure;
   try{need(await assertEnabled(sourceId)!==false,'owner_disabled');fresh();return true;}
   catch(error){ownerFailure=Error(error?.message==='georgia_myauto_binding_native_owner_disabled'
    ||error?.message==='collection_disabled_by_owner:'+MYAUTO_MODERN_SOURCE_ID?'georgia_myauto_binding_native_owner_disabled':'georgia_myauto_binding_native_owner_unverified');throw ownerFailure;}
  };
  await guard();report.startedAt=clock();report.phase='saved_source';
  const original=createStorage({market:'georgia',identity:pin.identity,environment});need(original.root===pin.sourceRoot,'source_root');
  const allowed=new Set(['invocation.json','collection.json',...[1,2,3,4].flatMap(sequence=>[
   'raw/myauto-list/'+sequence+'.bin','response-receipts/myauto-list/'+sequence+'.json'])].map(tail=>pin.sourceRoot+tail));
  const storage=Object.freeze({root:pin.sourceRoot,assertPrivateBucket:async()=>{
   await guard();need((await original.assertPrivateBucket())?.verified===true,'private_bucket');return {verified:true};
  },read:async key=>{need(allowed.has(key),'read_scope');await guard();report.storageReadCalls++;return original.read(key);}});
  await storage.assertPrivateBucket();report.phase='saved_javascript_analysis';
  const result=await discover({storage,assertAuthority:guard});
  need(result?.kind==='georgia-saved-myauto-listing-bindings-v1'&&result.providerRequests===0&&result.evaluatedScripts===0
   &&result.diagnosticOnly===true&&result.sourceCompleteness===false&&result.publicationAuthority===false&&result.withdrawalAuthority===false
   &&same(result.sourceReference,{identity:pin.identity,sourceRoot:pin.sourceRoot,collection:pin.collection})
   &&same(result.main,pin.main)&&result.verifiedObjects===10,'result_binding');
  await guard();fresh();Object.assign(report,{passed:true,completed:true,phase:'complete',result});
 }catch(error){report.errorCode=safe(error);report.phase='failed';}
 report.finishedAt=clock();serializeMyAutoBindingReport(report);return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===3&&['--verify','--discover'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify'){
   const invocation=verifyMyAutoBindingInvocation();process.stdout.write(JSON.stringify({verified:true,invocation,
    sourceReference:MYAUTO_BINDING_SAVED_SOURCE,providerRequests:0,hostSessions:0,storageCreateAttempts:0})+'\n');
  }else{
   const report=await runMyAutoBindingDiscovery(),bytes=serializeMyAutoBindingReport(report);
   await fs.writeFile(path.join(ROOT,MYAUTO_BINDING_REPORT),bytes,{flag:'wx',mode:0o600});
   await fs.writeFile(path.join(ROOT,MYAUTO_BINDING_REPORT+'.sha256'),hash(bytes)+'  '+MYAUTO_BINDING_REPORT+'\n',{flag:'wx',mode:0o600});
   process.stdout.write(JSON.stringify({kind:report.kind,passed:report.passed,errorCode:report.errorCode??null,
    providerRequests:0,hostSessions:0,storageReadCalls:report.storageReadCalls,storageCreateAttempts:0,
    verifiedObjects:report.result?.verifiedObjects??0,reportSha256:hash(bytes)})+'\n');if(!report.passed)process.exitCode=1;
  }
 }catch(error){process.stdout.write(JSON.stringify({phase:'georgia_myauto_binding_failed',errorCode:safe(error)})+'\n');process.exitCode=1;}
}
