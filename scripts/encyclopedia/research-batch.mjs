import {isOwnerConfirmedEvidence} from '../../apps/web/lib/encyclopedia/owner-evidence.mjs';
import {createHash,randomUUID} from 'node:crypto';
export const stable = value => JSON.stringify(value, (_,v)=>v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export const digest = value => createHash('sha256').update(stable(value)).digest('hex');
const fields = new Set(['trim','chassisCode','bodyType','fuel','powertrainKind','transmission','drive','engineCode','engineCc','powerHp','powerKw','icePowerKw','motorPeakKw','systemPowerKw','batteryKwh','grossVehicleWeightKg','power30MinKw','frontMotor30MinKw','rearMotor30MinKw','motors30MinKw']);
const literalTranslations={transmission:{'电动车单速变速箱':'Одноступенчатый редуктор'}};
const certified = new Set(['power30MinKw','frontMotor30MinKw','rearMotor30MinKw','motors30MinKw']);
const evidenceMarkets = new Set(['japan','china','korea','uae','europe','georgia']);
export function validateBatch(batch){
 if(batch.version!==1||!/^research-[a-z0-9-]+$/.test(batch.id)||!Array.isArray(batch.entries)||!batch.entries.length||batch.entries.length>64)throw Error('invalid_batch');
 const ids=new Set();
 for(const e of batch.entries){
  const id=`${e.modelId}:${e.variantId}`;
  if(ids.has(id)||! /^[a-f0-9]{24}$/.test(e.modelId)||!e.variantId||! /^[a-f0-9]{64}$/.test(e.expectedDigest))throw Error('invalid_entry_identity');ids.add(id);
  if(e.operation!==undefined&&e.operation!=='create')throw Error('invalid_operation');
  if(e.operation==='create'&&(e.expectedDigest!==digest(null)||!e.expectedRevision||e.year<2008||!['manufacturer','official_registry'].includes(e.source?.type)))throw Error('invalid_new_variant_evidence');
  // Existing annual rows may have no equipment name. Their exact ID, year,
  // original trim representation and full-record digest still bind the write.
  const validTrim=e.trim===undefined||e.trim===null||typeof e.trim==='string';
  const namedCreate=e.operation!=='create'||(typeof e.trim==='string'&&e.trim.trim().length>0);
  if(!e.make||!e.model||!validTrim||!namedCreate||!Number.isInteger(e.year)||e.year<1900||e.year>new Date().getUTCFullYear()+1)throw Error('missing_exact_identity');
  if(!e.source || !['manufacturer','official_registry','observation_translation','owner_confirmed'].includes(e.source.type)||!e.source.statement||e.source.statement.length>1200||!/^\d{4}-\d{2}-\d{2}$/.test(e.source.checkedAt))throw Error('missing_field_source');
  if(e.source.type==='owner_confirmed'&&(!isOwnerConfirmedEvidence(e.source)||e.operation==='create'))throw Error('invalid_owner_confirmation');
  const url=new URL(e.source.url);if(url.protocol!=='https:'||url.username||url.password)throw Error('invalid_source_url');
  if(e.source.markets!==undefined&&(!Array.isArray(e.source.markets)||!e.source.markets.length||e.source.markets.length>evidenceMarkets.size||new Set(e.source.markets).size!==e.source.markets.length||e.source.markets.some(m=>!evidenceMarkets.has(m))))throw Error('invalid_source_markets');
  if(!e.patch||!Object.keys(e.patch).length)throw Error('empty_patch');
  if(e.operation==='create'&&(e.patch.trim!==e.trim||!e.confirmedFields.includes('trim')||Object.keys(e.patch).some(f=>!e.confirmedFields.includes(f))))throw Error('new_variant_requires_confirmed_identity');
  for(const [field,value] of Object.entries(e.patch)){
   const translation=e.translations?.[field];
   if(!fields.has(field)||(!e.confirmedFields.includes(field)&&!translation))throw Error('unconfirmed_patch_field');
   if(translation&&(literalTranslations[field]?.[translation.from]!==value||e.confirmedFields.includes(field)))throw Error('invalid_literal_translation');
   if(e.source.type==='observation_translation'&&(!translation||e.confirmedFields.length))throw Error('translation_cannot_verify_facts');
   if(typeof value==='number'&&(!Number.isFinite(value)||value<=0||value>50000))throw Error('invalid_value');
   if(typeof value!=='number'&&typeof value!=='string')throw Error('invalid_value');
   if(typeof value==='string'&&(!value.trim()||value.length>160||/\p{Script=Han}/u.test(value)))throw Error('untranslated_value');
   if(certified.has(field)&&(!(isOwnerConfirmedEvidence(e.source)||e.source.certificationDocument)||!e.source.statement.includes('30')))throw Error('certified_power_evidence_required');
  }
 }
 return batch;
}
/** Pure plan: all source assertions have been reviewed before this function. */
export function planModelResearch(current, entries, batch, at=new Date().toISOString()){
 const changes=[],skipped=[];const variants=current.variants.map(v=>{
  const e=entries.find(e=>e.variantId===v.id);if(!e)return v;
  const already=v.researchEvidence?.batchId===batch.id&&Object.entries(e.patch).every(([k,value])=>v[k]===value);
  if(already){skipped.push({variantId:v.id,reason:'already_applied'});return v;}
  if(e.operation==='create'){skipped.push({variantId:v.id,reason:'existing_variant_not_overwritten'});return v;}
  if(Object.entries(e.translations||{}).some(([field,t])=>v[field]!==t.from)){skipped.push({variantId:v.id,reason:'translation_source_changed'});return v;}
  if(e.make!==current.make||e.model!==current.model||e.year!==v.year||e.trim!==v.trim||digest(v)!==e.expectedDigest){skipped.push({variantId:v.id,reason:'changed_since_review'});return v;}
  const notes=[v.notes,`${e.source.checkedAt}: ${e.source.statement} Источник: ${e.source.url}`].filter(Boolean).join('\n');
  if(notes.length>2000){skipped.push({variantId:v.id,reason:'notes_limit_requires_review'});return v;}
  changes.push({variantId:v.id,fields:Object.keys(e.patch)});
  return {...v,...e.patch,status:'review',notes,...(v.researchEvidence?{researchEvidenceHistory:[...(v.researchEvidenceHistory||[]),v.researchEvidence]}:{}),researchEvidence:{...(v.status==='observed'&&(v.markets||[]).some(m=>m==='china'||m==='europe')?{ownerReferenceSnapshot:{markets:v.markets.filter(m=>m==='china'||m==='europe'),values:Object.fromEntries([...fields].filter(f=>f!=='trim'&&!certified.has(f)&&v[f]!==undefined).map(f=>[f,v[f]]))}}:{}),batchId:batch.id,source:e.source,fields:e.confirmedFields,values:Object.fromEntries(Object.entries(e.patch).filter(([field])=>e.confirmedFields.includes(field))),translations:e.translations,originalTrim:v.trim,checkedIdentity:{make:current.make,model:current.model,year:v.year,trim:e.patch.trim||v.trim}}};
 });
 for(const e of entries)if(!current.variants.some(v=>v.id===e.variantId)){
  if(e.operation!=='create'){skipped.push({variantId:e.variantId,reason:'variant_missing'});continue;}
  if(e.make!==current.make||e.model!==current.model||e.expectedRevision!==current.revision){skipped.push({variantId:e.variantId,reason:'changed_since_review'});continue;}
  if(variants.some(v=>v.year===e.year&&String(v.trim||'').normalize('NFKC').toLowerCase()===e.trim.normalize('NFKC').toLowerCase()&&String(v.chassisCode||'')===String(e.patch.chassisCode||''))){skipped.push({variantId:e.variantId,reason:'duplicate_variant_identity'});continue;}
  variants.push({id:e.variantId,year:e.year,...e.patch,markets:[],observedCount:0,status:'review',sourceUrl:e.source.url,notes:`${e.source.checkedAt}: ${e.source.statement}`,researchEvidence:{batchId:batch.id,source:e.source,fields:e.confirmedFields,values:e.patch,originalTrim:e.trim,checkedIdentity:{make:current.make,model:current.model,year:e.year,trim:e.trim}}});
  changes.push({variantId:e.variantId,operation:'create',fields:Object.keys(e.patch)});
 }
 return {record:changes.length?{...current,variants,revision:randomUUID(),updatedAt:at,editedBy:'owner-authorized-encyclopedia-research'}:current,changes,skipped};
}
