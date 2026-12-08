import {createHash} from 'node:crypto';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserGenerationRoot} from './parser-market-private-storage.mjs';
import {checkedGeorgiaGalleryTarget} from './georgia-presentation-capture.mjs';

export const GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY='photo-only-best-effort-http-v1';
export const GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS=64;
const PART=8*1024**2,SHA=/^[a-f0-9]{64}$/,model=parserMarketStateModel('georgia');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const natural=value=>Number.isSafeInteger(value)&&value>=0,same=(a,b)=>model.digest(a)===model.digest(b);
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_capture_prefix_'+code);};
const continuationFields=['originCapture','currentSourceRequests','inheritedSourceRequests','totalSourceRequests','remainingTargetBindingsSha256','outcomePolicy'];
const zeroCounters=['historicalFxRequests','officialFxRequests','liveCatalogWrites','pricingCalculations','generationWrites',
  'marketStateWrites','hostCatalogRequests','otherMarketWrites','encyclopediaWrites','deletions'];

export function normalizeGeorgiaGalleryCaptureTargets(targets){
  need(Array.isArray(targets)&&targets.length>1,'targets');const seen=new Set();
  return targets.map(target=>{
    need(exact(target,['sourceOfferId','offerId','sourceUrl'])&&!seen.has(target.offerId),'target');seen.add(target.offerId);
    return checkedGeorgiaGalleryTarget({sourceId:'autopapa_georgia_open',sourceOfferId:target.sourceOfferId,
      id:target.offerId,sourceUrl:target.sourceUrl});
  });
}

/** Validate a bounded linear lineage using embedded immutable receipts.
 * A stopped run with zero new requests may retain the exact same prefix.
 * targets supplies the stronger exact ordered census used by capture and the
 * generation verifier. A private raw restorer can validate the same structure
 * from its pinned targetRows/targetBindingsSha256 before reading any chunks.
 * Every returned prefix checkpoint must also match the continued raw stream. */
