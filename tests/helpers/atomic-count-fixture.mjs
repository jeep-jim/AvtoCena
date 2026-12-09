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
import {prepareFixedCountFactory,PROFILE} from '../../scripts/catalog-next/japan-drive-atomic-count-package.mjs';
import {createGuardedCountFs,boundFixedRuntimeReport} from '../../scripts/catalog-next/japan-drive-atomic-count-runtime.mjs';

const nativeRoot=process.env.JAPAN_ATOMIC_COUNT_TEST_RUNTIME;
assert(nativeRoot,'JAPAN_ATOMIC_COUNT_TEST_RUNTIME must name the exact native checkout');
export const prepared=await prepareFixedCountFactory(nativeRoot);
const require=createRequire(import.meta.url);
export const AUTH='SYNTHETIC_AUTH_SECRET',PASSWORD='SYNTHETIC_SUPPLIER_PASSWORD',PEER='8.8.8.8';
export const CONFIG='integrations/ajes/config.json',CONTROLS='catalog/operations/collection-controls-v1.json';
export const QUOTA='catalog/operations/ajes-quota-stats.json',EDITORIAL='catalog-editorial/current.json';
export const REQUIRED=['ID','YEAR','FINISH','STATUS','AUCTION_TYPE','MARKA_NAME','MODEL_NAME','GRADE','PRIV','KUZOV'];
export const OPTIONAL=['BODY_TYPE','VEHICLE_CATEGORY'];
export const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
export function encrypted(password=PASSWORD){
 const iv=Buffer.alloc(12,7),key=crypto.createHash('sha256').update('ajes:'+AUTH).digest();
 const cipher=crypto.createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([cipher.update(password),cipher.final()]);
 return {encryptedPassword:[iv,cipher.getAuthTag(),body].map(value=>value.toString('base64')).join('.')};
}
export const witnesses=()=>({ws:3,wm:1,wu:1,wh:'cbbe95a9e18d2f995a0289d76caea0f1125a91c75ebfe2e8ebd7214c41e5b668',
 wb:'FBFF',wq:'7',wl:13,wc:'4142',wlm:5,wlz:0,wps:'GE9',wpk:'LONG-GE9',wdi:2});

/** Real native Git sources, encrypted settings, object storage/CAS adapter,
 * source-cache reader and compiled SQL decoder; all IO ends in synthetic data. */
