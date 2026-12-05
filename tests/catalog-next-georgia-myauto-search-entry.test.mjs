import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createParserSourceStorage,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {MYAUTO_SAVED_SEARCH_DOCUMENT} from '../scripts/catalog-next/georgia-myauto-discovery.mjs';
import {MYAUTO_SEARCH_OBSERVATION_SOURCE as SOURCE} from '../scripts/catalog-next/georgia-myauto-search-observation.mjs';
import {collectGeorgiaSavedSource} from '../scripts/catalog-next/georgia-saved-source.mjs';
import {runMyAutoSearchObservation,classifyRetainedAutoPapaFailure,MYAUTO_SEARCH_MARKER,MYAUTO_SEARCH_OPERATION,MYAUTO_SEARCH_WORKFLOW,AUTOPAPA_FAILED_FIRST_PAGE}
 from '../scripts/catalog-next/georgia-myauto-search-entry.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
const execute=promisify(execFile),hash=v=>createHash('sha256').update(v).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,extra=false){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-search-native-test-')),root=path.join(directory,'repo'),event=path.join(directory,'event.json');
 try{await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'source.txt'),'reviewed\n');
  await git(root,'add','--all');await git(root,'commit','-qm','reviewed');const reviewed=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,MYAUTO_SEARCH_MARKER),JSON.stringify({version:1,operation:MYAUTO_SEARCH_OPERATION,approvedSourceSha:reviewed}));
  if(extra)await fs.appendFile(path.join(root,'source.txt'),'unreviewed\n');await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:reviewed,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:'948',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_WORKFLOW_REF:MYAUTO_SEARCH_WORKFLOW,GITHUB_JOB:'observe',SSH_PRIVATE_KEY:'PRIVATE_KEY',
   YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
   YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
  await run({root,environment});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}
