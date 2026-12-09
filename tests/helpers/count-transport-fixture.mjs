import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import util from 'node:util';
import zlib from 'node:zlib';
import timers from 'node:timers/promises';
import asyncHooks from 'node:async_hooks';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {prepareFixedCountFactory,PROFILE} from '../../scripts/catalog-next/japan-count-transport-package.mjs';
import {createGuardedSeedFs,boundFixedRuntimeReport} from '../../scripts/catalog-next/japan-count-transport-runtime.mjs';
const native=process.env.JAPAN_COUNT_TRANSPORT_TEST_RUNTIME;
assert(native,'JAPAN_COUNT_TRANSPORT_TEST_RUNTIME must name the exact native checkout');
export const prepared=await prepareFixedCountFactory(native);
const require=createRequire(import.meta.url);
export const AUTH='SYNTHETIC_AUTH_SECRET',PASSWORD='SYNTHETIC_SUPPLIER_PASSWORD',PEER='8.8.8.8';
export const CONFIG='integrations/ajes/config.json',CONTROLS='catalog/operations/collection-controls-v1.json',QUOTA='catalog/operations/ajes-quota-stats.json';
export const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
export function encrypted(password=PASSWORD){
 const iv=Buffer.alloc(12,7),key=crypto.createHash('sha256').update('ajes:'+AUTH).digest();
 const cipher=crypto.createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([cipher.update(password),cipher.final()]);
 return {encryptedPassword:[iv,cipher.getAuthTag(),body].map(value=>value.toString('base64')).join('.')};
}
export function fixture(options={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'japan-count-transport-'));
 fs.mkdirSync(path.join(directory,'data','integrations','ajes'),{recursive:true});
 if(options.seed!==undefined)fs.writeFileSync(path.join(directory,'data',CONFIG),JSON.stringify(options.seed));
 const guard=createGuardedSeedFs(fs,path,directory),calls=[];let api,controls,quotaPuts=0,configurationReads=0;
 const environment={NODE_ENV:'production',AVTOCENA_RELEASE_SHA:PROFILE.nativeSha,JSON_STORAGE_DRIVER:'object',
  YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_BUCKET:'synthetic-fixture',YC_OBJECT_STORAGE_PREFIX:'fixture',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'SYNTHETIC_ACCESS',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'SYNTHETIC_SECRET',AUTH_SECRET:AUTH,
  ...(options.environment||{})};
 const fetcher=async(input,request={})=>{
  const url=new URL(input),method=request.method||'GET';calls.push({url,method,headers:new Headers(request.headers),body:request.body});
  if(['http://87.242.72.57','http://78.46.90.228'].includes(url.origin)){
   assert.equal(url.searchParams.get('ip'),PEER);assert.equal(url.searchParams.get('code'),options.expectedPassword||PASSWORD);
   assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');
   const sql=method==='POST'?new URLSearchParams(request.body).get('sql'):url.searchParams.get('sql');
   assert.equal(hash(sql),api.transportQueryMetadata().querySha256);
   if(method==='POST'){
    assert.equal(url.searchParams.has('sql'),false);assert.deepEqual([...new URLSearchParams(request.body).keys()],['sql']);
    assert.equal(new Headers(request.headers).get('content-type'),'application/x-www-form-urlencoded;charset=UTF-8');
   }else{assert.equal(method,'GET');assert.equal(request.body,undefined);}
   return options.provider?options.provider({method,url,request,calls}):Response.json([{'count(*)':method==='POST'?(options.postTotal??101):101}]);
  }
  assert.equal(url.origin,'https://s3.regru.cloud');
  const key=decodeURIComponent(url.pathname.replace('/synthetic-fixture/fixture/',''));assert([CONTROLS,CONFIG,QUOTA].includes(key));
  if(key===CONTROLS)return options.controlBody?new Response(options.controlBody):Response.json(controls,{headers:{etag:'"controls"'}});
  if(key===CONFIG){configurationReads++;return options.missingConfig?new Response('',{status:404}):Response.json(
   options.config??encrypted(options.rotatePassword&&configurationReads>1?'SYNTHETIC_ROTATED':PASSWORD),{headers:{etag:'"config"'}});}
  if(method==='PUT'){
   quotaPuts++;assert(request.headers['if-match']||request.headers['if-none-match']==='*');
   const body=JSON.parse(request.body),hour=Math.floor(Date.now()/3600000);assert(Object.keys(body.buckets).every(v=>/^\d+$/.test(v)));
   assert.equal(body.buckets[hour],quotaPuts+2);
   return new Response('',{status:options.quotaConflicts>=quotaPuts||options.quotaConflictFrom<=quotaPuts?412:200});
  }
  return Response.json({buckets:{[Math.floor(Date.now()/3600000)]:quotaPuts+2}},{headers:{etag:'"quota-'+quotaPuts+'"'}});
 };
 const module={exports:{}},builtins={'node:crypto':crypto,'node:net':net,'node:util':util,'node:zlib':zlib,'node:assert/strict':assert,
  'node:fs':guard.fs,'node:path':path,'node:timers/promises':timers,'node:async_hooks':asyncHooks,'server-only':{},'geoip-country':require('geoip-country')};
 const context=vm.createContext({module,exports:module.exports,Buffer,URL,URLSearchParams,Headers,Response,ReadableStream,
  setTimeout,clearTimeout,AbortController,performance,fetch:fetcher,process:{env:environment,cwd:()=>directory,pid:12345},
  console:{log:()=>{},warn:()=>{},error:()=>{},info:()=>{}},require:name=>{assert(Object.hasOwn(builtins,name),name);return builtins[name];}},
  {codeGeneration:{strings:false,wasm:false}});
 new vm.Script(prepared.source).runInContext(context,{timeout:5000});api=module.exports;
 controls=api.defaultCollectionControls();controls.sources.ajes_japan_feed.enabled=options.enabled!==false;
 return {api,guard,calls,directory,controls,environment,
  run:async()=>JSON.parse(JSON.stringify(await api.runFixedCount(PEER,{assertFilesystemSafe:guard.assertClean,filesystemCounters:guard.counters}))),
  validate:value=>boundFixedRuntimeReport(value),clean:()=>fs.rmSync(directory,{recursive:true,force:true})};
}
