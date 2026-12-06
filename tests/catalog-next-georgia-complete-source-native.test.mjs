import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectCompleteGeorgiaSource} from '../scripts/catalog-next/georgia-complete-source-native.mjs';
import {GEORGIA_COMPLETE_SOURCE_ROOT} from '../scripts/catalog-next/georgia-complete-source-entry.mjs';

const ids=['autopapa_georgia_open','myauto_georgia_list'],identity={runId:'967',attempt:'1',revision:'a'.repeat(40)};
async function fixture(run){const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-complete-native-test-'));try{await run({root:process.cwd(),directory});}finally{await fs.rm(directory,{recursive:true,force:true});}}
function dependencies(){
 const events=[],directories=[],children=new Map(),references=ids.map(sourceId=>({sourceId,identity,sourceRoot:parserProviderSourceRoot('georgia',identity,sourceId),collectionSha256:(sourceId===ids[0]?'b':'c').repeat(64)}));
 const storage={root:parserSourceRoot('georgia',identity),assertPrivateBucket:async()=>events.push('aggregate-private')};
 const host=async args=>{assert.equal(args.privateKey,'PRIVATE_SOURCE_KEY');assert.equal((await fs.stat(args.directory)).mode&0o777,0o700);directories.push(args.directory);
  events.push('open:'+args.sourceId);return {request:async url=>{assert.equal(url,'synthetic-closed-'+args.sourceId);events.push('get:'+args.sourceId);return {status:200};},
   close:async()=>events.push('close:'+args.sourceId)};};
 const source={identity,sourceRoot:storage.root,captureComplete:true,marketCoverageComplete:true,sourceCount:2,providerReferences:references,collection:{key:storage.root+'collection.json',bytes:100,sha256:'d'.repeat(64)}};
 return {identity,storage,privateKey:'PRIVATE_SOURCE_KEY',events,directories,children,references,source,
  assertAuthority:async sourceId=>{assert.ok(ids.includes(sourceId));events.push('owner:'+sourceId);return true;},openAutoPapaHost:host,openMyAutoHost:host,
  createProviderStorage:async({sourceId,identity:owner,sourceRoot})=>{assert.deepEqual(owner,identity);assert.equal(sourceRoot,parserProviderSourceRoot('georgia',identity,sourceId));
   const child={root:sourceRoot,assertPrivateBucket:async()=>events.push('private:'+sourceId),read:async()=>null,create:async()=>{}};children.set(sourceId,child);return child;},
  collect:async({identity:owner,createProviderStorage,request,onProgress})=>{assert.deepEqual(owner,identity);for(const sourceId of ids){await createProviderStorage({sourceId,identity:owner,sourceRoot:parserProviderSourceRoot('georgia',owner,sourceId)});
   await request(sourceId,'synthetic-closed-'+sourceId,{});await onProgress({phase:'source_response_retained',sourceId});}return source;},
  enumerate:async({identity:owner,expectedCollectionSha256,openProviderStorage})=>{assert.deepEqual(owner,identity);assert.equal(expectedCollectionSha256,source.collection.sha256);
   for(const ref of references){const child=await openProviderStorage(ref);assert.deepEqual(Object.keys(child).sort(),['assertPrivateBucket','read','root']);assert.equal(child.root,ref.sourceRoot);}
   return {deletionAuthority:false,collectionSha256:source.collection.sha256,providerReferences:references,objectCount:10};}
 };
}
test('native composition owns two fixed host sessions, one real capture identity, truthful request counters and cleanup',async()=>fixture(async args=>{
 const f=dependencies(),progress=[],result=await collectCompleteGeorgiaSource({...args,...f,onProgress:async value=>progress.push(value)});
 assert.equal(result.sourceRequests,2);assert.equal(result.providerRequests,2);assert.equal(result.providerResponses,2);assert.equal(result.hostSessions,2);
 assert.deepEqual(result.sourceRoots,[f.storage.root,...f.references.map(ref=>ref.sourceRoot)]);assert.deepEqual(result.providerRequestCounts,{autopapa_georgia_open:1,myauto_georgia_list:1});
 assert.deepEqual(progress.map(row=>[row.sourceRequests,row.hostSessions]),[[1,1],[2,2]]);assert.equal(result.inventory.objectCount,10);
 assert.deepEqual(f.events.filter(row=>row.startsWith('close:')),ids.map(id=>'close:'+id));assert.doesNotMatch(JSON.stringify(result),/PRIVATE_/);
 for(const directory of f.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));
test('the entry default controller root satisfies the native canonical-directory boundary',async()=>fixture(async args=>{
 assert.equal(GEORGIA_COMPLETE_SOURCE_ROOT,await fs.realpath(GEORGIA_COMPLETE_SOURCE_ROOT));
 const f=dependencies(),result=await collectCompleteGeorgiaSource({...args,...f,root:GEORGIA_COMPLETE_SOURCE_ROOT});
 assert.equal(result.sourceRequests,2);assert.equal(result.hostSessions,2);
 await assert.rejects(collectCompleteGeorgiaSource({...args,...dependencies(),root:GEORGIA_COMPLETE_SOURCE_ROOT+'/'}),/directories/);
}));
test('owner revocation during session startup cannot issue a provider GET and still closes/removes the started session',async()=>fixture(async args=>{
 const f=dependencies(),open=f.openAutoPapaHost;let disabled=false;f.assertAuthority=async()=>!disabled;f.openAutoPapaHost=async value=>{const host=await open(value);disabled=true;return host;};
 await assert.rejects(collectCompleteGeorgiaSource({...args,...f}),error=>{assert.match(error.message,/owner_disabled/);assert.equal(error.report.sourceRequests,0);assert.equal(error.report.hostSessions,1);return true;});
 assert.equal(f.events.some(row=>row.startsWith('get:')),false);assert.deepEqual(f.events.filter(row=>row.startsWith('close:')),['close:'+ids[0]]);
 for(const directory of f.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));
test('a partial source failure retains honest attempts, closes every started session and never reports complete inventory',async()=>fixture(async args=>{
 const f=dependencies(),open=f.openMyAutoHost;f.openMyAutoHost=async args=>{const host=await open(args);return {...host,request:async()=>{throw Error('PRIVATE_PROVIDER_DETAIL');}};};
 await assert.rejects(collectCompleteGeorgiaSource({...args,...f}),error=>{assert.equal(error.message,'georgia_complete_native_capture_failed');assert.equal(error.report.sourceRequests,2);
  assert.equal(error.report.providerResponses,1);assert.equal(error.report.hostSessions,2);assert.doesNotMatch(JSON.stringify(error),/PRIVATE_/);return true;});
 assert.deepEqual(f.events.filter(row=>row.startsWith('close:')),ids.map(id=>'close:'+id));
}));
test('the native request capability rejects a sibling failure after an awaited guard and never starts the GET',async()=>fixture(async args=>{
 const f=dependencies(),failure=Error('georgia_source_immutable_readback_failed');
 let armed=false,enter,release;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
 const guard=f.assertAuthority,open=f.openAutoPapaHost;
 f.assertAuthority=async id=>{const enabled=await guard(id);if(armed){armed=false;enter();await released;}return enabled;};
 f.openAutoPapaHost=async value=>{const host=await open(value);armed=true;return host;};
 f.collect=async input=>{
  await input.createProviderStorage({sourceId:ids[0],identity,sourceRoot:parserProviderSourceRoot('georgia',identity,ids[0])});
  const pending=input.requestAuthorized(ids[0],'synthetic-closed-'+ids[0],{});
  await entered;input.onFatal(failure);release();await assert.rejects(pending,error=>error===failure);throw failure;
 };
 await assert.rejects(collectCompleteGeorgiaSource({...args,...f}),error=>error.message===failure.message&&error.report.sourceRequests===0);
 assert.equal(f.events.some(value=>value.startsWith('get:')),false);assert.deepEqual(f.events.filter(value=>value.startsWith('close:')),['close:'+ids[0]]);
}));
test('a meaningful finite storage failure survives native session cleanup failures without private causes',async()=>fixture(async args=>{
 const f=dependencies(),collect=f.collect,open=f.openAutoPapaHost;
 const storageDiagnostic={method:'PUT',area:'source',part:'body',attempts:1,transportCode:'TIMEOUT'};
 const immutableDiagnostic={version:1,objectKind:'raw',phase:'readback',writeAttempts:1,readbacks:1,confirmedAbsences:0,
  writeAcknowledged:false,readback:'failed',writeDiagnostic:storageDiagnostic,
  readDiagnostic:{method:'GET',area:'source',part:'body',attempts:1,httpStatus:503}};
 f.openAutoPapaHost=async value=>{const host=await open(value);return {...host,close:async()=>{await host.close();throw Error('PRIVATE_CLEANUP_REASON');}};};
 f.collect=async input=>{await collect(input);throw Object.assign(Error('georgia_source_immutable_readback_failed'),{storageDiagnostic,immutableDiagnostic});};
 await assert.rejects(collectCompleteGeorgiaSource({...args,...f}),error=>{
  assert.equal(error.message,'georgia_source_immutable_readback_failed');assert.deepEqual(error.storageDiagnostic,storageDiagnostic);
  assert.deepEqual(error.immutableDiagnostic,immutableDiagnostic);assert.deepEqual(error.report.cleanupFailures,['host_close']);
  assert.doesNotMatch(JSON.stringify(error),/PRIVATE_/);return true;
 });
 assert.deepEqual(f.events.filter(value=>value.startsWith('close:')),ids.map(id=>'close:'+id));
}));
test('native collection rejects foreign identities, parent/sibling source roots and another market before any host startup',async()=>fixture(async args=>{
 for(const delta of [{sourceId:'green'},{identity:{...identity,runId:'968'}},{sourceRoot:parserSourceRoot('georgia',identity)}]){
  const f=dependencies();f.collect=async({createProviderStorage})=>createProviderStorage({sourceId:ids[0],identity,sourceRoot:parserProviderSourceRoot('georgia',identity,ids[0]),...delta});
  await assert.rejects(collectCompleteGeorgiaSource({...args,...f}),/provider_scope/);assert.equal(f.events.some(row=>row.startsWith('open:')),false);
 }
}));
test('cross-owner legacy captures cannot be accepted by unified native composition even when both providers claim complete',async()=>fixture(async args=>{
 const f=dependencies(),collect=f.collect;f.collect=async input=>({...await collect(input),providerReferences:f.references.map(ref=>({...ref,identity:{...identity,runId:'968'}}))});
 await assert.rejects(collectCompleteGeorgiaSource({...args,...f}),/complete_result/);assert.deepEqual(f.events.filter(row=>row.startsWith('close:')),ids.map(id=>'close:'+id));
}));
