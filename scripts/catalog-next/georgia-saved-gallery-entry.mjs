import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration,savePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {readGeorgiaPresentationPlan,readGeorgiaPresentationParent} from './georgia-presentation-entry.mjs';
import {buildGeorgiaPartialPresentationGeneration} from './georgia-presentation-generation.mjs';
import {verifyGeorgiaHistoricalFx} from './georgia-presentation-fx.mjs';
import {GEORGIA_SAVED_GALLERY_900410,checkedGeorgiaSavedGalleryInput,importGeorgiaSavedGallery} from './georgia-saved-gallery-import.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_SAVED_GALLERY_PLAN='.github/operations/catalog-next/georgia-saved-gallery-900410-plan.json';
export const GEORGIA_SAVED_GALLERY_MARKER='.github/market-runs/catalog-next-georgia-saved-gallery.json';
export const GEORGIA_SAVED_GALLERY_OPERATION='prepare-georgia-saved-gallery-900410-v1';
export const GEORGIA_SAVED_GALLERY_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-saved-gallery.yml@refs/heads/main';
export const GEORGIA_SAVED_GALLERY_REPORT='catalog-next-georgia-saved-gallery-report.json';
const PARENT_FILES=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','NORMALIZED.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
const need=(value,code)=>{if(!value)throw Error('georgia_saved_gallery_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safe=error=>/^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message??'')?error.message:'georgia_saved_gallery_native_failed';
const model=parserMarketStateModel('georgia');
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
export const GEORGIA_SAVED_GALLERY_PARENT=freeze({
  generationId:'gen_georgia_47642613918_1',manifestSha256:'653b5cd7bebd519f1899c1438b8671ee1471fa4c6372f9c69da745256b4ee35f',
  sourceObservedAt:'2026-12-06T10:42:25.698Z',pricingAsOf:'2026-12-06T11:22:14.100Z',
  sourceRoot:'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/',
  receiptSha256:'561ee6a488706efca86094eb43beaaa540d90d3829a82d89611a0d49f50dbc0c',
  runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  sourceReceiptSha256:'529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a',
  owner:{runId:'47642613918',attempt:'1',revision:'e6a54de75f4af4f883b795117e976da8e613c5f5'},
});
export const GEORGIA_SAVED_GALLERY_FX_REFERENCE=freeze({...GEORGIA_SAVED_GALLERY_PARENT,
  generationId:'gen_georgia_47737103368_1',manifestSha256:'124b058deece29f43fc21b9fb706b2e358762a479bd5fe6c221316b4df06e5b9',
  receiptSha256:'0af0f5d07cfac41b6a3b9d22f33aaabe35f102c17f256a470e695024287209ab',
  owner:{runId:'47737103368',attempt:'1',revision:'b29affe7286c036390c2bda9fb072fd08ec23d8d'},
});
export const GEORGIA_SAVED_GALLERY_FX_FILE=Object.freeze({name:'PRESENTATION.json',bytes:15006,
  sha256:'c24dd3343fab633f67c20a3850b82da48c8003b74237cb19b9a7bd061e8ca691'});

export function validateGeorgiaSavedGalleryPlan(plan){
  need(plan&&Object.keys(plan).sort().join(',')==='input,market,version'&&plan.version===1&&plan.market==='georgia','plan');
  checkedGeorgiaSavedGalleryInput(plan.input,GEORGIA_SAVED_GALLERY_900410);return plan;
}
export async function readGeorgiaSavedGalleryPlan(root=ROOT){
  const filename=path.join(root,GEORGIA_SAVED_GALLERY_PLAN),info=await fs.lstat(filename);
  need(info.isFile()&&!info.isSymbolicLink(),'plan_file');
  return freeze(structuredClone(validateGeorgiaSavedGalleryPlan(JSON.parse(await fs.readFile(filename,'utf8')))));
}
export function verifyGeorgiaSavedGalleryInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===GEORGIA_SAVED_GALLERY_WORKFLOW&&environment.GITHUB_JOB==='prepare'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_SAVED_GALLERY_MARKER,operation:GEORGIA_SAVED_GALLERY_OPERATION});
}

/** Reuse only the actual archived historical XML from the prepared candidate.
 * The candidate itself is not the derivative's parent and is never installed
 * here. Its exact private receipt and PRESENTATION bytes pin the entire proof. */
