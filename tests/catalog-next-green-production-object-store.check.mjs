import './helpers/korea-local-fullpage-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createGreenProductionObjectStore} from './helpers/green-production-object-store.mjs';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const runtime=process.env.GREEN_PRODUCTION_RUNTIME_ROOT;
assert.ok(runtime&&path.isAbsolute(runtime),'GREEN_PRODUCTION_RUNTIME_ROOT must name the pinned runtime checkout');
const runtimeSha=execFileSync('git',['-C',runtime,'rev-parse','HEAD'],{encoding:'utf8',timeout:30000}).trim();
assert.match(runtimeSha,/^[a-f0-9]{40}$/);
const digest=value=>createHash('sha256').update(value).digest('hex');
const dataFile=path.join(runtime,'apps/web/lib/data.ts');
assert.equal(digest(await fs.readFile(dataFile)),'c7041edd1e814299828de94e1cacc62755f2962c2e7ac8497a13b98038df7308');
assert.equal(digest(await fs.readFile(path.join(runtime,'apps/web/lib/catalog-projection-parts.ts'))),'639467183320cee484129ae36253d48d7b29db862670e747564ac3ef5d380391');
const run=promisify(execFile),tsx=createRequire(import.meta.url).resolve('tsx');
const hook=path.join(ROOT,'tests/helpers/korea-local-fullpage-network.mjs');
const key='settings/public-features.json';
const sentinel='synthetic_seed_content_must_not_appear_in_diagnostic';
async function setup(t,values={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'green-production-storage-'));
  const dataRoot=path.join(root,'data');await fs.mkdir(dataRoot);
  for(const [name,value]of Object.entries(values)){
    const file=path.join(dataRoot,name);await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,JSON.stringify(value)+'\n');
  }
  let store;
  t.after(async()=>{await store?.close();await fs.rm(root,{recursive:true,force:true});});
  store=await createGreenProductionObjectStore({dataRoot});
  return {root,dataRoot,store};
}
async function client(fixture,source,{cwd=fixture.root,environment={}}={}){
  const clean=Object.fromEntries(['PATH','HOME','LANG','TMPDIR'].filter(name=>process.env[name]).map(name=>[name,process.env[name]]));
  const code=`import assert from 'node:assert/strict';
    const api=await import(${JSON.stringify(pathToFileURL(dataFile).href)});
    const storage=api.getJsonStorage();assert.equal(storage.driver,'object');
    ${source}`;
  const result=await run(process.execPath,['--import',tsx,'--import',hook,'--input-type=module','--eval',code],{
    cwd,env:{...clean,...fixture.store.environment,NODE_ENV:'production',AVTOCENA_RELEASE_SHA:runtimeSha,...environment},
    timeout:30000,maxBuffer:128*1024,
  });
  assert.equal(result.stderr,'');return result.stdout.trim()?JSON.parse(result.stdout):null;
}
async function raw(fixture,relative,method='GET'){
  const endpoint=new URL(fixture.store.environment.YC_OBJECT_STORAGE_ENDPOINT);
  return new Promise((resolve,reject)=>{
    const request=http.request({hostname:endpoint.hostname,port:endpoint.port,path:relative,method},response=>{
      response.resume();response.once('end',()=>resolve(response.statusCode));
    });request.once('error',reject);request.end();
  });
}
const objectPath=(fixture,relative)=>'/'+fixture.store.environment.YC_OBJECT_STORAGE_BUCKET+'/'+fixture.store.environment.YC_OBJECT_STORAGE_PREFIX+'/'+relative;

