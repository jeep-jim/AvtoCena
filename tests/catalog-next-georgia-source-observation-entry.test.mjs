import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createParserSourceStorage} from '../scripts/catalog-next/parser-source-storage.mjs';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot} from '../scripts/catalog-next/georgia-source-observation.mjs';
import {GEORGIA_OBSERVATION_MARKER,GEORGIA_OBSERVATION_OPERATION,GEORGIA_OBSERVATION_WORKFLOW,
  runGeorgiaNativeObservation} from '../scripts/catalog-next/georgia-source-observation-entry.mjs';

const execute = promisify(execFile),hash = value => createHash('sha256').update(value).digest('hex');
const git = async(root,...args) => (await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(run,extra = false) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'georgia-observation-')),root = path.join(directory,'repo'),eventPath = path.join(directory,'event.json');
  try {
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await git(root,'init','-q','--initial-branch=main');
    await fs.writeFile(path.join(root,'reviewed.txt'),'synthetic observer\n');await git(root,'add','--all');await git(root,'commit','-qm','synthetic reviewed source');
    const accepted = await git(root,'rev-parse','HEAD');
    await fs.writeFile(path.join(root,GEORGIA_OBSERVATION_MARKER),JSON.stringify({version:1,operation:GEORGIA_OBSERVATION_OPERATION,approvedSourceSha:accepted}));
    if (extra) await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed\n');
    await git(root,'add','--all');await git(root,'commit','-qm','synthetic marker');const source = await git(root,'rev-parse','HEAD');
    await fs.writeFile(eventPath,JSON.stringify({before:accepted,after:source,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const environment = {GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
      GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:source,
      GITHUB_EVENT_PATH:eventPath,GITHUB_RUN_ID:'914',GITHUB_WORKFLOW_REF:GEORGIA_OBSERVATION_WORKFLOW,GITHUB_JOB:'observe',
      YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
      YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
      YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-access-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-private-secret'};
    await run({root,environment,accepted,source});
  } finally {await fs.rm(directory,{recursive:true,force:true});}
}
const myauto = '<a href="/en/pr/123456789/toyota-camry">PRIVATE_CARD_AND_PRICE</a><a rel="next" href="/en/main?page=2">Next</a>';
const autopapa = '<a href="/en/usd/toyota/camry/987654">PRIVATE_CARD_AND_PRICE</a><div class="boxPages"><span class="current">1</span></div>';
function dependencies() {
  const objects = new Map(),calls = [],requests = [];let tick = Date.parse('2026-12-05T17:00:00.000Z');
  return {objects,calls,requests,clock:()=>new Date(tick++).toISOString(),assertEnabled:async id=>{calls.push('owner:'+id);},
    createStorage:({market,identity})=>{
      assert.equal(market,'georgia');calls.push('storage');
      return {root:georgiaObservationRoot(identity),assertPrivateBucket:async()=>{calls.push('privacy');},
        read:async key=>objects.has(key)?Buffer.from(objects.get(key)):null,
        create:async(key,bytes,condition)=>{
          assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));calls.push('create');
        }};
    },
    request:async(url,options)=>{
      const source = GEORGIA_OBSERVATION_SOURCES.find(item=>item.url===url);assert.ok(source);
      assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual');
      assert.deepEqual(options.headers,source.headers);requests.push(url);calls.push('source');
      return new Response(source.route==='myauto-list'?myauto:autopapa,{headers:{'content-type':'text/html'}});
    }};
}
function privateS3() {
  const objects = new Map(),calls = [],prefix = '/avtocena-staging-8120751/migration-staging/full-20261011/';
  const acl = '<AccessControlPolicy><Owner><ID>fixture-owner</ID></Owner><AccessControlList><Grant>'
    +'<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture-owner</ID></Grantee>'
    +'<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const fetcher = async(input,options)=>{
    const url = new URL(input),key = url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;
    assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');
    assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=synthetic-access-key\//);
    assert.equal(options.headers['x-amz-content-sha256'],hash(options.body??''));calls.push({method:options.method,key,query:url.search});
    if (url.searchParams.has('acl')) return new Response(key===null||objects.has(key)?acl:'',{status:key===null||objects.has(key)?200:404});
    if (url.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.ok(key?.startsWith('catalog/market-rebuild/v1/georgia/runs/914/1/source/'));
    if (options.method==='PUT') {
      assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
      if (objects.has(key)) return new Response('',{status:412});objects.set(key,Buffer.from(options.body));return new Response('',{status:200});
    }
    assert.equal(options.method,'GET');const bytes = objects.get(key);
    return new Response(bytes??'',{status:bytes?200:404,headers:bytes?{etag:'"fixture-etag"'}:{}});
  };
  return {objects,calls,fetcher};
}

test('real native entry, collector, verifier and signed REG helper compose without source bodies in the report',async()=>fixture(async args=>{
  const deps = dependencies(),s3 = privateS3();
  const report = await runGeorgiaNativeObservation({...args,...deps,
    createStorage:input=>createParserSourceStorage({...input,fetcher:s3.fetcher})});
  assert.equal(report.passed,true,report.errorCode);assert.equal(report.completed,true);assert.equal(report.observationComplete,true);
  assert.equal(report.providerRequests,2);assert.equal(report.storageCreateAttempts,6);assert.equal(s3.objects.size,6);
  assert.equal(s3.calls.filter(item=>item.method==='PUT').length,6);
  assert.equal(report.identity.revision,args.source);assert.equal(report.invocation.approvedSourceSha,args.accepted);
  assert.ok(report.observations.every(item=>item.status==='listing_links_observed'&&item.canonicalIdCount===1));
  assert.ok(report.observations.every(item=>item.evidence.pagination.pageCount===null&&item.evidence.pagination.totalCount===null));
  for (const key of ['sourceCompleteness','publicationAuthority','withdrawalAuthority','publicationStarted','runtimeChanged','activated']) assert.equal(report[key],false);
  assert.equal(report.marketStateWrites,0);assert.equal(report.hostRequests,0);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CARD_AND_PRICE|synthetic-private-secret|synthetic-access-key|fixture-owner|catalog\/market-rebuild/);
}));

