import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {GEORGIA_GALLERY_PREPARATION_PLAN as PLAN,GEORGIA_GALLERY_PREPARATION_MARKER as MARKER,
  GEORGIA_GALLERY_PREPARATION_OPERATION as OPERATION,GEORGIA_GALLERY_PREPARATION_WORKFLOW as WORKFLOW,
  GEORGIA_GALLERY_PREPARATION_PARENT_FILES as PARENT_FILES,GEORGIA_GALLERY_PREPARATION_FILES as FILES,
  validateGeorgiaGalleryPreparationPlan,readGeorgiaGalleryPreparationPlan,verifyGeorgiaGalleryPreparationInvocation,
  readGeorgiaGalleryPreparationParent,runGeorgiaGalleryPreparation}
  from '../scripts/catalog-next/georgia-gallery-preparation-entry.mjs';
import {GEORGIA_GALLERY_CAPTURE_PARENT as PARENT} from '../scripts/catalog-next/georgia-gallery-capture-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';

const execute=promisify(execFile),model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia');
const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)),digest=value=>hash(json(value));
const CANARY='PRIVATE_GALLERY_PREPARATION_CANARY';
const git=async(root,...args)=>(await execute('/usr/bin/git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const captureValue=()=>({owner:{runId:'77001',attempt:'1',revision:'a'.repeat(40)},manifestSha256:'b'.repeat(64),
  rawJournalSha256:'c'.repeat(64),rawBytes:64,storedBytes:64,parts:1});
const planValue=()=>({version:1,kind:'georgia-saved-gallery-preparation-v1',market:'georgia',
  parent:structuredClone(PARENT),capture:captureValue()});

