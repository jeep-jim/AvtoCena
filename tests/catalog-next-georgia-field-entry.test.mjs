import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {GEORGIA_FIELD_PLAN,GEORGIA_FIELD_MARKER,GEORGIA_FIELD_OPERATION,GEORGIA_FIELD_WORKFLOW,
  GEORGIA_FIELD_PARENT,GEORGIA_FIELD_PARENT_FILES,GEORGIA_FIELD_ACCEPTED_PARENT_FILES,GEORGIA_FIELD_SOURCE_ROWS,GEORGIA_FIELD_ROWS,GEORGIA_FIELD_REQUIRED_DRIVE,
  GEORGIA_FIELD_REQUIRED_MAZDA,checkedGeorgiaFieldRequiredDrive,checkedGeorgiaFieldRequiredMazda,validateGeorgiaFieldPlan,readGeorgiaFieldPlan,
  verifyGeorgiaFieldInvocation,readGeorgiaFieldParent,runGeorgiaFieldPreparation} from '../scripts/catalog-next/georgia-field-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {georgiaProviderPreservingDescriptor} from '../scripts/catalog-next/georgia-provider-preserving-schema.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingFixture} from './helpers/georgia-preserving-source-fixture.mjs';

const execute=promisify(execFile),model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia');
const AUTO='autopapa_georgia_open',CANARY='PRIVATE_FIELD_ENTRY_CANARY',hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)),digest=value=>hash(json(value));
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const candidateNames=[...GEORGIA_FIELD_ACCEPTED_PARENT_FILES,'FIELD_ENRICHMENT.json'];
const planValue=()=>({version:1,kind:'georgia-saved-field-plan-v1',market:'georgia',parent:structuredClone(GEORGIA_FIELD_PARENT)});
const provider={sourceId:AUTO,identity:{runId:'47616667691',attempt:'1',revision:'a'.repeat(40)},
  sourceRoot:'catalog/market-rebuild/v1/georgia/runs/47616667691/1/source/providers/autopapa_georgia_open/',collectionSha256:'b'.repeat(64)};
const requiredDriveRecord=()=>({record:{sourceId:AUTO,sourceOfferId:GEORGIA_FIELD_REQUIRED_DRIVE.sourceOfferId,
 id:GEORGIA_FIELD_REQUIRED_DRIVE.offerId,fields:{drive:{status:'missing',value:null,witness:null}}},
 detailDrive:{version:1,kind:'georgia-autopapa-saved-drive-v1',offerId:GEORGIA_FIELD_REQUIRED_DRIVE.offerId,
  sourceOfferId:GEORGIA_FIELD_REQUIRED_DRIVE.sourceOfferId,value:'awd',source:'autopapa_detail_spec_v1',
  body:{bytes:100,sha256:'1'.repeat(64)},journalLineSha256:'2'.repeat(64)},
 decisions:{drive:{outcome:'filled',fullChanged:true,projectionChanged:true,indexChanged:true}}});
const requiredMazdaRecord=()=>({record:{sourceId:AUTO,sourceOfferId:GEORGIA_FIELD_REQUIRED_MAZDA.sourceOfferId,
 id:GEORGIA_FIELD_REQUIRED_MAZDA.offerId,fields:{drive:{status:'missing',value:null,witness:null},powerHp:{status:'missing',value:null,witness:null}}},
 detailDrive:{version:1,kind:'georgia-autopapa-saved-drive-v1',offerId:GEORGIA_FIELD_REQUIRED_MAZDA.offerId,
  sourceOfferId:GEORGIA_FIELD_REQUIRED_MAZDA.sourceOfferId,value:'awd',source:'autopapa_detail_spec_v1',
  body:{bytes:200,sha256:'3'.repeat(64)},journalLineSha256:'4'.repeat(64)},
 detailPowerHp:{version:1,kind:'georgia-autopapa-saved-power-hp-v1',offerId:GEORGIA_FIELD_REQUIRED_MAZDA.offerId,
  sourceOfferId:GEORGIA_FIELD_REQUIRED_MAZDA.sourceOfferId,value:156,source:'autopapa_detail_spec_v1',
  body:{bytes:200,sha256:'3'.repeat(64)},journalLineSha256:'4'.repeat(64)},
 decisions:{drive:{outcome:'filled',fullChanged:true,projectionChanged:true,indexChanged:true},
  powerHp:{outcome:'filled',fullChanged:true,projectionChanged:true,indexChanged:true}}});

test('the current accepted parent adds its retained gallery without changing historical gallery profiles',()=>{
  assert.equal(GEORGIA_FIELD_PARENT_FILES.length,13);
  assert.equal(GEORGIA_FIELD_PARENT_FILES.includes('RETAINED_GALLERY_SOURCE.ndjson'),false);
  assert.deepEqual(GEORGIA_FIELD_ACCEPTED_PARENT_FILES,[...GEORGIA_FIELD_PARENT_FILES,'RETAINED_GALLERY_SOURCE.ndjson']);
  assert.equal(new Set(GEORGIA_FIELD_ACCEPTED_PARENT_FILES).size,14);
});

