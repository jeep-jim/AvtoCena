import {createHash} from 'node:crypto';
import {openGreenSavedSource,GREEN_SAVED_SOURCE_ID} from './green-saved-source.mjs';

/** @typedef {{bytes:Uint8Array,expectedSha256:string}} GreenNormalizationBaseline
 * The expected digest comes from the controller's separately verified baseline
 * pin. Matching caller-supplied bytes and digest alone does not prove its origin.
 */
/** @typedef {{id:string,sourceOfferId:string,raw:object,offer:object,
 * disposition:'source_price_known'|'unpriced',sourcePriceKnown:boolean,
 * needsSpecs:boolean,reasons:string[],source:object,preservation:object}} GreenNormalizedRow */
const SHA=/^[a-f0-9]{64}$/;
const need=(value,code)=>{if(!value)throw Error('green_normalized_source_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const text=value=>typeof value==='string'&&value.trim()?value.trim():null;
const knownFuel=value=>{
 const fuel=text(value);return fuel&&!/^(?:unknown|n\/?a|null|undefined|неизвестн[оыа]?|[-—])$/i.test(fuel)?fuel:null;
};
const fuelDefaultAllowed=value=>value==null||typeof value==='string'&&['','unknown'].includes(value.trim().toLowerCase());
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const historicalTime=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{1,3})?Z)?$/.test(value)
 &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value.slice(0,10);
