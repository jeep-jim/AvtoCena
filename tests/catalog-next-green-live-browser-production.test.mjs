import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {checkedGreenBrowserMode,greenBrowserRequestClass,readGreenProductionBuildFingerprint,verifyGreenSharedEngine,startGreenProductionStorageFixture} from './helpers/green-live-browser-production.mjs';

const PUBLIC='https://avtocena.com';
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'green-production-build-proof-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const output=path.join(root,'apps/web/.next');
  await fs.mkdir(path.join(output,'server/app/cars/green'),{recursive:true});
  await fs.mkdir(path.join(output,'static/chunks'),{recursive:true});
  await fs.writeFile(path.join(output,'BUILD_ID'),'synthetic_build_1\n');
  for(const name of ['build-manifest.json','app-build-manifest.json','routes-manifest.json','required-server-files.json'])
    await fs.writeFile(path.join(output,name),JSON.stringify({synthetic:true,name})+'\n');
  await fs.writeFile(path.join(output,'server/app/cars/green/page.js'),'module.exports="server-A";\n');
  await fs.writeFile(path.join(output,'static/chunks/fixture.js'),'self.fixture="client-A";\n');
  await fs.writeFile(path.join(output,'static/chunks/fixture.css'),'body{color:white}\n');
  return {root,output};
}

test('production is explicit and an unknown mode never silently selects development',()=>{
  assert.equal(checkedGreenBrowserMode(undefined),'development');
  assert.equal(checkedGreenBrowserMode('development'),'development');
  assert.equal(checkedGreenBrowserMode('production'),'production');
  for(const value of ['',null,'prod',' production','production ','production\n',true]){
    assert.throws(()=>checkedGreenBrowserMode(value),{message:'green_live_browser_mode'});
  }
});

test('measured request classes separate actual Next static and RSC from API/document/other',()=>{
  const cases=[
    [{url:PUBLIC+'/cars/green',resourceType:'document'},'document'],
    [{url:PUBLIC+'/_next/static/chunks/app.js',resourceType:'script'},'static'],
    [{url:PUBLIC+'/_next/static/css/app.css?_rsc=x',resourceType:'stylesheet',headers:{rsc:'1'}},'static'],
    [{url:PUBLIC+'/cars/offer/green-1/synthetic?market=green&_rsc=fixture',resourceType:'fetch'},'rsc'],
    [{url:PUBLIC+'/cars/green?preparedCut=gen_green_1_1',resourceType:'fetch',headers:{rsc:'1'}},'rsc'],
    [{url:PUBLIC+'/api/catalog/green?_rsc=not-a-page',resourceType:'fetch',headers:{rsc:'1'}},'api'],
    [{url:PUBLIC+'/api/health',resourceType:'fetch'},'api'],
    [{url:PUBLIC+'/model-directory.synthetic.json',resourceType:'fetch'},'other'],
    [{url:PUBLIC+'/favicon.ico',resourceType:'other'},'other']
  ];
  for(const [request,expected]of cases)assert.equal(greenBrowserRequestClass(request),expected);
  assert.throws(()=>greenBrowserRequestClass({url:'https://foreign.invalid/_next/static/app.js'}),
    {message:'green_live_browser_request_class_origin'});
});

test('actual build fingerprints replay the same server/static bytes without exporting paths or contents',async t=>{
  const f=await fixture(t),first=await readGreenProductionBuildFingerprint(f.root);
  assert.deepEqual(await readGreenProductionBuildFingerprint(f.root),first);
  assert.equal(first.buildId,'synthetic_build_1');assert.equal(first.manifestFiles,5);
  assert.equal(first.serverFiles,1);assert.equal(first.staticFiles,2);
  assert.equal(first.serverBytes,Buffer.byteLength('module.exports="server-A";\n'));
  assert.equal(first.staticBytes,Buffer.byteLength('self.fixture="client-A";\nbody{color:white}\n'));
  for(const name of ['manifestSha256','serverInventorySha256','staticInventorySha256','fingerprintSha256'])
    assert.match(first[name],/^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(first).includes(f.root),false);
  assert.doesNotMatch(JSON.stringify(first),/client-A|server-A|page\.js|fixture\.css/);
});

