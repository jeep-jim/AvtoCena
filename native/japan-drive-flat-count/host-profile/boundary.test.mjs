import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {reviewGroupedObservation} from './package.mjs';
import {boundGroupedRuntimeReport,executeGroupedObservation} from './runner.mjs';
import {createCurrentSnapshotFs} from './current-snapshot-fs.mjs';
const nativeRoot=process.env.JAPAN_GROUP_COUNT_TEST_RUNTIME||fileURLToPath(new URL('../../native/',import.meta.url));
const preparedPromise=reviewGroupedObservation(nativeRoot);

test('assembled native Git program stops before IO without an accepted live runtime; both report boundaries agree',async()=>{
 const prepared=await preparedPromise;
 const child=spawnSync(process.execPath,['--no-addons','-'],{cwd:nativeRoot,env:{PATH:process.env.PATH},
  input:Buffer.concat([Buffer.from("const __groupCountSshPeer='8.8.8.8';const __groupCountProcessBudgetMs=10000;\n"),prepared.program]),
  encoding:'utf8',maxBuffer:16384,timeout:15000});
 assert.equal(child.status,1);assert.equal(child.stderr,'');
 const value=JSON.parse(child.stdout);assert.equal(value.reason,prepared.profile.executionEnabled?'runtime_binding':'profile_pending');
 assert.equal(value.counters.providerRequests,0);assert.equal(value.counters.storageReads,0);assert.equal(value.counters.indexReads,0);
 assert.deepEqual(boundGroupedRuntimeReport(value,prepared),value);
 assert.throws(()=>boundGroupedRuntimeReport({...value,rawProviderText:'forbidden'},prepared),/runtime_schema/);
 assert.throws(()=>boundGroupedRuntimeReport({...value,reason:'literal provider data'},prepared),/runtime_schema/);
 let opened=false;
 const refused=await executeGroupedObservation({runtimeRoot:nativeRoot,environment:{GITHUB_EVENT_NAME:'workflow_dispatch'},openSsh:async()=>{opened=true;throw Error('unexpected');}});
 assert.equal(refused.errorCode,'invocation_invalid');assert.equal(refused.providerRequests,0);assert.equal(opened,false);
});

