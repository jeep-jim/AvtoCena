import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import util from 'node:util';
import zlib from 'node:zlib';
import timers from 'node:timers/promises';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {prepareFixedProbeRuntime,PROFILE} from '../scripts/catalog-next/japan-drive-constant-probe-package.mjs';
import {createGuardedSeedFs,boundFixedRuntimeReport,fixedProbeRuntimeProgram} from '../scripts/catalog-next/japan-drive-constant-probe-runtime.mjs';
const nativeRoot=process.env.JAPAN_CONSTANT_PROBE_TEST_RUNTIME;
assert(nativeRoot,'JAPAN_CONSTANT_PROBE_TEST_RUNTIME must name the exact native checkout');
const prepared=await prepareFixedProbeRuntime(nativeRoot),require=createRequire(import.meta.url);
const AUTH='SYNTHETIC_AUTH_SECRET',PASSWORD='SYNTHETIC_SUPPLIER_PASSWORD',PEER='8.8.8.8';
const CONFIG='integrations/ajes/config.json',CONTROLS='catalog/operations/collection-controls-v1.json',QUOTA='catalog/operations/ajes-quota-stats.json';
const answer=()=>[{s:3,m:1,u:1,h:'cbbe95a9e18d2f995a0289d76caea0f1125a91c75ebfe2e8ebd7214c41e5b668',b:'FBFF',q:'7',l:13,c:'4142',lm:5,lz:0,ps:'GE9',pk:'LONG-GE9',di:2}];
function encrypted(password=PASSWORD){
 const iv=Buffer.alloc(12,7),key=crypto.createHash('sha256').update('ajes:'+AUTH).digest();
 const cipher=crypto.createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([cipher.update(password),cipher.final()]);
 return {encryptedPassword:[iv,cipher.getAuthTag(),body].map(value=>value.toString('base64')).join('.')};
}
function fixture(options={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'japan-fixed-native-'));
 fs.mkdirSync(path.join(directory,'data','integrations','ajes'),{recursive:true});
 if(options.seed!==undefined)fs.writeFileSync(path.join(directory,'data',CONFIG),JSON.stringify(options.seed));
 const guard=createGuardedSeedFs(fs,path,directory),calls=[];let api,controls,quotaPuts=0;
 const environment={NODE_ENV:'production',AVTOCENA_RELEASE_SHA:PROFILE.nativeSha,JSON_STORAGE_DRIVER:'object',
  YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_BUCKET:'synthetic-fixture',YC_OBJECT_STORAGE_PREFIX:'fixture',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'SYNTHETIC_ACCESS',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'SYNTHETIC_SECRET',AUTH_SECRET:AUTH,
  ...(options.environment||{})};
 const fetcher=async(input,request={})=>{
  const url=new URL(input);calls.push({url,method:request.method||'GET',headers:new Headers(request.headers),body:request.body});
  if(['http://87.242.72.57','http://78.46.90.228'].includes(url.origin)){
   assert.equal(url.searchParams.get('ip'),PEER);assert.equal(url.searchParams.get('code'),options.expectedPassword||PASSWORD);
   return options.provider?options.provider(url,request):Response.json(answer());
  }
  assert.equal(url.origin,'https://s3.regru.cloud');
  const key=decodeURIComponent(url.pathname.replace('/synthetic-fixture/fixture/',''));
  assert([CONTROLS,CONFIG,QUOTA].includes(key),'no unbound object request');
  if(key===CONTROLS)return options.controlBody?new Response(options.controlBody):Response.json(controls,{headers:{etag:'"controls"'}});
  if(key===CONFIG)return options.missingConfig?new Response('',{status:404}):Response.json(options.config??encrypted(),{headers:{etag:'"config"'}});
  if(request.method==='PUT'){
   quotaPuts++;assert(request.headers['if-match']||request.headers['if-none-match']==='*');
   const body=JSON.parse(request.body);assert(Object.keys(body.buckets).every(value=>/^\d+$/.test(value)));
   assert.equal(body.buckets[Math.floor(Date.now()/3600000)],quotaPuts+2);
   return new Response('',{status:options.quotaConflicts>=quotaPuts?412:200});
  }
  return Response.json({buckets:{[Math.floor(Date.now()/3600000)]:quotaPuts+2}},{headers:{etag:'"quota-'+quotaPuts+'"'}});
 };
 const module={exports:{}},builtins={'node:crypto':crypto,'node:net':net,'node:util':util,'node:zlib':zlib,
  'node:fs':guard.fs,'node:path':path,'node:timers/promises':timers,'server-only':{},'geoip-country':require('geoip-country')};
 const context=vm.createContext({module,exports:module.exports,Buffer,URL,URLSearchParams,Headers,Response,ReadableStream,
  setTimeout,clearTimeout,AbortController,performance,fetch:fetcher,process:{env:environment,cwd:()=>directory,pid:12345},
  console:{log:()=>{},warn:()=>{},error:()=>{},info:()=>{}},require:name=>{assert(Object.hasOwn(builtins,name));return builtins[name];}},
  {codeGeneration:{strings:false,wasm:false}});
 new vm.Script(prepared.source).runInContext(context,{timeout:5000});api=module.exports;
 controls=api.defaultCollectionControls();controls.sources.ajes_japan_feed.enabled=options.enabled!==false;
 return {api,guard,calls,directory,environment,controls,
  run:async()=>JSON.parse(JSON.stringify(await api.runFixedProbe(PEER,{assertFilesystemSafe:guard.assertClean,filesystemCounters:guard.counters}))),
  clean:()=>fs.rmSync(directory,{recursive:true,force:true})};
}