const clone=value=>structuredClone(value);
function freeze(value) {
 if(value&&typeof value==='object'&&!Object.isFrozen(value)) {
  Object.freeze(value);for(const child of Object.values(value))freeze(child);
 }
 return value;
}
function positiveNumber(value) {
 if(!(typeof value==='number'||typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim())))return null;
 const number=Number(value);return Number.isFinite(number)&&number>0?number:null;
}
function yearAt(value,observedAt) {
 const number=positiveNumber(value);
 return number!==null&&Number.isSafeInteger(number)&&number<=new Date(observedAt).getUTCFullYear()+1?number:null;
}
function greenIdentity(row) {
 return object(row)&&row.market==='japan'&&row.sourceId===GREEN_SAVED_SOURCE_ID&&row.offerType==='fixed'
  &&typeof row.sourceOfferId==='string'&&/^[1-9]\d*$/.test(row.sourceOfferId)&&row.id==='green-'+row.sourceOfferId;
}
function photoUrl(value) {
 if(typeof value!=='string')return false;
 if(/^\/api\/site-media\/[a-f0-9]{64}$/.test(value))return true;
 try {const url=new URL(value);return url.protocol==='https:'&&url.hostname==='img.akebono.world'
  &&!url.port&&!url.username&&!url.password&&/\.(jpe?g|png|webp)$/i.test(url.pathname);}catch{return false;}
}
function baselineAt(input) {
 if(input===null)return {items:new Map(),pin:null};
 need(object(input)&&input.bytes instanceof Uint8Array&&SHA.test(input.expectedSha256??''),'baseline_input');
 const bytes=Buffer.from(input.bytes);
 need(hash(bytes)===input.expectedSha256,'baseline_digest');
 let value;
 try {value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch {throw Error('green_normalized_source_baseline_json');}
 need(object(value)&&value.version===1&&iso(value.updatedAt)&&Number.isSafeInteger(value.sourceCount)
  &&value.sourceCount>=0&&Array.isArray(value.items)&&value.items.length<=value.sourceCount,'baseline_shape');
 const items=new Map();
 for(const row of value.items) {
  need(greenIdentity(row)&&!items.has(row.id),'baseline_identity');
  items.set(row.id,freeze(row));
 }
 return {items,pin:freeze({sha256:input.expectedSha256,bytes:bytes.length,updatedAt:value.updatedAt,
  sourceCount:value.sourceCount,itemCount:value.items.length})};
}
const strings=['generation','trim','engineType','transmission','drive','bodyType','vehicleCategory','tnVedCode',
 'n1IceFuel','color','vin','frameNumber','auctionGrade'];
const positiveFields=['engineCc','grossVehicleWeightKg','powerHp','powerKw','icePowerKw','power30MinKw',
 'utilizationPowerKw','motorPeakKw','batteryKwh'];
const evidenceFields=['editorialSpecifications','encyclopediaCalculation','japanSupplierPower',
 'astraPower30Evidence','modificationSelection'];
function fuelEvidence(row) {
 const proof=row.fuelPowertrainEvidence,clean=value=>String(value??'').replace(/\s+/g,' ').trim();
 return object(proof)&&proof.version===1&&knownFuel(row.fuel)!==null
  &&proof.identity===JSON.stringify(['id','market','make','model','year','trim'].map(key=>clean(row[key])))
  &&proof.fuel===clean(row.fuel)&&proof.powertrainKind===clean(row.powertrainKind);
}
function preserve(fresh,old,observedAt) {
 const offer=clone(fresh),fields=[],rejectedFields=[];
 const report={baselineMatched:false,fields,rejectedFields,photos:offer.images.length?'source':'missing',identityConflicts:[]};
 if(!old)return {offer,report};
 const conflicts=['make','model','year'].filter(key=>fresh[key]!==null&&fresh[key]!==''
  &&old[key]!==null&&old[key]!==undefined&&old[key]!==''&&fresh[key]!==old[key]);
 report.identityConflicts=conflicts;
 // An ID alone cannot authorize copying facts/photos from a different car.
 // Incomplete identity remains present with its fresh price and true unknowns.
 if(conflicts.length||!text(fresh.make)||!text(fresh.model)||fresh.year===null
  ||fresh.make!==old.make||fresh.model!==old.model||fresh.year!==old.year)return {offer,report};
 report.baselineMatched=true;
 const retain=(key,valid)=>{
  if(old[key]===undefined||old[key]===null)return;
  if(valid){offer[key]=clone(old[key]);fields.push(key);}else rejectedFields.push(key);
 };
 for(const key of strings)retain(key,typeof old[key]==='string'&&old[key].trim().length>0);
 for(const key of positiveFields)retain(key,typeof old[key]==='number'&&Number.isFinite(old[key])&&old[key]>0);
 retain('mileageKm',typeof old.mileageKm==='number'&&Number.isFinite(old.mileageKm)&&old.mileageKm>=0);
 retain('personalUseEligible',typeof old.personalUseEligible==='boolean');
 retain('japanPowerUnknown',old.japanPowerUnknown===true);
 retain('power30MinKwByMotor',Array.isArray(old.power30MinKwByMotor)&&old.power30MinKwByMotor.length>0
  &&old.power30MinKwByMotor.every(value=>typeof value==='number'&&Number.isFinite(value)&&value>0));
 const date=old.productionDate;
 retain('productionDate',typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))
  &&new Date(date).toISOString().slice(0,10)===date&&date.slice(0,4)===String(fresh.year));
 for(const key of evidenceFields)retain(key,object(old[key]));
 const powerPreserved=fields.some(key=>['powerHp','powerKw','icePowerKw','power30MinKw','power30MinKwByMotor','utilizationPowerKw'].includes(key));
 if(powerPreserved)for(const key of ['powerDataConfidence','powerDataSource'])retain(key,typeof old[key]==='string'&&!!old[key].trim());
 // Preserve separately bound source facts, not an old calculation default.
 // The unchanged accepted calculator applies its owner policy later, with its
 // own owner_policy provenance. A preexisting explicit block is not ours to undo.
 if(fuelEvidence(old))for(const key of ['fuel','powertrainKind','fuelPowertrainEvidence'])retain(key,old[key]!==undefined);
 else if(old.fuel!==undefined||old.powertrainKind!==undefined)rejectedFields.push('unproven_fuel_powertrain');
 if(knownFuel(offer.fuel))delete offer.operational.fuelDefaultBlocked;
 if(old.operational?.fuelDefaultBlocked===true){offer.operational.fuelDefaultBlocked=true;fields.push('fuelDefaultBlocked');}
 if(historicalTime(old.firstSeenAt)&&Date.parse(old.firstSeenAt)<=Date.parse(observedAt)) {
  offer.firstSeenAt=old.firstSeenAt;fields.push('firstSeenAt');
 } else if(old.firstSeenAt!==undefined)rejectedFields.push('firstSeenAt');
 if(Array.isArray(old.images)) {
  const images=old.images.filter(image=>object(image)&&typeof image.id==='string'&&image.id.length>0&&photoUrl(image.url));
  if(images.length){offer.images=clone(images);report.photos='baseline';fields.push('images');}
  if(images.length!==old.images.length)rejectedFields.push('images');
 }
 return {offer,report};
}
function checkedFresh(offer,raw,saved,page) {
 const id=String(raw.id),observedAt=page.receivedAt;
 need(greenIdentity(offer)&&offer.sourceOfferId===id&&offer.status==='active'&&offer.priceMode==='fixed','normalized_identity');
 need(offer.year===yearAt(raw.year,observedAt)&&offer.make===(text(raw.company)??'').replace(/MERCEDES\s*-\s*BENZ/i,'Mercedes-Benz')
  &&offer.model===(text(raw.model)??''),'normalized_source_identity');
 need(offer.updatedAt===observedAt&&offer.firstSeenAt===observedAt&&offer.totalRub===null&&offer.calculationStatus==='needs_data','normalized_freshness');
 need(object(offer.operational)&&offer.operational.sourceUrl==='https://akebono.world/green/lots/'+id
  &&offer.operational.sourceSpecifications?.capturedAt===observedAt
  &&offer.operational.sourceSpecifications?.sourceId===GREEN_SAVED_SOURCE_ID
  &&offer.operational.sourceSpecifications?.sourceOfferId===id,'normalized_provenance');
 need(same(offer.greenCornerInvoice,{basis:'CIF',freightJpy:saved.invoiceTerms.cifFreightJpy,capturedAt:observedAt,
  paymentQuote:saved.invoiceTerms.paymentQuote}),'normalized_invoice');
 need(Array.isArray(offer.images)&&offer.images.every(image=>object(image)&&photoUrl(image.url)),'normalized_images');
 need(offer.sourcePrice===null||typeof offer.sourcePrice==='number'&&Number.isFinite(offer.sourcePrice)&&offer.sourcePrice>0,'normalized_price');
 need(offer.sourceCurrency===(text(raw.priceInJapanCurrency)??null),'normalized_currency');
 if(positiveNumber(raw.priceInJapan)===null||raw.priceInJapanCurrency!=='JPY')need(offer.sourcePrice===null,'invented_price');
 if(offer.sourcePrice===null)need(offer.sellerPriceRub===undefined&&offer.calculationSnapshot===undefined,'unpriced_calculation');
 else need(offer.sourceCurrency==='JPY'&&typeof offer.sellerPriceRub==='number'&&Number.isFinite(offer.sellerPriceRub)
  &&offer.calculationSnapshot?.currencyRate?.sourcePrice===offer.sourcePrice,'normalized_price_snapshot');
 const sourceFuel=knownFuel(raw.fuel);
 if(sourceFuel===null)need(text(offer.fuel)===null&&offer.operational.fuelDefaultBlocked===(fuelDefaultAllowed(raw.fuel)?undefined:true),'normalized_unknown_fuel');
 else need(offer.fuel===sourceFuel,'normalized_fuel');
 return offer;
}
function reasonsFor(raw,offer,preservation) {
 const reasons=[];
 if(!text(offer.make))reasons.push('unknown_make');
 if(!text(offer.model))reasons.push('unknown_model');
 if(offer.year===null)reasons.push(raw.year===null||raw.year===undefined||raw.year===''?'unknown_year':'invalid_year');
 if(!offer.images.length)reasons.push('missing_photos');
 if(!knownFuel(offer.fuel))reasons.push('unknown_fuel');
 if(preservation.identityConflicts.length)reasons.push('baseline_identity_conflict');
 const needsSpecs=reasons.length>0;
 if(offer.sourcePrice===null) {
  if(!text(raw.priceInJapanCurrency))reasons.push('unknown_currency');
  else if(raw.priceInJapanCurrency!=='JPY')reasons.push('unsupported_currency');
  if(positiveNumber(raw.priceInJapan)===null)reasons.push(raw.priceInJapan===null||raw.priceInJapan===undefined||raw.priceInJapan===''
   ?'unknown_source_price':'invalid_source_price');
  if(!reasons.some(reason=>['unknown_currency','unsupported_currency','unknown_source_price','invalid_source_price'].includes(reason)))
   reasons.push('source_price_unavailable');
 }
 return {needsSpecs,reasons};
}