function dependencies({status=200,body='<html><div class="car"><a href="/en/pr/75123456/for-sale-toyota">PRIVATE_CAR</a><span>2015</span></div></html>',locations=[]}={}){
 const objects=new Map(),events=[],directories=[],commands=[];let tick=Date.parse('2026-12-05T18:00:00.000Z');
 return {objects,events,directories,commands,clock:()=>new Date(tick++).toISOString(),assertEnabled:async()=>{events.push('owner');return true;},
  createStorage:({market,identity})=>{const root=parserSourceRoot(market,identity);return {root,assertPrivateBucket:async()=>{events.push('private');},
   read:async key=>{events.push('read:'+key);return objects.get(key)??null;},create:async(key,bytes,condition)=>{assert.equal(identity.runId,'948');
    assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));events.push('write:'+key);}};},
  verifyForm:async({storage})=>{assert.deepEqual(Object.keys(storage).sort(),['assertPrivateBucket','read','root']);assert.equal(storage.root,parserSourceRoot('georgia',MYAUTO_SAVED_SEARCH_DOCUMENT.identity));events.push('form');
   return {matchingGetForms:3,requestUrl:SOURCE.url};},
  classifyFailure:async({storage})=>{assert.deepEqual(Object.keys(storage).sort(),['assertPrivateBucket','read','root']);assert.equal(storage.root,parserSourceRoot('georgia',AUTOPAPA_FAILED_FIRST_PAGE.identity));return {classification:'service_unavailable_text_observed',providerRequests:0};},
  openSsh:async({directory,privateKey})=>{assert.equal(privateKey,'PRIVATE_KEY');assert.equal((await fs.stat(directory)).mode&0o777,0o700);directories.push(directory);events.push('ssh');
   return {call:async(method,sourceId)=>{commands.push({method,sourceId});const raw=Buffer.from(body);return {sourceId,httpStatus:status,contentType:'text/html',locations,bodyBytes:raw.length,bodySha256:hash(raw),body:raw};},
    close:async()=>commands.push({method:'close'})};}
 };
}
test('native MyAuto search composes fixed host request, private replay, saved form preflight and metadata-only diagnostics',async()=>fixture(async args=>{
 const deps=dependencies(),report=await runMyAutoSearchObservation({...args,...deps});assert.equal(report.passed,true,report.errorCode);assert.equal(report.providerRequests,1);
 assert.equal(report.autopapaRequests,0);assert.equal(report.storageCreateAttempts,4);assert.equal(report.observation.canonicalIdCount,1);assert.equal(report.sourceCompleteness,false);
 assert.equal(report.marketStateWrites,0);assert.equal(report.hostCatalogWrites,0);assert.equal(report.activated,false);assert.ok(deps.events.indexOf('form')<deps.events.indexOf('ssh'));
 assert.deepEqual(deps.commands.map(row=>row.method),['observe','close']);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|75123456/);
 for(const directory of deps.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));
test('a canonical search redirect is retained once with its public exact scope but not followed',async()=>fixture(async args=>{
 const deps=dependencies({status:301,body:'PRIVATE_REDIRECT',locations:['https://myauto.ge/en/s/?year_from=2015']}),report=await runMyAutoSearchObservation({...args,...deps});
 assert.equal(report.passed,true,report.errorCode);assert.equal(report.providerRequests,1);assert.equal(report.observation.status,'redirect_not_followed');
 assert.equal(report.observation.redirect.canonicalTarget,'https://myauto.ge/en/s/?year_from=2015');assert.equal(report.observation.redirect.followed,false);
}));
test('private REG signing, conditional raw retention and the real storage helper compose with the new search source',async()=>fixture(async args=>{
 const deps=dependencies(),objects=new Map(),prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
 const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
 deps.createStorage=values=>createParserSourceStorage({...values,fetcher:async(input,options)=>{const u=new URL(input),key=u.pathname.startsWith(prefix)?u.pathname.slice(prefix.length):null;
  assert.equal(u.origin,'https://s3.regru.cloud');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-key\//);assert.equal(options.redirect,'error');
  if(u.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
  if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  if(options.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404,headers:{etag:'"fixture"'}});
  assert.equal(options.method,'PUT');assert.equal(options.headers['x-amz-acl'],'private');assert.equal(options.headers['if-none-match'],'*');assert.equal(objects.has(key),false);
  objects.set(key,Buffer.from(options.body));return new Response('',{status:200,headers:{etag:'"fixture"'}});}});
 const report=await runMyAutoSearchObservation({...args,...deps});assert.equal(report.passed,true,report.errorCode);assert.equal(objects.size,4);assert.equal(report.providerRequests,1);
}));
test('owner revocation, changed checkout and private ACL failures prevent the only provider GET even after SSH startup',async()=>fixture(async args=>{
 const off=dependencies();off.assertEnabled=async()=>false;let report=await runMyAutoSearchObservation({...args,...off});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
 const late=dependencies(),open=late.openSsh;let disabled=false;late.assertEnabled=async()=>!disabled;late.openSsh=async values=>{const s=await open(values);disabled=true;return s;};
 report=await runMyAutoSearchObservation({...args,...late});assert.equal(report.providerRequests,0);assert.deepEqual(late.commands.map(row=>row.method),['close']);
 const privacy=dependencies(),create=privacy.createStorage;privacy.createStorage=values=>({...create(values),assertPrivateBucket:async()=>{throw Error('parser_source_storage_bucket_acl');}});
 report=await runMyAutoSearchObservation({...args,...privacy});assert.equal(report.providerRequests,0);assert.equal(report.hostSessions,0);assert.equal(report.passed,false);
 const changed=dependencies(),start=changed.openSsh;changed.openSsh=async values=>{await fs.appendFile(path.join(args.root,'source.txt'),'changed\n');return start(values);};
 report=await runMyAutoSearchObservation({...args,...changed});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
}));
test('default owner controls are freshly read and cannot fail open; an unproven form stops before source/storage writes',async()=>fixture(async args=>{
 const deps=dependencies();delete deps.assertEnabled;let reads=0;deps.createControls=()=>({assertPrivateBucket:async()=>{},readControls:async()=>{if(++reads===4)throw Error('PRIVATE_CONTROL');return defaultCollectionControls();}});
 let report=await runMyAutoSearchObservation({...args,...deps});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CONTROL/);
 const bad=dependencies();bad.verifyForm=async()=>({matchingGetForms:0,requestUrl:SOURCE.url});report=await runMyAutoSearchObservation({...args,...bad});
 assert.equal(report.storageCreateAttempts,0);assert.equal(report.providerRequests,0);assert.equal(report.hostSessions,0);
}));
test('native exact marker/source gates reject foreign job/ref/attempt and mixed marker changes before capabilities',async()=>{
 await fixture(async args=>{const deps=dependencies();for(const delta of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REPOSITORY_ID:'1'}])
  await assert.rejects(runMyAutoSearchObservation({...args,...deps,environment:{...args.environment,...delta}}),/invocation|native/);assert.deepEqual(deps.events,[]);});
 await fixture(async args=>{const deps=dependencies();await assert.rejects(runMyAutoSearchObservation({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.events,[]);},true);
});
test('retained AutoPapa503 is classified from actual immutable receipt/raw without a second source request or body exposure',async()=>{
 const identity=structuredClone(AUTOPAPA_FAILED_FIRST_PAGE.identity),root=parserSourceRoot('georgia',identity),objects=new Map(),body=Buffer.from('<html><title>503 Service Unavailable</title>PRIVATE_ERROR_TOKEN</html>');
 const storage={root,assertPrivateBucket:async()=>{},read:async key=>objects.get(key)??null,create:async(key,bytes)=>objects.set(key,Buffer.from(bytes))};
 await assert.rejects(collectGeorgiaSavedSource({identity,storage,assertAuthority:async()=>true,request:async()=>({status:503,headers:new Headers({'content-type':'text/html'}),arrayBuffer:async()=>body})}),/http_status/);
 const reference={...AUTOPAPA_FAILED_FIRST_PAGE,bytes:body.length,rawSha256:hash(body),receiptSha256:hash(objects.get(root+'response-receipts/autopapa-list/1.json'))};
 const result=await classifyRetainedAutoPapaFailure({storage,reference});assert.equal(result.verifiedObjects,3);assert.equal(result.classification,'service_unavailable_text_observed');
 assert.equal(result.blockProven,false);assert.equal(result.providerRequests,0);assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|Service Unavailable/);
 objects.set(root+'raw/autopapa-list/1.bin',Buffer.from('mutated'));await assert.rejects(classifyRetainedAutoPapaFailure({storage,reference}),/failure_pin/);
});
test('search workflow is independent of full provider traversal and keeps credentials and artifacts inside narrow phases',async()=>{
 const workflow=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-search.yml','utf8'),ci=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-search-ci.yml','utf8');
 assert.ok(workflow.includes('paths: ['+MYAUTO_SEARCH_MARKER+']'));assert.match(workflow,/group: catalog-next-georgia-search-observation\n  cancel-in-progress: false/);
 assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_SSH_KEY'));assert.doesNotMatch(workflow,/workflow_dispatch:|schedule:|pull_request:|ssh-keyscan/);
 assert.doesNotMatch(ci,/secrets\.|environment:|--observe|upload-artifact/);const artifact=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));
 assert.doesNotMatch(artifact,/\.bin|\/source\/|ssh-key|\/tmp\//);for(const file of ['catalog-next-georgia-myauto-search.test.mjs','catalog-next-georgia-myauto-search-entry.test.mjs','catalog-next-georgia-myauto-search-host.test.py']){assert.ok(workflow.includes(file));assert.ok(ci.includes(file));}
});
