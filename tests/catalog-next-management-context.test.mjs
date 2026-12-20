import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {materializeChinaRuntimeContext,createChinaRuntimeReader} from '../scripts/catalog-next/runtime-context.mjs';
import {materializeEuropeRuntimeContext,createEuropeRuntimeReader} from '../scripts/catalog-next/europe-runtime-context.mjs';
import {materializeKoreaRuntimeContext,createKoreaRuntimeReader} from '../scripts/catalog-next/korea-runtime-context.mjs';
import {materializeUaeRuntimeContext,createUaeRuntimeReader} from '../scripts/catalog-next/uae-runtime-context.mjs';
import {createEuropeRuntimePricingAdapter} from '../scripts/catalog-next/europe-runtime-pricing-adapter.mjs';
import {createKoreaRuntimePricingAdapter} from '../scripts/catalog-next/korea-runtime-pricing-adapter.mjs';
import {createUaeRuntimePricingAdapter} from '../scripts/catalog-next/uae-runtime-pricing-adapter.mjs';
import {MANAGEMENT_CONTEXT_PATH as KEY,MANAGEMENT_CONTEXT_LIMIT as LIMIT,projectManagementKnowledge,
 readSealedManagementContext} from '../scripts/catalog-next/runtime-management-context.mjs';

const exec=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const bytes=value=>Buffer.from(JSON.stringify(value)),empty=()=>({version:1,revision:'0',models:{}});
const lanes=[
 ['china',materializeChinaRuntimeContext,createChinaRuntimeReader],
 ['europe',materializeEuropeRuntimeContext,createEuropeRuntimeReader,createEuropeRuntimePricingAdapter],
 ['korea',materializeKoreaRuntimeContext,createKoreaRuntimeReader,createKoreaRuntimePricingAdapter],
 ['uae',materializeUaeRuntimeContext,createUaeRuntimeReader,createUaeRuntimePricingAdapter],
];
const knowledge=()=>({version:1,revision:'fixture-r1',encyclopediaRevisions:{modelA:'fixture-r1'},models:{
 'toyota:rav4':{'encyclopedia:modelA:variantA':{offerId:'encyclopedia:modelA:variantA',version:'fixture-r1',
  savedAt:'2026-12-11T01:00:00.000Z',savedBy:'PRIVATE_STAFF_FIXTURE',key:'toyota:rav4',year:2023,
  values:{engineCc:1998,fuel:'petrol',powerHp:150},previousValues:[{engineCc:1998,powerHp:149}]}},
 'audi:a6':{'other-market-offer':{offerId:'other-market-offer',version:'fixture-other',
  savedAt:'2026-12-10T01:00:00.000Z',savedBy:'PRIVATE_OTHER_MARKET',key:'audi:a6',year:2022,
  values:{fuel:'diesel',engineCc:1968,powerHp:204}}},
}});
const readerFiles=['data.ts','business-settings.ts','effective-market-settings.ts','catalog/rates.ts',
 'catalog/customs-pricing.ts','catalog/live-business-pricing.ts','catalog/market-logistics.ts',
 'catalog/city-delivery.ts','catalog/estimated-market-config.ts','catalog/editorial.ts',
 'catalog/editorial-specifications.ts','catalog/china-cny-price.ts','encyclopedia/calculation-index.ts',
 'catalog/shared-budget-prices.ts','catalog/management-knowledge.ts'];

