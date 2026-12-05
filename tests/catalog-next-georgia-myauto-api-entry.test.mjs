import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createParserSourceStorage,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {MYAUTO_API_OBSERVATION_SOURCE as SOURCE,openMyAutoApiObservation} from '../scripts/catalog-next/georgia-myauto-api-observation.mjs';
import {runMyAutoApiObservation,serializeMyAutoApiReport,MYAUTO_API_MARKER,MYAUTO_API_OPERATION,MYAUTO_API_WORKFLOW}
  from '../scripts/catalog-next/georgia-myauto-api-entry.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {MYAUTO_API_BODY,apiHash} from './helpers/georgia-myauto-api-fixture.mjs';

const execute=promisify(execFile);
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,extra=false) {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-api-native-test-'));
  const root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  try {
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');
    await fs.writeFile(path.join(root,'source.txt'),'reviewed\n');await git(root,'add','--all');await git(root,'commit','-qm','reviewed');
    const reviewed=await git(root,'rev-parse','HEAD');
    await fs.writeFile(path.join(root,MYAUTO_API_MARKER),JSON.stringify({version:1,operation:MYAUTO_API_OPERATION,approvedSourceSha:reviewed}));
    if(extra)await fs.appendFile(path.join(root,'source.txt'),'unreviewed\n');
    await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
    await fs.writeFile(event,JSON.stringify({before:reviewed,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
      GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'948',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,
      GITHUB_WORKFLOW_REF:MYAUTO_API_WORKFLOW,GITHUB_JOB:'observe',SSH_PRIVATE_KEY:'PRIVATE_KEY',
      YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
      YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
    await run({root,environment});
  } finally {await fs.rm(directory,{recursive:true,force:true});}
}
function dependencies({status=200,body=MYAUTO_API_BODY,locations=[],contentEncoding='identity'}={}) {
  const objects=new Map(),events=[],directories=[],commands=[];let tick=Date.parse('2026-12-05T18:00:00.000Z');
  return {objects,events,directories,commands,clock:()=>new Date(tick++).toISOString(),
    assertEnabled:async id=>{assert.equal(id,SOURCE.sourceId);events.push('owner');return true;},
    createStorage:({market,identity})=>{
      assert.equal(market,'georgia');assert.equal(identity.runId,'948');const root=parserSourceRoot(market,identity);
      return {root,assertPrivateBucket:async()=>{events.push('private');return {verified:true};},
        read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
        create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
          objects.set(key,Buffer.from(bytes));events.push('write:'+key);}};
    },
    openSsh:async({directory,privateKey})=>{
      assert.equal(privateKey,'PRIVATE_KEY');assert.equal((await fs.stat(directory)).mode&0o777,0o700);directories.push(directory);events.push('ssh');
      return {call:async(method,sourceId)=>{assert.equal(method,'observe');assert.equal(sourceId,SOURCE.sourceId);commands.push({method,sourceId});
        const raw=Buffer.from(body);return {sourceId,httpStatus:status,contentType:'application/json',contentEncoding,locations,
          bodyBytes:raw.length,bodySha256:apiHash(raw),body:raw};},close:async()=>commands.push({method:'close'})};
    }};
}

test('native API diagnostic composes the fixed GET, immutable raw, full replay and aggregate report without market or host writes',async()=>fixture(async args=>{
  const deps=dependencies(),report=await runMyAutoApiObservation({...args,...deps});
  assert.equal(report.passed,true,report.errorCode);assert.equal(report.completed,true);assert.equal(report.providerRequests,1);
  assert.equal(report.storageCreateAttempts,4);assert.equal(report.storageReadCalls,9);assert.equal(deps.objects.size,4);
  assert.equal(report.observation.status,'json_structure_observed');assert.equal(report.observation.arrays.find(row=>row.path==='$.data.items').objectRows,2);
  for(const name of ['sourceCompleteness','responseSchemaVerified','publicationAuthority','withdrawalAuthority','activated','runtimeChanged'])assert.equal(report[name],false);
  for(const name of ['marketStateWrites','hostCatalogWrites','officialFxRequests'])assert.equal(report[name],0);
  assert.deepEqual(deps.commands.map(row=>row.method),['observe','close']);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|71352619|16921\.25|foreign\.invalid/);
  assert.ok(deps.events.findIndex(row=>row.endsWith('invocation.json')&&row.startsWith('write:'))<deps.events.indexOf('ssh'));
  assert.equal(report.sourceReference.observedAt,report.observation.receivedAt);
  for(const directory of deps.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));

test('redirects and denials remain exactly one retained HTTP observation without following, retrying, schema claims or exposing locations',async()=>fixture(async args=>{
  for(const status of [301,401,403,429,503]) {
    const deps=dependencies({status,body:'PRIVATE_RESPONSE',locations:status===301?['https://foreign.invalid/PRIVATE_NEXT']:[]});
    const report=await runMyAutoApiObservation({...args,...deps});
    assert.equal(report.passed,true,report.errorCode);assert.equal(report.providerRequests,1);assert.equal(report.storageCreateAttempts,4);
    assert.equal(report.observation.status,status===301?'redirect_not_followed':'http_response_not_successful');
    assert.equal(report.responseSchemaVerified,false);assert.equal(report.sourceCompleteness,false);
    assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|foreign\.invalid/);
  }
}));

test('configured REG signing and the real private immutable storage helper compose with the API observer',async()=>fixture(async args=>{
  const deps=dependencies(),objects=new Map(),prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
  const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  deps.createStorage=values=>createParserSourceStorage({...values,fetcher:async(input,options)=>{
    const url=new URL(input),key=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;
    assert.equal(url.origin,'https://s3.regru.cloud');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-key\//);
    assert.equal(options.redirect,'error');
    if(url.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(options.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404,headers:{etag:'"fixture"'}});
    assert.equal(options.method,'PUT');assert.equal(options.headers['x-amz-acl'],'private');assert.equal(options.headers['if-none-match'],'*');
    assert.equal(objects.has(key),false);objects.set(key,Buffer.from(options.body));return new Response('',{status:200,headers:{etag:'"fixture"'}});
  }});
  const report=await runMyAutoApiObservation({...args,...deps});assert.equal(report.passed,true,report.errorCode);
  assert.equal(objects.size,4);assert.equal(report.providerRequests,1);assert.equal(report.storageReadCalls,9);
}));

test('owner revocation, changed checkout and absent privacy proof prevent the GET even after SSH startup',async()=>fixture(async args=>{
  const off=dependencies();off.assertEnabled=async()=>false;
  let report=await runMyAutoApiObservation({...args,...off});assert.equal(report.providerRequests,0);assert.equal(report.hostSessions,0);assert.equal(report.storageCreateAttempts,0);
  const late=dependencies(),open=late.openSsh;let disabled=false;
  late.assertEnabled=async()=>!disabled;late.openSsh=async values=>{const result=await open(values);disabled=true;return result;};
  report=await runMyAutoApiObservation({...args,...late});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
  assert.deepEqual(late.commands.map(row=>row.method),['close']);
  const privacy=dependencies(),create=privacy.createStorage;
  privacy.createStorage=values=>({...create(values),assertPrivateBucket:async()=>undefined});
  report=await runMyAutoApiObservation({...args,...privacy});assert.equal(report.providerRequests,0);assert.equal(report.hostSessions,0);assert.equal(report.passed,false);
  const changed=dependencies(),start=changed.openSsh;
  changed.openSsh=async values=>{await fs.appendFile(path.join(args.root,'source.txt'),'changed\n');return start(values);};
  report=await runMyAutoApiObservation({...args,...changed});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
}));

test('default owner controls are reread and failures are latched with no source request or private error text',async()=>fixture(async args=>{
  const deps=dependencies();delete deps.assertEnabled;let reads=0;
  deps.createControls=()=>({assertPrivateBucket:async()=>({verified:true}),readControls:async()=>{
    if(++reads===4)throw Error('PRIVATE_CONTROL');return defaultCollectionControls();}});
  const report=await runMyAutoApiObservation({...args,...deps});assert.equal(report.providerRequests,0);assert.equal(report.passed,false);
  assert.equal(reads,4);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CONTROL/);
}));

test('native exposes exactly four storage keys and no arbitrary provider or host capability to the collector',async()=>fixture(async args=>{
  for(const operation of ['read','create']) {
    const deps=dependencies();let keys;
    const report=await runMyAutoApiObservation({...args,...deps,collect:async({storage,assertAuthority})=>{
      keys=Object.keys(storage).sort();await assertAuthority(SOURCE.sourceId);
      if(operation==='read')await storage.read(storage.root+'raw/autopapa-list/1.bin');
      else await storage.create(storage.root+'state.json',Buffer.from('{}'),{ifNoneMatch:'*'});
    }});
    assert.deepEqual(keys,['assertPrivateBucket','create','read','root']);assert.equal(report.passed,false);
    assert.equal(report.storageReadCalls,0);assert.equal(report.storageCreateAttempts,0);assert.equal(report.providerRequests,0);assert.equal(report.hostSessions,0);
  }
}));

test('a raw mutation between capture and native replay rejects completion without issuing another request',async()=>fixture(async args=>{
  const deps=dependencies(),report=await runMyAutoApiObservation({...args,...deps,open:async values=>{
    deps.objects.set(values.storage.root+'raw/myauto-list/1.bin',Buffer.from('PRIVATE_CHANGED'));
    return openMyAutoApiObservation(values);
  }});
  assert.equal(report.passed,false);assert.equal(report.completed,false);assert.equal(report.providerRequests,1);
  assert.match(report.errorCode,/raw_changed/);assert.equal(report.sourceReference,null);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CHANGED/);
}));

