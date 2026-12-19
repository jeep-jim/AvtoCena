// Ephemeral evidence for the offline control. No URLs, signing headers,
// credentials, offers or source paths in filenames or in the public report.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {serialize,deserialize} from 'node:v8';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import path from 'node:path';

const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error('georgia_pair_'+code);};
const token=key=>hash(JSON.stringify(key));
export function captureInputs(dir){
 const receipts=new Map();let total=0;
 return {
  save(key,value){
   const bytes=serialize(value),id=token(key),digest=hash(bytes);
   if(receipts.has(id))need(receipts.get(id)===digest,'changed');
   else{
    total+=bytes.length;
    need(total<=2*1024**3&&receipts.size<18000,'limit');
    writeFileSync(path.join(dir,id),bytes,{mode:0o600,flag:'wx'});
    receipts.set(id,digest);
   }
   return value;
  },
  seal(){return [...receipts];}
 };
}
export function offlineInputs(dir,entries){
 const receipts=new Map(entries);
 need(receipts.size===entries.length&&receipts.size>0,'manifest');
 return key=>{
  const id=token(key);
  need(receipts.has(id),'uncaptured');
  const bytes=readFileSync(path.join(dir,id));
  need(hash(bytes)===receipts.get(id),'digest');
  return deserialize(bytes);
 };
}

const routes=['management_scenario','active_business','saved_scenario','seller_preview','none'];
const fields=['powerHp','powerKw','drive','engineCc','mileageKm','transmission','fuel','sourcePrice','sourceCurrency','year','bodyType','powertrainKind'];
const known=v=>v!=null&&v!==''&&v!=='unknown';
// This describes the control value only. Even a matching rounded label
// cannot establish the displacement of the current modification.
function priorDisplacement({source,previous}){
 const cc=previous.engineCc,fact=source.operational?.semanticEvidence?.engineCc;
 if(!Number.isSafeInteger(cc)||cc<=0)return 'priorCcMissing';
 if(source.engineCc!=null)return source.engineCc===cc?'sameExactCc':'differentExactCc';
 if(source.sourceId!=='autopapa_georgia_open'||fact?.status!=='ambiguous'||fact.source!=='autopapa_listing_card_engine'
  ||fact.value!=null||!Array.isArray(fact.rawValues)||!fact.rawValues.length||fact.rawValues.length>4)return 'noComparableLabel';
 let number,compatible=true;
 for(const value of fact.rawValues){
  const m=typeof value==='string'&&value.length<=20&&/^([0-9]|1[0-9])(?:[.,](\d{1,2}))?\s*l$/i.exec(value.trim());
  if(!m)return 'noComparableLabel';
  const digits=m[2]??'',scale=10**digits.length,units=Number(m[1]+digits);
  if(!units||number!==undefined&&number!==units/scale)return 'noComparableLabel';
  number=units/scale;
  if(Math.round(cc*scale/1000)!==units)compatible=false;
 }
 return compatible?'priorCcWithinLabel':'priorCcOutsideLabel';
}
function included(row){
 const flags=[];
 for(const field of fields){
  const current=row.source[field],old=row.previous[field],param=row.parameters?.[field];
  if(known(current)&&known(old)&&old!==current)flags.push('changed_'+field);
  if(known(current)&&!known(old))flags.push('absent_'+field);
  if(known(current)&&known(param)&&param!==current)flags.push('parameter_'+field);
  if(!known(current)&&known(old)&&['engineCc','powerHp','drive'].includes(field))flags.push('extra_'+field);
 }
 if(row.source.operational?.semanticEvidence?.engineCc?.status==='ambiguous'&&known(row.previous.engineCc))
  flags.push('nominalWithPriorCc');
 if(row.rate?.sourcePrice!=null&&row.rate.sourcePrice!==row.source.sourcePrice)flags.push('ratePriceConflict');
 if(row.rate?.currency!=null&&row.rate.currency!==row.source.sourceCurrency)flags.push('rateCurrencyConflict');
 return flags;
}
const add=(stats,key)=>{stats[key]=(stats[key]??0)+1;};
export function pairTotals(){
 const result={rows:0,oldPriced:0,newPriced:0,both:0,gained:0,lost:0,neither:0,
  changedBase:0,changedCity:0,lostByRoute:{},lostByReview:{},lostEvidence:{},lostWithoutReview:0,
  lostDisplacement:{},unreviewedByRoute:{},unreviewedEvidence:{},samples:{}};
 return {result,record(row){
  const {previous,source,oldRoute,newRoute,oldBase,newBase,oldCity,newCity,review}=row;
  need(previous.id&&['id','sourceId','sourceOfferId','market'].every(k=>previous[k]===source[k])&&source.market==='georgia','identity');
  for(const [route,base,city] of [[oldRoute,oldBase,oldCity],[newRoute,newBase,newCity]])
   need(routes.includes(route)&&(route==='none'?base===null&&city===null:
    Number.isFinite(base)&&base>0&&Number.isFinite(city)&&city>0),'quote');
  result.rows++;
  const prior=oldRoute!=='none',current=newRoute!=='none';
  if(prior)result.oldPriced++;
  if(current)result.newPriced++;
  const state=prior?(current?'both':'lost'):(current?'gained':'neither');
  result[state]++;
  const evidence=included(row);
  if(state==='both'){
   if(oldBase!==newBase)result.changedBase++;
   if(oldCity!==newCity)result.changedCity++;
  }
  if(state==='lost'){
   add(result.lostByRoute,oldRoute);
   const displacement=priorDisplacement(row);
   add(result.lostDisplacement,displacement);
   for(const reason of evidence)add(result.lostEvidence,reason);
   let reviewed=false;
   for(const stage of ['active_business','saved_scenario','saved_draft','seller_preview','knowledge','management_scenario']){
    const reasons=review[stage];
    if(!Array.isArray(reasons)||!reasons.length)continue;
    reviewed=true;add(result.lostByReview,stage);
    for(const field of [...fields,'powerSafety','powerUnits','fuelSafety','scenarioEvidence'])
     if(reasons.includes(field))add(result.lostByReview,stage+'_'+field);
   }
   if(!reviewed){
    result.lostWithoutReview++;
    add(result.unreviewedByRoute,oldRoute);
    for(const reason of [displacement,...evidence])add(result.unreviewedEvidence,reason);
   }
  }
  if(source.sourceId==='autopapa_georgia_open'&&['900410','913483','951653'].includes(source.sourceOfferId))
   result.samples[source.sourceOfferId]={oldRoute,newRoute,state,evidence};
 }};
}

