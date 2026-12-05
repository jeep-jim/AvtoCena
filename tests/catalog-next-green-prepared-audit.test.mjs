import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {buildGreenGeneration} from '../scripts/catalog-next/green-generation.mjs';
import {savePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {auditGreenPreparedGeneration} from '../scripts/catalog-next/green-prepared-audit.mjs';
import {runGreenPreparedAudit,GREEN_PREPARED_AUDIT_REFERENCE,GREEN_PREPARED_AUDIT_MARKER,
 GREEN_PREPARED_AUDIT_OPERATION,GREEN_PREPARED_AUDIT_WORKFLOW} from '../scripts/catalog-next/green-prepared-audit-entry.mjs';

const execute=promisify(execFile),sha=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)),digest=value=>sha(json(value));
const at='2026-12-05T14:47:58.129Z',pricedAt='2026-12-05T16:45:27.582Z',runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66';
const owner={runId:'234',attempt:'1',revision:'b'.repeat(40)},sourceRoot='catalog/market-rebuild/v1/green/runs/123/1/source/';
const write=async(root,name,value)=>{const filename=path.join(root,name),body=Buffer.isBuffer(value)?value:json(value);await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,body);return {file:name,bytes:body.length,sha256:sha(body)};};
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();

async function fixture(t,{empty=false,changeContext}={}){
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'green-prepared-audit-test-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const source=(empty?[]:[1,2,3]).map(n=>({id:'green-'+n,sourceOfferId:String(n),sourceId:'akebono_green_japan_open',market:'japan',offerType:'fixed',status:'active',
  make:'private-make-do-not-report',model:'private-model-do-not-report',year:2020,sourcePrice:n===3?null:100001+n,sourceCurrency:'JPY',
  fuel:n===1?'petrol':undefined,powerHp:n===3?undefined:150,engineCc:1998,images:n===2?[]:[{id:'p'+n,url:'https://img.akebono.world/private.jpg'}],
  operational:{fuelDefaultBlocked:n!==1,vin:'private-vin-do-not-report'},firstSeenAt:at,updatedAt:at,totalRub:null,catalogPricingMode:'seller'}));
 const snapshot={version:1,sourceCount:source.length,updatedAt:at,items:source},count=source.length;
 const manualData={'catalog-editorial/current.json':{revision:'fixture',entries:{}},
  'offer-calculation-previews/current.json':{version:1,entries:{}},'knowledge/management-vehicle-parameters/v1/current.json':{version:1,models:{}}};
 const fx={version:1,market:'japan',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:pricedAt,observedAt:pricedAt,rates:{}};
 const receipt={version:1,kind:'green-pricing-context-v1',market:'green',pricingMarket:'japan',runtimeSha,
  sourceObservedAt:at,pricingAsOf:pricedAt,sourceBinding:{sourceCollectionSha:'a'.repeat(64)},sourceSnapshotSha256:digest(snapshot),
  counts:{sourceOffers:count,savedCalculations:0,managementModels:0},fxBatch:{receipt:fx,receiptSha256:digest(fx)},
  files:Object.entries({'catalog/green-corner/current.json':snapshot,...manualData}).map(([file,value])=>({file,bytes:json(value).length,sha256:digest(value)}))};
 const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],calculations={},cityPrices={};
 for(const raw of source){
  const priced=raw.sourceOfferId==='1',seller=raw.sourceOfferId==='2',amount=1000000.4;
  const full={...raw,calculationStatus:'needs_data',...(priced||seller?{sellerPriceRub:500000}:{}),
   ...(priced?{japanDeliveredPreview:{totalRub:amount,estimated:true}}:{}),...(seller?{encyclopediaCalculation:{version:1}}:{})};
  offers.push(full);dispositions.push({id:full.id,sourceOfferId:full.sourceOfferId,state:priced?'priced':seller?'seller_only':'unpriced',
   admitted:true,reason:priced?'japan_preview':'needs_data',missing:priced?[]:seller?['validated_japan_preview_parameters']:['power_hp','private-record-do-not-report']});
  cityPrices[full.id]={baseRub:priced?amount:null,values:{'Владивосток':priced?amount:null,'__unquoted__':priced?amount:null},
   quoteStatuses:{'Владивосток':'estimated','__unquoted__':'needs_quote'},patches:priced?{'Владивосток':{},'__unquoted__':{}}:{},legacyBudgetValues:{}};
  if(priced)calculations[full.id]={path:'japan_preview',parameters:{},calculation:{totalRub:amount,breakdown:[{id:'car',amountRub:amount}],customs:{status:'ready'}}};
 }
 const batch={version:1,completed:true,kind:'green-pricing-batch-v1',market:'green',pricingMarket:'japan',contextReceiptSha256:context.receiptSha256,
  sourceCollectionSha:'a'.repeat(64),runtimeSha,sourceObservedAt:at,pricingAsOf:pricedAt,networkAttempts:0,storageWrites:0,unsealedReads:0,
  deliveryCities:['Владивосток'],deliveryTariffVersion:'synthetic-fixture',offers,dispositions,calculations,cityPrices};
 const built=await buildGreenGeneration({context,normalizedSnapshot:snapshot,sourceRoot,sourceIdentity:{runId:'123',attempt:'1',revision:'c'.repeat(40)},
  captureComplete:true,paginationProof:{version:1,kind:'green-declared-stock-pagination-proof-v1',scopeSha256:'d'.repeat(64),rawRows:count,
   pageSize:50,pageCount:1,providerReportedCount:count,uniqueSourceIds:count,fixedRequestScope:true,stableTotalCount:true,exactPageCardinality:true,uniqueIds:true,
   terminalOffset:0,terminalRows:count,upstreamAtomicSnapshot:false},preparedBatch:batch,generationId:'gen_green_234_1',outputDirectory:path.join(parent,'built')});
 const baseline={version:1,sourceCount:count,updatedAt:'2026-11-20T00:00:00.000Z',items:source.map((row,index)=>({...row,fuel:'petrol',sourcePrice:90000,
  ...(index===0?{totalRub:900000.4,catalogPricingMode:'ready',calculationStatus:'ready'}:{}),...(index===1?{japanDeliveredPreview:{totalRub:800000.4}}:{})}))};
 const archived=path.join(parent,'context');await fs.mkdir(archived);
 const baselinePin=await write(archived,'evidence/baseline/current.json',baseline);
 await write(archived,'GREEN_PRICING_CONTEXT.json',receipt);await write(archived,'data/catalog/green-corner/current.json',snapshot);
 await write(archived,'GREEN_RUNTIME_INPUTS.json',{version:1,kind:'green-runtime-inputs-v1',sourceSnapshotSha256:digest(snapshot),baseline:baselinePin,
  objects:[{key:'catalog/green-corner/current.json',first:{sha256:baselinePin.sha256},rechecked:{sha256:baselinePin.sha256}}]});
 await write(archived,'NORMALIZATION_CONTEXT.json',{version:1,kind:'green-normalization-context-v1',sourceCollectionSha:'a'.repeat(64),
  normalizedSnapshotSha256:digest(snapshot),baseline:baselinePin,completion:{normalizationComplete:true,rows:count}});
 await write(archived,'NORMALIZATION.ndjson',Buffer.from(source.map((row,index)=>JSON.stringify({id:row.id,sourceOfferId:row.sourceOfferId,
  source:{collectionSha256:'a'.repeat(64)},reasons:index?['unknown_fuel']:[],preservation:{baselineMatched:true,fields:['powerHp'],
   rejectedFields:index?['unproven_fuel_powertrain']:[],identityConflicts:[],photos:index===1?'missing':'source'}})).join('\n')+(count?'\n':'')));
 for(const [file,value] of Object.entries(manualData))await write(archived,'data/'+file,value);
 await changeContext?.(archived);
 const archive=path.join(parent,'PRICING_CONTEXT.tar.gz');await execute('/bin/tar',['-czf',archive,'-C',archived,'.']);
 const objects=new Map(),reads=[],writes=[];
 const rawStorage={market:'green',assertPrivateBucket:async()=>({verified:true}),read:async key=>{reads.push(key);const data=objects.get(key);return data?{found:true,data:Buffer.from(data)}:{found:false,data:null};},
  write:async(key,body,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(!objects.has(key));objects.set(key,Buffer.from(body));writes.push(key);}};
 const writable=createPrivateParserGenerationStorage({market:'green',owner,storage:rawStorage});
 const files=Object.fromEntries(Object.values(built.manifest.files).map(file=>[file.name,path.join(parent,'built',file.name)]));
 files['GENERATION.json']=built.manifestPath;files['PRICING_CONTEXT.tar.gz']=archive;
 const saved=await savePrivateParserGeneration({market:'green',storage:writable,owner,files,
  binding:{market:'green',generationId:built.manifest.generationId,runtimeSha,sourceDescriptorSha256:built.manifest.files.source.sha256,generationManifestSha256:built.manifestSha256}});
 const storage=Object.freeze({assertPrivateBucket:writable.assertPrivateBucket,getBinary:writable.getBinary});reads.length=0;writes.length=0;
 const reference={generationId:built.manifest.generationId,manifestSha256:built.manifestSha256,sourceObservedAt:at,pricingAsOf:pricedAt,
  sourceRoot,sourceReceiptSha256:'a'.repeat(64),receiptSha256:saved.receiptSha256,runtimeSha,owner};
 return {parent,storage,reference,objects,reads,writes,saved};
}

