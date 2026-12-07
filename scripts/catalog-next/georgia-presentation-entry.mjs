import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration,savePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {historicalGeorgiaFxRequest} from './georgia-presentation-fx.mjs';
import {captureGeorgiaPresentationSources,captureGeorgiaHistoricalComparison,verifiedGeorgiaGalleryRecords,checkedGeorgiaGalleryTarget} from './georgia-presentation-capture.mjs';
import {buildGeorgiaPresentationGeneration,buildGeorgiaPriceComparisonGeneration} from './georgia-presentation-generation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_PRESENTATION_PLAN='.github/operations/catalog-next/georgia-presentation-plan.json';
export const GEORGIA_PRESENTATION_MARKER='.github/market-runs/catalog-next-georgia-presentation.json';
export const GEORGIA_PRESENTATION_OPERATION='prepare-georgia-saved-presentation-v1';
export const GEORGIA_PRICE_COMPARISON_OPERATION='prepare-georgia-saved-price-comparison-v1';
export const GEORGIA_PRESENTATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-presentation.yml@refs/heads/main';
export const GEORGIA_PRESENTATION_REPORT='catalog-next-georgia-presentation-report.json';
const PARENT_FILES=['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json',
  'RECONCILIATION.json','DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz'];
const need=(value,code)=>{if(!value)throw Error('georgia_presentation_native_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safe=error=>/^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message??'')?error.message:'georgia_presentation_native_failed';
const model=parserMarketStateModel('georgia');
const referenceKeys='generationId,manifestSha256,owner,pricingAsOf,receiptSha256,runtimeSha,sourceObservedAt,sourceReceiptSha256,sourceRoot';

export function validateGeorgiaPresentationPlan(plan){
  need(plan?.version===1&&plan.market==='georgia'&&Object.keys(plan).sort().join(',')==='market,parent,version','plan');
  const reference=model.validateReference(plan.parent);
  need(Object.keys(reference).sort().join(',')===referenceKeys
    &&reference.runtimeSha==='1d5bb7455c162a65bf06e1b20f392122badfad66','parent_reference');
  return plan;
}
export async function readGeorgiaPresentationPlan(root=ROOT){
  const filename=path.join(root,GEORGIA_PRESENTATION_PLAN),info=await fs.lstat(filename);
  need(info.isFile()&&!info.isSymbolicLink(),'plan_file');
  return validateGeorgiaPresentationPlan(JSON.parse(await fs.readFile(filename,'utf8')));
}
export function verifyGeorgiaPresentationInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===GEORGIA_PRESENTATION_WORKFLOW&&environment.GITHUB_JOB==='prepare'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  for(const operation of [GEORGIA_PRESENTATION_OPERATION,GEORGIA_PRICE_COMPARISON_OPERATION]){
    try{return {...verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_PRESENTATION_MARKER,operation}),operation};}
    catch(error){if(operation===GEORGIA_PRICE_COMPARISON_OPERATION||error.message!=='readonly_invocation_marker_contract')throw error;}
  }
}

/** Only hash-verified saved identities grant detail-request authority. The
 * source pages supply galleries; every monetary value remains saved data. */
export async function readGeorgiaPresentationParent({paths,reference,receipt}){
  const bytes=await fs.readFile(paths['GENERATION.json']);
  need(hash(bytes)===reference.manifestSha256&&receipt.binding.generationManifestSha256===reference.manifestSha256
    &&receipt.binding.runtimeSha===reference.runtimeSha&&receipt.binding.generationId===reference.generationId
    &&receipt.binding.sourceDescriptorSha256===hash(await fs.readFile(paths['SOURCE.json'])),'parent_binding');
  const manifest=JSON.parse(bytes);need(manifest.market==='georgia'&&manifest.generationId===reference.generationId
    &&manifest.sourceObservedAt===reference.sourceObservedAt&&manifest.pricingAsOf===reference.pricingAsOf,'parent_manifest');
  const db=new DatabaseSync(paths['details.sqlite'],{readOnly:true}),offers=[];
  try{
    need(db.prepare('PRAGMA quick_check').get().quick_check==='ok','parent_sqlite');
    for(const row of db.prepare('SELECT id,full_json,full_sha256 FROM offers ORDER BY id').iterate()){
      need(hash(row.full_json)===row.full_sha256,'offer_checksum');const offer=JSON.parse(row.full_json);
      need(offer.id===row.id,'offer_identity');
      if(offer.sourceId==='autopapa_georgia_open')checkedGeorgiaGalleryTarget(offer);
      offers.push(offer);
    }
  }finally{db.close();}
  need(offers.length===manifest.sourceRows&&new Set(offers.map(row=>row.id)).size===offers.length,'parent_rows');
  const currentFxBatch=JSON.parse(await fs.readFile(paths['FX_RECEIPT.json'],'utf8'));
  historicalGeorgiaFxRequest(currentFxBatch);return {manifest,offers,currentFxBatch};
}

