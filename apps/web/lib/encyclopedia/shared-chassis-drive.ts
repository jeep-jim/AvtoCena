import type {CalculationIndex} from './calculation-index';
import {japanChassisDriveMakeKey,lookupJapanChassisDrive} from './japan-chassis-drive';
import {canonicalCatalogBrand} from '../catalog/brands';
import {GREEN_CORNER_SOURCE} from '../catalog/green-corner-contract';

type Drive='awd'|'fwd'|'rwd';
type Group={make:string;model:string;year:number;chassis:string;drive?:Drive};
type Decision={drive?:Drive;blocked:boolean;reason?:'chassis_incomplete'|'chassis_conflict'|'two_wheel'|'unresolved';
 source?:'encyclopedia_chassis_drive_consensus'|'encyclopedia_official_chassis_drive'};
const text=(v:unknown)=>typeof v==='string'?v.normalize('NFKC').trim().toUpperCase():'';
const markets=new Set(['japan','china','korea','uae','europe','georgia']);
const prefix=/^(?:E|GF|TA|LA|UA|GH|ZA|ABA|CBA|DBA|DAA|DLA|LDA|LDF|LAA|ZAA|3AA|3BA|3DA|3CA|3LA|4AA|4BA|4DA|5AA|5BA|6AA|6BA|6LA|7AA|7BA|7DA|8AA|8BA)-/;
export function sharedChassisCode(raw:unknown){
 const value=text(raw).replace(prefix,'');
 // No VINs, frame numbers, approximate/prefix matches or arbitrary dash removal.
 return /^(?=.{2,16}$)[A-Z0-9]+(?: [A-Z0-9]+)?$/.test(value)&&!/^(?:0+|UNKNOWN|UNDEFINED|NONE|NULL|NA|OTHER|MODEL|SUV|SEDAN|NO DATA)$/.test(value)?value:'';
}
export function sharedOfferChassis(offer:Record<string,any>){
 const op=offer.operational;
 const input=[offer.chassisCode,op?.chassisCode,op?.raw?.chassisCode];
 if(Array.isArray(op?.sourceSpecifications?.groups))for(const section of op.sourceSpecifications.groups){
  if(Array.isArray(section?.items))for(const item of section.items){
   if(['КОД КУЗОВА','CHASSIS CODE','型式','車両型式'].includes(text(item?.name)))input.push(item.value);
  }
 }
 const codes=new Set(input.filter(v=>text(v)&&!['UNKNOWN','—','-'].includes(text(v))).map(sharedChassisCode));
 return codes.size===1?[...codes][0]:'';
}
export function sharedDriveValue(value:unknown):Drive|undefined{
 const name=text(value);
 if(['AWD','4WD','4X4','4W','FULLTIME4WD','PARTTIME4WD','ПОЛНЫЙ','ПОЛНЫЙ ПРИВОД'].includes(name))return 'awd';
 if(['FWD','FF','ПЕРЕДНИЙ','ПЕРЕДНИЙ ПРИВОД'].includes(name))return 'fwd';
 if(['RWD','FR','ЗАДНИЙ','ЗАДНИЙ ПРИВОД'].includes(name))return 'rwd';
}
const brand=(v:unknown)=>{
 const m=text(canonicalCatalogBrand(typeof v==='string'?v.trim():''));
 return /^[\p{Script=Latin}0-9 .&'()/+-]+$/u.test(m)?japanChassisDriveMakeKey(m):'';
};
const model=(v:unknown)=>text(v).replace(/[\s-]+/g,'');
const key=(v:Group)=>JSON.stringify([v.make,v.model,v.year,v.chassis]);
const groups=new WeakMap<CalculationIndex,Map<string,Group>>();
type Prepared={kind:string;version:number;manifestDigest:string;rows:Array<{
 make:string;model:string;year:number;chassisCode:string;drive:Drive|null;status:string;
}>};
const prepared=new WeakMap<CalculationIndex,Map<string,Group>>();
// The private revision is bound to the build by its checked digest. Only
// resolved groups and explicit conflict flags participate; no source rows
// or annual evidence is transferred to a different model/year.
export function bindSharedChassis(index:CalculationIndex,snapshot:Prepared){
 if(snapshot?.version!==1||snapshot.kind!=='shared-chassis-drive'||!Array.isArray(snapshot.rows))throw Error('shared_chassis_shape');
 const table=new Map<string,Group>();
 for(const row of snapshot.rows){
  if(row.status==='unknown')continue;
  const make=brand(row.make),name=model(row.model),chassis=sharedChassisCode(row.chassisCode);
  if(!make||!name||!chassis||!Number.isInteger(row.year))continue;
  const official=sharedDriveValue(lookupJapanChassisDrive(make,chassis));
  const reviewed=row.status==='encyclopedia_official_chassis_drive'&&official&&row.drive===official;
  const annual=row.status==='encyclopedia_chassis_drive_consensus'&&index.manifestDigest===snapshot.manifestDigest;
  if(!reviewed&&!annual&&row.status!=='review')continue;
  const drive=row.status==='review'?undefined:sharedDriveValue(row.drive);
  const group={make,model:name,year:row.year,chassis,drive};
  const id=key(group),old=table.get(id);
  if(!old)table.set(id,group);
  else if(old.drive!==drive)old.drive=undefined;
 }
 prepared.set(index,table);
}
// Only include supplemental entries that can change a chassis-only answer.
export function additionalChassisRisks(index:CalculationIndex){
 const rows=prepared.get(index);
 return rows?[...rows.values()].filter(row=>!row.drive||row.drive!==sharedDriveValue(lookupJapanChassisDrive(row.make,row.chassis))):[];
}
export function sharedChassisGroups(index:CalculationIndex){
 const prior=groups.get(index);
 if(prior)return prior;
 const table=new Map<string,Group>(),verified=new Set<string>();
 for(const facts of Object.values(index.models))for(const fact of facts){
  const chassis=sharedChassisCode(fact.constraints?.chassisCode);
  if(!chassis||!Number.isInteger(fact.year))continue;
  const make=brand(fact.make),name=model(fact.model);
  if(!make||!name||name==='UNKNOWN')continue;
  const source=fact.sources?.drive;
  // A reviewed relationship can cross a border. A copied listing value
  // or an observation alone is not a factory classification.
  const scoped=source?.markets?.length&&source.markets.every(m=>markets.has(m));
  const reviewed=source&&['manufacturer','official_registry','manual'].includes(source.kind)
   &&(scoped||source.kind==='manual'&&!!source.url&&!source.markets);
  const drive=reviewed&&fact.chassisDriveComplete===true?sharedDriveValue(fact.values.drive):undefined;
  const group={make,model:name,year:fact.year,chassis,drive};
  const id=key(group),previous=table.get(id);
  if(reviewed)verified.add(id);
  if(!previous)table.set(id,group);
  else if(previous.drive!==drive)previous.drive=undefined;
 }
 for(const id of table.keys())if(!verified.has(id))table.delete(id);
 groups.set(index,table);return table;
}

export function sharedChassisDecision(offer:Record<string,any>,index:CalculationIndex|null,code=sharedOfferChassis(offer)):Decision{
 if(!code)return {blocked:false,reason:'unresolved'};
 const make=brand(offer.make);
 if(!make)return {blocked:false,reason:'unresolved'};
 const identity={make,model:model(offer.model),year:offer.year,chassis:code};
 const id=key(identity);
 const group=index?sharedChassisGroups(index).get(id):undefined;
 const saved=index?prepared.get(index)?.get(id):undefined;
 if(saved&&(!saved.drive||group?.drive&&group.drive!==saved.drive))return {blocked:true,reason:'chassis_conflict'};
 const official=sharedDriveValue(lookupJapanChassisDrive(make,code));
 if(group&&!group.drive)return {blocked:true,reason:'chassis_incomplete'};
 if(group?.drive&&official&&group.drive!==official)return {blocked:true,reason:'chassis_conflict'};
 const drive=group?.drive||saved?.drive||official;
 return drive?{drive,source:group?.drive||!official?'encyclopedia_chassis_drive_consensus':'encyclopedia_official_chassis_drive',blocked:false}
  :{blocked:false,reason:'unresolved'};
}

export function isAjesDrive(offer:Record<string,any>){
 return offer.market==='japan'&&offer.sourceId==='ajes_japan_feed';
}

export function sharedDriveBlocked(offer:Record<string,any>){
 const op=offer.operational;
 const semantic=op?.semanticEvidence?.drive;
 const source=op?.sourceDriveEvidence??offer.sourceDriveEvidence;
 if([semantic,source].some(v=>v&&(v.status==='ambiguous'||v.status==='conflict'||v.reason==='driven_axle_unspecified'||v.value)))return true;
 const raw=[op?.raw?.sourceDrive,op?.sourceDrive,offer.sourceDrive,source?.rawValue,offer.trim];
 if(Array.isArray(op?.sourceSpecifications?.groups))for(const section of op.sourceSpecifications.groups){
  if(Array.isArray(section?.items))for(const item of section.items)if(['ПРИВОД','DRIVE','DRIVETRAIN','驱动方式'].includes(text(item?.name)))raw.push(item.value);
 }
 return raw.some(value=>/(?:^|[^A-Z0-9])(?:2WD|4X2|4WD|FULLTIME4WD|PARTTIME4WD|AWD|FWD|RWD|FF|FR|4X4|QUATTRO|4MATIC|XDRIVE|ПЕРЕДНИЙ|ЗАДНИЙ|ПОЛНЫЙ)(?:$|[^A-Z0-9])/u.test(text(value)));
}

// AJ has already resolved its own private listing fields. Never give a
// rejected Japan classification a second path through general pricing.
export function enrichSharedChassisDrive<T extends Record<string,any>>(offer:T,index:CalculationIndex|null):T{
 if(!markets.has(offer.market)||(offer.market==='japan'&&offer.sourceId!==GREEN_CORNER_SOURCE)||offer.drive||offer.editorialSpecifications?.drive
   ||offer.manualEditedAt||offer.calculationSnapshot?.modificationScenario||/manual|customer_input/i.test(offer.powerDataSource||''))return offer;
 const chassisCode=sharedOfferChassis(offer);
 if(!chassisCode||sharedDriveBlocked(offer))return offer;
 const decision=sharedChassisDecision(offer,index,chassisCode);
 if(!decision.drive)return offer;
 return {...offer,drive:decision.drive,operational:{...offer.operational,chassisCode,
   driveEvidence:{source:decision.source,chassisCode,indexDigest:index?.digest}}};
}
