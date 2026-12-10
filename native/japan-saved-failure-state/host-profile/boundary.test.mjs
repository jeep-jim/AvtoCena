import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {reviewSavedFailureObservation} from './package.mjs';
import {boundSavedFailureRuntimeReport,assertReviewedSavedFailureBinding,executeSavedFailureObservation} from './runner.mjs';
import {createDeniedFilesystem} from './filesystem-guard.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const nativeRoot=process.env.JAPAN_SAVED_FAILURE_TEST_RUNTIME||fileURLToPath(new URL('../../native/',import.meta.url));
const preparedPromise=reviewSavedFailureObservation(nativeRoot);
const hash=value=>createHash('sha256').update(value).digest('hex');
const fixtureRecord=(extra={})=>({table:'stats',kind:'list',page:1,pageSize:48,outcome:'visitor_restricted',
 startedAt:'2026-12-10T04:33:40.000Z',finishedAt:'2026-12-10T04:33:47.000Z',httpStatus:403,providerCode:'bot123',
 sql:'SELECT private_source_value FROM stats',clientIp:'192.0.2.19',endpoint:'https://private.invalid/token',
 providerBody:'PRIVATE_BODY',credentials:'PRIVATE_CREDENTIAL',...extra});
function childProgram(prepared,prefix='',extraEnv={}){
 return spawnSync(process.execPath,['--no-addons','-'],{cwd:nativeRoot,env:{PATH:process.env.PATH,...extraEnv},
  input:Buffer.concat([Buffer.from("const __savedFailureSshPeer='192.0.2.44';const __savedFailureProcessBudgetMs=10000;\n"+prefix+'\n'),prepared.program]),
  encoding:'utf8',maxBuffer:16384,timeout:12000});
}
function parseChild(child){assert.equal(child.stderr,'');assert.ok([0,1].includes(child.status),`child status ${child.status}`);return JSON.parse(child.stdout);}

test('dormant exact-native program refuses before I/O; invocation, output and filesystem boundaries are closed',async()=>{
 const prepared=await preparedPromise;
 assert.equal(prepared.audit.moduleCount,5);
 assert.deepEqual(prepared.manifest.filter(row=>row.origin==='exact-native-git').map(row=>row.file),
  ['/native/apps/web/lib/catalog-projection-parts.ts','/native/apps/web/lib/data.ts']);
 const value=parseChild(childProgram(prepared));
 assert.equal(value.reason,prepared.profile.executionEnabled?'runtime_binding':'profile_pending');
 assert.equal(value.counters.providerRequests,0);assert.equal(value.counters.storageReads,0);
 assert.deepEqual(boundSavedFailureRuntimeReport(value,prepared),value);
 if(!prepared.profile.executionEnabled)assert.throws(()=>assertReviewedSavedFailureBinding(prepared),/permission_pending/);
 for(const mutate of [v=>v.sql='forbidden',v=>v.reason='private_reason',v=>v.counters.providerRequests=1,v=>v.counters.quotaReservations=1]){
  const bad=structuredClone(value);mutate(bad);assert.throws(()=>boundSavedFailureRuntimeReport(bad,prepared),/runtime_schema/);
 }
 let opened=false;
 const refused=await executeSavedFailureObservation({runtimeRoot:nativeRoot,environment:{GITHUB_EVENT_NAME:'workflow_dispatch'},
  openSsh:async()=>{opened=true;throw Error('unexpected');}});
 assert.equal(refused.errorCode,'invocation_invalid');assert.equal(refused.providerRequests,0);assert.equal(opened,false);
 const guard=createDeniedFilesystem(fs);
 assert.throws(()=>guard.fs.readFileSync('/private','utf8'),/filesystem_scope/);
 assert.throws(()=>guard.fs.promises.writeFile('/private','no'),/filesystem_scope/);
 assert.throws(()=>guard.assertClean(),/filesystem_scope/);
 assert.deepEqual(guard.counters(),{filesystemReads:0,filesystemWrites:0,blockedFilesystemAttempts:2});
});

