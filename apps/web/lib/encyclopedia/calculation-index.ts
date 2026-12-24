import chassisRevision from './shared-chassis-revision.json';
import {bindSharedChassis,enrichSharedChassisDrive,sharedChassisCode,sharedChassisDecision,sharedOfferChassis,sharedDriveBlocked,isAjesDrive} from './shared-chassis-drive';
import {georgiaPreparedOfferGuard} from '../catalog/georgia-prepared-guard';
import {greenPreparedOfferGuard} from '../catalog/green-prepared-guard';
import {applyAstraPower30,astraPower30FactsForKey} from './astra-power30';
import {isOwnerConfirmedEvidence} from './owner-evidence.mjs';
import {hasEncyclopediaCalculationEvidence,calculationSourceIdentity,conflictingVehicleEvidence,compatibleAutoPapaVolume} from './calculation-evidence';
export {hasEncyclopediaCalculationEvidence} from './calculation-evidence';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {getDataRoot} from '../data';
import {canonicalCatalogBrand} from '../catalog/brands';
import {retainedReferenceSources} from './reference-evidence';

// Immutable, privately prepared release data. No storage/network reads on lookup.
export const CALCULATION_INDEX_PATH='knowledge/encyclopedia/calculation-v1.json';
export const factFields=['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw','transmission','drive','bodyType','engineCode','grossVehicleWeightKg'] as const;
type Field=typeof factFields[number];
type Source={kind:'manufacturer'|'official_registry'|'manual'|'owner_reference';url?:string;batchId?:string;markets?:string[];
 reusedFromIndex?:string;modelId?:string;variantId?:string;revision?:string};