// These collaborators exercise the native entry's authority and routing only.
// They do not attest to a full source replay or implement the extractor,
// derivative builder or saver. Their independent integration suites exercise
// real source records and bytes. Accepted state and marker verification here
// use the real canonical state reader and real Git commit transitions.
async function fixture(t,{extra=false,operation=GEORGIA_FIELD_OPERATION,changePlan}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-entry-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json'),plan=planValue();changePlan?.(plan);
  await fs.mkdir(path.dirname(path.join(root,GEORGIA_FIELD_PLAN)),{recursive:true});
  await fs.mkdir(path.dirname(path.join(root,GEORGIA_FIELD_MARKER)),{recursive:true});
  await fs.writeFile(path.join(root,GEORGIA_FIELD_PLAN),json(plan));await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');
  await git(root,'init','-q','--initial-branch=main');await git(root,'add','--all');await git(root,'commit','-qm','reviewed field preparation');
  const approved=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,GEORGIA_FIELD_MARKER),json({version:1,operation,approvedSourceSha:approved}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','field preparation marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(eventPath,json({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:eventPath,
    GITHUB_RUN_ID:'77001',GITHUB_JOB:'prepare',GITHUB_WORKFLOW_REF:GEORGIA_FIELD_WORKFLOW,RUNNER_TEMP:directory};
  const owner={runId:'77001',attempt:'1',revision},ownRoot=scope.generationRoot(owner),calls=[],written=new Map();
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-07T01:00:00.000Z',
    publicationNonce:'a'.repeat(32),current:structuredClone(GEORGIA_FIELD_PARENT),rollback:null};
  const source={market:'georgia',sourceCount:GEORGIA_FIELD_SOURCE_ROWS,sourceRoot:GEORGIA_FIELD_PARENT.sourceRoot,
    sourceCollectionSha:GEORGIA_FIELD_PARENT.sourceReceiptSha256,providerReferences:[structuredClone(provider)]};
  const completion={version:1,kind:'georgia-saved-fields-completion-v1',replayComplete:true,sourceRows:GEORGIA_FIELD_SOURCE_ROWS,rows:GEORGIA_FIELD_SOURCE_ROWS,retainedRows:0,
    sourceCollectionSha256:GEORGIA_FIELD_PARENT.sourceReceiptSha256,providerCollectionSha256:provider.collectionSha256,
    recordsSha256:'c'.repeat(64),fields:Object.fromEntries(['mileageKm','bodyType','transmission','drive','powerHp'].map(field=>
      [field,{exact:GEORGIA_FIELD_SOURCE_ROWS,missing:0,ambiguous:0,conflict:0}])),publicationAuthority:false};
  const coverageFields=structuredClone(completion.fields);
  let streamFinished=false,lastGeneration=null;
  const args={root,environment,clock:()=> '2026-12-07T08:00:00.000Z',plan,owner,ownRoot,calls,written,accepted,source,completion,
    assertEnabled:async sourceId=>{assert.equal(sourceId,AUTO);calls.push('enabled');return true;},
    createStorage:()=>{calls.push('storage');return {market:'georgia',assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
      read:async key=>{calls.push('read:'+key);if(key===model.keys.accepted)return {found:true,etag:'"accepted"',data:model.bytes(accepted)};
        return {found:true,etag:'"immutable"',data:written.get(key)??Buffer.from('routing fixture')};},
      write:async(key,bytes,condition)=>{calls.push('write:'+key);assert.deepEqual(condition,{ifNoneMatch:'*'});
        assert.equal(written.has(key),false);written.set(key,Buffer.from(bytes));}};},
    restore:async input=>{calls.push('restore');assert.equal(input.expectedReceiptSha256,GEORGIA_FIELD_PARENT.receiptSha256);
      assert.deepEqual(input.names,GEORGIA_FIELD_ACCEPTED_PARENT_FILES);assert.equal(input.storage.list,undefined);assert.equal(input.storage.remove,undefined);
      await input.storage.getBinary(input.storage.root+'/complete.json');
      return {paths:{},receipt:{binding:{sourceDescriptorSha256:'d'.repeat(64)}}};},
    readParent:async()=>({manifest:{},source}),
    openFields:async input=>{calls.push('open');assert.deepEqual(input.source,source);await input.assertAuthority();
      assert.equal(input.storage.write,undefined);assert.equal(input.storage.remove,undefined);await input.storage.read(source.sourceRoot+'collection.json');
      const remote=await input.openProviderStorage(provider);assert.equal(remote.root,provider.sourceRoot);
      await remote.read(provider.sourceRoot+'collection.json');
      return {records:(async function*(){yield 'source-capability-routing-token';streamFinished=true;})(),getCompletion(){
        assert.equal(streamFinished,true);return completion;}};},
    build:async input=>{calls.push('build');assert.deepEqual(input.expectedParentReference,GEORGIA_FIELD_PARENT);
      assert.equal(input.generationId,'gen_georgia_77001_1');await input.assertAuthority();
      const records=[];for await(const record of input.fieldRecords)records.push(record);assert.deepEqual(records,['source-capability-routing-token']);
      const enrichment={version:1,kind:'georgia-saved-field-derivative-v1',parent:{generationId:GEORGIA_FIELD_PARENT.generationId,
        manifestSha256:GEORGIA_FIELD_PARENT.manifestSha256,receiptSha256:GEORGIA_FIELD_PARENT.receiptSha256},
        evidence:{name:'FIELD_ENRICHMENT.json',bytes:2,sha256:'e'.repeat(64)},sourceDescriptorSha256:'d'.repeat(64),
        providerCollectionSha256:provider.collectionSha256,policy:'fill_missing_preserve_existing_v1',
        monetaryFieldsPreserved:true,cityLedgersPreserved:true,sourceAndPricingDatesPreserved:true,galleriesPreserved:true,pricingInputsPreserved:true};
      lastGeneration={manifest:{generationId:input.generationId,rows:GEORGIA_FIELD_ROWS,sourceRows:GEORGIA_FIELD_SOURCE_ROWS,sourceObservedAt:GEORGIA_FIELD_PARENT.sourceObservedAt,
        pricingAsOf:GEORGIA_FIELD_PARENT.pricingAsOf,pricingRuntimeSha:GEORGIA_FIELD_PARENT.runtimeSha,source,fieldEnrichment:enrichment,
        files:{fieldEnrichment:enrichment.evidence}},
        manifestSha256:'f'.repeat(64),manifestPath:path.join(input.outputDirectory,'GENERATION.json'),
        files:Object.fromEntries(candidateNames.map(name=>[name,path.join(input.outputDirectory,name)])),
        fieldEvidence:{source:{sourceDescriptorSha256:'d'.repeat(64),sourceCollectionSha256:source.sourceCollectionSha,
          providerCollectionSha256:provider.collectionSha256,sourceObservedAt:GEORGIA_FIELD_PARENT.sourceObservedAt},coverage:{eligibleRows:GEORGIA_FIELD_SOURCE_ROWS,verifiedRows:GEORGIA_FIELD_SOURCE_ROWS,changedRows:GEORGIA_FIELD_SOURCE_ROWS,unchangedRows:0,
          fields:Object.fromEntries(Object.entries(coverageFields).map(([field,counts])=>[field,{...counts,filled:GEORGIA_FIELD_SOURCE_ROWS,already_equal:0,
            retained_existing_conflict:0,retained_index_conflict:0,retained_preview_conflict:0}]))},records:[requiredDriveRecord(),requiredMazdaRecord()]}};
      return lastGeneration;},
    resultProof:value=>{assert.equal(value,lastGeneration);return {version:1,kind:'georgia-field-generation-proof-v1',generationId:value.manifest.generationId,
      directory:path.dirname(value.manifestPath),manifestSha256:value.manifestSha256,fieldEvidenceSha256:'e'.repeat(64),
      parent:structuredClone(GEORGIA_FIELD_PARENT),resultSha256:digest(value)};},
    save:async input=>{calls.push('save');assert.deepEqual(input.owner,owner);assert.equal(input.binding.runtimeSha,GEORGIA_FIELD_PARENT.runtimeSha);
      await input.assertAuthority();await input.storage.putBinary(ownRoot+'/files/FIELD_ENRICHMENT.json/0-'+'e'.repeat(64),Buffer.from('{}'),'application/octet-stream',{ifNoneMatch:'*'});
      const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',root:ownRoot,published:false,liveCatalogWrites:0,deletions:0,
        owner,files:candidateNames.map(name=>({name,parts:[{}]})),binding:input.binding,totalBytes:14,storedBytes:14};
      await input.storage.putBinary(ownRoot+'/complete.json',json(receipt),'application/json',{ifNoneMatch:'*'});
      return {receipt,receiptSha256:digest(receipt)};}};
  return args;
}