test('saved metadata projection hashes private bytes and exactly computes the existing TTL without exporting values',async()=>{
 const prepared=await preparedPromise,require=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',prepared.source)(name=>name==='server-only'?{}:require(name),module,module.exports);
 const project=module.exports.projectSavedFailure;
 const row=fixtureRecord(),body=Buffer.from(JSON.stringify(row));
 const at='2026-12-10T04:38:46.999Z',value=project('latest_stats',row,body,at);
 assert.equal(value.schemaValid,true);assert.equal(value.recordSha256,hash(body));assert.equal(value.sqlSha256,hash(row.sql));
 assert.equal(value.sqlBytes,Buffer.byteLength(row.sql));assert.equal(value.ageMs,299999);assert.equal(value.ttlMs,300000);
 assert.equal(value.expiresAt,'2026-12-10T04:38:47.000Z');assert.equal(value.active,true);
 assert.equal(project('latest_stats',row,body,'2026-12-10T04:38:47.000Z').active,false);
 const output=JSON.stringify(value);
 for(const secret of [row.sql,row.clientIp,row.endpoint,row.providerBody,row.credentials])assert.equal(output.includes(secret),false);
 const other=fixtureRecord({kind:'count',outcome:'PRIVATE_OUTCOME',providerCode:'PRIVATE_CODE',finishedAt:'2026-12-10T04:33:47.1Z'});
 const projected=project('stats_count',other,Buffer.from(JSON.stringify(other)),'2026-12-10T04:34:17.100Z');
 assert.equal(projected.outcome,'other');assert.equal(projected.providerCode,null);assert.equal(projected.ttlMs,30000);
 assert.equal(projected.finishedAt,'2026-12-10T04:33:47.100Z');assert.equal(projected.active,false);
 const future=project('latest_stats',row,body,'2026-12-10T04:33:46.999Z');
 assert.equal(future.ageMs,-1);assert.equal(future.active,null);
 const invalid=fixtureRecord({finishedAt:'2026-02-31T04:33:47Z'});
 const invalidResult=project('latest_stats',invalid,Buffer.from(JSON.stringify(invalid)),at);
 assert.equal(invalidResult.schemaValid,false);assert.equal(invalidResult.finishedAt,null);assert.equal(invalidResult.ttlMs,null);
 assert.equal(project('stats_count',row,body,at).schemaValid,false);
 assert.equal(project('latest_stats',[row],body,at).schemaValid,false);
 assert.throws(()=>project('latest_stats',row,Buffer.alloc(65537),at),/projection_input/);
});

