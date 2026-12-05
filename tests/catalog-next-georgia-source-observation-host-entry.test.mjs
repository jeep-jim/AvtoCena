import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createParserSourceStorage} from '../scripts/catalog-next/parser-source-storage.mjs';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot} from '../scripts/catalog-next/georgia-source-observation.mjs';
import {GeorgiaObservationSshSession} from '../scripts/catalog-next/georgia-source-observation-ssh.mjs';
import {GEORGIA_HOST_OBSERVATION_MARKER,GEORGIA_HOST_OBSERVATION_OPERATION,GEORGIA_HOST_OBSERVATION_WORKFLOW,
  runGeorgiaHostObservation} from '../scripts/catalog-next/georgia-source-observation-host-entry.mjs';

const execute=promisify(execFile),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,extra=false) {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-host-observation-entry-test-'));
  const root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
  try {
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');
    await fs.writeFile(path.join(root,'reviewed.txt'),'synthetic reviewed source\n');await git(root,'add','--all');await git(root,'commit','-qm','reviewed source');
    const accepted=await git(root,'rev-parse','HEAD');
    await fs.writeFile(path.join(root,GEORGIA_HOST_OBSERVATION_MARKER),JSON.stringify({version:1,
      operation:GEORGIA_HOST_OBSERVATION_OPERATION,approvedSourceSha:accepted}));
    if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed code\n');
    await git(root,'add','--all');await git(root,'commit','-qm','synthetic marker');const source=await git(root,'rev-parse','HEAD');
    await fs.writeFile(eventPath,JSON.stringify({before:accepted,after:source,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
      GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:source,GITHUB_EVENT_PATH:eventPath,GITHUB_RUN_ID:'915',
      GITHUB_WORKFLOW_REF:GEORGIA_HOST_OBSERVATION_WORKFLOW,GITHUB_JOB:'observe',SSH_PRIVATE_KEY:'PRIVATE_SSH_KEY',
      YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
      YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
      YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-access-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_REG_SECRET'};
    await run({root,environment,accepted,source});
  } finally {await fs.rm(directory,{recursive:true,force:true});}
}

const bodies={myauto_georgia_list:Buffer.from('<a href="/en/pr/123456789/toyota-camry">PRIVATE_CARD</a><a rel="next" href="/en/main?page=2">Next</a>'),
  autopapa_georgia_open:Buffer.from('<a href="/en/usd/toyota/camry/987654">PRIVATE_CARD</a><div class="boxPages"><span class="current">1</span></div>')};
const frame=(value,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(value)+'\n'),body]);
function dependencies(specs={}) {
  const objects=new Map(),events=[],commands=[],directories=[];let tick=Date.parse('2026-12-05T17:00:00.000Z');
  return {objects,events,commands,directories,clock:()=>new Date(tick++).toISOString(),
    assertEnabled:async sourceId=>{events.push('owner:'+sourceId);},
    createStorage:({market,identity})=>{
      assert.equal(market,'georgia');events.push('storage');
      return {root:georgiaObservationRoot(identity),assertPrivateBucket:async()=>{events.push('privacy');},
        read:async key=>{events.push('read:'+key);return objects.has(key)?Buffer.from(objects.get(key)):null;},
        create:async(key,bytes,condition)=>{
          assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
          events.push('create:'+key);objects.set(key,Buffer.from(bytes));
        }};
    },
    openSsh:async({directory,privateKey})=>{
      assert.equal(privateKey,'PRIVATE_SSH_KEY');assert.equal((await fs.stat(directory)).mode&0o777,0o700);
      directories.push(directory);assert.ok(events.includes('privacy'));events.push('ssh');
      const child=new EventEmitter(),attempted=[];child.stdout=new PassThrough();child.stderr=new PassThrough();
      child.kill=()=>queueMicrotask(()=>child.emit('close',1));
      child.stdin=new Writable({write(bytes,encoding,callback){callback();queueMicrotask(()=>{
        const command=JSON.parse(bytes);commands.push(command);
        if(command.method==='close') {child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSources:attempted}}));return;}
        assert.equal(command.method,'observe');assert.deepEqual(Object.keys(command.params),['sourceId']);
        const sourceId=command.params.sourceId;assert.ok(GEORGIA_OBSERVATION_SOURCES.some(source=>source.sourceId===sourceId));
        assert.equal(attempted.includes(sourceId),false);attempted.push(sourceId);events.push('get:'+sourceId);
        const spec=specs[sourceId]??{};
        if(spec.failure){child.stdout.write(frame({id:command.id,ok:false,error:'georgia_observation_host_request_failed'}));return;}
        const body=spec.body??bodies[sourceId];
        child.stdout.write(frame({id:command.id,ok:true,result:{sourceId,httpStatus:spec.status??200,
          contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body)}},body));
      });},final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
      const session=new GeorgiaObservationSshSession(child);
      child.stdout.write(frame({version:1,kind:'georgia-source-observation-host-ready-v1'}));await session.ready;return session;
    }};
}