async function fixture(t,market,{newRuntime=true}={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'management-context-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const runtimeRoot=path.join(root,'runtime'),outputDirectory=path.join(root,'context');
 await fs.mkdir(runtimeRoot);
 for(const file of [...readerFiles,...newRuntime?['catalog/management-calculation.ts','catalog/management-calculation-view.ts']:[]]){
  const target=path.join(runtimeRoot,'apps/web/lib',file);
  await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,'// Fixture source: '+file+'\n');
 }
 const git=async args=>(await exec('git',args,{cwd:runtimeRoot})).stdout.trim();
 await git(['init','--quiet']);await git(['add','.']);
 await git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--quiet','-m','Fixture context runtime']);
 const runtimeSha=await git(['rev-parse','HEAD']),bindingReleaseSha='5'.repeat(40),models={},expectedIndexDigest=hash(bytes(models));
 const bindingKey=`knowledge/encyclopedia/calculation-releases/${bindingReleaseSha}.json`;
 const indexKey=`knowledge/encyclopedia/calculation-indexes/${expectedIndexDigest}.json`;
 const objects=new Map([
  [bindingKey,{version:1,release:bindingReleaseSha,digest:expectedIndexDigest,key:indexKey}],
  [indexKey,{version:1,digest:expectedIndexDigest,models}],
  ['markets/markets.json',[{id:market,versions:[]}]],
  ['fees/exchange-rates.json',{rates:['CNY','EUR','USD','KRW','AED'].map(currency=>
   ({currency,cbrRate:100,nominal:1,rateDate:'2026-12-11',rateSource:'cbr'}))}],
  ['catalog-editorial/current.json',{revision:'0',entries:{}}],
  [KEY,knowledge()],
 ]);
 const requests=[],counts=new Map();let beforeRead=()=>{};
 const readObject=async request=>{
  const {method,key,maxBytes}=request;assert.ok(['HEAD','GET'].includes(method));
  const id=method+':'+key,count=(counts.get(id)||0)+1;counts.set(id,count);requests.push({...request});
  await beforeRead({...request,count});if(!objects.has(key))return null;
  const body=bytes(objects.get(key));assert.ok(body.length<=maxBytes);
  return {etag:'"'+hash(body)+'"',bytes:body.length,encoding:'identity',...(method==='GET'?{body}:{})};
 };
 return {root,runtimeRoot,runtimeSha,outputDirectory,objects,requests,beforeRead:fn=>{beforeRead=fn;},
  options:{runtimeRoot,runtimeSha,outputDirectory,encyclopedia:{bindingReleaseSha,expectedIndexDigest},readObject}};
}
const absent=filename=>assert.rejects(fs.access(filename),error=>error.code==='ENOENT');