test('actual native storage is restricted to two fixed GETs, cancels rejected streams and never retries or exports raw content',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'saved-failure-fixture-'));
 try{
  const files=['runtime.ts','failure-projection.ts','host-profile/profile.template.json','host-profile/package.mjs',
   'host-profile/runtime-program.mjs','host-profile/filesystem-guard.mjs','host-profile/host-contract.template.py','host-profile/runtime-report-validation.py'];
  for(const file of files){fs.mkdirSync(path.dirname(path.join(directory,file)),{recursive:true});fs.copyFileSync(path.join(root,file),path.join(directory,file));}
  const profile=JSON.parse(fs.readFileSync(path.join(directory,'host-profile/profile.template.json'),'utf8'));
  profile.executionEnabled=true;profile.acceptedImageId='sha256:'+'a'.repeat(64);profile.acceptedReceiptSha256='b'.repeat(64);
  fs.writeFileSync(path.join(directory,'host-profile/profile.template.json'),JSON.stringify(profile));
  const {reviewSavedFailureObservation:fixtureBuild}=await import(pathToFileURL(path.join(directory,'host-profile/package.mjs')).href);
  const prepared=await fixtureBuild(nativeRoot);
  const environment={NODE_ENV:'production',AVTOCENA_RELEASE_SHA:profile.nativeSha,JSON_STORAGE_DRIVER:'object',
   YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_BUCKET:'fixture-bucket',
   YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',
   YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'fixture-secret'};
  for(const scenario of ['success','missing','invalid_json','http_error','redirect','declared_oversize','chunk_oversize']){
   const prefix=`
const __scenario=${JSON.stringify(scenario)},__requests=[],__signals=[];let __cancelled=0;
const __privateRow=${JSON.stringify(fixtureRecord())};
globalThis.fetch=async(input,options)=>{
 const url=String(input),index=__requests.length;__requests.push([url,options.method]);__signals.push(options.signal);
 const expected='https://s3.regru.cloud/fixture-bucket/migration-staging/full-20261011/'+(index===0?'integrations/ajes/catalog-failure-stats.json':'integrations/ajes/catalog-failure-pages/stats-count.json');
 if(index>1||url!==expected||options.method!=='GET'||options.body!=null||options.redirect!=='error')throw Error('unexpected_fixture_request');
 if(index===0&&__scenario==='missing')return new Response('',{status:404});
 if(index===0&&__scenario==='invalid_json')return new Response('{',{status:200});
 if(index===0&&['http_error','redirect','declared_oversize','chunk_oversize'].includes(__scenario)){
  const body=new ReadableStream({start(c){if(__scenario==='chunk_oversize')c.enqueue(new Uint8Array(65537));},cancel(){__cancelled++;}});
  const response=new Response(body,{status:__scenario==='http_error'?503:200,headers:__scenario==='declared_oversize'?{'content-length':'65537'}:{}});
  if(__scenario==='redirect')Object.defineProperty(response,'url',{value:'https://different.invalid/'});
  return response;
 }
 return new Response(JSON.stringify({...__privateRow,kind:index===0?'list':'count'}),{status:200});
};
const __write=process.stdout.write.bind(process.stdout);
process.stdout.write=(raw,...args)=>{
 const parsed=JSON.parse(String(raw));
 if(parsed.kind==='japan-saved-failure-runtime-v1'){
  if(__requests.length!==2)process.exit(91);
  const cancelExpected=['http_error','redirect','declared_oversize','chunk_oversize'].includes(__scenario);
  if(cancelExpected&&(__cancelled!==1||!__signals[0].aborted))process.exit(92);
 }
 return __write(raw,...args);
};`;
   const child=childProgram(prepared,prefix,environment),value=parseChild(child);
   assert.deepEqual(boundSavedFailureRuntimeReport(value,prepared),value);
   assert.equal(value.counters.storageReads,2);assert.equal(value.counters.providerRequests,0);
   assert.equal(value.counters.quotaReservations,0);assert.equal(value.counters.storageWrites,0);assert.equal(value.counters.objectListings,0);
   assert.equal(value.counters.blockedIoAttempts,0);assert.equal(value.counters.blockedFilesystemAttempts,0);
   assert.equal(value.records[1].schemaValid,true);
   assert.equal(value.completed,['success','missing'].includes(scenario));
   if(scenario==='success')assert.equal(value.records[0].schemaValid,true);
   if(scenario==='missing')assert.equal(value.records[0].present,false);
   if(scenario==='invalid_json')assert.equal(value.records[0].readError,'record_invalid');
   if(scenario==='http_error')assert.equal(value.records[0].readError,'storage_status');
   if(scenario==='redirect')assert.equal(value.records[0].readError,'scope_refused');
   if(scenario.endsWith('oversize'))assert.equal(value.records[0].readError,'response_too_large');
   if(scenario==='chunk_oversize'){
    assert.equal(value.records[0].readBytes,65537);assert.ok(value.counters.wireBytes>=65537);
    assert.equal(value.counters.acceptedBytes,value.records[1].readBytes);
   }
   const serialized=JSON.stringify(value);
   for(const secret of ['private_source_value','192.0.2.19','PRIVATE_BODY','PRIVATE_CREDENTIAL','fixture-secret','fixture-key'])assert.equal(serialized.includes(secret),false);
   if(scenario==='success')for(const mutate of [
    v=>v.records[0].rawSql='forbidden',v=>v.records[0].providerCode='private_code',v=>v.records[0].ttlMs=1,
    v=>v.records[0].active=!v.records[0].active,v=>v.records[0].recordSha256='not-a-hash',v=>v.counters.acceptedBytes=131073,
   ]){
    const changed=structuredClone(value);mutate(changed);assert.throws(()=>boundSavedFailureRuntimeReport(changed,prepared),/runtime_schema/);
   }
  }
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('fixed host lock, peer, ingress, container and health guards retain their reviewed implementations',()=>{
 const base=JSON.parse(fs.readFileSync(path.join(root,'host-profile/host-base.json'),'utf8'));
 const code="import ast,hashlib,json,sys;v=json.load(sys.stdin);t=ast.parse(v['source']);out={};\nfor n in t.body:\n if isinstance(n,(ast.FunctionDef,ast.ClassDef)):\n  if isinstance(n,ast.ClassDef):\n   for m in n.body:\n    if isinstance(m,ast.FunctionDef):out[n.name+'.'+m.name]=hashlib.sha256(ast.get_source_segment(v['source'],m).encode()).hexdigest()\n  else:out[n.name]=hashlib.sha256(ast.get_source_segment(v['source'],n).encode()).hexdigest()\nprint(json.dumps(out))";
 const child=spawnSync('/usr/bin/python3',['-I','-B','-c',code],{input:JSON.stringify({source:fs.readFileSync(path.join(root,'host-profile/host-contract.template.py'),'utf8')}),encoding:'utf8'});
 assert.equal(child.status,0);const actual=JSON.parse(child.stdout);
 assert.ok(Object.keys(base.preservedSourceSha256).length>=12);
 for(const [name,expected]of Object.entries(base.preservedSourceSha256))assert.equal(actual[name],expected,name);
});