// Native marker transitions and canonical accepted-state reads are real here.
// The parent reader, capture reader, derivative builder and saver below are
// controlled capability fixtures. Their 14,600 counts describe the required
// contract only: these tests do not claim a real 14,600-row source or replay.
// Actual photo bytes, SQLite preservation and durable saves have separate tests.
async function fixture(t,{extra=false,operation=OPERATION,changePlan}={}){
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-preparation-entry-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  const root=path.join(temporary,'repo'),eventPath=path.join(temporary,'event.json'),plan=planValue();changePlan?.(plan);
  await fs.mkdir(path.dirname(path.join(root,PLAN)),{recursive:true});await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});
  await fs.writeFile(path.join(root,PLAN),json(plan));await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed source');
  await git(root,'init','-q','--initial-branch=main');await git(root,'add','--all');await git(root,'commit','-qm','reviewed gallery preparation');
  const approved=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,MARKER),json({version:1,operation,approvedSourceSha:approved}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','gallery preparation marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(eventPath,json({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:eventPath,
    GITHUB_RUN_ID:'77002',GITHUB_JOB:'prepare',GITHUB_WORKFLOW_REF:WORKFLOW,RUNNER_TEMP:temporary};
  const owner={runId:'77002',attempt:'1',revision},ownRoot=scope.generationRoot(owner),calls=[],written=new Map(),progress=[];
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-08T01:00:00.000Z',
    publicationNonce:'7b09'.repeat(8),current:structuredClone(PARENT),rollback:null};
  const source={market:'georgia',sourceCount:14600,sourceRoot:PARENT.sourceRoot,
    sourceCollectionSha:PARENT.sourceReceiptSha256,sourceObservedAt:PARENT.sourceObservedAt};
  const fieldEnrichment={version:1,kind:'georgia-saved-field-derivative-v1',policy:'fill_missing_preserve_existing_v1',
    evidence:{name:'FIELD_ENRICHMENT.json',bytes:2,sha256:'d'.repeat(64)}};
  const presentationEnrichment={version:1,kind:'offline-retained-presentation-fixture',historicalFxRetained:true};
  const parentManifest={sourceRows:14600,rows:14600,source,fieldEnrichment,presentationEnrichment,
    files:{fieldEnrichment:fieldEnrichment.evidence}};
  const captured={captureReceipt:{kind:'controlled-capture-fixture'},captureReceiptSha256:plan.capture?.manifestSha256,
    gallerySourceFile:{filename:'controlled-capture-fixture',durableReadbackVerified:true}};
  let lastGeneration;
  const args={root,environment,plan,owner,ownRoot,calls,written,progress,accepted,source,parentManifest,captured,
    clock:()=> '2026-12-08T04:00:00.000Z',onProgress:async value=>progress.push(value),
    assertEnabled:async sourceId=>{assert.equal(sourceId,'autopapa_georgia_open');calls.push('enabled');return true;},
    createStorage:()=>{calls.push('storage');return {market:'georgia',
      assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
      read:async key=>{calls.push('read:'+key);return key===model.keys.accepted?{found:true,etag:'"accepted"',data:model.bytes(accepted)}
        :{found:true,etag:'"immutable"',data:written.get(key)??Buffer.from('controlled stored routing fixture')};},
      write:async(key,bytes,condition)=>{calls.push('write:'+key);assert.deepEqual(condition,{ifNoneMatch:'*'});
        assert.equal(written.has(key),false);written.set(key,Buffer.from(bytes));},
      remove:async()=>assert.fail('no storage deletion capability'),list:async()=>assert.fail('no storage discovery capability'),
    };},
    restore:async input=>{calls.push('restore');assert.deepEqual(input.owner,PARENT.owner);assert.equal(input.expectedReceiptSha256,PARENT.receiptSha256);
      assert.deepEqual(input.names,PARENT_FILES);assert.equal(input.storage.list,undefined);assert.equal(input.storage.remove,undefined);
      await input.storage.getBinary(input.storage.root+'/complete.json');
      return {paths:{},receipt:{binding:{sourceDescriptorSha256:digest(source)}}};},
    readParent:async input=>{calls.push('read-parent');assert.deepEqual(input.reference,PARENT);return {manifest:parentManifest,source};},
    restoreCapture:async input=>{calls.push('restore-capture');assert.deepEqual(input.capture,plan.capture);assert.deepEqual(input.parent,PARENT);
      assert.equal(input.expectedRows,14600);assert.deepEqual(Object.keys(input.storage).sort(),['assertPrivateBucket','read']);
      assert.equal(input.storage.write,undefined);assert.equal(input.storage.list,undefined);assert.equal(input.storage.remove,undefined);
      await input.assertAuthority();await input.storage.read(scope.generationRoot(plan.capture.owner)+'/complete.json');return captured;},
    build:async input=>{calls.push('build');assert.deepEqual(input.expectedParentReference,PARENT);assert.equal(input.generationId,'gen_georgia_77002_1');
      assert.equal(input.captureReceipt,captured.captureReceipt);assert.equal(input.gallerySourceFile,captured.gallerySourceFile);
      assert.equal(input.captureReceiptSha256,plan.capture.manifestSha256);await input.assertAuthority();
      const evidence={name:'GALLERY_ENRICHMENT.json',bytes:2,sha256:'e'.repeat(64)},photoSource={name:'PHOTO_GALLERY_SOURCE.ndjson',bytes:64,sha256:'f'.repeat(64)};
      const enrichment={version:1,kind:'georgia-saved-gallery-derivative-v1',parent:structuredClone(PARENT),evidence,photoSource,
        fieldGenerationId:PARENT.generationId,fieldEvidence:structuredClone(fieldEnrichment.evidence),
        inheritedFieldSha256:digest(fieldEnrichment),inheritedPresentationSha256:digest(presentationEnrichment),
        allNonImageFieldsPreserved:true,pricingInputsPreserved:true,sourceAndPricingDatesPreserved:true};
      lastGeneration={manifest:{generationId:input.generationId,rows:14600,sourceRows:14600,sourceObservedAt:PARENT.sourceObservedAt,
        pricingAsOf:PARENT.pricingAsOf,pricingRuntimeSha:PARENT.runtimeSha,source:structuredClone(source),
        fieldEnrichment:structuredClone(fieldEnrichment),presentationEnrichment:structuredClone(presentationEnrichment),galleryEnrichment:enrichment,
        files:{galleryEnrichment:evidence,photoGallerySource:photoSource}},manifestSha256:'1'.repeat(64),
        files:Object.fromEntries(FILES.map(name=>[name,path.join(input.outputDirectory,name)])),
        galleryEvidence:{coverage:{attemptedRows:4,changedRows:1,retainedRows:14599}}};
      return lastGeneration;},
    resultProof:value=>{assert.equal(value,lastGeneration);return {version:1,kind:'georgia-gallery-generation-proof-v1',
      generationId:value.manifest.generationId,directory:path.dirname(value.files['GENERATION.json']),
      manifestSha256:value.manifestSha256,galleryEvidenceSha256:value.manifest.files.galleryEnrichment.sha256,
      parent:structuredClone(PARENT),resultSha256:digest(value)};},
    save:async input=>{calls.push('save');assert.deepEqual(input.owner,owner);assert.deepEqual(Object.keys(input.files).sort(),[...FILES].sort());
      assert.equal(input.binding.runtimeSha,PARENT.runtimeSha);assert.equal(input.binding.sourceDescriptorSha256,digest(source));
      await input.assertAuthority();
      await input.storage.putBinary(ownRoot+'/files/GENERATION.json/0-'+'1'.repeat(64),Buffer.from('{}'),'application/octet-stream',{ifNoneMatch:'*'});
      const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner,root:ownRoot,binding:input.binding,
        published:false,liveCatalogWrites:0,deletions:0,files:FILES.map(name=>({name,parts:[{}]})),totalBytes:16,storedBytes:16};
      await input.storage.putBinary(ownRoot+'/complete.json',json(receipt),'application/json',{ifNoneMatch:'*'});
      return {receipt,receiptSha256:digest(receipt)};},
  };
  return args;
}

