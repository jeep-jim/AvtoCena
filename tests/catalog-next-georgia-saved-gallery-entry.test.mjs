import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {runGeorgiaSavedGalleryPreparation,readGeorgiaSavedHistoricalComparison,validateGeorgiaSavedGalleryPlan,
  GEORGIA_SAVED_GALLERY_PLAN,GEORGIA_SAVED_GALLERY_MARKER,GEORGIA_SAVED_GALLERY_OPERATION,GEORGIA_SAVED_GALLERY_WORKFLOW,
  GEORGIA_SAVED_GALLERY_PARENT,GEORGIA_SAVED_GALLERY_FX_REFERENCE,GEORGIA_SAVED_GALLERY_FX_FILE} from '../scripts/catalog-next/georgia-saved-gallery-entry.mjs';
import {GEORGIA_SAVED_GALLERY_900410} from '../scripts/catalog-next/georgia-saved-gallery-import.mjs';
import {GEORGIA_PRESENTATION_PLAN} from '../scripts/catalog-next/georgia-presentation-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {createGeorgiaHistoricalFx,historicalGeorgiaFxRequest} from '../scripts/catalog-next/georgia-presentation-fx.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const model=parserMarketStateModel('georgia'),parent=GEORGIA_SAVED_GALLERY_PARENT,target=GEORGIA_SAVED_GALLERY_900410;
const parentNames=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','NORMALIZED.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
const coverage={eligibleRows:14600,attemptedRows:1,completeRows:1,retainedRows:14599,httpUnavailableRows:0,parseFailureRows:0,
  images:18,galleryComplete:false,status:'partial_saved_import',selectedRows:1,unattemptedRows:14599,fullCensus:false};
const plan={version:1,market:'georgia',input:{owner:{runId:'81',attempt:'1',revision:'a'.repeat(40)},
  key:'catalog/market-rebuild/v1/georgia/runs/81/1/source/raw/autopapa-detail/900410.bin'}};

async function fixture(t,{extra=false}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-saved-gallery-entry-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await fs.mkdir(path.join(root,'.github/operations/catalog-next'),{recursive:true});
  await fs.writeFile(path.join(root,GEORGIA_SAVED_GALLERY_PLAN),JSON.stringify(plan));
  await fs.writeFile(path.join(root,GEORGIA_PRESENTATION_PLAN),JSON.stringify({version:1,market:'georgia',parent}));
  await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');
  await git(root,'add','--all');await git(root,'commit','-qm','reviewed controller');const approved=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,GEORGIA_SAVED_GALLERY_MARKER),JSON.stringify({version:1,operation:GEORGIA_SAVED_GALLERY_OPERATION,approvedSourceSha:approved}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed');
  await git(root,'add','--all');await git(root,'commit','-qm','marker only');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_RUN_ID:'82',GITHUB_JOB:'prepare',
    GITHUB_WORKFLOW_REF:GEORGIA_SAVED_GALLERY_WORKFLOW,RUNNER_TEMP:directory};
  const owner={runId:'82',attempt:'1',revision},events=[];
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-06T15:00:00.000Z',
    publicationNonce:'a'.repeat(32),current:structuredClone(parent),rollback:null};
  const generation={manifest:{generationId:'gen_georgia_82_1',rows:14600,sourceRows:14600,sourceObservedAt:parent.sourceObservedAt,
    pricingAsOf:parent.pricingAsOf,presentationEnrichment:{scope:'partial_saved_gallery',gallery:structuredClone(coverage),
      parent:{generationId:parent.generationId,manifestSha256:parent.manifestSha256}}},manifestSha256:'f'.repeat(64),files:{}};
  const parentManifest={generationId:parent.generationId,rows:14600,sourceRows:14600};
  const args={root,environment,clock:()=> '2026-12-07T03:00:00.000Z',
    assertEnabled:async sourceId=>{events.push('guard');assert.equal(sourceId,'autopapa_georgia_open');return true;},
    createStorage:()=>{events.push('storage');return {market:'georgia',assertPrivateBucket:async()=>({verified:true}),
      read:async key=>{events.push('read:'+key);assert.equal(key,model.keys.accepted);return {found:true,etag:'"accepted"',data:model.bytes(accepted)};},
      write:async key=>{events.push('write:'+key);}};},
    restore:async options=>{events.push('restore:'+options.owner.runId);
      assert.equal(options.storage.list,undefined);assert.equal(options.storage.remove,undefined);
      if(options.owner.runId===parent.owner.runId){assert.deepEqual(options.names,parentNames);assert.equal(options.expectedReceiptSha256,parent.receiptSha256);}
      else{assert.equal(options.owner.runId,GEORGIA_SAVED_GALLERY_FX_REFERENCE.owner.runId);assert.deepEqual(options.names,['PRESENTATION.json']);
        assert.equal(options.expectedReceiptSha256,GEORGIA_SAVED_GALLERY_FX_REFERENCE.receiptSha256);}
      return {paths:{},receipt:{binding:{sourceDescriptorSha256:'1'.repeat(64)}}};},
    readParent:async()=>({manifest:parentManifest,offers:[{id:target.offerId,sourceId:target.sourceId,sourceOfferId:target.sourceOfferId,
      operational:{sourceUrl:target.sourceUrl}}],currentFxBatch:{synthetic:true}}),
    readHistorical:async options=>{events.push('historical');assert.deepEqual(options.expectedFile,GEORGIA_SAVED_GALLERY_FX_FILE);
      assert.deepEqual(options.reference,GEORGIA_SAVED_GALLERY_FX_REFERENCE);return {syntheticHistorical:true};},
    importGallery:async options=>{events.push('import');await options.assertAuthority();
      assert.deepEqual(options.expectedGallery,target);assert.deepEqual(options.input,plan.input);
      assert.equal(options.request,undefined);assert.equal(options.fetch,undefined);assert.equal(options.storage.list,undefined);
      return {inputReadbackVerified:true,expectedGallery:target,sourceRequests:0,historicalFxRequests:0,importedRows:1,
        imageCount:18,gallerySha256:target.gallerySha256,galleryRecords:[],gallerySourceFile:{}};},
    build:async options=>{events.push('build');await options.assertAuthority();assert.deepEqual(options.expectedParentReference,parent);
      assert.deepEqual(options.expectedGallery,target);assert.deepEqual(options.historicalFx,{syntheticHistorical:true});return generation;},
    save:async options=>{events.push('save');await options.assertAuthority();assert.equal(options.binding.runtimeSha,parent.runtimeSha);
      const receipt={published:false,liveCatalogWrites:0,deletions:0,owner,
        files:[...parentNames,'PRESENTATION.json','GALLERY_SOURCE.ndjson'].map(name=>({name,parts:[]})),totalBytes:1,storedBytes:1};
      return {receipt,receiptSha256:digest(receipt)};}};
  return {args,events,accepted,generation,parentManifest};
}

