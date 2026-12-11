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

test('release 143 broad AWD short-circuits the new sanctions dependency branch',async()=>{
 const prepared=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 assert.equal(prepared.audit.nativeSha,'058fe09b85a9e2ea60f078796d40e5a74e929731');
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
 const unknown=await diagnoseGroupedProviderBody(Buffer.from('{"error":"unknown field"}'),200,signal);
 assert.equal(unknown.decodedBytes,25);
 assert.equal(unknown.decodedSha256,'804d27da8f22aa1346ce99797daa908eecc100fae11dd93fe41c4b08c219acf1');
 assert.equal(unknown.objectError.category,'sql_invalid');
 assert.equal(JSON.stringify(unknown).includes('unknown field'),false);
 const nearby=await diagnoseGroupedProviderBody(Buffer.from('{"error":"unknown field PRIVATE_VALUE"}'),200,signal);
 assert.equal(nearby.objectError.category,'unclassified');
 const mixed=await diagnoseGroupedProviderBody(Buffer.from('{"error":"unknown field","message":"access denied"}'),200,signal);
 assert.equal(mixed.objectError.category,'unclassified');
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
  compilerDiagnostic:{version:1,code:'constraint_fields',guard:2,structure},query:null,exactTotal:null,sourceTotal:null,diagnosticAggregateWeight:null,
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

test('release 143 pins, owner selection and single aggregate limits remain fixed',async()=>{
 const p=await preparedPromise;
 assert.equal(p.profile.nativeSha,'058fe09b85a9e2ea60f078796d40e5a74e929731');
 assert.equal(p.profile.acceptedReceiptSha256,'bf1d8f59038242c3b533a4a99836c8e0b77884cb190a85f0e5ab78d9149b09aa');
 assert.equal(p.profile.acceptedImageId,'sha256:6caae9267e5baf69c187d872ef853c9e52cee52fab7bc4fff3384c31b255452c');
 assert.deepEqual(p.profile.selection,{market:'japan',drive:'awd',city:'Новокузнецк'});
 assert.deepEqual([p.profile.method,p.profile.table,p.profile.quotaKind],['POST','stats','count']);
 assert.deepEqual([p.profile.maxProviderAttempts,p.profile.providerFallbacks,p.profile.maxSourceMetadataReads],[1,0,2]);
 assert.deepEqual([p.profile.sourceRowsExported,p.profile.sourceCacheWrites,p.profile.applicationWrites,p.profile.hostFileWrites],[0,0,0,0]);
 assert.deepEqual([p.profile.maxEncodedSqlBytes,p.profile.maxWireBytes,p.profile.maxDecodedBytes,p.profile.maxGroupRowsIncludingRollup],[262144,524288,524288,500]);
 assert.equal(p.profile.runtimeMutation,false);
 assert.equal(p.profile.allowedStorageWrite,'catalog/operations/ajes-quota-stats.json');
 assert.equal(p.profile.writeCondition,'native-usage-CAS-only');
});

test('retained failure guard preserves the genuine peer cooldown and shared quota without leaking source fields',async()=>{
 const p=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',p.source+'\nmodule.exports.failure=knownFailureCooldown;')(
  name=>name==='server-only'?{}:nativeRequire(name),module,module.exports);
 const inspect=module.exports.failure,peer='8.8.8.8',other='1.1.1.1',at='2026-12-11T00:00:00.000Z',now=Date.parse(at);
 const record={table:'stats',kind:'list',clientIp:peer,finishedAt:at,outcome:'visitor_restricted',sql:'PRIVATE_SOURCE_SQL'};
 const restricted=inspect(record,peer,now);
 assert.deepEqual(restricted,{outcome:'visitor_restricted',finishedAt:at,checkedAt:at,expiresAt:'2026-12-11T00:05:00.000Z',samePeer:true,applies:true,remainingMs:300000});
 assert.deepEqual(inspect(record,other,now),{...restricted,samePeer:false,applies:false});
 assert.equal(inspect(record,peer,now+299999).remainingMs,1);
 assert.equal(inspect(record,peer,now+300000).remainingMs,0);
 assert.equal(inspect(record,peer,now+600000).remainingMs,0);
 for(const outcome of ['invalid_response','request_timeout','request_failed','http_503']){
  const same=inspect({...record,outcome},peer,now),different=inspect({...record,outcome},other,now);
  assert.equal(same.applies,true);assert.equal(same.remainingMs,30000);assert.equal(different.applies,false);
 }
 const quota=inspect({...record,outcome:'quota_exhausted'},other,now);
 assert.deepEqual([quota.samePeer,quota.applies,quota.remainingMs],[false,true,30000]);
 assert.equal(inspect({...record,outcome:'PRIVATE_ERROR_TEXT'},peer,now).outcome,'operation_failed');
 for(const change of [{clientIp:undefined},{clientIp:'PRIVATE_NAME'},{table:'main'},{finishedAt:'invalid'},
  {finishedAt:'2026-12-11T00:00:00.001Z'}])assert.throws(()=>inspect({...record,...change},peer,now),/group_observation_failure_metadata/);
 assert.throws(()=>inspect(record,'PRIVATE_PEER',now),/group_observation_failure_metadata/);
 const serialized=JSON.stringify(restricted);
 assert.equal(serialized.includes(peer),false);assert.equal(serialized.includes('PRIVATE_'),false);assert.equal(serialized.includes('sql'),false);
});

test('retained cooldown report permits only bounded times, reasons and peer comparison metadata',async()=>{
 const prepared=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',prepared.source+'\nmodule.exports.failure=knownFailureCooldown;')(
  name=>name==='server-only'?{}:nativeRequire(name),module,module.exports);
 const child=spawnSync(process.execPath,['--no-addons','-'],{cwd:nativeRoot,env:{PATH:process.env.PATH},
  input:Buffer.concat([Buffer.from("const __groupCountSshPeer='8.8.8.8';const __groupCountProcessBudgetMs=10000;\n"),prepared.program]),
  encoding:'utf8',maxBuffer:16384,timeout:15000});
 assert.equal(child.status,1);assert.equal(child.stderr,'');
 const runtime=JSON.parse(child.stdout),at=runtime.startedAt,peer='8.8.8.8';
 runtime.reason='known_refusal';runtime.counters.knownFailureReads=1;
 runtime.knownFailures=[{slot:'table',...module.exports.failure({table:'stats',clientIp:peer,finishedAt:at,outcome:'visitor_restricted'},peer,Date.parse(at))}];
 assert.deepEqual(boundGroupedRuntimeReport(runtime,prepared),runtime);
 for(const mutate of [
  value=>{value.knownFailures[0].clientIp='forbidden';},
  value=>{value.knownFailures[0].outcome='PRIVATE_ERROR';},
  value=>{value.knownFailures[0].remainingMs=300001;},
  value=>{value.knownFailures[0].applies=false;},
  value=>{value.knownFailures[0].expiresAt=value.knownFailures[0].finishedAt;},
  value=>{value.knownFailures.push(value.knownFailures[0]);},
  value=>{value.knownFailures=[];},
  value=>{value.counters.providerRequests=1;value.counters.providerPostRequests=1;},
 ]){
  const changed=structuredClone(runtime);mutate(changed);
  assert.throws(()=>boundGroupedRuntimeReport(changed,prepared),/runtime_schema/);
 }
 const other=structuredClone(runtime);other.reason='runtime_binding';other.knownFailures[0].samePeer=false;other.knownFailures[0].applies=false;
 assert.deepEqual(boundGroupedRuntimeReport(other,prepared),other);
});


