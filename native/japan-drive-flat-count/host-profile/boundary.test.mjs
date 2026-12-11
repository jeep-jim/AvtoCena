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

test('broad Japan drive count has a single bound aggregate and rejects unproved totals',async()=>{
 const p=await preparedPromise,nativeRequire=createRequire(path.join(nativeRoot,'package.json')),module={exports:{}};
 new Function('require','module','exports',p.source+'\nmodule.exports.review={compileJapanDriveGroupedPrototype,evaluateJapanGroupedCount,isJapanGroupedCountQuery,GROUP_OBSERVATION_REQUEST_HASH,JAPAN_GROUP_SCHEMA_SHA256,JAPAN_GROUP_FIELDS,ajesQuery};')(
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
 assert.doesNotMatch(plan.sql,/\b(?:join|union|update|insert|truncate|delete|drop|outfile|sleep)\b|select\s*\*|@@(?!max_sort_length\b)/i);
 assert.equal(plan.sql.match(/@@max_sort_length\b/gi)?.length,1);
 assert.match(plan.sql,/max\(octet_length\(concat\('U\|'/i);
 assert.equal(plan.proof.predicateVersion,'japan-drive-native-groups-v1');
 assert.match(plan.sql,/^select count\(\*\), cast\(concat\('U\|'/i);
 assert.doesNotMatch(plan.sql,/\bcase\b/i);
 assert.doesNotMatch(plan.sql,/\bas binary\s*\(/i);
 assert.match(plan.sql,/\bgroup\s+by\s+bucket\s+with\s+rollup\s+having\s+min\(id regexp '\^\[A-Za-z0-9_-\]\{1,64\}\$'\)=1 limit 500$/i);
 assert.equal(plan.proof.queryHash,crypto.createHash('sha256').update(plan.sql).digest('hex'));
 assert.equal(plan.pageSize,500);
 assert.ok(Buffer.byteLength(new URLSearchParams({sql:plan.sql}).toString())<=p.profile.maxEncodedSqlBytes);
 const check=(rows,extra={})=>q.evaluateJapanGroupedCount(plan,{rows,queryHash:plan.proof.queryHash,observedAt:new Date().toISOString(),stale:false,partial:false,...extra},
  {params,snapshot,localEpoch,assertCurrent:async()=>{},rate:async()=>({currency:'JPY',sourcePrice:1,sourcePriceRub:1,cbrRate:1,nominal:1,effectiveRate:1,rateDate:'2026-12-11',rateSource:'cbr'})});
 const row=(weight,bucket,keyBytes=200,keyLimit=1024)=>({TAG0:String(weight),TAG1:bucket,TAG2:String(keyLimit),TAG3:keyBytes===null?null:String(keyBytes)});
 const fields={ID:'',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:'2023',GRADE:'',KUZOV:'RE4',ENG_V:'1998',PRIV:'4WD',KPP:'AT',TIME:'P',PW:'150',STATUS:'Sold',COLOR:'',BODY_TYPE:'',VEHICLE_CATEGORY:'',FUEL:'',AUCTION_TYPE:'2'};
 const keyOf=value=>'U|'+q.JAPAN_GROUP_FIELDS.map(field=>Buffer.from(value[field]||'').toString('hex').toUpperCase()).join('|');
 const key=keyOf(fields),bytes=Buffer.byteLength(key),fwd=keyOf({...fields,PRIV:'FF'}),fwdBytes=Buffer.byteLength(fwd);
 const rows=[row(30,fwd,fwdBytes),row(10,key,bytes),row(40,null,Math.max(bytes,fwdBytes))];
 const r=await check(rows);
 assert.deepEqual([r.total,r.sourceTotal,r.unknownWeight,r.knownWeight],[10,40,40,0]);
 assert.deepEqual([r.sqlAdmittedTotal,r.nativeAdmittedTotal,r.groupingMaxSortLength,r.maxUnknownKeyBytes],[0,10,1024,Math.max(bytes,fwdBytes)]);
 for(const incomplete of [rows.slice(0,2),[rows[0],rows[1],row(39,null)], [rows[0],rows[0],rows[2]],
  [row(10,'INVALID'),row(10,null)],Array(501).fill(rows[1])])await assert.rejects(()=>check(incomplete),/group_count_/);
 for(const changes of [{stale:true},{partial:true},{queryHash:'b'.repeat(64)}])await assert.rejects(()=>check(rows,changes),/group_count_binding/);
 assert.equal((await check([row(0,null,null)])).total,0);
 for(const malformed of [[row(0,null,0)],[row(1,'K1',200,1),row(1,null,200,1)],
  [row(1,'K1',200,1024),row(1,null,200,2048)],[row(1,'K1',200),row(1,null,201)]])await assert.rejects(()=>check(malformed),/group_count_/);
 for(const unexpected of ['K0','K1'])await assert.rejects(()=>check([row(1,unexpected),row(1,null)]),/group_count_cohort_key/);
 const native=await check([row(1,key,bytes),row(1,null,bytes)]);
 assert.deepEqual([native.total,native.sqlAdmittedTotal,native.nativeAdmittedTotal,native.maxUnknownKeyBytes],[1,0,1,bytes]);
 // A representative fits, but another source key in the group exceeds its
 // retained comparison prefix. MAX, not the representative, closes this case.
 await assert.rejects(()=>check([row(2,key,1025),row(2,null,1025)]),/group_count_group_key_prefix/);
 await assert.rejects(()=>check([row(2,key,bytes+2),row(2,null,bytes+2)]),/group_count_group_key_prefix/);
 const longKey=keyOf({...fields,COLOR:'A'.repeat(600)}),longBytes=Buffer.byteLength(longKey);
 assert.ok(longBytes>1024);
 assert.equal((await check([row(1,longKey,longBytes,4096),row(1,null,longBytes,4096)])).total,1);
 await assert.rejects(()=>check([row(1,longKey,longBytes,1024),row(1,null,longBytes,1024)]),/group_count_group_key_prefix/);
 const incomplete=Array.from({length:500},(_,i)=>{
  const bucket=keyOf({...fields,COLOR:String(i).padStart(3,'0')});return row(1,bucket,Buffer.byteLength(bucket));
 });
 await assert.rejects(()=>check(incomplete),/group_count_group_cap/);
});
