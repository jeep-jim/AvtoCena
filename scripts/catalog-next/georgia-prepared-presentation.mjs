import {excludeGeorgiaGalleryFailures} from './georgia-generation.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parserGenerationRoot} from './parser-market-private-storage.mjs';
import {historicalGeorgiaFxRequest} from './georgia-presentation-fx.mjs';
import {isVerifiedGeorgiaGallerySelection,verifiedGeorgiaGalleryRecords,GEORGIA_GALLERY_CONCURRENCY,captureGeorgiaPresentationSources,checkedGeorgiaGalleryTarget,georgiaSavedGalleryAccessRefusal,georgiaGalleryCaptureFailure}
  from './georgia-presentation-capture.mjs';
import {verifyGeorgiaPreparedPresentationInput,buildGeorgiaPreparedPresentationGeneration,buildGeorgiaPreparedPriceComparisonGeneration}
  from './georgia-presentation-generation.mjs';
import {planGeorgiaGalleryReuse,prioritizeGeorgiaCovers,retainAcceptedGeorgiaGalleries,checkedGeorgiaRefreshGalleryRecords} from './georgia-retained-gallery.mjs';

const need=(value,code)=>{if(!value)throw Error('georgia_prepared_presentation_'+code);};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};

/** Complete a freshly calculated local generation before its first private
 * save. There is one current pricing context and no second pricing worker.
 * Only the exact saved source identities and one older official publication
 * authorize requests; raw galleries are privately retained before parsing.
 * A durably recorded gallery access refusal may still complete the independent
 * historical comparison, retaining every existing image and the refusal raw
 * file. Other failures leave the accepted catalog and cadence untouched. */