test('a real marker and canonical state authorize only an unpublished private gallery successor of FIELD',async t=>{
  const args=await fixture(t),before=model.bytes(args.accepted),report=await runGeorgiaGalleryPreparation(args);
  assert.equal(report.passed,true,JSON.stringify({error:report.errorCode,phase:report.phase,calls:args.calls}));
  assert.equal(report.completed,true);assert.equal(report.status,'prepared');assert.equal(report.reference.generationId,'gen_georgia_77002_1');
  for(const key of ['sourceObservedAt','pricingAsOf','runtimeSha','sourceReceiptSha256','sourceRoot'])assert.equal(report.reference[key],PARENT[key],key);
  assert.deepEqual(model.bytes(args.accepted),before);assert.equal(args.written.size,2);
  assert.ok([...args.written.keys()].every(key=>key.startsWith(args.ownRoot+'/')));
  for(const key of ['sourceRequests','historicalFxRequests','officialFxRequests','pricingCalculations','marketStateWrites',
    'hostRequests','otherMarketWrites','encyclopediaWrites','deletions'])assert.equal(report[key],0,key);
  for(const key of ['published','activated','runtimeChanged','power160Changed'])assert.equal(report[key],false,key);
  assert.equal(report.privateFiles,FILES.length);assert.equal(report.galleryCoverage.changedRows,1);
  assert.deepEqual((await fs.readdir(args.environment.RUNNER_TEMP)).sort(),['event.json','repo']);
});

test('a null capture fails with the typed unarmed reason and any armed repository plan must validate',async()=>{
  const raw=JSON.parse(await fs.readFile(new URL('../'+PLAN,import.meta.url),'utf8'));
  assert.throws(()=>validateGeorgiaGalleryPreparationPlan({...raw,capture:null}),/georgia_gallery_preparation_native_unarmed$/);
  if(raw.capture===null)await assert.rejects(readGeorgiaGalleryPreparationPlan(),/georgia_gallery_preparation_native_unarmed$/);
  else assert.deepEqual(await readGeorgiaGalleryPreparationPlan(),validateGeorgiaGalleryPreparationPlan(raw));
});

