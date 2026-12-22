import {createHash} from 'node:crypto';
import {openAutoPapaProviderSource} from './georgia-autopapa-provider-source.mjs';
import {openGeorgiaProviderPreservingPreparationSource} from './georgia-provider-preserving-source.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {georgiaStableOfferId} from './georgia-normalized-source.mjs';
import {extractGeorgiaSavedFields} from './georgia-saved-field-values.mjs';
export {extractGeorgiaSavedFields,GEORGIA_FIELD_CONTEXT_SHA256,GEORGIA_BODY_CONTEXT_SHA256} from './georgia-saved-field-values.mjs';

const AUTO='autopapa_georgia_open',SHA=/^[a-f0-9]{64}$/;
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('georgia_saved_fields_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const v of Object.values(value))freeze(v);}return value;};
const FIELDS=['mileageKm','bodyType','transmission','drive','powerHp'],STATUSES=['exact','missing','ambiguous','conflict'];
const capabilities=new WeakMap();

/** A JSON clone, forged record or abandoned replay has no field authority. */
export function isVerifiedGeorgiaSavedFieldRecord(record){
  const proof=object(record)?capabilities.get(record):null;
  return Boolean(proof&&proof.batch.valid&&digest(record)===proof.sha256);
}
/** The unchanged preserving opener verifies its whole aggregate, baseline,
 * provider inventory and canonical last-observation selection first. Capture
 * its real provider continuation internally, then exhaust its hash-verified
 * second replay. Caller-supplied parsers/openers cannot mint field records. */
export async function openVerifiedGeorgiaSavedFields({source,storage,openProviderStorage,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const pinned=freeze(georgiaProviderPreservingDescriptor(source)),ref=pinned.providerReferences[0];
  need(typeof openProviderStorage==='function'&&typeof assertAuthority==='function'&&typeof onProgress==='function','capability');
  const guard=async()=>need(await assertAuthority()!==false,'authority');await guard();let saved=null;
  const prepared=await openGeorgiaProviderPreservingPreparationSource({identity:pinned.sourceIdentity,storage,expectedCollectionSha256:pinned.collection.sha256,
    openProviderStorage:async reference=>{need(same(reference,ref),'provider_reference');return openProviderStorage(reference);},
    openProvider:async args=>{need(saved===null,'provider_once');saved=await openAutoPapaProviderSource(args);return saved;}});
  need(same(prepared.source,pinned)&&saved?.sourceCount===pinned.providers[0].sourceCount&&Array.isArray(saved.canonicalSourceIds),'source_binding');
  await guard();const expected=new Set(saved.canonicalSourceIds),seen=new Set(),batch={valid:true},sum=createHash('sha256');let completion=null,consumed=false;
  const counts=Object.fromEntries(FIELDS.map(field=>[field,Object.fromEntries(STATUSES.map(status=>[status,0]))]));
  async function* records(){need(!consumed,'consumed');consumed=true;let done=false;
    try{for await(const page of saved.pages){
      need(page.sourceId===AUTO&&iso(page.receivedAt)&&SHA.test(page.receiptSha256??'')&&SHA.test(page.rawPin?.sha256??''),'page_binding');
      for(const raw of page.items){need(expected.has(raw.sourceOfferId)&&!seen.has(raw.sourceOfferId),'canonical_identity');seen.add(raw.sourceOfferId);
        const fields=extractGeorgiaSavedFields(raw),record=freeze({version:1,kind:'georgia-verified-saved-field-record-v1',sourceId:AUTO,
          sourceOfferId:raw.sourceOfferId,id:georgiaStableOfferId(AUTO,raw.sourceOfferId),sourceUrl:raw.detailUrl,observedAt:page.receivedAt,
          provenance:{providerCollectionSha256:ref.collectionSha256,sequence:page.pageNumber,sourcePageNumber:page.sourcePageNumber,
            receiptSha256:page.receiptSha256,rawSha256:page.rawPin.sha256,rawRowSha256:digest(raw),rawCardSha256:raw.rawCard.sha256},fields});
        capabilities.set(record,{sha256:digest(record),batch});sum.update(JSON.stringify(record)+'\n');
        for(const field of FIELDS)counts[field][fields[field].status]++;
        if(seen.size%250===0){await guard();await onProgress({phase:'saved_fields_replay',rows:seen.size,expectedRows:expected.size});}yield record;
      }
    }
    need(seen.size===expected.size,'reconciliation');await guard();
    completion=freeze({version:1,kind:'georgia-saved-fields-completion-v1',replayComplete:true,sourceRows:pinned.sourceCount,rows:seen.size,
      retainedRows:pinned.retainedBaseline.rowCount,sourceCollectionSha256:pinned.collection.sha256,providerCollectionSha256:ref.collectionSha256,
      recordsSha256:sum.digest('hex'),fields:counts,publicationAuthority:false});done=true;
    }finally{if(!done)batch.valid=false;await saved.pages.return?.();}
  }
  return Object.freeze({records:records(),getCompletion(){need(completion!==null&&batch.valid,'not_exhausted');return completion;}});
}