test('same-size server or client edits and changed build metadata invalidate build reuse',async t=>{
  const f=await fixture(t),first=await readGreenProductionBuildFingerprint(f.root);
  await fs.writeFile(path.join(f.output,'server/app/cars/green/page.js'),'module.exports="server-B";\n');
  const server=await readGreenProductionBuildFingerprint(f.root);
  assert.equal(server.serverBytes,first.serverBytes);assert.notEqual(server.serverInventorySha256,first.serverInventorySha256);
  assert.equal(server.staticInventorySha256,first.staticInventorySha256);assert.notEqual(server.fingerprintSha256,first.fingerprintSha256);
  await fs.writeFile(path.join(f.output,'static/chunks/fixture.js'),'self.fixture="client-B";\n');
  const client=await readGreenProductionBuildFingerprint(f.root);
  assert.equal(client.staticBytes,server.staticBytes);assert.notEqual(client.staticInventorySha256,server.staticInventorySha256);
  await fs.writeFile(path.join(f.output,'BUILD_ID'),'synthetic_build_2\n');
  const metadata=await readGreenProductionBuildFingerprint(f.root);
  assert.notEqual(metadata.manifestSha256,client.manifestSha256);assert.notEqual(metadata.fingerprintSha256,client.fingerprintSha256);
});

test('missing or empty output cannot be described as a completed production build',async t=>{
  for(const [label,mutate]of [
    ['missing manifest',f=>fs.rm(path.join(f.output,'app-build-manifest.json'))],
    ['missing static',f=>fs.rm(path.join(f.output,'static'),{recursive:true})],
    ['empty server',f=>fs.rm(path.join(f.output,'server/app'),{recursive:true})],
    ['no client script',f=>fs.rm(path.join(f.output,'static/chunks/fixture.js'))],
    ['invalid build identity',f=>fs.writeFile(path.join(f.output,'BUILD_ID'),'../not-a-build')]
  ])await t.test(label,async t=>{
    const f=await fixture(t);await mutate(f);await assert.rejects(readGreenProductionBuildFingerprint(f.root));
  });
});

test('build evidence refuses symlinked identity, assets and directories before following them',async t=>{
  for(const relative of ['BUILD_ID','static/chunks/fixture.js','server'])await t.test(relative,async t=>{
    const f=await fixture(t),external=path.join(f.root,'outside-build');
    if(relative==='server')await fs.mkdir(external);else await fs.writeFile(external,'PRIVATE_BYTES_MUST_NOT_BE_REPORTED');
    const destination=path.join(f.output,relative);await fs.rm(destination,{recursive:true});await fs.symlink(external,destination);
    await assert.rejects(readGreenProductionBuildFingerprint(f.root),error=>{
      assert.match(error.message,/^green_live_browser_build_(?:file|directory)$/);
      assert.doesNotMatch(error.message,/PRIVATE|outside-build/);return true;
    });
  });
});

test('shared workspace engine is accepted only when all tracked exact-runtime bytes match',async t=>{
  const f=await fixture(t),installedRoot=path.join(f.root,'shared-controller-engine');
  const trackedFiles=['packages/engine/package.json','packages/engine/src/index.ts','packages/engine/src/price.ts'];
  for(const name of trackedFiles){
    const local=path.join(f.root,name),shared=path.join(installedRoot,name.slice('packages/engine/'.length));
    await fs.mkdir(path.dirname(local),{recursive:true});await fs.mkdir(path.dirname(shared),{recursive:true});
    const bytes=name.endsWith('.json')?'{}\n':'export const value="B4";\n';
    await fs.writeFile(local,bytes);await fs.writeFile(shared,bytes);
  }
  const args={runtime:f.root,installedRoot,trackedFiles},proof=await verifyGreenSharedEngine(args);
  assert.equal(proof.name,'@avtocena/engine');assert.equal(proof.trackedFiles,3);assert.match(proof.sourceInventorySha256,/^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(proof).includes(installedRoot),false);
  await fs.writeFile(path.join(installedRoot,'src/price.ts'),'export const value="C3";\n');
  await assert.rejects(verifyGreenSharedEngine(args),{message:'green_live_browser_engine_dependency_mismatch'});
  await assert.rejects(verifyGreenSharedEngine({...args,trackedFiles:[...trackedFiles,'packages/engine/../outside']}),
    {message:'green_live_browser_engine_dependency_files'});
  await fs.rm(path.join(installedRoot,'src/price.ts'));
  await assert.rejects(verifyGreenSharedEngine(args));
});