export function checkedGeorgiaGalleryCaptureOrigin(origin,{parent,targets,targetRows=targets?.length,
  sourceRows=targetRows,targetBindingsSha256}={}){
  model.validateReference(parent);
  const ordered=targets?normalizeGeorgiaGalleryCaptureTargets(targets):null,
    census=ordered?.length??targetRows,targetSha=ordered?digest(ordered):targetBindingsSha256;
  need(natural(census)&&census>1&&natural(sourceRows)&&sourceRows>=census&&SHA.test(targetSha??''),'targets');
  const chain=[],seenObjects=new Set(),owners=new Set();let current=origin;
  while(current!==undefined){
    need(exact(current,['version','kind','receipt','receiptSha256','prefixRawBytes','prefixRawSha256','prefixRecords'])
      &&current.version===1&&current.kind==='georgia-gallery-capture-origin-v1'&&SHA.test(current.receiptSha256??'')
      &&SHA.test(current.prefixRawSha256??'')&&natural(current.prefixRawBytes)&&current.prefixRawBytes>0
      &&natural(current.prefixRecords)&&current.prefixRecords>0&&current.prefixRecords<census
      &&!seenObjects.has(current),'origin');seenObjects.add(current);
    const receipt=current.receipt,serialized=JSON.stringify(receipt);
    need(object(receipt)&&typeof serialized==='string'&&Buffer.byteLength(serialized)<=PART
      &&createHash('sha256').update(serialized).digest('hex')===current.receiptSha256&&receipt.version===1
      &&receipt.kind==='georgia-private-gallery-capture-v1'&&receipt.market==='georgia'
      &&receipt.scope==='saved_autopapa_full_census_photos_only'&&receipt.sourceTransport==='pinned_reg_host'
      &&same(receipt.parent,parent)&&receipt.owner?.runId!==parent.owner?.runId
      &&receipt.parentRows===sourceRows&&receipt.census===census&&receipt.nonTargetRows===sourceRows-census
      &&receipt.completed===false&&receipt.captureComplete===false&&receipt.fullCensus===false&&receipt.galleryCoverageComplete===false
      &&typeof receipt.transportCloseVerified==='boolean'
      &&(receipt.transportCloseVerified?!Object.hasOwn(receipt,'transportCloseErrorCode'):
        /^georgia_gallery_capture_(?:ssh|host)_[a-z_]+$/.test(receipt.transportCloseErrorCode??''))
      &&receipt.published===false&&receipt.publicationAuthority===false&&zeroCounters.every(key=>receipt[key]===0)
      &&natural(receipt.sourceRequests)&&receipt.hostSessions===4&&receipt.hostSourceRequests===receipt.sourceRequests
      &&receipt.coverage?.attemptedRows===current.prefixRecords&&receipt.coverage.unattemptedRows===census-current.prefixRecords
      &&receipt.targetBindingsSha256===targetSha&&Array.isArray(receipt.priorityOfferIds)
      &&new Set(receipt.priorityOfferIds).size===receipt.priorityOfferIds.length
      &&(!ordered||receipt.priorityOfferIds.every((id,index)=>ordered[index]?.offerId===id))
      &&Array.isArray(receipt.files)&&receipt.files.length===1,'origin_receipt');
    const root=parserGenerationRoot('georgia',receipt.owner),file=receipt.files[0];
    need(!owners.has(root),'origin_owner');owners.add(root);
    need(exact(file,['name','bytes','sha256','parts'])&&file.name==='GALLERY_SOURCE.ndjson'
      &&file.bytes===current.prefixRawBytes&&file.sha256===current.prefixRawSha256
      &&Array.isArray(file.parts)&&file.parts.length===Math.ceil(file.bytes/PART),'origin_file');
    for(const [index,part]of file.parts.entries())need(exact(part,['key','bytes','sha256','encoding','rawBytes','rawSha256'])
      &&natural(part.bytes)&&part.bytes>0&&part.bytes<=PART&&SHA.test(part.sha256??'')&&SHA.test(part.rawSha256??'')
      &&['gzip','identity'].includes(part.encoding)&&part.rawBytes===Math.min(PART,file.bytes-index*PART)
      &&part.key===root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+part.sha256,'origin_part');
    chain.push(current);need(chain.length<=GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS,'origin_depth');
    current=receipt.originCapture;
  }
  const prefixChecks=[];let earlier=null;
  for(const value of chain.reverse()){
    const receipt=value.receipt;let total=receipt.sourceRequests;
    if(earlier){
      const fresh=value.prefixRecords-earlier.records;
      need(continuationFields.every(key=>Object.hasOwn(receipt,key))&&receipt.outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
        &&fresh>=0&&(fresh>0?value.prefixRawBytes>earlier.bytes:
          value.prefixRawBytes===earlier.bytes&&value.prefixRawSha256===earlier.sha256)
        &&receipt.sourceRequests>=fresh&&receipt.sourceRequests<=5*fresh
        &&receipt.currentSourceRequests===receipt.sourceRequests
        &&receipt.inheritedSourceRequests===earlier.sourceRequests&&natural(receipt.totalSourceRequests)
        &&receipt.totalSourceRequests===receipt.sourceRequests+receipt.inheritedSourceRequests
        &&SHA.test(receipt.remainingTargetBindingsSha256??'')
        &&(!ordered||receipt.remainingTargetBindingsSha256===digest(ordered.slice(earlier.records))),'origin_accounting');
      total=receipt.totalSourceRequests;
    }else need(continuationFields.every(key=>!Object.hasOwn(receipt,key))
      &&receipt.sourceRequests>=value.prefixRecords&&receipt.sourceRequests<=5*value.prefixRecords,'origin_accounting');
    earlier={records:value.prefixRecords,bytes:value.prefixRawBytes,sha256:value.prefixRawSha256,sourceRequests:total};
    if(prefixChecks.at(-1)?.records!==earlier.records)prefixChecks.push(earlier);
  }
  need(earlier,'origin');
  return {prefixRecords:earlier.records,inheritedSourceRequests:earlier.sourceRequests,prefixRawBytes:earlier.bytes,
    prefixRawSha256:earlier.sha256,prefixChecks,ownerRoots:[...owners],
    remainingTargetBindingsSha256:ordered?digest(ordered.slice(earlier.records)):null};
}