test('native partial import binds the two saved references and exposes no supplier, FX, host or state writer',async t=>{
  const f=await fixture(t),result=await runGeorgiaSavedGalleryPreparation(f.args);
  assert.equal(result.passed,true);assert.equal(result.status,'prepared');assert.equal(result.completed,true);
  assert.equal(result.reference.generationId,'gen_georgia_82_1');assert.equal(result.reference.sourceObservedAt,parent.sourceObservedAt);
  assert.equal(result.reference.pricingAsOf,parent.pricingAsOf);assert.equal(result.reference.sourceReceiptSha256,parent.sourceReceiptSha256);
  assert.equal(result.imageCount,18);assert.equal(result.importedRows,1);assert.equal(result.rows,14600);assert.equal(result.privateFiles,13);
  assert.equal(result.galleryMarketCoverageComplete,false);assert.equal(result.published,false);assert.equal(result.runtimeChanged,false);
  for(const key of ['sourceRequests','historicalFxRequests','pricingCalculations','marketStateWrites','hostRequests','deletions'])assert.equal(result[key],0);
  assert.ok(f.events.indexOf('historical')<f.events.indexOf('import'));assert.ok(f.events.indexOf('import')<f.events.indexOf('build'));
  assert.ok(f.events.indexOf('build')<f.events.indexOf('save'));
});

