import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {
  RUNTIME,RUNTIME_PARENT,RUNTIME_TREE,BRANCH,WORKFLOW,DRIVER,TEST,ORIGIN,CITY,LIMITS,
  canonicalPath,catalogTarget,catalogStage,classifyRequest,createFenceState,handlePausedRequest,
  finishObservedRequest,checkedCatalogResponse,checkedHealth,readHealth,verifyInvocationEnvironment,
  verifyInvocation,verifiedLocalInvocation,installPanelObservation,checkedSettledSnapshot,
  observeSequence,summarizeVisibility,closedWindowEvidence,
  BLOCKED_DIAGNOSTIC_LIMIT,blockedRequestDescriptor,
} from '../scripts/catalog-next/catalog-filter-built-asset-20261203.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const nativeFetch=globalThis.fetch;let accidentalNetworkAttempts=0;
globalThis.fetch=()=>{accidentalNetworkAttempts++;throw Error('offline_test_network_forbidden');};
test.after(()=>{globalThis.fetch=nativeFetch;assert.equal(accidentalNetworkAttempts,0);});
const PRIVATE='PRIVATE_CANARY_DO_NOT_OUTPUT';
const HEAD='a'.repeat(40);
const ENV={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
  GITHUB_SERVER_URL:'https://github.com',GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/'+BRANCH,
  GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_NUMBER:'1',GITHUB_RUN_ID:'47000000001',GITHUB_SHA:HEAD,GITHUB_WORKFLOW_SHA:HEAD,
  GITHUB_WORKFLOW_REF:`jeep-jim/AvtoCena/${WORKFLOW}@refs/heads/${BRANCH}`};