test('plans accept only the frozen FIELD parent and exact reviewed capture reference',()=>{
  const valid=planValue(),reversed={...valid,parent:Object.fromEntries(Object.entries(valid.parent).reverse())};
  assert.deepEqual(validateGeorgiaGalleryPreparationPlan(reversed),reversed);
  for(const change of [p=>{p.extra=true;},p=>{p.kind='other';},p=>{p.market='green';},p=>{p.parent.manifestSha256='9'.repeat(64);},
    p=>{p.parent.runtimeSha='9'.repeat(40);},p=>{p.parent.owner.revision='9'.repeat(40);},p=>{p.capture=null;},
    p=>{p.capture.owner.runId=PARENT.owner.runId;},p=>{p.capture.rawBytes=0;},p=>{p.capture.parts=2;},p=>{p.capture.extra=CANARY;}]){
    const altered=planValue();change(altered);assert.throws(()=>validateGeorgiaGalleryPreparationPlan(altered),/(georgia_gallery_|parser_)/);
  }
});

test('unarmed native invocation refuses before storage even with a valid marker',async t=>{
  const args=await fixture(t,{changePlan:plan=>{plan.capture=null;}});
  await assert.rejects(runGeorgiaGalleryPreparation(args),/georgia_gallery_preparation_native_unarmed$/);assert.equal(args.calls.length,0);
});