function privateS3() {
  const objects=new Map(),calls=[],prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
  const acl='<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant>'
    +'<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee>'
    +'<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const fetcher=async(input,options)=>{
    const url=new URL(input),key=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;
    assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');
    assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=synthetic-access-key\//);
    assert.equal(options.headers['x-amz-content-sha256'],hash(options.body??''));calls.push({method:options.method,key,query:url.search});
    if(url.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.ok(key?.startsWith('catalog/market-rebuild/v1/georgia/runs/915/1/source/'));
    if(options.method==='PUT') {
      assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
      if(objects.has(key))return new Response('',{status:412});objects.set(key,Buffer.from(options.body));return new Response('',{status:200});
    }
    assert.equal(options.method,'GET');const bytes=objects.get(key);
    return new Response(bytes??'',{status:bytes?200:404,headers:bytes?{etag:'"fixture"'}:{}});
  };
  return {objects,calls,fetcher};
}

test('real native marker, SSH framing, observer and signed REG helper compose with private raw readback',async()=>fixture(async args=>{
  const deps=dependencies(),s3=privateS3();
  const report=await runGeorgiaHostObservation({...args,...deps,
    createStorage:input=>{deps.events.push('privacy');return createParserSourceStorage({...input,fetcher:s3.fetcher});}});
  assert.equal(report.passed,true,report.errorCode);assert.equal(report.observationComplete,true);
  assert.equal(report.providerRequests,2);assert.equal(report.hostSourceRequestAttempts,2);assert.equal(report.hostSessions,1);
  assert.equal(report.storageCreateAttempts,6);assert.equal(s3.objects.size,6);
  assert.deepEqual(deps.commands.map(command=>command.method),['observe','observe','close']);
  for(const value of GEORGIA_OBSERVATION_SOURCES) {
    const root=georgiaObservationRoot(report.identity),raw=root+'raw/'+value.route+'/1.bin';
    assert.deepEqual(s3.objects.get(raw),bodies[value.sourceId]);
    const receipt=JSON.parse(s3.objects.get(root+'response-receipts/'+value.route+'/1.json'));
    const put=s3.calls.findIndex(row=>row.method==='PUT'&&row.key===raw);
    const receiptPut=s3.calls.findIndex(row=>row.method==='PUT'&&row.key.endsWith('response-receipts/'+value.route+'/1.json'));
    assert.ok(s3.calls.slice(put+1,receiptPut).some(row=>row.method==='GET'&&row.key===raw));
    assert.ok(receipt.retainedAt<=receipt.analysedAt);assert.equal(receipt.raw.sha256,hash(bodies[value.sourceId]));
  }
  assert.ok(report.observations.every(row=>row.status==='listing_links_observed'&&row.canonicalIdCount===1));
  for(const field of ['sourceCompleteness','publicationAuthority','withdrawalAuthority','publicationStarted','runtimeChanged','activated'])assert.equal(report[field],false);
  assert.equal(report.marketStateWrites,0);assert.equal(report.hostCatalogWrites,0);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|synthetic-access-key|fixture-owner|catalog\/market-rebuild/);
  for(const directory of deps.directories)await assert.rejects(fs.access(directory),/ENOENT/);
}));