export async function completeGeorgiaPreparedPresentation({prepared,pricingContextArchive,owner,storage,previousGeneration,
  assertAuthority,request,openRegGalleries,now=()=>new Date().toISOString(),onProgress=async()=>{},
  capture=captureGeorgiaPresentationSources,build=buildGeorgiaPreparedPresentationGeneration,
  buildComparison=buildGeorgiaPreparedPriceComparisonGeneration}={}){
  need(prepared&&typeof assertAuthority==='function'&&typeof request==='function'&&typeof capture==='function'
    &&typeof build==='function'&&typeof buildComparison==='function'&&typeof now==='function'&&typeof onProgress==='function','capabilities');
  need(storage?.root===parserGenerationRoot('georgia',owner)&&typeof storage.assertPrivateBucket==='function'
    &&typeof storage.getBinary==='function'&&typeof storage.putBinary==='function','storage_scope');
  const generationId='gen_georgia_'+owner.runId+'_'+owner.attempt,directory=prepared.paths?.directory;
  need(path.isAbsolute(directory??'')&&path.normalize(directory)===directory
    &&path.isAbsolute(pricingContextArchive??'')&&path.dirname(pricingContextArchive)===directory
    &&path.basename(pricingContextArchive)==='PRICING_CONTEXT.tar.gz','workspace');
  const check=async()=>need(await assertAuthority()!==false,'authority');
  await check();need(await fs.realpath(directory)===directory,'workspace');
  const input={preparedGeneration:prepared.generation,pricingContextArchive,context:prepared.context,
    source:prepared.source,generationId,assertAuthority:check};
  // This is the actual builder's in-process authority, not a fabricated
  // private complete.json receipt or a caller-supplied "prepared" boolean.
  const inputPin=freeze(await verifyGeorgiaPreparedPresentationInput(input));
  const verifyUnchanged=async()=>need(same(await verifyGeorgiaPreparedPresentationInput(input),inputPin),'prepared_input_changed');
  const original=freeze(structuredClone(prepared.generation.manifest));
  const snapshot=freeze(structuredClone(prepared.normalizedSnapshot)),fxBatch=freeze(structuredClone(prepared.fxBatch));
  need(snapshot?.sourceCount===original.sourceRows&&Array.isArray(snapshot.items)&&snapshot.items.length===original.sourceRows
    &&digest(snapshot)===original.sourceSnapshotSha256
    &&digest(snapshot)===prepared.context.receipt.sourceSnapshotSha256,'source_snapshot');
  need(same(fxBatch,prepared.context.receipt.fxBatch)&&fxBatch.receiptSha256===original.pricingReceiptSha256,'current_fx');
  if(original.sourceRows===0){
    need(original.rows===0&&prepared.source.sourceCount===0,'empty_source');
    await check();await verifyUnchanged();
    const files=Object.fromEntries(Object.values(original.files).map(pin=>[pin.name,path.join(prepared.paths.generation,pin.name)]));
    files['GENERATION.json']=prepared.generation.manifestPath;files['PRICING_CONTEXT.tar.gz']=pricingContextArchive;
    // Only the already verified, truly empty complete input takes this branch.
    // An unavailable gallery or a nonempty MyAuto-only input is not empty.
    return {generation:prepared.generation,files,presentationPrepared:false,presentationStatus:'not_applicable_empty_source',
      galleryRequests:0,historicalFxRequests:0};
  }
  const targets=snapshot.items.filter(row=>row.sourceId==='autopapa_georgia_open').map(checkedGeorgiaGalleryTarget);
  const urls=new Set(targets.map(row=>row.sourceUrl)),ids=new Set(targets.map(row=>row.offerId));
  need(urls.size===targets.length&&ids.size===targets.length,'gallery_census');
  const historical=historicalGeorgiaFxRequest(fxBatch),counts={galleryRequests:0,historicalFxRequests:0},attempts=new Map();
  let pool;
  const scopedRequest=async(url,options)=>{
    const headers=new Headers(options?.headers);
    need(typeof url==='string'&&options?.method==='GET'&&options.redirect==='error'&&options.credentials==='omit'
      &&options.body===undefined&&!['authorization','cookie','proxy-authorization'].some(key=>headers.has(key)),'request_scope');
    need(url===historical.requestUrl||urls.has(url),'request_target');
    await check();
    if(url===historical.requestUrl){need(counts.historicalFxRequests===0,'historical_request_count');counts.historicalFxRequests++;}
    else{const count=(attempts.get(url)??0)+1;need(count<=5,'gallery_request_count');attempts.set(url,count);counts.galleryRequests++;}
    if(url!==historical.requestUrl&&openRegGalleries){
      need(pool&&typeof pool.request==='function','gallery_pool');
      return pool.request(url,options);
    }
    return request(url,options);
  };
  const captureDirectory=path.join(directory,'presentation-source'),outputDirectory=path.join(directory,'presentation-generation');
  await check();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
  await fs.mkdir(captureDirectory,{mode:0o700});
  try{
    const plan=previousGeneration?.reuseVerifiedGalleries===true&&previousGeneration.excludeUnverifiedGalleries===true&&targets.length>1
      ?await planGeorgiaGalleryReuse({previous:previousGeneration,snapshot,owner,
        directory:path.join(directory,'verified-reuse'),assertAuthority:check}):null;
    const offers=plan?plan.offers:previousGeneration?.prioritizeChangedCovers===true&&targets.length>GEORGIA_GALLERY_CONCURRENCY
      ?await prioritizeGeorgiaCovers({previous:previousGeneration,snapshot,owner,
        directory:path.join(directory,'cover-priority'),assertAuthority:check}):snapshot.items;
    let captured,refusal=null;
    if(openRegGalleries)pool=await openRegGalleries(offers.filter(row=>row.sourceId==='autopapa_georgia_open').map(checkedGeorgiaGalleryTarget));
    try{captured=await capture({offers,reuseIds:plan?.reuseIds,excludeUnverifiedGalleries:previousGeneration?.excludeUnverifiedGalleries===true,currentFxBatch:fxBatch,directory:captureDirectory,storage,
      assertAuthority:check,request:scopedRequest,now,onProgress});}
    catch(error){
      // Report the journal outcome before retention can replace the error with
      // a changed-cover guard. Never log the journal, response or target.
      const stopped=georgiaGalleryCaptureFailure(error);
      if(stopped){
        const {attemptedRows,refusedRows,unattemptedRows,challengeRows,httpStatuses}=stopped;
        await onProgress({phase:'georgia_gallery_stopped',attemptedRows,refusedRows,unattemptedRows,challengeRows,
          http401:httpStatuses[401]??0,http403:httpStatuses[403]??0,http429:httpStatuses[429]??0});
      }
      refusal=georgiaSavedGalleryAccessRefusal(error);if(!refusal)throw error;
      captured=refusal;
    }finally{
      if(pool){
        const closed=await pool.close();
        need(closed?.workersSettled===true&&closed.transportCloseVerified===true,'gallery_pool_close');
      }
    }
    const selective=isVerifiedGeorgiaGallerySelection(captured);
    if(selective){
      need(plan&&captured.unattemptedRows===plan.reuseIds.size&&targets.every(t=>attempts.has(t.sourceUrl)!==plan.reuseIds.has(t.offerId)),'selection');
      refusal=captured;
    }
    need(captured?.census===targets.length&&captured.sourceRequests===counts.galleryRequests
      &&captured.historicalFxRequests===1&&counts.historicalFxRequests===1,'capture_result');
    if(refusal)need(refusal.attemptedRows===attempts.size&&(selective?refusal.refusedRows===0:refusal.refusedRows>0)
      &&refusal.unattemptedRows===targets.length-attempts.size&&counts.galleryRequests>=attempts.size,'refusal_result');
    else need(attempts.size===targets.length&&counts.galleryRequests>=targets.length,'capture_result');
    await check();await verifyUnchanged();
    const retained=refusal?await retainAcceptedGeorgiaGalleries({previous:previousGeneration,refusal,owner,snapshot,
      directory:path.join(directory,'retained-galleries'),assertAuthority:check}):null;
    const filter=previousGeneration?.excludeUnverifiedGalleries===true;
    const selected={...input};
    if(filter){
      const missing=new Set(ids);
      if(refusal){
        for(const record of retained?.records??[])need(missing.delete(record.offerId),'gallery_identity');
      }else{
        for await(const record of verifiedGeorgiaGalleryRecords(captured.gallerySourceFile)){
          if(record.gallery)need(missing.delete(record.offerId),'gallery_identity');
        }
      }
      if(missing.size){
        selected.preparedGeneration=await excludeGeorgiaGalleryFailures(prepared.generation,missing,
          path.join(directory,'gallery-admission'),check);
        await verifyUnchanged();
        await onProgress({phase:'georgia_gallery_admission',sourceRows:original.sourceRows,
          admittedRows:selected.preparedGeneration.manifest.rows,excludedRows:original.rows-selected.preparedGeneration.manifest.rows});
      }
    }
    const admitted=selected.preparedGeneration.manifest;
    const generation=refusal?await buildComparison({...selected,outputDirectory,historicalFx:captured.historicalFx,
      galleryAccessRefusal:refusal,...(retained?{retainedGalleries:retained}:{}),onProgress}):await build({...selected,outputDirectory,
      galleryRecords:filter?verifiedGeorgiaGalleryRecords(captured.gallerySourceFile):checkedGeorgiaRefreshGalleryRecords({previous:previousGeneration,owner,snapshot,
        directory:path.join(directory,'previous-gallery-check'),assertAuthority:check,gallerySourceFile:captured.gallerySourceFile}),
      gallerySourceFile:captured.gallerySourceFile,
      historicalFx:captured.historicalFx,onProgress});
    const manifest=generation?.manifest,enrichment=manifest?.presentationEnrichment;
    need(manifest?.generationId===generationId&&manifest.prepared===true&&manifest.published===false&&manifest.activationAuthorized===false
      &&['sourceRows','rows','sourceObservedAt','pricingAsOf','pricingRuntimeSha','contextReceiptSha256','pricingReceiptSha256',
        'sourceSnapshotSha256','filterSemanticsSha256'].every(key=>manifest[key]===admitted[key])
      &&same(manifest.source,original.source)&&same(manifest.cityKeys,original.cityKeys)
      &&same(manifest.reconciliation,admitted.reconciliation)
      &&manifest.queryIndex?.frozenPricesSha256===admitted.queryIndex.frozenPricesSha256,'generation_result');
    need(enrichment?.version===1&&enrichment.kind==='georgia-prepared-presentation-completion-v1'
      &&same(enrichment.preparedInput,{generationId,manifestSha256:selected.preparedGeneration.manifestSha256,
        contextReceiptSha256:prepared.context.receiptSha256})
      &&enrichment.parent===undefined&&enrichment.monetaryFieldsPreserved===true&&enrichment.cityLedgersPreserved===true
      &&enrichment.sourceAndPricingDatesPreserved===true,'completion_proof');
    if(refusal)need(enrichment.scope===(retained?'price_comparison_with_retained_galleries':'price_comparison_only')&&enrichment.gallery?.status===(selective?'selective_refresh':'access_refused')
      &&enrichment.gallery.eligibleRows===targets.length&&enrichment.gallery.attemptedRows===refusal.attemptedRows
      &&enrichment.gallery.unattemptedRows===refusal.unattemptedRows&&enrichment.gallery.completeRows===0
      &&enrichment.gallery.galleryComplete===false&&generation.files['GALLERY_SOURCE.ndjson'],'gallery_refusal_result');
    else need(enrichment.gallery?.eligibleRows===targets.length&&enrichment.gallery.attemptedRows===targets.length
      &&natural(enrichment.gallery.completeRows)&&enrichment.gallery.completeRows<=targets.length,'gallery_result');
    await check();await verifyUnchanged();
    return {generation,files:generation.files,presentationPrepared:true,...counts,
      ...(refusal?{presentationStatus:selective?'selective_refresh':retained?'price_comparison_with_retained_galleries_after_refusal':'price_comparison_only_gallery_access_refused'}:{})};
  }catch(error){
    // Native entry counters independently record every dispatched request,
    // including failures. These aggregates are useful to direct callers too.
    if(error&&typeof error==='object')error.presentationReport={...counts};
    throw error;
  }
}
