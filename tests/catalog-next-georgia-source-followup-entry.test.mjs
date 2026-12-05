import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {createHash} from 'node:crypto';
import {parserSourceRoot,createParserSourceStorage} from '../scripts/catalog-next/parser-source-storage.mjs';
import {GEORGIA_SAVED_OBSERVATION} from '../scripts/catalog-next/georgia-saved-source-analysis.mjs';
import {MYAUTO_ORIGINAL_URL,GeorgiaMyAutoRedirectSshSession} from '../scripts/catalog-next/georgia-myauto-redirect-ssh.mjs';
import {runGeorgiaSourceFollowup,GEORGIA_FOLLOWUP_MARKER,GEORGIA_FOLLOWUP_OPERATION,GEORGIA_FOLLOWUP_WORKFLOW}
  from '../scripts/catalog-next/georgia-source-followup-entry.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,extra=false) {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-followup-native-test-')),root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  try {
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');
    await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed source\n');await git(root,'add','--all');await git(root,'commit','-qm','reviewed');
    const reviewed=await git(root,'rev-parse','HEAD');await fs.writeFile(path.join(root,GEORGIA_FOLLOWUP_MARKER),JSON.stringify({version:1,
      operation:GEORGIA_FOLLOWUP_OPERATION,approvedSourceSha:reviewed}));
    if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed\n');
    await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
    await fs.writeFile(event,JSON.stringify({before:reviewed,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
      GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'925',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_WORKFLOW_REF:GEORGIA_FOLLOWUP_WORKFLOW,
      GITHUB_JOB:'analyze',SSH_PRIVATE_KEY:'PRIVATE_SSH_KEY',YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
      YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
      YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-access-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
    await run({root,environment});
  } finally {await fs.rm(directory,{recursive:true,force:true});}
}
const frame=(row,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(row)+'\n'),body]);
function dependencies(specs={}) {
  const events=[],commands=[],objects=new Map(),directories=[];let tick=Date.parse('2026-12-05T20:00:00.000Z');
  const values={events,commands,objects,directories,clock:()=>new Date(tick++).toISOString(),
    legacy:{parse:()=>[],pagination:()=>null},assertEnabled:async id=>{events.push('owner:'+id);return true;},
    readSaved:async({storage,reference})=>{
      assert.deepEqual(reference,GEORGIA_SAVED_OBSERVATION);assert.equal(storage.root,parserSourceRoot('georgia',reference.identity));
      assert.deepEqual(Object.keys(storage).sort(),['assertPrivateBucket','read','root']);events.push('historical-read');
      return {sourceId:'autopapa_georgia_open',identity:reference.identity,collectionReceiptSha256:reference.collectionSha256,
        sourceObservedAt:reference.autopapa.observedAt,rawSha256:reference.autopapa.rawSha256,bytes:reference.autopapa.bytes,
        sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,status:'listing_structure_observed',evidence:{canonicalIds:10}};
    },
    createStorage:({market,identity})=>{
      assert.equal(market,'georgia');const root=parserSourceRoot(market,identity);events.push('storage:'+identity.runId);
      return {root,assertPrivateBucket:async()=>{events.push('private:'+identity.runId);},read:async key=>{
        assert.ok(key.startsWith(root));events.push('read:'+key);return objects.has(key)?Buffer.from(objects.get(key)):null;
      },create:async(key,bytes,condition)=>{
        assert.notEqual(identity.runId,GEORGIA_SAVED_OBSERVATION.identity.runId);assert.ok(key.startsWith(root));
        assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);events.push('create:'+key);objects.set(key,Buffer.from(bytes));
      }};
    },
    openSsh:async({directory,privateKey})=>{
      assert.equal(privateKey,'PRIVATE_SSH_KEY');assert.equal((await fs.stat(directory)).mode&0o777,0o700);directories.push(directory);events.push('ssh');
      const child=new EventEmitter(),attempted=[];child.stdout=new PassThrough();child.stderr=new PassThrough();
      child.kill=()=>queueMicrotask(()=>child.emit('close',1));
      child.stdin=new Writable({write(bytes,encoding,callback){callback();queueMicrotask(()=>{
        const command=JSON.parse(bytes);commands.push(command);events.push('command:'+command.method);
        if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSteps:attempted}}));return;}
        attempted.push(command.method);const sequence=command.method==='initial'?1:2,spec=specs[sequence]??{};
        if(spec.failed){child.stdout.write(frame({id:command.id,ok:false,error:'georgia_myauto_host_request_failed'}));return;}
        const body=spec.body??Buffer.from(sequence===1?'PRIVATE_REDIRECT':'<article><a href="/en/pr/1234567/toyota-camry">PRIVATE_CARD</a>2015 year $ 10000</article>');
        const result={sourceId:'myauto_georgia_list',sequence,requestUrl:sequence===1?MYAUTO_ORIGINAL_URL:'https://myauto.ge/en',httpStatus:spec.status??(sequence===1?301:200),
          contentType:'text/html',locations:spec.locations??(sequence===1?['https://myauto.ge/en']:[]),bodyBytes:body.length,bodySha256:hash(body)};
        child.stdout.write(frame({id:command.id,ok:true,result},body));
      });},final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
      const session=new GeorgiaMyAutoRedirectSshSession(child);child.stdout.write(frame({version:1,kind:'georgia-myauto-redirect-host-ready-v1'}));
      await session.ready;return session;
    }};return values;
}