/** Verify and stream every saved row through the separately verified runtime's
 * normalizeGreenCornerSaved callback. No source, storage-write, current clock,
 * quota, all-in calculator or publication capability is present. A row's raw
 * object and receipt/position remain available even with unknown fields. The
 * iterator is single-use; getCompletion() only succeeds after full exhaustion.
 * `baseline` must be explicit (null means no prior published snapshot).
 * @param {{identity:object,storage:object,expectedCollectionSha256:string,
 * unitRate:object,normalize:(row:object,rate:object,observedAt:string)=>object|Promise<object>,
 * baseline:GreenNormalizationBaseline|null}} input
 */
export async function openGreenNormalizedSource({identity,storage,expectedCollectionSha256,unitRate,normalize,baseline}={}) {
 need(typeof normalize==='function'&&object(unitRate),'normalizer_capability');
 const previous=baselineAt(baseline),rate=freeze(clone(unitRate));
 const saved=await openGreenSavedSource({identity,storage,expectedCollectionSha256});
 const {pages,...source}=saved;
 let completion=null;
 const rows=async function*() {
  const counts={rows:0,sourcePriceKnown:0,unpriced:0,needsSpecs:0,baselineMatched:0,identityConflicts:0};
  for await(const page of pages)for(const [rowIndex,raw] of page.items.entries()) {
   const fresh=checkedFresh(await normalize({...clone(raw),...clone(saved.invoiceTerms)},clone(rate),page.receivedAt),raw,saved,page);
   const {offer,report:preservation}=preserve(fresh,previous.items.get(fresh.id),page.receivedAt);
   const {needsSpecs,reasons}=reasonsFor(raw,offer,preservation),known=offer.sourcePrice!==null;
   counts.rows++;counts.sourcePriceKnown+=known?1:0;counts.unpriced+=known?0:1;
   counts.needsSpecs+=needsSpecs?1:0;counts.baselineMatched+=preservation.baselineMatched?1:0;
   counts.identityConflicts+=preservation.identityConflicts.length?1:0;
   yield freeze({id:offer.id,sourceOfferId:offer.sourceOfferId,raw,offer,
    disposition:known?'source_price_known':'unpriced',sourcePriceKnown:known,needsSpecs,reasons,preservation,
    source:{collectionSha256:saved.collection.sha256,pageNumber:page.pageNumber,rowIndex,
     receiptSha256:page.receiptSha256,observedAt:page.receivedAt,rawRowSha256:hash(JSON.stringify(raw))}});
  }
  need(counts.rows===saved.sourceCount&&counts.sourcePriceKnown+counts.unpriced===counts.rows,'row_reconciliation');
  completion=freeze({version:1,kind:'green-normalization-completion-v1',collectionSha256:saved.collection.sha256,
   baselineSha256:previous.pin?.sha256??null,normalizationComplete:true,...counts,
   publicationAuthority:false,withdrawalAuthority:false});
 };
 return {...source,kind:'green-normalized-source-v1',baseline:previous.pin,rows:rows(),
  getCompletion(){need(completion!==null,'not_exhausted');return completion;}};
}