export async function readGeorgiaSavedHistoricalComparison({restored,reference,expectedFile,parentReference,parentManifest,currentFxBatch}){
  const receipt=restored?.receipt;
  need(digest(receipt)===reference.receiptSha256&&receipt?.kind==='georgia-private-generation-v1'&&receipt.market==='georgia'
    &&same(receipt.owner,reference.owner)&&receipt.published===false&&receipt.liveCatalogWrites===0&&receipt.deletions===0
    &&same(receipt.files?.map(file=>file.name).sort(),[...PARENT_FILES,'PRESENTATION.json'].sort())
    &&receipt.binding?.generationId===reference.generationId&&receipt.binding.generationManifestSha256===reference.manifestSha256
    &&receipt.binding.runtimeSha===reference.runtimeSha,'historical_receipt');
  need(reference.sourceObservedAt===parentReference.sourceObservedAt&&reference.pricingAsOf===parentReference.pricingAsOf
    &&reference.runtimeSha===parentReference.runtimeSha&&reference.sourceRoot===parentReference.sourceRoot
    &&reference.sourceReceiptSha256===parentReference.sourceReceiptSha256,'historical_parent');
  const pin=receipt.files.find(file=>file.name==='PRESENTATION.json');
  need(pin.bytes===expectedFile.bytes&&pin.sha256===expectedFile.sha256&&expectedFile.name==='PRESENTATION.json','historical_pin');
  const filename=restored.paths['PRESENTATION.json'],before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'historical_file');
  const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
  need(before.ino===after.ino&&before.dev===after.dev&&before.size===after.size&&before.mtimeMs===after.mtimeMs&&before.ctimeMs===after.ctimeMs
    &&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'historical_checksum');
  const proof=JSON.parse(bytes),invariants=proof.invariants;
  need(proof.version===1&&proof.kind==='georgia-saved-presentation-evidence-v1'&&proof.market==='georgia'
    &&proof.generationId===reference.generationId&&proof.scope==='price_comparison_only'&&same(proof.parent,parentReference)
    &&proof.published===false&&invariants?.sourceObservedAt===parentReference.sourceObservedAt
    &&invariants.pricingAsOf===parentReference.pricingAsOf&&invariants.pricingRuntimeSha===parentReference.runtimeSha
    &&invariants.sourceRows===parentManifest.sourceRows&&invariants.admittedRows===parentManifest.rows
    &&['sourceFilesPreserved','cityLedgersPreserved','monetaryFieldsPreserved','canonicalOrderPreserved'].every(key=>invariants[key]===true)
    &&proof.gallery?.coverage?.status==='not_requested'&&proof.gallery.coverage.attemptedRows===0,'historical_evidence');
  verifyGeorgiaHistoricalFx({currentFxBatch,historicalFx:proof.historicalFx});
  return freeze(structuredClone(proof.historicalFx));
}

/** Native preparation only: read the exact saved input, retain it under this
 * owner, build one explicit partial correction and privately save it. There is
 * deliberately no supplier/FX request callback, host, state writer or delete. */
export async function runGeorgiaSavedGalleryPreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
  createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,
  readParent=readGeorgiaPresentationParent,readHistorical=readGeorgiaSavedHistoricalComparison,
  importGallery=importGeorgiaSavedGallery,build=buildGeorgiaPartialPresentationGeneration,
  save=savePrivateParserGeneration,onProgress=async()=>{}}={}){
  const invocation=verifyGeorgiaSavedGalleryInvocation({root,environment}),plan=await readGeorgiaSavedGalleryPlan(root);
  const originalPlan=await readGeorgiaPresentationPlan(root);need(same(originalPlan.parent,GEORGIA_SAVED_GALLERY_PARENT),'parent_plan');
  const parentReference=GEORGIA_SAVED_GALLERY_PARENT,fxReference=GEORGIA_SAVED_GALLERY_FX_REFERENCE;
  const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const scope=parserMarketScope('georgia'),generationRoot=scope.generationRoot(owner),parentRoot=scope.generationRoot(parentReference.owner),fxRoot=scope.generationRoot(fxReference.owner);
  need(![parentReference.owner.runId,fxReference.owner.runId,plan.input.owner.runId].includes(owner.runId),'owner_scope');
  const report={version:1,kind:'georgia-native-saved-single-gallery-v1',market:'georgia',invocation,owner,parent:parentReference,
    input:plan.input,inputBody:GEORGIA_SAVED_GALLERY_900410.body,inputObservedAt:GEORGIA_SAVED_GALLERY_900410.observedAt,
    historicalFxReusedFrom:{reference:fxReference,file:GEORGIA_SAVED_GALLERY_FX_FILE},
    passed:false,completed:false,status:'starting',phase:'owner_controls',sourceRequests:0,historicalFxRequests:0,
    pricingCalculations:0,storageReadCalls:0,storageWriteCalls:0,privacyChecks:0,marketStateWrites:0,hostRequests:0,
    deletions:0,published:false,activated:false,runtimeChanged:false,galleryMarketCoverageComplete:false};
  let ownerFailure;
  try{
    need(path.isAbsolute(environment.RUNNER_TEMP)&&await fs.realpath(environment.RUNNER_TEMP)===environment.RUNNER_TEMP,'workspace');
    const original=createStorage({market:'georgia',environment});
    const privacy=async()=>{report.privacyChecks++;return original.assertPrivateBucket();};
    need((await privacy())?.verified===true,'private_bucket');
    let enabled;
    if(assertEnabled)enabled=()=>assertEnabled('autopapa_georgia_open');
    else{
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      enabled=async()=>collectionEnabled(validateCollectionControls(await original.readControls()),'autopapa_georgia_open');
    }
    const state=model.createState({storage:{read:async key=>{need(key===model.keys.accepted,'state_read_scope');
      report.storageReadCalls++;return original.read(key);},write:async()=>{throw Error('georgia_saved_gallery_native_state_write_forbidden');}},now:clock});
    const guard=async()=>{
      if(ownerFailure)throw ownerFailure;
      try{
        need(same(invocation,verifyGeorgiaSavedGalleryInvocation({root,environment})),'source_changed');
        need(same(plan,await readGeorgiaSavedGalleryPlan(root))&&same(originalPlan,await readGeorgiaPresentationPlan(root)),'plan_changed');
        need(await enabled()!==false,'owner_disabled');const accepted=await state.read('accepted');
        need(accepted.found&&model.digest(accepted.value.current)===model.digest(parentReference),'accepted_changed');}
      catch(error){ownerFailure=error;throw error;}
    };
    await guard();
    const storage={market:'georgia',root:scope.root,assertPrivateBucket:privacy,
      read:async(key,options)=>{scope.key(key);need(key===plan.input.key||[parentRoot,generationRoot].some(prefix=>key.startsWith(prefix+'/'))
        ||key===fxRoot+'/complete.json'||key.startsWith(fxRoot+'/files/PRESENTATION.json/'),'storage_read_scope');
        report.storageReadCalls++;return original.read(key,options);},
      write:async(key,bytes,condition,options)=>{scope.immutable(key);need(key.startsWith(generationRoot+'/')
        &&condition?.ifNoneMatch==='*'&&Object.keys(condition).length===1,'storage_write_scope');
        await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,options);}};
    const directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-saved-gallery-'));
    const progress=async value=>{if(typeof value?.phase==='string'&&/^[a-z_]+$/.test(value.phase))report.phase=value.phase;
      await onProgress({phase:report.phase,storageReadCalls:report.storageReadCalls,storageWriteCalls:report.storageWriteCalls,
        sourceRequests:0,historicalFxRequests:0});};
    report.phase='restore_parent';
    const restored=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:parentReference.owner,storage}),
      owner:parentReference.owner,expectedReceiptSha256:parentReference.receiptSha256,outputDirectory:path.join(directory,'parent'),names:PARENT_FILES,onProgress:progress});
    await guard();const parent=await readParent({paths:restored.paths,reference:parentReference,receipt:restored.receipt});
    need(parent.manifest.sourceRows===14600&&parent.manifest.rows===14600,'parent_count');
    const targets=parent.offers.filter(row=>row.id===GEORGIA_SAVED_GALLERY_900410.offerId);
    need(targets.length===1&&targets[0].sourceId===GEORGIA_SAVED_GALLERY_900410.sourceId
      &&targets[0].sourceOfferId===GEORGIA_SAVED_GALLERY_900410.sourceOfferId
      &&targets[0].operational?.sourceUrl===GEORGIA_SAVED_GALLERY_900410.sourceUrl,'parent_target');
    report.phase='restore_saved_historical_fx';
    const historical=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:fxReference.owner,storage}),
      owner:fxReference.owner,expectedReceiptSha256:fxReference.receiptSha256,outputDirectory:path.join(directory,'historical'),names:['PRESENTATION.json'],onProgress:progress});
    await guard();const historicalFx=await readHistorical({restored:historical,reference:fxReference,expectedFile:GEORGIA_SAVED_GALLERY_FX_FILE,
      parentReference,parentManifest:parent.manifest,currentFxBatch:parent.currentFxBatch});
    report.phase='import_saved_gallery';
    const own=createPrivateParserGenerationStorage({market:'georgia',owner,storage});
    const imported=await importGallery({input:plan.input,expectedGallery:GEORGIA_SAVED_GALLERY_900410,
      inputStorage:{assertPrivateBucket:privacy,read:key=>{need(key===plan.input.key,'input_key');return storage.read(key);}},
      storage:own,directory,assertAuthority:guard});
    need(imported.inputReadbackVerified===true&&imported.sourceRequests===0&&imported.historicalFxRequests===0
      &&same(imported.expectedGallery,GEORGIA_SAVED_GALLERY_900410)&&imported.importedRows===1
      &&imported.imageCount===18&&imported.gallerySha256===GEORGIA_SAVED_GALLERY_900410.gallerySha256,'import_result');
    report.phase='build_partial_derivative';
    const generation=await build({parentDirectory:path.join(directory,'parent'),parentReceipt:restored.receipt,expectedParentReference:parentReference,
      generationId:'gen_georgia_'+owner.runId+'_'+owner.attempt,outputDirectory:path.join(directory,'generation'),historicalFx,
      galleryRecords:imported.galleryRecords,gallerySourceFile:imported.gallerySourceFile,expectedGallery:GEORGIA_SAVED_GALLERY_900410,
      assertAuthority:guard,onProgress:progress});
    const manifest=generation.manifest,coverage=manifest.presentationEnrichment?.gallery;
    need(manifest.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt&&manifest.rows===14600&&manifest.sourceRows===14600
      &&manifest.sourceObservedAt===parentReference.sourceObservedAt&&manifest.pricingAsOf===parentReference.pricingAsOf
      &&manifest.presentationEnrichment?.scope==='partial_saved_gallery'&&coverage?.status==='partial_saved_import'
      &&coverage.eligibleRows===14600&&coverage.attemptedRows===1&&coverage.completeRows===1&&coverage.images===18
      &&coverage.retainedRows===14599&&coverage.unattemptedRows===14599&&coverage.galleryComplete===false&&coverage.fullCensus===false
      &&manifest.presentationEnrichment.parent?.generationId===parentReference.generationId
      &&manifest.presentationEnrichment.parent?.manifestSha256===parentReference.manifestSha256,'derivative_result');
    report.phase='save_derivative';
    const saved=await save({market:'georgia',owner,storage:own,files:generation.files,
      binding:{market:'georgia',generationId:manifest.generationId,runtimeSha:parentReference.runtimeSha,
        sourceDescriptorSha256:restored.receipt.binding.sourceDescriptorSha256,generationManifestSha256:generation.manifestSha256},
      assertAuthority:guard,onProgress:progress});
    need(saved.receipt?.published===false&&saved.receipt.liveCatalogWrites===0&&saved.receipt.deletions===0
      &&same(saved.receipt.owner,owner)&&digest(saved.receipt)===saved.receiptSha256
      &&same(saved.receipt.files.map(file=>file.name).sort(),[...PARENT_FILES,'PRESENTATION.json','GALLERY_SOURCE.ndjson'].sort()),'private_result');
    await guard();need(same(invocation,verifyGeorgiaSavedGalleryInvocation({root,environment})),'source_changed');
    need(same(plan,await readGeorgiaSavedGalleryPlan(root))&&same(originalPlan,await readGeorgiaPresentationPlan(root)),'plan_changed');
    const reference={...parentReference,generationId:manifest.generationId,manifestSha256:generation.manifestSha256,receiptSha256:saved.receiptSha256,owner};
    model.validateReference(reference);
    Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',reference,inputReadbackVerified:true,
      sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,
      presentation:manifest.presentationEnrichment,importedRows:1,imageCount:18,gallerySha256:imported.gallerySha256,
      privateFiles:saved.receipt.files.length,privateParts:saved.receipt.files.reduce((sum,file)=>sum+file.parts.length,0),
      privateRawBytes:saved.receipt.totalBytes,privateStoredBytes:saved.receipt.storedBytes});
  }catch(error){report.status='failed';report.errorCode=safe(error);}
  report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--prepare'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify'){
    const invocation=verifyGeorgiaSavedGalleryInvocation(),plan=await readGeorgiaSavedGalleryPlan();
    need(same((await readGeorgiaPresentationPlan()).parent,GEORGIA_SAVED_GALLERY_PARENT),'parent_plan');
    process.stdout.write(JSON.stringify({verified:true,invocation,input:plan.input,inputBody:GEORGIA_SAVED_GALLERY_900410.body})+'\n');
  }else{
    const report=await runGeorgiaSavedGalleryPreparation({onProgress:value=>process.stdout.write(JSON.stringify(value)+'\n')});
    const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
    await fs.writeFile(GEORGIA_SAVED_GALLERY_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GEORGIA_SAVED_GALLERY_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_SAVED_GALLERY_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
  }
}