test('fresh local snapshot is bounded, detects changed bytes, and rejects other reads and writes',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'group-current-snapshot-'));
 try{
  const index=path.join(root,'data/knowledge/encyclopedia/calculation-v1.json');fs.mkdirSync(path.dirname(index),{recursive:true});fs.writeFileSync(index,'{"revision":1}');
  const guard=createCurrentSnapshotFs(fs,path,crypto,root);
  assert.equal(guard.fs.readFileSync(index,'utf8'),'{"revision":1}');guard.assertIndexCurrent();
  fs.writeFileSync(index,'{"revision":2}');assert.throws(()=>guard.assertIndexCurrent(),/index_changed/);
  assert.throws(()=>guard.fs.readFileSync(path.join(root,'data/private.json'),'utf8'),/filesystem_scope/);
  assert.throws(()=>guard.fs.writeFileSync(index,'no'),/filesystem_scope/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('release 142 broad AWD short-circuits the new sanctions dependency branch',async()=>{
 const prepared=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 assert.equal(prepared.audit.nativeSha,'79c53e0086323f14052233c9a30d0314c989bcba');
 assert.equal(prepared.audit.moduleCount,138);
 assert.equal(prepared.manifest.filter(row=>row.origin==='exact-native-git').length,128);
 assert.match(prepared.source,/function ajesResultFilter\(params\) \{/);
 // Expose the actual bundled native function only to this in-memory fixture.
 // The approved runtime entry and source modules remain byte-identical.
 new Function('require','module','exports',prepared.source+'\nmodule.exports.reviewFilter=ajesResultFilter;')(
  name=>name==='server-only'?{}:nativeRequire(name),module,module.exports);
 const params={market:'japan',drive:'awd',city:'Новокузнецк'},reads=[];
 const offer=new Proxy({drive:'awd',bodyType:'suv',market:'japan',make:'HONDA',model:'CR-V'},{get(target,key){
  if(key==='calculationSnapshot')throw Error('new_sanctions_branch:'+String(key));
  reads.push(key);return Reflect.get(target,key);
 }});
 const broad=module.exports.reviewFilter(params);
 assert.equal(broad.hideSanctioned,false);assert.equal(broad.matchesSanctions(offer),true);
 assert.deepEqual(reads,[]);assert.equal(broad.matches(offer),true);assert.ok(reads.includes('drive'));
 assert.throws(()=>module.exports.reviewFilter({...params,hideSanctioned:'1'}).matchesSanctions(offer),/new_sanctions_branch:/);
});

test('provider diagnostics export only finite native markers and hashes for an existing bounded body',async()=>{
 const prepared=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',prepared.source)(name=>name==='server-only'?{}:nativeRequire(name),module,module.exports);
 const {diagnoseGroupedProviderBody}=module.exports;
 const signal=new AbortController().signal;
 const syntax=await diagnoseGroupedProviderBody(Buffer.from('{"error":"SQL syntax error near PRIVATE_SOURCE_TEXT"}'),200,signal);
 assert.equal(syntax.classification,'object');assert.equal(syntax.objectError.category,'sql_invalid');assert.equal(syntax.markers.sqlSyntax,true);
 assert.equal(JSON.stringify(syntax).includes('PRIVATE_SOURCE_TEXT'),false);assert.match(syntax.decodedSha256,/^[a-f0-9]{64}$/);
 const html=await diagnoseGroupedProviderBody(Buffer.from('<!doctype html><html>Access denied PRIVATE_TOKEN</html>'),403,signal);
 assert.equal(html.classification,'non_json');assert.equal(html.html,true);assert.equal(html.markers.accessRefusal,true);
 assert.equal(JSON.stringify(html).includes('PRIVATE_TOKEN'),false);
 const ambiguous=await diagnoseGroupedProviderBody(Buffer.from('{"error":"sql notcorrect or noaccess"}'),200,signal);
 assert.equal(ambiguous.objectError.category,'sql_or_access');
 const rows=await diagnoseGroupedProviderBody(Buffer.from('[{"membership":"PRIVATE_COHORT","weight":1}]'),200,signal);
 assert.equal(rows.classification,'array');assert.equal(rows.rowCount,1);assert.equal(JSON.stringify(rows).includes('PRIVATE_COHORT'),false);
 await assert.rejects(()=>diagnoseGroupedProviderBody(Buffer.alloc(512*1024+1),200,signal),/scope_refused/);
});

test('compiler refusal metadata is a closed numeric shape and cannot conceal a supplier attempt or export keys',async()=>{
 const prepared=await preparedPromise;
 const child=spawnSync(process.execPath,['--no-addons','-'],{cwd:nativeRoot,env:{PATH:process.env.PATH},
  input:Buffer.concat([Buffer.from("const __groupCountSshPeer='8.8.8.8';const __groupCountProcessBudgetMs=10000;\n"),prepared.program]),
  encoding:'utf8',maxBuffer:16384,timeout:15000});
 assert.equal(child.status,1);assert.equal(child.stderr,'');
 const runtime=JSON.parse(child.stdout),h='a'.repeat(64),at=runtime.startedAt;
 runtime.reason='compiler_constraint_fields';runtime.scopeStable=true;
 runtime.snapshot={indexDigest:h,bytes:100,rawSha256:h,editorialRevisionSha256:h,editorialSha256:h,epoch:h};
 runtime.schema={observations:2,fieldCount:25,fieldsSha256:h,bodyTypePresent:false,vehicleCategoryPresent:false,fuelPresent:false};
 const fields=['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw','transmission',
  'drive','bodyType','engineCode','grossVehicleWeightKg','generation','chassisCode','motorPeakKw','batteryKwh','astraIdentity','other'];
 const specFields=['drive','bodyType','transmission','color','powerHp','powerDataSource','powerDataConfidence','other'];
 const structure={indexPresent:true,modelBuckets:1,facts:1,astraYearZeroBuckets:0,astraYearZeroFacts:0,ignoredAstraFacts:0,otherFacts:1,
  legacyUnsupportedConstraintFacts:1,astraUnsupportedConstraintFacts:0,otherUnsupportedConstraintFacts:1,
  editorialEntries:0,japanEditorialEntries:0,visibleJapanEditorialEntries:0,legacyUnsupportedEditorialEntries:0,
  forcedNativeEditorialEntries:0,unsupportedEditorialEntries:0,invalidDriveEntries:0,invalidBodyEntries:0,
  constraints:Object.fromEntries(fields.map(key=>[key,key==='other'?1:0])),specifications:Object.fromEntries(specFields.map(key=>[key,0]))};
 runtime.observation={version:1,kind:'japan-drive-group-count-observation-v1',runtimeSha:runtime.runtimeSha,
  startedAt:at,finishedAt:at,completed:false,passed:false,status:'refused',reason:runtime.reason,phase:'prepare',
  compilerDiagnostic:{version:1,code:'constraint_fields',guard:2,structure},query:null,exactTotal:null,sourceTotal:null,
  groupRows:null,unknownGroups:null,unknownWeight:null,knownWeight:null,observedAt:null,sourceReceipt:null,
  sourceRowsExported:0,sourceCacheWrites:0,applicationWrites:0,productionCapabilityActivated:false};
 assert.deepEqual(boundGroupedRuntimeReport(runtime,prepared),runtime);
 for(const mutate of [
  value=>{value.observation.compilerDiagnostic.structure.privateModelName='forbidden';},
  value=>{value.observation.compilerDiagnostic.structure.constraints.privateConstraint='forbidden';},
  value=>{value.observation.compilerDiagnostic.code='private-value';},
  value=>{value.observation.compilerDiagnostic.guard=4;},
  value=>{value.counters.providerRequests=1;value.counters.providerPostRequests=1;},
 ]){
  const changed=structuredClone(runtime);mutate(changed);
  assert.throws(()=>boundGroupedRuntimeReport(changed,prepared),/runtime_schema/);
 }
 const editorial=structuredClone(runtime);editorial.reason=editorial.observation.reason='compiler_editorial_specifications';
 editorial.observation.compilerDiagnostic={version:1,code:'editorial_specifications',guard:4,structure:{...structure,
  legacyUnsupportedConstraintFacts:0,otherUnsupportedConstraintFacts:0,
  editorialEntries:1,japanEditorialEntries:1,visibleJapanEditorialEntries:1,legacyUnsupportedEditorialEntries:1,
  unsupportedEditorialEntries:1,constraints:Object.fromEntries(fields.map(key=>[key,0])),
  specifications:Object.fromEntries(specFields.map(key=>[key,key==='other'?1:0]))}};
 assert.deepEqual(boundGroupedRuntimeReport(editorial,prepared),editorial);
});

test('release 142 pins, owner selection and single aggregate limits remain fixed',async()=>{
 const p=await preparedPromise;
 assert.equal(p.profile.nativeSha,'79c53e0086323f14052233c9a30d0314c989bcba');
 assert.equal(p.profile.acceptedReceiptSha256,'af5c2a2892adee2fb4c051a1e9ff7e666ae3e8a281716830e7676bc235cff63e');
 assert.equal(p.profile.acceptedImageId,'sha256:07684c0228e335fb81e4295d73fdfd8f62c406d567a8ea33fc1dedf208c9706b');
 assert.deepEqual(p.profile.selection,{market:'japan',drive:'awd',city:'Новокузнецк'});
 assert.deepEqual([p.profile.method,p.profile.table,p.profile.quotaKind],['POST','stats','count']);
 assert.deepEqual([p.profile.maxProviderAttempts,p.profile.providerFallbacks,p.profile.maxSourceMetadataReads],[1,0,2]);
 assert.deepEqual([p.profile.sourceRowsExported,p.profile.sourceCacheWrites,p.profile.applicationWrites,p.profile.hostFileWrites],[0,0,0,0]);
 assert.deepEqual([p.profile.maxEncodedSqlBytes,p.profile.maxWireBytes,p.profile.maxDecodedBytes,p.profile.maxGroupRowsIncludingRollup],[262144,524288,524288,500]);
 assert.equal(p.profile.runtimeMutation,false);
 assert.equal(p.profile.allowedStorageWrite,'catalog/operations/ajes-quota-stats.json');
 assert.equal(p.profile.writeCondition,'native-usage-CAS-only');
});

test('broad Japan drive count has a single bound aggregate and rejects unproved totals',async()=>{
 const p=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',p.source+'\nmodule.exports.review={compileJapanDriveGroupedPrototype,evaluateJapanGroupedCount,isJapanGroupedCountQuery,GROUP_OBSERVATION_REQUEST_HASH,JAPAN_GROUP_SCHEMA_SHA256,ajesQuery};')(
  name=>name==='server-only'?{}:nativeRequire(name),module,module.exports);
 const q=module.exports.review,params={market:'japan',drive:'awd',city:'Новокузнецк'};
 const snapshot={calculationIndex:{models:{}},editorial:{entries:{}}},localEpoch='a'.repeat(64);
 const sourceFields=['ID','MARKA_NAME','MODEL_NAME','YEAR','GRADE','KUZOV','ENG_V','PRIV','KPP','TIME','PW','STATUS','COLOR','AUCTION_TYPE','FINISH'];
 const binding={requestedQueryHash:q.GROUP_OBSERVATION_REQUEST_HASH,localEpoch,sourceFields,schemaContractSha256:q.JAPAN_GROUP_SCHEMA_SHA256};
 const input={table:'stats',drive:'awd'};
 const plan=q.compileJapanDriveGroupedPrototype(input,snapshot,binding);
 assert.ok(plan&&Object.isFrozen(plan)&&q.isJapanGroupedCountQuery(plan));
 assert.equal(q.isJapanGroupedCountQuery({...plan}),false);
 assert.equal(q.compileJapanDriveGroupedPrototype({...input,sql:'forbidden'},snapshot,binding),undefined);
 assert.equal(q.compileJapanDriveGroupedPrototype({...input,drive:'fwd'},snapshot,binding),undefined);
 assert.equal(q.compileJapanDriveGroupedPrototype(input,snapshot,{...binding,sourceFields:[]}),undefined);
 assert.equal(plan.sql.match(/\bselect\b/gi)?.length,1);
 assert.equal(plan.sql.match(/\bfrom\s+stats\b/gi)?.length,1);
 assert.doesNotMatch(plan.sql,/\b(?:join|union|update|insert|truncate|delete|drop|outfile|sleep)\b|select\s*\*|@@/i);
 assert.match(plan.sql,/\bgroup\s+by\b.*\bwith\s+rollup\s+limit\s+(?:0\s*,\s*)?500$/i);
 assert.equal(plan.proof.queryHash,crypto.createHash('sha256').update(plan.sql).digest('hex'));
 assert.equal(plan.pageSize,500);
 assert.ok(Buffer.byteLength(new URLSearchParams({sql:plan.sql}).toString())<=p.profile.maxEncodedSqlBytes);
 const check=(rows,extra={})=>q.evaluateJapanGroupedCount(plan,{rows,queryHash:plan.proof.queryHash,observedAt:new Date().toISOString(),stale:false,partial:false,...extra},
  {params,snapshot,localEpoch,assertCurrent:async()=>{},rate:async()=>null});
 const rows=[{TAG0:'30',TAG1:'K0'},{TAG0:'10',TAG1:'K1'},{TAG0:'40',TAG1:null}];
 const r=await check(rows);
 assert.deepEqual([r.total,r.sourceTotal,r.unknownWeight,r.knownWeight],[10,40,0,40]);
 for(const incomplete of [rows.slice(0,2),[rows[0],rows[1],{TAG0:'39',TAG1:null}], [rows[0],rows[0],rows[2]],
  [{TAG0:'10',TAG1:'INVALID'},{TAG0:'10',TAG1:null}],Array(501).fill(rows[1])])await assert.rejects(()=>check(incomplete),/group_count_/);
 for(const changes of [{stale:true},{partial:true},{queryHash:'b'.repeat(64)}])await assert.rejects(()=>check(rows,changes),/group_count_binding/);
});