test('403 and 302 retain both exact current bodies without following a location or cancelling the other source',async()=>fixture(async args=>{
  const deps=dependencies({myauto_georgia_list:{status:403,body:Buffer.from('PRIVATE_REFUSAL')},
    autopapa_georgia_open:{status:302,body:Buffer.from('PRIVATE_REDIRECT')}});
  const report=await runGeorgiaHostObservation({...args,...deps});assert.equal(report.passed,true,report.errorCode);
  assert.deepEqual(report.observations.map(row=>[row.httpStatus,row.status]),[[403,'access_refused'],[302,'redirect_not_followed']]);
  assert.ok(report.observations.every(row=>row.canonicalIdCount===null&&row.bytes>0&&row.rawSha256));
  assert.equal(report.providerRequests,2);assert.equal(deps.commands.length,3);assert.equal(deps.objects.size,6);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
}));

test('source transport failure remains unknown and the independent second response can be retained',async()=>fixture(async args=>{
  const deps=dependencies({myauto_georgia_list:{failure:true}}),report=await runGeorgiaHostObservation({...args,...deps});
  assert.equal(report.passed,true,report.errorCode);assert.equal(report.providerRequests,2);
  assert.equal(report.observations[0].status,'request_failed');assert.equal(report.observations[0].bytes,null);
  assert.equal(report.observations[0].canonicalIdCount,null);assert.equal(report.observations[1].status,'listing_links_observed');
  assert.equal(deps.objects.size,5);
}));

test('SSH startup failure is retained as unknown, never retried and never reported as a successful host observation',async()=>fixture(async args=>{
  const deps=dependencies();let opens=0;deps.openSsh=async()=>{opens++;throw Error('PRIVATE_SSH_START_FAILURE');};
  const report=await runGeorgiaHostObservation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.completed,false);
  assert.equal(report.observationComplete,true);assert.equal(opens,1);assert.equal(report.hostSourceRequestAttempts,0);
  assert.equal(report.providerRequests,2);assert.ok(report.observations.every(row=>row.status==='request_failed'&&row.bytes===null));
  assert.equal(report.errorCode,'georgia_host_observation_native_failed');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
}));

test('owner controls and private bucket gate every host capability; disabled sources cause no request',async()=>fixture(async args=>{
  for(const disabled of [['myauto_georgia_list'],['myauto_georgia_list','autopapa_georgia_open']]) {
    const deps=dependencies();deps.assertEnabled=async id=>{if(disabled.includes(id))throw Error('collection_disabled_by_owner:'+id);};
    const report=await runGeorgiaHostObservation({...args,...deps});
    if(disabled.length===1){assert.equal(report.passed,true,report.errorCode);assert.equal(report.providerRequests,1);
      assert.deepEqual(deps.commands.filter(row=>row.method==='observe').map(row=>row.params.sourceId),['autopapa_georgia_open']);
      assert.equal(report.observations[0].status,'owner_disabled');}
    else {assert.equal(report.passed,false);assert.equal(report.hostSessions,0);assert.equal(report.providerRequests,0);assert.deepEqual(deps.events,[]);}
  }
  const deps=dependencies();deps.createStorage=({identity})=>({root:georgiaObservationRoot(identity),
    assertPrivateBucket:async()=>{throw Error('parser_source_storage_bucket_acl');}});
  const report=await runGeorgiaHostObservation({...args,...deps});assert.equal(report.passed,false);
  assert.equal(report.hostSessions,0);assert.equal(report.storageCreateAttempts,0);assert.deepEqual(deps.commands,[]);
}));

