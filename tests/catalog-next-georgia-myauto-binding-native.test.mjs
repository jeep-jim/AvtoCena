import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {collectMyAutoModernObservation} from '../scripts/catalog-next/georgia-myauto-modern-observation.mjs';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_SOURCE_ID} from '../scripts/catalog-next/georgia-myauto-modern-scope.mjs';
import {MYAUTO_BINDING_SAVED_SOURCE} from '../scripts/catalog-next/georgia-myauto-binding.mjs';
import {serializeMyAutoBindingReport} from '../scripts/catalog-next/georgia-myauto-binding-entry.mjs';
import {createParserSourceStorage} from '../scripts/catalog-next/parser-source-storage.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {modernStorage,response,hash} from './helpers/georgia-myauto-modern-fixture.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),execute=promisify(execFile);
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();

/** Only the isolated test copies replace the fixed saved source pins. Real
 * modern collect/open logic creates and verifies explicitly synthetic bodies;
 * production pins and scripts are never rewritten by the tests. */
async function fixture(t,{mixedMarker=false}={}){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-binding-native-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const source=modernStorage();source.storage.assertPrivateBucket=async()=>{source.events.push('private');return {verified:true};};
 let providerCalls=0;
 const saved=await collectMyAutoModernObservation({...source,request:async()=>response(MYAUTO_MODERN_RESOURCES[providerCalls++])});
 assert.equal(providerCalls,4);const main=saved.observations[3],pin={identity:source.identity,sourceRoot:source.root,collection:saved.collection,
  main:{resourceId:'main-script',sequence:4,bytes:main.bytes,sha256:main.rawSha256}};
 const modules=path.join(temporary,'modules');await fs.mkdir(modules);
 const readerFile=path.join(ROOT,'scripts/catalog-next/georgia-myauto-binding.mjs'),entryFile=path.join(ROOT,'scripts/catalog-next/georgia-myauto-binding-entry.mjs');
 const readerPath=path.join(modules,'reader.mjs'),entryPath=path.join(modules,'entry.mjs');
 const rewrite=(code,file,overrides={})=>code.replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,
  (_,prefix,quote,specifier)=>prefix+quote+(overrides[specifier]??pathToFileURL(path.resolve(path.dirname(file),specifier)).href)+quote);
 let readerSource=await fs.readFile(readerFile,'utf8');assert.equal((readerSource.match(/^const SOURCE_JSON='/gm)??[]).length,1);
 readerSource=readerSource.replace(/^const SOURCE_JSON='[^\n]+';$/m,'const SOURCE_JSON='+JSON.stringify(JSON.stringify(pin))+';');
 await fs.writeFile(readerPath,rewrite(readerSource,readerFile));
 await fs.writeFile(entryPath,rewrite(await fs.readFile(entryFile,'utf8'),entryFile,{'./georgia-myauto-binding.mjs':pathToFileURL(readerPath).href}));
 const reader=await import(pathToFileURL(readerPath).href),entry=await import(pathToFileURL(entryPath).href);
 assert.deepEqual(reader.MYAUTO_BINDING_SAVED_SOURCE,pin);assert.notDeepEqual(pin.collection,MYAUTO_BINDING_SAVED_SOURCE.collection);
 const root=path.join(temporary,'repo'),event=path.join(temporary,'event.json');await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
 await fs.writeFile(path.join(root,'source.txt'),'reviewed controller\n');await git(root,'init','-q','--initial-branch=main');
 await git(root,'add','--all');await git(root,'commit','-qm','reviewed');const approved=await git(root,'rev-parse','HEAD');
 await fs.writeFile(path.join(root,entry.MYAUTO_BINDING_MARKER),JSON.stringify({version:1,operation:entry.MYAUTO_BINDING_OPERATION,approvedSourceSha:approved}));
 if(mixedMarker)await fs.appendFile(path.join(root,'source.txt'),'unreviewed mixed marker\n');
 await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
 await fs.writeFile(event,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_RUN_ID:'950',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_WORKFLOW_REF:entry.MYAUTO_BINDING_WORKFLOW,GITHUB_JOB:'discover',
  YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
  YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
 const hooks={read:null,privacy:null,owner:null},events=[];
 const createStorage=({market,identity})=>{
  events.push({kind:'storage'});assert.equal(market,'georgia');assert.deepEqual(identity,pin.identity);
  return {root:source.root,assertPrivateBucket:async()=>{events.push({kind:'private'});if(hooks.privacy)return hooks.privacy();return {verified:true};},
   read:async key=>{events.push({kind:'read',key});const actual=source.objects.get(key)??null;return hooks.read?hooks.read(key,actual):actual;},
   create:()=>assert.fail('binding diagnostic cannot create source objects'),write:()=>assert.fail('binding diagnostic cannot write'),
   list:()=>assert.fail('binding diagnostic cannot list'),remove:()=>assert.fail('binding diagnostic cannot delete')};
 };
 const deps={createStorage,assertEnabled:async sourceId=>{events.push({kind:'owner'});assert.equal(sourceId,MYAUTO_MODERN_SOURCE_ID);return hooks.owner?hooks.owner():true;}};
 source.events.length=0;return {root,temporary,environment,pin,source,reader,entry,hooks,events,deps,providerCalls:()=>providerCalls};
}
const run=(f,overrides={})=>f.entry.runMyAutoBindingDiscovery({root:f.root,environment:f.environment,...f.deps,...overrides});

test('production binding pins the exact saved native observation and main JS independently of the current invocation',()=>{
 assert.deepEqual(MYAUTO_BINDING_SAVED_SOURCE.identity,{runId:'47551690949',attempt:'1',revision:'34f74255a84c890ceb1742315937e3dfa0bbf57c'});
 assert.equal(MYAUTO_BINDING_SAVED_SOURCE.collection.bytes,1883);
 assert.equal(MYAUTO_BINDING_SAVED_SOURCE.collection.sha256,'1b711c5cfbe65485ea16208176411a2e9143187d9506d4c796231b6af7b9b87f');
 assert.equal(MYAUTO_BINDING_SAVED_SOURCE.main.bytes,9187509);
 assert.equal(MYAUTO_BINDING_SAVED_SOURCE.main.sha256,'b3233567120d6227d8a20c3b045e8851c8b16c2d69d70ce94898fd3d00d5eba3');
 assert.equal(Object.isFrozen(MYAUTO_BINDING_SAVED_SOURCE),true);assert.equal(Object.isFrozen(MYAUTO_BINDING_SAVED_SOURCE.identity),true);
});

test('nested AST reports within the compact bound remain serializable even when pretty printing would exceed the old artifact cap',()=>{
 let expression={type:'shape_limit'};
 for(let depth=0;depth<9;depth++)expression={type:'member',receiver:expression,name:'x'};
 const report={version:1,kind:'georgia-native-myauto-listing-bindings-v1',analysis:{bindingContexts:Array(60).fill({
  expression:{type:'block',items:Array(16).fill(expression)}
 })}};
 const compact=Buffer.from(JSON.stringify(report)),pretty=Buffer.from(JSON.stringify(report,null,2));
 assert(compact.length<512*1024);assert(pretty.length>768*1024);
 const bytes=serializeMyAutoBindingReport(report);assert.equal(bytes.length,compact.length+1);assert.equal(bytes.at(-1),10);
 assert.deepEqual(JSON.parse(bytes),report);
 assert.throws(()=>serializeMyAutoBindingReport({payload:'x'.repeat(512*1024)}),/georgia_myauto_binding_native_report_size/);
});

test('native discovery replays all ten exact saved objects, rechecks main JS and exposes only read capabilities',async t=>{
 const f=await fixture(t),before=[...f.source.objects].map(([key,bytes])=>[key,hash(bytes)]);
 const report=await run(f,{discover:async args=>{
  assert.deepEqual(Object.keys(args.storage).sort(),['assertPrivateBucket','read','root']);
  return f.reader.discoverSavedMyAutoListingBindings(args);
 }});
 assert.equal(report.passed,true,report.errorCode);assert.equal(report.completed,true);assert.equal(report.result.verifiedObjects,10);
 assert.equal(report.result.main.sha256,f.pin.main.sha256);assert.equal(report.result.sourceReference.identity.runId,'949');
 assert.equal(report.owner.runId,'950');assert.equal(report.providerRequests+report.hostSessions+report.storageCreateAttempts+report.officialFxRequests,0);
 assert.equal(report.marketStateWrites+report.hostCatalogWrites,0);assert.equal(report.evaluatedScripts,0);assert.equal(report.sourceCompleteness,false);
 assert.equal(report.result.analysis.evaluatedScripts,0);assert.equal(report.result.analysis.responseSchemaVerified,false);
 const read=f.events.filter(row=>row.kind==='read').map(row=>row.key);assert.equal(new Set(read).size,10);assert.equal(read.length,11);
 assert.equal(read.filter(key=>key===f.source.root+'raw/myauto-list/4.bin').length,2);
 assert.equal(f.providerCalls(),4);assert.deepEqual([...f.source.objects].map(([key,bytes])=>[key,hash(bytes)]),before);
 assert.equal(globalThis.downloadedMyAutoExecuted,undefined);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|71352619|16921|95359/);
});

test('raw, receipt and collection mutations or absence fail before a successful binding report',async t=>{
 for(const tail of ['collection.json','response-receipts/myauto-list/4.json','raw/myauto-list/3.bin','raw/myauto-list/4.bin'])await t.test(tail,async t=>{
  const f=await fixture(t),key=f.source.root+tail;f.source.objects.set(key,Buffer.from('PRIVATE_CHANGED'));
  const report=await run(f);assert.equal(report.passed,false);assert.equal(report.result,null);assert.equal(report.providerRequests+report.storageCreateAttempts,0);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CHANGED/);
 });
 const f=await fixture(t);f.source.objects.delete(f.source.root+'raw/myauto-list/4.bin');
 const report=await run(f);assert.equal(report.passed,false);assert.equal(report.result,null);
});

test('main JS changing after verified observation replay is rejected before AST binding analysis',async t=>{
 const f=await fixture(t),key=f.source.root+'raw/myauto-list/4.bin';let reads=0;
 f.hooks.read=(requested,actual)=>requested===key&&++reads===2?Buffer.from('PRIVATE_SECOND_READ_CHANGED'):actual;
 const report=await run(f);assert.equal(report.passed,false);assert.equal(report.result,null);assert.equal(reads,2);
 assert.equal(report.errorCode,'georgia_myauto_binding_saved_object_changed');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_SECOND/);
});