test('the exact approved parent is compared structurally after the real canonical accepted-state read',async t=>{
  const args=await fixture(t),report=await runGeorgiaFieldPreparation(args);
  assert.equal(report.passed,true,JSON.stringify({error:report.errorCode,phase:report.phase,calls:args.calls}));
  assert.equal(report.completed,true);assert.equal(report.status,'prepared');
  assert.deepEqual(report.requiredDrive,checkedGeorgiaFieldRequiredDrive({records:[requiredDriveRecord()]}));
  assert.deepEqual(report.requiredMazda,checkedGeorgiaFieldRequiredMazda({records:[requiredMazdaRecord()]}));
  assert.equal(report.reference.generationId,'gen_georgia_77001_1');assert.equal(args.written.size,2);
  for(const key of ['sourceObservedAt','pricingAsOf','runtimeSha','sourceReceiptSha256','sourceRoot'])
    assert.equal(report.reference[key],GEORGIA_FIELD_PARENT[key],key);
  for(const key of ['sourceRequests','officialFxRequests','pricingCalculations','marketStateWrites','hostRequests','deletions'])assert.equal(report[key],0,key);
  for(const key of ['published','activated','runtimeChanged','power160Changed'])assert.equal(report[key],false,key);
  assert.equal(report.privateFiles,candidateNames.length);assert.ok([...args.written.keys()].every(key=>key.startsWith(args.ownRoot+'/')));
  assert.deepEqual((await fs.readdir(args.environment.RUNNER_TEMP)).sort(),['event.json','repo']);
});

test('the retained 900410 page proves exact AWD whether it is newly filled or already identical',()=>{
  const filled=requiredDriveRecord();
  assert.equal(checkedGeorgiaFieldRequiredDrive({records:[filled]}).outcome,'filled');
  const equal=structuredClone(filled);Object.assign(equal.decisions.drive,
    {outcome:'already_equal',fullChanged:false,projectionChanged:false,indexChanged:false});
  assert.equal(checkedGeorgiaFieldRequiredDrive({records:[equal]}).outcome,'already_equal');
  const exact=structuredClone(equal);Object.assign(exact.record.fields.drive,{status:'exact',value:'awd',witness:{source:'saved_card'}});
  assert.equal(checkedGeorgiaFieldRequiredDrive({records:[exact]}).outcome,'already_equal');
  for(const change of [
    value=>{value.record.fields.drive.status='ambiguous';},
    value=>{value.record.sourceOfferId='900411';},
    value=>{value.detailDrive.value='fwd';},
    value=>{value.detailDrive.body.sha256='invalid';},
    value=>{value.decisions.drive.outcome='already_equal';},
    value=>{value.decisions.drive.fullChanged=false;value.decisions.drive.projectionChanged=false;value.decisions.drive.indexChanged=false;},
  ]){
    const altered=structuredClone(filled);change(altered);
    assert.throws(()=>checkedGeorgiaFieldRequiredDrive({records:[altered]}),/georgia_field_native_required_drive/);
  }
  assert.throws(()=>checkedGeorgiaFieldRequiredDrive({records:[]}),/georgia_field_native_required_drive/);
  assert.throws(()=>checkedGeorgiaFieldRequiredDrive({records:[filled,structuredClone(filled)]}),/georgia_field_native_required_drive/);
});

