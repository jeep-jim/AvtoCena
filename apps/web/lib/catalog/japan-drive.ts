import {japanChassisCode,japanChassisDriveMakeKey,lookupJapanChassisDrive} from '../encyclopedia/japan-chassis-drive';
import type {CalculationIndex} from '../encyclopedia/calculation-index';

type Drive='awd'|'fwd'|'rwd';
type DriveSource='existing'|'source_priv_explicit_drive'|'source_grade_explicit_drive'|'source_text_explicit_drive'
 |'encyclopedia_chassis_drive_consensus'|'encyclopedia_official_chassis_drive';
export type JapanDriveDecision={drive?:Drive;source?:DriveSource;blocked:boolean;
 reason?:'text_limit'|'text_conflict'|'chassis_conflict'|'chassis_incomplete'|'two_wheel'|'unresolved'};
export const JAPAN_DRIVE_TEXT_LIMIT=4096;
const text=(v:unknown)=>String(v??'').normalize('NFKC').trim().toUpperCase();
const chassis=japanChassisCode;
const drives:Drive[]=['awd','fwd','rwd'];
const sourceCodes:Record<Drive,string[]>={awd:['4WD','AWD','FULLTIME4WD','4W','4X4'],fwd:['FF','FWD'],rwd:['FR','RWD']};
const drive=(v:unknown):Drive|undefined=>typeof v==='string'&&v.length<=80?drives.find(key=>sourceCodes[key].includes(text(v))):undefined;
const makeIdentity=(value:unknown)=>japanChassisDriveMakeKey(value)||text(value);

// Fixed local expressions. Listing/query strings never enter a regular expression.
const left='(^|[^\\p{L}\\p{N}])',right='($|[^\\p{L}\\p{N}])';
const tokens:Record<Drive,string>={
 awd:'4WD|AWD|4X4|FULL[ -]?TIME[ -]?4WD|ALL[ -]WHEEL[ -]DRIVE|XDRIVE([0-9]{2}[A-Z]?)?|QUATTRO|4MATIC|E[ -]?(FOUR|4ORCE)|ПОЛНЫЙ[ -]ПРИВОД|(DRIVE|ПРИВОД)[ :=-]+4W',
 fwd:'FWD|FRONT[ -]WHEEL[ -]DRIVE|ПЕРЕДНИЙ[ -]ПРИВОД',
 rwd:'RWD|REAR[ -]WHEEL[ -]DRIVE|ЗАДНИЙ[ -]ПРИВОД',
};
// FF/FR remain valid supplier/grade codes, but can also be vehicle names.
// They cannot independently classify a model, title or description.
const gradeTokens:Record<Drive,string>={...tokens,fwd:tokens.fwd+'|FF',rwd:tokens.rwd+'|FR'};
const pattern=(value:string)=>left+'('+value+')'+right;
const twoPattern=pattern('2WD|4X2|TWO[ -]WHEEL[ -]DRIVE');
const allTokens=Object.values(gradeTokens).join('|');
const negativePattern=left+'(NO|NOT|NON|WITHOUT|НЕ|БЕЗ)[ -]*'
 +'((EQUIPPED|FITTED)[ -]+WITH[ -]+|(HAVE|HAS)[ -]+)?((AN?|THE|ANY)[ -]+)?('+allTokens+')'+right
 +'|'+left+'('+allTokens+')[ :=-]*((IS|ARE|WAS|WERE)[ -]+)?'
 +'(NOT([ -]AVAILABLE)?|UNAVAILABLE|ABSENT|НЕТ|ОТСУТСТВУЕТ|なし|無し|ではない)'+right;
const conditionalPattern=left+'(OPTIONAL(LY)?|POSSIBLE|AVAILABLE[ -]WITH)[ -]+('+allTokens+')'+right
 +'|'+left+'('+allTokens+')[ -]*([?]|[ -](MODELS?|VEHICLES?)([ -]|$))'
 +'|'+left+'('+allTokens+')[ ():-]+((IS|ARE|WAS|WERE|AS)[ -]+)?((AN?|THE)[ -]+)?(OPTION(AL)?|POSSIBLE|AVAILABLE)'+right;