test('native marker, first-attempt and repository gates reject invalid invocations before any external capability',async()=>{
  await fixture(async args=>{
    const deps=dependencies();
    for(const delta of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
      {GITHUB_REPOSITORY_ID:'1'},{GITHUB_RUN_ID:'9007199254740993'}]) {
      await assert.rejects(runMyAutoApiObservation({...args,...deps,environment:{...args.environment,...delta}}),/invocation|native/);
    }
    assert.deepEqual(deps.events,[]);
  });
  await fixture(async args=>{const deps=dependencies();await assert.rejects(runMyAutoApiObservation({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.events,[]);},true);
});

test('diagnostic artifacts use compact bounded JSON and workflow credentials remain confined to the one observed GET',async()=>{
  const report={nested:Array.from({length:60},()=>Array.from({length:16},()=>{
    let node={type:'reference',name:'leaf'};for(let depth=0;depth<9;depth++)node={type:'member',name:'field',receiver:node};return node;
  }))};
  const compact=serializeMyAutoApiReport(report);assert.ok(Buffer.byteLength(JSON.stringify(report,null,2))>768*1024);
  assert.ok(compact.length<512*1024);assert.equal(compact.toString(),JSON.stringify(report)+'\n');
  assert.throws(()=>serializeMyAutoApiReport({text:'x'.repeat(512*1024)}),/report_size/);
  const workflow=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-api.yml','utf8');
  const ci=await fs.readFile('.github/workflows/catalog-next-georgia-myauto-api-ci.yml','utf8');
  assert.ok(workflow.includes('paths: ['+MYAUTO_API_MARKER+']'));
  assert.match(workflow,/group: catalog-next-georgia-myauto-api-observation\n  cancel-in-progress: false/);
  assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_SSH_KEY'));
  assert.doesNotMatch(workflow,/workflow_dispatch:|schedule:|pull_request:|ssh-keyscan/);
  assert.doesNotMatch(ci,/secrets\.|environment:|--observe|upload-artifact/);
  const artifact=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));
  assert.doesNotMatch(artifact,/\.bin|\/source\/|ssh-key|\/tmp\//);
  for(const file of ['catalog-next-georgia-myauto-api.test.mjs','catalog-next-georgia-myauto-api-entry.test.mjs',
    'catalog-next-georgia-myauto-api-schema.test.mjs','catalog-next-georgia-myauto-api-host.test.py']) {
    assert.ok(workflow.includes(file));assert.ok(ci.includes(file));
  }
});