test('private storage and owner-control failures stop before and during reads and never become absence',async t=>{
 for(const mode of ['private','disabled','owner_midway','transport'])await t.test(mode,async t=>{
  const f=await fixture(t);let reads=0;
  if(mode==='private')f.hooks.privacy=()=>({verified:false});
  if(mode==='disabled')f.hooks.owner=()=>false;
  if(mode==='owner_midway'){f.hooks.read=(_key,actual)=>{reads++;return actual;};f.hooks.owner=()=>reads<2;}
  if(mode==='transport')f.hooks.read=()=>{throw Error('PRIVATE_SIGNED_REQUEST');};
  const report=await run(f);assert.equal(report.passed,false);assert.equal(report.result,null);assert.equal(report.providerRequests+report.storageCreateAttempts,0);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_SIGNED_REQUEST/);
  if(['private','disabled'].includes(mode))assert.equal(f.events.filter(row=>row.kind==='read').length,0);
  if(mode==='owner_midway')assert.equal(reads,2);
 });
});

test('default controls honor the MyAuto source switch and reject inaccessible controls',async t=>{
 for(const mode of ['enabled','disabled','failed'])await t.test(mode,async t=>{
  const f=await fixture(t),controls=defaultCollectionControls();let reads=0;
  if(mode==='disabled')controls.sources[MYAUTO_MODERN_SOURCE_ID].enabled=false;
  const report=await run(f,{assertEnabled:undefined,createControls:()=>({assertPrivateBucket:async()=>({verified:true}),readControls:async()=>{
   reads++;if(mode==='failed')throw Error('PRIVATE_CONTROLS');return controls;
  }})});
  assert.equal(report.passed,mode==='enabled',report.errorCode);assert(reads>=1);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CONTROLS/);
  if(mode!=='enabled')assert.equal(f.events.filter(row=>row.kind==='read').length,0);
 });
});