const expression=(value:string)=>new RegExp(value,'u');
const expressions=Object.fromEntries(drives.map(value=>[value,expression(pattern(tokens[value]))])) as Record<Drive,RegExp>;
const gradeExpressions=Object.fromEntries(drives.map(value=>[value,expression(pattern(gradeTokens[value]))])) as Record<Drive,RegExp>;
const twoExpression=expression(twoPattern),negativeExpression=expression(negativePattern),conditionalExpression=expression(conditionalPattern);
type TextEvidence={drive?:Drive;twoWheel:boolean;blocked:boolean;overLimit:boolean};
function evidence(values:unknown[],sourceFields:unknown[]=[]):TextEvidence{
 const bounded=new Map<string,boolean>();
 for(const [fields,sourceCodes] of [[values,false],[sourceFields,true]] as const)for(const value of fields){
  if(typeof value!=='string')continue;
  if(value.length>JAPAN_DRIVE_TEXT_LIMIT)return {twoWheel:false,blocked:true,overLimit:true};
  if(!value.trim())continue;
  const normalized=text(value);bounded.set(normalized,sourceCodes||bounded.get(normalized)===true);
 }
 const joined=[...bounded.keys()].join(' ');
 if(joined.length>JAPAN_DRIVE_TEXT_LIMIT)return {twoWheel:false,blocked:true,overLimit:true};
 // Do not manufacture a marked assertion by joining unrelated source fields.
 const selected=drives.filter(value=>[...bounded].some(([field,sourceCodes])=>(sourceCodes?gradeExpressions:expressions)[value].test(field)));
 const twoWheel=[...bounded.keys()].some(field=>twoExpression.test(field));
 const blocked=[...bounded.keys()].some(field=>negativeExpression.test(field)||conditionalExpression.test(field))||selected.length>1||twoWheel&&selected.includes('awd');
 return {drive:blocked?undefined:selected[0],twoWheel,blocked,overLimit:false};
}
/** An explicit assertion, not an equipment name or an unresolved 2WD label. */
export function explicitJapanDrive(value:unknown){return evidence([],[value]).drive;}
function listingText(offer:Record<string,any>){
 const operational=offer.operational,raw=operational?.raw;
 return [offer.model,offer.sourceTitle,offer.sourceDescription,offer.description,offer.info,
  operational?.sourceTitle,operational?.sourceDescription,raw?.sourceTitle,raw?.title,raw?.name,
  raw?.sourceDescription,raw?.description,raw?.info];
}

type Group={make:string;model:string;year:number;chassis:string;drive?:Drive};
const cache=new WeakMap<CalculationIndex,Group[]>();
export function japanDriveGroups(index:CalculationIndex|null=null):Group[]{
 if(!index)return [];const cached=cache.get(index);if(cached)return cached;
 const grouped=new Map<string,{group:Group;values:Array<Drive|undefined>;japan:boolean}>();
 for(const facts of Object.values(index.models))for(const fact of facts){
  const code=chassis(fact.constraints.chassisCode);
  if(!fact.make||!fact.model||!code||!Number.isInteger(fact.year))continue;
  const group={make:makeIdentity(fact.make),model:text(fact.model),year:fact.year,chassis:code};
  const key=JSON.stringify(group),entry=grouped.get(key)||{group,values:[],japan:false};
  const markets=fact.sources.drive?.markets;
  const japan=Array.isArray(markets)&&markets.includes('japan');
  entry.japan ||= japan;
  entry.values.push(japan&&fact.chassisDriveComplete===true?drive(fact.values.drive):undefined);
  grouped.set(key,entry);
 }
 // Foreign-only groups cannot describe Japan. A Japanese group with an
 // undocumented sibling is relevant but cannot prove a drive.
 const groups=[...grouped.values()].filter(value=>value.japan).map(({group,values})=>({
  ...group,drive:values.every(value=>value&&value===values[0])?values[0]:undefined,
 }));
 cache.set(index,groups);return groups;
}
/** Optional source text participates in the same bounded decision without
 * becoming part of the offer or its public/client serialization. */