test('in-flight privacy revocation before a source request prevents SSH startup',async()=>fixture(async args=>{
  const deps=dependencies(),create=deps.createStorage;let checks=0;
  deps.createStorage=input=>{const storage=create(input);return {...storage,assertPrivateBucket:async()=>{
    if(++checks===3)throw Error('parser_source_storage_bucket_acl');return storage.assertPrivateBucket();
  }};};
  const report=await runGeorgiaHostObservation({...args,...deps});
  // The collector may retain an unavailable observation, but a refused privacy
  // check must not authorize that source's network request.
  assert.equal(deps.commands.filter(row=>row.method==='observe'&&row.params.sourceId==='myauto_georgia_list').length,0);
  assert.equal(report.passed,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
}));

test('owner disablement during SSH startup stops the first GET and closes the unused session',async()=>fixture(async args=>{
  const deps=dependencies(),open=deps.openSsh;let disabled=false;
  deps.assertEnabled=async sourceId=>sourceId==='myauto_georgia_list'&&disabled?false:true;
  deps.openSsh=async values=>{const session=await open(values);disabled=true;return session;};
  const report=await runGeorgiaHostObservation({...args,...deps});assert.equal(report.passed,false);
  assert.equal(report.hostSessions,1);assert.equal(report.hostSourceRequestAttempts,0);
  assert.deepEqual(deps.commands.map(row=>row.method),['close']);
}));

test('native capabilities deny alternate request and storage scope before host operations',async()=>fixture(async args=>{
  const source=GEORGIA_OBSERVATION_SOURCES[0],options={method:'GET',headers:source.headers,redirect:'manual',credentials:'omit'};
  for(const mutate of [
    async({request})=>request(source.url+'?page=2',options),
    async({request})=>request(source.url,{...options,headers:{...source.headers,cookie:'PRIVATE'}}),
    async({request})=>request(source.url,{...options,redirect:'follow'}),
    async({storage})=>storage.create(storage.root+'raw/myauto-list/2.bin',Buffer.from('PRIVATE')),
    async({storage})=>storage.create(storage.root+'../accepted.json',Buffer.from('PRIVATE')),
  ]) {
    const deps=dependencies(),report=await runGeorgiaHostObservation({...args,...deps,collect:mutate});
    assert.equal(report.passed,false);assert.equal(report.hostSessions,0);assert.equal(report.providerRequests,0);
    assert.equal(deps.commands.length,0);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
  }
}));

test('unreviewed native invocation cannot read controls, storage or SSH credentials',async()=>fixture(async args=>{
  const deps=dependencies();
  for(const changes of [{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_WORKFLOW_REF:GEORGIA_HOST_OBSERVATION_WORKFLOW.replace('main','unreviewed')}])
    await assert.rejects(runGeorgiaHostObservation({...args,...deps,environment:{...args.environment,...changes}}),/(native|invocation)_/);
  assert.deepEqual(deps.events,[]);
}));

test('a marker that also changes code is rejected before capabilities',async()=>fixture(async args=>{
  const deps=dependencies();await assert.rejects(runGeorgiaHostObservation({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.events,[]);
},true));

test('source changes during SSH observation prevent a successful native report and still close the session',async()=>fixture(async args=>{
  const deps=dependencies(),open=deps.openSsh;deps.openSsh=async values=>{
    await fs.appendFile(path.join(args.root,'reviewed.txt'),'modified during observation\n');return open(values);
  };
  const report=await runGeorgiaHostObservation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.observationComplete,true);
  assert.match(report.errorCode,/readonly_invocation/);assert.equal(deps.commands.at(-1).method,'close');
}));

test('host workflow retains native marker controls, existing SSH secret and metadata-only artifacts',async()=>{
  const workflow=await fs.readFile('.github/workflows/catalog-next-georgia-source-host-observation.yml','utf8');
  const ci=await fs.readFile('.github/workflows/catalog-next-georgia-source-host-observation-ci.yml','utf8');
  assert.ok(workflow.includes('paths: ['+GEORGIA_HOST_OBSERVATION_MARKER+']'));
  assert.match(workflow,/group: catalog-next-georgia\n  cancel-in-progress: false/);
  assert.match(workflow,/github\.repository_id == '1289722938'.*github\.ref == 'refs\/heads\/main'.*github\.run_attempt == '1'/);
  assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_SSH_KEY'));
  assert.match(workflow,/SSH_PRIVATE_KEY: \$\{\{ secrets\.REGCLOUD_SSH_KEY \}\}/);
  assert.doesNotMatch(workflow,/workflow_dispatch:|schedule:|pull_request:|sudo|ssh-keyscan|artifact.*raw/);
  const artifact=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));
  assert.match(artifact,/catalog-next-georgia-source-host-observation-report\.json\n/);
  assert.doesNotMatch(artifact,/\.bin|source\/|\/tmp\/|\.py|\.mjs|ssh-key/);
  assert.doesNotMatch(ci,/secrets\.|environment:|--observe|upload-artifact/);
  for(const name of ['catalog-next-georgia-source-observation-ssh.test.mjs','catalog-next-georgia-source-observation-host-entry.test.mjs',
    'catalog-next-georgia-source-observation.test.mjs','catalog-next-parser-source-storage.test.mjs','readonly-marker-invocation.test.mjs',
    'catalog-next-georgia-source-observation-host.test.py']){assert.ok(workflow.includes(name));assert.ok(ci.includes(name));}
});