test('an alternate object key or a source-completeness claim cannot be admitted through the trusted composition seam',async t=>{
 const f=await fixture(t);
 const outside=await run(f,{discover:async({storage})=>storage.read(f.source.root+'raw/myauto-list/5.bin')});
 assert.equal(outside.passed,false);assert.equal(outside.errorCode,'georgia_myauto_binding_native_read_scope');assert.equal(outside.storageReadCalls,0);
 const claim=await run(f,{discover:async args=>({...await f.reader.discoverSavedMyAutoListingBindings(args),sourceCompleteness:true})});
 assert.equal(claim.passed,false);assert.equal(claim.errorCode,'georgia_myauto_binding_native_result_binding');assert.equal(claim.result,null);
});

test('native reviewed-source mutation before the first read or after analysis prevents a success report',async t=>{
 for(const phase of ['read','analysis'])await t.test(phase,async t=>{
  const f=await fixture(t);let changed=false;
  if(phase==='read')f.hooks.read=async(_key,actual)=>{
   if(!changed){changed=true;await fs.appendFile(path.join(f.root,'source.txt'),'changed\n');}return actual;
  };
  const report=await run(f,phase==='analysis'?{discover:async args=>{
   const result=await f.reader.discoverSavedMyAutoListingBindings(args);await fs.appendFile(path.join(f.root,'source.txt'),'changed\n');return result;
  }}:{});
  assert.equal(report.passed,false);assert.equal(report.result,null);assert.equal(report.providerRequests+report.storageCreateAttempts,0);
 });
});