test('minimal U COUNT exports only its bounded diagnostic weight and never an admitted total',async()=>{
 const p=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',p.source+'\nmodule.exports.review={compileJapanDriveGroupedPrototype,createSingleGroupedObservation,isJapanGroupedCountQuery,GROUP_OBSERVATION_REQUEST_HASH,JAPAN_GROUP_SCHEMA_SHA256,readDiagnosticAggregateWeight};')(
  name=>name==='server-only'?{}:nativeRequire(name),module,module.exports);
 const q=module.exports.review,localEpoch='a'.repeat(64),snapshot={calculationIndex:{models:{}},editorial:{entries:{}}};
 const sourceFields=['ID','MARKA_NAME','MODEL_NAME','YEAR','GRADE','KUZOV','ENG_V','PRIV','KPP','TIME','PW','STATUS','COLOR','AUCTION_TYPE','FINISH'];
 const binding={requestedQueryHash:q.GROUP_OBSERVATION_REQUEST_HASH,localEpoch,sourceFields,schemaContractSha256:q.JAPAN_GROUP_SCHEMA_SHA256};
 const input={table:'stats',drive:'awd'},plan=q.compileJapanDriveGroupedPrototype(input,snapshot,binding);
 assert.ok(plan&&Object.isFrozen(plan)&&q.isJapanGroupedCountQuery(plan));
 assert.equal(q.isJapanGroupedCountQuery({...plan}),false);
 assert.equal(q.compileJapanDriveGroupedPrototype({...input,sql:'forbidden'},snapshot,binding),undefined);
 assert.equal(q.compileJapanDriveGroupedPrototype({...input,drive:'fwd'},snapshot,binding),undefined);
 assert.equal(q.compileJapanDriveGroupedPrototype(input,snapshot,{...binding,sourceFields:[]}),undefined);
 assert.equal(plan.proof.predicateVersion,'japan-drive-unknown-weight-diagnostic-v2');
 assert.equal(plan.sql,plan.queries.unknownWeight.sql);
 assert.equal(plan.proof.queryHash,plan.queries.unknownWeight.queryHash);
 assert.notEqual(plan.proof.queryHash,plan.queries.known.queryHash);
 assert.equal(plan.sql,`select count(*) from stats where (${plan.sourceWhere}) and (${plan.minimalUnknownMembership})=1`);
 assert.equal(plan.queries.fullUnknownWeight.sql,`select count(*) from stats where (${plan.sourceWhere}) and (${plan.membership})='U'`);
 assert.ok(Buffer.byteLength(plan.sql)<Buffer.byteLength(plan.queries.fullUnknownWeight.sql));
 const syntax=plan.sql.replace(/'(?:''|\\.|[^'\\])*'/g,"''");
 assert.match(syntax,/^select count\(\*\) from stats where /i);
 assert.equal(syntax.match(/\bselect\b/gi)?.length,1);
 assert.equal(syntax.match(/\bfrom\s+stats\b/gi)?.length,1);
 assert.doesNotMatch(syntax,/\b(?:group|limit|join|union|update|insert|delete|drop|outfile|sleep)\b|@@/i);
 assert.equal(plan.proof.queryHash,crypto.createHash('sha256').update(plan.sql).digest('hex'));
 assert.ok(Buffer.byteLength(new URLSearchParams({sql:plan.sql}).toString())<=p.profile.maxEncodedSqlBytes);
 const accepted=[[[{'COUNT(*)':'0'}],0],[[{'count(*)':'123'}],123],[[{'CoUnT(*)':Number.MAX_SAFE_INTEGER}],Number.MAX_SAFE_INTEGER],[[{'COUNT(*)':'00001'}],1],
  [[{'TAG0':'17'}],17],[[{'count':'18'}],18],[[{'TOTAL':19}],19],[[{'cOuNt ( * )':'20'}],20]];
 const rejected=[null,[],[{'COUNT(*)':'1'},{'COUNT(*)':'2'}],[null],[[]],
  [{'TAG1':'1'}],[{'subtotal':'1'}],[{'COUNT(*)':'1',priv:'4WD'}],[{'COUNT(*)':'1',tag0:'1'}],
  [{'COUNT(*)':'1','count(*)':'1'}],[{'COUNT(*)':'-1'}],[{'COUNT(*)':-1}],[{'COUNT(*)':-0}],
  [{'COUNT(*)':'1.5'}],[{'COUNT(*)':1.5}],[{'COUNT(*)':'1e3'}],[{'COUNT(*)':' 1'}],[{'COUNT(*)':true}],
  [{'COUNT(*)':null}],[{'COUNT(*)':{}}],[{'COUNT(*)':'9007199254740992'}],[{'COUNT(*)':Number.MAX_SAFE_INTEGER+1}],
  [{TAG0:'10',TAG1:'K1',TAG2:'PRIVATE_KEY',TAG3:'PRIVATE_KEY'}]];
 for(const [rows,total] of accepted)assert.equal(q.readDiagnosticAggregateWeight(rows),total);
 for(const rows of rejected)assert.throws(()=>q.readDiagnosticAggregateWeight(rows),/group_count_aggregate_(?:shape|integer)/);
 const run=async(rows,extra={},assertCurrent=async()=>{})=>{
  const observe=q.createSingleGroupedObservation();let sourceCalls=0,rateCalls=0,checks=0;
  const context={runtimeSha:p.profile.nativeSha,localEpoch,sourceFields,snapshot,visitorIp:'8.8.8.8',
   assertCurrent:async()=>{checks++;await assertCurrent(checks);},rate:async()=>{rateCalls++;throw Error('unexpected_pricing');},
   client:{readGroupedCount:async(compiled,peer)=>{
    sourceCalls++;assert.equal(peer,'8.8.8.8');assert.equal(compiled.sql,plan.sql);
    const at=new Date().toISOString();
    return {driveGroups:rows,observedAt:at,stale:false,partial:false,sourceReceipt:{version:1,
     requestId:'11111111-1111-1111-1111-111111111111',queryHash:compiled.proof.queryHash,table:'stats',kind:'count',
     page:1,pageSize:500,startedAt:at,finishedAt:at,stage:'supplier',supplierAttempted:true,outcome:'fresh',observedAt:at},...extra};
   }}};
  const report=await observe(context);
  assert.deepEqual([report.completed,report.passed,report.status,report.exactTotal,report.sourceTotal,report.unknownWeight,report.knownWeight],[false,false,'refused',null,null,null,null]);
  assert.deepEqual([sourceCalls,rateCalls],[1,0]);
  assert.equal(JSON.stringify(report).includes('PRIVATE_KEY'),false);
  const repeated=await observe(context);assert.equal(repeated.reason,'already_attempted');assert.equal(repeated.diagnosticAggregateWeight,null);assert.equal(sourceCalls,1);
  return {report,checks};
 };
 for(const [rows,total] of accepted){const {report,checks}=await run(rows);assert.equal(report.diagnosticAggregateWeight,total);assert.equal(report.reason,'aggregate_shape');assert.equal(checks,2);}
 for(const rows of rejected){const {report}=await run(rows);assert.equal(report.diagnosticAggregateWeight,null);}
 for(const extra of [{stale:true},{partial:true}]){const {report}=await run([{'COUNT(*)':'5'}],extra);assert.equal(report.diagnosticAggregateWeight,null);assert.equal(report.reason,'binding');}
 const changed=await run([{'COUNT(*)':'5'}],{},async checks=>{if(checks===2)throw Error('group_count_binding');});
 assert.equal(changed.report.diagnosticAggregateWeight,null);assert.equal(changed.report.reason,'binding');

 // The same closed boundary is applied locally in JS and by the pinned host's
 // Python validator. A diagnostic number never opens the exact-count branch.
 const child=spawnSync(process.execPath,['--no-addons','-'],{cwd:nativeRoot,env:{PATH:process.env.PATH},
  input:Buffer.concat([Buffer.from("const __groupCountSshPeer='8.8.8.8';const __groupCountProcessBudgetMs=10000;\n"),p.program]),
  encoding:'utf8',maxBuffer:16384,timeout:15000});
 assert.equal(child.status,1);assert.equal(child.stderr,'');
 const runtime=JSON.parse(child.stdout),{report}=await run([{'COUNT(*)':'123'}]),h='a'.repeat(64),receipt=report.sourceReceipt;
 runtime.finishedAt=new Date().toISOString();runtime.scopeStable=true;runtime.reason='aggregate_shape';
 runtime.snapshot={indexDigest:h,bytes:100,rawSha256:h,editorialRevisionSha256:h,editorialSha256:h,epoch:localEpoch};
 runtime.schema={observations:1,fieldCount:sourceFields.length,fieldsSha256:h,bodyTypePresent:false,vehicleCategoryPresent:false,fuelPresent:false};
 runtime.observation={...report,sourceReceipt:{sha256:h,queryHash:receipt.queryHash,table:receipt.table,kind:receipt.kind,page:receipt.page,
  pageSize:receipt.pageSize,stage:receipt.stage,outcome:receipt.outcome,supplierAttempted:receipt.supplierAttempted,reason:null,observedAt:receipt.observedAt}};
 Object.assign(runtime.counters,{providerRequests:1,providerPostRequests:1,providerRequestBodyBytes:report.query.encodedBytes,
  usageReservationCalls:1,usageCasAttempts:1,usageCasConfirmed:1,storageWrites:1});
 assert.deepEqual(boundGroupedRuntimeReport(runtime,p),runtime);
 for(const mutate of [
  value=>{value.observation.diagnosticAggregateWeight=-1;},
  value=>{value.observation.diagnosticAggregateWeight=Number.MAX_SAFE_INTEGER+1;},
  value=>{value.observation.diagnosticAggregateWeight='123';},
  value=>{value.observation.diagnosticAggregateWeight=true;},
  value=>{value.observation.groupRows=2;},
  value=>{value.observation.sourceReceipt.outcome='stale';},
  value=>{value.observation.exactTotal=123;},
  value=>{value.observation.sourceTotal=123;},
  value=>{value.observation.completed=true;value.observation.passed=true;value.observation.status='exact';},
  value=>{value.observation.phase='native_read';},
  value=>{value.counters.providerRequests=0;value.counters.providerPostRequests=0;},
 ]){const bad=structuredClone(runtime);mutate(bad);assert.throws(()=>boundGroupedRuntimeReport(bad,p),/runtime_schema/);}
 const disabledHost=p.host.replace('DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED = True','DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED = False');
 assert.notEqual(disabledHost,p.host);
 const disabled={...p,host:disabledHost,audit:{...p.audit,hostProgramSha256:crypto.createHash('sha256').update(disabledHost).digest('hex')}};
 assert.throws(()=>boundGroupedRuntimeReport(runtime,disabled),/runtime_schema/);
});
