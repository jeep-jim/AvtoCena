import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {
  EUROPE_ACTIVATION_MARKER,EUROPE_ACTIVATION_OPERATION,EUROPE_ACTIVATION_WORKFLOW,
  EUROPE_CONTROLS_KEY,EUROPE_ACTIVATION_ACTOR,validateEuropeActivationControls,
  prepareEuropeFeedActivation,createEuropeActivationStorage,activatePurchasedEuropeFeed,
  verifyEuropeFeedActivationInvocation,europeFeedActivationMain,
} from '../scripts/catalog-next/europe-feed-activation.mjs';

const at='2026-12-09T12:00:00.000Z',oldAt='2026-12-01T12:00:00.000Z',clock=()=>Date.parse(at);
const bytes=value=>Buffer.from(JSON.stringify(value));
const acl=(owner='fixture-owner')=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant>'+
  '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee>'+
  '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const noPolicy='<Error><Code>NoSuchBucketPolicy</Code></Error>';
const configuration={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const row=enabled=>({enabled,enabledAt:oldAt,disabledAt:null,changedBy:'prior-owner',extra:'preserved-row-field'});
function controls(){
  const markets=Object.fromEntries(['china','japan','korea','uae','europe','georgia'].map(id=>[id,row(id!=='europe')]));
  const sources=Object.fromEntries(['che168_feed','autohome_used_china_open','autohome_new_china_open','encar_direct',
    'kcar_korea_open','dubizzle_uae_open','dubicars_uae_exact','carswitch_uae_open','myauto_georgia_list',
    'autopapa_georgia_open','akebono_green','mobile_de_open','autoscout_europe_open'].map((id,i)=>[id,row(i>2)]));
  sources.encar_feed=row(false);sources.dubicars_feed=row(true);sources.ajes_japan_feed=row(true);
  sources.future_owner_switch=row(false);markets.korea.enabled=false;
  return {version:1,revision:12,updatedAt:oldAt,markets,sources,history:[
    {revision:12,at:oldAt,actor:'prior-owner',scope:'market',id:'korea',enabled:false,extra:'preserved-event-field'}],
    futureMetadata:{keep:['all','unchanged']}};
}
function protectedFields(value){
  const copy=structuredClone(value);delete copy.markets.europe;
  for(const id of ['mobilede_feed','mobile_de_open','autoscout_europe_open'])delete copy.sources[id];
  delete copy.history;delete copy.updatedAt;delete copy.revision;return copy;
}

function transport(options={}){
  const state={data:bytes(options.value??controls()),etag:'"native-before"',puts:[],calls:[],observations:0,bucketAcls:0};
  const expectedPath='/avtocena-staging-8120751/migration-staging/full-20261011/'+EUROPE_CONTROLS_KEY;
  const fetcher=async(input,request)=>{
    const url=new URL(input);state.calls.push({method:request.method,path:url.pathname,query:url.search,headers:request.headers});
    assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(request.redirect,'error');
    assert(request.signal instanceof AbortSignal);assert.match(request.headers.authorization,/^AWS4-HMAC-SHA256 /);
    if(url.pathname==='/avtocena-staging-8120751'){
      assert.equal(request.method,'GET');assert.equal([...url.searchParams].length,1);
      if(url.searchParams.has('acl')){
        state.bucketAcls++;const owner=options.changeOwner&&state.bucketAcls>1?'different-owner':'fixture-owner';
        return new Response(options.publicBucket?acl().replace('FULL_CONTROL','READ'):acl(owner));
      }
      assert(url.searchParams.has('policy'));
      return options.grantingPolicy?new Response(JSON.stringify({Version:'2012-10-17',Statement:{Effect:'Allow'}})):
        new Response(noPolicy,{status:404});
    }
    assert.equal(url.pathname,expectedPath,'every object operation is the one fixed controls key');
    if(request.method==='GET'&&url.searchParams.has('acl'))return new Response(acl(options.foreignObject?'another-owner':'fixture-owner'),{status:options.missing?404:200});
    if(request.method==='GET'){
      assert.equal(url.search,'');state.observations++;
      const data=options.badJson?Buffer.from('secret malformed controls {'):state.data;
      if(options.oversize)return new Response('x'.repeat(1024*1024+1),{headers:{etag:state.etag}});
      return new Response(data,{headers:options.noEtag?{}:{etag:state.etag}});
    }
    assert.equal(request.method,'PUT');assert.equal(url.search,'');
    assert.equal(request.headers['x-amz-acl'],'private');assert.equal(request.headers['content-type'],'application/json');
    assert.equal(request.headers['if-match'],'native-before','strip native REG HTTP ETag quotes');
    state.puts.push(Buffer.from(request.body));assert.equal(state.puts.length,1,'single conditional attempt only');
    if(options.conflict){state.data=bytes({...controls(),concurrentOwnerDecision:true});state.etag='"concurrent"';return new Response('private conflict body',{status:options.conflict});}
    if(options.reject)return new Response('private rejected body',{status:403});
    if(!options.loseWithoutWrite){state.data=Buffer.from(request.body);state.etag='"native-after"';}
    if(options.wrongReadback)state.data=bytes({...JSON.parse(state.data),concurrentOwnerDecision:true});
    if(options.lostAck||options.loseWithoutWrite)throw Error('secret response lost https://private.invalid/token');
    if(options.serverError)return new Response('private server response',{status:503});
    return new Response('',{status:200,headers:{etag:state.etag}});
  };
  return {state,fetcher,storage:createEuropeActivationStorage({environment:configuration,fetcher,clock})};
}

test('exact four switches use UI revisions/events and preserve every unrelated setting',()=>{
  const before=controls(),original=structuredClone(before),{next,changes}=prepareEuropeFeedActivation(before,at);
  assert.equal(changes,4);assert.equal(next.revision,16);assert.equal(next.updatedAt,at);
  assert.deepEqual(before,original);assert.deepEqual(protectedFields(next),protectedFields(before));
  assert.deepEqual(next.history.slice(4),before.history);
  assert.deepEqual(next.history.slice(0,4).map(({revision,scope,id,enabled,actor,at:eventAt})=>({revision,scope,id,enabled,actor,eventAt})),[
    {revision:16,scope:'source',id:'autoscout_europe_open',enabled:false,actor:EUROPE_ACTIVATION_ACTOR,eventAt:at},
    {revision:15,scope:'source',id:'mobile_de_open',enabled:false,actor:EUROPE_ACTIVATION_ACTOR,eventAt:at},
    {revision:14,scope:'source',id:'mobilede_feed',enabled:true,actor:EUROPE_ACTIVATION_ACTOR,eventAt:at},
    {revision:13,scope:'market',id:'europe',enabled:true,actor:EUROPE_ACTIVATION_ACTOR,eventAt:at},
  ]);
  assert.equal(next.sources.mobile_de_open.enabledAt,oldAt);assert.equal(next.sources.mobile_de_open.disabledAt,at);
  assert.equal(next.sources.mobile_de_open.extra,'preserved-row-field');
  assert.equal(next.sources.mobilede_feed.disabledAt,null);assert.equal(next.sources.mobilede_feed.enabledAt,at);
  assert.equal(next.markets.europe.changedBy,EUROPE_ACTIVATION_ACTOR);
});

test('already-correct rows are untouched; missing retired records get only explicit false switches',()=>{
  const value=controls();value.markets.europe.enabled=true;
  delete value.sources.mobile_de_open;delete value.sources.autoscout_europe_open;
  const {next,changes}=prepareEuropeFeedActivation(value,at);assert.equal(changes,3);
  assert.deepEqual(next.markets.europe,value.markets.europe);
  for(const id of ['mobile_de_open','autoscout_europe_open'])assert.deepEqual(next.sources[id],{
    enabled:false,enabledAt:null,disabledAt:at,changedBy:EUROPE_ACTIVATION_ACTOR});
  assert.deepEqual(prepareEuropeFeedActivation(next,'2026-12-10T12:00:00Z'),{next,changes:0});
});

test('history retains the newest 200 including prior events without altering event fields',()=>{
  const value=controls();value.revision=200;value.history=Array.from({length:200},(_,i)=>({revision:200-i,
    at:oldAt,actor:'prior-owner',scope:'market',id:'japan',enabled:i%2===0,extra:i}));
  const {next}=prepareEuropeFeedActivation(value,at);
  assert.equal(next.history.length,200);assert.deepEqual(next.history.slice(4),value.history.slice(0,196));
});

test('invalid or partial documents never manufacture default switches',()=>{
  const broken=[null,{}, {...controls(),version:2},{...controls(),revision:-1},{...controls(),history:{}},
    {...controls(),markets:{}},{...controls(),sources:{}},{...controls(),updatedAt:'not a date'}];
  for(const field of ['enabled','enabledAt','disabledAt','changedBy']){
    const value=controls();value.sources.che168_feed[field]=field==='enabled'?'true':field==='changedBy'?123:'invalid date';broken.push(value);
  }
  const history=controls();history.history[0].revision=99;broken.push(history);
  for(const value of broken)assert.throws(()=>prepareEuropeFeedActivation(value,at),/europe_activation_controls_/);
  assert.throws(()=>prepareEuropeFeedActivation({...controls(),revision:Number.MAX_SAFE_INTEGER},at),/revision_exhausted/);
  assert.throws(()=>prepareEuropeFeedActivation(controls(),'invalid'),/activation_time/);
});

test('private fixed-key CAS writes once, verifies exact bytes, and is idempotent',async()=>{
  const f=transport(),before=JSON.parse(f.state.data);
  const report=await activatePurchasedEuropeFeed({storage:f.storage,clock});
  assert.equal(report.completed,true);assert.equal(report.appliedChanges,4);assert.equal(report.readbackVerified,true);
  assert.equal(report.controlsPutRequests,1);assert.equal(report.providerRequests,0);assert.equal(report.catalogWrites,0);
  assert.equal(report.acknowledgementRecovered,false);assert.equal(f.state.observations,2);
  assert.deepEqual(JSON.parse(f.state.data),prepareEuropeFeedActivation(before,at).next);
  assert.deepEqual(protectedFields(JSON.parse(f.state.data)),protectedFields(before));
  const again=transport({value:JSON.parse(f.state.data)});
  const unchanged=await activatePurchasedEuropeFeed({storage:again.storage,clock});
  assert.equal(unchanged.completed,true);assert.equal(unchanged.alreadyActive,true);assert.equal(unchanged.appliedChanges,0);
  assert.equal(unchanged.controlsPutRequests,0);assert.equal(again.state.puts.length,0);assert.equal(again.state.observations,1);
});

for(const mode of ['lostAck','serverError'])test('an uncertain PUT is accepted only by exact readback: '+mode,async()=>{
  const f=transport({[mode]:true});const report=await activatePurchasedEuropeFeed({storage:f.storage,clock});
  assert.equal(report.completed,true);assert.equal(report.acknowledgementRecovered,true);
  assert.equal(f.state.puts.length,1);assert.equal(f.state.observations,2);
});
for(const options of [{loseWithoutWrite:true},{lostAck:true,wrongReadback:true},{wrongReadback:true}])
  test('uncertain or mismatching readback never retries or overwrites '+JSON.stringify(options),async()=>{
    const f=transport(options);await assert.rejects(activatePurchasedEuropeFeed({storage:f.storage,clock}),/readback_mismatch/);
    assert.equal(f.state.puts.length,1);assert.equal(f.state.observations,2);
  });

for(const conflict of [409,412])test('confirmed conflict preserves concurrent owner settings without retry: '+conflict,async()=>{
  const f=transport({conflict});await assert.rejects(activatePurchasedEuropeFeed({storage:f.storage,clock}),/activation_conflict/);
  assert.equal(f.state.puts.length,1);assert.equal(f.state.observations,1);
  assert.equal(JSON.parse(f.state.data).concurrentOwnerDecision,true);
});

for(const option of ['publicBucket','grantingPolicy','foreignObject','changeOwner','missing','badJson','noEtag','oversize'])
  test('unverified controls/privacy refuse every PUT: '+option,async()=>{
    const f=transport({[option]:true});await assert.rejects(activatePurchasedEuropeFeed({storage:f.storage,clock}),/europe_activation_/);
    assert.equal(f.state.puts.length,0);
  });

test('the transport cannot alter another switch, write unconditionally, or issue a second PUT',async()=>{
  const f=transport();await f.storage.assertPrivateBucket();const before=await f.storage.readControls();
  const intended=prepareEuropeFeedActivation(before.value,at).next,malicious=structuredClone(intended);
  malicious.markets.china.enabled=false;
  await assert.rejects(f.storage.compareAndSetControls(bytes(malicious),before.etag),/write_scope/);
  await assert.rejects(f.storage.compareAndSetControls(bytes(intended),'*'),/write_precondition/);
  assert.equal(f.state.puts.length,0);
  await f.storage.compareAndSetControls(bytes(intended),before.etag);
  await assert.rejects(f.storage.compareAndSetControls(bytes(intended),before.etag),/write_precondition/);
  assert.equal(f.state.puts.length,1);
});

test('mutating a returned snapshot cannot broaden the private CAS baseline',async()=>{
  const f=transport();await f.storage.assertPrivateBucket();const before=await f.storage.readControls();
  before.value.markets.china.enabled=false;before.data.fill(0);
  const altered=prepareEuropeFeedActivation(before.value,at).next;
  await assert.rejects(f.storage.compareAndSetControls(bytes(altered),before.etag),/write_scope/);
  assert.equal(f.state.puts.length,0);
});

test('foreign bucket/prefix/credentials are rejected before any request',()=>{
  for(const [key,value] of Object.entries({...configuration,YC_OBJECT_STORAGE_ACCESS_KEY_ID:'',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:''})){
    let requests=0;const environment={...configuration,[key]:key.includes('ACCESS_KEY')?value:'foreign'};
    assert.throws(()=>createEuropeActivationStorage({environment,fetcher:async()=>{requests++;}}),/europe_activation_storage_/);
    assert.equal(requests,0);
  }
});

async function invocationFixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'europe-activation-invocation-')),root=path.join(directory,'repo');
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
  const git=args=>execFileSync('git',['-c','user.name=Synthetic fixture','-c','user.email=fixture@example.invalid',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git(['init','-q','--initial-branch=main']);await fs.writeFile(path.join(root,'controller.txt'),'reviewed controller');
  const commit=()=>{git(['add','--all']);git(['commit','-qm','synthetic fixture only']);return git(['rev-parse','HEAD']);};
  const approved=commit(),eventPath=path.join(directory,'event.json');
  const environment={...configuration,GITHUB_ACTIONS:'true',GITHUB_WORKFLOW_REF:EUROPE_ACTIVATION_WORKFLOW,GITHUB_JOB:'activate',
    GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:approved,EXPECTED_CONTROLLER_SHA:approved,GITHUB_EVENT_PATH:eventPath};
  async function marker({operation=EUROPE_ACTIVATION_OPERATION,extra=false}={}){
    await fs.writeFile(path.join(root,EUROPE_ACTIVATION_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:approved}));
    if(extra)await fs.appendFile(path.join(root,'controller.txt'),' unreviewed');
    const head=commit();Object.assign(environment,{GITHUB_EVENT_NAME:'push',GITHUB_SHA:head,EXPECTED_CONTROLLER_SHA:''});
    await fs.writeFile(eventPath,JSON.stringify({before:approved,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  }
  return {root,environment,marker};
}

test('manual SHA and marker-only push verify the exact reviewed main activation entry',async t=>{
  const f=await invocationFixture(t);assert.equal(verifyEuropeFeedActivationInvocation(f).sourceSha,f.environment.GITHUB_SHA);
  await f.marker();assert.equal(verifyEuropeFeedActivationInvocation(f).markerPath,EUROPE_ACTIVATION_MARKER);
});
test('wrong job/workflow/repository/ref/attempt/event/SHA cannot reach credentials or the network',async t=>{
  const f=await invocationFixture(t);
  for(const [key,value] of [['GITHUB_ACTIONS','false'],['GITHUB_WORKFLOW_REF',EUROPE_ACTIVATION_WORKFLOW.replace('main','other')],
    ['GITHUB_JOB','cycle'],['GITHUB_REPOSITORY','foreign/repo'],['GITHUB_REF','refs/heads/other'],['GITHUB_RUN_ATTEMPT','2'],
    ['GITHUB_EVENT_NAME','schedule'],['EXPECTED_CONTROLLER_SHA','a'.repeat(40)]]){
    let requests=0;const output=[],result=await europeFeedActivationMain({...f,argv:['--activate'],environment:{...f.environment,[key]:value},
      fetcher:async()=>{requests++;throw Error('secret upstream');},output:value=>output.push(value)});
    assert.equal(result,1);assert.equal(requests,0);assert.equal(output[0].completed,false);assert.equal(output[0].controlsPutRequests,0);
  }
});
for(const options of [{operation:'wrong-operation'},{extra:true}])test('unreviewed marker content cannot authorize activation '+JSON.stringify(options),async t=>{
  const f=await invocationFixture(t);await f.marker(options);assert.throws(()=>verifyEuropeFeedActivationInvocation(f),/readonly_invocation_/);
});
test('precredential verify needs no storage configuration and output never includes controls or secrets',async t=>{
  const f=await invocationFixture(t),environment=Object.fromEntries(Object.entries(f.environment).filter(([key])=>!key.startsWith('YC_')));
  const outputs=[];let requests=0;
  assert.equal(await europeFeedActivationMain({...f,environment,argv:['--verify'],fetcher:async()=>{requests++;},output:value=>outputs.push(value)}),0);
  assert.equal(outputs[0].verified,true);assert.equal(requests,0);
  const mock=transport({lostAck:true});
  assert.equal(await europeFeedActivationMain({...f,argv:['--activate'],fetcher:mock.fetcher,clock,output:value=>outputs.push(value)}),0);
  assert.equal(outputs[1].controlsPutRequests,1);assert.equal(outputs[1].acknowledgementRecovered,true);
  assert.doesNotMatch(JSON.stringify(outputs),/synthetic-secret|synthetic-access|prior-owner|futureMetadata|native-before|markets|sources|history\"|https:\/\//);
});
test('failed activation reports the real one PUT count without raw transport errors',async t=>{
  const f=await invocationFixture(t),mock=transport({loseWithoutWrite:true}),outputs=[];
  assert.equal(await europeFeedActivationMain({...f,argv:['--activate'],fetcher:mock.fetcher,clock,output:value=>outputs.push(value)}),1);
  assert.equal(outputs[0].completed,false);assert.equal(outputs[0].controlsPutRequests,1);assert.equal(outputs[0].appliedChanges,0);
  assert.equal(outputs[0].errorCode,'readback_mismatch');assert.doesNotMatch(JSON.stringify(outputs),/secret|private.invalid|token/);
});

test('dedicated workflow has no recurring trigger, provider/host credentials or unrelated operation',async()=>{
  const source=await fs.readFile(new URL('../.github/workflows/catalog-next-europe-feed-activation.yml',import.meta.url),'utf8');
  assert.match(source,/paths: \[\.github\/market-runs\/catalog-next-europe-feed-activation\.json\]/);
  assert.match(source,/workflow_dispatch:[\s\S]*controller_sha:/);assert.match(source,/environment: regcloud-staging/);
  assert.match(source,/jobs:\n  activate:/);assert.doesNotMatch(source,/\bschedule:|\bworkflow_run:|SSH_|AUTO_API_|actions: write|npm ci|curl /);
  assert.deepEqual([...source.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(match=>match[1]),['REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY']);
  const verify=source.indexOf('europe-feed-activation.mjs --verify'),tests=source.indexOf('tests/catalog-next-europe-feed-activation.test.mjs'),
    credentials=source.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'),activate=source.indexOf('europe-feed-activation.mjs --activate');
  assert(verify>0&&tests>verify&&credentials>tests&&activate>credentials);
});