test('runtime package imports the pinned native settings, control, quota and routing without source-cache runtime',()=>{
 assert.equal(prepared.audit.nativeSha,PROFILE.acceptedServingRuntime);assert.equal(prepared.audit.moduleCount,91);
 for(const file of ['data.ts','catalog/ajes-settings.ts','catalog/collection-controls.ts','catalog/ajes-quota.ts','catalog/ajes-routing.ts']){
  assert(prepared.manifest.some(row=>row.file==='apps/web/lib/'+file&&row.origin==='exact-native-git'));
 }
 assert(!prepared.manifest.some(row=>/ajes-runtime|ajes-query-cache|ajes-source-details/.test(row.file)));
 assert.equal(prepared.audit.providerRequests,0);assert.equal(prepared.audit.credentialReads,0);
 assert.match(fixedProbeRuntimeProgram(prepared.source),/__constantProbeProcessBudgetMs/);
});
test('actual native encrypted password, switches, geo routing and CAS share the one fixed request',async()=>{
 const f=fixture();try{
  const report=boundFixedRuntimeReport(await f.run());assert.equal(report.passed,true);assert.equal(report.counters.providerRequests,1);
  assert.equal(report.counters.storageGetRequests,3);assert.equal(report.counters.storagePutRequests,1);
  assert.equal(report.counters.usageReservationCalls,1);assert.equal(report.counters.usageCasAttempts,1);assert.equal(report.counters.usageCasConfirmed,1);
  assert.equal(report.counters.seedConfigReads,0);assert.equal(report.counters.providerBodyBytesExact,true);
  const provider=f.calls.filter(row=>row.url.protocol==='http:');assert.equal(provider.length,1);assert.equal(provider[0].url.origin,'http://78.46.90.228');
  assert.doesNotMatch(JSON.stringify(report),/SYNTHETIC|8\.8\.8\.8|http:|encryptedPassword|buckets|select count/);
  const before=f.calls.length,second=boundFixedRuntimeReport(await f.run());assert.equal(second.reason,'already_attempted');assert.equal(f.calls.length,before);
 }finally{f.clean();}
});
test('ordinary quota CAS conflict retries use native clock and finish before the single provider request',async()=>{
 const f=fixture({quotaConflicts:1});try{
  const report=boundFixedRuntimeReport(await f.run());assert.equal(report.passed,true);assert.equal(report.counters.usageCasAttempts,2);
  assert.equal(report.counters.usageCasConfirmed,1);assert.equal(report.counters.storagePutRequests,2);assert.equal(report.counters.providerRequests,1);
 }finally{f.clean();}
});
test('owner disabled, corrupt encrypted settings and exhausted CAS refuse without a provider request',async()=>{
 for(const options of [{enabled:false},{config:{encryptedPassword:'bad'}},{quotaConflicts:8}]){
  const f=fixture(options);try{
   const report=boundFixedRuntimeReport(await f.run());assert.equal(report.completed,false);assert.equal(report.counters.providerRequests,0);
   assert.equal(f.calls.filter(row=>row.url.protocol==='http:').length,0);
   if(options.enabled===false){assert.equal(report.reason,'source_disabled');assert.equal(report.counters.storageGetRequests,1);assert.equal(report.counters.usageCasAttempts,0);}
   if(options.quotaConflicts)assert.equal(report.reason,'quota_busy');
  }finally{f.clean();}
 }
});
test('missing object preserves the native one-file seed selection and environment fallback',async()=>{
 for(const options of [{missingConfig:true,seed:encrypted('SYNTHETIC_SEED_PASSWORD'),expectedPassword:'SYNTHETIC_SEED_PASSWORD'},
  {missingConfig:true,environment:{AJES_API_PASSWORD:PASSWORD}}]){
  const f=fixture(options);try{
   const report=boundFixedRuntimeReport(await f.run());assert.equal(report.passed,true);
   assert.equal(report.counters.seedConfigReads,options.seed?1:0);
  }finally{f.clean();}
 }
});
test('an unsupported seed symlink cannot silently select a different environment password',async()=>{
 const f=fixture({missingConfig:true,environment:{AJES_API_PASSWORD:PASSWORD}});try{
  const other=path.join(f.directory,'private-other.json');fs.writeFileSync(other,JSON.stringify(encrypted()));
  fs.symlinkSync(other,path.join(f.directory,'data',CONFIG));
  const report=boundFixedRuntimeReport(await f.run());assert.equal(report.completed,false);assert.equal(report.reason,'scope_refused');
  assert(report.counters.blockedFilesystemAttempts>0);assert.equal(report.counters.providerRequests,0);assert.equal(report.counters.usageCasAttempts,0);
 }finally{f.clean();}
});
test('peer refusal and HTTP refusal preserve one provider attempt and the already charged usage write',async()=>{
 for(const provider of [()=>new Response('bot2 '+PASSWORD),()=>new Response('PRIVATE '+PASSWORD,{status:429})]){
  const f=fixture({provider});try{
   const report=boundFixedRuntimeReport(await f.run());assert.equal(report.completed,false);assert.equal(report.counters.providerRequests,1);
   assert.equal(report.counters.usageCasConfirmed,1);assert(['visitor_restricted','provider_http'].includes(report.reason));
   assert.doesNotMatch(JSON.stringify(report),/SYNTHETIC|PRIVATE|http:\/\//);
  }finally{f.clean();}
 }
});
test('invalid installed identity or local storage never reaches controls, credentials or quota',async()=>{
 for(const environment of [{AVTOCENA_RELEASE_SHA:'0'.repeat(40)},{JSON_STORAGE_DRIVER:'local'},{NODE_ENV:'development'}]){
  const f=fixture({environment});try{
   const report=boundFixedRuntimeReport(await f.run());assert.equal(report.reason,'runtime_binding');assert.equal(f.calls.length,0);
  }finally{f.clean();}
 }
});
test('oversize settings retain a truthful bounded byte count and never reach the provider',async()=>{
 const f=fixture({controlBody:'x'.repeat(512*1024+1)});try{
  const report=boundFixedRuntimeReport(await f.run());assert.equal(report.completed,false);assert.equal(report.reason,'scope_refused');
  assert.equal(report.counters.storageGetRequests,1);assert.equal(report.counters.storageResponseBytes,512*1024+1);
  assert.equal(report.counters.storageResponseBytesExact,false);assert.equal(report.counters.providerRequests,0);
 }finally{f.clean();}
});
test('seed adapter rejects writes, cache paths and oversize configuration while retaining bounded ordinary reads',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'japan-fixed-seed-'));
 try{
  fs.mkdirSync(path.join(directory,'data','integrations','ajes'),{recursive:true});
  const target=path.join(directory,'data',CONFIG);fs.writeFileSync(target,'{}');
  const guard=createGuardedSeedFs(fs,path,directory);
  assert.equal(await guard.fs.promises.readFile(target,'utf8'),'{}');
  assert.throws(()=>guard.fs.existsSync(path.join(directory,'data','catalog','source-cache')));
  assert.throws(()=>guard.fs.writeFileSync(target,'changed'));assert.equal(fs.readFileSync(target,'utf8'),'{}');
  fs.writeFileSync(target,'x'.repeat(65537));await assert.rejects(guard.fs.promises.readFile(target,'utf8'));
  assert.throws(guard.assertClean);assert.equal(guard.counters().seedConfigReads,1);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
test('fixed output rejects private text, false write counters and unproved successful scope',async()=>{
 const f=fixture();try{
  const original=await f.run();boundFixedRuntimeReport(original);
  for(const mutate of [r=>{r.private=PASSWORD;},r=>{r.checks.sql=PASSWORD;},r=>{r.counters.usageCasConfirmed=0;},
   r=>{r.counters.providerRequests=0;},r=>{r.sharedInstalledProcessCooldown=true;},r=>{r.sourceCacheReads=1;}]){
   const changed=structuredClone(original);mutate(changed);assert.throws(()=>boundFixedRuntimeReport(changed));
  }
 }finally{f.clean();}
});
test('actual Node watchdog exits an unresolved probe with bounded unknown-outcome metadata',()=>{
 const source='globalThis.fetch=()=>{throw Error("NO_NETWORK");};module.exports.runFixedProbe=()=>new Promise(()=>{});';
 const program="const __constantProbeSshPeer='8.8.8.8';const __constantProbeProcessBudgetMs=1000;\n"+fixedProbeRuntimeProgram(source);
 const child=spawnSync(process.execPath,['--no-addons','-'],{input:program,encoding:'utf8',timeout:4000,maxBuffer:16384,
  env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1'}});
 assert.equal(child.error,undefined);assert.equal(child.status,1);assert.equal(child.stderr,'');assert(child.stdout.endsWith('\n'));
 const value=boundFixedRuntimeReport(JSON.parse(child.stdout));assert.equal(value.reason,'process_deadline');
 assert.equal(value.providerRequests,null);assert.equal(value.usageWritesMayHaveOccurred,true);
});