function objectRequest(store,{method='GET',relative='/green-fixture/settings/public-features.json',headers={}}={}){
  return new Promise((resolve,reject)=>{
    const request=http.request(new URL(relative,store.environment.YC_OBJECT_STORAGE_ENDPOINT),
      {method,headers:{authorization:'AWS4-HMAC-SHA256 Credential=synthetic-green/fixture',...headers}},response=>{
        const chunks=[];response.on('data',chunk=>chunks.push(chunk));response.once('error',reject);
        response.once('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks)}));
      });request.once('error',reject);request.end();
  });
}

test('ordinary object configuration reads one explicit synthetic setting through real loopback HTTP',async t=>{
  const store=await startGreenProductionStorageFixture();t.after(()=>store.close());
  assert.equal(store.environment.JSON_STORAGE_DRIVER,'object');
  assert.equal(new URL(store.environment.YC_OBJECT_STORAGE_ENDPOINT).hostname,'127.0.0.1');
  const first=await objectRequest(store);assert.equal(first.status,200);
  assert.deepEqual(JSON.parse(first.body),{version:0,affiliatesEnabled:true,knowledgeEnabled:false,partnersEnabled:false});
  const head=await objectRequest(store,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.body.length,0);
  assert.equal(head.headers.etag,first.headers.etag);
  const same=await objectRequest(store,{headers:{'if-none-match':first.headers.etag}});assert.equal(same.status,304);assert.equal(same.body.length,0);
  store.assertClean();const observed=store.snapshot();
  assert.equal(observed.requests,3);assert.equal(observed.get,2);assert.equal(observed.head,1);assert.equal(observed.notModified,1);
  assert.equal(observed.objectSha256,createHash('sha256').update(first.body).digest('hex'));
  assert.equal(observed.writes,0);assert.doesNotMatch(JSON.stringify(observed),/Credential|synthetic-green-secret|127\.0\.0\.1/);
});

test('unknown storage reads, query variants, writes and missing synthetic authentication remain failed diagnostics',async t=>{
  for(const [name,request,counter]of [
    ['unknown key',{relative:'/green-fixture/auth/PRIVATE_SYNTHETIC_USER.json'},'unexpectedReads'],
    ['native Green layout saved-calculation read',{relative:'/green-fixture/offer-calculations/'+createHash('sha256').update('green-27').digest('hex')+'.json'},'unexpectedReads'],
    ['query variant',{relative:'/green-fixture/settings/public-features.json?list-type=2'},'unexpectedReads'],
    ['write',{method:'PUT'},'deniedMethods'],
    ['missing synthetic signature',{headers:{authorization:''}},'invalidAuthentication']
  ])await t.test(name,async t=>{
    const store=await startGreenProductionStorageFixture();t.after(()=>store.close());
    assert.equal((await objectRequest(store,request)).status,403);
    assert.equal((await objectRequest(store)).status,200,'a later allowed read never erases the earlier failure');
    assert.equal(store.snapshot()[counter],1);assert.equal(store.snapshot().writes,0);
    assert.throws(()=>store.assertClean(),{message:'green_live_browser_storage_fixture_scope'});
    assert.doesNotMatch(JSON.stringify(store.snapshot()),/PRIVATE_SYNTHETIC_USER|Credential|synthetic-green-secret/);
  });
});