test('the retained Mazda detail proves exact AWD and 156 hp without requiring an unnecessary rewrite',()=>{
  const filled=requiredMazdaRecord();assert.deepEqual(checkedGeorgiaFieldRequiredMazda({records:[filled]}),{
    sourceOfferId:'951653',offerId:GEORGIA_FIELD_REQUIRED_MAZDA.offerId,drive:'awd',powerHp:156,
    driveOutcome:'filled',powerOutcome:'filled',savedBodySha256:'3'.repeat(64),journalLineSha256:'4'.repeat(64)});
  const equal=structuredClone(filled);
  for(const decision of [equal.decisions.drive,equal.decisions.powerHp])Object.assign(decision,
    {outcome:'already_equal',fullChanged:false,projectionChanged:false,indexChanged:false});
  Object.assign(equal.record.fields.drive,{status:'exact',value:'awd',witness:{source:'saved_card'}});
  Object.assign(equal.record.fields.powerHp,{status:'exact',value:156,witness:{source:'saved_card'}});
  const checked=checkedGeorgiaFieldRequiredMazda({records:[equal]});
  assert.equal(checked.driveOutcome,'already_equal');assert.equal(checked.powerOutcome,'already_equal');
  for(const change of [value=>{value.detailPowerHp.value=155;},value=>{value.detailDrive.value='fwd';},
    value=>{value.record.fields.powerHp.status='ambiguous';},value=>{value.decisions.powerHp.outcome='already_equal';},
    value=>{value.decisions.powerHp.fullChanged=false;value.decisions.powerHp.projectionChanged=false;value.decisions.powerHp.indexChanged=false;},
    value=>{value.detailPowerHp.body.sha256='bad';}]){
    const altered=structuredClone(filled);change(altered);
    assert.throws(()=>checkedGeorgiaFieldRequiredMazda({records:[altered]}),/georgia_field_native_required_mazda/);
  }
});

test('field plans admit only the frozen parent and closed fields, while JSON member order is irrelevant',()=>{
  const plan=planValue(),reversed=Object.fromEntries(Object.entries(plan.parent).reverse());
  assert.deepEqual(validateGeorgiaFieldPlan({...plan,parent:reversed}).parent,reversed);
  for(const change of [value=>{value.extra=true;},value=>{value.version=2;},value=>{value.market='green';},
    value=>{value.parent.manifestSha256='a'.repeat(64);},value=>{value.parent.sourceObservedAt='2026-12-07T00:00:00.000Z';},
    value=>{value.parent.owner.revision='b'.repeat(40);},value=>{value.parent.runtimeSha='c'.repeat(40);},value=>{value.parent.extra=true;}]){
    const altered=planValue();change(altered);assert.throws(()=>validateGeorgiaFieldPlan(altered),/(georgia_field_native|parser_state)_/);
  }
});

test('foreign or replayed native contexts and marker-plus-code transitions fail before storage capability',async t=>{
  const args=await fixture(t);assert.equal(verifyGeorgiaFieldInvocation(args).sourceSha,args.owner.revision);
  for(const patch of [{GITHUB_JOB:'publish'},{GITHUB_RUN_ID:'0'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_REF:GEORGIA_FIELD_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
    await assert.rejects(runGeorgiaFieldPreparation({...args,environment:{...args.environment,...patch}}),/(readonly_invocation|georgia_field_native)_/);
  assert.equal(args.calls.length,0);
  const extra=await fixture(t,{extra:true});await assert.rejects(runGeorgiaFieldPreparation(extra),/marker_only_diff/);assert.equal(extra.calls.length,0);
  const operation=await fixture(t,{operation:'prepare-georgia-other'});await assert.rejects(runGeorgiaFieldPreparation(operation),/marker_contract/);assert.equal(operation.calls.length,0);
});

test('plan symlinks and hard links are rejected before reading their content',async t=>{
  for(const kind of ['symlink','hardlink'])await t.test(kind,async t=>{
    const args=await fixture(t),filename=path.join(args.root,GEORGIA_FIELD_PLAN),other=path.join(args.environment.RUNNER_TEMP,'other-plan.json');
    await fs.rename(filename,other);if(kind==='symlink')await fs.symlink(other,filename);else await fs.link(other,filename);
    await assert.rejects(readGeorgiaFieldPlan(args.root),/plan_file/);assert.equal(args.calls.length,0);
  });
});

test('changed accepted parent, absent accepted state and disabled collection stop before restoring or writing',async t=>{
  for(const mode of ['changed','absent','disabled'])await t.test(mode,async t=>{
    const args=await fixture(t);
    if(mode==='changed')args.accepted.current={...args.accepted.current,manifestSha256:'0'.repeat(64)};
    if(mode==='disabled')args.assertEnabled=async()=>false;
    if(mode==='absent'){const create=args.createStorage;args.createStorage=options=>{const storage=create(options),read=storage.read;
      return {...storage,read:async key=>key===model.keys.accepted?{found:false,etag:null,data:null}:read(key)};};}
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('restore'),false);
    assert.equal(args.written.size,0);assert.equal(report.storageWriteCalls,0);
  });
});

test('a stopped authority remains stopped even if the accepted pointer is later restored',async t=>{
  const args=await fixture(t),open=args.openFields;
  args.openFields=async input=>{const original=structuredClone(args.accepted.current);args.accepted.current.manifestSha256='0'.repeat(64);
    await assert.rejects(input.assertAuthority(),/accepted_changed/);args.accepted.current=original;
    await input.assertAuthority();return open(input);};
  const report=await runGeorgiaFieldPreparation(args);assert.equal(report.errorCode,'georgia_field_native_accepted_changed');
  assert.equal(args.calls.includes('build'),false);assert.equal(args.written.size,0);
});

test('every candidate PUT rechecks authority even when an injected saver omits its explicit guard call',async t=>{
  for(const mode of ['accepted','controls','checkout','plan'])await t.test(mode,async t=>{
    const args=await fixture(t);args.save=async input=>{
      if(mode==='accepted')args.accepted.current.manifestSha256='0'.repeat(64);
      else if(mode==='controls')args.assertEnabled=async()=>false;
      else if(mode==='checkout')await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed');
      else await fs.appendFile(path.join(args.root,GEORGIA_FIELD_PLAN),' ');
      await input.storage.putBinary(args.ownRoot+'/complete.json',Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});
    };
    // The entry captures the injected control function; changing its answer is
    // a mutable upstream control observation, not replacement of that function.
    if(mode==='controls'){let enabled=true;args.assertEnabled=async()=>enabled;
      args.save=async input=>{enabled=false;await input.storage.putBinary(args.ownRoot+'/complete.json',Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});};}
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
    assert.equal(report.storageWriteCalls,0);assert.equal(report.published,false);
  });
});

