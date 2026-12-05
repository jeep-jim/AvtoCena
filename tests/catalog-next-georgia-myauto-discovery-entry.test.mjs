import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {runSavedMyAutoDiscovery,verifyMyAutoDiscoveryInvocation,MYAUTO_DISCOVERY_MARKER,MYAUTO_DISCOVERY_OPERATION,MYAUTO_DISCOVERY_WORKFLOW} from '../scripts/catalog-next/georgia-myauto-discovery-entry.mjs';
import {createParserSourceStorage} from '../scripts/catalog-next/parser-source-storage.mjs';
import {readSavedMyAutoSearchDiscovery} from '../scripts/catalog-next/georgia-myauto-discovery.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {discoveryFixture} from './helpers/georgia-myauto-discovery-fixture.mjs';
const execute=promisify(execFile),git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function nativeFixture(work,{mixed=false}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-discovery-native-')),root=path.join(directory,'repo'),event=path.join(directory,'event.json');
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');
  await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed\n');await git(root,'add','--all');await git(root,'commit','-qm','reviewed');
  const reviewed=await git(root,'rev-parse','HEAD');await fs.writeFile(path.join(root,MYAUTO_DISCOVERY_MARKER),JSON.stringify({version:1,operation:MYAUTO_DISCOVERY_OPERATION,approvedSourceSha:reviewed}));
  if(mixed)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed\n');
  await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:reviewed,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'931',
    GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_WORKFLOW_REF:MYAUTO_DISCOVERY_WORKFLOW,GITHUB_JOB:'discover',JSON_STORAGE_DRIVER:'object',
    YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
    YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_STORAGE_SECRET'};
  await work({root,environment});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}
function deps(f){
 let writes=0;const scope={reference:f.reference,assertEnabled:async id=>{assert.equal(id,'myauto_georgia_list');return true;},
   createStorage:values=>{assert.equal(values.market,'georgia');assert.deepEqual(values.identity,f.reference.identity);return {...f.storage,create:()=>{writes++;throw Error('write forbidden');}};},
   readSaved:async values=>{assert.deepEqual(Object.keys(values.storage).sort(),['assertPrivateBucket','read','root']);return readSavedMyAutoSearchDiscovery(values);}};
 return {...scope,writes:()=>writes};
}