const evidenceMarkets=new Set(['japan','china','korea','uae','europe','georgia']);
export type CalculationFact={make?:string;model?:string;chassisDriveComplete?:boolean;modelId:string;variantId:string;revision:string;year:number;trims:string[];constraints:Record<string,any>;values:Partial<Record<Field,any>>;sources:Partial<Record<Field,Source>>};
export type CalculationIndex={version:1;digest:string;manifestDigest:string;createdAt:string;models:Record<string,CalculationFact[]>};
export const token=(v:unknown)=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
export const modelKey=(make:unknown,model:unknown)=>`${token(canonicalCatalogBrand(String(make||'')))}:${token(model)}`;
export const checksum=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const exists=(v:any)=>v!==undefined&&v!==null&&v!==''&&v!==0&&token(v)!=='unknown';
function normalized(field:string,value:any):any{
 const t=token(value);
 if(field==='fuel')return ({gasoline:'petrol',бензин:'petrol',дизель:'diesel',электро:'electric'} as any)[t]||t;
 if(field==='powertrainKind')return ({ice:'combustion',bev:'electric',hev:'other_hybrid',phev:'other_hybrid',erev:'series_hybrid',reev:'series_hybrid',otherhybrid:'other_hybrid',serieshybrid:'series_hybrid'} as any)[t]||t;
 if(field==='drive')return ({'4wd':'awd','4x4':'awd',полный:'awd',передний:'fwd',задний:'rwd'} as any)[t]||t;
 if(field==='transmission')return ({at:'automatic',автомат:'automatic',механика:'manual',mt:'manual',robot:'dct',робот:'dct',вариатор:'cvt'} as any)[t]||t;
 if(field==='bodyType')return ({седан:'sedan',saloon:'sedan',estate:'wagon',универсал:'wagon',crossover:'suv',кроссовер:'suv',хэтчбек:'hatchback'} as any)[t]||t;
 return typeof value==='number'?value:t;
}
export {normalized as normalizeCalculationFactValue};
function same(field:string,a:any,b:any){
 if(['powerHp','powerKw','icePowerKw'].includes(field))return Math.abs(Number(a)-Number(b))<= (field==='powerHp'?1:0.74);
 return normalized(field,a)===normalized(field,b);
}
/** Research review is field-level; stale evidence never certifies a later edit. */
export function compileModelFacts(record:any,ancestors:any[]=[]):CalculationFact[]{
 const out:CalculationFact[]=[];
 for(const v of record.variants||[]){
  if(!Number.isInteger(v.year))continue;
  const values:any={},sources:any={},trims=new Set<string>(token(v.trim)?[token(v.trim)]:[]);
  const evidence=[...(v.researchEvidenceHistory||[]),v.researchEvidence].filter(Boolean).reverse();
  const identityTrims=new Set([v.trim]);
  const retainedReferences:any={};
  for(const e of evidence){
   if(!(['manufacturer','official_registry'].includes(e.source?.type)||isOwnerConfirmedEvidence(e.source))||!/^https:\/\//.test(e.source?.url||''))continue;
   if(e.checkedIdentity?.make!==record.make||e.checkedIdentity?.model!==record.model||e.checkedIdentity?.year!==v.year||!identityTrims.has(e.checkedIdentity?.trim))continue;
   if(e.originalTrim)identityTrims.add(e.originalTrim);
   const snapshot=e.ownerReferenceSnapshot;
   if(snapshot?.markets?.some((m:string)=>m==='china'||m==='europe'))for(const field of factFields){
    if(field!=='power30MinKw'&&exists(v[field])&&JSON.stringify(snapshot.values?.[field])===JSON.stringify(v[field]))retainedReferences[field]={kind:'owner_reference',markets:snapshot.markets.filter((m:string)=>m==='china'||m==='europe')};
   }
   for(const field of factFields)if(!sources[field]&&e.fields?.includes(field)&&exists(v[field])&&JSON.stringify(v[field])===JSON.stringify(e.values?.[field])){
    if(field==='power30MinKw'&&!(isOwnerConfirmedEvidence(e.source)||e.source.certificationDocument))continue;
    const markets=field==='drive'?e.source.markets:undefined;
    const scoped=Array.isArray(markets)&&markets.length>0&&markets.length<=evidenceMarkets.size
     &&new Set(markets).size===markets.length&&markets.every((market:unknown)=>typeof market==='string'&&evidenceMarkets.has(market));
    values[field]=v[field];sources[field]={kind:isOwnerConfirmedEvidence(e.source)?'manual':e.source.type,url:e.source.url,batchId:e.batchId,
     ...(scoped?{markets:[...markets]}:{})};
   }
   if(e.originalTrim)trims.add(token(e.originalTrim));
  }
  // Recover only unchanged observations along the immutable revision chain.
  // A manual edit or unproved identity change ends that chain.
  let child=v;
  let unchanged=factFields.filter(f=>f!=='power30MinKw'&&exists(v[f]));
  if(v.status==='review'&&v.researchEvidence)for(const parent of ancestors){
   if(parent.id!==record.id||parent.make!==record.make||parent.model!==record.model)break;
   const prior=parent.variants?.find((p:any)=>p.id===v.id);
   if(!prior||prior.year!==v.year)break;
   const e=child.researchEvidence;
   if(child.status!=='observed'&&!(child.status==='review'&&e))break;
   if(prior.trim!==child.trim&&!(e?.originalTrim===prior.trim&&e?.checkedIdentity?.trim===child.trim&&['manufacturer','official_registry'].includes(e?.source?.type)))break;
   unchanged=unchanged.filter(f=>JSON.stringify(child[f])===JSON.stringify(prior[f]));
   if(prior.status==='observed'){
    const markets=(prior.markets||[]).filter((m:string)=>m==='china'||m==='europe');
    if(markets.length)for(const field of unchanged)retainedReferences[field]={kind:'owner_reference',markets};
    break;
   }
   child=prior;
  }
  const reference=v.status==='observed'&&(v.markets||[]).some((m:string)=>m==='china'||m==='europe');
  const reused=retainedReferenceSources(record,v);
  for(const field of factFields){
   if(sources[field]||!exists(v[field]))continue;
   if(v.status==='verified'&&/^https?:\/\//.test(v.sourceUrl||'')){
    values[field]=v[field];sources[field]={kind:'manual',url:v.sourceUrl};
   }else if(reused[field]){
    values[field]=v[field];sources[field]=reused[field];
   }else if(retainedReferences[field]){
    values[field]=v[field];sources[field]=retainedReferences[field];
   }else if(reference&&field!=='power30MinKw'){
    values[field]=v[field];sources[field]={kind:'owner_reference',markets:v.markets.filter((m:string)=>m==='china'||m==='europe')};
   }
  }
  if(!Object.keys(values).length)continue;
  out.push({make:record.make,model:record.model,modelId:record.id,variantId:v.id,revision:record.revision,year:v.year,trims:[...trims],
   constraints:Object.fromEntries([...factFields,'generation','chassisCode'].filter(f=>exists(v[f])).map(f=>[f,v[f]])),values,sources});
 }
 // A code shared by an undocumented sibling must not become a drive proof.
 const code=(v:any)=>sharedChassisCode(v)||token(v);
 const byId=new Map(out.map(f=>[f.variantId,f]));
 const groups=new Map<string,boolean>();
 for(const v of record.variants||[]){
  if(!v.chassisCode||!Number.isInteger(v.year))continue;
  const key=v.year+':'+code(v.chassisCode);
  groups.set(key,(groups.get(key)??true)&&exists(byId.get(v.id)?.values.drive));
 }
 for(const fact of out)if(fact.constraints.chassisCode)fact.chassisDriveComplete=groups.get(fact.year+':'+code(fact.constraints.chassisCode))===true;
 return out;
}
let bundled:CalculationIndex|null|undefined;
export function readCalculationIndex(){
 if(bundled!==undefined)return bundled;
 try{
  const raw=JSON.parse(fs.readFileSync(path.join(getDataRoot(),CALCULATION_INDEX_PATH),'utf8'));
  if(raw.version!==1||raw.digest!==checksum(raw.models))throw Error('encyclopedia_calculation_index_invalid');
  // Keep private data server-side. This read happens at most once for a
  // release, alongside its immutable calculation index, never per offer.
  const chassisFile=path.join(getDataRoot(),'knowledge/encyclopedia/shared-chassis-'+chassisRevision.sha256+'.json');
  if(fs.existsSync(chassisFile)){
   const snapshot=JSON.parse(fs.readFileSync(chassisFile,'utf8'));
   if(checksum(snapshot)!==chassisRevision.sha256)throw Error('shared_chassis_digest_invalid');
   bindSharedChassis(raw,snapshot);
  }
  bundled=raw;
 }catch(e:any){if(e.code!=='ENOENT')throw e;bundled=null;}
 return bundled;
}
export function resetCalculationIndexForTests(){bundled=undefined;}
/** mobile.de's Limousine category does not distinguish a sedan from a hatchback.
 * An exact, independently reviewed factory body can resolve that empty bucket;
 * other ambiguous values and actual source contradictions remain blocked. */
function resolvesCoarseMobileBody(offer:any,evidence:any,entries:CalculationFact[]){
 return offer.sourceId==='mobile_de_open'&&!exists(offer.bodyType)&&!exists(evidence?.value)
  &&/^mobile\.de consumer (?:SRP|SRP\/VIP) category$/.test(evidence?.source||'')
  &&Array.isArray(evidence?.rawValues)&&evidence.rawValues.length>0&&evidence.rawValues.length<=8
  &&evidence.rawValues.every((value:unknown)=>typeof value==='string'&&/^limousine(?:,\s*(?:gebrauchtfahrzeug|jahreswagen|neufahrzeug|tageszulassung|vorführfahrzeug))?$/i.test(value.trim()))
  &&entries.every(c=>c.sources.bodyType?.kind==='manufacturer'&&/^https:\/\//.test(c.sources.bodyType.url||'')&&Boolean(c.sources.bodyType.batchId));
}
function resolvesRoundedAutoPapaVolume(offer:any,evidence:any,entries:CalculationFact[]){
 if(offer.sourceId!=='autopapa_georgia_open'||exists(offer.engineCc)||exists(evidence?.value)||evidence?.source!=='autopapa_listing_card_engine')return false;
 const raw=evidence.rawValues;
 return Array.isArray(raw)&&raw.length>0&&raw.length<=4&&entries.every(c=>c.sources.engineCc?.kind==='manufacturer'&&Boolean(c.sources.engineCc.batchId))
  &&raw.every((v:unknown)=>{const m=String(v).trim().match(/^(\d{1,2})[.,](\d{1,2})\s*l$/i);if(!m)return false;
   const cc=Number(m[1]+'.'+m[2])*1000,rounding=500/10**m[2].length;
   return entries.every(c=>Math.abs(Number(c.values.engineCc)-cc)<=rounding);
  });
}
// Negative checks only. A decimal listing label cannot prove displacement.
// Compare metric hp with kW only for the same conventional engine. Hybrid
// system output, certified 30-minute output and ICE-only power are distinct.
function compatibleEngineFacts(row:Record<string,any>,v:CalculationFact){
 if(!compatibleAutoPapaVolume(row,v.constraints.engineCc??v.values.engineCc))return false;
 const kind=row.powertrainKind??v.constraints.powertrainKind;
 const ordinary=exists(kind)?normalized('powertrainKind',kind)==='combustion'
  :['petrol','diesel','lpg','cng'].includes(normalized('fuel',row.fuel??v.constraints.fuel));
 if(!ordinary)return true;
 const hp=[row.powerHp,v.constraints.powerHp??v.values.powerHp].filter(exists);
 const kw=[row.powerKw,v.constraints.powerKw??v.values.powerKw].filter(exists);
 return hp.every(h=>kw.every(k=>Math.abs(Number(h)*0.73549875-Number(k))<=0.5));
}

// A recipient rebuilt by planReferenceReuse can appear alongside its donor.
// Collapse only fully attributed copies of a single, still present original.
function singleModification(rows:CalculationFact[]){
 if(rows.length===1)return Boolean(rows[0].modelId&&rows[0].variantId);
 const originals=rows.filter(row=>!Object.values(row.sources).some(source=>source?.reusedFromIndex));
 if(originals.length!==1)return false;
 const [original]=originals;
 if(!original.modelId||!original.variantId||!original.revision)return false;
 return rows.every(row=>{
  if(row===original)return true;
  // Saving a reused record creates a new revision for every variant,
  // including the unchanged donor. The proof refers to its prior revision.
  const origin=Object.values(row.sources)[0];
  return !!origin?.revision&&(
  row.modelId===original.modelId&&row.revision===original.revision&&row.year===original.year
  &&row.trims.some(trim=>original.trims.includes(trim))
  &&Object.keys(row.constraints).length===Object.keys(original.constraints).length
  &&Object.entries(row.constraints).every(([field,value])=>value===original.constraints[field])
  &&factFields.every(field=>{
   if(row.values[field]!==original.values[field])return false;
   if(!exists(row.values[field]))return true;
   const source=row.sources[field];
   return !!source&&/^[a-f0-9]{64}$/.test(source.reusedFromIndex??'')&&source.modelId===original.modelId
    &&source.variantId===original.variantId&&source.revision===origin.revision
    &&source.reusedFromIndex===origin.reusedFromIndex;
  })
  );
 });
}

/** Exact modification/year, hard constraints, and per-field unanimity. No score winner. */
function applyAnnualEncyclopediaCalculation<T extends Record<string,any>>(offer:T,index=readCalculationIndex(),options:{technicalIdentity?:boolean;specificationIdentity?:boolean;ordinarySpecificationIdentity?:boolean}={technicalIdentity:true,specificationIdentity:true}):T{
 if(!index||!offer.make||!offer.model||!Number.isInteger(offer.year)||(!offer.trim&&!options.technicalIdentity&&!options.specificationIdentity))return offer;
 if(/customer_input|manual/i.test(offer.powerDataSource||'')||offer.calculationSnapshot?.modificationScenario)return offer;
 const previous=offer.operational?.encyclopediaCalculation||offer.encyclopediaCalculation;
 // A source correction invalidates the match even when the annual index did
 // not change. An invalid match cannot certify anything, but we still need
 // its field list to retire remaining inferred siblings before rematching.
 const intact=hasEncyclopediaCalculationEvidence(offer);
 if(intact&&previous.indexDigest===index.digest)return offer;
 const tracked=previous?.version===1&&typeof offer.id==='string'&&offer.id.length>0
  &&previous.sourceIdentity===calculationSourceIdentity(offer)&&typeof previous.indexDigest==='string'&&previous.indexDigest.length>0
  &&previous.values&&Object.keys(previous.values).length>0&&Object.keys(previous.values).every(k=>factFields.includes(k as Field))
  &&Array.isArray(previous.filledFields??[])&&(previous.filledFields??[]).every((k:unknown)=>typeof k==='string'&&Object.hasOwn(previous.values,k));
 if(tracked){
  // Retire only values inserted by the previous index, never later manual edits.
  const fresh:any={...offer,operational:{...offer.operational,semanticEvidence:{...offer.operational?.semanticEvidence}}};
  for(const field of previous.filledFields||[]){
   if(fresh[field]!==previous.values[field])continue;
   const fact=fresh.operational.semanticEvidence[field];
   // A later supplier observation may confirm the same value. Keep only
   // independently attributed facts, never a copy of the retired index.
   const direct=typeof fact?.source==='string'&&fact.source.length>0&&!fact.source.startsWith('permanent_encyclopedia:')
    &&(fact.source===offer.sourceId||offer.sourceId==='autopapa_georgia_open'&&fact.source==='autopapa_saved_detail');
   if(direct&&['exact','verified'].includes(fact.status)&&fact.value===fresh[field]&&exists(fact.value)
     &&Array.isArray(fact.rawValues)&&fact.rawValues.length>0)continue;
   delete fresh[field];
  }
  const refinement=offer.operational?.encyclopediaPowertrainRefinement;
  if(refinement?.indexDigest===previous.indexDigest&&refinement.sourceIdentity===calculationSourceIdentity(offer)&&offer.powertrainKind===refinement.kind){
   fresh.powertrainKind=refinement.originalKind;
   delete fresh.operational.encyclopediaPowertrainRefinement;
  }
  for(const field of Object.keys(previous.values))if(fresh.operational.semanticEvidence[field]?.source===`permanent_encyclopedia:${previous.indexDigest}`){
   const original=fresh.operational.semanticEvidence[field].resolvedSourceEvidence;
   if(original&&fresh[field]==null)fresh.operational.semanticEvidence[field]=original;else delete fresh.operational.semanticEvidence[field];
  }
  if(refinement?.indexDigest===previous.indexDigest&&refinement.sourceIdentity===calculationSourceIdentity(offer)&&refinement.originalFuelEvidence&&!fresh.operational.semanticEvidence.fuel)fresh.operational.semanticEvidence.fuel=refinement.originalFuelEvidence;
  delete fresh.operational.encyclopediaCalculation;delete fresh.encyclopediaCalculation;
  const priceInputs=['engineCc','powerHp','powerKw','icePowerKw','power30MinKw','fuel','powertrainKind','grossVehicleWeightKg'];
  if(!intact||previous.filledFields?.some((f:string)=>priceInputs.includes(f))){
   // A retired variant must also lose its in-memory overlay. Otherwise
   // calculatedCatalogPrice falls back to the old total and the card can
   // restore the old engine, drive and exchange rate over supplier facts.
   fresh.savedCalculationPreview=undefined;
   fresh.previousTotalRub=null;fresh.priceDeltaRub=null;fresh.priceChangedAt=undefined;
   fresh.totalRub=null;fresh.publicVisibleRub=undefined;fresh.publicSpecificationVerified=false;
   fresh.calculationSnapshot=undefined;fresh.catalogPricingMode='seller';
   fresh.deliveredCalculationPreview=undefined;
   fresh.japanDeliveredPreview=undefined;
   fresh.calculationStatus='needs_data';
  }
  if(fresh.powerDataSource===`permanent_encyclopedia:${previous.indexDigest}`){delete fresh.powerDataSource;delete fresh.powerDataConfidence;}
  offer=fresh;
 }
 if(conflictingVehicleEvidence(offer))return offer;
 const refinementBase=offer;if(options.specificationIdentity)offer=refineUnattestedHybridKind(offer,index);const kindRefined=offer!==refinementBase;
 const trim=token(offer.trim);
 const identity={...offer,chassisCode:offer.chassisCode||offer.operational?.chassisCode};
 const annual=(index.models[modelKey(offer.make,offer.model)]||[]).filter(v=>v.year===offer.year);
 // Aleado sometimes omits the Japanese emissions prefix. Never collapse two
 // different explicit prefixes, and require independent fuel and volume evidence.
 const agrees=(v:CalculationFact,f:string,value:any)=>{
  if(same(f,identity[f],value))return true;
  if(f!=='chassisCode'||offer.sourceId!=='aleado_japan'||offer.market!=='japan'
    ||!['petrol','diesel'].includes(identity.fuel)||!same('fuel',identity.fuel,v.constraints.fuel)
    ||!Number(identity.engineCc)||!same('engineCc',identity.engineCc,v.constraints.engineCc))return false;
  const a=String(identity.chassisCode).normalize('NFKC').toUpperCase().trim();
  const b=String(value).normalize('NFKC').toUpperCase().trim();
  const bare=(s:string)=>s.match(/^(?:DBA|ABA|HBD|EBD|[357]BA|[35]BD|3DA)-([A-Z0-9]{3,10})$/)?.[1];
  return bare(a)===b||bare(b)===a;
 };
 const roundedJapanVolume=(v:CalculationFact,f:string,value:any)=>options.technicalIdentity&&f==='engineCc'&&offer.market==='japan'
  &&exists(identity.chassisCode)&&same('chassisCode',identity.chassisCode,v.constraints.chassisCode)
  &&Number(identity.engineCc)%100===0&&Math.abs(Number(identity.engineCc)-Number(value))<=25;
 const nonConflicting=(v:CalculationFact)=>compatibleEngineFacts(identity,v)&&Object.entries(v.constraints).every(([f,value])=>!exists(identity[f])||agrees(v,f,value)||roundedJapanVolume(v,f,value));
 const compatible=(v:CalculationFact)=>nonConflicting(v)
  &&['generation','chassisCode','engineCode'].every(f=>!exists(identity[f])||exists(v.constraints[f])&&agrees(v,f,v.constraints[f]));
 const exact=annual.filter(v=>v.trims.includes(trim));
 const specificTrim=(/\d/u.test(trim)&&/[\p{L}]/u.test(trim))||identity.engineCode||identity.chassisCode;
 let candidates=specificTrim?exact.filter(compatible):[];
 let technicalMatch=false,specificationMatch=false,ordinarySpecificationMatch=false;
 // A conflicting equipment name cannot block an independently matching
 // technical code. Real mechanical contradictions still exclude the donor.
 if(options.technicalIdentity&&!candidates.length&&(exists(identity.chassisCode)||exists(identity.engineCode))){
  candidates=annual.filter(v=>compatible(v)&&['chassisCode','engineCode'].some(f=>exists(identity[f])&&exists(v.constraints[f])&&agrees(v,f,v.constraints[f])));
  technicalMatch=candidates.length>0;
 }
 // Specification consensus: independent known mechanical anchors,
 // same annual model, and every compatible candidate retained for unanimity.
 if(options.specificationIdentity&&!candidates.length){
  const power=(v:any)=>Number(v.powerKw)||(Number(v.powerHp)*0.73549875);
  const strong=(v:CalculationFact)=>{
   const x=v.values;
   if(!exists(identity.fuel)||!exists(x.fuel)||!same('fuel',identity.fuel,x.fuel))return false;
   if(exists(identity.powertrainKind)&&(!exists(x.powertrainKind)||!same('powertrainKind',identity.powertrainKind,x.powertrainKind)))return false;
   // Feed records often omit the redundant powertrain kind. Keep all fuel-
   // compatible candidates; any missing/divergent output still blocks that field.
   // An explicitly supplied ICE measurement must compare with ICE, never system power.
   const useIce=Number(identity.icePowerKw)>0;
   const a=useIce?Number(identity.icePowerKw):power(identity),b=useIce?Number(x.icePowerKw):power(x);
   if(!(a>0&&b>0&&Math.abs(a-b)<=0.75))return false;
   const anchor=(f:Field)=>exists(identity[f])&&exists(x[f])&&same(f,identity[f],x[f]);
   return normalized('fuel',identity.fuel)==='electric'
    ?anchor('drive')&&anchor('bodyType')
    :anchor('engineCc')&&(anchor('drive')||anchor('bodyType'));
  };
  // A source-only code is not a contradiction with an undocumented donor code.
  // Known conflicting codes are still rejected by nonConflicting. Keep incomplete
  // donors in the pool instead of dropping them to manufacture consensus.
  const pool=annual.filter(nonConflicting);
  if(pool.some(strong)){candidates=pool;specificationMatch=true;}
  else if(options.ordinarySpecificationIdentity!==false&&['petrol','diesel'].includes(normalized('fuel',identity.fuel))&&pool.some(v=>{
   const x=v.values;
   if(!exists(x.fuel)||!same('fuel',identity.fuel,x.fuel))return false;
   if(exists(identity.powertrainKind)&&(!exists(x.powertrainKind)||!same('powertrainKind',identity.powertrainKind,x.powertrainKind)))return false;
   const a=Number(identity.icePowerKw)||power(identity),b=Number(identity.icePowerKw)>0?Number(x.icePowerKw):power(x);
   const powerAnchor=a>0&&b>0&&Math.abs(a-b)<=0.75;
   const volumeAnchor=exists(identity.engineCc)&&exists(x.engineCc)&&same('engineCc',identity.engineCc,x.engineCc);
   const layoutAnchor=['drive','bodyType'].some(f=>exists(identity[f])&&exists(x[f])&&same(f,identity[f],x[f]));
   // A reviewed factory output, known gearbox and annual model may recover
   // missing displacement even when the source omitted both body and drive.
   // Unreviewed observations alone cannot open this narrower path.
   const exactFactoryOutput=Number(identity.powerHp)>0&&Number(x.powerHp)>0?Math.abs(Number(identity.powerHp)-Number(x.powerHp))<0.01:Math.abs(a-b)<0.1;
   const factoryGearboxAnchor=exactFactoryOutput&&exists(identity.transmission)&&exists(v.constraints.transmission)&&same('transmission',identity.transmission,v.constraints.transmission)
    &&v.sources.engineCc?.kind==='manufacturer'&&Boolean(v.sources.engineCc.batchId)
    &&['powerHp','powerKw','icePowerKw'].some(f=>(v.sources as any)[f]?.kind==='manufacturer'&&Boolean((v.sources as any)[f]?.batchId));
   return (powerAnchor&&(volumeAnchor||factoryGearboxAnchor))||((powerAnchor||volumeAnchor)&&layoutAnchor);
  })){
   // Missing displacement or output cannot be required to recover itself.
   // Every compatible annual variant remains in the consensus pool; this
   // narrower evidence path never transfers certified thirty-minute power.
   candidates=pool;specificationMatch=true;ordinarySpecificationMatch=true;
  }
 }
 // Matching trim and even identical output values do not select one
 // modification. Check identity before supplementing any individual field.
 if(!singleModification(candidates))return refinementBase;
 const next:any={...offer},applied:any={},provenance:any={},filledFields:string[]=[],semantic={...offer.operational?.semanticEvidence};
 for(const field of factFields){
  if(field==='drive'){
   // AJ has already checked private source fields and negative assertions.
   if(isAjesDrive(offer))continue;
   if(!exists(offer.drive)){
    if(offer.editorialSpecifications?.drive||sharedDriveBlocked(offer))continue;
    const chassis=sharedOfferChassis(offer);
    if(chassis){
     const decision=sharedChassisDecision(offer,index,chassis);
     if(decision.blocked)continue;
     // A plain chassis match has one policy in every market. The generic
     // technical bridge may use independently matching specifications but
     // must not elevate an unverified observation on the code alone.
     const corroborated=['engineCode','fuel','engineCc','powerHp','powerKw','transmission'].some(f=>
      exists(identity[f])&&candidates.every(v=>exists(v.constraints[f])&&same(f,identity[f],v.constraints[f])));
     if(technicalMatch&&!corroborated)continue;
     if(decision.drive&&candidates.some(v=>!same(field,v.values.drive,decision.drive)))continue;
    }
   }
  }
  // Certification belongs to an exact modification; a code-only bridge is not sufficient.
  if((technicalMatch||ordinarySpecificationMatch)&&field==='power30MinKw')continue;
  if(specificationMatch&&field==='power30MinKw'&&candidates.some(v=>!compatible(v)))continue;
  if(semantic[field]?.status==='conflict')continue;
  const entries=candidates.filter(c=>exists(c.values[field]));
  // A partially documented candidate remains a possible different modification.
  if(entries.length!==candidates.length)continue;
  const value=entries[0].values[field];
  if(!entries.every(c=>same(field,c.values[field],value)))continue;
  // Matching tolerances do not authorize reporting a rounded sibling as exact.
  if(['powerHp','powerKw','icePowerKw'].includes(field)&&entries.some(c=>Number(c.values[field])!==Number(value)))continue;
  const ambiguous=semantic[field]?.status==='ambiguous';
  if(ambiguous&&!(field==='bodyType'&&resolvesCoarseMobileBody(offer,semantic[field],entries))&&!(field==='engineCc'&&resolvesRoundedAutoPapaVolume(offer,semantic[field],entries)))continue;
  if(exists(next[field])&&!same(field,next[field],value))continue;
  // Matching a pre-existing measurement must not create a new supplier
  // attestation. In particular, unconfirmed legacy power remains unconfirmed.
  const existingPower=(field==='powerHp'||field==='powerKw')&&exists(offer[field]);
  if(existingPower&&Number(offer[field])!==Number(value))continue;
  if(!exists(next[field])){next[field]=['fuel','powertrainKind','drive','transmission','bodyType'].includes(field)?normalized(field,value):value;filledFields.push(field);}
  applied[field]=next[field];provenance[field]=entries.map(c=>({modelId:c.modelId,variantId:c.variantId,revision:c.revision,...c.sources[field]}));
  // A matching annual record corroborates a measurement. Keep the supplier's
  // evidence in place so retiring the index cannot erase the original proof.
  const fact=semantic[field];
  if(existingPower||(exists(offer[field])&&['exact','verified'].includes(fact?.status)&&fact.value===offer[field]))continue;
  semantic[field]={status:'exact',value:next[field],source:`permanent_encyclopedia:${index.digest}`,provenance:provenance[field],
   ...(ambiguous?{resolvedSourceEvidence:semantic[field]}:{})};
 }
 if(!Object.keys(applied).length||(kindRefined&&!applied.powertrainKind))return refinementBase;
 if(kindRefined&&!filledFields.includes('powertrainKind'))filledFields.push('powertrainKind');
 // The public power guard relies on the original provenance, including
 // rejected K Car and legacy scenario labels. Adding the other unit must
 // never silently certify a pre-existing horsepower measurement.
 const priorPower=exists(offer.powerHp)||exists(offer.powerKw);
 if((applied.powerHp||applied.powerKw)&&!priorPower&&!offer.powerDataSource){next.powerDataSource=`permanent_encyclopedia:${index.digest}`;next.powerDataConfidence=Object.values(provenance).flat().some((s:any)=>s.kind==='owner_reference')?'source_exact':'documented';}
 // A provider-owned drive (especially AJ) can veto a match even when
 // this index is forbidden to assign or attest the drive itself.
 const driveBinding=!applied.drive&&['awd','fwd','rwd'].includes(offer.drive)?{sourceDrive:offer.drive}:{};
 next.operational={...offer.operational,semanticEvidence:semantic,encyclopediaCalculation:{version:1,indexDigest:index.digest,...driveBinding,
  sourceIdentity:calculationSourceIdentity(offer),values:applied,provenance,filledFields,matchMethod:specificationMatch?'specification_consensus':technicalMatch?'technical_identity':'exact_trim'}};
 next.encyclopediaCalculation={version:1,indexDigest:index.digest,...driveBinding,sourceIdentity:calculationSourceIdentity(offer),
  values:applied,filledFields};
 return next;
}

/** Che168's bare hybrid fallback is not evidence of a parallel drivetrain.
 * Refine only an unattested default against an exact named, mechanically matching,
 * independently reviewed annual variant. Keep explicit source/manual conflicts. */
function refineUnattestedHybridKind<T extends Record<string,any>>(offer:T,index:CalculationIndex|null):T {
 const semantic=offer.operational?.semanticEvidence;
 if(!index||offer.sourceId!=='autohome_used_china_open'||offer.market!=='china'||offer.fuel!=='hybrid'||offer.powertrainKind!=='other_hybrid'
  ||!offer.trim||offer.manualEditedAt||/manual|customer_input/i.test(offer.powerDataSource||'')||offer.calculationSnapshot?.modificationScenario
  ||hasEncyclopediaCalculationEvidence(offer)||semantic?.powertrainKind
  ||semantic?.fuel?.source!=='auto_api_che168:engine_type'||semantic.fuel.status!=='exact'||semantic.fuel.value!=='hybrid')return offer;
 const rows=(index.models[modelKey(offer.make,offer.model)]||[]).filter(v=>v.year===offer.year&&v.trims.includes(token(offer.trim))
  &&Object.entries(v.constraints).every(([f,value])=>f==='powertrainKind'||!exists(offer[f])||same(f,offer[f],value)));
 if(!rows.length||!rows.every(v=>{
  const proof=v.sources.powertrainKind,x=v.values;
  return proof?.batchId&&['manufacturer','official_registry','manual'].includes(proof.kind)&&x.powertrainKind==='series_hybrid'
   &&['fuel','engineCc','drive'].every(f=>exists(offer[f])&&exists((x as any)[f])&&same(f,offer[f],(x as any)[f]))
   &&['powerHp','powerKw'].some(f=>exists(offer[f])&&exists((x as any)[f])&&same(f,offer[f],(x as any)[f]));
 }))return offer;
 return {...offer,powertrainKind:'series_hybrid',operational:{...offer.operational,encyclopediaPowertrainRefinement:{
  indexDigest:index.digest,originalKind:offer.powertrainKind,kind:'series_hybrid',
  sourceIdentity:calculationSourceIdentity(offer),originalFuelEvidence:semantic.fuel,provenance:rows.map(v=>({modelId:v.modelId,variantId:v.variantId,...v.sources.powertrainKind}))}}};
}

/** Annual facts and immutable ASTRA technical certificates have separate matching rules. */
export function applyEncyclopediaCalculation<T extends Record<string,any>>(offer:T,index:CalculationIndex|null|undefined=undefined,options:{technicalIdentity?:boolean;specificationIdentity?:boolean;ordinarySpecificationIdentity?:boolean}={technicalIdentity:true,specificationIdentity:true}):T {
 const prepared=(greenPreparedOfferGuard(offer)||georgiaPreparedOfferGuard(offer));if(prepared){prepared();return offer;}
 if(index===undefined)index=readCalculationIndex();
 const annual=applyAnnualEncyclopediaCalculation(offer,index,options);
 const calculated=index?applyAstraPower30(annual,astraPower30FactsForKey(index.models,modelKey(offer.make,offer.model)),index.digest):annual;
 return enrichSharedChassisDrive(calculated,index);
}
