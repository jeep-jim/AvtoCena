import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createParserSourceStorage,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {GEORGIA_SAVED_OBSERVATION} from '../scripts/catalog-next/georgia-saved-source-analysis.mjs';
import {runAutoPapaSavedSource,AUTOPAPA_SOURCE_MARKER,AUTOPAPA_SOURCE_OPERATION,AUTOPAPA_SOURCE_WORKFLOW}
  from '../scripts/catalog-next/georgia-autopapa-source-entry.mjs';
import {sourceSession,autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,extra=false) {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'autopapa-source-native-test-')),root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  try {
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');
    await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed source\n');await git(root,'add','--all');await git(root,'commit','-qm','reviewed');
    const reviewed=await git(root,'rev-parse','HEAD');await fs.writeFile(path.join(root,AUTOPAPA_SOURCE_MARKER),JSON.stringify({version:1,
      operation:AUTOPAPA_SOURCE_OPERATION,approvedSourceSha:reviewed}));
    if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed\n');
    await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
    await fs.writeFile(event,JSON.stringify({before:reviewed,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
      GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'935',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_WORKFLOW_REF:AUTOPAPA_SOURCE_WORKFLOW,
      GITHUB_JOB:'collect',SSH_PRIVATE_KEY:'PRIVATE_SSH_KEY',YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
      YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
      YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-access-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
    await run({root,environment});
  }finally{await fs.rm(directory,{recursive:true,force:true});}
}
function dependencies(htmls) {
  const events=[],commands=[],objects=new Map(),directories=[];let tick=Date.parse('2026-12-05T22:00:00.000Z');
  const calibration={sourceObservedAt:GEORGIA_SAVED_OBSERVATION.autopapa.observedAt,collectionSha256:GEORGIA_SAVED_OBSERVATION.collectionSha256,
    rawSha256:GEORGIA_SAVED_OBSERVATION.autopapa.rawSha256,bytes:GEORGIA_SAVED_OBSERVATION.autopapa.bytes,
    canonicalRows:10,knownYears:10,knownPrices:8,photoRows:10,knownIdentities:10,currentPage:1,nextPage:2,articleBoundRows:10};
  return {events,commands,objects,directories,clock:()=>new Date(tick++).toISOString(),pause:async()=>{},
    assertEnabled:async id=>{assert.equal(id,'autopapa_georgia_open');events.push('owner');return true;},
    calibrate:async({storage,assertAuthority})=>{assert.deepEqual(Object.keys(storage).sort(),['assertPrivateBucket','read','root']);
      assert.equal(storage.root,parserSourceRoot('georgia',GEORGIA_SAVED_OBSERVATION.identity));await assertAuthority();events.push('calibration');return calibration;},
    createStorage:({market,identity})=>{assert.equal(market,'georgia');const root=parserSourceRoot(market,identity);events.push('storage:'+identity.runId);
      return {root,assertPrivateBucket:async()=>{events.push('private:'+identity.runId);},read:async key=>{assert.ok(key.startsWith(root));events.push('read:'+key);return objects.get(key)??null;},
        create:async(key,bytes,condition)=>{assert.equal(identity.runId,'935');assert.ok(key.startsWith(root));assert.deepEqual(condition,{ifNoneMatch:'*'});
          assert.equal(objects.has(key),false);events.push('create:'+key);objects.set(key,Buffer.from(bytes));}};},
    openSsh:async({directory,privateKey})=>{assert.equal(privateKey,'PRIVATE_SSH_KEY');assert.equal((await fs.stat(directory)).mode&0o777,0o700);
      directories.push(directory);events.push('ssh');const f=await sourceSession({htmls,onCommand:command=>{commands.push(command);events.push('command:'+command.method);}});return f.session;}
  };
}
test('native full source uses actual-fixture preflight, reviewed host transport and full private replay, with no publisher',async()=>fixture(async args=>{
  const deps=dependencies(),report=await runAutoPapaSavedSource({...args,...deps});assert.equal(report.passed,true,report.errorCode);
  assert.equal(report.sourceRequests,2);assert.equal(report.rawPagesRetained,2);assert.equal(report.rawRowsObserved,2);assert.equal(report.storageCreateAttempts,6);
  assert.equal(report.sourceReference.sourceCount,2);assert.equal(report.sourceReference.captureComplete,true);assert.equal(report.sourceReference.marketCoverageComplete,false);
  assert.equal(report.sourceReference.providers[1].status,'not_collected');assert.equal(report.sourceReference.providers[1].sourceCount,null);
  assert.equal(report.myautoRequests,0);assert.equal(report.marketStateWrites,0);assert.equal(report.hostCatalogWrites,0);assert.equal(report.activated,false);
  assert.ok(deps.events.indexOf('calibration')<deps.events.indexOf('ssh'));assert.deepEqual(deps.commands.map(row=>row.method),['getPage','getPage','close']);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|70001|70002/);for(const directory of deps.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));
test('actual historical fixture semantic mismatch stops before any fresh source request or new raw write',async()=>fixture(async args=>{
  const deps=dependencies(),calibrate=deps.calibrate;deps.calibrate=async input=>({...await calibrate(input),knownPrices:6});
  const report=await runAutoPapaSavedSource({...args,...deps});assert.equal(report.passed,false);assert.match(report.errorCode,/actual_fixture_mismatch/);
  assert.equal(report.calibration.knownPrices,6);assert.equal(report.hostSessions,0);assert.equal(report.sourceRequests,0);assert.equal(report.storageCreateAttempts,0);
}));
test('refusal after a retained page preserves partial raw and reports failure without sealing a source collection',async()=>fixture(async args=>{
  const deps=dependencies([autoPapaHtml(),{status:403,body:'PRIVATE_REFUSAL'}]),report=await runAutoPapaSavedSource({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.sourceRequests,2);assert.equal(report.rawPagesRetained,2);assert.equal(report.lastPage.httpStatus,403);
  assert.equal(report.lastPage.rawSha256,hash('PRIVATE_REFUSAL'));assert.equal(report.sourceReference,null);
  assert.equal([...deps.objects.keys()].some(key=>key.endsWith('collection.json')),false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
}));
test('the real private REG storage helper signs immutable objects and exact readback composes with source/SSH replay',async()=>fixture(async args=>{
  const deps=dependencies(),objects=new Map(),prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
  const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant>'
    +'<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee>'
    +'<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const fetcher=async(input,options)=>{const url=new URL(input),key=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;
    assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-access-key\//);
    if(url.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(options.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404,headers:{etag:'"fixture"'}});
    assert.equal(options.method,'PUT');assert.equal(options.headers['x-amz-acl'],'private');assert.equal(options.headers['if-none-match'],'*');
    assert.ok(key.startsWith('catalog/market-rebuild/v1/georgia/runs/935/1/source/'));assert.equal(objects.has(key),false);objects.set(key,Buffer.from(options.body));
    return new Response('',{status:200,headers:{etag:'"fixture"'}});};
  deps.createStorage=values=>createParserSourceStorage({...values,fetcher});const report=await runAutoPapaSavedSource({...args,...deps});
  assert.equal(report.passed,true,report.errorCode);assert.equal(objects.size,6);assert.equal(report.sourceRequests,2);
}));
test('owner disablement, privacy failure and source changes before the first GET prevent provider requests',async()=>fixture(async args=>{
  const allOff=dependencies();allOff.assertEnabled=async()=>false;let report=await runAutoPapaSavedSource({...args,...allOff});assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);
  const during=dependencies(),open=during.openSsh;let off=false;during.assertEnabled=async()=>!off;during.openSsh=async input=>{const session=await open(input);off=true;return session;};
  report=await runAutoPapaSavedSource({...args,...during});assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);assert.deepEqual(during.commands.map(row=>row.method),['close']);
  const privacy=dependencies(),create=privacy.createStorage;privacy.createStorage=input=>({...create(input),assertPrivateBucket:async()=>{throw Error('parser_source_storage_bucket_acl');}});
  report=await runAutoPapaSavedSource({...args,...privacy});assert.equal(report.passed,false);assert.equal(report.hostSessions,0);
  const changed=dependencies(),start=changed.openSsh;changed.openSsh=async input=>{await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed\n');return start(input);};
  report=await runAutoPapaSavedSource({...args,...changed});assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);assert.deepEqual(changed.commands.map(row=>row.method),['close']);
}));
test('production guard rereads owner controls, latches an unreadable value and never falls back to cached defaults',async()=>fixture(async args=>{
  const deps=dependencies();delete deps.assertEnabled;let reads=0;
  deps.createControls=()=>({assertPrivateBucket:async()=>{},readControls:async()=>{reads++;if(reads===5)throw Error('PRIVATE_OWNER_FAILURE');return defaultCollectionControls();}});
  const report=await runAutoPapaSavedSource({...args,...deps});assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);
  assert.equal(report.errorCode,'georgia_autopapa_native_owner_unverified');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
}));
test('entry capabilities cannot request arbitrary URL or write another route/source/state namespace',async()=>fixture(async args=>{
  for(const collect of [async({request})=>request('https://evil.invalid',{method:'GET'}),
    async({storage})=>storage.create(storage.root+'raw/myauto-list/1.bin',Buffer.from('PRIVATE'),{ifNoneMatch:'*'}),
    async({storage})=>storage.create(storage.root+'../../accepted.json',Buffer.from('PRIVATE'),{ifNoneMatch:'*'})]) {
    const deps=dependencies(),report=await runAutoPapaSavedSource({...args,...deps,collect});assert.equal(report.passed,false);
    assert.equal(report.sourceRequests,0);assert.equal(report.hostSessions,0);assert.equal(report.storageCreateAttempts,0);
  }
}));
test('exact native main marker/job/attempt and reviewed-only commit are prerequisites to any capability',async()=>fixture(async args=>{
  const deps=dependencies();for(const delta of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_WORKFLOW_REF:AUTOPAPA_SOURCE_WORKFLOW.replace('main','other')}])
    await assert.rejects(runAutoPapaSavedSource({...args,...deps,environment:{...args.environment,...delta}}),/native|invocation/);
  assert.deepEqual(deps.events,[]);
}));
test('mixed marker/code commit is rejected before storage, controls or SSH',async()=>fixture(async args=>{
  const deps=dependencies();await assert.rejects(runAutoPapaSavedSource({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.events,[]);
},true));
test('workflows retain source-only job scope, credential phase and metadata-only artifacts',async()=>{
  const workflow=await fs.readFile('.github/workflows/catalog-next-georgia-autopapa-source.yml','utf8'),ci=await fs.readFile('.github/workflows/catalog-next-georgia-autopapa-source-ci.yml','utf8');
  assert.ok(workflow.includes('paths: ['+AUTOPAPA_SOURCE_MARKER+']'));assert.match(workflow,/group: catalog-next-georgia-source\n  cancel-in-progress: false\n  queue: max/);
  assert.match(workflow,/timeout-minutes: 360/);assert.match(workflow,/georgia-autopapa-source-entry\.mjs --collect-on-host/);
  assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_SSH_KEY'));
  assert.doesNotMatch(workflow,/workflow_dispatch:|schedule:|pull_request:|sudo|ssh-keyscan/);
  assert.doesNotMatch(ci,/secrets\.|environment:|--collect|upload-artifact/);
  const artifact=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));assert.doesNotMatch(artifact,/\.bin|\/source\/|\.mjs|\.py|ssh-key|\/tmp\//);
  for(const file of ['catalog-next-georgia-autopapa-host.test.mjs','catalog-next-georgia-complete-source-host.test.mjs',
    'catalog-next-georgia-complete-source-host-ssh.test.mjs','catalog-next-georgia-complete-source-host-package.test.mjs',
    'catalog-next-georgia-source-immutable-write.test.mjs','catalog-next-georgia-provider-capture.test.mjs','catalog-next-georgia-complete-source-host.test.py',
    'catalog-next-georgia-autopapa-source-entry.test.mjs','catalog-next-georgia-autopapa-source-ssh.test.mjs',
    'catalog-next-georgia-saved-source.test.mjs','catalog-next-georgia-normalized-source.test.mjs','catalog-next-georgia-autopapa-source-host.test.py']) {
    assert.ok(workflow.includes(file));assert.ok(ci.includes(file));
  }
});