test('candidate writes cannot reach parent generations or state and require only If-None-Match star',async t=>{
  const forbidden=[model.keys.accepted,model.keys.intent,model.keys.lease,
    scope.generationRoot(GEORGIA_FIELD_PARENT.owner)+'/complete.json','catalog/market-rebuild/v1/green/accepted.json'];
  for(const target of forbidden)await t.test(target,async t=>{
    const args=await fixture(t);args.save=async({storage})=>storage.putBinary(target,Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
  });
  for(const condition of [{ifMatch:'"old"'},{ifNoneMatch:'*',ifMatch:'"old"'},{}])await t.test(JSON.stringify(condition),async t=>{
    const args=await fixture(t);args.save=async({storage})=>storage.putBinary(args.ownRoot+'/complete.json',Buffer.from('{}'),'application/json',condition);
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
  });
});

test('saved-source readers are read-only and cannot escape their exact source and provider roots',async t=>{
  for(const mode of ['state','other-provider','parent-generation','changed-reference'])await t.test(mode,async t=>{
    const args=await fixture(t);args.openFields=async({storage,openProviderStorage})=>{
      assert.equal(storage.write,undefined);assert.equal(storage.create,undefined);assert.equal(storage.remove,undefined);assert.equal(storage.list,undefined);
      if(mode==='changed-reference')return openProviderStorage({...provider,collectionSha256:'0'.repeat(64)});
      const key=mode==='state'?model.keys.accepted:mode==='other-provider'?provider.sourceRoot.replace('/47616667691/','/47616667692/')+'collection.json'
        :scope.generationRoot(GEORGIA_FIELD_PARENT.owner)+'/complete.json';
      return storage.read(key);
    };
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('build'),false);assert.equal(args.written.size,0);
  });
});

test('changed dates, pricing runtime, identities, protected claims or derivative file sets stop before saving',async t=>{
  const mutations={date:value=>{value.manifest.pricingAsOf='2026-12-07T00:00:00.000Z';},
    observed:value=>{value.manifest.sourceObservedAt='2026-12-07T00:00:00.000Z';},runtime:value=>{value.manifest.pricingRuntimeSha='a'.repeat(40);},
    rows:value=>{value.manifest.rows=14599;},source:value=>{value.manifest.source={...value.manifest.source,sourceCount:14599};},
    parent:value=>{value.manifest.fieldEnrichment.parent.receiptSha256='0'.repeat(64);},money:value=>{value.manifest.fieldEnrichment.monetaryFieldsPreserved=false;},
    gallery:value=>{value.manifest.fieldEnrichment.galleriesPreserved=false;},missing:value=>{delete value.files['FIELD_ENRICHMENT.json'];},
    extra:value=>{value.files['EXTRA.json']='/fake';}};
  for(const [name,change] of Object.entries(mutations))await t.test(name,async t=>{
    const args=await fixture(t),build=args.build;args.build=async input=>{const value=await build(input);change(value);return value;};
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('save'),false);assert.equal(args.written.size,0);
  });
});

test('missing completed replay or process-local builder proof cannot authorize a save',async t=>{
  for(const mode of ['completion','proof'])await t.test(mode,async t=>{
    const args=await fixture(t);
    if(mode==='proof')args.resultProof=()=>null;
    else{const open=args.openFields;args.openFields=async input=>({...await open(input),getCompletion:()=>null});}
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('save'),false);
  });
});

test('completed replay must retain its typed source bindings, exact census and matching field-status counts',async t=>{
  const mutations={kind:value=>{value.kind='other';},incomplete:value=>{value.replayComplete=false;},
    rows:value=>{value.rows=14599;},retained:value=>{value.retainedRows=1;},sourceRows:value=>{value.sourceRows=14601;},
    source:value=>{value.sourceCollectionSha256='0'.repeat(64);},provider:value=>{value.providerCollectionSha256='0'.repeat(64);},
    digest:value=>{value.recordsSha256='short';},authority:value=>{value.publicationAuthority=true;},
    missingField:value=>{delete value.fields.drive;},extraField:value=>{value.fields.engineCc={exact:GEORGIA_FIELD_SOURCE_ROWS,missing:0,ambiguous:0,conflict:0};},
    total:value=>{value.fields.mileageKm.exact=GEORGIA_FIELD_SOURCE_ROWS-1;},negative:value=>{value.fields.mileageKm.missing=-1;},
    fractional:value=>{value.fields.mileageKm.exact=GEORGIA_FIELD_SOURCE_ROWS-0.5;value.fields.mileageKm.missing=0.5;},
    coverage:value=>{value.fields.mileageKm.exact=0;value.fields.mileageKm.missing=GEORGIA_FIELD_SOURCE_ROWS;}};
  for(const [name,change]of Object.entries(mutations))await t.test(name,async t=>{
    const args=await fixture(t);change(args.completion);
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false,name);
    assert.equal(args.calls.includes('save'),false,name);assert.equal(args.written.size,0,name);
  });
});

