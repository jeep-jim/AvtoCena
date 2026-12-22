import {createHash} from 'node:crypto';

const SHA=/^[a-f0-9]{64}$/;
const need=(value,code)=>{if(!value)throw Error('georgia_exact_field_retention_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const hash=value=>createHash('sha256').update(value).digest('hex');
const fuelKind=value=>{
  if(value==='electric'||value==='ev')return 'electric';
  if(['hybrid','plug-in hybrid','plug in hybrid','phev'].includes(value))return 'other_hybrid';
  if(['petrol','gasoline','diesel','petrol/gas','lpg','gas'].includes(value))return 'combustion';
  return 'unknown';
};

/** Opens only the already captured accepted baseline bytes. It never observes
 * source, price, status or shared storage and cannot manufacture a field. */
export function openGeorgiaExactFieldBaseline(input){
  if(input===null)return new Map();
  need(object(input)&&input.bytes instanceof Uint8Array&&SHA.test(input.expectedSha256??''),'input');
  const bytes=Buffer.from(input.bytes);need(hash(bytes)===input.expectedSha256,'digest');let value;
  try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_exact_field_retention_json');}
  need(object(value)&&value.version===1&&Number.isSafeInteger(value.sourceCount)&&value.sourceCount>=0
    &&Array.isArray(value.items)&&value.items.length<=value.sourceCount,'shape');
  const result=new Map();
  for(const row of value.items){need(object(row)&&typeof row.id==='string'&&!result.has(row.id),'identity');result.set(row.id,row);}
  return result;
}

/** Carries a missing source field through a later matching cycle only when the
 * accepted baseline contains the same value and its own exact raw witness.
 * Prices, source status, identity and calculated values are never copied. */
export function retainGeorgiaExactSourceFields(row,baseline){
  need(object(row)&&object(row.offer)&&Array.isArray(row.reasons)&&object(row.preservation),'row');
  const next=structuredClone(row),offer=next.offer,fields=[];
  if(!baseline)return next;
  const identity=['id','sourceId','sourceOfferId','make','model','year'];
  if(identity.some(key=>offer[key]!==baseline[key])||!offer.make||!offer.model||offer.year===null)return next;
  need(object(offer.operational)&&object(offer.operational.semanticEvidence),'offer_evidence');
  for(const key of ['fuel','transmission','bodyType','drive']){
    if(offer[key]!==undefined&&offer[key]!==null)continue;
    const value=baseline[key],proof=baseline.operational?.semanticEvidence?.[key],text=typeof value==='string'?value.trim():'';
    const canonical=key==='drive'?['awd','fwd','rwd'].includes(text)
      :key==='fuel'?fuelKind(text.toLowerCase())!=='unknown':text.length>0&&text.length<=80;
    if(!canonical||!object(proof)||proof.status!=='exact'||proof.value!==value||!Array.isArray(proof.rawValues)
      ||proof.rawValues.length===0||proof.rawValues.some(token=>typeof token!=='string'||!token.trim()||token.length>200))continue;
    offer[key]=value;offer.operational.semanticEvidence[key]=structuredClone(proof);fields.push(key);
  }
  if(fields.includes('fuel')){
    offer.powertrainKind=fuelKind(String(offer.fuel).toLowerCase());
    if(offer.powertrainKind!=='unknown')delete offer.operational.fuelDefaultBlocked;
    next.reasons=next.reasons.filter(reason=>reason!=='unknown_fuel');
  }
  next.needsSpecs=next.reasons.some(reason=>['unknown_make','unknown_model','unknown_year','invalid_year','unknown_fuel','missing_photos','baseline_identity_conflict'].includes(reason));
  next.preservation.fields=[...new Set([...(Array.isArray(next.preservation.fields)?next.preservation.fields:[]),...fields])];
  return next;
}