test('actual generation/private-archive audit explains seller-only fields and historical overlap without printing values',async t=>{
 const f=await fixture(t),report=await auditGreenPreparedGeneration({...f,outputDirectory:path.join(f.parent,'restored')});
 assert.equal(report.summary.sourceRows,3);assert.equal(report.summary.pricedRows,1);assert.equal(report.summary.sellerOnlyRows,1);assert.equal(report.summary.unpricedRows,1);
 assert.equal(report.summary.missing.validated_japan_preview_parameters,1);assert.equal(report.summary.missing.other_code,1);
 assert.equal(report.byState.seller_only.normalizedBeforePricing.unknownFuelRows,1);
 assert.equal(report.byState.seller_only.prepared.positivePowerHpRows,1);assert.equal(report.byState.seller_only.prepared.encyclopediaCalculationRows,1);
 assert.equal(report.normalization.rejectedFields.unproven_fuel_powertrain,2);
 assert.equal(report.historical.oldReadyPositiveTotalRows,1);assert.equal(report.historical.oldReadyPositiveTotalToNewBaseNullRows,0);
 assert.equal(report.historical.oldAnyRecordedDeliveredPriceRows,2);assert.equal(report.historical.oldAnyRecordedDeliveredPriceToNewBaseNullRows,1);
 assert.equal(report.historical.oldKnownFuelToNormalizedUnknownRows,2);assert.equal(report.runtimeReplayed,false);
 assert.equal(f.writes.length,0);assert.ok(f.reads.every(key=>key.startsWith(parserMarketScope('green').generationRoot(owner)+'/')));
 assert.doesNotMatch(JSON.stringify(report),/green-[123]|private-(?:make|model|vin|record)|1000000\.4|800000\.4|900000\.4/);
});
test('complete empty generation audits as zero rows rather than an unreadable source',async t=>{
 const f=await fixture(t,{empty:true}),report=await auditGreenPreparedGeneration({...f,outputDirectory:path.join(f.parent,'restored')});
 assert.equal(report.summary.sourceRows,0);assert.equal(report.normalization.rows,0);assert.equal(report.historical.overlapRows,0);assert.equal(report.byState.seller_only.rows,0);
});
test('changed stored part fails before any context or private result is exposed',async t=>{
 const f=await fixture(t),part=f.saved.receipt.files.find(file=>file.name==='PRICING_CONTEXT.tar.gz').parts[0];
 f.objects.set(part.key,Buffer.from('corrupt archive'));
 await assert.rejects(auditGreenPreparedGeneration({...f,outputDirectory:path.join(f.parent,'restored')}),/part_checksum/);
 assert.equal(f.writes.length,0);
});
test('matching private archive hash cannot hide a baseline or normalized context mismatch',async t=>{
 for(const name of ['baseline','snapshot'])await t.test(name,async t=>{
  const f=await fixture(t,{changeContext:async root=>{
   const filename=name==='baseline'?'evidence/baseline/current.json':'data/catalog/green-corner/current.json';
   const value=JSON.parse(await fs.readFile(path.join(root,filename),'utf8'));value.updatedAt='2026-01-01T00:00:00.000Z';await write(root,filename,value);
  }});
  await assert.rejects(auditGreenPreparedGeneration({...f,outputDirectory:path.join(f.parent,'restored')}),/(?:baseline_binding|archived_context_binding)/);
 });
});
test('archive extraction rejects even an unselected link before following it',async t=>{
 const f=await fixture(t,{changeContext:root=>fs.symlink('/etc/passwd',path.join(root,'unselected-link'))});
 await assert.rejects(auditGreenPreparedGeneration({...f,outputDirectory:path.join(f.parent,'restored')}),/context_extract/);
});

