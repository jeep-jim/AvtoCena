import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createParserSourceStorage,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_BROWSER_EVIDENCE} from '../scripts/catalog-next/georgia-myauto-modern-scope.mjs';
import {runMyAutoModernObservation,MYAUTO_MODERN_MARKER,MYAUTO_MODERN_OPERATION,MYAUTO_MODERN_WORKFLOW}
  from '../scripts/catalog-next/georgia-myauto-modern-entry.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {fixtureBody,metadata} from './helpers/georgia-myauto-modern-fixture.mjs';
const execute=promisify(execFile),git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,{mixedMarker=false,badEvidence=false}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-modern-native-test-')),root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  try{
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});
    await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'source.txt'),'reviewed\n');
    const evidence=await fs.readFile(MYAUTO_MODERN_BROWSER_EVIDENCE.path);await fs.writeFile(path.join(root,MYAUTO_MODERN_BROWSER_EVIDENCE.path),badEvidence?Buffer.concat([evidence,Buffer.from(' ')]):evidence);
    await git(root,'add','--all');await git(root,'commit','-qm','reviewed');const reviewed=await git(root,'rev-parse','HEAD');
    await fs.writeFile(path.join(root,MYAUTO_MODERN_MARKER),JSON.stringify({version:1,operation:MYAUTO_MODERN_OPERATION,approvedSourceSha:reviewed}));
    if(mixedMarker)await fs.appendFile(path.join(root,'source.txt'),'unreviewed\n');await git(root,'add','--all');await git(root,'commit','-qm','marker');
    const revision=await git(root,'rev-parse','HEAD');await fs.writeFile(event,JSON.stringify({before:reviewed,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',
      GITHUB_RUN_ID:'950',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_WORKFLOW_REF:MYAUTO_MODERN_WORKFLOW,GITHUB_JOB:'observe',SSH_PRIVATE_KEY:'PRIVATE_KEY',
      YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
      YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
    await run({root,environment});
  }finally{await fs.rm(directory,{recursive:true,force:true});}
}
function dependencies(){
  const objects=new Map(),events=[],directories=[],commands=[];let tick=Date.parse('2026-12-05T22:00:00.000Z');
  return {objects,events,directories,commands,clock:()=>new Date(tick++).toISOString(),assertEnabled:async()=>{events.push('owner');return true;},
    createStorage:({market,identity})=>{const root=parserSourceRoot(market,identity);return {root,assertPrivateBucket:async()=>{events.push('private');},
      read:async key=>{events.push('read:'+key);return objects.get(key)??null;},create:async(key,bytes,condition)=>{
        assert.equal(identity.runId,'950');assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
        objects.set(key,Buffer.from(bytes));events.push('write:'+key);}};},
    openSsh:async({directory,privateKey})=>{assert.equal(privateKey,'PRIVATE_KEY');assert.equal((await fs.stat(directory)).mode&0o777,0o700);directories.push(directory);events.push('ssh');
      return {call:async(method,resourceId)=>{commands.push({method,resourceId});events.push('request:'+resourceId);
        const resource=MYAUTO_MODERN_RESOURCES.find(value=>value.resourceId===resourceId),body=fixtureBody(resource);return {...metadata(resource),body};},
      close:async()=>commands.push({method:'close'})};}
  };
}
test('native exact-source capture has one isolated session and four ordered GETs, ten private objects, readback and a safe report',async()=>fixture(async args=>{
  const deps=dependencies(),report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.passed,true,report.errorCode);
  assert.equal(report.providerRequests,4);assert.equal(report.hostSessions,1);assert.equal(report.storageCreateAttempts,10);assert.equal(deps.objects.size,10);
  assert.equal(report.sourceCompleteness,false);assert.equal(report.activated,false);assert.equal(report.marketStateWrites,0);assert.equal(report.hostCatalogWrites,0);
  assert.deepEqual(deps.commands.map(row=>row.resourceId).filter(Boolean),MYAUTO_MODERN_RESOURCES.map(row=>row.resourceId));
  assert.equal(report.observations.length,4);assert.equal(report.browserEvidence.observedResourceCount,4);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|71352619|16921|95359/);
  for(const directory of deps.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));
test('native default controls, private ACL and owner stops are fail-closed before requests and between retained resources',async()=>fixture(async args=>{
  let deps=dependencies();deps.assertEnabled=async()=>false;let report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,0);assert.equal(report.hostSessions,0);
  deps=dependencies();const create=deps.createStorage;deps.createStorage=values=>({...create(values),assertPrivateBucket:async()=>{throw Error('PRIVATE_ACL');}});
  report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_ACL/);
  deps=dependencies();delete deps.assertEnabled;let reads=0;deps.createControls=()=>({assertPrivateBucket:async()=>{},readControls:async()=>{if(++reads===4)throw Error('PRIVATE_CONTROL');return defaultCollectionControls();}});
  report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
  deps=dependencies();deps.assertEnabled=async()=>deps.commands.filter(row=>row.method==='observe').length<1;
  report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,1);assert.equal(report.passed,false);assert.equal([...deps.objects.keys()].some(key=>key.endsWith('collection.json')),false);
}));
test('uncertain startup/protocol failure never retries a session or advances to another provider resource',async()=>fixture(async args=>{
  let deps=dependencies(),opens=0;deps.openSsh=async()=>{opens++;throw Error('PRIVATE_SSH');};
  let report=await runMyAutoModernObservation({...args,...deps});assert.equal(opens,1);assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
  deps=dependencies();const open=deps.openSsh;deps.openSsh=async values=>{const session=await open(values);session.call=async()=>{throw Error('georgia_myauto_modern_ssh_protocol');};return session;};
  report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,1);assert.equal(report.passed,false);assert.equal(report.hostSessions,1);
}));
test('fresh checkout and exact browser evidence are checked before provider capability and after session creation',async()=>{
  await fixture(async args=>{const deps=dependencies(),open=deps.openSsh;deps.openSsh=async values=>{await fs.appendFile(path.join(args.root,'source.txt'),'changed\n');return open(values);};
    const report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);});
  await fixture(async args=>{const deps=dependencies(),report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.hostSessions,0);assert.equal(report.storageCreateAttempts,0);}, {badEvidence:true});
});
test('wrong immutable readback prevents further network and a complete report even after the first successful GET',async()=>fixture(async args=>{
  const deps=dependencies(),create=deps.createStorage;deps.createStorage=values=>{const storage=create(values),read=storage.read;return {...storage,
    read:async key=>key.endsWith('raw/myauto-list/1.bin')?Buffer.from('PRIVATE_CHANGED'):read(key)};};
  const report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.providerRequests,1);assert.equal(report.passed,false);
  assert.equal(report.sourceReference,null);assert.equal(report.observations.length,0);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CHANGED/);
}));
test('exact marker-only source gate rejects foreign native identity, reruns and unreviewed mixed changes before credentials',async()=>{
  await fixture(async args=>{const deps=dependencies();for(const delta of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REPOSITORY_ID:'1'}])
    await assert.rejects(runMyAutoModernObservation({...args,...deps,environment:{...args.environment,...delta}}),/invocation|native/);assert.deepEqual(deps.events,[]);});
  await fixture(async args=>{const deps=dependencies();await assert.rejects(runMyAutoModernObservation({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.events,[]);},{mixedMarker:true});
});
test('real private REG signing and route whitelist compose with all four immutable modern raw and receipt pairs',async()=>fixture(async args=>{
  const deps=dependencies(),objects=new Map(),prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
  const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  deps.createStorage=values=>createParserSourceStorage({...values,fetcher:async(input,options)=>{const u=new URL(input),key=u.pathname.startsWith(prefix)?u.pathname.slice(prefix.length):null;
    assert.equal(u.origin,'https://s3.regru.cloud');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-key\//);assert.equal(options.redirect,'error');
    if(u.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(options.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404,headers:{etag:'"fixture"'}});
    assert.equal(options.method,'PUT');assert.equal(options.headers['x-amz-acl'],'private');assert.equal(options.headers['if-none-match'],'*');assert.equal(objects.has(key),false);
    objects.set(key,Buffer.from(options.body));return new Response('',{status:200,headers:{etag:'"fixture"'}});}});
  const report=await runMyAutoModernObservation({...args,...deps});assert.equal(report.passed,true,report.errorCode);assert.equal(objects.size,10);assert.equal(report.providerRequests,4);
}));
test('workflow grants only marker-triggered exact source admission and report-only artifacts; CI has no provider credentials',async()=>{
  const workflow=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-modern.yml','utf8'),ci=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-modern-ci.yml','utf8');
  assert.ok(workflow.includes('paths: ['+MYAUTO_MODERN_MARKER+']'));assert.match(workflow,/group: catalog-next-georgia-modern-observation\n  cancel-in-progress: false/);
  assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_SSH_KEY'));assert.doesNotMatch(workflow,/workflow_dispatch:|schedule:|pull_request:|ssh-keyscan/);
  assert.doesNotMatch(ci,/secrets\.|environment:|--observe|upload-artifact/);
  const artifact=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));assert.doesNotMatch(artifact,/\.bin|\/source\/|ssh-key|\/tmp\//);
  for(const file of ['catalog-next-georgia-myauto-modern.test.mjs','catalog-next-georgia-myauto-modern-entry.test.mjs','catalog-next-georgia-myauto-modern-host.test.py']){assert.ok(workflow.includes(file));assert.ok(ci.includes(file));}
});