test('MyAuto refusal is a retained current observation and does not cancel the AutoPapa request',async()=>fixture(async args=>{
  const deps = dependencies(),normal = deps.request;
  deps.request = async(url,options)=>url===GEORGIA_OBSERVATION_SOURCES[0].url
    ? new Response('PRIVATE_REFUSAL',{status:403,headers:{'content-type':'text/html'}}):normal(url,options);
  const report = await runGeorgiaNativeObservation({...args,...deps});
  assert.equal(report.passed,true);assert.equal(report.providerRequests,2);assert.equal(report.observations[0].status,'access_refused');
  assert.equal(report.observations[0].canonicalIdCount,null);assert.equal(report.observations[1].status,'listing_links_observed');
  assert.equal(report.sourceCompleteness,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_REFUSAL/);
}));

test('native source capability retains 301 and 302 while making exactly the original two GET requests',async()=>fixture(async args=>{
  const deps = dependencies(),requested = [];
  deps.request = async(url,options)=>{
    const index = GEORGIA_OBSERVATION_SOURCES.findIndex(source=>source.url===url);assert.ok(index>=0);
    assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');requested.push(url);
    return new Response('PRIVATE_REDIRECT_BODY_'+index,{status:index===0?301:302,
      headers:{'content-type':'text/html',location:'https://unvisited.invalid/PRIVATE_REDIRECT_TARGET'}});
  };
  const report = await runGeorgiaNativeObservation({...args,...deps});
  assert.equal(report.passed,true,report.errorCode);assert.equal(report.providerRequests,2);assert.equal(report.storageCreateAttempts,6);
  assert.deepEqual(requested,GEORGIA_OBSERVATION_SOURCES.map(source=>source.url));
  assert.deepEqual(report.observations.map(item=>item.httpStatus),[301,302]);
  assert.ok(report.observations.every(item=>item.status==='redirect_not_followed'&&item.canonicalIdCount===null&&item.bytes>0&&item.rawSha256));
  assert.equal(report.sourceCompleteness,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_REDIRECT|unvisited\.invalid/);
}));

test('one owner-disabled source is skipped; both disabled sources stop before storage or source access',async()=>fixture(async args=>{
  for (const disabled of [['myauto_georgia_list'],['myauto_georgia_list','autopapa_georgia_open']]) {
    const deps = dependencies();deps.assertEnabled = async id=>{if(disabled.includes(id))throw Error('collection_disabled_by_owner:'+id);};
    const report = await runGeorgiaNativeObservation({...args,...deps});
    if (disabled.length===1) {
      assert.equal(report.passed,true);assert.equal(report.providerRequests,1);assert.equal(report.observations[0].status,'owner_disabled');
      assert.equal(report.observations[0].requestAttempted,false);assert.equal(report.storageCreateAttempts,4);
    } else {assert.equal(report.passed,false);assert.equal(report.providerRequests,0);assert.deepEqual(deps.calls,[]);}
  }
}));