test('the process-local builder proof must bind this generation, directory, manifest and field evidence',async t=>{
  const mutations={kind:value=>{value.kind='other';},generation:value=>{value.generationId=GEORGIA_FIELD_PARENT.generationId;},
    directory:value=>{value.directory+='/other';},manifest:value=>{value.manifestSha256='0'.repeat(64);},
    evidence:value=>{value.fieldEvidenceSha256='0'.repeat(64);},parent:value=>{value.parent.receiptSha256='0'.repeat(64);}};
  for(const [name,change]of Object.entries(mutations))await t.test(name,async t=>{
    const args=await fixture(t),proof=args.resultProof;args.resultProof=result=>{const value=proof(result);change(value);return value;};
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false,name);
    assert.equal(args.calls.includes('save'),false,name);assert.equal(args.written.size,0,name);
  });
});

test('a changed private receipt or final privacy failure never reports publication or successful preparation',async t=>{
  for(const mode of ['receipt-hash','receipt-files','published','privacy'])await t.test(mode,async t=>{
    const args=await fixture(t),save=args.save;
    if(mode==='privacy'){let count=0;const create=args.createStorage;args.createStorage=options=>({...create(options),
      assertPrivateBucket:async()=>({verified:++count===1})});}
    else args.save=async input=>{const value=await save(input);
      if(mode==='receipt-hash')value.receiptSha256='0'.repeat(64);
      else{if(mode==='receipt-files')value.receipt.files.push({name:'EXTRA.json',parts:[]});else value.receipt.published=true;
        value.receiptSha256=digest(value.receipt);}return value;};
    const report=await runGeorgiaFieldPreparation(args);assert.equal(report.passed,false);assert.equal(report.completed,false);
    assert.equal(report.published,false);assert.equal(report.activated,false);assert.equal(report.marketStateWrites,0);
  });
});

test('upstream exceptions and progress cannot expose free-text private source data',async t=>{
  const args=await fixture(t),progress=[];args.onProgress=value=>progress.push(value);
  args.openFields=async({onProgress})=>{await onProgress({phase:'saved_replay',rows:1,sequence:2,raw:CANARY,url:'https://private.example/'+CANARY});throw Error(CANARY);};
  const report=await runGeorgiaFieldPreparation(args);assert.equal(report.errorCode,'georgia_field_native_failed');assert.equal(report.passed,false);
  assert.equal(JSON.stringify({report,progress}).includes(CANARY),false);assert.equal(args.written.size,0);
  assert.deepEqual(progress.map(value=>Object.keys(value).sort()),[['officialFxRequests','phase','rows','sequence','sourceRequests','storageReadCalls','storageWriteCalls'].sort()]);
});

async function failedSavedRead(t,error,expectedReads=1){
  const args=await fixture(t),create=args.createStorage,progress=[];
  let failedReads=0;
  args.onProgress=value=>progress.push(value);
  args.createStorage=options=>{const storage=create(options),read=storage.read;return {...storage,read:async key=>{
    if(key===provider.sourceRoot+'collection.json'){failedReads++;throw error;}return read(key);
  }};};
  args.openFields=async({openProviderStorage,onProgress,assertAuthority})=>{
    await assertAuthority();await onProgress({phase:'saved_fields_replay',processedRows:14500});
    const source=await openProviderStorage(provider);await source.read(provider.sourceRoot+'collection.json');
    assert.fail('a failed read must not continue the preparation');
  };
  const report=await runGeorgiaFieldPreparation(args);
  assert.equal(report.passed,false);assert.equal(report.completed,false);assert.equal(report.status,'failed');
  assert.equal(report.phase,'saved_fields_replay');assert.equal(report.published,false);assert.equal(report.activated,false);
  assert.equal(failedReads,expectedReads,'only the exact reviewed source timeout may continue');
  assert.equal(report.sourceReadRetries,expectedReads-1);assert.equal(report.sourceReadsRecovered,0);
  assert.equal(args.calls.includes('build'),false);assert.equal(args.calls.includes('save'),false);
  assert.equal(args.written.size,0);assert.equal(report.storageWriteCalls,0);
  assert.equal(report.marketStateWrites,0);assert.equal(report.hostRequests,0);assert.equal(report.sourceRequests,0);
  assert.equal(JSON.stringify({report,progress}).includes(CANARY),false);
  assert.deepEqual((await fs.readdir(args.environment.RUNNER_TEMP)).sort(),['event.json','repo']);
  return report;
}