for(const [market,materialize,readerFactory] of lanes){
 test(market+': stages the entire cross-market memory and seals its bytes, second read and exact source helper',async t=>{
  const f=await fixture(t,market),result=await materialize(f.options);
  const raw=await fs.readFile(path.join(result.paths.data,KEY)),value=JSON.parse(raw);
  assert.deepEqual(value,f.objects.get(KEY));assert.equal(Object.keys(value.models).length,2);
  const file=result.receipt.files.find(row=>row.file==='data/'+KEY);
  assert.deepEqual(file,{file:'data/'+KEY,bytes:raw.length,sha256:hash(raw)});
  const observation=result.receipt.objects.find(row=>row.key===KEY);
  assert.equal(observation.effectiveSha256,hash(bytes(value)));
  assert.equal(observation.firstSha256,observation.recheckedSha256);
  assert.deepEqual(f.requests.filter(row=>row.key===KEY).map(row=>[row.method,row.maxBytes]),[['GET',LIMIT],['GET',LIMIT]]);
  assert.equal(result.receipt.storageWrites,0);assert.equal(result.receipt.supplierRequests,0);
  assert.doesNotMatch(JSON.stringify(result.receipt),/PRIVATE_STAFF_FIXTURE|PRIVATE_OTHER_MARKET/);
  for(const file of ['management-knowledge.ts','management-calculation.ts','management-calculation-view.ts']){
   const source='apps/web/lib/catalog/'+file,row=result.receipt.runtimeInputs.find(row=>row.file===source);
   assert.equal(row.sha256,hash(await fs.readFile(path.join(f.runtimeRoot,source))));
  }
 });

 test(market+': an absent saved index becomes a sealed explicit empty file for the new producer',async t=>{
  const f=await fixture(t,market);f.objects.delete(KEY);
  const result=await materialize(f.options);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(result.paths.data,KEY),'utf8')),empty());
  assert.equal(result.receipt.objects.find(row=>row.key===KEY).firstSha256,null);
  assert.equal(result.receipt.runtimeInputs.some(row=>row.file.endsWith('/management-calculation.ts')),true);
 });

 test(market+': a historical producer retains its original descriptor set and never reads staff memory',async t=>{
  const f=await fixture(t,market,{newRuntime:false}),result=await materialize(f.options);
  assert.equal(result.receipt.files.length,market==='china'?5:4);
  assert.equal(result.receipt.files.some(row=>row.file==='data/'+KEY),false);
  assert.equal(result.receipt.objects.some(row=>row.key===KEY),false);
  assert.equal(result.receipt.runtimeInputs.some(row=>row.file.endsWith('/management-calculation.ts')
    ||row.file.endsWith('/management-knowledge.ts')),false);
  assert.deepEqual(f.requests.filter(row=>row.key===KEY),[]);
  await assert.rejects(fs.lstat(path.join(result.paths.data,KEY)),{code:'ENOENT'});
 });

 test(market+': corrections, another model, a revision, appearance and disappearance cannot change during capture',async t=>{
  for(const changed of ['parameters','other_model','revision','appeared','disappeared'])await t.test(changed,async t=>{
   const f=await fixture(t,market);if(changed==='appeared')f.objects.delete(KEY);
   f.beforeRead(({method,key,count})=>{
    if(method!=='GET'||key!==KEY||count!==2)return;
    if(changed==='disappeared'){f.objects.delete(KEY);return;}
    if(changed==='appeared'){f.objects.set(KEY,knowledge());return;}
    const value=structuredClone(f.objects.get(KEY));
    if(changed==='revision')value.revision='changed';
    else if(changed==='other_model')value.models['audi:a6']['other-market-offer'].values.powerHp++;
    else value.models['toyota:rav4']['encyclopedia:modelA:variantA'].values.powerHp++;
    f.objects.set(KEY,value);
   });
   await assert.rejects(materialize(f.options),new RegExp(market+'_inputs_changed'));
   await absent(f.outputDirectory);
  });
 });

 test(market+': corrupt present memory and oversized metadata cannot turn into an empty snapshot',async t=>{
  for(const value of [null,{...empty(),version:2},{...empty(),revision:null},{...empty(),models:[]},
   {...empty(),models:{bad:null}},{...empty(),models:{bad:{fact:null}}}])await t.test(JSON.stringify(value),async t=>{
   const f=await fixture(t,market);f.objects.set(KEY,value);
   await assert.rejects(materialize(f.options),/runtime_management_context_shape/);await absent(f.outputDirectory);
  });
  const f=await fixture(t,market),read=f.options.readObject;
  await assert.rejects(materialize({...f.options,readObject:async request=>request.key===KEY
   ?{etag:'"oversized"',bytes:LIMIT+1,encoding:'identity',body:bytes(empty())}:read(request)}),/object_metadata/);
  await absent(f.outputDirectory);
 });

 test(market+': transport admits only the exact 16 MiB management GET/HEAD scope',async()=>{
  const requests=[],body=bytes(knowledge());
  const reader=readerFactory({credentials:{accessKeyId:'fixture-key',secretAccessKey:'fixture-secret'},fetcher:async(url,options)=>{
   requests.push([url,options.method]);assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
   return new Response(options.method==='HEAD'?null:body,{headers:{etag:'"fixture"','content-length':String(body.length)}});
  }});
  const request={key:KEY,maxBytes:LIMIT};
  assert.deepEqual((await reader({...request,method:'GET'})).body,body);await reader({...request,method:'HEAD'});
  for(const method of ['PUT','POST','DELETE','LIST'])await assert.rejects(reader({...request,method}),/read_scope/);
  await assert.rejects(reader({...request,method:'GET',maxBytes:LIMIT+1}),/read_scope/);
  await assert.rejects(reader({...request,method:'GET',key:KEY.replace('current.json','history/other.json')}),/read_scope/);
  assert.equal(requests.length,2);assert.ok(requests.every(([url])=>url.endsWith('/'+KEY)));
 });
}