test('foreign workflows, attempts, repositories and marker-plus-code commits cannot obtain storage capability',async t=>{
  const args=await fixture(t);assert.equal(verifyGeorgiaGalleryPreparationInvocation(args).sourceSha,args.owner.revision);
  for(const patch of [{GITHUB_JOB:'publish'},{GITHUB_RUN_ID:'0'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_REF:WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
    await assert.rejects(runGeorgiaGalleryPreparation({...args,environment:{...args.environment,...patch}}),/(readonly_invocation|georgia_gallery_preparation_native)_/);
  assert.equal(args.calls.length,0);
  const extra=await fixture(t,{extra:true});await assert.rejects(runGeorgiaGalleryPreparation(extra),/marker_only_diff/);assert.equal(extra.calls.length,0);
  const wrong=await fixture(t,{operation:'install-georgia-gallery'});await assert.rejects(runGeorgiaGalleryPreparation(wrong),/marker_contract/);assert.equal(wrong.calls.length,0);
});

test('candidate, FIELD parent and capture storage namespaces must be three distinct owners',async t=>{
  const args=await fixture(t);
  for(const runId of [PARENT.owner.runId,args.plan.capture.owner.runId]){
    await assert.rejects(runGeorgiaGalleryPreparation({...args,environment:{...args.environment,GITHUB_RUN_ID:runId}}),/owner_scope/);
    assert.equal(args.calls.length,0);
  }
});

test('plan symlinks and hardlinks fail before plan contents or credentials are used',async t=>{
  for(const type of ['symlink','hardlink']){
    const args=await fixture(t),filename=path.join(args.root,PLAN),other=path.join(args.environment.RUNNER_TEMP,'other-plan.json');
    await fs.rename(filename,other);if(type==='symlink')await fs.symlink(other,filename);else await fs.link(other,filename);
    await assert.rejects(readGeorgiaGalleryPreparationPlan(args.root),/plan_file/);assert.equal(args.calls.length,0);
  }
});

test('changed or absent accepted FIELD and disabled collection stop before restoring source or saving bytes',async t=>{
  for(const mode of ['changed','absent','disabled','privacy']){
    const args=await fixture(t);
    if(mode==='changed')args.accepted.current.manifestSha256='0'.repeat(64);
    if(mode==='disabled')args.assertEnabled=async()=>false;
    if(mode==='absent'||mode==='privacy'){const create=args.createStorage;args.createStorage=options=>{
      const storage=create(options),read=storage.read;
      return {...storage,...(mode==='privacy'?{assertPrivateBucket:async()=>({verified:false})}:{
        read:async key=>key===model.keys.accepted?{found:false,etag:null,data:null}:read(key)})};};}
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(report.completed,false);
    assert.equal(args.calls.includes('restore'),false);assert.equal(args.written.size,0);assert.equal(report.storageWriteCalls,0);
  }
});

test('capture restoration is read-only and cannot read state, other markets or another generation',async t=>{
  for(const key of [model.keys.accepted,'catalog/market-rebuild/v1/green/accepted.json',
    'catalog/market-rebuild/v1/georgia/runs/77009/1/generation/complete.json']){
    const args=await fixture(t);args.restoreCapture=async({storage})=>{
      for(const method of ['write','putBinary','create','remove','list'])assert.equal(storage[method],undefined);
      await storage.read(key);return args.captured;
    };
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
    assert.equal(args.calls.includes('build'),false);assert.equal(args.calls.includes('read:'+key),key===model.keys.accepted);
  }
});

test('authority remains stopped after a changed accepted pointer even if an injected reader catches the first rejection',async t=>{
  const args=await fixture(t);args.restoreCapture=async input=>{
    const original=structuredClone(args.accepted.current);args.accepted.current.manifestSha256='0'.repeat(64);
    await assert.rejects(input.assertAuthority(),/accepted_changed/);args.accepted.current=original;
    await input.assertAuthority();return args.captured;
  };
  const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.errorCode,'georgia_gallery_preparation_native_accepted_changed');
  assert.equal(args.calls.includes('build'),false);assert.equal(args.written.size,0);
});

test('every immutable candidate write rechecks state, controls, checkout and plan even when the saver omits a guard',async t=>{
  for(const mode of ['accepted','controls','checkout','plan']){
    const args=await fixture(t);let enabled=true;args.assertEnabled=async()=>enabled;
    args.save=async input=>{
      if(mode==='accepted')args.accepted.current.manifestSha256='0'.repeat(64);
      if(mode==='controls')enabled=false;
      if(mode==='checkout')await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed');
      if(mode==='plan')await fs.appendFile(path.join(args.root,PLAN),' ');
      await input.storage.putBinary(args.ownRoot+'/complete.json',Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});
    };
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
    assert.equal(report.storageWriteCalls,0);assert.equal(report.published,false);
  }
});

test('writes are limited to a new candidate with If-None-Match star, preserving parent, capture and market pointers',async t=>{
  const forbidden=[model.keys.accepted,model.keys.intent,model.keys.lease,scope.generationRoot(PARENT.owner)+'/complete.json',
    scope.generationRoot(captureValue().owner)+'/complete.json','catalog/market-rebuild/v1/green/accepted.json'];
  for(const key of forbidden){
    const args=await fixture(t);args.save=async({storage})=>storage.putBinary(key,Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
  }
  for(const condition of [{},{ifMatch:'"old"'},{ifNoneMatch:'*',ifMatch:'"old"'}]){
    const args=await fixture(t);args.save=async({storage})=>storage.putBinary(args.ownRoot+'/complete.json',Buffer.from('{}'),'application/json',condition);
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
  }
});

test('changed inherited fields, pricing, dates, identity, protected claims and file scope stop before saving',async t=>{
  const mutations=[
    value=>{value.manifest.rows--;},value=>{value.manifest.sourceRows--;},value=>{value.manifest.pricingAsOf='2026-12-08T00:00:00.000Z';},
    value=>{value.manifest.sourceObservedAt='2026-12-08T00:00:00.000Z';},value=>{value.manifest.pricingRuntimeSha='9'.repeat(40);},
    value=>{value.manifest.source.sourceCount--;},value=>{value.manifest.fieldEnrichment.policy='replace_existing';},
    value=>{value.manifest.presentationEnrichment.historicalFxRetained=false;},value=>{value.manifest.galleryEnrichment.parent.receiptSha256='9'.repeat(64);},
    value=>{value.manifest.galleryEnrichment.fieldGenerationId='gen_georgia_1_1';},
    value=>{value.manifest.galleryEnrichment.fieldEvidence.sha256='9'.repeat(64);},
    value=>{value.manifest.galleryEnrichment.inheritedFieldSha256='9'.repeat(64);},
    value=>{value.manifest.galleryEnrichment.inheritedPresentationSha256='9'.repeat(64);},
    ...['allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'].map(key=>value=>{value.manifest.galleryEnrichment[key]=false;}),
    value=>{delete value.files['FIELD_ENRICHMENT.json'];},value=>{delete value.files['GALLERY_SOURCE.ndjson'];},
    value=>{value.files['unreviewed.json']='/tmp/unreviewed.json';},value=>{value.files['SOURCE.json']='/tmp/foreign-source.json';},
  ];
  for(const mutate of mutations){
    const args=await fixture(t),build=args.build;args.build=async input=>{const value=await build(input);mutate(value);return value;};
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('save'),false);
    assert.equal(args.written.size,0);assert.equal(report.published,false);
  }
});

test('missing or substituted generation proof fails before handing files to the saver',async t=>{
  for(const mutation of [()=>null,p=>({...p,resultSha256:'unbound'}),p=>({...p,directory:'/tmp/foreign'}),
    p=>({...p,manifestSha256:'9'.repeat(64)}),p=>({...p,galleryEvidenceSha256:'9'.repeat(64)}),
    p=>({...p,parent:{...p.parent,manifestSha256:'9'.repeat(64)}})]){
    const args=await fixture(t),proof=args.resultProof;args.resultProof=value=>mutation(proof(value));
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('save'),false);
    assert.equal(args.written.size,0);
  }
});