test('failed immutable source reads retain finite diagnostics and the exact bounded timeout continuation policy',async t=>{
  for(const [code,diagnostic]of [
    ['transport',{method:'GET',area:'source',attempts:3,transportCode:'ECONNRESET'}],
    ['transport',{method:'GET',area:'source',attempts:1,transportCode:'UNCLASSIFIED'}],
    ['incomplete',{method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'}],
    ['deadline',{method:'GET',area:'source',attempts:0,transportCode:'DEADLINE'}],
    ['http',{method:'GET',area:'source',attempts:3,httpStatus:503}],
    ['object_acl',{method:'GET',area:'source',attempts:1,httpStatus:403}],
  ])await t.test(code+':'+(diagnostic.transportCode??diagnostic.httpStatus),async t=>{
    const error=Error('parser_storage_'+code);
    Object.defineProperty(error,'storageDiagnostic',{value:Object.freeze(diagnostic),enumerable:true});
    const report=await failedSavedRead(t,error,code==='incomplete'&&diagnostic.transportCode==='TIMEOUT'?3:1);
    assert.equal(report.errorCode,'parser_storage_'+code);assert.deepEqual(report.storageDiagnostic,diagnostic);
    assert.notEqual(report.storageDiagnostic,diagnostic,'the public report receives the sanitizer copy');
    assert(Object.isFrozen(report.storageDiagnostic));
  });
});

test('the real entry continues only its saved source reader after a fresh accepted-parent guard',async t=>{
  const args=await fixture(t),create=args.createStorage,deadlines=[];let reads=0;
  args.createStorage=options=>{const storage=create(options),read=storage.read;return {...storage,read:async(key,readOptions)=>{
    if(key===provider.sourceRoot+'collection.json'){
      reads++;deadlines.push(readOptions.deadlineAt);
      if(reads===1)throw Object.assign(Error('parser_storage_transport'),{
        storageDiagnostic:{method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'}});
      assert.equal(args.calls.at(-1),'read:'+model.keys.accepted,'a fresh real state read immediately precedes source redispatch');
    }
    return read(key,readOptions);
  }};};
  const report=await runGeorgiaFieldPreparation(args);
  assert.equal(report.passed,true,report.errorCode);assert.equal(reads,2);
  assert(Number.isFinite(deadlines[0]));assert.equal(deadlines[0],deadlines[1]);
  assert.equal(report.sourceReadRetries,1);assert.equal(report.sourceReadsRecovered,1);
  assert.equal(report.sourceRequests,0);assert.equal(report.marketStateWrites,0);assert.equal(report.hostRequests,0);
  assert.equal(report.published,false);assert.equal(args.written.size,2);
});

test('a source timeout cannot continue after the owner disables the preparation',async t=>{
  const args=await fixture(t),create=args.createStorage;let enabled=true,reads=0;
  args.assertEnabled=async()=>enabled;
  args.createStorage=options=>{const storage=create(options),read=storage.read;return {...storage,read:async(key,readOptions)=>{
    if(key===provider.sourceRoot+'collection.json'){
      reads++;enabled=false;throw Object.assign(Error('parser_storage_transport'),{
        storageDiagnostic:{method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'}});
    }
    return read(key,readOptions);
  }};};
  const report=await runGeorgiaFieldPreparation(args);
  assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_field_native_owner_disabled');
  assert.equal(reads,1);assert.equal(report.sourceReadRetries,0);assert.equal(report.sourceReadsRecovered,0);
  assert.equal(args.calls.includes('save'),false);assert.equal(args.written.size,0);assert.equal(report.storageWriteCalls,0);
});

test('state and parent-generation reads never acquire the source timeout continuation capability',async t=>{
  for(const phase of ['state','parent-generation'])await t.test(phase,async t=>{
    const args=await fixture(t),create=args.createStorage;let reads=0;
    const target=phase==='state'?model.keys.accepted:scope.generationRoot(GEORGIA_FIELD_PARENT.owner)+'/complete.json';
    args.createStorage=options=>{const storage=create(options),read=storage.read;return {...storage,read:async(key,readOptions)=>{
      if(key===target){reads++;throw Object.assign(Error('parser_storage_transport'),{
        storageDiagnostic:{method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'}});}
      return read(key,readOptions);
    }};};
    const report=await runGeorgiaFieldPreparation(args);
    assert.equal(report.passed,false);assert.equal(reads,1);
    assert.equal(report.sourceReadRetries,0);assert.equal(report.sourceReadsRecovered,0);
    assert.equal(args.calls.includes('open'),false);assert.equal(args.written.size,0);
  });
});

test('invalid storage diagnostic schemas are omitted without replacing the original failure',async t=>{
  const valid={method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'};
  for(const [name,value]of [
    ['extra-private-field',{...valid,url:CANARY}],['invalid-method',{...valid,method:'DELETE'}],
    ['invalid-area',{...valid,area:CANARY}],['too-many-attempts',{...valid,attempts:4}],
    ['fractional-attempts',{...valid,attempts:1.5}],['negative-attempts',{...valid,attempts:-1}],
    ['unknown-transport',{...valid,transportCode:CANARY}],['two-outcomes',{...valid,httpStatus:503}],
    ['no-outcome',{method:'GET',area:'source',attempts:3}],
    ['invalid-status',{method:'GET',area:'source',attempts:3,httpStatus:600}],
    ['null',null],['array',[]],['primitive',CANARY],
  ])await t.test(name,async t=>{
    const report=await failedSavedRead(t,Object.assign(Error('parser_storage_transport'),{storageDiagnostic:value}));
    assert.equal(report.errorCode,'parser_storage_transport');assert.equal(Object.hasOwn(report,'storageDiagnostic'),false);
  });
});

test('diagnostic accessors, inherited properties and proxies are never evaluated or exported',async t=>{
  for(const mode of ['error-accessor','inherited','diagnostic-accessor','diagnostic-proxy','error-proxy'])await t.test(mode,async t=>{
    let observations=0;
    const observed=()=>{observations++;throw Error(CANARY);};
    const diagnostic={method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'};
    let error=Error('parser_storage_transport');
    if(mode==='error-accessor')Object.defineProperty(error,'storageDiagnostic',{get:observed});
    else if(mode==='inherited')Object.setPrototypeOf(error,Object.create(Error.prototype,{storageDiagnostic:{get:observed}}));
    else if(mode==='diagnostic-accessor'){
      Object.defineProperty(diagnostic,'transportCode',{get:observed});error.storageDiagnostic=diagnostic;
    }else if(mode==='diagnostic-proxy')error.storageDiagnostic=new Proxy(diagnostic,{
      get:observed,getPrototypeOf:observed,ownKeys:observed,getOwnPropertyDescriptor:observed});
    else error=new Proxy(error,{
      // The pre-existing error-code formatter reads message. This change only
      // observes the optional diagnostic; it must not touch any proxy metadata.
      get:(target,key)=>key==='message'?target.message:observed(),
      getPrototypeOf:observed,ownKeys:observed,getOwnPropertyDescriptor:observed,
    });
    const report=await failedSavedRead(t,error);
    assert.equal(report.errorCode,'parser_storage_transport');assert.equal(Object.hasOwn(report,'storageDiagnostic'),false);
    assert.equal(observations,0);
  });
});

// This tests parent metadata authentication in isolation. The real existing
// source assembler produces its schema; counts are then synthetic metadata for
// this entry's fixed accepted-row guard. No raw replay is claimed by this fixture.
async function parentMetadata(t,{changeSource,changeManifest,changeReceipt}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-parent-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const f=await preservingFixture({retained:false,observedAt:GEORGIA_FIELD_PARENT.sourceObservedAt,
    owner:{runId:'47640686836',attempt:'1',revision:'4b8d1f81be392735e444c8f64413c273af6d671d'}});
  const source=structuredClone(await assembleGeorgiaProviderPreservingSource(f.args));
  source.sourceCount=GEORGIA_FIELD_SOURCE_ROWS;source.providers[0].sourceCount=GEORGIA_FIELD_SOURCE_ROWS;source.providers[0].rawRows=GEORGIA_FIELD_SOURCE_ROWS;
  Object.assign(source.providers[0].paginationProof,{rawRows:GEORGIA_FIELD_SOURCE_ROWS,uniqueSourceIds:GEORGIA_FIELD_SOURCE_ROWS,duplicateRows:0});
  source.paginationProof.sourceCount=GEORGIA_FIELD_SOURCE_ROWS;source.paginationProof.freshProviderProofSha256=digest(source.providers[0].paginationProof);
  changeSource?.(source);const normalizedSource=georgiaProviderPreservingDescriptor(source),sourceBytes=json(normalizedSource);
  const reference={...structuredClone(GEORGIA_FIELD_PARENT),sourceRoot:normalizedSource.sourceRoot,
    sourceReceiptSha256:normalizedSource.sourceCollectionSha};
  const manifest={kind:'georgia-local-generation-v1',market:'georgia',minimumYear:2015,generationId:reference.generationId,
    sourceRows:GEORGIA_FIELD_SOURCE_ROWS,rows:GEORGIA_FIELD_ROWS,sourceObservedAt:reference.sourceObservedAt,pricingAsOf:reference.pricingAsOf,pricingRuntimeSha:reference.runtimeSha,
    source:normalizedSource,files:{source:{name:'SOURCE.json',bytes:sourceBytes.length,sha256:hash(sourceBytes)}},presentationEnrichment:{version:1}};
  changeManifest?.(manifest);const manifestBytes=json(manifest);reference.manifestSha256=hash(manifestBytes);
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:reference.owner,published:false,liveCatalogWrites:0,deletions:0,
    files:GEORGIA_FIELD_ACCEPTED_PARENT_FILES.map(name=>({name})),binding:{generationId:reference.generationId,generationManifestSha256:reference.manifestSha256,
      runtimeSha:reference.runtimeSha,sourceDescriptorSha256:hash(sourceBytes)}};
  changeReceipt?.(receipt);reference.receiptSha256=digest(receipt);
  const paths={'GENERATION.json':path.join(directory,'GENERATION.json'),'SOURCE.json':path.join(directory,'SOURCE.json')};
  await fs.writeFile(paths['GENERATION.json'],manifestBytes);await fs.writeFile(paths['SOURCE.json'],sourceBytes);
  return {reference,restored:{receipt,paths}};
}

test('parent metadata checks use actual file hashes, the retained gallery and original source and pricing dates',async t=>{
  const valid=await parentMetadata(t),checked=await readGeorgiaFieldParent(valid);assert.equal(checked.manifest.rows,GEORGIA_FIELD_ROWS);
  for(const [name,options] of [
    ['missing-file',{changeReceipt:r=>r.files.pop()}],['extra-file',{changeReceipt:r=>r.files.push({name:'OTHER.json'})}],
    ['duplicate-file',{changeReceipt:r=>r.files[0]=r.files[1]}],['owner',{changeReceipt:r=>r.owner={...r.owner,runId:'1'}}],
    ['published',{changeReceipt:r=>r.published=true}],['source-date',{changeManifest:m=>m.sourceObservedAt='2026-12-07T00:00:00.000Z'}],
    ['price-date',{changeManifest:m=>m.pricingAsOf='2026-12-07T00:00:00.000Z'}],['row-count',{changeManifest:m=>m.rows=GEORGIA_FIELD_ROWS-1}],
    ['already-enriched',{changeManifest:m=>m.fieldEnrichment={}}],['missing-presentation',{changeManifest:m=>delete m.presentationEnrichment}],
    ['source-descriptor-pin',{changeManifest:m=>m.files.source.sha256='0'.repeat(64)}]])await t.test(name,async t=>{
      const bad=await parentMetadata(t,options);await assert.rejects(readGeorgiaFieldParent(bad),/georgia_field_native_parent_/);
    });
  await fs.appendFile(valid.restored.paths['SOURCE.json'],' ');await assert.rejects(readGeorgiaFieldParent(valid),/parent_checksums/);
});

test('Mazda refusal distinguishes missing detail, conflicting value and rejected index without raw data',()=>{
 const bad=(change,re)=>{
  const row=requiredMazdaRecord();change(row);
  assert.throws(()=>checkedGeorgiaFieldRequiredMazda({records:[row]}),error=>
   re.test(error.message)&&!error.message.includes('PRIVATE')&&error.message.length<=150);
 };
 bad(row=>{row.detailPowerHp=null;},/_hp_ok_absent_/);
 bad(row=>{row.detailDrive.value='PRIVATE';},/drive_ok_value_/);
 bad(row=>{row.decisions.powerHp.outcome='retained_index_conflict';},/_hp_ok_ok_retained_index_conflict/);
 bad(row=>{row.detailPowerHp.body.bytes=0;},/_hp_ok_integrity_/);
});