test('unknown owner-control errors are not collection permission or public error text',async()=>fixture(async args=>{
  const deps = dependencies();deps.assertEnabled = async()=>{throw Error('synthetic-private-secret');};
  const report = await runGeorgiaNativeObservation({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_observation_native_owner_unverified');
  assert.equal(report.providerRequests,0);assert.equal(report.storageCreateAttempts,0);assert.deepEqual(deps.calls,[]);
  assert.doesNotMatch(JSON.stringify(report),/synthetic-private-secret/);
}));

test('a rejected private bucket cannot start observation',async()=>fixture(async args=>{
  const deps = dependencies();deps.createStorage = ({identity})=>({root:georgiaObservationRoot(identity),assertPrivateBucket:async()=>{throw Error('parser_source_storage_bucket_acl');}});
  const report = await runGeorgiaNativeObservation({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.phase,'private_storage');assert.equal(report.providerRequests,0);assert.equal(report.storageCreateAttempts,0);
}));

test('native request capability rejects alternate URLs, headers, methods and a repeated source request',async()=>fixture(async args=>{
  const source = GEORGIA_OBSERVATION_SOURCES[0];
  for (const [url,options,reason] of [
    [source.url+'?page=2',{method:'GET',headers:source.headers},'request_scope'],
    [source.url,{method:'POST',headers:source.headers},'request_scope'],
    [source.url,{method:'GET',headers:{...source.headers,cookie:'PRIVATE'}},'request_headers'],
    [source.url,{method:'GET',headers:{...source.headers,authorization:'PRIVATE'}},'request_headers'],
  ]) {
    const deps = dependencies();deps.collect = async({request})=>request(url,options);
    const report = await runGeorgiaNativeObservation({...args,...deps});
    assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_observation_native_'+reason);assert.equal(report.providerRequests,0);
  }
  const deps = dependencies();deps.collect = async({request})=>{
    await request(source.url,{method:'GET',headers:source.headers});return request(source.url,{method:'GET',headers:source.headers});
  };
  const report = await runGeorgiaNativeObservation({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.providerRequests,1);assert.equal(report.errorCode,'georgia_observation_native_request_already_attempted');
}));

test('observation storage cannot write detail pages, page two, other runs or market state',async()=>fixture(async args=>{
  for (const suffix of ['raw/myauto-detail/1.bin','raw/myauto-list/2.bin','raw/autopapa-list/1.json','../accepted.json']) {
    const deps = dependencies();deps.collect = async({storage})=>storage.create(storage.root+suffix,Buffer.from('PRIVATE'),{ifNoneMatch:'*'});
    const report = await runGeorgiaNativeObservation({...args,...deps});
    assert.equal(report.passed,false);assert.equal(report.providerRequests,0);assert.equal(report.storageCreateAttempts,0);
    assert.equal(report.errorCode,'georgia_observation_native_storage_key');
  }
}));

test('foreign job, workflow, repository, non-push event and attempt two fail before capabilities',async()=>fixture(async args=>{
  const deps = dependencies();
  for (const change of [{GITHUB_JOB:'capture'},{GITHUB_WORKFLOW_REF:GEORGIA_OBSERVATION_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_EVENT_NAME:'schedule'},
    {GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'0'}])
    await assert.rejects(runGeorgiaNativeObservation({...args,...deps,environment:{...args.environment,...change}}),/(georgia_observation_native|readonly_invocation)_/);
  assert.deepEqual(deps.calls,[]);
}));

test('a marker with other changed code cannot authorize observation',async()=>fixture(async args=>{
  const deps = dependencies();await assert.rejects(runGeorgiaNativeObservation({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.calls,[]);
},true));

test('tracked source mutation during observation prevents a successful native receipt',async()=>fixture(async args=>{
  const deps = dependencies(),normal = deps.request;let changed = false;
  deps.request = async(...values)=>{
    if(!changed){changed=true;await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed during observation\n');}
    return normal(...values);
  };
  const report = await runGeorgiaNativeObservation({...args,...deps});
  assert.equal(report.passed,false);assert.equal(report.observationComplete,false);assert.equal(report.providerRequests,2);
  assert.match(report.errorCode,/git_unverified/);assert.deepEqual(report.observations,[]);
}));

test('workflows keep the observation marker-only and publish only aggregate report files',async()=>{
  const workflow = await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-source-observation.yml',import.meta.url),'utf8');
  const ci = await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-source-observation-ci.yml',import.meta.url),'utf8');
  assert.ok(workflow.includes('paths: ['+GEORGIA_OBSERVATION_MARKER+']'));
  assert.match(workflow,/github\.run_attempt == '1'/);assert.match(workflow,/persist-credentials: false/);
  assert.match(workflow,/contents: read/);assert.match(workflow,/group: catalog-next-georgia/);
  assert.doesNotMatch(workflow,/workflow_dispatch|schedule:|secrets\.(?:YC_SSH|YANDEX|ADMIN|AJES)/);
  assert.match(workflow,/georgia-source-observation-entry\.mjs --verify/);
  assert.match(workflow,/georgia-source-observation-entry\.mjs --observe/);
  assert.match(workflow,/path: \|\n\s+catalog-next-georgia-source-observation-report\.json\n\s+catalog-next-georgia-source-observation-report\.json\.sha256\n/);
  for (const file of ['catalog-next-georgia-source-observation.test.mjs','catalog-next-georgia-source-observation-entry.test.mjs',
    'catalog-next-parser-source-storage.test.mjs','readonly-marker-invocation.test.mjs']) assert.ok(workflow.includes(file)&&ci.includes(file));
  assert.doesNotMatch(ci,/secrets\.|--observe/);
});