// Only selected routes and aggregate counters leave the runner. The previous
// calculation is a control, never a source of parameters for the new one.
export function compareDatabase(filename,expectedRows,expectedPriced,visit){
 const db=new DatabaseSync(filename,{readOnly:true,allowExtension:false});
 try{
  const totals=pairTotals();
  const q=db.prepare('SELECT full_json,full_sha256,prices_gzip,sha256 FROM offers JOIN city_ledgers USING(id) WHERE id=?');
  const quote=db.prepare('SELECT json,sha256 FROM calculations WHERE id=?');
  const seen=new Set();
  visit((source,newRoute,ledger,review)=>{
   need(!seen.has(source.id),'duplicate');seen.add(source.id);
   const row=q.get(source.id),stored=quote.get(source.id);
   need(row&&hash(row.full_json)===row.full_sha256&&(!stored||hash(stored.json)===stored.sha256),'control');
   const bytes=gunzipSync(row.prices_gzip);
   need(hash(bytes)===row.sha256,'ledger');
   const previous=JSON.parse(row.full_json),oldLedger=JSON.parse(bytes),old=stored?JSON.parse(stored.json):null;
   need(stored?old.calculation.totalRub===oldLedger.baseRub&&old.path!=='none':oldLedger.baseRub===null,'total');
   totals.record({source,previous,review,newRoute,oldRoute:stored?old.path:'none',parameters:old?.parameters,
    rate:old?.calculation.currencyRate,oldBase:oldLedger.baseRub,newBase:ledger.baseRub,
    oldCity:oldLedger.values['Новокузнецк'],newCity:ledger.values['Новокузнецк']});
  });
  need(seen.size===expectedRows&&db.prepare('SELECT count(*) n FROM offers').get().n===expectedRows&&
   db.prepare('SELECT count(*) n FROM calculations').get().n===totals.result.oldPriced&&totals.result.newPriced===expectedPriced,'census');
  return totals.result;
 }finally{db.close();}
}