test('actual pinned production ObjectJsonStorage signs GET/HEAD/conditional304 and preserves404',async t=>{
  const value={version:0,affiliatesEnabled:true,marker:sentinel},fixture=await setup(t,{[key]:value});
  const result=await client(fixture,`
    const first=await storage.readJsonWithMeta(${JSON.stringify(key)},null);
    assert.equal(first.found,true);assert.deepEqual(first.value,${JSON.stringify(value)});
    const unchanged=await storage.readJsonWithMeta(${JSON.stringify(key)},null,first);
    assert.equal(unchanged,first);
    const metadata=await storage.readObjectMetadata(${JSON.stringify(key)});
    assert.equal(metadata.found,true);assert.equal(metadata.etag,first.etag);
    assert.deepEqual(await storage.readJsonWithMeta('catalog-editorial/current.json',{revision:'0',entries:{}}),
      {found:false,value:{revision:'0',entries:{}}});
    assert.deepEqual(await storage.readObjectMetadata('catalog-editorial/current.json'),{found:false});
    console.log(JSON.stringify({etag:first.etag}));
  `);
  assert.equal(result.etag,'"'+digest(await fs.readFile(path.join(fixture.dataRoot,key)))+'"');
  fixture.store.assertClean();await fixture.store.assertUnchanged();
  const snapshot=fixture.store.snapshot();
  assert.deepEqual(snapshot.requests.map(row=>[row.method,row.status]),[['GET',200],['GET',304],['HEAD',200],['GET',404],['HEAD',404]]);
  assert.deepEqual([snapshot.counts.get,snapshot.counts.head,snapshot.counts.mutationAttempts],[3,2,0]);
  const serialized=JSON.stringify(snapshot);
  for(const forbidden of [sentinel,key,fixture.store.environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,fixture.store.environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,fixture.store.environment.YC_OBJECT_STORAGE_ENDPOINT,'Authorization'])
    assert.equal(serialized.includes(forbidden),false);
});

test('genuine404 preserves actual readStorageOrSeed local seed and absent-key default semantics',async t=>{
  const fixture=await setup(t),app=path.join(fixture.root,'app');
  await fs.mkdir(path.join(app,'data/settings'),{recursive:true});
  const exactSeed=Buffer.from('{\n "version": 7, "affiliatesEnabled": true\n}\n');
  await fs.writeFile(path.join(app,'data',key),exactSeed);
  await client(fixture,`
    assert.deepEqual(await api.readDataJson(${JSON.stringify(key)},{version:0,affiliatesEnabled:false}),{version:7,affiliatesEnabled:true});
    const defaults={version:0,affiliatesEnabled:true,knowledgeEnabled:false,partnersEnabled:false};
    assert.deepEqual(await api.readDataJson('settings/absent-not-allowed.json',defaults).catch(()=>null),null);
  `,{cwd:app});
  assert.equal(fixture.store.snapshot().requests[0].status,404);
  assert.equal((await fs.readFile(path.join(app,'data',key))).equals(exactSeed),true);
  // The separate permitted missing key exercises the real default fallback;
  // an arbitrary missing key is refused instead of a blanket404 service.
  const clean=await setup(t);
  await client(clean,`const defaults={revision:'0',entries:{}};
    assert.deepEqual(await api.readDataJson('catalog-editorial/current.json',defaults),defaults);`);
  clean.store.assertClean();assert.equal(clean.store.snapshot().counts.missing,1);
  assert.throws(()=>fixture.store.assertClean(),/object_store_refused/);
});

test('literal empty-generation public prefetch keys return404; no arbitrary generation/brand/day is admitted',async t=>{
  const fixture=await setup(t),day=fixture.store.snapshot().policyDays[0];
  const keys=['catalog/manifest.json','catalog/generations/empty/indexes/overview.'+day+'.json',
    'catalog/generations/empty/indexes/market-landing-v1/korea.'+day+'.json',
    'catalog/public/projection-brand/toyota-337b8d2c1e132acd.json',
    'catalog/generations/empty/indexes/budget-markets-v7/b1b17bd89a901616dcd9c2d768da925463f0683918ba59c19d7534865ff132ea/ready.json'];
  await client(fixture,`for(const name of ${JSON.stringify(keys)})assert.deepEqual(await storage.readJsonWithMeta(name,null),{found:false,value:null});`);
  fixture.store.assertClean();assert.equal(fixture.store.snapshot().counts.missing,keys.length);
  await client(fixture,`for(const name of ['catalog/generations/real/indexes/overview.json','catalog/public/projection-brand/arbitrary.json','catalog/generations/empty/indexes/overview.1900-01-01.json'])
    await assert.rejects(storage.readJson(name,null),/object_storage_GET_403/);`);
  assert.equal(fixture.store.snapshot().counts.refused,3);assert.throws(()=>fixture.store.assertClean(),/object_store_refused/);
});

test('real SDK PUT and DELETE are refused and latch even when application catches them',async t=>{
  const fixture=await setup(t,{[key]:{version:0}}),before=await fs.readFile(path.join(fixture.dataRoot,key));
  await client(fixture,`
    await assert.rejects(storage.writeJson(${JSON.stringify(key)},{value:${JSON.stringify(sentinel)}}),/object_storage_PUT_405/);
    await assert.rejects(storage.deleteJson(${JSON.stringify(key)}),/object_storage_DELETE_405/);
    assert.deepEqual(await storage.readJson(${JSON.stringify(key)},null),{version:0});
  `);
  assert.equal(fixture.store.snapshot().counts.mutationAttempts,2);
  assert.throws(()=>fixture.store.assertClean(),/object_store_refused/);
  assert.equal((await fs.readFile(path.join(fixture.dataRoot,key))).equals(before),true);
  await fixture.store.assertUnchanged();assert.equal(JSON.stringify(fixture.store.snapshot()).includes(sentinel),false);
});