export function resolveJapanDrive(offer:Record<string,any>,index:CalculationIndex|null=null,sourceText?:unknown):JapanDriveDecision{
 if(offer.market!=='japan')return {blocked:false,reason:'unresolved'};
 if(offer.drive||offer.editorialSpecifications?.drive)return {drive:drive(offer.drive||offer.editorialSpecifications.drive),source:'existing',blocked:false};
 const supplied=offer.operational?.raw?.sourceDrive??offer.sourceDrive;
 const source=drive(supplied);
 if(source)return {drive:source,source:'source_priv_explicit_drive',blocked:false};
 const explicit=evidence([...listingText(offer),sourceText],[supplied,offer.trim]);
 if(explicit.blocked)return {blocked:true,reason:explicit.overLimit?'text_limit':'text_conflict'};
 if(explicit.drive)return {drive:explicit.drive,source:explicitJapanDrive(offer.trim)===explicit.drive?'source_grade_explicit_drive':'source_text_explicit_drive',blocked:false};
 const code=chassis(offer.chassisCode||offer.operational?.chassisCode||offer.operational?.raw?.chassisCode);
 const group=japanDriveGroups(index).find(value=>value.make===makeIdentity(offer.make)&&value.model===text(offer.model)&&value.year===offer.year&&value.chassis===code);
 const registry=lookupJapanChassisDrive(offer.make,code) as Drive|undefined;
 if(group&&!group.drive)return {blocked:true,reason:'chassis_incomplete'};
 if(group?.drive&&registry&&group.drive!==registry)return {blocked:true,reason:'chassis_conflict'};
 const resolved=group?.drive||registry;
 if(resolved==='awd'&&explicit.twoWheel)return {blocked:true,reason:'two_wheel'};
 return resolved?{drive:resolved,source:group?.drive?'encyclopedia_chassis_drive_consensus':'encyclopedia_official_chassis_drive',blocked:false}
  :{blocked:false,reason:'unresolved'};
}
export function enrichJapanDrive<T extends Record<string,any>>(offer:T,index:CalculationIndex|null=null,sourceText?:unknown):T{
 if(offer.market!=='japan'||offer.drive||offer.editorialSpecifications?.drive)return offer;
 const decision=resolveJapanDrive(offer,index,sourceText);
 if(!decision.drive)return offer;
 const code=chassis(offer.chassisCode||offer.operational?.chassisCode||offer.operational?.raw?.chassisCode);
 return {...offer,drive:decision.drive,operational:{...offer.operational,driveEvidence:{source:decision.source,
  indexDigest:decision.source?.startsWith('encyclopedia_')?index?.digest:undefined,chassisCode:code||undefined}}};
}

/** A bounded discovery predicate, not the final drivetrain classification.
 * Registry and annual proofs are applied locally before the visible page. Their
 * complete corpus must not be serialized into the supplier's bounded GET URL.
 * Unknown source drive stays a candidate, including description-only evidence.
 * Source counts therefore remain an upper bound, never an exact drive count.
 */
export function japanDriveSql(selection:string,_index:CalculationIndex|null=null){
 if(typeof selection!=='string'||selection.split('|').length>20)throw Error('ajes_invalid_query');
 const selected=[...new Set(selection.split('|'))] as Drive[];
 if(!selected.length||selected.some(value=>!drives.includes(value)))throw Error('ajes_invalid_query');
 const selectedCodes=selected.flatMap(value=>sourceCodes[value]).map(value=>`'${value}'`).join(',');
 const knownCodes=[...Object.values(sourceCodes).flat(),...(selected.length===1&&selected[0]==='awd'?['2WD','4X2']:[])].map(value=>`'${value}'`).join(',');
 // Only structured PRIV is authoritative here. Text/registry decisions happen
 // locally. Keep the supplier predicate to plain comparisons; unrecognised
 // case/space variants remain candidates for the existing local normalization.
 // 2WD/4X2 exclude AWD alone but never become a guessed FWD/RWD classification.
 return `(priv in (${selectedCodes}) or priv is null or priv not in (${knownCodes}))`;
}
