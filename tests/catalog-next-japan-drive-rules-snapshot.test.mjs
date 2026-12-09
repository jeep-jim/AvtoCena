import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {build} from 'esbuild';
import {
 PROFILE,ACCEPTED_RELEASE,LIMIT,OBJECTS,assertAcceptedRelease,prepareDriveRulesRuntime,bundleDriveRulesCompiler,
 createDriveRulesReader,validateDriveIndex,projectJapanEditorial,validateGroupProjection,collectDriveRules,
 emptyDriveRulesReport,boundDriveRulesReport,snapshotJapanDriveRules,newCounters,takeDriveRulesCredentials,sanitizeMeasurement,sanitizeAnnualRisk,
 readEquivalentNativeSource,
} from '../scripts/catalog-next/japan-drive-rules-snapshot.mjs';
import {verifyJapanDriveRulesInvocation,MARKER,OPERATION,WORKFLOW} from '../scripts/catalog-next/japan-drive-rules-snapshot-entry.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const runtime=process.env.JAPAN_DRIVE_RULES_TEST_RUNTIME??path.join(ROOT,'.japan-drive-rules-runtime');
const NOW=Date.parse('2026-12-09T00:00:00.000Z'),now=()=>NOW;
const MODIFIED='2026-12-08T23:59:00.000Z';
const CREDENTIALS={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_readonly_access',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_readonly_secret_0123456789'};
const accepted={...ACCEPTED_RELEASE};
const onlyMetadata=report=>{
 const s=JSON.stringify(report);
 assert.doesNotMatch(s,/PRIVATE|synthetic_readonly|https?:\/\/|"sql"\s*:|"groups"\s*:\s*\[|"entries"\s*:|"sourceOfferId"\s*:|"chassis"\s*:|"model"\s*:|"make"\s*:|authorization|sellerPrice|updatedBy|originalPhoto/);
 assert(Buffer.byteLength(s)<LIMIT.reportBytes);
};
let compilerPromise;
async function compiler(t){
 const available=await fs.stat(runtime).then(s=>s.isDirectory(),()=>false);
 if(!available){
  if(process.env.REQUIRE_JAPAN_DRIVE_RULES_RUNTIME==='1')assert.fail('the exact native69 checkout is mandatory');
  t.skip('exact native checkout is enforced by the dedicated offline workflow');return;
 }
 compilerPromise??=prepareDriveRulesRuntime(runtime,{deadline:NOW+LIMIT.totalMs,now});
 return compilerPromise;
}
async function nativeAstraCompiler(){
 const root='apps/web/lib/encyclopedia/',entry=root+'astra-power30.ts';
 const allowed=new Set([entry,root+'astra-power30-evidence.ts']),loaded=new Set();
 const built=await build({stdin:{contents:`export {compileAstraPower30Facts,astraPower30Key} from './${entry}';`,
  sourcefile:'native-astra-fixture.ts',loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',
  plugins:[{name:'actual-pinned-astra-fixture',setup(b){
   b.onResolve({filter:/.*/},args=>{
    assert.match(args.path,/^\.\.?\//);
    const relative=path.posix.normalize(path.posix.join(path.posix.dirname(args.importer||'.'),args.path));
    const file=allowed.has(relative)?relative:relative+'.ts';assert(allowed.has(file));
    return {path:file,namespace:'pinned'};
   });
   b.onLoad({filter:/.*/,namespace:'pinned'},args=>{
    loaded.add(args.path);
    const contents=execFileSync('git',['-C',runtime,'show',PROFILE.researchRuntimeSha+':'+args.path],{encoding:'utf8'});
    return {contents,loader:'ts'};
   });
  }}]});
 assert.deepEqual([...loaded].sort(),[...allowed].sort());
 const module={exports:{}},context=vm.createContext({module,exports:module.exports});
 new vm.Script(built.outputFiles[0].text).runInContext(context,{timeout:1000});
 return module.exports;
}
const fact=(make,model,chassis,drive,options={})=>({
 make,model,modelId:'PRIVATE_MODEL',variantId:'PRIVATE_VARIANT',revision:'PRIVATE_FACT_REVISION',year:2020,trims:['PRIVATE_TRIM'],
 constraints:{chassisCode:chassis},values:{drive},sources:{drive:{kind:'manufacturer',url:'https://private.invalid/PROVENANCE',
  markets:options.markets??['japan']}},chassisDriveComplete:options.complete??true,
});
function indexOf(facts){
 const models={};
 for(const [i,row]of facts.entries())models['PRIVATE_BUCKET_'+i]=[row];
 const index={version:1,digest:hash(JSON.stringify(models)),manifestDigest:'e'.repeat(64),createdAt:MODIFIED,models};
 const bytes=Buffer.from(JSON.stringify(index));
 return {index,profile:{...PROFILE,indexDigest:index.digest,indexContentSha256:hash(bytes),indexDecodedBytes:bytes.length}};
}
const editorialRow=(sourceOfferId,changes={})=>({
 id:'ajes-stats-'+sourceOfferId,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId,
 make:'PRIVATE_MAKE',model:'PRIVATE_MODEL',title:'PRIVATE_TITLE',photos:['https://private.invalid/PHOTO'],
 status:'visible',reason:'PRIVATE_REASON',version:'PRIVATE_VERSION',updatedAt:MODIFIED,updatedBy:'PRIVATE_ACTOR',
 updatedByName:'PRIVATE_PERSON',originalTitle:'PRIVATE_ORIGINAL_TITLE',originalPhoto:'https://private.invalid/ORIGINAL',...changes,
});
function sample(c,drive){
 const row=c.registryRows().find(row=>c.decision({market:'japan',make:row.make,model:'DIAGNOSTIC',
  year:2020,chassisCode:row.chassisCode},null).drive===drive);
 assert(row);return row;
}
function fixture(c){
 const awd=sample(c,'awd'),fwd=sample(c,'fwd');
 const facts=[
  fact(awd.make,'PRIVATE_INCOMPLETE',awd.chassisCode,'awd'),
  fact(awd.make,'PRIVATE_INCOMPLETE',awd.chassisCode,'awd',{markets:['korea']}),
  fact(fwd.make,'PRIVATE_CONFLICT',fwd.chassisCode,'awd'),
  fact('PRIVATE MAKE','PRIVATE_ADDITION','PRIVATECODE','awd'),
  fact('FOREIGN PRIVATE','PRIVATE_FOREIGN','FOREIGNCODE','awd',{markets:['korea']}),
 ];
 const hidden=editorialRow('PRIVATE_HIDDEN',{status:'hidden',specifications:{drive:'rwd'}});
 const visible=editorialRow('PRIVATE_OVERRIDE',{specifications:{drive:'awd',bodyType:'pickup',transmission:'automatic',color:'PRIVATE_COLOR'}});
 const other=editorialRow('PRIVATE_OTHER',{market:'china',sourceId:'che168_feed',sellerPrice:{amount:123456,currency:'CNY'}});
 return {...indexOf(facts),editorial:{revision:'PRIVATE_EDITORIAL_REVISION',entries:Object.fromEntries([hidden,visible,other].map(row=>[row.id,row]))}};
}
const envelope=(role,value,body=Buffer.from(JSON.stringify(value)))=>({value,metadata:{role,contentSha256:hash(body),
 lastModified:MODIFIED,receivedBytes:body.length,decodedBytes:body.length}});
function fixtureReader(input,changes={}){
 const counters=newCounters(),calls=[];
 return {counters,calls,read:async role=>{
  calls.push(role);counters.objectGets++;
  const result=Object.hasOwn(changes,role)?changes[role]:envelope(role,role==='index'?input.index:input.editorial);
  if(result===null)throw Object.assign(Error('input_missing'),{code:'input_missing'});
  counters.objectEvidence.push(result.metadata);counters.acceptedResponseBytes+=result.metadata.receivedBytes;
  counters.decodedBytes+=result.metadata.decodedBytes;return result;
 }};
}
async function collect(c,input,options={}){
 const f=fixtureReader(input,options.changes);
 const result=await collectDriveRules({readObject:f.read,compiler:c,now,deadline:NOW+LIMIT.totalMs,...options},input.profile);
 const report={...emptyDriveRulesReport(NOW),sourceVerified:true,releaseBindingSha256:assertAcceptedRelease(accepted),
  ...result,counters:f.counters};
 return {report:boundDriveRulesReport(report,input.profile),f};
}

test('fixed profile has only editorial/index/editorial, never the historical binding or arbitrary keys',()=>{
 assert.equal(PROFILE.researchRuntimeSha,'69cdca83705f61b76d8a11062b68b2cba996a710');
 assert.equal(PROFILE.researchRuntimeTree,'95c8a87c6394905326d9ad9ea7e82f2a726e0e0f');
 assert.equal(PROFILE.acceptedReleaseCode,'CODE131');
 assert.equal(PROFILE.acceptedRuntimeSha,'cddbf8b56612f71b4a18f55417adde16704109ad');
 assert.equal(PROFILE.acceptedRuntimeTree,'6bf127fe2e950022ab0827ad425acb79845d3261');
 assert.equal(PROFILE.indexDecodedBytes,122298260);
 assert.deepEqual(OBJECTS.map(x=>x.role),['editorialBefore','index','editorialAfter']);
 assert.equal(OBJECTS[0].key,OBJECTS[2].key);assert.equal(OBJECTS.length,3);
 assert.doesNotMatch(JSON.stringify(OBJECTS),/calculation-releases|83ff|partner-cache/);
 assert.equal(LIMIT.reportBytes,4*1024*1024);
});
test('terminal acceptance is mandatory and every identity/hash field is checked',()=>{
 assert.match(assertAcceptedRelease(accepted),/^[a-f0-9]{64}$/);
 assert.throws(()=>assertAcceptedRelease({...accepted,status:'pending'}),{code:'release_binding_pending'});
 for(const key of ['runId','controllerSha','markerSha','imageId','acceptanceReceiptSha256','runtimeSha','runtimeTree',
  'releaseCode','finishedAt','leaseReleased','retentionPreserved']){
  assert.throws(()=>assertAcceptedRelease({...accepted,[key]:null}),{code:'release_binding_invalid'});
 }
 assert.throws(()=>assertAcceptedRelease({...accepted,extra:true}),{code:'release_binding_invalid'});
});
test('accepted historical binding grants no invocation: an ungated caller fails before fetching or compiling',async()=>{
 let requests=0;
 const report=await snapshotJapanDriveRules('/never-read-runtime',{environment:CREDENTIALS,now,
  fetcher:()=>{requests++;throw Error('PRIVATE_NETWORK');}});
 assert.equal(report.status,'invocation_invalid');assert.equal(requests,0);
 assert.equal(report.sourceVerified,false);assert.equal(report.completed,false);onlyMetadata(report);
 assert.equal(report.acceptedBindingHistorical,true);assert.equal(report.installedRuntimeClaimed,false);
 assert.equal(report.researchRuntimeSha,PROFILE.researchRuntimeSha);assert.equal(report.acceptedRuntimeSha,PROFILE.acceptedRuntimeSha);
});
test('every actually imported native69 module is byte-identical to the exact accepted cdd baseline',async t=>{
 const c=await compiler(t);if(!c)return;
 assert.equal(c.sourceAudit.moduleCount,52);assert.equal(c.sourceAudit.acceptedModuleCount,52);
 assert.equal(c.sourceAudit.nativeSourcesEqual,true);
 assert.equal(c.sourceAudit.acceptedSourceComparisonSha256,'a5a650db66b909adb70f5bf39fe5356f97b90dded64b9bfcfed96559037230db');
 assert.equal(execFileSync('git',['-C',runtime,'rev-parse',PROFILE.researchRuntimeSha+'^'],{encoding:'utf8'}).trim(),PROFILE.acceptedRuntimeSha);
});
test('one changed native byte, absent accepted blob or unsupported imported path fails the bridge',async t=>{
 const c=await compiler(t);if(!c)return;const file='apps/web/lib/catalog/japan-drive.ts';
 const readBlob=(ref,name)=>execFileSync('git',['-C',runtime,'show',ref+':'+name]);
 const comparisons=new Map(),source=await readEquivalentNativeSource(file,{readBlob,comparisons});
 assert(source.includes('resolveJapanDrive'));assert.equal(comparisons.size,1);
 for(const missing of [false,true]){
  await assert.rejects(readEquivalentNativeSource(file,{comparisons:new Map(),readBlob:(ref,name)=>{
   if(ref===PROFILE.acceptedRuntimeSha){
    if(missing)throw Error('missing accepted git object');
    return Buffer.concat([readBlob(ref,name),Buffer.from('\n')]);
   }
   return readBlob(ref,name);
  }}),{code:'native_baseline_mismatch'});
 }
 await assert.rejects(readEquivalentNativeSource('apps/web/lib/data.ts',{readBlob,comparisons:new Map()}),{code:'module_scope'});
});
test('real native consensus preserves incomplete siblings, foreign exclusion, conflicts and AWD deltas',async t=>{
 const c=await compiler(t);if(!c)return;
 const input=fixture(c),before=JSON.stringify(input),groups=validateGroupProjection(c.project(input.index));
 assert.equal(groups.length,3);
 const incomplete=groups.find(g=>g.model==='PRIVATE_INCOMPLETE');
 assert.equal(incomplete.consensusDrive,null);assert.equal(incomplete.blockReason,'chassis_incomplete');
 assert.equal(incomplete.awdBefore,true);assert.equal(incomplete.awdAfter,false);
 const conflict=groups.find(g=>g.model==='PRIVATE_CONFLICT');
 assert.equal(conflict.blockReason,'chassis_conflict');assert.equal(conflict.resolvedDrive,null);
 const added=groups.find(g=>g.model==='PRIVATE_ADDITION');
 assert.equal(added.registryDrive,null);assert.equal(added.resolvedDrive,'awd');
 for(const row of groups){
  const result=c.decision({market:'japan',make:row.make,model:row.model,year:row.year,chassisCode:row.chassis},input.index);
  assert.equal(result.drive??null,row.resolvedDrive);assert.equal(result.blocked,Boolean(row.blockReason));
 }
 const explicit=c.decision({market:'japan',make:incomplete.make,model:incomplete.model,year:2020,
  chassisCode:incomplete.chassis,sourceDrive:'4WD'},input.index);
 assert.equal(explicit.drive,'awd');assert.equal(explicit.blocked,false);
 assert.equal(JSON.stringify(input),before);
});
test('complete observation exports only metadata; full private package is measured in memory',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c),{report,f}=await collect(c,input);
 assert.deepEqual(f.calls,OBJECTS.map(x=>x.role));assert.equal(report.completed,true);assert.equal(report.snapshotStable,true);
 assert.equal(report.vehicleCountEstablished,false);assert.equal(report.counts.facts,5);assert.equal(report.counts.groups,3);
 assert.equal(report.acceptedBindingHistorical,true);assert.equal(report.installedRuntimeClaimed,false);
 assert.notEqual(report.evidence.acceptedBaselineEvidenceEpoch,report.evidence.researchEvidenceEpoch);
 assert.equal(report.counts.awdAdditions,1);assert.equal(report.counts.awdVetoes,1);
 assert.equal(report.counts.editorial.japanEntries,2);assert.equal(report.counts.editorial.hiddenEntries,1);
 assert.equal(report.counts.editorial.bodyOverrides,1);assert.equal(report.counts.editorial.priceOverrides,0);
 assert(report.sizing.canonicalBytes>report.sizing.gzipBytes);
 assert.equal(report.measurement.productionReady,false);assert.equal(report.measurement.finalMembershipComplete,false);
 assert.equal(report.measurement.modelYearDelta.additionGroups,1);assert.equal(report.measurement.modelYearDelta.vetoGroups,1);
 assert.equal(report.measurement.editorialCounts.hidden,1);assert.equal(report.measurement.editorialCounts.body,1);
 onlyMetadata(report);
});
test('editorial mutation, even whitespace with unchanged revision, fails the snapshot fence',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c);
 const changed=structuredClone(input.editorial);changed.entries['ajes-stats-PRIVATE_HIDDEN'].status='visible';
 for(const after of [envelope('editorialAfter',changed),
  envelope('editorialAfter',input.editorial,Buffer.from(JSON.stringify(input.editorial,null,2)))]){
  const f=fixtureReader(input,{editorialAfter:after});
  await assert.rejects(collectDriveRules({readObject:f.read,compiler:c,now,deadline:NOW+LIMIT.totalMs},input.profile),{code:'editorial_changed'});
  assert.equal(f.calls.length,3);
 }
});
test('missing inputs never become empty groups or empty editorial',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c);
 for(const role of OBJECTS.map(x=>x.role)){
  const f=fixtureReader(input,{[role]:null});
  await assert.rejects(collectDriveRules({readObject:f.read,compiler:c,now,deadline:NOW+LIMIT.totalMs},input.profile),{code:'input_missing'});
  assert.equal(f.calls.length,OBJECTS.findIndex(x=>x.role===role)+1);
 }
});
test('unknown legacy editorial keys and identities yield explicit incomplete counts without a compiler claim',async t=>{
 const c=await compiler(t);if(!c)return;
 for(const mutate of [
  row=>{row.specifications.grossVehicleWeightKg=4500;},
  row=>{row.specifications.drive='4WD';},
  row=>{row.specifications.bodyType='truck';},
  row=>{row.sourceOfferId='PRIVATE_BAD/ID';},
 ]){
  const input=fixture(c);mutate(input.editorial.entries['ajes-stats-PRIVATE_OVERRIDE']);
  const {report}=await collect(c,input);
  assert.equal(report.status,'counts_only_unsupported');assert.equal(report.completed,false);
  assert.equal(report.countsComplete,true);assert.equal(report.projectionComplete,false);assert.equal(report.measurement,null);
  assert(Object.values(report.counts.unsupported).some(x=>x>0));onlyMetadata(report);
 }
});
test('oversized private compiled package is counts-only incomplete, not a truncated complete projection',async t=>{
 const c=await compiler(t);if(!c)return;const {report}=await collect(c,fixture(c),{projectionBytes:1});
 assert.equal(report.status,'counts_only_projection_limit');assert.equal(report.completed,false);
 assert.equal(report.countsComplete,true);assert.equal(report.counts.groups,3);assert.equal(report.measurement,null);
 assert(report.sizing.canonicalBytes>1);onlyMetadata(report);
 assert.throws(()=>boundDriveRulesReport({...report,sourceAudit:null},fixture(c).profile),{code:'output_schema'});
});
test('measurement refusal preserves stable aggregate facts without exporting its private error',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c);
 const failed={...c,measure(){throw Error('PRIVATE_COMPILER_INPUT_OR_QUERY');}};
 const {report}=await collect(failed,input);
 assert.equal(report.status,'counts_only_measurement_failed');assert.equal(report.measurementFailure,'compiler_failed');
 assert.equal(report.completed,false);assert.equal(report.projectionComplete,true);assert.equal(report.countsComplete,true);
 assert.equal(report.counts.groups,3);assert.equal(report.measurement,null);onlyMetadata(report);
 assert.throws(()=>boundDriveRulesReport({...report,sourceAudit:null},input.profile),{code:'output_schema'});
});
test('sizing uses native supplier UTC year boundary, separately from the inventory local-date policy',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c),f=fixtureReader(input);
 const utc=Date.parse('2026-12-31T20:00:00.000Z');let yearTo,annualYearTo;
 const observed={...c,measure(groups,editorial,year){yearTo=year;return c.measure(groups,editorial,year);},
  annualRisk(index,year){annualYearTo=year;return c.annualRisk(index,year);}};
 await collectDriveRules({readObject:f.read,compiler:observed,now:()=>utc,deadline:utc+LIMIT.totalMs},input.profile);
 assert.equal(yearTo,2027,'AJ query uses UTC year, not an already advanced +07 calendar year');
 assert.equal(annualYearTo,2027);
});
test('annual admission risk includes non-Japan donors and undocumented siblings but exports only counts and sizes',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c);
 const donor=(values,changes={})=>({...fact('PRIVATE_FOREIGN_LABEL','PRIVATE_IGNORED_LABEL','PRIVATECODE',null),
  values,sources:{bodyType:{kind:'manufacturer',markets:['europe']},grossVehicleWeightKg:{kind:'manufacturer'}},...changes});
 input.index.models['private:bucket']=[donor({bodyType:'pickup',grossVehicleWeightKg:4000}),donor({})];
 input.index.models['private:neutral']=[donor({bodyType:'sedan',grossVehicleWeightKg:3500})];
 input.index.models['private:old']=[donor({bodyType:'bus',grossVehicleWeightKg:4500},{year:2007})];
 input.index.models['частный:модель']=[donor({bodyType:'трактор'})];
 input.index.digest=hash(JSON.stringify(input.index.models));const e=envelope('index',input.index);
 input.profile={...input.profile,indexDigest:input.index.digest,indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
 const {report,f}=await collect(c,input),risk=report.annualRisk;
 assert.equal(f.calls.length,3);assert.equal(report.completed,true);assert.equal(report.counts.facts,10);
 assert.equal(risk.kind,'japan-annual-admission-risk-sizing-v1');assert.equal(risk.riskSemantics,'conservative-superset');
 assert.equal(risk.bodyRiskKeys,1);assert.equal(risk.massRiskKeys,1);assert.equal(risk.unionRiskKeys,1);
 assert.equal(risk.bodyRiskFacts,2);assert.equal(risk.bodyNeutralFacts,1);assert.equal(risk.outsideAsciiRiskKeys,1);
 assert.equal(risk.outsideYearFacts,1);assert.equal(risk.unreachableBucketFacts,5);
 assert.equal(risk.finalMembershipComplete,false);assert.equal(risk.vehicleCountEstablished,false);
 assert(risk.canonicalBytes>0&&risk.compressedBytes>4&&risk.decoderEncodedSqlParameterBytes>0);
 onlyMetadata(report);assert.doesNotMatch(JSON.stringify(report),/private:bucket|частный|трактор|PRIVATE_FOREIGN_LABEL/);
 for(const change of [
  value=>{value.groups=['PRIVATE'];},value=>{value.pattern='PRIVATE';},value=>{value.indexDigest='0'.repeat(64);},
  value=>{value.finalMembershipComplete=true;},value=>{value.bodyRiskFacts=-1;},value=>{value.facts++;},
  value=>{value.compressedSha256='PRIVATE';},value=>{value.bodyRiskKeys=value.bodyRiskFacts+1;},
 ]){
  const invalid=structuredClone(risk);change(invalid);
  assert.throws(()=>sanitizeAnnualRisk(invalid,input.profile),{code:'projection_invalid'});
 }
 for(const change of [
  value=>{value.annualRisk=null;},value=>{value.annualRisk.sourcePolicyYearTo=2026;},
  value=>{value.annualRisk.facts++;value.annualRisk.unreachableBucketFacts++;},value=>{value.sourceAudit=null;},
 ]){
  const invalid=structuredClone(report);change(invalid);
  assert.throws(()=>boundDriveRulesReport(invalid,input.profile));
 }
});
test('annual risk refusal preserves stable counts and a successful drive measurement without a complete claim',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c);
 const failing={...c,annualRisk(){throw Error('PRIVATE_ANNUAL_COMPILER_FAILURE');}};
 const {report,f}=await collect(failing,input);
 assert.equal(f.calls.length,3);assert.equal(report.completed,false);assert.equal(report.countsComplete,true);
 assert.equal(report.status,'counts_only_measurement_failed');assert.equal(report.projectionComplete,true);
 assert.equal(report.annualRisk,null);assert.equal(report.annualRiskFailure,'compiler_failed');
 assert(report.measurement);assert.equal(report.measurementFailure,null);onlyMetadata(report);
 assert.throws(()=>boundDriveRulesReport({...report,sourceAudit:null},input.profile),{code:'output_schema'});
});
test('annual risk private key budget refuses before compiling an oversized regular expression',async t=>{
 const c=await compiler(t);if(!c)return;const models={};
 for(let i=0;i<4500;i++)models['x'.repeat(500)+i+':private']=[{year:2020,values:{bodyType:'pickup',grossVehicleWeightKg:4000}}];
 const index={version:1,digest:hash(JSON.stringify(models)),models};
 assert.throws(()=>c.annualRisk(index,2027),{code:'compiler_failed'});
});
test('raw SHA, exact byte length, semantic digest and consumed containers remain mandatory',()=>{
 const original=indexOf([fact('PRIVATE MAKE','PRIVATE MODEL','PRIVATECODE','awd')]);
 const valid=envelope('index',original.index);
 assert.equal(validateDriveIndex(valid,original.profile,{now}).counts.facts,1);
 assert.throws(()=>validateDriveIndex({...valid,metadata:{...valid.metadata,contentSha256:'0'.repeat(64)}},original.profile,{now}),{code:'index_binding'});
 assert.throws(()=>validateDriveIndex({...valid,metadata:{...valid.metadata,decodedBytes:1}},original.profile,{now}),{code:'index_binding'});
 for(const mutate of [
  index=>{index.models.PRIVATE_BUCKET_0[0].constraints=null;},
  index=>{delete index.models.PRIVATE_BUCKET_0[0].constraints;},
  index=>{index.models.PRIVATE_BUCKET_0={PRIVATE:'not_array'};},
  index=>{index.models.PRIVATE_BUCKET_0[0]=null;},
  index=>{index.version=2;},
 ]){
  const index=structuredClone(original.index);mutate(index);
  index.digest=hash(JSON.stringify(index.models));
  const e=envelope('index',index),profile={...original.profile,indexDigest:index.digest,indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
  assert.throws(()=>validateDriveIndex(e,profile,{now}),{code:'index_schema'});
 }
 const broken=structuredClone(original.index);broken.models.PRIVATE_BUCKET_0[0].values.drive='rwd';
 const e=envelope('index',broken),p={...original.profile,indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
 assert.throws(()=>validateDriveIndex(e,p,{now}),{code:'index_binding'});
});
test('actual native Astra year-zero facts retain technical constraints without creating Japan drive groups',async t=>{
 const c=await compiler(t);if(!c)return;const native=await nativeAstraCompiler();
 const values={fuel:'electric',powertrainKind:'electric',powerKw:150,motorPeakKw:150,power30MinKw:54,
  batteryKwh:40,drive:'fwd',engineCode:'EM57',transmission:'automatic',bodyType:'hatchback'};
 const identity={approval:'PRIVATE_APPROVAL',approvalCH:'PRIVATE_SWISS_APPROVAL',type:'PRIVATE_TYPE',variant:'PRIVATE_VARIANT',version:'PRIVATE_VERSION'};
 const evidence={values,sourceUrl:'https://opendata.astra.admin.ch/ivzod/3000-eDatenblatt/eDatenblatt.csv',
  sourceSha256:'a'.repeat(64),corpusDigest:'b'.repeat(64),evidenceIds:['c'.repeat(64)],sourceDataset:'edatenblatt'};
 const variant={id:'PRIVATE_CERTIFIED',status:'review',...values,astraIdentity:identity,astraEvidence:evidence};
 const unknown={...variant,id:'PRIVATE_UNDOCUMENTED',power30MinKw:undefined,
  astraIdentity:{type:'PRIVATE_TYPE'},astraEvidence:{...evidence,values:{...values,power30MinKw:undefined}}};
 const facts=JSON.parse(JSON.stringify(native.compileAstraPower30Facts({id:'PRIVATE_MODEL',make:'PRIVATE ASTRA',model:'PRIVATE EV',
  revision:'PRIVATE_REVISION',variants:[variant,unknown]})));
 assert.equal(facts.length,2);assert.equal(facts[0].year,0);assert.deepEqual(facts[0].trims,[]);
 assert.equal(facts[0].constraints.motorPeakKw,150);assert.equal(facts[0].constraints.batteryKwh,40);
 assert.deepEqual(facts[0].constraints.astraIdentity,identity);assert.deepEqual(facts[1].values,{});
 const input=fixture(c),previousGroups=JSON.parse(JSON.stringify(c.project(input.index)));
 const bucket=native.astraPower30Key('private:ev');input.index.models[bucket]=facts;
 input.index=structuredClone(input.index);
 input.index.digest=hash(JSON.stringify(input.index.models));const e=envelope('index',input.index);
 input.profile={...input.profile,indexDigest:input.index.digest,indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
 assert.equal(validateDriveIndex(e,input.profile,{now}).counts.facts,7);
 assert.deepEqual(JSON.parse(JSON.stringify(c.project(input.index))),previousGroups);
 const {report}=await collect(c,input);assert.equal(report.counts.facts,7);assert.equal(report.counts.groups,3);onlyMetadata(report);
 for(const mutate of [
  row=>{row.constraints.astraIdentity.secret='PRIVATE';},row=>{row.constraints.astraIdentity.type={value:'PRIVATE'};},
  row=>{row.constraints.astraIdentity=null;},row=>{row.constraints.astraIdentity=[];},
  row=>{row.constraints.astraIdentity.type='x'.repeat(4097);},row=>{row.year=2020;},
  row=>{row.trims=['PRIVATE_TRIM'];},row=>{row.constraints.grossVehicleWeightKg=4000;},
  row=>{row.values.drive='awd';},row=>{row.constraints.other={PRIVATE:'value'};},
 ]){
  const invalid=structuredClone(input.index);mutate(invalid.models[bucket][0]);invalid.digest=hash(JSON.stringify(invalid.models));
  const bad=envelope('index',invalid),profile={...input.profile,indexDigest:invalid.digest,
   indexContentSha256:bad.metadata.contentSha256,indexDecodedBytes:bad.metadata.decodedBytes};
  assert.equal(validateDriveIndex(bad,profile,{now}).index,invalid);
  assert.deepEqual(JSON.parse(JSON.stringify(c.project(invalid))),previousGroups,'unconsumed Astra annotations never manufacture drive groups');
 }
 for(const mutate of [
  index=>{index.models.PRIVATE_BUCKET_0[0].constraints.motorPeakKw=150;},
  index=>{index.models.PRIVATE_BUCKET_0[0].constraints.batteryKwh=40;},
  index=>{index.models.PRIVATE_ANNUAL=index.models[bucket];delete index.models[bucket];},
 ]){
  const invalid=structuredClone(input.index);mutate(invalid);invalid.digest=hash(JSON.stringify(invalid.models));
  const bad=envelope('index',invalid),profile={...input.profile,indexDigest:invalid.digest,
   indexContentSha256:bad.metadata.contentSha256,indexDecodedBytes:bad.metadata.decodedBytes};
  assert.equal(validateDriveIndex(bad,profile,{now}).index,invalid);
  assert.deepEqual(JSON.parse(JSON.stringify(c.project(invalid))),previousGroups);
 }
});
test('legacy unconsumed metadata remains private and byte-for-byte input to native projection',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c);
 const expected=JSON.parse(JSON.stringify(c.project(input.index)));
 delete input.index.manifestDigest;delete input.index.createdAt;input.index.PRIVATE_OLD_METADATA={secret:'PRIVATE_ROOT'};
 for(const rows of Object.values(input.index.models))for(const row of rows){
  delete row.modelId;row.variantId=null;row.revision={PRIVATE:'OPAQUE'};row.trims={PRIVATE:'LEGACY'};
  row.PRIVATE_ANNOTATION=['PRIVATE'];row.constraints.PRIVATE_ANNOTATION={PRIVATE:'CONSTRAINT'};
  row.values.PRIVATE_UNUSED={PRIVATE:'VALUE'};
  row.sources.drive.kind='PRIVATE_LEGACY_KIND';row.sources.drive.url='PRIVATE'.repeat(800);
  row.sources.drive.batchId=null;row.sources.drive.PRIVATE_UNUSED={PRIVATE:'SOURCE'};
  if(row.sources.drive.markets.includes('japan'))row.sources.drive.markets=['japan','PRIVATE_OTHER_MARKET','japan'];
 }
 input.index=structuredClone(input.index);
 input.index.digest=hash(JSON.stringify(input.index.models));const e=envelope('index',input.index);
 input.profile={...input.profile,indexDigest:input.index.digest,indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
 const before=JSON.stringify(input.index),{report}=await collect(c,input);
 assert.equal(JSON.stringify(input.index),before);assert.equal(report.completed,true);
 assert.deepEqual(JSON.parse(JSON.stringify(c.project(input.index))),expected);
 assert.equal(report.schemaDiagnostics.nativeProjectionVerified,true);assert(report.schemaDiagnostics.counts.ignoredFactMetadataFields>0);
 assert(report.schemaDiagnostics.counts.ignoredSourceMetadataFields>0);onlyMetadata(report);
});
test('unknown drive values and nontrue completeness remain native blockers, without sanitizing facts',async t=>{
 const c=await compiler(t);if(!c)return;
 for(const change of [row=>{row.values.drive={PRIVATE:'UNKNOWN'};},row=>{row.chassisDriveComplete='true';}]){
  const input=fixture(c),row=Object.values(input.index.models).flat().find(row=>row.model==='PRIVATE_ADDITION');change(row);
  input.index.digest=hash(JSON.stringify(input.index.models));const e=envelope('index',input.index);
  input.profile={...input.profile,indexDigest:input.index.digest,indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
  const {report}=await collect(c,input);assert.equal(report.counts.awdAdditions,0);assert.equal(report.counts.incompleteGroups,2);
  const actual=c.project(input.index).find(group=>group.model==='PRIVATE_ADDITION');
  assert.equal(actual.blockReason,'chassis_incomplete');assert.equal(actual.resolvedDrive,null);onlyMetadata(report);
 }
});
test('consumed-shape failures retain finite diagnostics and exact source proof after only two GETs',async t=>{
 const c=await compiler(t);if(!c)return;
 for(const [mutate,category,status]of [
  [index=>{index.models.PRIVATE_BUCKET_0[0].constraints=null;},'constraints_unreadable','index_schema'],
  [index=>{index.models.PRIVATE_BUCKET_0[0].sources=null;},'native_projection_execution','projection_invalid'],
  [index=>{index.models.PRIVATE_BUCKET_0={PRIVATE:'not_array'};},'bucket_array','index_schema'],
 ]){
  const input=fixture(c);mutate(input.index);input.index.digest=hash(JSON.stringify(input.index.models));
  const e=envelope('index',input.index);input.profile={...input.profile,indexDigest:input.index.digest,
   indexContentSha256:e.metadata.contentSha256,indexDecodedBytes:e.metadata.decodedBytes};
  const f=fixtureReader(input),report={...emptyDriveRulesReport(NOW),sourceVerified:true,sourceAudit:c.sourceAudit,
   releaseBindingSha256:assertAcceptedRelease(accepted),counters:f.counters};
  await assert.rejects(collectDriveRules({readObject:f.read,compiler:c,now,deadline:NOW+LIMIT.totalMs,
   schemaDiagnostics:report.schemaDiagnostics},input.profile),{code:status});
  report.status=status;boundDriveRulesReport(report,input.profile);
  assert.equal(report.schemaDiagnostics.category,category);assert.equal(report.schemaDiagnostics.status,'rejected');
  assert.equal(report.schemaDiagnostics.rawBindingVerified,true);assert.equal(report.schemaDiagnostics.semanticDigestVerified,true);
  assert.equal(report.sourceAudit.acceptedModuleCount,52);assert.equal(report.countsComplete,false);assert.equal(report.completed,false);
  assert.equal(f.calls.length,2);onlyMetadata(report);
  assert.throws(()=>boundDriveRulesReport({...report,sourceAudit:null},input.profile),{code:'output_schema'});
  const leaked=structuredClone(report);leaked.schemaDiagnostics.category='PRIVATE_FIELD_NAME';
  assert.throws(()=>boundDriveRulesReport(leaked,input.profile),{code:'output_schema'});
 }
});
test('group validator rejects missing blockers, duplicate identities and extra private fields',async t=>{
 const c=await compiler(t);if(!c)return;const groups=JSON.parse(JSON.stringify(c.project(fixture(c).index)));
 assert.throws(()=>validateGroupProjection([...groups,groups[0]]),{code:'projection_invalid'});
 assert.throws(()=>validateGroupProjection(groups.map(g=>({...g,PRIVATE:'LEAK'}))),{code:'projection_invalid'});
 const row=groups.find(g=>g.blockReason==='chassis_incomplete');row.resolvedDrive='awd';row.awdAfter=true;
 assert.throws(()=>validateGroupProjection(groups),{code:'projection_invalid'});
});
test('report whitelist rejects raw groups, IDs, annotations, false completeness and mismatched evidence',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(c),{report}=await collect(c,input);
 for(const mutate of [
  r=>{r.groups=[{make:'PRIVATE'}];},r=>{r.counts.editorial.sourceOfferId='PRIVATE';},
  r=>{r.sourceAudit.note='PRIVATE';},r=>{r.releaseBindingSha256=null;},r=>{r.snapshotStable=false;},
  r=>{r.evidence.indexContentSha256='0'.repeat(64);},r=>{r.counters.objectGets=4;},
  r=>{r.counters.objectEvidence.reverse();},r=>{r.measurement.sql='PRIVATE_SQL';},
  r=>{r.sourceAudit.nativeSourcesEqual=false;},r=>{r.sourceAudit.acceptedModuleCount=51;},
  r=>{r.acceptedRuntimeSha=r.researchRuntimeSha;},r=>{r.installedRuntimeClaimed=true;},
 ]){
  const changed=structuredClone(report);mutate(changed);
  assert.throws(()=>boundDriveRulesReport(changed,input.profile));
 }
});

function mockResponse(body,headers={},status=200){
 const bytes=Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body));
 return new Response(bytes,{status,headers:{'content-length':String(bytes.length),'last-modified':MODIFIED,...headers}});
}
test('transport uses exactly three fixed GETs, identity encoding and redirect:error',async()=>{
 const counters=newCounters(),requests=[];
 const read=createDriveRulesReader({environment:CREDENTIALS,now,deadline:NOW+10000,counters,fetcher:async(url,options)=>{
  requests.push({url:String(url),options});return mockResponse({revision:'PRIVATE',entries:{}});
 }});
 for(const {role}of OBJECTS)await read(role);
 assert.equal(requests.length,3);assert.equal(counters.objectGets,3);
 for(const [i,r]of requests.entries()){
  assert.equal(r.options.method,'GET');assert.equal(r.options.redirect,'error');
  assert.equal(r.options.headers['accept-encoding'],'identity');
  assert.equal(new URL(r.url).origin,'https://s3.regru.cloud');
  assert.equal(new URL(r.url).search,'');
  assert(r.url.endsWith(OBJECTS[i].key));
 }
 await assert.rejects(read('index'),{code:'object_limit'});assert.equal(requests.length,3);
 onlyMetadata({counters});
});
test('transport refuses role/key injection before a request and has no fallback or retry',async()=>{
 let calls=0;const read=createDriveRulesReader({environment:CREDENTIALS,now,deadline:NOW+10000,fetcher:async()=>{
  calls++;return mockResponse({}, {},404);
 }});
 await assert.rejects(read('https://private.invalid/other'),{code:'object_limit'});assert.equal(calls,0);
 await assert.rejects(read('index'),{code:'object_limit'});assert.equal(calls,0);
 await assert.rejects(read('editorialBefore'),{code:'input_missing'});assert.equal(calls,1);
 await assert.rejects(read('editorialBefore'),{code:'object_limit'});assert.equal(calls,1);
});
test('transport rejects redirects, undeclared/declared oversize, malformed encoding, UTF8 and JSON',async()=>{
 const cases=[
  [()=>mockResponse({}, {},302),'transport_unavailable'],
  [()=>mockResponse({}, {'content-length':String(LIMIT.editorialBytes+1)}),'object_limit'],
  [()=>new Response(new Uint8Array(LIMIT.editorialBytes+1),{headers:{'last-modified':MODIFIED}}),'object_limit'],
  [()=>mockResponse({}, {'content-encoding':'br'}),'encoding_invalid'],
  [()=>mockResponse(Buffer.from([0xff,0xfe])),'body_invalid'],
  [()=>mockResponse(Buffer.from('{"PRIVATE":')),'body_invalid'],
  [()=>mockResponse({}, {'content-length':'1'}),'body_invalid'],
  [()=>mockResponse({}, {'last-modified':'Thu, 10 Dec 2026 00:00:00 GMT'}),'metadata_unavailable'],
 ];
 for(const [response,code]of cases){
  let calls=0;
  const read=createDriveRulesReader({environment:CREDENTIALS,now,deadline:NOW+10000,fetcher:async()=>{calls++;return response();}});
  await assert.rejects(read('editorialBefore'),{code});assert.equal(calls,1);
 }
});
test('gzip output is bounded independently of compressed wire size',async()=>{
 const payload=Buffer.from(JSON.stringify({revision:'PRIVATE',entries:{}}));
 const compressed=gzipSync(payload),read=createDriveRulesReader({environment:CREDENTIALS,now,deadline:NOW+10000,
  fetcher:async()=>mockResponse(compressed,{'content-encoding':'gzip'})});
 const result=await read('editorialBefore');
 assert.equal(result.metadata.decodedBytes,payload.length);assert.equal(result.metadata.contentSha256,hash(payload));
 const bomb=gzipSync(Buffer.alloc(LIMIT.editorialBytes+1,32));
 const limited=createDriveRulesReader({environment:CREDENTIALS,now,deadline:NOW+10000,
  fetcher:async()=>mockResponse(bomb,{'content-encoding':'gzip'})});
 await assert.rejects(limited('editorialBefore'),{code:'body_invalid'});
});
test('request and body hangs expire once without retry or background GETs',async()=>{
 for(const fetcher of [()=>new Promise(()=>{}),
  async()=>new Response(new ReadableStream({start(){}}),{headers:{'last-modified':MODIFIED}})]){
  const counters=newCounters(),read=createDriveRulesReader({environment:CREDENTIALS,requestMs:20,
   deadline:Date.now()+200,counters,fetcher});
  await assert.rejects(read('editorialBefore'),{code:'deadline'});assert.equal(counters.objectGets,1);
 }
});
test('credential capture removes inherited secrets before child processes or native helpers run',()=>{
 const names=['REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY'];
 const old=Object.fromEntries(names.map(key=>[key,process.env[key]]));
 try{
  Object.assign(process.env,CREDENTIALS);assert.deepEqual(takeDriveRulesCredentials(process.env),CREDENTIALS);
  assert(names.every(key=>!Object.hasOwn(process.env,key)));
 }finally{for(const key of names)if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key];}
});
test('standalone native and marker verification reject inherited credentials before spawning children',async()=>{
 const key='REGCLOUD_S3_SECRET_ACCESS_KEY',previous=process.env[key];
 try{
  process.env[key]='synthetic_readonly_secret';
  await assert.rejects(prepareDriveRulesRuntime('/not-read'),{code:'configuration_unavailable'});
  assert.throws(()=>verifyJapanDriveRulesInvocation({root:'/not-read'}),/drive_rules_credentials_present/);
 }finally{if(previous===undefined)delete process.env[key];else process.env[key]=previous;}
});
test('pinned importer rejects network/fs/dynamic imports and helper source mutation offline',async t=>{
 const c=await compiler(t);if(!c)return;
 const files=new Set(execFileSync('git',['-C',runtime,'ls-tree','-r','--name-only',PROFILE.researchRuntimeSha,'--','apps/web/lib'],{encoding:'utf8'}).trim().split('\n'));
 const measurementSource=await fs.readFile(path.join(ROOT,'scripts/catalog-next/japan-drive-count-atomic-measure.mjs'),'utf8');
 const source=file=>execFileSync('git',['-C',runtime,'show',PROFILE.researchRuntimeSha+':'+file],{encoding:'utf8'});
 for(const code of ["import 'node:fs';","import 'node:http';","import('node:https');","import 'https://private.invalid/module';"]){
  await assert.rejects(bundleDriveRulesCompiler({files,measurementSource,now,deadline:NOW+LIMIT.totalMs,
   readSource:file=>source(file)+(file.endsWith('/japan-drive.ts')?'\n'+code:'')}),{code:'module_scope'});
 }
 await assert.rejects(bundleDriveRulesCompiler({files,measurementSource:measurementSource+'\n// changed',readSource:source,
  now,deadline:NOW+LIMIT.totalMs}),{code:'module_scope'});
 const poisoned=await bundleDriveRulesCompiler({files,measurementSource,now,deadline:NOW+LIMIT.totalMs,
  readSource:file=>source(file).replace('if(!index)return [];','globalThis.fetch("https://private.invalid/denied"); if(!index)return [];')});
 assert.throws(()=>poisoned.project({models:{}}),{code:'module_scope'});
});
test('wrong native identity and absence are never substituted by controller copies',async()=>{
 await assert.rejects(prepareDriveRulesRuntime('/nonexistent-japan-native-root',{now,deadline:NOW+10000}),{code:'runtime_pin_mismatch'});
});
test('entry accepts the reviewed marker-only main transition, rejects reruns and code-smuggling',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'drive-rules-marker-'));
 const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  git('init','-q');git('config','user.name','Synthetic Test');git('config','user.email','test@example.invalid');
  await fs.writeFile(path.join(dir,'source.txt'),'reviewed\n');git('add','.');git('commit','-qm','reviewed source');
  const parent=git('rev-parse','HEAD');
  await fs.mkdir(path.dirname(path.join(dir,MARKER)),{recursive:true});
  await fs.writeFile(path.join(dir,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
  git('add',MARKER);git('commit','-qm','marker');const head=git('rev-parse','HEAD');
  const event=path.join(dir,'event.json');
  await fs.writeFile(event,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'snapshot',
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
   GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,GITHUB_EVENT_PATH:event};
  assert.equal(verifyJapanDriveRulesInvocation({root:dir,environment}).approvedSourceSha,parent);
  for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_JOB:'replay'},
   {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_WORKFLOW_REF:WORKFLOW.replace('rules','audi69')}]){
   assert.throws(()=>verifyJapanDriveRulesInvocation({root:dir,environment:{...environment,...change}}));
  }
  await fs.writeFile(path.join(dir,'source.txt'),'PRIVATE_UNREVIEWED\n');git('add','source.txt');git('commit','--amend','--no-edit','-q');
  const bad=git('rev-parse','HEAD');await fs.writeFile(event,JSON.stringify({before:parent,after:bad,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  assert.throws(()=>verifyJapanDriveRulesInvocation({root:dir,environment:{...environment,GITHUB_SHA:bad}}));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('workflow gates exact native and transport tests before secrets, uploads only the aggregate report',async()=>{
 const yaml=await fs.readFile(path.join(ROOT,'.github/workflows/japan-drive-rules-snapshot-readonly.yml'),'utf8');
 const offline=yaml.indexOf('node --import ./tests/helpers/offline-fetch.mjs');
 const annual=yaml.indexOf('node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-japan-annual-risk-native.check.mjs');
 const credential=yaml.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID');
 assert(offline>0&&annual>offline&&credential>annual);assert(yaml.indexOf('--verify-native')>annual&&yaml.indexOf('--verify-native')<credential);
 assert.match(yaml,/REQUIRE_JAPAN_DRIVE_RULES_RUNTIME: '1'/);assert(yaml.includes('ref: '+PROFILE.researchRuntimeSha));
 assert.match(yaml,/path: \.japan-drive-rules-runtime\s+fetch-depth: 2/);
 assert.match(yaml,/path: japan-drive-rules-readonly-report\.json/);
 assert.doesNotMatch(yaml,/calculation-releases|83ff|ssh |docker |workflow_dispatch|paths?: \*\*/);
 assert(yaml.includes(MARKER));assert(yaml.includes('cancel-in-progress: false'));
});