async function nativeFixture(t,{extra=false}={}){
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'green-prepared-audit-native-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const root=path.join(parent,'repo'),event=path.join(parent,'event.json');await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
 await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');await git(root,'add','--all');await git(root,'commit','-qm','reviewed controller');
 const accepted=await git(root,'rev-parse','HEAD');await fs.writeFile(path.join(root,GREEN_PREPARED_AUDIT_MARKER),JSON.stringify({version:1,operation:GREEN_PREPARED_AUDIT_OPERATION,approvedSourceSha:accepted}));
 if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');await git(root,'add','--all');await git(root,'commit','-qm','marker');const source=await git(root,'rev-parse','HEAD');
 await fs.writeFile(event,JSON.stringify({before:accepted,after:source,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 return {root,environment:{GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
  GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:source,GITHUB_EVENT_PATH:event,GITHUB_RUN_ID:'999',GITHUB_JOB:'audit',
  GITHUB_WORKFLOW_REF:GREEN_PREPARED_AUDIT_WORKFLOW,RUNNER_TEMP:parent,YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'private-secret-do-not-report'}};
}
const auditSummary=reference=>({kind:'green-prepared-static-audit-v1',generationId:reference.generationId,manifestSha256:reference.manifestSha256,
 privateReceiptSha256:reference.receiptSha256,sourceObservedAt:reference.sourceObservedAt,pricingAsOf:reference.pricingAsOf,
 runtimeReplayed:false,sourceRawFetched:false,priceValuesReported:false,offerIdentifiersReported:false,publicationAuthority:false});
function dependencies(){
 const calls=[];return {calls,clock:()=>pricedAt,createStorage:()=>({assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
  read:async()=>{calls.push('read');return {found:true,data:Buffer.from('{}')};},write:()=>assert.fail('no remote write'),list:()=>assert.fail('no list'),remove:()=>assert.fail('no remove')}),
  audit:async({storage,reference})=>{
   for(const method of ['putBinary','write','list','remove','readControls'])assert.equal(storage[method],undefined);
   await storage.getBinary(parserMarketScope('green').generationRoot(reference.owner)+'/complete.json');return auditSummary(reference);
  }};
}
test('native audit binds the exact prepared reference and only exposes read-only generation capability',async t=>{
 const f=await nativeFixture(t),deps=dependencies(),report=await runGreenPreparedAudit({...f,...deps});
 assert.equal(report.passed,true,report.errorCode);assert.equal(report.completed,true);assert.deepEqual(report.reference,GREEN_PREPARED_AUDIT_REFERENCE);
 assert.equal(report.storageReadCalls,1);assert.deepEqual(deps.calls,['privacy','read']);
 for(const key of ['sourceRequests','officialFxRequests','hostRequests','marketStateWrites','storageWriteCalls','storageDeleteCalls'])assert.equal(report[key],0);
 assert.equal(report.published,false);assert.equal(report.activated,false);assert.doesNotMatch(JSON.stringify(report),/private-secret/);
});
test('native audit refuses saved stock, mutable inputs, foreign generations and unneeded private files',async t=>{
 const prefix=parserMarketScope('green').generationRoot(GREEN_PREPARED_AUDIT_REFERENCE.owner);
 for(const key of [GREEN_PREPARED_AUDIT_REFERENCE.sourceRoot+'collection.json','catalog/green-corner/current.json',
  prefix.replace('/47543682540/','/999/')+'/complete.json',prefix+'/files/query.sqlite/0-'+'a'.repeat(64)])await t.test(key,async t=>{
   const f=await nativeFixture(t),deps=dependencies();deps.audit=async({storage})=>storage.getBinary(key);
   const report=await runGreenPreparedAudit({...f,...deps});assert.equal(report.passed,false);assert.equal(report.storageReadCalls,0);assert.ok(!deps.calls.includes('read'));
  });
});
test('unverified privacy and foreign invocation fail before private input reads',async t=>{
 const f=await nativeFixture(t),deps=dependencies();
 const report=await runGreenPreparedAudit({...f,...deps,createStorage:()=>({assertPrivateBucket:async()=>({verified:false})})});assert.equal(report.passed,false);assert.equal(report.storageReadCalls,0);
 for(const patch of [{GITHUB_JOB:'prepare'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
  {GITHUB_WORKFLOW_REF:GREEN_PREPARED_AUDIT_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
  await assert.rejects(runGreenPreparedAudit({...f,...deps,environment:{...f.environment,...patch}}),/(?:readonly_invocation|green_prepared_audit_native)_/);
 const changed=await nativeFixture(t,{extra:true});await assert.rejects(runGreenPreparedAudit({...changed,...deps}),/marker_only_diff/);assert.deepEqual(deps.calls,[]);
});
