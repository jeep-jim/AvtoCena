import {createHash} from 'node:crypto';
import {extractGeorgiaSavedFields} from './georgia-saved-field-values.mjs';

// The gallery verifier and raw replay are pinned to V1. Keep identity,
// decorative-image and raw field contracts shared with that exact module.
import {georgiaStableOfferId,isAutoPapaDecorativeImageUrl,GEORGIA_OWN_SOURCE_IDS,
  GEORGIA_RAW_ROW_KIND,GEORGIA_SOURCE_FACT_FIELDS} from './georgia-normalized-source.mjs';
export {georgiaStableOfferId};
const SHA=/^[a-f0-9]{64}$/,NATIVE=/^[1-9]\d{0,31}$/;
const need=(value,code)=>{if(!value)throw Error('georgia_normalized_source_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const label=value=>typeof value==='string'&&value.trim()?value.trim():null;
const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:null;
const CURRENCIES=new Set(['USD','GEL','EUR']);
function freeze(value) {if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;}
function sourceUrl(row) {
  let url;try{url=new URL(row.detailUrl);}catch{throw Error('georgia_normalized_source_detail_url');}
  need(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash,'detail_url');
  const match=row.sourceId==='autopapa_georgia_open'&&url.hostname==='autopapa.ge'
    ?/^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/.exec(url.pathname)
    :row.sourceId==='myauto_georgia_list'&&['www.myauto.ge','myauto.ge'].includes(url.hostname)
      ?/^\/en\/pr\/([1-9]\d*)(?:\/[^/?#]+)?\/?$/.exec(url.pathname):null;
  need(match&&match[1]===row.sourceOfferId&&url.href===row.detailUrl,'detail_binding');return url.href;
}
function fact(row,key) {
  if(!Object.hasOwn(row.facts,key))return {status:'missing',value:null,rawValues:[]};
  const value=row.facts[key];need(exact(value,['status','value','rawValues'])
    &&['exact','missing','ambiguous','conflict'].includes(value.status)&&Array.isArray(value.rawValues)
    &&value.rawValues.every(token=>typeof token==='string')
    &&(value.status==='exact'?value.value!==null&&value.value!==undefined&&value.rawValues.length>0:value.value===null),'fact');
  return value;
}
function photo(value,baseline=false,sourceId=null) {
  if(typeof value!=='string')return false;
  if(baseline&&/^\/api\/(?:site-media|catalog\/images)\/[a-f0-9]{64}$/.test(value))return true;
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash
    &&!url.searchParams.keys().some(key=>/token|signature|credential|key|session|auth/i.test(key))
    &&!(sourceId==='autopapa_georgia_open'&&isAutoPapaDecorativeImageUrl(value));}catch{return false;}
}
function sourceImage(url) {return {id:hash(url),url,objectKey:'',checksum:'',size:0,mimeType:''};}
function date(value) {
  if(iso(value))return value;
  if(typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))
    &&new Date(value).toISOString().slice(0,10)===value)return value;
  return null;
}
// The saved row retains the supplier spelling and dictionary witness.
// Normalize only unambiguous labels accepted by the pricing runtime. In
// particular "Gas/Petrol" does not identify LPG versus CNG.
const fuelLabels=new Map([
 ['petrol','petrol'],['diesel','diesel'],['electric','electric'],['hybrid','hybrid'],
 ['plug-in hybrid','hybrid'],['lpg','lpg'],['cng','cng']
]);
function fuelKind(value) {
  if(value==='electric'||value==='ev')return 'electric';
  if(['hybrid','plug-in hybrid','plug in hybrid','phev'].includes(value))return 'other_hybrid';
  if(['petrol','gasoline','diesel','petrol/gas','lpg','gas','cng'].includes(value))return 'combustion';
  return 'unknown';
}
function identity(row) {
  return object(row)&&GEORGIA_OWN_SOURCE_IDS.includes(row.sourceId)&&typeof row.sourceOfferId==='string'&&NATIVE.test(row.sourceOfferId)
    &&row.id===georgiaStableOfferId(row.sourceId,row.sourceOfferId)&&row.market==='georgia'&&row.offerType==='fixed';
}
// The archived parser records a decimal litre label as nominal cc. Preserve
// the actual token but never promote it to an exact customs displacement.
// A separate structured cm³ measurement is a different kind of evidence.
function roundedLabel(proof) {
  return Array.isArray(proof?.rawValues)&&proof.rawValues.length>0
    &&proof.rawValues.every(token=>/^\d{1,2}(?:[.,]\d{1,2})?\s*l$/i.test(String(token).trim()));
}
function autoPapaDrive(raw) {
  const values=new Map([['allwheeldrive','awd'],['fourwheeldrive','awd'],['frontwheeldrive','fwd'],['rearwheeldrive','rwd']]);
  const tokens=[],mapped=new Set();
  if(!Array.isArray(raw.rawCard.structured))return;
  for(const car of raw.rawCard.structured??[]){
    if(!object(car)||!Object.hasOwn(car,'driveWheelConfiguration'))continue;
    const token=car.driveWheelConfiguration;
    if((car.url??car['@id'])!==raw.detailUrl||!['Car','Vehicle'].includes(car['@type'])||typeof token!=='string'||token.length>80)
      return {status:'ambiguous',value:null,rawValues:[]};
    const key=token.trim().replace(/^https?:\/\/schema\.org\//i,'').toLowerCase().replace(/configuration$/,'');
    if(!values.has(key))return {status:'ambiguous',value:null,rawValues:[]};
    tokens.push(token);mapped.add(values.get(key));
  }
  if(tokens.length)return {status:mapped.size===1?'exact':'conflict',value:mapped.size===1?[...mapped][0]:null,
    rawValues:tokens,source:'autopapa_structured_vehicle'};
}
function preserve(offer,old,observedAt) {
  const report={baselineMatched:false,fields:[],identityConflicts:[],photos:offer.images.length?'source':'missing'};
  if(!old)return report;
  need(identity(old)&&old.id===offer.id,'baseline_identity');
  report.identityConflicts=['make','model','year'].filter(key=>offer[key]!==null&&offer[key]!==''&&old[key]!==null&&old[key]!==undefined
    &&old[key]!==''&&offer[key]!==old[key]);
  if(report.identityConflicts.length||!offer.make||!offer.model||offer.year===null
    ||offer.make!==old.make||offer.model!==old.model||offer.year!==old.year)return report;
  report.baselineMatched=true;
  if(date(old.firstSeenAt)&&Date.parse(old.firstSeenAt)<=Date.parse(observedAt)){offer.firstSeenAt=old.firstSeenAt;report.fields.push('firstSeenAt');}
  // Historical source facts are copied only with their explicit exact evidence.
  // No old price/status, unknown-year rescue, default fuel or inferred power.
  const conflictingSpec=['drive','engineCc','fuel','transmission','bodyType','powerHp','powerKw'].some(key=>{
    const evidence=offer.operational.semanticEvidence[key];
    if(!evidence)return false;
    return ['ambiguous','conflict'].includes(evidence.status)
      ||(evidence.status==='exact'&&old[key]!=null&&old[key]!==evidence.value);
  });
  const hasCurrentPower=['powerHp','powerKw'].some(k=>offer.operational.semanticEvidence[k]?.status!=='missing');
  for(const key of ['engineCc','powerHp','powerKw','mileageKm']) {
    if(key!=='mileageKm'&&conflictingSpec)continue;
    if(offer[key]!==undefined||offer.operational.semanticEvidence[key]?.status!=='missing')continue;
    // Do not combine a fresh measurement with a different historical unit.
    if((key==='powerHp'||key==='powerKw')&&hasCurrentPower)continue;
    const value=old[key],proof=old.operational?.semanticEvidence?.[key];
    if(key==='engineCc'&&offer.sourceId==='autopapa_georgia_open'&&roundedLabel(proof))continue;
    if((key==='mileageKm'?typeof value==='number'&&Number.isFinite(value)&&value>=0:number(value)!==null)
      &&object(proof)&&proof.status==='exact'&&proof.value===value&&Array.isArray(proof.rawValues)&&proof.rawValues.length>0
      &&proof.rawValues.every(token=>typeof token==='string')) {
      offer[key]=value;offer.operational.semanticEvidence[key]=structuredClone(proof);report.fields.push(key);
    }
  }
  if(offer.powerHp!==undefined||offer.powerKw!==undefined){offer.powerDataConfidence='source_exact';offer.powerDataSource=offer.sourceId;}
  if(!offer.images.length&&Array.isArray(old.images)) {
    const images=old.images.filter(image=>object(image)&&typeof image.id==='string'&&image.id.length>0&&photo(image.url,true,offer.sourceId));
    if(images.length){offer.images=structuredClone(images);report.fields.push('images');report.photos='baseline';}
  }
  return report;
}

/** Converts exactly observed canonical facts, including unknown fields and
 * pre-2015 rows. Admission belongs to the later generation ledger. No source
 * request, FX, active calculator, page/car/photo quota or legacy adapter runs. */
export function normalizeGeorgiaSavedRow(raw,observedAt,{baselineOffer=null}={}) {
  need(object(raw)&&raw.version===1&&raw.kind===GEORGIA_RAW_ROW_KIND&&GEORGIA_OWN_SOURCE_IDS.includes(raw.sourceId)
    &&typeof raw.sourceOfferId==='string'&&NATIVE.test(raw.sourceOfferId)&&object(raw.facts)
    &&Array.isArray(raw.imageUrls)&&raw.imageUrls.every(value=>typeof value==='string')
    &&['present','sold','removed','unknown'].includes(raw.listingStatus)&&iso(observedAt),'raw_row');
  const url=sourceUrl(raw),facts=Object.fromEntries(GEORGIA_SOURCE_FACT_FIELDS.map(key=>[key,fact(raw,key)]));
  if(raw.sourceId==='autopapa_georgia_open'&&facts.engineCc.status==='exact'&&roundedLabel(facts.engineCc))
    facts.engineCc={...facts.engineCc,status:'ambiguous',value:null,source:'autopapa_listing_card_engine'};
  const value=key=>facts[key].status==='exact'?facts[key].value:null,reasons=[];
  const sourceYear=value('year'),year=Number.isSafeInteger(sourceYear)&&sourceYear>0&&sourceYear<=Number(observedAt.slice(0,4))+1?sourceYear:null;
  const currency=label(value('sourceCurrency')),sourceAmount=number(value('sourcePrice'));
  const known=sourceAmount!==null&&CURRENCIES.has(currency),images=[...new Set(raw.imageUrls.filter(url=>photo(url,false,raw.sourceId)))].map(sourceImage);
  const sourceFuel=label(value('fuel'));
  const normalizedFuel=sourceFuel&&fuelLabels.get(sourceFuel.toLowerCase());
  if(normalizedFuel&&normalizedFuel!==sourceFuel)
    facts.fuel={...facts.fuel,value:normalizedFuel,sourceLabel:sourceFuel};
  const fuel=sourceFuel&&!/^(?:unknown|n\/?a|null|undefined|неизвестн[оыа]?|[-—])$/i.test(sourceFuel)?normalizedFuel??sourceFuel:null;
  const offer={id:georgiaStableOfferId(raw.sourceId,raw.sourceOfferId),sourceId:raw.sourceId,sourceOfferId:raw.sourceOfferId,
    market:'georgia',offerType:'fixed',status:raw.listingStatus==='present'?'active':raw.listingStatus==='unknown'?'stale':raw.listingStatus,
    make:label(value('make'))??'',model:label(value('model'))??'',year,trim:label(value('title'))??'',
    sourcePrice:known?sourceAmount:null,sourceCurrency:currency,priceMode:'fixed',images,totalRub:null,calculationStatus:'needs_data',
    firstSeenAt:observedAt,updatedAt:observedAt,operational:{sourceUrl:url,
      sourceVenueName:raw.sourceId==='autopapa_georgia_open'?'AutoPapa Georgia':'MyAuto Georgia',
      savedSourceObservedAt:observedAt,semanticEvidence:structuredClone(facts),fuelDefaultBlocked:fuel===null}};
  for(const key of ['engineCc','powerHp','powerKw'])if(number(value(key))!==null)offer[key]=value(key);
  if(typeof value('mileageKm')==='number'&&Number.isFinite(value('mileageKm'))&&value('mileageKm')>=0)offer.mileageKm=value('mileageKm');
  for(const key of ['transmission','bodyType'])if(label(value(key)))offer[key]=label(value(key));
  if(fuel){offer.fuel=fuel;offer.powertrainKind=fuelKind(fuel.toLowerCase());delete offer.operational.fuelDefaultBlocked;}
  else offer.powertrainKind='unknown';
  if(offer.powerHp!==undefined||offer.powerKw!==undefined){offer.powerDataConfidence='source_exact';offer.powerDataSource=raw.sourceId;}
  if(date(value('sourcePublishedAt')))offer.operational.sourcePublishedAt=value('sourcePublishedAt');

  if(raw.sourceId==='autopapa_georgia_open'&&raw.rawCard){
    const drive=autoPapaDrive(raw);
    if(drive){
      offer.operational.semanticEvidence.drive=drive;
      if(drive.status==='exact')offer.drive=drive.value;
    }
  }
  // Saved HTML is supplemental evidence after the original receipt's raw-row
  // replay. Never change the parser's historical facts or raw-row digest.
  // Existing exact values remain authoritative; an unknown or conflicting
  // saved-card field cannot become a guessed specification.
  if(raw.sourceId==='autopapa_georgia_open'&&raw.rawCard!==undefined){
    const savedFields=extractGeorgiaSavedFields(raw),applied={};
    for(const key of ['mileageKm','bodyType','transmission','drive']){
      const saved=savedFields[key];if(['ambiguous','conflict'].includes(offer.operational.semanticEvidence[key]?.status))continue;
      if(offer[key]!==undefined&&offer[key]!==null)continue;
      if(saved.status!=='exact'){
        // Unknown and contradictory measurements in the current card cannot
        // be treated as a missing field and filled from an earlier generation.
        if(['ambiguous','conflict'].includes(saved.status)&&offer.operational.semanticEvidence[key]?.status==='missing')
          offer.operational.semanticEvidence[key]={status:saved.status,value:null,rawValues:[],savedCardSha256:raw.rawCard.sha256};
        continue;
      }
      const witness=saved.witness,rawValue=witness?.kind==='autopapa_saved_card_primary_km_v1'
        ?witness.primary.numberToken+' '+witness.primary.unit:witness?.originalToken;
      need(typeof rawValue==='string'&&rawValue.length>0,'saved_field_evidence');
      offer[key]=saved.value;applied[key]=structuredClone(saved);
      offer.operational.semanticEvidence[key]={status:'exact',value:saved.value,rawValues:[rawValue],
        savedCardSha256:raw.rawCard.sha256,witness:structuredClone(witness)};
    }
    if(Object.keys(applied).length)offer.operational.savedFieldEvidence={version:1,kind:'georgia-normalized-saved-fields-v1',
      rawCardSha256:raw.rawCard.sha256,policy:'fill_missing_preserve_existing_v1',fields:applied};
  }
  // The saved card is part of this observation. Resolve its mileage and
  // mechanical constraints before considering any prior-generation facts.
  const preservation=preserve(offer,baselineOffer,observedAt);
  if(!offer.make)reasons.push('unknown_make');if(!offer.model)reasons.push('unknown_model');
  if(year===null)reasons.push(sourceYear===null?'unknown_year':'invalid_year');else if(year<2015)reasons.push('below_owner_year_scope');
  if(!currency)reasons.push('unknown_currency');else if(!CURRENCIES.has(currency))reasons.push('unsupported_currency');
  if(sourceAmount===null)reasons.push(value('sourcePrice')===null?'unknown_source_price':'invalid_source_price');
  if(!offer.images.length)reasons.push('missing_photos');if(!fuel)reasons.push('unknown_fuel');
  if(raw.imageUrls.some(url=>!photo(url,false,raw.sourceId)))reasons.push('unusable_source_photo_urls');
  if(raw.listingStatus!=='present')reasons.push(raw.listingStatus==='unknown'?'unknown_source_status':'inactive_source_status');
  if(preservation.identityConflicts.length)reasons.push('baseline_identity_conflict');
  return freeze({id:offer.id,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,offer,
    disposition:known?'source_price_known':'unpriced',sourcePriceKnown:known,needsSpecs:reasons.some(reason=>
      ['unknown_make','unknown_model','unknown_year','invalid_year','unknown_fuel','missing_photos','baseline_identity_conflict'].includes(reason)),
    reasons,preservation});
}
function baselineAt(input) {
  if(input===null)return {items:new Map(),pin:null};
  need(exact(input,['bytes','expectedSha256'])&&input.bytes instanceof Uint8Array&&SHA.test(input.expectedSha256??''),'baseline_input');
  const bytes=Buffer.from(input.bytes);need(hash(bytes)===input.expectedSha256,'baseline_digest');let value;
  try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_normalized_source_baseline_json');}
  need(object(value)&&value.version===1&&date(value.updatedAt)&&Number.isSafeInteger(value.sourceCount)&&value.sourceCount>=0
    &&Array.isArray(value.items)&&value.items.length<=value.sourceCount,'baseline_shape');
  const items=new Map();for(const row of value.items){need(identity(row)&&!items.has(row.id),'baseline_identity');items.set(row.id,freeze(row));}
  return {items,pin:{sha256:input.expectedSha256,bytes:bytes.length,updatedAt:value.updatedAt,sourceCount:value.sourceCount,itemCount:value.items.length}};
}

/** The source opener validates every provider page and its actual terminal
 * proof before yielding. Normalization has a single-use exhaustive iterator;
 * completion is unavailable if any raw ID is dropped, duplicated or changed.
 * `baseline` is explicit: null, or independently pinned legacy snapshot bytes.
 */
export async function openGeorgiaNormalizedSource({identity:sourceIdentity,storage,expectedCollectionSha256,baseline,openSource}={}) {
  const prior=baselineAt(baseline);
  const opener=openSource??(await import('./georgia-saved-source.mjs')).openGeorgiaSavedSource;
  const saved=await opener({identity:sourceIdentity,storage,expectedCollectionSha256});
  need(object(saved)&&saved.market==='georgia'&&saved.captureComplete===true&&saved.collection?.sha256===expectedCollectionSha256
    &&SHA.test(expectedCollectionSha256??'')&&same(saved.identity,sourceIdentity)&&iso(saved.sourceObservedAt)
    &&Number.isSafeInteger(saved.sourceCount)&&saved.sourceCount>=0&&Array.isArray(saved.providers)
    &&saved.pages&&typeof saved.pages[Symbol.asyncIterator]==='function','source_binding');
  const {pages,...summary}=saved,seen=new Set();let completion=null;
  const rows=async function*() {
    const counts={rows:0,sourcePriceKnown:0,unpriced:0,needsSpecs:0,unknownYear:0,before2015:0,baselineMatched:0};
    const providers=Object.fromEntries(GEORGIA_OWN_SOURCE_IDS.map(sourceId=>[sourceId,0]));
    for await(const page of pages) {
      need(GEORGIA_OWN_SOURCE_IDS.includes(page.sourceId)&&Number.isSafeInteger(page.pageNumber)&&page.pageNumber>0
        &&iso(page.receivedAt)&&Date.parse(page.receivedAt)<=Date.parse(saved.sourceObservedAt)
        &&SHA.test(page.receiptSha256??'')&&object(page.rawPin)&&SHA.test(page.rawPin.sha256??'')
        &&page.rawPin.key===storage.root+'raw/'+(page.sourceId==='autopapa_georgia_open'?'autopapa-list':'myauto-list')+'/'+page.pageNumber+'.bin'
        &&Number.isSafeInteger(page.rawPin.bytes)&&page.rawPin.bytes>=0
        &&Array.isArray(page.items),'page_binding');
      for(const [rowIndex,raw]of page.items.entries()) {
        need(raw.sourceId===page.sourceId,'row_provider');const id=georgiaStableOfferId(raw.sourceId,raw.sourceOfferId);need(!seen.has(id),'duplicate_id');seen.add(id);
        const row=normalizeGeorgiaSavedRow(raw,page.receivedAt,{baselineOffer:prior.items.get(id)??null});
        counts.rows++;counts.sourcePriceKnown+=row.sourcePriceKnown?1:0;counts.unpriced+=row.sourcePriceKnown?0:1;
        counts.needsSpecs+=row.needsSpecs?1:0;counts.unknownYear+=row.offer.year===null?1:0;
        counts.before2015+=row.offer.year!==null&&row.offer.year<2015?1:0;counts.baselineMatched+=row.preservation.baselineMatched?1:0;providers[row.sourceId]++;
        yield freeze({...row,rawRef:{collectionSha256:expectedCollectionSha256,sourceId:page.sourceId,pageNumber:page.pageNumber,rowIndex,
          receiptSha256:page.receiptSha256,rawPin:structuredClone(page.rawPin),rawRowSha256:hash(JSON.stringify(raw)),observedAt:page.receivedAt}});
      }
    }
    need(counts.rows===saved.sourceCount&&counts.sourcePriceKnown+counts.unpriced===counts.rows,'row_reconciliation');
    for(const provider of saved.providers)if(provider.status==='captured_complete')need(providers[provider.sourceId]===provider.sourceCount,'provider_reconciliation');
    completion=freeze({version:1,kind:'georgia-normalization-completion-v1',normalizationComplete:true,collectionSha256:expectedCollectionSha256,
      baselineSha256:prior.pin?.sha256??null,...counts,providers,publicationAuthority:false,withdrawalAuthority:false});
  };
  return {...summary,kind:'georgia-normalized-source-v1',baseline:prior.pin,rows:rows(),
    getCompletion(){need(completion!==null,'not_exhausted');return completion;}};
}