export function fixture(options={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'japan-atomic-native-'));
 fs.mkdirSync(path.join(directory,'data','integrations','ajes'),{recursive:true});
 fs.mkdirSync(path.join(directory,'data','knowledge','encyclopedia'),{recursive:true});
 const models=options.models??{},index={version:1,digest:hash(JSON.stringify(models)),manifestDigest:hash('fixture'),createdAt:new Date().toISOString(),models};
 const indexBytes=Buffer.from(JSON.stringify(index)),indexBinding={digest:index.digest,rawSha256:hash(indexBytes),bytes:indexBytes.length};
 const indexPath=path.join(directory,'data','knowledge','encyclopedia','calculation-v1.json');
 fs.writeFileSync(indexPath,indexBytes);
 if(options.seed!==undefined)fs.writeFileSync(path.join(directory,'data',CONFIG),JSON.stringify(options.seed));
 const guard=createGuardedCountFs(fs,path,crypto,directory,indexBinding),calls=[],cacheKeys=new Map();
 let api,controls,quotaPuts=0,editorialReads=0,compiled;
 const editorial=options.editorial??{revision:'fixture-revision',entries:{}};
 const fields=options.fields??[...REQUIRED,...(options.legacy?[]:OPTIONAL)];
 const environment={NODE_ENV:'production',AVTOCENA_RELEASE_SHA:PROFILE.nativeSha,JSON_STORAGE_DRIVER:'object',
  YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_BUCKET:'synthetic-fixture',YC_OBJECT_STORAGE_PREFIX:'fixture',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'SYNTHETIC_ACCESS',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'SYNTHETIC_SECRET',AUTH_SECRET:AUTH,
  ...(options.environment||{})};
 const answer=(changes={})=>[{s:100,m:37,u:0,vi:100,di:100,h:compiled.metadata.constantsSha256,ud:0,ub:0,um:0,...witnesses(),...changes}];
 const fetcher=async(input,request={})=>{
  const url=new URL(input);calls.push({url,method:request.method||'GET',headers:new Headers(request.headers),body:request.body});
  if(['http://87.242.72.57','http://78.46.90.228'].includes(url.origin)){
   assert.equal(url.searchParams.get('ip'),PEER);assert.equal(url.searchParams.get('code'),options.expectedPassword||PASSWORD);
   assert.equal(request.method,'POST');assert.equal(url.searchParams.has('sql'),false);
   assert.equal(new Headers(request.headers).get('content-type'),'application/x-www-form-urlencoded;charset=UTF-8');
   const form=new URLSearchParams(request.body);assert.deepEqual([...form.keys()],['sql']);
   assert.equal(hash(form.get('sql')),compiled.metadata.queryHash);
   if(options.mutateIndexAtProvider)fs.writeFileSync(indexPath,Buffer.from(indexBytes).fill(32,0,1));
   return options.provider?options.provider({url,request,answer,indexBinding}):Response.json(answer());
  }
  assert.equal(url.origin,'https://s3.regru.cloud');
  const key=decodeURIComponent(url.pathname.replace('/synthetic-fixture/fixture/',''));
  assert([CONTROLS,CONFIG,QUOTA,EDITORIAL,...cacheKeys.keys()].includes(key),'no unbound object request');
  if(key===CONTROLS)return options.controlBody?new Response(options.controlBody):Response.json(controls,{headers:{etag:'"controls"'}});
  if(key===CONFIG)return options.missingConfig?new Response('',{status:404}):Response.json(options.config??encrypted(),{headers:{etag:'"config"'}});
  if(key===EDITORIAL){editorialReads++;return options.missingEditorial?new Response('',{status:404}):Response.json(
   options.changedEditorial&&editorialReads===2?{...editorial,revision:'different-revision'}:editorial,{headers:{etag:'"editorial"'}});}
  if(cacheKeys.has(key)){
   const {pageSize,hash:cacheHash}=cacheKeys.get(key);
   if(options.missingSchema||options.only24&&pageSize===48)return new Response('',{status:404});
   const items=options.noAdmittedItem?[]:[{table:'stats',kind:'auction_result',id:'SYNTHETIC_LOT',make:'HONDA',model:'FIT',year:2018,status:'sold',finalPriceJpy:100000}];
   const value={schemaVersion:2,page:1,pageSize,sourceFields:fields,items,observedAt:new Date(Date.now()-(options.expiredSchema?8*86400000:0)).toISOString(),
    ...(options.legacy?{}:{sourceFieldCase:'exact-wire-v2'})};
   return Response.json({hash:options.collidingCache?'f'.repeat(64):cacheHash,value},{headers:{etag:'"schema"'}});
  }
  if(request.method==='PUT'){
   quotaPuts++;assert(request.headers['if-match']||request.headers['if-none-match']==='*');
   const body=JSON.parse(request.body);assert(Object.keys(body.buckets).every(value=>/^\d+$/.test(value)));
   assert.equal(body.buckets[Math.floor(Date.now()/3600000)],quotaPuts+2);
   return new Response('',{status:options.quotaConflicts>=quotaPuts?412:200});
  }
  return Response.json({buckets:{[Math.floor(Date.now()/3600000)]:quotaPuts+2}},{headers:{etag:'"quota-'+quotaPuts+'"'}});
 };
 const module={exports:{}},builtins={'node:crypto':crypto,'node:net':net,'node:util':util,'node:zlib':zlib,'node:assert/strict':assert,
  'node:fs':guard.fs,'node:path':path,'node:timers/promises':timers,'node:async_hooks':asyncHooks,'server-only':{},'geoip-country':require('geoip-country'),'react':require('react')};
 const context=vm.createContext({module,exports:module.exports,Buffer,URL,URLSearchParams,Headers,Response,ReadableStream,
  setTimeout,clearTimeout,AbortController,performance,fetch:fetcher,process:{env:environment,cwd:()=>directory,pid:12345},
  console:{log:()=>{},warn:()=>{},error:()=>{},info:()=>{}},require:name=>{assert(Object.hasOwn(builtins,name),name);return builtins[name];}},
  {codeGeneration:{strings:false,wasm:false}});
 new vm.Script(prepared.source).runInContext(context,{timeout:5000});api=module.exports;
 const parseNativeJson=new vm.Script('JSON.parse').runInContext(context);
 controls=api.defaultCollectionControls();controls.sources.ajes_japan_feed.enabled=options.enabled!==false;
 for(const pageSize of [48,24]){
  const sql=api.ajesSourceCacheSql(api.ajesQuery({table:'stats',drive:'awd',page:1,pageSize},index).sql);
  const location=api.ajesQueryCacheLocation(sql);cacheKeys.set(location.key,{pageSize,hash:location.hash});
 }
 const metadata={fields,caseEvidence:options.legacy?'legacy-folded-v1':'exact-wire-v2',nativeAdmissionObserved:!options.noAdmittedItem};
 compiled=api.prepareAjesAtomicDiagnosticPlan({snapshot:{calculationIndex:index,editorial},sourceFields:metadata,
  runtimeSha:PROFILE.nativeSha,evidenceEpoch:'a'.repeat(64),sourceReviewSha256:api.ATOMIC_DIAGNOSTIC_POLICY.sourceReviewSha256});
 const policy={...api.ATOMIC_DIAGNOSTIC_POLICY,executionEnabled:options.permission!==false};
 return {api,prepared,guard,calls,directory,environment,controls,indexBinding,indexPath,compiled,answer,policy,cacheKeys,
  nativeJson:value=>parseNativeJson(JSON.stringify(value)),
  run:async()=>JSON.parse(JSON.stringify(await api.executeFixedAtomicCount(PEER,
   {assertFilesystemSafe:guard.assertClean,assertIndexCurrent:guard.assertIndexCurrent,filesystemCounters:guard.counters},policy,indexBinding))),
  validate:value=>boundFixedRuntimeReport(value,{indexBinding}),
  clean:()=>fs.rmSync(directory,{recursive:true,force:true})};
}
