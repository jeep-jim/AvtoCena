import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {validateKoreaCompleteSourceReference} from './korea-source-reuse.mjs';
import {validateKoreaSourceIdentity,validateKoreaSourceRecord,koreaSourceBytes} from './korea-contract.mjs';

const need=(value,code)=>{if(!value)throw Error('korea_price_audit_'+code);};
export const koreaPriceAuditHash=bytes=>createHash('sha256').update(bytes).digest('hex');
const hashObject=value=>koreaPriceAuditHash(JSON.stringify(value));
export const KOREA_PRICE_AUDIT_MARKER='.github/market-runs/catalog-next-korea-source-price-audit.json';
export const KOREA_PRICE_AUDIT_OPERATION='audit-korea-source4-price-units';
export const KOREA_PRICE_AUDIT_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-korea-source-price-audit.yml@refs/heads/main';

/** This one-off reader cannot follow a later bootstrap plan to another feed. */
export function validateKoreaPriceAuditReference(value){
  const reference=validateKoreaCompleteSourceReference(value),identity=reference.identity;
  need(identity.runId==='47272826473'&&identity.attempt==='1'
    &&identity.producerSha==='889dc15f294f1cfa438892f1a012339bd9a7f4d5'
    &&reference.archiveReceiptSha256==='7de2d568ae777f4300b007eb49203ff786fb1a239303e69ab4ea980a84792d01'
    &&reference.pages===6044&&reference.count===120880,'source4_pin');
  return reference;
}

/** Count original saved rows. Missing and non-finite present prices are separate
 * categories. The threshold is exactly 0 < Number(data.price) < 100000; it does
 * not assert a reason for seller-only pricing or perform publication admission. */
export async function auditKoreaSavedSourcePrices({source,reference,assertAuthority,deadlineAt,
  clock=Date.now,onProgress=async()=>{}}={}){
  reference=validateKoreaCompleteSourceReference(reference);
  const identity=validateKoreaSourceIdentity(source?.identity),complete=validateKoreaSourceRecord(source?.complete,identity,'complete');
  need(isDeepStrictEqual(identity,reference.identity)&&complete.pages===reference.pages&&complete.count===reference.count
    &&source.receiptSha256===koreaPriceAuditHash(koreaSourceBytes(complete))
    &&source.sourceObservedAt===complete.completedAt&&typeof source.rows==='function'
    &&typeof source.assertComplete==='function','source_binding');
  need(typeof assertAuthority==='function'&&typeof clock==='function'&&typeof onProgress==='function'
    &&Number.isSafeInteger(deadlineAt),'capabilities');
  const budget=()=>need(clock()<deadlineAt,'deadline');
  const authority=async()=>{budget();need(await assertAuthority()===true,'authority');budget();};
  await authority();await source.assertComplete();
  const seen=new Map(),affectedIds=new Set();
  const counts={sourceRows:0,uniqueIds:0,duplicateRows:0,identicalDuplicateRows:0,duplicateRowsDifferentFromFirst:0,
    currency:{krwRows:0,missingRows:0,otherRows:0},
    price:{missingRows:0,nonFinitePresentRows:0,zeroRows:0,negativeRows:0,positiveRows:0,
      nonNumberOrStringPresentRows:0,minFinite:null,maxFinite:null,minPositive:null,maxPositive:null},
    belowLegacyThreshold:{rows:0,uniqueIds:0,krwRows:0,missingCurrencyRows:0,otherCurrencyRows:0,min:null,max:null}};
  const range=(target,minimum,maximum,value)=>{
    target[minimum]=target[minimum]===null?value:Math.min(target[minimum],value);
    target[maximum]=target[maximum]===null?value:Math.max(target[maximum],value);
  };
  for await(const row of source.rows()){
    budget();const id=String(row?.inner_id??''),data=row?.data;
    need(/^\d{1,32}$/.test(id)&&data&&typeof data==='object'&&!Array.isArray(data),'row');
    counts.sourceRows++;need(counts.sourceRows<=complete.count,'row_count');
    const rowHash=hashObject(row),previous=seen.get(id);
    if(previous){counts.duplicateRows++;counts[previous===rowHash?'identicalDuplicateRows':'duplicateRowsDifferentFromFirst']++;}
    else seen.set(id,rowHash);
    const currency=data.currency==='KRW'?'krwRows':data.currency==null||data.currency===''?'missingRows':'otherRows';
    counts.currency[currency]++;
    const raw=data.price,missing=raw==null||typeof raw==='string'&&raw.trim()==='';
    if(missing)counts.price.missingRows++;
    else{
      if(!['number','string'].includes(typeof raw))counts.price.nonNumberOrStringPresentRows++;
      let price;try{price=Number(raw);}catch{price=NaN;}
      if(!Number.isFinite(price))counts.price.nonFinitePresentRows++;
      else{
        range(counts.price,'minFinite','maxFinite',price);
        counts.price[price>0?'positiveRows':price<0?'negativeRows':'zeroRows']++;
        if(price>0){
          range(counts.price,'minPositive','maxPositive',price);
          if(price<100000){
            const affected=counts.belowLegacyThreshold;affected.rows++;affectedIds.add(id);
            affected[currency==='krwRows'?'krwRows':currency==='missingRows'?'missingCurrencyRows':'otherCurrencyRows']++;
            range(affected,'min','max',price);
          }
        }
      }
    }
    if(counts.sourceRows%1024===0){await authority();await onProgress({phase:'korea_source_price_audit_counting',sourceRows:counts.sourceRows});}
  }
  await source.assertComplete();await authority();
  counts.uniqueIds=seen.size;counts.belowLegacyThreshold.uniqueIds=affectedIds.size;
  need(counts.sourceRows===complete.count&&counts.uniqueIds+counts.duplicateRows===counts.sourceRows
    &&counts.price.missingRows+counts.price.nonFinitePresentRows+counts.price.zeroRows+counts.price.negativeRows
      +counts.price.positiveRows===counts.sourceRows,'reconciliation');
  return {version:1,kind:'korea-source-price-metrics-v1',threshold:100000,comparison:'0 < Number(data.price) < 100000',
    scope:'all_original_source_rows_before_admission',duplicateComparison:'same_inner_id_against_first_raw_row_sha256',
    sourceIdentity:identity,sourceObservedAt:complete.completedAt,sourceReceiptSha256:source.receiptSha256,
    archiveReceiptSha256:reference.archiveReceiptSha256,pages:complete.pages,...counts};
}