test('a saved receipt must remain unpublished, exact-owner and complete-file bound',async t=>{
  for(const mutate of [s=>{s.receipt.published=true;},s=>{s.receipt.liveCatalogWrites=1;},s=>{s.receipt.deletions=1;},
    s=>{s.receipt.owner={...s.receipt.owner,runId:'77003'};},s=>{s.receipt.files.pop();},s=>{s.receiptSha256='9'.repeat(64);}] ){
    const args=await fixture(t),save=args.save;args.save=async input=>{const value=await save(input);mutate(value);return value;};
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.passed,false);assert.equal(report.completed,false);
    assert.equal(report.errorCode,'georgia_gallery_preparation_native_saved_result');assert.equal(report.reference,undefined);
  }
});

test('late authority or privacy loss cannot return a prepared reference even after immutable bytes were saved',async t=>{
  for(const mode of ['accepted','privacy']){
    const args=await fixture(t),save=args.save;let privateBucket=true;
    const create=args.createStorage;args.createStorage=options=>({...create(options),assertPrivateBucket:async()=>({verified:privateBucket})});
    args.save=async input=>{const value=await save(input);if(mode==='accepted')args.accepted.current.manifestSha256='9'.repeat(64);else privateBucket=false;return value;};
    const report=await runGeorgiaGalleryPreparation(args);assert.equal(args.written.size,2);assert.equal(report.passed,false);
    assert.equal(report.reference,undefined);assert.equal(report.published,false);
    assert.deepEqual((await fs.readdir(args.environment.RUNNER_TEMP)).sort(),['event.json','repo']);
  }
});

test('native progress and arbitrary failure text do not leak captured HTML, URLs or private contents',async t=>{
  const args=await fixture(t);args.build=async input=>{
    await input.onProgress({phase:'gallery_replay',processed:3,total:14600,rows:2,body:CANARY,url:'https://private.invalid/'+CANARY});
    await input.onProgress({phase:CANARY+' https://private.invalid',processed:-1,rows:NaN});
    throw Error(CANARY+' private source response');
  };
  const report=await runGeorgiaGalleryPreparation(args);assert.equal(report.errorCode,'georgia_gallery_preparation_native_failed');
  assert.equal(report.passed,false);assert.equal(args.written.size,0);
  const publicText=JSON.stringify({report,progress:args.progress});assert.equal(publicText.includes(CANARY),false);
  assert.equal(publicText.includes('private.invalid'),false);assert.equal(publicText.includes(args.accepted.publicationNonce),false);
  assert.equal(args.progress[0].processed,3);assert.equal(args.progress[0].total,14600);assert.equal(args.progress[1].processed,undefined);
  assert.deepEqual((await fs.readdir(args.environment.RUNNER_TEMP)).sort(),['event.json','repo']);
});