test('bucket listing, private namespace, malformed path, query and invalid read signature fail closed',async t=>{
  const fixture=await setup(t,{[key]:{version:0}}),base=objectPath(fixture,key);
  await client(fixture,`
    await assert.rejects(storage.listObjects('catalog/'),/object_storage_GET_403/);
    await assert.rejects(storage.readJson('auth/users.json',null),/object_storage_GET_403/);
  `);
  for(const candidate of [base+'?x=1',base.replace('/readonly/','/other/'),base.replace('settings/','settings%2F'),'/wrong-bucket/readonly/'+key,base])
    assert.equal(await raw(fixture,candidate),403);
  assert.throws(()=>fixture.store.assertClean(),/object_store_refused/);
  assert.equal(fixture.store.snapshot().counts.refused,7);
});

test('refusal output is bounded and does not turn non-mutating OPTIONS into a write count',async t=>{
  const fixture=await setup(t);
  for(let i=0;i<258;i++)assert.equal(await raw(fixture,'/unrecognized/'+i),403);
  assert.equal(await raw(fixture,objectPath(fixture,key),'OPTIONS'),405);
  const snapshot=fixture.store.snapshot();assert.equal(snapshot.requests.length,256);assert.equal(snapshot.counts.omitted,3);
  assert.equal(snapshot.counts.mutationAttempts,0);assert.equal(snapshot.firstFailure,'path');
  assert.equal(JSON.stringify(snapshot).includes('/unrecognized/'),false);
});

test('seed bytes are immutable and an allowed missing seed cannot appear unnoticed',async t=>{
  const fixture=await setup(t,{[key]:{version:0}});
  await fs.writeFile(path.join(fixture.dataRoot,key),'{"version":1}');
  await assert.rejects(fixture.store.assertUnchanged(),/object_store_seed_changed/);
  const missing=await setup(t);await fs.mkdir(path.join(missing.dataRoot,'settings'));
  await fs.writeFile(path.join(missing.dataRoot,key),'{}');
  await assert.rejects(missing.store.assertUnchanged(),/object_store_seed_changed/);
});

test('seed symlinks and non-JSON values are rejected before the listener exists',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'green-production-seed-negative-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'settings'));await fs.writeFile(path.join(root,'value.json'),'{}');
  await fs.symlink(path.join(root,'value.json'),path.join(root,key));
  await assert.rejects(createGreenProductionObjectStore({dataRoot:root}),/object_store_seed_symlink/);
  await fs.unlink(path.join(root,key));await fs.writeFile(path.join(root,key),'not-json');
  await assert.rejects(createGreenProductionObjectStore({dataRoot:root}),/object_store_seed_json/);
});

test('asset proof selects only actual root/public ancestors and preserves original grouped route keys',async()=>{
  const source=await fs.readFile(path.join(ROOT,'tests/catalog-next-green-production-browser.check.mjs'),'utf8');
  const start=source.indexOf('function selectGreenProductionAssetPages(manifest){');
  const end=source.indexOf('\nasync function buildProduction(runtime){',start);assert.ok(start>=0&&end>start);
  const select=vm.runInNewContext('('+source.slice(start,end)+')',{need:(ok,code)=>assert.ok(ok,code)});
  const next=createRequire(path.join(runtime,'package.json'));assert.equal(next('next/package.json').version,'15.5.28');
  const fromEntry=next('next/dist/server/get-app-route-from-entrypoint.js').default;
  const green=fromEntry('app/(public)/cars/green/page'),offer=fromEntry('app/(public)/cars/offer/[id]/[slug]/page');
  const files=['static/chunks/fixture.js'],pages={'/layout':files,'/(public)/layout':files,'/(crm)/layout':files,[green]:files,[offer]:files};
  assert.deepEqual(Object.keys(select({pages})),['/layout','/(public)/layout',green,offer]);
  assert.equal(select({pages})[green],files);assert.equal(Object.hasOwn(select({pages}),'/(crm)/layout'),false);
});