test('native composition reads exact old source, preserves first raw+private metadata before one observed redirect, and never publishes',async()=>fixture(async args=>{
  const deps=dependencies(),report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,true,report.errorCode);
  assert.equal(report.completed,true);assert.equal(report.autopapaProviderRequests,0);assert.equal(report.myautoProviderRequests,2);assert.equal(report.hostSessions,1);
  assert.equal(report.storageCreateAttempts,6);assert.equal(report.historicalWrites,0);assert.equal(report.marketStateWrites,0);assert.equal(report.hostCatalogWrites,0);
  assert.equal(report.savedAutoPapa.sourceObservedAt,GEORGIA_SAVED_OBSERVATION.autopapa.observedAt);
  assert.deepEqual(deps.commands.map(row=>row.method),['initial','follow','close']);
  const root=parserSourceRoot('georgia',report.identity),follow=deps.events.indexOf('command:follow');
  for(const key of ['raw/myauto-list/1.bin','response-receipts/myauto-list/1.json']) {
    assert.ok(deps.events.indexOf('create:'+root+key)<follow);assert.ok(deps.events.indexOf('read:'+root+key)<follow);
  }
  assert.equal(report.myautoResponses[0].redirect.canonicalUrl,'https://myauto.ge/en');
  assert.equal(report.myautoResponses[1].analysis.evidence.canonicalIds,1);assert.equal(report.sourceCompleteness,false);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|1234567/);assert.ok(report.collectionReceiptSha256);
  for(const directory of deps.directories)await assert.rejects(fs.stat(directory),{code:'ENOENT'});
}));
test('actual private REG helper composes with the native entry and revokes navigation when privacy changes after raw write',async()=>fixture(async args=>{
  for(const revoke of [false,true]) {
    const deps=dependencies(),objects=new Map(),calls=[],prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';let changed=false;
    const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant>'
      +'<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee>'
      +'<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
    const fetcher=async(input,options)=>{
      const url=new URL(input),key=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;
      assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');
      assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-access-key\//);
      assert.equal(options.headers['x-amz-content-sha256'],hash(options.body??''));calls.push({method:options.method,key,query:url.search});
      if(url.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
      if(url.searchParams.has('policy'))return changed?new Response(JSON.stringify({Statement:[{Effect:'Allow',Principal:'*',Action:'s3:GetObject',Resource:'*'}]})):
        new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
      if(options.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404,headers:{etag:'"fixture"'}});
      assert.equal(options.method,'PUT');assert.equal(options.headers['x-amz-acl'],'private');assert.equal(options.headers['if-none-match'],'*');
      assert.ok(key.startsWith('catalog/market-rebuild/v1/georgia/runs/925/1/source/'));assert.equal(objects.has(key),false);
      objects.set(key,Buffer.from(options.body));if(revoke&&key.endsWith('raw/myauto-list/1.bin'))changed=true;
      return new Response('',{status:200,headers:{etag:'"fixture"'}});
    };
    deps.createStorage=values=>createParserSourceStorage({...values,fetcher});
    const report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,!revoke,report.errorCode);
    assert.equal(report.myautoProviderRequests,revoke?1:2);assert.equal(objects.size,revoke?2:6);
    assert.ok(calls.some(row=>row.query==='?acl='||row.query==='?acl'));
    assert.deepEqual(deps.commands.map(row=>row.method),revoke?['initial','close']:['initial','follow','close']);
    assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
  }
}));
test('ambiguous, foreign, access and query/token redirect metadata stays private with original raw and no follow',async()=>fixture(async args=>{
  for(const spec of [{locations:['/en?token=PRIVATE_TOKEN']},{locations:['https://foreign.invalid/PRIVATE_PATH']},
    {locations:['/en','/ru']},{locations:['/en/login']},{status:403,locations:['/en']}]) {
    const deps=dependencies({1:spec}),report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,true,report.errorCode);
    assert.equal(report.myautoProviderRequests,1);assert.deepEqual(deps.commands.map(row=>row.method),['initial','close']);
    assert.equal(report.myautoResponses[0].redirect.allowed,false);assert.equal(report.myautoResponses[0].redirect.canonicalUrl,null);
    const receipt=[...deps.objects].find(([key])=>key.endsWith('response-receipts/myauto-list/1.json'))[1];
    assert.deepEqual(JSON.parse(receipt).response.locations,spec.locations);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|foreign\.invalid/);
  }
}));
test('second redirect or refusal is retained and terminal; network failure remains unknown and never retried',async()=>fixture(async args=>{
  for(const specs of [{2:{status:302,locations:['/ru']}},{2:{status:403}},{1:{failed:true}},{2:{failed:true}}]) {
    const deps=dependencies(specs),report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,true,report.errorCode);
    assert.equal(report.myautoProviderRequests,specs[1]?1:2);assert.equal(deps.commands.filter(row=>row.method==='follow').length,specs[1]?0:1);
    assert.equal(report.sourceCompleteness,false);
    if(specs[1]?.failed||specs[2]?.failed)assert.deepEqual(report.myautoResponses.at(-1),{sequence:specs[1]?1:2,status:'request_failed',bytes:null,rawSha256:null,httpStatus:null});
    else assert.equal(report.myautoResponses.at(-1).analysis.evidence,null);
  }
}));
test('write/readback corruption before follow stops the second GET and reports no raw data',async()=>fixture(async args=>{
  for(const suffix of ['raw/myauto-list/1.bin','response-receipts/myauto-list/1.json']) {
    const deps=dependencies(),create=deps.createStorage;
    deps.createStorage=values=>{const storage=create(values);return {...storage,read:async key=>{
      const bytes=await storage.read(key);return bytes&&key.endsWith(suffix)?Buffer.from('PRIVATE_CORRUPTION'):bytes;
    }};};
    const report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,false);assert.match(report.errorCode,/immutable_readback/);
    assert.deepEqual(deps.commands.map(row=>row.method),['initial','close']);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
  }
}));
test('disabled owner and unavailable private bucket prevent requests; disable after initial response prevents follow',async()=>fixture(async args=>{
  const disabled=dependencies();disabled.assertEnabled=async id=>id!=='myauto_georgia_list';
  const oldOnly=await runGeorgiaSourceFollowup({...args,...disabled});assert.equal(oldOnly.passed,true,oldOnly.errorCode);assert.equal(oldOnly.hostSessions,0);
  const allOff=dependencies();allOff.assertEnabled=async()=>false;const none=await runGeorgiaSourceFollowup({...args,...allOff});
  assert.equal(none.passed,false);assert.equal(none.hostSessions,0);assert.equal(none.storageCreateAttempts,0);
  const revoked=dependencies(),create=revoked.createStorage;let off=false;
  revoked.assertEnabled=async id=>id!=='myauto_georgia_list'||!off;
  revoked.createStorage=values=>{const storage=create(values);return {...storage,read:async key=>{
    const bytes=await storage.read(key);if(bytes&&key.endsWith('response-receipts/myauto-list/1.json'))off=true;return bytes;
  }};};
  const stopped=await runGeorgiaSourceFollowup({...args,...revoked});assert.equal(stopped.passed,false);assert.equal(stopped.myautoProviderRequests,1);
  assert.deepEqual(revoked.commands.map(row=>row.method),['initial','close']);
  const privateFail=dependencies();privateFail.createStorage=values=>({root:parserSourceRoot('georgia',values.identity),assertPrivateBucket:async()=>{throw Error('parser_source_storage_bucket_acl');}});
  privateFail.readSaved=async({storage})=>{await storage.assertPrivateBucket();};
  const blocked=await runGeorgiaSourceFollowup({...args,...privateFail});assert.equal(blocked.passed,false);assert.equal(blocked.hostSessions,0);
}));
test('production owner guard reads fresh private controls and a failure latches, with no cached default enablement',async()=>fixture(async args=>{
  const deps=dependencies();delete deps.assertEnabled;let reads=0,privateChecked=false;
  deps.createControls=({market})=>{assert.equal(market,'georgia');return {
    assertPrivateBucket:async()=>{privateChecked=true;},readControls:async()=>{assert.equal(privateChecked,true);privateChecked=false;reads++;
      if(reads>=4)throw Error('PRIVATE_CONTROL_FAILURE');return defaultCollectionControls();}
  };};
  const report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,false);assert.equal(report.hostSessions,0);
  assert.equal(report.errorCode,'georgia_followup_native_owner_unverified');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
}));
test('unreviewed invocations and mixed markers cannot receive any capability',async()=>fixture(async args=>{
  const deps=dependencies();for(const change of [{GITHUB_JOB:'publish'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY_ID:'1'},
    {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_WORKFLOW_REF:GEORGIA_FOLLOWUP_WORKFLOW.replace('main','other')}])
    await assert.rejects(runGeorgiaSourceFollowup({...args,...deps,environment:{...args.environment,...change}}),/native|invocation/);
  assert.deepEqual(deps.events,[]);
}));
test('marker commit containing code changes is rejected before source/storage/SSH',async()=>fixture(async args=>{
  const deps=dependencies();await assert.rejects(runGeorgiaSourceFollowup({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.events,[]);
},true));
test('tracked code changing during SSH startup prevents both source requests and closes the unused host session',async()=>fixture(async args=>{
  const deps=dependencies(),open=deps.openSsh;deps.openSsh=async values=>{
    await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed\n');return open(values);
  };
  const report=await runGeorgiaSourceFollowup({...args,...deps});assert.equal(report.passed,false);assert.equal(report.myautoProviderRequests,0);
  assert.deepEqual(deps.commands.map(row=>row.method),['close']);assert.match(report.errorCode,/readonly_invocation/);
}));

test('native workflow exposes credentials only after exact review/offline gates and uploads only aggregate report',async()=>{
  const native=await fs.readFile('.github/workflows/catalog-next-georgia-source-followup.yml','utf8');
  const ci=await fs.readFile('.github/workflows/catalog-next-georgia-source-followup-ci.yml','utf8');
  assert.ok(native.includes('paths: ['+GEORGIA_FOLLOWUP_MARKER+']'));assert.match(native,/group: catalog-next-georgia\n  cancel-in-progress: false/);
  assert.match(native,/github\.repository_id == '1289722938'.*github\.ref == 'refs\/heads\/main'.*github\.run_attempt == '1'/);
  assert.ok(native.indexOf('--verify')<native.indexOf('secrets.REGCLOUD_SSH_KEY'));assert.doesNotMatch(native,/workflow_dispatch:|schedule:|ssh-keyscan|sudo/);
  const artifact=native.slice(native.indexOf('uses: actions/upload-artifact'));assert.doesNotMatch(artifact,/\.bin|\/source\/|\.py|\.mjs|ssh-key|\/tmp\//);
  assert.doesNotMatch(ci,/secrets\.|environment:|--analyze|upload-artifact/);
  for(const file of ['catalog-next-georgia-saved-source-analysis.test.mjs','catalog-next-georgia-myauto-redirect-ssh.test.mjs',
    'catalog-next-georgia-source-followup-entry.test.mjs','catalog-next-georgia-myauto-redirect-host.test.py',
    'catalog-next-georgia-source-observation.test.mjs','catalog-next-parser-source-storage.test.mjs','readonly-marker-invocation.test.mjs']) {
    assert.ok(native.includes(file));assert.ok(ci.includes(file));
  }
});