test('native exact-head composition reads the six historical objects and emits only schemas, without writes or supplier/SSH capabilities',async()=>nativeFixture(async args=>{
 const f=discoveryFixture(),d=deps(f),report=await runSavedMyAutoDiscovery({...args,...d});
 assert.equal(report.passed,true,report.errorCode);assert.equal(report.completed,true);assert.equal(report.phase,'complete');
 assert.equal(report.sourceBinding.verifiedObjects,6);assert.equal(report.sourceBinding.sourceObservedAt,f.reference.observedAt);
 assert.equal(report.analysis.forms.count,2);assert.equal(report.providerRequests,0);assert.equal(report.sshSessions,0);assert.equal(report.storageWrites,0);
 assert.equal(report.marketStateWrites,0);assert.equal(report.runtimeChanged,false);assert.equal(report.sourceCompleteness,false);assert.equal(d.writes(),0);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|PERSONAL_|78349126|92763|response\.locations/);
}));
test('actual signed private REG capability uses GET only and stops on a changed bucket grant',async()=>nativeFixture(async args=>{
 for(const revoke of [false,true]){
  const f=discoveryFixture(),d=deps(f),calls=[],prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';let policies=0;
  const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const fetcher=async(input,options)=>{
   const url=new URL(input),key=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;calls.push({method:options.method,key,query:url.search});
   assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-access\//);
   if(url.searchParams.has('acl'))return new Response(acl,{status:200});
   if(url.searchParams.has('policy')){policies++;return revoke&&policies===3?new Response(JSON.stringify({Statement:[{Effect:'Allow',Principal:'*',Action:'s3:GetObject',Resource:'*'}]})):new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});}
   assert(f.objects.has(key));return new Response(f.objects.get(key),{status:200,headers:{etag:'"fixture"'}});
  };
  d.createStorage=values=>createParserSourceStorage({...values,fetcher});
  const report=await runSavedMyAutoDiscovery({...args,...d});assert.equal(report.passed,!revoke,report.errorCode);assert.equal(report.storageWrites,0);
  const objects=calls.filter(call=>!call.query);assert.equal(objects.length,revoke?2:6);assert(objects.every(call=>call.key.startsWith(f.root)));
 }
}));
test('a disabled or unknown owner stops before raw reads and never defaults to enabled',async()=>nativeFixture(async args=>{
 for(const mode of ['disabled','failure','unknown','mid-read']){
  const f=discoveryFixture(),d=deps(f);let checks=0;
  d.assertEnabled=async()=>{checks++;if(mode==='disabled')return false;if(mode==='failure')throw Error('PRIVATE_STORAGE_FAILURE');if(mode==='unknown')return undefined;return checks<8;};
  const report=await runSavedMyAutoDiscovery({...args,...d});assert.equal(report.passed,false);assert.equal(report.sourceBinding,null);assert.equal(report.analysis,null);
  assert(f.calls.filter(value=>value!=='private').length<(mode==='mid-read'?6:1));assert.doesNotMatch(JSON.stringify(report),/PRIVATE_STORAGE_FAILURE/);
 }
}));
test('production owner checker validates freshly read private controls on every boundary',async()=>nativeFixture(async args=>{
 const f=discoveryFixture(),d=deps(f);delete d.assertEnabled;let controlsReads=0,privateChecks=0;
 d.createControls=({market})=>{assert.equal(market,'georgia');return {assertPrivateBucket:async()=>{privateChecks++;},readControls:async()=>{
  const controls=defaultCollectionControls();controlsReads++;if(controlsReads>=8)controls.sources.myauto_georgia_list.enabled=false;return controls;
 }};};
 const report=await runSavedMyAutoDiscovery({...args,...d});assert.equal(report.passed,false);assert.equal(controlsReads,privateChecks);assert(controlsReads>=8);assert.equal(report.analysis,null);
}));
test('source mutation during privacy verification blocks the next private body read',async()=>nativeFixture(async args=>{
 const f=discoveryFixture(),d=deps(f);let checked=false;
 d.createStorage=()=>({...f.storage,assertPrivateBucket:async()=>{if(!checked){checked=true;await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed');}}});
 const report=await runSavedMyAutoDiscovery({...args,...d});assert.equal(report.passed,false);assert.equal(f.calls.length,0);assert.equal(report.analysis,null);
}));
test('missing or corrupt objects and rebound analyzer evidence fail without public raw/error leakage',async()=>nativeFixture(async args=>{
 for(const mode of ['missing','corrupt','wrong-result']){
  const f=discoveryFixture(),d=deps(f);
  if(mode==='missing')f.objects.delete(f.root+'raw/myauto-list/2.bin');
  if(mode==='corrupt')f.objects.set(f.root+'raw/myauto-list/2.bin',Buffer.from('PRIVATE_BROKEN_RAW'));
  if(mode==='wrong-result'){const read=d.readSaved;d.readSaved=async values=>{const result=await read(values);result.sourceBinding.rawSha256='a'.repeat(64);return result;};}
  const report=await runSavedMyAutoDiscovery({...args,...d});assert.equal(report.passed,false);assert.equal(report.analysis,null);assert.equal(report.sourceBinding,null);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_BROKEN_RAW/);
 }
}));
test('wrong repository/workflow/job/retry and mixed marker commits are rejected before credentials/capabilities',async()=>{
 await nativeFixture(async args=>{
  for(const change of [{GITHUB_WORKFLOW_REF:'wrong'},{GITHUB_JOB:'other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_EVENT_NAME:'workflow_dispatch'}]){
   let created=0;await assert.rejects(runSavedMyAutoDiscovery({...args,environment:{...args.environment,...change},createStorage:()=>{created++;}}),/workflow|readonly_invocation/);assert.equal(created,0);
  }
 });
 await nativeFixture(async args=>{assert.throws(()=>verifyMyAutoDiscoveryInvocation(args),/marker_only_diff/);},{mixed:true});
});
test('native workflow passes only REG credentials after offline verification and uploads only redacted result files',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),workflow=await fs.readFile(path.join(root,'.github/workflows/catalog-next-georgia-myauto-discovery.yml'),'utf8');
 assert(workflow.indexOf('--verify')<workflow.indexOf('YC_OBJECT_STORAGE_ACCESS_KEY_ID'));assert(workflow.indexOf('offline-fetch.mjs')<workflow.indexOf('YC_OBJECT_STORAGE_ACCESS_KEY_ID'));
 assert.doesNotMatch(workflow,/SSH_PRIVATE_KEY|REGCLOUD_SSH|workflow_dispatch|actions\/checkout@v|actions\/upload-artifact@v/);
 assert.match(workflow,/fetch-depth: 2/);assert.match(workflow,/persist-credentials: false/);assert.match(workflow,/contents: read/);
 const artifacts=workflow.slice(workflow.indexOf('path: |'));assert.match(artifacts,/catalog-next-georgia-myauto-discovery-report\.json/);assert.doesNotMatch(artifacts,/raw|\.bin|\.html|\.github|source\//);
});