const eventFor=head=>({ref:ENV.GITHUB_REF,before:'0'.repeat(40),after:head,created:true,deleted:false,forced:false,
  repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'},head_commit:{id:head}});
const gitFacts=(overrides={})=>(...args)=>{
  const key=args.join(' ');if(Object.hasOwn(overrides,key))return overrides[key];
  if(key==='rev-parse HEAD')return HEAD;
  if(key===`cat-file commit ${HEAD}`)return `tree ${'b'.repeat(40)}\nparent ${RUNTIME}\nauthor fixture\n\nmessage`;
  if(key===`cat-file commit ${RUNTIME}`)return `tree ${RUNTIME_TREE}\nparent ${RUNTIME_PARENT}\nauthor fixture\n\nmessage`;
  if(key===`rev-parse ${RUNTIME}^{tree}`)return RUNTIME_TREE;
  if(args[0]==='diff'&&args.includes('--name-status'))return [WORKFLOW,DRIVER,TEST].map(name=>'A\t'+name).sort().join('\n');
  if(args[0]==='diff'&&args.includes('--name-only'))return '';
  if(args[0]==='ls-tree')return `100644 blob ${'b'.repeat(40)}\t${args.at(-1)}`;
  throw Error('unexpected_test_git_call');
};
const request=(url,extra={})=>({url,method:'GET',resourceType:'Fetch',headers:{rsc:'1'},...extra});
const jsonResponse=(payload,extra={})=>{
  const bytes=Buffer.from(JSON.stringify(payload));
  return new Response(bytes,{status:200,headers:{'content-type':'application/json','content-length':String(bytes.length)},...extra});
};
const health=()=>jsonResponse({ok:true,releaseSha:RUNTIME,private:PRIVATE});

test('denied diagnostic emits only enum, same-origin, fixed public candidate and path/key-name hashes',()=>{
  const value=blockedRequestDescriptor({url:ORIGIN+'/api/autobot?market='+PRIVATE+'&city='+PRIVATE,
    method:'GET',resourceType:'Fetch'});
  assert.equal(value.method,'GET');assert.equal(value.resourceType,'Fetch');assert.equal(value.sameOrigin,true);
  assert.equal(value.knownPublicPathname,'/api/autobot');assert.equal(value.pathnameUtf8Bytes,12);
  assert.equal(value.pathnameSha256,createHash('sha256').update('/api/autobot').digest('hex'));
  assert.deepEqual(value.queryKeyNames,['city','market']);assert.equal(value.queryParameterCount,2);
  assert.equal(value.queryKeyNamesSha256,createHash('sha256').update('6:market\n4:city\n').digest('hex'));
  assert.equal(JSON.stringify(value).includes(PRIVATE),false);
  assert.deepEqual(classifyRequest(request(ORIGIN+'/api/autobot?unexpected=1',{headers:{}})),{scope:'unrelated',allow:false,fatal:true});
  assert.deepEqual(classifyRequest(request(ORIGIN+'/api/autobot',{method:'POST',headers:{}})),{scope:'write',allow:false,fatal:true});
});

test('unknown key names, private paths, authorities, credentials, values and non-enum strings never escape',()=>{
  const secret='PRIVATE_KEY_VALUE_IP_203.0.113.91';
  for(const url of [ORIGIN+'/private/'+secret+'?'+secret+'='+PRIVATE+'&market='+PRIVATE,
    'https://'+secret+':'+PRIVATE+'@private.invalid/'+secret+'?token='+PRIVATE,
    ORIGIN+'/api/autobot?token='+PRIVATE,ORIGIN+'/manifest.json?'+secret+'='+PRIVATE,
    'https://'+secret+':'+PRIVATE+'@avtocena.com/api/autobot?city='+PRIVATE]){
    const value=blockedRequestDescriptor({url,method:secret,resourceType:PRIVATE});
    const raw=JSON.stringify(value);assert.equal(raw.includes(secret),false);assert.equal(raw.includes(PRIVATE),false);
    assert.equal(raw.includes('private.invalid'),false);assert.equal(raw.includes('token'),false);
    assert.equal(value.method,'OTHER');assert.equal(value.resourceType,'Unknown');
    if(url.includes('token=')||url.includes('?'+secret+'='))assert.equal(value.queryKeyNames,null);
    assert.match(value.pathnameSha256,/^[a-f0-9]{64}$/);assert.match(value.queryKeyNamesSha256,/^[a-f0-9]{64}$/);
    if(url.includes('@'))assert.equal(value.knownPublicPathname,null);
  }
  const invalid=blockedRequestDescriptor({url:PRIVATE,method:'GET',resourceType:'Fetch'});
  assert.equal(invalid.urlParseable,false);assert.equal(invalid.sameOrigin,null);assert.equal(invalid.pathnameSha256,null);
  assert.equal(JSON.stringify(invalid).includes(PRIVATE),false);
});

test('diagnostic bounded first-blocked samples retain the first later fatal request without admitting it',async()=>{
  const state=createFenceState(),commands=[];assert.equal(BLOCKED_DIAGNOSTIC_LIMIT,8);
  const send=async(...args)=>commands.push(args);
  for(let i=0;i<12;i++)await handlePausedRequest({requestId:'private-'+i,resourceType:'Image',
    request:{url:ORIGIN+'/private-photo/'+PRIVATE+i+'?token='+PRIVATE,method:'GET',headers:{}}},state,send);
  assert.equal(state.blockedRequestSamples.length,8);assert.equal(state.blockedRequestSamplesTruncated,true);
  assert.equal(state.failure,null);assert.equal(state.firstFailureRequest,null);
  await handlePausedRequest({requestId:PRIVATE,resourceType:'Fetch',request:{url:ORIGIN+'/api/autobot?unexpected=1',method:'GET',headers:{}}},state,send);
  assert.equal(state.failure,'filter_live_blocked_unrelated');assert.equal(state.sent,0);
  assert.equal(state.firstFailureRequest.knownPublicPathname,'/api/autobot');assert.equal(state.firstFailureRequest.requestOrdinal,13);
  assert.equal(state.firstFailureRequest.classifierFatal,true);assert.equal(state.firstFailureRequest.alreadyFailed,false);
  const first=structuredClone(state.firstFailureRequest);
  await handlePausedRequest({requestId:'later',resourceType:'Script',request:{url:ORIGIN+'/_next/static/a.js',method:'GET',headers:{}}},state,send);
  assert.deepEqual(state.firstFailureRequest,first);assert.equal(state.blockedRequestSamples.length,8);
  assert.equal(state.blocked.static,1);assert.ok(commands.every(([name])=>name==='Fetch.failRequest'));
  assert.equal(JSON.stringify({samples:state.blockedRequestSamples,first:state.firstFailureRequest}).includes(PRIVATE),false);
});

test('only denied auxiliary and exact built-asset classifier deltas; health, journey and visibility remain source-pinned',()=>{
  const source=fs.readFileSync(path.join(ROOT,DRIVER),'utf8');
  const auxiliary=`    // Source-confirmed optional mount reads: deny, do not substitute or send.
    // The saved-preview route bounds its decoded ids value at 6000 characters.
    if((url.pathname==='/api/catalog/rates'||url.pathname==='/api/autobot')&&!url.search
      ||url.pathname==='/api/catalog/saved-previews'&&keys(q,['ids'])&&q.has('ids')
        &&q.get('ids').length>0&&q.get('ids').length<=6000)
      return {scope:'auxiliary',allow:false,fatal:false};
`;
  assert.equal(source.split(auxiliary).length,2);
  const classifier=source.slice(source.indexOf('export function classifyRequest'),source.indexOf('export function createFenceState'));
  assert.equal(classifier.split('/model-directory.ee5c872e91274308.json').length,2);
  const originalClassifier=classifier.replace(auxiliary,'').replace('/model-directory.ee5c872e91274308.json','/model-directory.5cb0bd0b5c60ebbd.json');
  assert.equal(createHash('sha256').update(originalClassifier).digest('hex'),'e92beaff2106ab864990fff217ed13cf444b110b0f469b23f60ca70efe746228');
  const pins=[
    ['export function checkedHealth','export function verifyInvocationEnvironment','387a54dcdeb563ec183cd9a2a1dffe1f8ef0f19cb66ba970d7d78b0eee7f3297'],
    ['async function observeCase','export const RUNTIME_SOURCE_PATHS','64726c0f250f944fb7b7140fe791d6695c3f621383f038d7a3493d1be4ba5e4d'],
    ['export function installPanelObservation','export async function domSnapshot','05f9baf8f3102084a0b289b92144fab206a24df041d373015ac053fabb7bead6'],
    ['export function checkedSettledSnapshot','async function observeCase','926a3eabf006e83e82217e8494375e0367368153c3a72136c689bfc897ea7d0b'],
    ['export function summarizeVisibility','async function checkedTooling','735a5d1c11f7bc9e1e025becaa3b861bb190a3e4c4f8b8a31cfedaacd68af747'],
  ];
  for(const [start,end,expected] of pins){
    const bytes=source.slice(source.indexOf(start),source.indexOf(end));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,start);
  }
  const handler=source.slice(source.indexOf('export async function handlePausedRequest'),source.indexOf('export function finishObservedRequest'));
  const added='    recordBlockedRequest(event,state,verdict,scope,ceiling);\n';assert.equal(handler.split(added).length,2);
  assert.equal(createHash('sha256').update(handler.replace(added,'')).digest('hex'),
    '4a031593fb23fa539ee3ec1025a680cb84deea4688ad40b4c0dbfc1a23d33b68');
  assert.deepEqual(LIMITS,{healthBytes:65536,healthMs:30000,totalMs:300000,caseMs:120000,actionMs:30000,
    requests:200,observedRequests:512,catalogRequests:12,apiRequests:12,staticRequests:160,decodedBytes:33554432,reportBytes:65536});
});

test('only three declared China selections and their canonical/query forms are admitted',()=>{
  for(const stage of [0,1,2]){
    assert.equal(catalogStage(catalogTarget(stage),stage),stage);
    const query=new URLSearchParams({market:'china',city:CITY,...(stage>=1?{make:'BMW'}:{}),...(stage===2?{model:'X3'}:{})});
    assert.equal(catalogStage(ORIGIN+'/cars?'+query,stage),stage);
    assert.equal(classifyRequest(request(catalogTarget(stage)),stage).allow,true);
    assert.equal(classifyRequest(request(catalogTarget(stage),{resourceType:'Document',headers:{}}),stage).allow,true);
  }
  assert.equal(catalogStage(catalogTarget(2),1),null);
  assert.throws(()=>canonicalPath(3),/filter_live_stage/);
  for(const url of [ORIGIN+'/cars?market=japan&city='+encodeURIComponent(CITY),ORIGIN+'/cars/china',
    catalogTarget(1)+'&make=Audi',catalogTarget(1)+'&city='+encodeURIComponent(CITY),
    catalogTarget(1)+'&page=2',catalogTarget(1)+'&source=ajes',catalogTarget(1)+'&model=X5',
    ORIGIN+'/cars/china/BMW%2fX3?city='+encodeURIComponent(CITY),
    'https://private.invalid/cars/china?city='+encodeURIComponent(CITY),catalogTarget(1)+'#private']){
    assert.equal(catalogStage(url),null,'unplanned selection must not be admitted');
  }
});

test('optional mount GETs remain blocked while the next genuine catalog request can proceed',async()=>{
  const paths=['/api/catalog/rates','/api/autobot',
    '/api/catalog/saved-previews?ids='+encodeURIComponent(PRIVATE+',che168_123'),
    '/api/catalog/saved-previews?ids='+'a'.repeat(6000)];
  for(const pathname of paths)for(const resourceType of ['Fetch','XHR']){
    const item=request(ORIGIN+pathname,{resourceType,headers:{}});
    assert.deepEqual(classifyRequest(item),{scope:'auxiliary',allow:false,fatal:false});
    const state=createFenceState(),commands=[];state.maxStage=1;
    const send=async(...args)=>commands.push(args);
    assert.equal(await handlePausedRequest({requestId:'optional',resourceType,request:item},state,send),false);
    assert.equal(state.failure,null);assert.equal(state.sent,0);assert.equal(state.blocked.auxiliary,1);
    assert.equal(state.pendingDataRequests,0);assert.equal(state.firstFailureRequest,null);
    assert.equal(state.blockedRequestSamples[0].classifierAllows,false);
    assert.equal(state.blockedRequestSamples[0].classifierFatal,false);
    assert.equal(JSON.stringify(state).includes(PRIVATE),false);
    assert.equal(await handlePausedRequest({requestId:'chosen',resourceType:'Fetch',request:request(catalogTarget(1))},state,send),true);
    assert.equal(state.sent,1);assert.equal(state.failure,null);
    assert.deepEqual(commands,[['Fetch.failRequest',{requestId:'optional',errorReason:'BlockedByClient'}],
      ['Fetch.continueRequest',{requestId:'chosen'}]]);
  }
});

test('auxiliary exceptions do not widen methods, authorization, origin, path, query or source scope',()=>{
  const paths=['/api/catalog/rates','/api/autobot','/api/catalog/saved-previews?ids=che168_123'];
  for(const pathname of paths){
    for(const method of ['POST','PUT','PATCH','DELETE','OPTIONS'])
      assert.deepEqual(classifyRequest(request(ORIGIN+pathname,{method,headers:{}})),{scope:'write',allow:false,fatal:true});
    for(const headers of [{Authorization:PRIVATE},{authorization:''},{'Proxy-Authorization':PRIVATE}])
      assert.deepEqual(classifyRequest(request(ORIGIN+pathname,{headers})),{scope:'auth',allow:false,fatal:true});
    for(const resourceType of ['Document','Script','Stylesheet','Image','Other']){
      const verdict=classifyRequest(request(ORIGIN+pathname,{resourceType,headers:{}}));
      assert.equal(verdict.allow,false);assert.notEqual(verdict.scope,'auxiliary');
      assert.equal(verdict.fatal,resourceType!=='Image');
    }
    assert.deepEqual(classifyRequest(request(ORIGIN+pathname,{method:'HEAD',headers:{}})),{scope:'unrelated',allow:false,fatal:true});
    assert.deepEqual(classifyRequest(request('https://private.invalid'+pathname,{headers:{}})),{scope:'external',allow:false,fatal:true});
    assert.deepEqual(classifyRequest(request('https://user:secret@avtocena.com'+pathname,{headers:{}})),{scope:'invalid',allow:false,fatal:true});
  }
  for(const pathname of ['/api/catalog/rates?ids=x','/api/catalog/rates?_rsc=x','/api/autobot?mode=status',
    '/api/catalog/rates/','/api/autobot/','/api/catalog/saved-previews','/api/catalog/saved-previews?ids=',
    '/api/catalog/saved-previews?ids=a&ids=b','/api/catalog/saved-previews?ids=a&other=b',
    '/api/catalog/saved-previews?ids='+'a'.repeat(6001),'/api/catalog/unknown'])
    assert.deepEqual(classifyRequest(request(ORIGIN+pathname,{headers:{}})),{scope:'unrelated',allow:false,fatal:true});
  for(const pathname of ['/api/catalog/source-rates','/api/catalog/source-models?market=china','/api/catalog/source-saved-previews?ids=x'])
    assert.deepEqual(classifyRequest(request(ORIGIN+pathname,{headers:{}})),{scope:'source',allow:false,fatal:true});
  assert.deepEqual(classifyRequest(request(ORIGIN+'/api/admin/rates',{headers:{}})),{scope:'private',allow:false,fatal:true});
});

test('blocked auxiliary GETs preserve request ceilings and separately retain the first later fatal request',async()=>{
  const event={requestId:'optional',resourceType:'XHR',request:request(ORIGIN+'/api/catalog/rates',{resourceType:'XHR',headers:{}})};
  for(const field of ['observed','sent']){
    const state=createFenceState(),commands=[];state[field]=field==='observed'?LIMITS.observedRequests:LIMITS.requests;
    assert.equal(await handlePausedRequest(event,state,async(...args)=>commands.push(args)),false);
    assert.equal(state.failure,'filter_live_request_budget');assert.equal(state.blocked.budget,1);
    assert.equal(state.firstFailureRequest.budgetBlocked,true);
    assert.deepEqual(commands,[['Fetch.failRequest',{requestId:'optional',errorReason:'BlockedByClient'}]]);
  }
  const state=createFenceState(),commands=[],send=async(...args)=>commands.push(args);
  for(let i=0;i<9;i++)await handlePausedRequest(event,state,send);
  assert.equal(state.failure,null);assert.equal(state.blockedRequestSamples.length,8);
  assert.equal(state.blockedRequestSamplesTruncated,true);assert.equal(state.firstFailureRequest,null);
  await handlePausedRequest({...event,request:request(ORIGIN+'/api/autobot',{method:'POST',headers:{}})},state,send);
  assert.equal(state.sent,0);assert.equal(state.failure,'filter_live_blocked_write');
  assert.equal(state.firstFailureRequest.requestOrdinal,10);assert.equal(state.firstFailureRequest.classifierFatal,true);
  assert.ok(commands.every(([method])=>method==='Fetch.failRequest'));
});

test('write, authorization, source, private and unrelated requests are blocked before any continuation',async()=>{
  const unsafe=[
    request(catalogTarget(0),{method:'POST'}),request(catalogTarget(0),{method:'PUT'}),
    request(catalogTarget(0),{headers:{Authorization:PRIVATE,rsc:'1'}}),
    request(ORIGIN+'/api/catalog/source-models?market=japan&make=Honda'),
    request(ORIGIN+'/api/catalog/source-cars?market=china'),request(ORIGIN+'/api/orders'),
    request(ORIGIN+'/api/admin/settings'),request(ORIGIN+'/cars/japan?city='+encodeURIComponent(CITY)),
    request(ORIGIN+'/api/catalog/search?market=china&page=2'),
    request('https://supplier.invalid/private'),request(ORIGIN+'/api/catalog/models?market=korea&scope=inventory&make=BMW'),
  ];
  for(const item of unsafe){
    const state=createFenceState(),commands=[];
    const allowed=await handlePausedRequest({requestId:'one',resourceType:item.resourceType,request:item},state,async(...args)=>commands.push(args));
    assert.equal(allowed,false);assert.equal(state.sent,0);assert.ok(state.failure);
    assert.deepEqual(commands,[['Fetch.failRequest',{requestId:'one',errorReason:'BlockedByClient'}]]);
    assert.equal(JSON.stringify(state).includes(PRIVATE),false);
  }
});

test('ordinary China metadata/static assets are allowed; auth, photo and speculative reads are denied without substitution',()=>{
  const allowed=[
    request(ORIGIN+'/api/catalog/brand-counts?market=china',{headers:{}}),
    request(ORIGIN+'/api/catalog/models?scope=inventory&make=BMW&market=china',{headers:{}}),
    request(ORIGIN+'/model-directory.ee5c872e91274308.json',{headers:{}}),
    request(ORIGIN+'/_next/static/chunks/app/(public)/cars/%5Bmarket%5D/page-hash.js',{resourceType:'Script',headers:{}}),
    request(ORIGIN+'/favicon-round-v3.ico',{resourceType:'Other',headers:{}}),
    request(ORIGIN+'/manifest.json',{resourceType:'Manifest',headers:{}}),
    request(ORIGIN+'/apple-touch-icon-light.png?v=transparent-2',{resourceType:'Image',headers:{}}),
  ];
  for(const item of allowed)assert.equal(classifyRequest(item,1).allow,true);
  for(const item of [request(ORIGIN+'/api/auth/me',{headers:{}}),request(ORIGIN+'/api/account/auth',{headers:{}}),
    request(ORIGIN+'/_next/image?url='+encodeURIComponent('https://private.invalid/'+PRIVATE),{resourceType:'Image',headers:{}}),
    request(ORIGIN+'/cars',{headers:{rsc:'1','next-router-prefetch':'1'}})]){
    const verdict=classifyRequest(item,1);assert.equal(verdict.allow,false);assert.equal(verdict.fatal,false);
  }
  assert.equal(classifyRequest(request(ORIGIN+'/_next/static/%2e%2e/api/private.js',{resourceType:'Script'})).allow,false);
});

test('only the exact accepted build model asset can continue; old, arbitrary and altered requests remain blocked',async()=>{
  const asset='/model-directory.ee5c872e91274308.json';
  assert.equal(Buffer.byteLength(asset),38);
  assert.equal(createHash('sha256').update(asset).digest('hex'),'9a1094b29d05651b87cf9f0e6b681cbe445b6f0a413d6d38b10d61799f0d1ac3');
  assert.equal(blockedRequestDescriptor({url:ORIGIN+asset,method:'GET',resourceType:'XHR'}).knownPublicPathname,asset);
  for(const resourceType of ['Fetch','XHR']){
    const item=request(ORIGIN+asset,{resourceType,headers:{}}),state=createFenceState(),commands=[];
    assert.deepEqual(classifyRequest(item),{scope:'static',allow:true,kind:'model-directory'});
    assert.equal(await handlePausedRequest({requestId:'asset',resourceType,request:item},state,async(...args)=>commands.push(args)),true);
    assert.equal(state.sentByScope.static,1);assert.equal(state.sentByScope.api,0);assert.equal(state.failure,null);
    assert.deepEqual(commands,[['Fetch.continueRequest',{requestId:'asset'}]]);
    for(const pathname of ['/model-directory.5cb0bd0b5c60ebbd.json','/model-directory.0000000000000000.json',
      '/model-directory.json',asset+'?v=1',asset+'?_rsc=1',asset+'/']){
      const rejected=createFenceState(),sent=[];
      const denied=request(ORIGIN+pathname,{resourceType,headers:{}});
      assert.deepEqual(classifyRequest(denied),{scope:'unrelated',allow:false,fatal:true});
      assert.equal(await handlePausedRequest({requestId:'unexpected',resourceType,request:denied},rejected,async(...args)=>sent.push(args)),false);
      assert.equal(rejected.sent,0);assert.equal(rejected.failure,'filter_live_blocked_unrelated');
      assert.deepEqual(sent,[['Fetch.failRequest',{requestId:'unexpected',errorReason:'BlockedByClient'}]]);
    }
  }
  assert.equal(blockedRequestDescriptor({url:ORIGIN+'/model-directory.5cb0bd0b5c60ebbd.json',method:'GET',resourceType:'Fetch'}).knownPublicPathname,null);
  assert.deepEqual(classifyRequest(request(ORIGIN+asset,{method:'HEAD',headers:{}})),{scope:'unrelated',allow:false,fatal:true});
  assert.deepEqual(classifyRequest(request(ORIGIN+asset,{method:'POST',headers:{}})),{scope:'write',allow:false,fatal:true});
  assert.deepEqual(classifyRequest(request(ORIGIN+asset,{headers:{Authorization:PRIVATE}})),{scope:'auth',allow:false,fatal:true});
  assert.deepEqual(classifyRequest(request(ORIGIN+asset,{resourceType:'Document',headers:{}})),{scope:'unrelated',allow:false,fatal:true});
});

test('canonical redirects preserve the exact selection and real RSC MIME/status are required',()=>{
  const query=ORIGIN+'/cars?'+new URLSearchParams({market:'china',make:'BMW',city:CITY,_rsc:'abc123'});
  const redirect=checkedCatalogResponse({url:query,status:308,contentType:'',location:catalogTarget(1),rsc:true,document:false,maxStage:1});
  assert.equal(redirect.kind,'canonical_redirect');assert.equal(redirect.stage,1);
  assert.equal(checkedCatalogResponse({url:catalogTarget(1),status:200,contentType:'text/x-component; charset=utf-8',rsc:true,document:false,maxStage:1}).kind,'rsc');
  for(const extra of [{status:500},{contentType:'text/html'},{rsc:false},{status:308,location:catalogTarget(2)},
    {status:308,location:'https://private.invalid/'+PRIVATE},{status:302,location:'/api/catalog/source-models'}]){
    assert.throws(()=>checkedCatalogResponse({url:catalogTarget(1),status:200,contentType:'text/x-component',rsc:true,document:false,maxStage:2,...extra}),/^Error: filter_live_/);
  }
});

test('request ceilings fail closed and admitted RSC completion is distinguished from other responses',async()=>{
  const state=createFenceState(),commands=[];state.maxStage=1;
  const event={requestId:'one',networkId:'network-one',resourceType:'Fetch',request:request(catalogTarget(1))};
  assert.equal(await handlePausedRequest(event,state,async(...args)=>commands.push(args)),true);
  assert.deepEqual(commands,[['Fetch.continueRequest',{requestId:'one'}]]);
  assert.equal(state.pendingRscRequests,1);assert.equal(JSON.stringify(state).includes('network-one'),false);
  finishObservedRequest(state,'network-one');assert.equal(state.completedRscResponses,1);assert.equal(state.pendingRscRequests,0);
  finishObservedRequest(state,'network-one');assert.equal(state.completedRscResponses,1);
  for(const field of ['total','catalog','api','static','observed']){
    const blocked=createFenceState();blocked.maxStage=1;
    let item=event;
    if(field==='total')blocked.sent=LIMITS.requests;
    if(field==='observed')blocked.observed=LIMITS.observedRequests;
    if(field==='catalog')blocked.sentByScope.catalog=LIMITS.catalogRequests;
    if(field==='api'){blocked.sentByScope.api=LIMITS.apiRequests;item={...event,request:request(ORIGIN+'/api/catalog/brand-counts?market=china',{headers:{}})};}
    if(field==='static'){blocked.sentByScope.static=LIMITS.staticRequests;item={...event,resourceType:'Script',request:request(ORIGIN+'/_next/static/a.js',{resourceType:'Script',headers:{}})};}
    const sent=[];assert.equal(await handlePausedRequest(item,blocked,async(...args)=>sent.push(args)),false);
    assert.equal(sent[0][0],'Fetch.failRequest');assert.equal(blocked.failure,'filter_live_request_budget');
  }
});

test('invocation is one new branch push on exact child7362 with the original sole parent/tree',()=>{
  assert.equal(verifyInvocation(ENV,gitFacts(),eventFor(HEAD),['--verify']).runtimeSha,RUNTIME);
  const cases=[
    {env:{GITHUB_REF:'refs/heads/main'}},{env:{GITHUB_RUN_ATTEMPT:'2'}},{env:{GITHUB_RUN_NUMBER:'2'}},
    {env:{GITHUB_EVENT_NAME:'workflow_dispatch'}},{env:{GITHUB_WORKFLOW_SHA:RUNTIME}},
    {env:{GITHUB_REPOSITORY_ID:'1'}},{env:{GITHUB_SERVER_URL:'https://private.invalid'}},
    {env:{NODE_OPTIONS:PRIVATE}},{env:{HTTPS_PROXY:PRIVATE}},{env:{LIVE_ORIGIN:'https://private.invalid'}},
    {env:{GIT_DIR:PRIVATE}},{args:['--run','--retry']},{args:[]},
    {git:{[`cat-file commit ${HEAD}`]:`tree ${'b'.repeat(40)}\nparent ${RUNTIME}\nparent ${RUNTIME_PARENT}\n\nmerge`}},
    {git:{[`cat-file commit ${RUNTIME}`]:`tree ${RUNTIME_TREE}\nparent ${RUNTIME_PARENT}\nparent ${HEAD}\n\nmerge`}},
    {git:{[`rev-parse ${RUNTIME}^{tree}`]:'b'.repeat(40)}},
    {git:{'diff --no-ext-diff --no-textconv --name-only HEAD --':'apps/web/components/catalog/CatalogFilters.tsx'}},
    {git:{[`diff --no-ext-diff --no-textconv --no-renames --name-status ${RUNTIME} HEAD --`]:[WORKFLOW,DRIVER,TEST].map(name=>'A\t'+name).join('\n')+'\nM\tapps/web/app/layout.tsx'}},
    {git:{[`ls-tree HEAD -- ${WORKFLOW}`]:`120000 blob ${'b'.repeat(40)}\t${WORKFLOW}`}},
    {event:{created:false}},{event:{before:RUNTIME}},{event:{forced:true}},{event:{deleted:true}},{event:{after:RUNTIME}},
  ];
  for(const row of cases)assert.throws(()=>verifyInvocation({...ENV,...row.env},gitFacts(row.git),{...eventFor(HEAD),...row.event},row.args||['--run']),/^Error: filter_live_/);
  let reads=0;assert.throws(()=>verifyInvocation({...ENV,HTTPS_PROXY:PRIVATE},()=>{reads++;return '';},null,['--run']),/unsafe_environment/);assert.equal(reads,0);
});

test('actual local Git proof accepts only the three added regular files and rejects tracked mutation',async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'filter-live-proof-'));
  const git=(args,input)=>execFileSync('git',['--no-optional-locks',...args],{cwd:root,input,encoding:'utf8',stdio:['pipe','pipe','pipe'],
    env:{...process.env,GIT_AUTHOR_NAME:'Offline fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_COMMITTER_NAME:'Offline fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'}}).trim();
  try{
    git(['init','--quiet']);
    const common=execFileSync('git',['rev-parse','--path-format=absolute','--git-common-dir'],{cwd:ROOT,encoding:'utf8'}).trim();
    fs.writeFileSync(path.join(root,'.git/objects/info/alternates'),path.join(common,'objects')+'\n');
    git(['read-tree',RUNTIME]);
    for(const name of [WORKFLOW,DRIVER,TEST]){
      const blob=git(['hash-object','-w','--stdin'],fs.readFileSync(path.join(ROOT,name)));
      git(['update-index','--add','--cacheinfo',`100644,${blob},${name}`]);
    }
    // A local sparse object store can omit unrelated, unchanged parent blobs.
    // Reuse their immutable tree references; the three newly hashed blobs and
    // every production invocation/source check below remain fully checked.
    const tree=git(['write-tree','--missing-ok']),head=git(['commit-tree',tree,'-p',RUNTIME],'offline fixture only\n');
    git(['update-ref','HEAD',head]);git(['config','core.sparseCheckout','true']);
    fs.writeFileSync(path.join(root,'.git/info/sparse-checkout'),[WORKFLOW,DRIVER,TEST].map(name=>'/'+name).join('\n')+'\n');
    git(['read-tree','--reset','-u','HEAD']);
    const eventPath=path.join(root,'event.json');fs.writeFileSync(eventPath,JSON.stringify(eventFor(head)));
    const env={...ENV,GITHUB_SHA:head,GITHUB_WORKFLOW_SHA:head,GITHUB_WORKSPACE:root,GITHUB_EVENT_PATH:eventPath};
    assert.equal((await verifiedLocalInvocation({root,env,args:['--verify']})).controllerSha,head);
    fs.appendFileSync(path.join(root,DRIVER),'\n// mutation\n');
    await assert.rejects(verifiedLocalInvocation({root,env,args:['--verify']}),/filter_live_dirty_source/);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('exact health has a fixed anonymous GET, bounded JSON and no arbitrary payload in the receipt',async()=>{
  const calls=[];
  const result=await readHealth('before-390',{fetcher:async(url,options)=>{calls.push({url,options});return health();}});
  assert.equal(calls.length,1);assert.equal(calls[0].url,ORIGIN+'/api/health');
  assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.redirect,'error');assert.equal(calls[0].options.credentials,'omit');
  assert.equal(calls[0].options.cache,'no-store');assert.equal(result.releaseSha,RUNTIME);
  assert.equal(JSON.stringify(result).includes(PRIVATE),false);assert.match(result.bodySha256,/^[a-f0-9]{64}$/);
  assert.throws(()=>checkedHealth({ok:true,releaseSha:'526932038401abbc502b7fb6312cc49cfcf87d62'},200),/health_runtime/);
});

test('wrong runtime before the first case prevents browser launch and every catalog visit',async()=>{
  const report={health:[],cases:[]};let requests=0,launches=0,cases=0;
  await assert.rejects(observeSequence({report,output:'unused',signal:new AbortController().signal,
    fetcher:async()=>{requests++;return jsonResponse({ok:true,releaseSha:RUNTIME_PARENT});},
    launchBrowser:async()=>{launches++;return {close:async()=>{}};},observer:async()=>{cases++;return {passed:true};}}),/health_runtime/);
  assert.equal(requests,1);assert.equal(launches,0);assert.equal(cases,0);assert.equal(report.cases.length,0);
});

test('normal sequence is exactly two widths with exact health before and after each, without a retry',async()=>{
  const report={health:[],cases:[]},widths=[];let requests=0,launches=0,closes=0;
  await observeSequence({report,output:'unused',signal:new AbortController().signal,
    fetcher:async()=>{requests++;return health();},launchBrowser:async()=>{launches++;return {close:async()=>{closes++;}};},
    observer:async(_browser,width,_output,receipt)=>{widths.push(width);const item={width,passed:true};receipt.cases.push(item);return item;}});
  assert.deepEqual(widths,[390,1440]);assert.equal(requests,4);assert.equal(launches,1);assert.equal(closes,1);
  assert.deepEqual(report.health.map(row=>row.phase),['before-390','after-390','before-1440','after-1440']);
});

test('runtime drift after mobile is preserved as failure and prevents the desktop case',async()=>{
  const report={health:[],cases:[]};let requests=0,cases=0;
  await assert.rejects(observeSequence({report,output:'unused',signal:new AbortController().signal,
    fetcher:async()=>{requests++;return requests===2?jsonResponse({ok:true,releaseSha:RUNTIME_PARENT}):health();},
    launchBrowser:async()=>({close:async()=>{}}),observer:async()=>{cases++;return {passed:true};}}),/health_runtime/);
  assert.equal(requests,2);assert.equal(cases,1);
});

test('global abort bounds even a stalled pre-catalog health read and never launches Chrome',async()=>{
  const controller=new AbortController(),report={health:[],cases:[]};let requests=0,launches=0;
  await assert.rejects(observeSequence({report,output:'unused',signal:controller.signal,
    fetcher:()=>{requests++;queueMicrotask(()=>controller.abort());return new Promise(()=>{});},
    launchBrowser:async()=>{launches++;return {close:async()=>{}};}}),/^Error: filter_live_/);
  assert.equal(requests,1);assert.equal(launches,0);
});

test('health rejects redirect, oversized declaration, oversized stream, wrong MIME and malformed JSON',async()=>{
  let reads=0,cancelled=0;
  const cases=[
    {status:302,redirected:false,headers:new Headers(),body:{cancel(){cancelled++;}}},
    {status:200,headers:new Headers({'content-type':'application/json','content-length':String(LIMITS.healthBytes+1)}),body:{cancel(){cancelled++;},getReader(){reads++;throw Error(PRIVATE);}}},
    {status:200,headers:new Headers({'content-type':'application/json'}),body:{cancel(){},getReader(){return {async read(){return {done:false,value:new Uint8Array(LIMITS.healthBytes+1)};},cancel(){cancelled++;},releaseLock(){}};}}},
    jsonResponse({ok:true,releaseSha:RUNTIME},{headers:{'content-type':'text/html'}}),
    new Response('{',{status:200,headers:{'content-type':'application/json'}}),
  ];
  for(const value of cases)await assert.rejects(readHealth('before-390',{fetcher:async()=>value}));
  assert.equal(reads,0);assert.ok(cancelled>=3);
});

const settled=mobile=>({documentToken:'doc',stage:2,formVisible:true,busy:false,market:'china',make:'BMW',model:'X3',cityMatches:true,
  headingMatches:true,cards:24,loadedCount:24,cardTitlesMatch:true,cardLinksPresent:true,cardOrderSha256:'a'.repeat(64),retained:false,unavailable:false,
  mobilePanelCount:mobile?1:0,bodyFixed:mobile,sidebarVisible:!mobile});
const completeClosed=()=>['button','back'].map(label=>({label,truncated:false,observationComplete:true}));
test('settled proof rejects a missing panel, stale query, retained cards, changed document and unavailable data',()=>{
  for(const mobile of [true,false]){
    const result=checkedSettledSnapshot(settled(mobile),{mobile,stage:2,documentToken:'doc'});
    assert.equal(result.sameDocument,true);assert.equal(result.documentToken,undefined);
    for(const change of [{formVisible:false},{make:''},{model:''},{cityMatches:false},{headingMatches:false},{cards:0},
      {loadedCount:23},{cardTitlesMatch:false},{cardLinksPresent:false},{retained:true},{unavailable:true},{documentToken:'other'},
      mobile?{mobilePanelCount:0}:{sidebarVisible:false},mobile?{bodyFixed:false}:{bodyFixed:true}]){
      assert.throws(()=>checkedSettledSnapshot({...settled(mobile),...change},{mobile,stage:2,documentToken:'doc'}),/^Error: filter_live_/);
    }
  }
});

function observationHarness(){
  let time=0,current=null,nextFrame=0;const frames=new Map(),observers=[];
  const document={querySelector(selector){assert.equal(selector,'.ac-mobile-filter-sheet');return current;}};
  const window={};
  const context={window,document,innerHeight:900,innerWidth:390,WeakMap,
    crypto:{randomUUID:()=> 'offline-observation-token'},performance:{now:()=>time},
    getComputedStyle:()=>({display:'block',visibility:'visible',opacity:'1'}),
    requestAnimationFrame(callback){const id=++nextFrame;frames.set(id,callback);return id;},
    cancelAnimationFrame(id){frames.delete(id);},
    MutationObserver:class{constructor(callback){this.callback=callback;}observe(target,options){assert.equal(target,document);assert.equal(options.subtree,true);observers.push(this.callback);}},
  };
  vm.runInNewContext(`(${installPanelObservation.toString()})();`,context,{timeout:1000});
  const node=()=>Object.freeze({isConnected:true,getBoundingClientRect:()=>({top:81,bottom:900,left:0,right:390,width:390,height:819})});
  return {api:window.__acFilterLiveObservation,node,
    set(value){current=value;},
    tick(ms=16){time+=ms;for(const callback of observers)callback();const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback();},
    read:()=>current};
}

test('passive panel observations retain actual gaps and node replacement as a separate UX finding',()=>{
  const h=observationHarness(),first=h.node();h.set(first);h.api.start('brand');
  h.tick(10);h.set(null);h.tick(10);h.set(h.node());h.tick(20);
  const value=JSON.parse(JSON.stringify(h.api.finish()));
  assert.equal(value.gaps.length,1);assert.deepEqual(value.gaps[0],{fromMs:20,toMs:40});
  assert.equal(value.nodeIds.length,2);assert.equal(value.noGapObserved,false);assert.equal(value.occlusionMeasured,false);
  const summary=summarizeVisibility([{width:390,passed:true,visibility:[value,{label:'model',samples:2,gaps:[],nodeIds:[2],truncated:false}]}]);
  assert.equal(summary.requirementStatus,'followup_needed_observed_panel_gap');assert.equal(summary.continuousVisibilityProven,false);
  assert.equal(summary.findings[0].kind,'observed_outer_panel_dom_gap');assert.equal(h.read().isConnected,true);
});

test('no-gap samples and truncated/missing coverage never claim proven continuous visibility',()=>{
  const h=observationHarness();h.set(h.node());h.api.start('brand');h.tick();const first=h.api.finish();
  h.api.start('model');h.tick();const second=h.api.finish();
  const summary=summarizeVisibility([{width:390,passed:true,visibility:[first,second],closedObservations:completeClosed()}]);
  assert.equal(first.noGapObserved,true);assert.equal(summary.continuousVisibilityProven,false);
  assert.equal(summary.requirementStatus,'no_gap_observed_with_sampling_limits');
  assert.equal(summarizeVisibility([]).requirementStatus,'coverage_incomplete');
  h.api.start('model');for(let index=0;index<2500;index++)h.tick(1);
  const truncated=h.api.finish();assert.equal(truncated.truncated,true);assert.equal(truncated.samples,2400);assert.equal(truncated.noGapObserved,false);
  assert.equal(summarizeVisibility([{width:390,passed:true,visibility:[first,truncated]}]).requirementStatus,'coverage_incomplete');
});

test('late RSC completion after closed-window truncation cannot claim coverage or disappear from the summary',()=>{
  const atClose={pendingDataRequests:1,pendingRscRequests:1,completedDataResponses:2,completedRscResponses:1};
  const after={completedDataResponses:3,completedRscResponses:2};
  const observed={label:'button',samples:2400,firstAbsentAtMs:10,elapsedMs:45000,lastVisible:false,reopenedAfterAbsent:false,truncated:true};
  const evidence=closedWindowEvidence(observed,atClose,after);
  assert.equal(evidence.lateRscCompletionObserved,true);assert.equal(evidence.observationComplete,false);
  assert.equal(evidence.closeDuringPendingRscCovered,false);
  const visibility=['brand','model'].map(label=>({label,samples:2,gaps:[],truncated:false}));
  const summary=summarizeVisibility([{width:390,passed:true,visibility,closedObservations:[{...observed,...evidence},completeClosed()[1]]}]);
  assert.equal(summary.requirementStatus,'coverage_incomplete');
  assert.ok(summary.findings.some(row=>row.kind==='closed_window_coverage_incomplete'&&row.truncated===true));
  assert.equal(closedWindowEvidence({...observed,truncated:false},atClose,after).closeDuringPendingRscCovered,true);
  assert.equal(closedWindowEvidence({...observed,truncated:false,firstAbsentAtMs:null},atClose,after).closeDuringPendingRscCovered,false);
  assert.equal(closedWindowEvidence(null,atClose,after).closeDuringPendingRscCovered,false);
});

test('passive close window detects reappearance after an observed removal and does not reopen the panel itself',()=>{
  const h=observationHarness();h.set(h.node());h.api.beginClosed('button');h.tick(10);h.set(null);h.tick(10);
  const closed=h.api.finishClosed();assert.equal(closed.reopenedAfterAbsent,false);assert.equal(closed.lastVisible,false);assert.equal(closed.firstAbsentAtMs,20);
  assert.equal(h.read(),null);
  h.set(h.node());h.api.beginClosed('back');h.set(null);h.tick(10);h.set(h.node());h.tick(10);
  const reopened=h.api.finishClosed();assert.equal(reopened.reopenedAfterAbsent,true);assert.equal(reopened.lastVisible,true);
});

test('workflow is push-only/read-only/no-secret with verification before tooling and no release integration',()=>{
  const text=fs.readFileSync(path.join(ROOT,WORKFLOW),'utf8');
  assert.match(text,/branches: \[work\/catalog-filter-built-asset-20261203\]/);
  assert.match(text,/permissions:\n  contents: read\n/);assert.match(text,/timeout-minutes: 8/);
  assert.doesNotMatch(text,/workflow_dispatch:|workflow_run:|schedule:|pull_request:|environment:|secrets\.|ssh|docker|npm ci|pnpm/);
  assert.ok(text.indexOf('mjs --verify')<text.indexOf('npm install'));
  assert.ok(text.indexOf('node --test ')<text.indexOf('npm install'));
  assert.match(text,/--ignore-scripts --no-audit --no-fund playwright@1\.55\.0/);
  assert.match(text,/node-version: '24\.22\.3'/);assert.match(text,/fetch-depth: 3/);assert.match(text,/persist-credentials: false/);
  assert.deepEqual([...text.matchAll(/uses: ([^\n]+)/g)].map(match=>match[1]),[
    'actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683','actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020',
    'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02']);
  assert.equal((text.match(/mjs --run/g)||[]).length,1);
  assert.match(text,/if: always\(\)/);assert.match(text,/artifacts\/catalog-filter-built-asset\/results\.json/);
  assert.match(text,/artifacts\/catalog-filter-built-asset\/\*\.png/);
});

test('CLI rejects extra arguments without site requests, raw errors, browser launch or a receipt',()=>{
  let failure;
  try{execFileSync(process.execPath,[path.join(ROOT,DRIVER),'--run',PRIVATE],{cwd:ROOT,env:{PATH:process.env.PATH},encoding:'utf8',stdio:['ignore','pipe','pipe']});}
  catch(error){failure=error;}
  assert.equal(failure?.status,1);assert.equal(failure.stdout,'');assert.equal(failure.stderr.trim(),'filter_live_preflight_failed');
  assert.equal(failure.stderr.includes(PRIVATE),false);
  assert.equal(fs.existsSync(path.join(ROOT,'artifacts/catalog-filter-built-asset/results.json')),false);
});