async function parentFixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-parent-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const reference=structuredClone(PARENT),source={sourceRoot:reference.sourceRoot,sourceCollectionSha:reference.sourceReceiptSha256,
    sourceCount:14600,sourceObservedAt:reference.sourceObservedAt};
  const manifest={version:1,kind:'georgia-local-generation-v1',market:'georgia',minimumYear:2015,generationId:reference.generationId,
    sourceRows:14600,rows:14600,sourceObservedAt:reference.sourceObservedAt,pricingAsOf:reference.pricingAsOf,
    pricingRuntimeSha:reference.runtimeSha,source,files:{source:{bytes:json(source).length,sha256:digest(source)}},
    fieldEnrichment:{kind:'georgia-saved-field-derivative-v1'},presentationEnrichment:{version:1}};
  const paths={'GENERATION.json':path.join(directory,'GENERATION.json'),'SOURCE.json':path.join(directory,'SOURCE.json')};
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:structuredClone(reference.owner),
    published:false,liveCatalogWrites:0,deletions:0,files:PARENT_FILES.map(name=>({name})),binding:{generationId:reference.generationId,
      runtimeSha:reference.runtimeSha,sourceDescriptorSha256:digest(source)}};
  const seal=async()=>{reference.manifestSha256=digest(manifest);receipt.binding.generationManifestSha256=reference.manifestSha256;
    reference.receiptSha256=digest(receipt);await fs.writeFile(paths['GENERATION.json'],json(manifest));await fs.writeFile(paths['SOURCE.json'],json(source));};
  await seal();return {reference,source,manifest,receipt,paths,seal,read:()=>readGeorgiaGalleryPreparationParent({restored:{receipt,paths},reference})};
}

test('parent reading binds actual JSON bytes to the expected FIELD receipt, source and dates',async t=>{
  const f=await parentFixture(t),result=await f.read();assert.deepEqual(result,{manifest:f.manifest,source:f.source});
  await fs.appendFile(f.paths['SOURCE.json'],' ');await assert.rejects(f.read(),/parent_checksum/);
});

test('a hash-correct parent still cannot change its retained fields, presentation status, row census or source identity',async t=>{
  for(const mutate of [f=>{f.manifest.minimumYear=2014;},f=>{f.manifest.rows--;},f=>{f.manifest.sourceRows--;},
    f=>{f.manifest.pricingAsOf='2026-12-08T00:00:00.000Z';},f=>{f.manifest.pricingRuntimeSha='9'.repeat(40);},
    f=>{f.manifest.fieldEnrichment={kind:'other'};},f=>{delete f.manifest.presentationEnrichment;},
    f=>{f.manifest.galleryEnrichment={kind:'already_modified'};},f=>{f.manifest.files.source.bytes++;},
    f=>{f.source.sourceRoot='catalog/market-rebuild/v1/georgia/runs/1/1/source/';}]){
    const f=await parentFixture(t);mutate(f);await f.seal();await assert.rejects(f.read(),/parent_manifest|parent_checksum/);
  }
  for(const mutate of [r=>{r.published=true;},r=>{r.liveCatalogWrites=1;},r=>{r.deletions=1;},r=>{r.market='green';},
    r=>{r.files.pop();},r=>{r.owner.runId='77003';}]){
    const f=await parentFixture(t);mutate(f.receipt);await f.seal();await assert.rejects(f.read(),/parent_receipt/);
  }
});