test('unreviewed marker and foreign native identity fail before capabilities',async t=>{
  const f=await fixture(t);
  for(const patch of [{GITHUB_JOB:'publish'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_WORKFLOW_REF:GEORGIA_SAVED_GALLERY_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
    await assert.rejects(runGeorgiaSavedGalleryPreparation({...f.args,environment:{...f.args.environment,...patch}}),/(?:readonly_invocation|georgia_saved_gallery_native)_/);
  assert.equal(f.events.length,0);
  const extra=await fixture(t,{extra:true});await assert.rejects(runGeorgiaSavedGalleryPreparation(extra.args),/marker_only_diff/);assert.equal(extra.events.length,0);
});

test('accepted-parent change, disabled owner, wrong target and wrong count stop before import',async t=>{
  for(const mode of ['accepted','disabled','target','rows'])await t.test(mode,async t=>{
    const f=await fixture(t);
    if(mode==='accepted')f.accepted.current.manifestSha256='a'.repeat(64);
    if(mode==='disabled')f.args.assertEnabled=async()=>false;
    if(mode==='target'){const read=f.args.readParent;f.args.readParent=async()=>{const value=await read();value.offers[0].operational.sourceUrl+='?changed=1';return value;};}
    if(mode==='rows')f.parentManifest.rows=1;
    const result=await runGeorgiaSavedGalleryPreparation(f.args);assert.equal(result.passed,false);
    assert.equal(f.events.includes('import'),false);assert.equal(f.events.includes('save'),false);assert.equal(result.sourceRequests,0);
  });
});

test('only own generation can be written and the historical read capability cannot open its other files',async t=>{
  for(const mode of ['parent_write','state_write','input_write','other_fx_file','other_input'])await t.test(mode,async t=>{
    const f=await fixture(t),restore=f.args.restore;
    if(mode==='other_fx_file')f.args.restore=async options=>{
      if(options.owner.runId===GEORGIA_SAVED_GALLERY_FX_REFERENCE.owner.runId)
        await options.storage.getBinary(options.storage.root+'/files/details.sqlite/0-'+'a'.repeat(64));
      return restore(options);
    };
    else f.args.importGallery=async({storage,inputStorage})=>{
      if(mode==='other_input')return inputStorage.read(plan.input.key.replace('900410','951653'));
      const key=mode==='parent_write'?'catalog/market-rebuild/v1/georgia/runs/47642613918/1/generation/complete.json':
        mode==='state_write'?model.keys.accepted:plan.input.key;
      return storage.putBinary(key,Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});
    };
    const result=await runGeorgiaSavedGalleryPreparation(f.args);assert.equal(result.passed,false);assert.equal(result.storageWriteCalls,0);
    assert.equal(f.events.includes('save'),false);assert.equal(f.events.some(event=>event.startsWith('write:')),false);
  });
});

test('forged completeness, gallery pins, dates and lost accepted authority cannot reach save',async t=>{
  for(const mode of ['complete','selected','prices','gallery_hash','input_unverified','accepted_after_import'])await t.test(mode,async t=>{
    const f=await fixture(t);
    if(mode==='complete')f.generation.manifest.presentationEnrichment.gallery.galleryComplete=true;
    if(mode==='selected')f.generation.manifest.presentationEnrichment.gallery.completeRows=2;
    if(mode==='prices')f.generation.manifest.pricingAsOf='2026-12-07T03:00:00.000Z';
    if(['gallery_hash','input_unverified','accepted_after_import'].includes(mode)){
      const importer=f.args.importGallery;f.args.importGallery=async options=>{const result=await importer(options);
        if(mode==='gallery_hash')result.gallerySha256='0'.repeat(64);
        if(mode==='input_unverified')result.inputReadbackVerified=false;
        if(mode==='accepted_after_import')f.accepted.current.manifestSha256='0'.repeat(64);return result;};
    }
    const result=await runGeorgiaSavedGalleryPreparation(f.args);assert.equal(result.passed,false);assert.equal(f.events.includes('save'),false);
  });
});

test('changed reviewed plan or controller during restoration cannot create even an own immutable journal part',async t=>{
  for(const mode of ['input_plan','parent_plan','controller'])await t.test(mode,async t=>{
    const f=await fixture(t),read=f.args.readHistorical;
    f.args.readHistorical=async options=>{const result=await read(options);
      const filename=mode==='input_plan'?GEORGIA_SAVED_GALLERY_PLAN:mode==='parent_plan'?GEORGIA_PRESENTATION_PLAN:'reviewed.txt';
      await fs.appendFile(path.join(f.args.root,filename),' ');return result;};
    f.args.importGallery=async({storage})=>storage.putBinary(storage.root+'/files/GALLERY_SOURCE.ndjson/0-'+'a'.repeat(64),
      Buffer.from('saved raw'), 'application/octet-stream',{ifNoneMatch:'*'});
    const result=await runGeorgiaSavedGalleryPreparation(f.args);
    assert.equal(result.passed,false);assert.equal(result.storageWriteCalls,0);
    assert.equal(f.events.some(event=>event.startsWith('write:')),false);assert.equal(f.events.includes('save'),false);
  });
});

async function historicalFixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-saved-historical-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const rate={currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'};
  const receipt={market:'georgia',rates:{USD:rate}},currentFxBatch={receipt,receiptSha256:digest(receipt)};
  const request=historicalGeorgiaFxRequest(currentFxBatch),xml=Buffer.from('<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,838</Value></Valute></ValCurs>');
  const historicalFx=createGeorgiaHistoricalFx({currentFxBatch,...request,responseUrl:request.requestUrl,httpStatus:200,contentType:'application/xml',
    observedAt:'2026-12-07T02:44:00.000Z',bytes:xml});
  const proof={version:1,kind:'georgia-saved-presentation-evidence-v1',market:'georgia',generationId:GEORGIA_SAVED_GALLERY_FX_REFERENCE.generationId,
    scope:'price_comparison_only',parent, historicalFx,published:false,gallery:{coverage:{status:'not_requested',attemptedRows:0}},
    invariants:{sourceObservedAt:parent.sourceObservedAt,pricingAsOf:parent.pricingAsOf,pricingRuntimeSha:parent.runtimeSha,
      sourceRows:14600,admittedRows:14600,sourceFilesPreserved:true,cityLedgersPreserved:true,monetaryFieldsPreserved:true,canonicalOrderPreserved:true}};
  const filename=path.join(directory,'PRESENTATION.json');
  const seal=async()=>{
    const bytes=Buffer.from(JSON.stringify(proof));await fs.writeFile(filename,bytes);
    const pin={name:'PRESENTATION.json',bytes:bytes.length,sha256:hash(bytes)};
    const receipt={kind:'georgia-private-generation-v1',market:'georgia',owner:GEORGIA_SAVED_GALLERY_FX_REFERENCE.owner,
      published:false,liveCatalogWrites:0,deletions:0,files:[...parentNames.map(name=>({name})),pin],
      binding:{generationId:GEORGIA_SAVED_GALLERY_FX_REFERENCE.generationId,generationManifestSha256:GEORGIA_SAVED_GALLERY_FX_REFERENCE.manifestSha256,runtimeSha:parent.runtimeSha}};
    return {restored:{receipt,paths:{'PRESENTATION.json':filename}},reference:{...GEORGIA_SAVED_GALLERY_FX_REFERENCE,receiptSha256:digest(receipt)},
      expectedFile:pin,parentReference:parent,parentManifest:{sourceRows:14600,rows:14600},currentFxBatch};
  };
  return {proof,filename,seal};
}

test('saved historical comparison reparses actual pinned XML without any network/current-FX capability',async t=>{
  const f=await historicalFixture(t),args=await f.seal(),result=await readGeorgiaSavedHistoricalComparison(args);
  assert.equal(result.previousRates.USD.effectiveRate,82.838);assert.equal(result.previousRates.USD.rateDate,'2026-12-04');
  assert.equal(Object.isFrozen(result.observations[0]),true);assert.deepEqual(result,f.proof.historicalFx);
});

test('saved historical proof rejects changed receipt, bytes, parent, scope, monetary invariant and raw XML',async t=>{
  for(const mode of ['receipt','bytes','parent','scope','money','fx_raw','extra_gallery_file'])await t.test(mode,async t=>{
    const f=await historicalFixture(t);
    if(mode==='parent')f.proof.parent={...parent,manifestSha256:'0'.repeat(64)};
    if(mode==='scope')f.proof.scope='galleries_and_price_comparison';
    if(mode==='money')f.proof.invariants.monetaryFieldsPreserved=false;
    if(mode==='fx_raw')f.proof.historicalFx.observations[0].bodyBase64=Buffer.from('changed').toString('base64');
    const args=await f.seal();
    if(mode==='receipt')args.reference.receiptSha256='0'.repeat(64);
    if(mode==='bytes')await fs.appendFile(f.filename,' ');
    if(mode==='extra_gallery_file'){args.restored.receipt.files.push({name:'GALLERY_SOURCE.ndjson'});args.reference.receiptSha256=digest(args.restored.receipt);}
    await assert.rejects(readGeorgiaSavedHistoricalComparison(args),/georgia_(?:saved_gallery_native|presentation_fx)_/);
  });
});

test('reviewed plan cannot repin source bytes, add requests or change the selected public identity',()=>{
  assert.deepEqual(validateGeorgiaSavedGalleryPlan(plan),plan);
  assert.throws(()=>validateGeorgiaSavedGalleryPlan({...plan,sourceUrl:target.sourceUrl}),/plan/);
  assert.throws(()=>validateGeorgiaSavedGalleryPlan({...plan,input:{...plan.input,sha256:'a'.repeat(64)}}),/input/);
  assert.throws(()=>validateGeorgiaSavedGalleryPlan({...plan,input:{...plan.input,key:plan.input.key.replace('900410','951653')}}),/input_key/);
});