test('exact native marker admission rejects foreign identities, reruns and mixed changes before storage or controls',async t=>{
 const f=await fixture(t);
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_JOB:'observe'},{GITHUB_RUN_ID:'0'},
  {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_WORKFLOW_REF:f.environment.GITHUB_WORKFLOW_REF.replace('main','other')}]){
  await assert.rejects(run(f,{environment:{...f.environment,...patch}}),/(?:readonly_invocation|georgia_myauto_binding_native)_/);
 }
 assert.equal(f.events.length,0);const mixed=await fixture(t,{mixedMarker:true});await assert.rejects(run(mixed),/marker_only_diff/);assert.equal(mixed.events.length,0);
});

test('the real private REG reader uses only signed GETs for this saved source and never contacts a provider',async t=>{
 const f=await fixture(t),calls=[],prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
 const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
 const report=await run(f,{createStorage:values=>createParserSourceStorage({...values,fetcher:async(url,options)=>{
  const parsed=new URL(url),key=parsed.pathname.startsWith(prefix)?parsed.pathname.slice(prefix.length):null;calls.push({method:options.method,key});
  assert.equal(parsed.origin,'https://s3.regru.cloud');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
  assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-key\//);
  if(parsed.searchParams.has('acl'))return new Response(key===null||f.source.objects.has(key)?acl:'',{status:key===null||f.source.objects.has(key)?200:404});
  if(parsed.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  assert(f.source.objects.has(key));return new Response(f.source.objects.get(key),{headers:{etag:'"fixture"'}});
 }})});
 assert.equal(report.passed,true,report.errorCode);assert(calls.length>11);assert.equal(report.providerRequests+report.storageCreateAttempts,0);
 assert.deepEqual(new Set(calls.map(row=>row.key).filter(Boolean)),new Set(f.source.objects.keys()));
});

test('workflow supplies no SSH/provider capability and verifies reviewed source before storage secrets; CI remains offline',async()=>{
 const workflow=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-binding.yml','utf8'),ci=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-binding-ci.yml','utf8');
 assert.match(workflow,/paths: \[\.github\/market-runs\/catalog-next-georgia-myauto-binding\.json\]/);
 assert.match(workflow,/group: catalog-next-georgia-myauto-saved-bindings\n  cancel-in-progress: false/);
 assert(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.doesNotMatch(workflow,/SSH_PRIVATE_KEY|REGCLOUD_SSH_KEY|--observe|workflow_dispatch:|schedule:|pull_request:|ssh-keyscan/);
 assert.doesNotMatch(ci,/secrets\.|environment:|--discover|upload-artifact/);
 const artifact=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));assert.doesNotMatch(artifact,/\.bin|\/source\/|ssh-key|\/tmp\//);
 for(const file of ['catalog-next-georgia-myauto-binding-analysis.test.mjs','catalog-next-georgia-myauto-binding-native.test.mjs',
  'catalog-next-georgia-myauto-modern.test.mjs','catalog-next-parser-source-storage.test.mjs','readonly-marker-invocation.test.mjs']){
  assert(workflow.includes(file));assert(ci.includes(file));
 }
});