test('europe: runtime reads retry only bounded transient transport failures under fresh authority',async()=>{
 const body=bytes(knowledge()),request={method:'GET',key:KEY,maxBytes:LIMIT};
 let calls=0,authority=0;const pauses=[];
 const reader=createEuropeRuntimeReader({credentials:{accessKeyId:'fixture-key',secretAccessKey:'fixture-secret'},
  assertAuthority:async()=>{authority++;return true;},pause:async ms=>pauses.push(ms),fetcher:async()=>{
   calls++;if(calls===1)throw Error('reset');
   if(calls===2)return new Response('busy',{status:503});
   return new Response(body,{headers:{etag:'"fixture"','content-length':String(body.length)}});
  }});
 assert.deepEqual((await reader(request)).body,body);
 assert.equal(calls,3);assert.deepEqual(pauses,[1000,2000]);assert.equal(authority,5);

 calls=0;const permanent=createEuropeRuntimeReader({credentials:{accessKeyId:'fixture-key',secretAccessKey:'fixture-secret'},
  pause:async()=>assert.fail('permanent response must not pause'),fetcher:async()=>{calls++;return new Response('forbidden',{status:403});}});
 await assert.rejects(permanent(request),/object_metadata/);assert.equal(calls,1);

 calls=0;authority=0;const lost=createEuropeRuntimeReader({credentials:{accessKeyId:'fixture-key',secretAccessKey:'fixture-secret'},
  assertAuthority:async()=>++authority===1,pause:async()=>assert.fail('authority loss must stop before pause'),
  fetcher:async()=>{calls++;throw Error('reset');}});
 await assert.rejects(lost(request),/authority/);assert.equal(calls,1);
});

test('legacy contexts ignore even an invalid unsealed memory file; sealed contexts reject tampered bytes, duplicates and symlinks',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'management-sealed-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const file='data/'+KEY,filename=path.join(root,file);await fs.mkdir(path.dirname(filename),{recursive:true});
 await fs.writeFile(filename,'PRIVATE_UNSEALED_NOT_JSON');
 assert.deepEqual(await readSealedManagementContext(root,{files:[]}),empty());
 const raw=bytes(knowledge()),entry={file,bytes:raw.length,sha256:hash(raw)};await fs.writeFile(filename,raw);
 assert.deepEqual(await readSealedManagementContext(root,{files:[entry]}),knowledge());
 await assert.rejects(readSealedManagementContext(root,{files:[entry,entry]}),/binding/);
 await assert.rejects(readSealedManagementContext(root,{files:[{...entry,sha256:'0'.repeat(64)}]}),/changed/);
 await fs.appendFile(filename,' ');await assert.rejects(readSealedManagementContext(root,{files:[entry]}),/file/);
 await fs.unlink(filename);const target=path.join(root,'other.json');await fs.writeFile(target,raw);await fs.symlink(target,filename);
 await assert.rejects(readSealedManagementContext(root,{files:[entry]}),/file/);
});

for(const [market,,,createAdapter] of lanes.filter(row=>row[3])){
 test(market+': runtime adapter supplies one explicit sealed snapshot or legacy empty index to every admitted offer',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'management-adapter-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const label=market==='uae'?'Uae':market[0].toUpperCase()+market.slice(1),filename=path.join(root,'scripts/catalog-next/'+market+'-pricing-worker-prices.mjs');
  await fs.mkdir(path.dirname(filename),{recursive:true});
  await fs.writeFile(filename,`export const observed=[];
export const enrichAndAdmit${label}Offer=(offer)=>({offer});
export async function prepare${label}Calculation(offer,index){if(index===undefined)throw Error('unsealed_default');observed.push(index);return {...offer,managementRevision:index.revision};}
export async function freeze${label}PriceBatch(offers){return offers.map(full=>({full,projection:{...full}}));}
export const prepared${label}CityPatch=()=>({});\n`);
  const options={runtimeRoot:root,fxBatch:{receipt:{pricingAsOf:'2026-12-11T01:00:00.000Z'}},editorial:{},encyclopedia:{}};
  const worker=await import(pathToFileURL(filename).href),memory=knowledge();
  const current=await createAdapter({...options,management:memory});
  const rows=await current([{id:'first'},{id:'second'}],{cities:[]});
  assert.equal(rows[0].full.managementRevision,memory.revision);assert.deepEqual(worker.observed,[memory,memory]);
  const legacy=await createAdapter(options);await legacy([{id:'legacy'}],{cities:[]});assert.deepEqual(worker.observed[2],empty());
  await assert.rejects(createAdapter({...options,management:null}),/runtime_management_context_shape/);
 });
}

test('management projection preserves future fields but rejects an over-limit in-memory value',()=>{
 const value={...knowledge(),futureMetadata:{saved:true}};assert.equal(projectManagementKnowledge(value).body,value);
 assert.throws(()=>projectManagementKnowledge({...empty(),privatePadding:'a'.repeat(LIMIT)}),/runtime_management_context_size/);
});