/** A reviewed native marker prepares an immutable derivative. It cannot write
 * state, publish, invoke the host, fetch another listing, recalculate prices,
 * edit knowledge/manual records, or delete anything. A separate saved install
 * operation owns publication after this complete result has been reviewed. */
export async function runGeorgiaPresentationPreparation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
  createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,
  readParent=readGeorgiaPresentationParent,capture=captureGeorgiaPresentationSources,
  build=buildGeorgiaPresentationGeneration,captureHistorical=captureGeorgiaHistoricalComparison,
  buildComparison=buildGeorgiaPriceComparisonGeneration,save=savePrivateParserGeneration,request=globalThis.fetch,
  onProgress=async()=>{}}={}){
  const invocation=verifyGeorgiaPresentationInvocation({root,environment}),plan=await readGeorgiaPresentationPlan(root);
  const priceOnly=invocation.operation===GEORGIA_PRICE_COMPARISON_OPERATION;
  const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const scope=parserMarketScope('georgia'),generationRoot=scope.generationRoot(owner),parentRoot=scope.generationRoot(plan.parent.owner);
  const report={version:1,kind:'georgia-native-private-presentation-v1',market:'georgia',invocation,owner,
    parent:plan.parent,presentationScope:priceOnly?'price_comparison_only':'galleries_and_price_comparison',
    passed:false,completed:false,status:'starting',phase:'owner_controls',
    sourceRequests:0,historicalFxRequests:0,pricingCalculations:0,storageReadCalls:0,storageWriteCalls:0,
    privacyChecks:0,marketStateWrites:0,hostRequests:0,deletions:0,published:false,activated:false,runtimeChanged:false};
  let ownerFailure;
  try{
    need(path.isAbsolute(environment.RUNNER_TEMP)&&await fs.realpath(environment.RUNNER_TEMP)===environment.RUNNER_TEMP,'workspace');
    const original=createStorage({market:'georgia',environment});
    report.privacyChecks++;need((await original.assertPrivateBucket())?.verified===true,'private_bucket');
    let enabled;
    if(assertEnabled)enabled=()=>assertEnabled('autopapa_georgia_open');
    else{
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      enabled=async()=>collectionEnabled(validateCollectionControls(await original.readControls()),'autopapa_georgia_open');
    }
    const state=model.createState({storage:{read:async key=>{
      need(key===model.keys.accepted,'state_read_scope');report.storageReadCalls++;return original.read(key);
    },write:async()=>{throw Error('georgia_presentation_native_state_write_forbidden');}},now:clock});
    const guard=async()=>{
      if(ownerFailure)throw ownerFailure;
      try{
        need(await enabled()!==false,'owner_disabled');const accepted=await state.read('accepted');
        need(accepted.found&&model.digest(accepted.value.current)===model.digest(plan.parent),'accepted_changed');
      }catch(error){ownerFailure=error;throw error;}
    };
    await guard();
    const storage={market:'georgia',root:scope.root,
      assertPrivateBucket:async()=>{report.privacyChecks++;return original.assertPrivateBucket();},
      read:async key=>{scope.key(key);need(key.startsWith(parentRoot+'/')||key.startsWith(generationRoot+'/'),'storage_read_scope');
        report.storageReadCalls++;return original.read(key);},
      write:async(key,bytes,condition)=>{scope.immutable(key);
        need(key.startsWith(generationRoot+'/')&&condition?.ifNoneMatch==='*'&&Object.keys(condition).length===1,'storage_write_scope');
        await guard();report.storageWriteCalls++;return original.write(key,bytes,condition);}};
    const directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-presentation-'));
    const progress=async value=>{
      if(typeof value?.phase==='string'&&/^[a-z_]+$/.test(value.phase))report.phase=value.phase;
      const counts=Object.fromEntries(Object.entries(value??{}).filter(([key,value])=>
        ['requests','completed','http200','unavailable','total','processed','verifiedGalleries','retainedGalleries'].includes(key)&&Number.isSafeInteger(value)));
      await onProgress({phase:report.phase,...counts,sourceRequests:report.sourceRequests,historicalFxRequests:report.historicalFxRequests});
    };
    report.phase='restore_parent';
    const restored=await restore({market:'georgia',storage:createPrivateParserGenerationStorage({market:'georgia',owner:plan.parent.owner,storage}),
      owner:plan.parent.owner,expectedReceiptSha256:plan.parent.receiptSha256,outputDirectory:path.join(directory,'parent'),
      names:PARENT_FILES,onProgress:progress});
    await guard();const parent=await readParent({paths:restored.paths,reference:plan.parent,receipt:restored.receipt});
    const urls=new Set(parent.offers.filter(row=>row.sourceId==='autopapa_georgia_open').map(row=>checkedGeorgiaGalleryTarget(row).sourceUrl));
    const requestCounts=new Map(),fx=historicalGeorgiaFxRequest(parent.currentFxBatch);
    const scopedRequest=async(url,options)=>{
      const headers=new Headers(options?.headers);
      need(typeof url==='string'&&options?.method==='GET'&&options.redirect==='error'&&options.credentials==='omit'
        &&options.body===undefined&&!headers.has('authorization')&&!headers.has('cookie')&&!headers.has('proxy-authorization'),'request_scope');
      await guard();
      if(url===fx.requestUrl){need(report.historicalFxRequests===0,'fx_request_count');report.historicalFxRequests++;}
      else{
        need(!priceOnly&&urls.has(url),'source_request_scope');const count=(requestCounts.get(url)??0)+1;
        need(count<=5,'source_request_count');requestCounts.set(url,count);report.sourceRequests++;
      }
      return request(url,options);
    };
    report.phase=priceOnly?'capture_historical_comparison':'capture_presentation';
    const captureArgs={currentFxBatch:parent.currentFxBatch,directory,assertAuthority:guard,request:scopedRequest,now:clock};
    const captured=priceOnly?await captureHistorical(captureArgs):await capture({...captureArgs,offers:parent.offers,
      storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage}),onProgress:progress});
    need((priceOnly?captured.sourceRequests===0&&report.sourceRequests===0:captured.census===urls.size)
      &&captured.sourceRequests===report.sourceRequests&&captured.historicalFxRequests===1&&report.historicalFxRequests===1,'capture_result');
    report.phase='build_derivative';
    const buildArgs={parentDirectory:path.join(directory,'parent'),parentReceipt:restored.receipt,
      expectedParentReference:plan.parent,generationId:'gen_georgia_'+owner.runId+'_'+owner.attempt,outputDirectory:path.join(directory,'generation'),
      historicalFx:captured.historicalFx,assertAuthority:guard,onProgress:progress};
    const generation=priceOnly?await buildComparison(buildArgs):await build({...buildArgs,
      galleryRecords:verifiedGeorgiaGalleryRecords(captured.gallerySourceFile),gallerySourceFile:captured.gallerySourceFile,
    });
    const manifest=generation.manifest;
    need(manifest.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt&&manifest.rows===parent.manifest.rows
      &&manifest.sourceRows===parent.manifest.sourceRows&&manifest.sourceObservedAt===plan.parent.sourceObservedAt
      &&manifest.pricingAsOf===plan.parent.pricingAsOf&&manifest.presentationEnrichment?.parent?.generationId===plan.parent.generationId
      &&manifest.presentationEnrichment?.parent?.manifestSha256===plan.parent.manifestSha256,'derivative_result');
    if(priceOnly)need(manifest.presentationEnrichment?.scope==='price_comparison_only'
      &&manifest.presentationEnrichment.gallerySource===undefined&&generation.files['GALLERY_SOURCE.ndjson']===undefined,'comparison_scope');
    report.phase='save_derivative';
    const saved=await save({market:'georgia',owner,storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage}),
      files:generation.files,binding:{market:'georgia',generationId:manifest.generationId,runtimeSha:plan.parent.runtimeSha,
        sourceDescriptorSha256:restored.receipt.binding.sourceDescriptorSha256,generationManifestSha256:generation.manifestSha256},
      assertAuthority:guard,onProgress:progress});
    need(saved.receipt?.published===false&&saved.receipt.liveCatalogWrites===0&&saved.receipt.deletions===0
      &&same(saved.receipt.owner,owner)&&hash(JSON.stringify(saved.receipt))===saved.receiptSha256,'private_result');
    await guard();need(same(invocation,verifyGeorgiaPresentationInvocation({root,environment})),'source_changed');
    need(same(plan,await readGeorgiaPresentationPlan(root)),'plan_changed');
    const reference={...plan.parent,generationId:manifest.generationId,manifestSha256:generation.manifestSha256,
      receiptSha256:saved.receiptSha256,owner};model.validateReference(reference);
    Object.assign(report,{passed:true,completed:true,status:'prepared',phase:'complete',reference,
      sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,
      presentation:manifest.presentationEnrichment,privateFiles:saved.receipt.files.length,
      privateParts:saved.receipt.files.reduce((sum,file)=>sum+file.parts.length,0),privateRawBytes:saved.receipt.totalBytes,privateStoredBytes:saved.receipt.storedBytes});
  }catch(error){report.status='failed';report.errorCode=safe(error);}
  report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--prepare'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify'){
    const invocation=verifyGeorgiaPresentationInvocation(),plan=await readGeorgiaPresentationPlan();
    process.stdout.write(JSON.stringify({verified:true,invocation,parent:plan.parent})+'\n');
  }else{
    const report=await runGeorgiaPresentationPreparation({onProgress:value=>process.stdout.write(JSON.stringify(value)+'\n')});
    const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
    await fs.writeFile(GEORGIA_PRESENTATION_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GEORGIA_PRESENTATION_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_PRESENTATION_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
  }
}
