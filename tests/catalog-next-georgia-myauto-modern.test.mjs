import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {MYAUTO_MODERN_RESOURCES as RESOURCES,MYAUTO_MODERN_BROWSER_EVIDENCE,MYAUTO_MODERN_SCOPE,
  MYAUTO_MODERN_SCOPE_SHA256,checkedMyAutoModernBrowserEvidence} from '../scripts/catalog-next/georgia-myauto-modern-scope.mjs';
import {myAutoModernUrlShape,analyzeMyAutoModernJavaScript,analyzeMyAutoModernResource} from '../scripts/catalog-next/georgia-myauto-modern-analysis.mjs';
import {collectMyAutoModernObservation,openMyAutoModernObservation} from '../scripts/catalog-next/georgia-myauto-modern-observation.mjs';
import {createMyAutoModernRequest,openMyAutoModernSsh} from '../scripts/catalog-next/georgia-myauto-modern-ssh.mjs';
import {hash,MODERN_JS,fixtureBody,options,response,modernStorage,modernSession,frame} from './helpers/georgia-myauto-modern-fixture.mjs';

test('four exact browser resources and selected yearFrom2015 are pinned to the committed observation bytes',async()=>{
  const bytes=await fs.readFile(MYAUTO_MODERN_BROWSER_EVIDENCE.path),result=checkedMyAutoModernBrowserEvidence(bytes);
  assert.equal(result.observedResourceCount,4);assert.equal(hash(JSON.stringify(MYAUTO_MODERN_SCOPE)),MYAUTO_MODERN_SCOPE_SHA256);
  assert.equal(new URL(RESOURCES[0].url).searchParams.get('yearFrom'),'2015');assert.equal(new URL(RESOURCES[0].url).searchParams.has('year_from'),false);
  assert.equal(MYAUTO_MODERN_SCOPE.redirect,'manual');assert.equal(MYAUTO_MODERN_SCOPE.retries,0);
  assert.deepEqual(RESOURCES.map(row=>row.resourceId),['search-document','runtime-script','vendor-script','main-script']);
  assert.throws(()=>checkedMyAutoModernBrowserEvidence(Buffer.concat([bytes,Buffer.from(' ')])),/evidence_sha/);
});
test('AST discovery preserves actual literal origins, relative endpoint paths and field shapes without joining unrelated bases or executing code',()=>{
  const original=Object.getOwnPropertyDescriptors(Object.prototype),result=analyzeMyAutoModernJavaScript({bytes:Buffer.from(MODERN_JS)});
  assert.equal(result.parseErrors,0);assert.equal(result.evaluatedScripts,0);assert.equal(result.responseSchemaVerified,false);
  assert.ok(result.baseUrls.some(row=>row.origin==='https://api2.myauto.ge'));
  const request=result.requestShapes.find(row=>row.kind==='method_call'&&row.target.path==='/ka/products');
  assert.equal(request.method,'GET');assert.equal(request.target.baseBinding,'unresolved');assert.equal(request.target.origin,undefined);
  assert.deepEqual(request.dataShape.properties[0].shape.properties.map(row=>row.name),['yearFrom','page','vehicleType','bargainType','currId']);
  assert.ok(result.requestShapes.some(row=>row.method==='POST'&&row.target.path==='/ka/search'));
  assert.ok(result.objectSchemas.some(row=>row.keys.includes('pagination')));assert.ok(result.responseAccess.some(row=>row.access==='response.data.pagination.total'));
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|71352619|16921|95359|authentication|PRIVATE_AUTH/);
  assert.equal(globalThis.downloadedMyAutoExecuted,undefined);assert.deepEqual(Object.getOwnPropertyDescriptors(Object.prototype),original);
  const rootBase=analyzeMyAutoModernJavaScript({bytes:Buffer.from('const c=axios.create({baseURL:"https://api2.myauto.ge"});')});
  assert.equal(rootBase.baseUrls[0].origin,'https://api2.myauto.ge');assert.equal(rootBase.assignments[0].url.path,'/');
  assert.equal(rootBase.assignments[0].url.baseBinding,'literal_origin');
});
test('URL evidence withholds identifiers, authentication, scalar queries and fragments; unsupported strings are not actionable paths',()=>{
  const result=myAutoModernUrlShape('/ka/products/71352619?yearFrom=2015&token=PRIVATE#PRIVATE');
  assert.equal(result.pathShape,'/ka/products/:number');assert.equal(result.path,undefined);assert.deepEqual(result.queryNames,['token','yearFrom']);
  assert.equal(result.fragmentWithheld,true);assert.equal(result.baseBinding,'unresolved');assert.doesNotMatch(JSON.stringify(result),/71352619|2015|PRIVATE/);
  for(const value of ['https://user:password@myauto.ge/api/products','javascript:alert(1)','//evil.invalid/api/products','/api/authentication','/api/account','/api/sign_in','/PRIVATE_SLUG'])assert.equal(myAutoModernUrlShape(value),null,value);
  const dynamic=analyzeMyAutoModernJavaScript({bytes:Buffer.from('fetch(`/ka/products/${id}?page=${page}`);')});
  assert.equal(dynamic.requestShapes[0].target.pathShape,'/ka/products/:expression');assert.equal(dynamic.requestShapes[0].target.baseBinding,'unresolved');
  const relative=analyzeMyAutoModernJavaScript({bytes:Buffer.from('client.get("ka/products",{params:{yearFrom:2015,page:1}});client.get("products");')});
  assert.equal(relative.requestShapes[0].target.path,'ka/products');assert.equal(relative.requestShapes[0].target.relativeForm,'path_relative');
  assert.equal(relative.requestShapes[1].target.path,'products');assert.equal(relative.requestShapes[1].target.origin,undefined);
  assert.equal(myAutoModernUrlShape('../../ka/products').path,'../../ka/products');
});
test('every ordinary body is created and integrity-read before its receipt, and complete reopening recomputes safe discovery from all four raw responses',async()=>{
  const f=modernStorage(),calls=[];const saved=await collectMyAutoModernObservation({...f,request:async(url,opts)=>{
    const resource=RESOURCES[calls.length];assert.equal(url,resource.url);assert.deepEqual([...new Headers(opts.headers)],[...new Headers(resource.headers)]);
    assert.equal(opts.redirect,'manual');calls.push(url);return response(resource);}});
  assert.equal(calls.length,4);assert.equal(f.objects.size,10);assert.equal(saved.observationComplete,true);assert.equal(saved.sourceCompleteness,false);
  for(const resource of RESOURCES){const raw=f.root+'raw/myauto-list/'+resource.sequence+'.bin',receipt=f.root+'response-receipts/myauto-list/'+resource.sequence+'.json';
    assert.ok(f.events.indexOf('read:'+raw)>f.events.indexOf('create:'+raw));assert.ok(f.events.indexOf('create:'+receipt)>f.events.indexOf('read:'+raw));
    assert.deepEqual(f.objects.get(raw),fixtureBody(resource));}
  const reopened=await openMyAutoModernObservation({...f,storage:{root:f.root,read:f.storage.read,assertPrivateBucket:f.storage.assertPrivateBucket},expectedCollection:saved.collection});
  assert.deepEqual(reopened,saved);assert.equal(saved.observations[0].discovery.analysis.observedApprovedScriptPaths.length,3);
  assert.equal(globalThis.downloadedMyAutoHtmlExecuted,undefined);assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_|71352619|16921|95359/);
});
test('redirects, HTTP refusals, encoded bodies and individual transport failures are retained independently without a fifth request or a completion claim',async()=>{
  const f=modernStorage();let calls=0;const saved=await collectMyAutoModernObservation({...f,request:async()=>{
    const resource=RESOURCES[calls++];if(resource.sequence===4)throw Error('PRIVATE_TRANSPORT');
    return response(resource,resource.sequence===1?{status:302,body:Buffer.from('PRIVATE_REDIRECT'),locations:['https://evil.invalid/login?secret=PRIVATE_LOCATION']}:
      resource.sequence===2?{status:403,body:Buffer.from('PRIVATE_DENIED')}:{body:Buffer.from([1,2,3]),encoding:'gzip'});}});
  assert.equal(calls,4);assert.equal(f.objects.size,9);assert.equal(saved.sourceCompleteness,false);
  assert.deepEqual(saved.observations.map(row=>row.discovery.status),['redirect_not_followed','http_response_not_successful','encoded_body_retained','request_failed']);
  assert.equal(saved.observations[0].locationCount,1);assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_|evil.invalid/);
  assert.deepEqual(await openMyAutoModernObservation({...f,expectedCollection:saved.collection}),saved);
  const rawReceipt=JSON.parse(f.objects.get(f.root+'response-receipts/myauto-list/1.json'));assert.match(rawReceipt.response.locations[0],/PRIVATE_LOCATION/);
});
test('privacy, owner revocation and wrong raw readback stop before subsequent resource requests and never produce a collection',async()=>{
  for(const mode of ['private','owner','mutated_raw']){
    const f=modernStorage();let calls=0;
    if(mode==='private')f.storage.assertPrivateBucket=async()=>{throw Error('PRIVATE_ACL');};
    if(mode==='owner')f.assertAuthority=async()=>calls<1;
    if(mode==='mutated_raw'){const create=f.storage.create;f.storage.create=async(...args)=>{await create(...args);if(args[0].endsWith('.bin'))f.objects.set(args[0],Buffer.from('changed'));};}
    await assert.rejects(collectMyAutoModernObservation({...f,request:async()=>response(RESOURCES[calls++])}),/private_bucket|authority|immutable_readback/);
    assert.ok(calls<=1);assert.equal(f.objects.has(f.root+'collection.json'),false);
  }
});
test('immutable write acknowledgement loss resolves by exact bytes, while mutated replay, reordered receipts and repeated invocation fail closed',async()=>{
  const f=modernStorage(),create=f.storage.create;f.storage.create=async(...args)=>{await create(...args);throw Error('PRIVATE_LOST_ACK');};
  let calls=0;const request=async()=>response(RESOURCES[calls++]),saved=await collectMyAutoModernObservation({...f,request});
  await assert.rejects(collectMyAutoModernObservation({...f,request}),/invocation_exists/);assert.equal(calls,4);
  const collection=JSON.parse(f.objects.get(saved.collection.key)),bad=structuredClone(collection);[bad.sources[0],bad.sources[1]]=[bad.sources[1],bad.sources[0]];
  let bytes=Buffer.from(JSON.stringify(bad)+'\n');f.objects.set(saved.collection.key,bytes);
  await assert.rejects(openMyAutoModernObservation({...f,expectedCollection:{...saved.collection,bytes:bytes.length,sha256:hash(bytes)}}),/source_order/);
  f.objects.set(saved.collection.key,Buffer.from(JSON.stringify(collection)+'\n'));f.objects.set(f.root+'raw/myauto-list/4.bin',Buffer.from('changed'));
  await assert.rejects(openMyAutoModernObservation({...f,expectedCollection:saved.collection}),/raw_changed/);
});
test('fixed SSH framing checks every resource identity, order and binary digest; arbitrary hosts, options and repeats never become commands',async()=>{
  const f=await modernSession(),request=createMyAutoModernRequest(f.session);
  await assert.rejects(request(RESOURCES[1].url,options(RESOURCES[1])),/resource_order/);
  for(const [url,opts]of [['https://myauto.ge/api/products',options(RESOURCES[0])],[RESOURCES[0].url.replace('yearFrom=2015','yearFrom=2020'),options(RESOURCES[0])],
    [RESOURCES[0].url,{...options(RESOURCES[0]),redirect:'follow'}],[RESOURCES[0].url,{...options(RESOURCES[0]),headers:{...RESOURCES[0].headers,cookie:'PRIVATE'}}]])await assert.rejects(request(url,opts),/scope|headers/);
  assert.equal(f.commands.length,0);
  for(const resource of RESOURCES){const r=await request(resource.url,options(resource));assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixtureBody(resource));}
  await assert.rejects(request(RESOURCES[0].url,options(RESOURCES[0])),/already_attempted/);await f.session.close();assert.equal(f.commands.length,5);
  const g=await modernSession({changeMetadata:value=>({...value,resourceSequence:4})});
  await assert.rejects(createMyAutoModernRequest(g.session)(RESOURCES[0].url,options(RESOURCES[0])),/response_metadata/);
});
test('empty or invalid UTF8/script data remains explicitly unparsed and never executes; syntax errors are counted without raw diagnostic text',()=>{
  for(const [body,status]of [[Buffer.alloc(0),'empty_body_retained'],[Buffer.from([255]),'static_analysis_unavailable']]){
    const result=analyzeMyAutoModernResource({resourceId:'main-script',bytes:body,response:{httpStatus:200,contentType:'application/javascript',contentEncoding:'missing'}});
    assert.equal(result.status,status);assert.equal(result.evaluatedScripts,0);assert.equal(result.sourceCompleteness,false);
  }
  const syntax=analyzeMyAutoModernJavaScript({bytes:Buffer.from('const PRIVATE_BAD = ;')});assert.ok(syntax.parseErrors>0);assert.doesNotMatch(JSON.stringify(syntax),/PRIVATE_BAD/);
});
test('launcher sends only exact reviewed Python bytes through the pinned host and removes the isolated private key before returning',async()=>{
  const root=process.cwd(),directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-modern-ssh-test-'));let key,program;
  try{const session=await openMyAutoModernSsh({root,directory,privateKey:'PRIVATE_TEST_KEY',spawnImpl:(binary,args,options)=>{
    assert.equal(binary,'/usr/bin/ssh');assert.deepEqual(options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
    for(const value of ['StrictHostKeyChecking=yes','ForwardAgent=no','IdentitiesOnly=yes','ClearAllForwardings=yes'])assert.ok(args.includes(value));
    key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),'PRIVATE_TEST_KEY\n');
    const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();let first=true;
    child.stdin=new Writable({write(chunk,_encoding,done){done();queueMicrotask(()=>{
      if(first){first=false;program=Buffer.from(chunk);assert.deepEqual(program,readFileSync(path.join(root,'scripts/catalog-next/georgia-myauto-modern-host.py')));
        assert.ok(args.at(-1).includes(hash(program)));child.stdout.write(frame({version:1,kind:'georgia-myauto-modern-host-ready-v1'}));return;}
      const command=JSON.parse(chunk);child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedResources:[]}}));
    });},final(done){done();queueMicrotask(()=>child.emit('close',0));}});child.kill=()=>queueMicrotask(()=>child.emit('close',1));return child;
  }});await assert.rejects(fs.stat(key),{code:'ENOENT'});await session.close();assert.ok(program.length>0);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});
