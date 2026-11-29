import type {AjesSourceSelection} from './japan-source-selection';
import {pickupSourceCandidateSql} from './pickup-body';
import {heavyVehicleFamilies} from './heavy-vehicle-families';

const record=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(value);
const sourceName=(value:unknown):value is string=>typeof value==='string'&&/^[\p{L}\p{N} .+()&/_-]{1,80}$/u.test(value)&&value.trim()===value;
const powerRange=(from:unknown,to:unknown)=>[from,to].some(value=>value!==undefined)
 &&[from,to].every(value=>value===undefined||Number.isSafeInteger(value)&&Number(value)>=1&&Number(value)<=2500)
 &&(from===undefined||to===undefined||Number(from)<=Number(to));
const orderedStrings=(items:string[])=>[...new Set(items)].sort();
const encodedLength=(value:string)=>new URLSearchParams({sql:value}).toString().length;
/** A complete validated normalized set cannot fit the fixed URI reserve. */
export class JapanSourceSelectionTooLarge extends Error {
 constructor(){super('ajes_source_selection_too_large');}
}

/** Internal candidate selection only. Exact heavy family names are inexpensive
 * to exclude with the established IN grammar. Suffixed family names remain
 * candidates and are rejected by the unchanged full ajesLot/admission policy.
 * This weaker raw scope must never share the full heavy predicate's cache key. */
export function japanSourceHeavyCandidateSql():string {
 const groups=new Map<string,{makes:string[];models:readonly string[]}>();
 for(const group of heavyVehicleFamilies){
  const key=group.models.join('|'),saved=groups.get(key)||{makes:[],models:group.models};
  saved.makes.push(group.make);groups.set(key,saved);
 }
 return [...groups.values()].map(group=>`not (marka_name in (${group.makes.map(make=>`'${make}'`).join(',')}) and model_name in (${group.models.map(model=>`'${model}'`).join(',')}))`).join(' and ');
}

const exactKeys=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).every(key=>keys.includes(key));
const literal=(value:unknown)=>{if(!sourceName(value))throw Error('ajes_invalid_query');return `'${value}'`;};
function yearsSql(years:number[]):string {
 if(years.length===1)return `year=${years[0]}`;
 const list=`year in (${years.join(',')})`,range=`year>=${years[0]} and year<=${years[years.length-1]}`;
 return years[years.length-1]-years[0]===years.length-1&&range.length<list.length?range:list;
}
const any=(clauses:string[])=>clauses.length===1?clauses[0]:'('+clauses.join(' or ')+')';
const shortest=(variants:string[])=>variants.sort((a,b)=>encodedLength(a)-encodedLength(b)||a.localeCompare(b))[0];
/** Ranking metadata only: complete observed model spellings and editorial IDs.
 * It must never enter body membership or intersect the power candidate set. */
export type AjesSourceBodyPriority={version:1;models:string[];ids:string[]};
export function japanBodyPrioritySql(value:AjesSourceBodyPriority):string {
 if(!record(value)||value.version!==1||!exactKeys(value,['version','models','ids'])
  ||!Array.isArray(value.models)||value.models.some(model=>!sourceName(model))
  ||!Array.isArray(value.ids)||value.ids.some(id=>!validId(id)))throw Error('ajes_invalid_query');
 const clauses=orderedStrings(value.models).map(model=>`model_name like '%${model}%'`);
 if(value.ids.length)clauses.push(`id in (${orderedStrings(value.ids).map(id=>`'${id}'`).join(',')})`);
 return clauses.length?any(clauses):'(1=0)';
}
/** A priority partition, never body evidence or a restriction of the full
 * source selection. The complementary lane retains NULL and every other type. */
export type AjesSourceBodyPartition={version:1;registryDigest:string;chassisCodes:string[]};
export type AjesSourceBodyPartitionLane='p'|'t';
export function japanBodyPartitionSql(value:AjesSourceBodyPartition,lane:AjesSourceBodyPartitionLane):string {
 if(!record(value)||!exactKeys(value,['version','registryDigest','chassisCodes'])||value.version!==1
  ||typeof value.registryDigest!=='string'||!/^[a-f0-9]{64}$/.test(value.registryDigest)
  ||!Array.isArray(value.chassisCodes)||!value.chassisCodes.length
  ||value.chassisCodes.some(code=>typeof code!=='string'||!/^[A-Z0-9][A-Z0-9 ._-]{0,79}$/.test(code)||code.trim()!==code)
  ||!['p','t'].includes(lane))throw Error('ajes_invalid_query');
 const codes=orderedStrings(value.chassisCodes).map(code=>`'${code}'`).join(',');
 return lane==='p'?`kuzov in (${codes})`:`(kuzov is null or kuzov not in (${codes}))`;
}
type TokenYears={token:string;years:number[]};
function canonicalCohorts(rows:unknown):TokenYears[]{
 if(!Array.isArray(rows))throw Error('ajes_invalid_query');
 const grouped=new Map<string,Set<number>>();
 for(const row of rows){
  if(!record(row)||!exactKeys(row,['token','years'])||typeof row.token!=='string'||!row.token
   ||!/^[\p{L}\p{N}]+$/u.test(row.token)||row.token.normalize('NFKC').toLowerCase().replace(/ё/g,'е')!==row.token
   ||!Array.isArray(row.years)||!row.years.length||row.years.some(year=>!Number.isInteger(year)||year<2008||year>2100))throw Error('ajes_invalid_query');
  const years=grouped.get(row.token)||new Set<number>();row.years.forEach(year=>years.add(year));grouped.set(row.token,years);
 }
 return [...grouped].map(([token,years])=>({token,years:[...years].sort((a,b)=>a-b)})).sort((a,b)=>a.token.localeCompare(b.token));
}

const textOperand=(column:'id'|'model_name')=>`cast(${column} as char character set utf8mb4)`;
const nonAsciiSql=(column:'id'|'model_name')=>`length(${textOperand(column)})<>char_length(${textOperand(column)})`;
const modelAnomalySql=()=>`(model_name like '%&%' or ${nonAsciiSql('model_name')})`;
/** Fixed ASCII bytes, never supplied SQL or a guessed source spelling. Hex
 * literals are string arguments of REPLACE. Explicit UTF8 text keeps byte vs
 * character length independent of a binary column or connection character set.
 * Test the ORIGINAL text for non-ASCII before any lowercasing can hide it. */
const removeAscii=(expression:string,codes:number[])=>codes.reduce((sql,code)=>
 `replace(${sql},0x${code.toString(16).padStart(2,'0')},'')`,expression);
const lowerModelSql=`lower(${textOperand('model_name')})`;
const asciiModelSql=removeAscii(lowerModelSql,Array.from({length:128},(_,code)=>code)
 .filter(code=>!(code>=48&&code<=57||code>=65&&code<=90||code>=97&&code<=122)));
const idResidueSql=removeAscii(`lower(${textOperand('id')})`,[...'abcdefghijklmnopqrstuvwxyz0123456789_-'].map(character=>character.charCodeAt(0)));

/** Exact ASCII tokens first, with annual associations while they fit. A second
 * exact mode may use the complete union of years before any subsequence mode.
 * Original non-ASCII/entity spellings remain candidates with their full year
 * union. ASCII controls are removed by the exact form or covered by LIKE gaps.
 * Local NFKC/entity normalization and admission remain authoritative. */
function tokenModelsSql(rows:unknown,mode:number,includeAnomaly=true):string[]{
 const cohorts=canonicalCohorts(rows);if(!cohorts.length)return [];
 const years=[...new Set(cohorts.flatMap(row=>row.years))].sort((a,b)=>a-b);
 const ascii=cohorts.filter(row=>/^[a-z0-9]+$/.test(row.token));
 const exact=mode<=1,prefix=mode>=4?8-mode:undefined;
 const pattern=(models:string[])=>{
  const names=orderedStrings(models.map(value=>prefix===undefined?value:value.slice(0,prefix)));
  return exact?`${asciiModelSql} in (${names.map(value=>`'${value}'`).join(',')})`
   :any(names.map(value=>`${lowerModelSql} like '%${[...value].join('%')}%'`));
 };
 const clauses:string[]=[];
 if(ascii.length){
  if(mode===1||mode>=3)clauses.push('('+pattern(ascii.map(row=>row.token))+' and '+yearsSql(years)+')');
  else{
   const byYears=new Map<string,{years:number[];models:string[]}>(),byYear=new Map<number,string[]>();
   for(const row of ascii){
    const key=JSON.stringify(row.years),group=byYears.get(key)||{years:row.years,models:[]};group.models.push(row.token);byYears.set(key,group);
    for(const year of row.years){const models=byYear.get(year)||[];models.push(row.token);byYear.set(year,models);}
   }
   const byModels=new Map<string,{years:number[];models:string[]}>();
   for(const [year,models] of byYear){const sorted=orderedStrings(models),key=JSON.stringify(sorted),group=byModels.get(key)||{years:[],models:sorted};group.years.push(year);byModels.set(key,group);}
   const variants=[byYears,byModels].map(groups=>any([...groups.values()].map(group=>
    '('+pattern(group.models)+' and '+yearsSql(group.years.sort((a,b)=>a-b))+')').sort()));
   // A CASE arm contributes its token only in that token's exact annual set.
   // This shares the long normalizer without replacing the correspondence by
   // a union of years. A false/NULL arm cannot add a WHERE match.
   if(mode===0)variants.push(`${asciiModelSql} in (${ascii.map(row=>
    `case when ${yearsSql(row.years)} then '${row.token}' end`).join(',')})`);
   clauses.push(shortest(variants));
  }
 }
 // Factoring the identical anomaly once retains every cohort's original year.
 // Owner STEP already contributes the same anomaly without an annual limit.
 if(includeAnomaly)clauses.push('('+modelAnomalySql()+' and '+yearsSql(years)+')');
 return clauses;
}
const ownerTokenSql=()=>`(${lowerModelSql} like '%step%' or ${modelAnomalySql()})`;

function modelSql(rows:unknown,annual:boolean,mode=0):string[] {
 if(!Array.isArray(rows))throw Error('ajes_invalid_query');
 const grouped=new Map<string,{make:string;years?:number[];models:string[]}>();
 for(const row of rows){
  if(!record(row)||!exactKeys(row,annual?['make','model','years']:['make','model'])||!sourceName(row.make)||!sourceName(row.model))throw Error('ajes_invalid_query');
  const years=annual?row.years:undefined;
  if(annual&&(!Array.isArray(years)||!years.length||years.some(year=>!Number.isInteger(year)||year<2008||year>2100)))throw Error('ajes_invalid_query');
  const sortedYears=Array.isArray(years)?[...new Set(years)].sort((a,b)=>a-b):undefined;
  const key=JSON.stringify([row.make,sortedYears]),group=grouped.get(key)||{make:row.make,years:sortedYears,models:[]};
  group.models.push(row.model);grouped.set(key,group);
 }
 if(!grouped.size)return [];
 if(mode===7)return ['(1=1)'];
 // The directory parser trims only the edges of raw names. LIKE around the
 // validated spelling retains those edges without assuming a new SQL function.
 // Source '_' wildcards only broaden candidates; local identity stays exact.
 const pattern=(column:string,value:string)=>`${column} like '%${value}%'`;
 const namesSql=(models:string[])=>{
  const clauses=models.map(model=>pattern('model_name',model));
  return clauses.length===1?clauses[0]:'('+clauses.join(' or ')+')';
 };
 if(mode===0)return [...grouped.values()].map(group=>`(${pattern('marka_name',group.make)} and ${namesSql(orderedStrings(group.models))}`
  +(group.years?` and ${yearsSql(group.years)}`:'')+')').sort();
 const byYears=new Map<string,{years?:number[];models:string[]}>();
 for(const group of grouped.values()){
  const key=JSON.stringify(group.years)??'',combined=byYears.get(key)||{years:group.years,models:[]};
  combined.models.push(...group.models);byYears.set(key,combined);
 }
 if(mode===1)return [...byYears.values()].map(group=>`(${namesSql(orderedStrings(group.models))}`
  +(group.years?` and ${yearsSql(group.years)}`:'')+')').sort();
 // If the full correspondence cannot fit, retain every model as a broader
 // candidate. Prefixes are literal code-point prefixes of actual directory
 // names, never an invented alias. No cohort is truncated to meet the budget.
 const prefixLength=mode>=3?7-mode:undefined;
 const models=orderedStrings([...grouped.values()].flatMap(group=>group.models)
  .map(model=>prefixLength===undefined?model:Array.from(model).slice(0,prefixLength).join('')));
 const subsumed=models.filter(model=>!models.some(other=>other!==model&&model.includes(other)));
 const years=annual?[...new Set([...grouped.values()].flatMap(group=>group.years!))].sort((a,b)=>a-b):undefined;
 return ['('+namesSql(subsumed)+(years?` and ${yearsSql(years)}`:'')+')'];
}
function idsSql(value:unknown):string[]{
 if(!Array.isArray(value)||value.some(id=>!validId(id)))throw Error('ajes_invalid_query');
 // Canonical ASCII IDs are fixed points of ajesText. Any raw spelling changed
 // by entity decoding, NFKC or trim contains a character outside this class.
 // Preserve that normalization namespace alongside the exact edited IDs;
 // unrelated canonical IDs must not turn the whole K/body clause into TRUE.
 // Non-ASCII is tested before LOWER; the remaining ASCII residue preserves
 // whitespace, entities, decimal/noncanonical spellings and every other byte
 // outside the canonical alphabet. LIKE '_%' tests nonempty residue without
 // PAD SPACE equality discarding whitespace. Canonical IDs use exact IN,
 // never substring LIKE that could admit unrelated ordinary IDs.
 // Actual admission still decides exact case-sensitive editorial identity.
 return value.length?[`(${textOperand('id')} in (${orderedStrings(value).map(id=>`'${id}'`).join(',')}) or ${nonAsciiSql('id')} or ${idResidueSql} like '_%')`]:[];
}
const union=(clauses:string[])=>clauses.includes('(1=1)')?'(1=1)':'('+clauses.join(' or ')+')';
function compileSelection(input:AjesSourceSelection,phase:'k'|'u'|undefined,mode:number):string {
 if(!record(input)||input.version!==1||!exactKeys(input,['version','power','body'])||!input.power&&!input.body)throw Error('ajes_invalid_query');
 // The added exact union-year step must not widen the old legacy/mixed modes.
 const modelMode=input.power?.modelTokens!==undefined||input.body?.modelTokens!==undefined?Math.max(0,mode-1):mode;
 const clauses:string[]=[];
 let powerAlternatives:string[]|undefined,bodyAlternatives:string[]|undefined;
 if(input.power){
  const power=input.power;
  if(!record(power)||!exactKeys(power,['from','to','models','ids','ownerModels','modelTokens','ownerStepwgn'])||!powerRange(power.from,power.to)||!['k','u'].includes(String(phase))
   ||power.ownerStepwgn!==undefined&&typeof power.ownerStepwgn!=='boolean')throw Error('ajes_invalid_query');
  idsSql(power.ids);
  if(power.modelTokens!==undefined)canonicalCohorts(power.modelTokens);
  let powerModels=power.models,powerTokens=power.modelTokens,bodyIds:string[]=[];
  if(input.body&&!input.body.sourceBody&&input.body.pickupCandidates===false){
   // Both predicates still apply below. When body can only come from local
   // annual facts or an exact edited ID, irrelevant power-model exceptions
   // cannot add a matching car. Validate both complete sets before narrowing.
   modelSql(power.models,true);modelSql(input.body.models,true);idsSql(input.body.ids);
   if(power.modelTokens===undefined&&input.body.modelTokens===undefined){
    const bodyYears=new Map<string,Set<number>>();
    for(const row of input.body.models){const key=JSON.stringify([row.make,row.model]),years=bodyYears.get(key)||new Set<number>();row.years.forEach(year=>years.add(year));bodyYears.set(key,years);}
    powerModels=power.models.flatMap(row=>{const years=row.years.filter(year=>bodyYears.get(JSON.stringify([row.make,row.model]))?.has(year));return years.length?[{...row,years}]:[];});
   }else if(power.modelTokens!==undefined&&input.body.modelTokens!==undefined&&!power.models.length&&!input.body.models.length){
    const bodyYears=new Map(canonicalCohorts(input.body.modelTokens).map(row=>[row.token,new Set(row.years)]));
    powerTokens=canonicalCohorts(power.modelTokens).flatMap(row=>{const years=row.years.filter(year=>bodyYears.get(row.token)?.has(year));return years.length?[{...row,years}]:[];});
   }
   // A manual body correction may be outside every body donor model. Keep its
   // ID in K even when PW contradicts the locally documented horsepower.
   bodyIds=input.body.ids;
  }
  const local=[...modelSql(powerModels,true,modelMode),...idsSql([...power.ids,...bodyIds]),...modelSql(power.ownerModels,false,modelMode),
   ...(powerTokens===undefined?[]:tokenModelsSql(powerTokens,mode,!power.ownerStepwgn)),...(power.ownerStepwgn?[ownerTokenSql()]:[])];
  // NFKC/entity values can have numeric prefix zero or a prefix below the
  // requested lower bound. Keep them as candidates; only the local matcher
  // applies that lower bound and strict hp validity. A literal comma cannot
  // normalize into integer hp, but local/manual exceptions remain outside it.
  // Numeric comparison behavior: https://dev.mysql.com/doc/refman/8.4/en/type-conversion.html
  // This does not assert a supplier database version or parser compatibility.
  const wireBounds=['pw>=0',...(power.to===undefined?[]:[`pw<=${power.to}`]),"pw!=''","pw!='0'","pw not like '%,%'"];
  if(phase==='k')powerAlternatives=[`(${wireBounds.join(' and ')})`,...local];
  clauses.push(phase==='k'?union(powerAlternatives!)
   // A numeric unknown predicate loses malformed positive numeric prefixes.
   // The broad source preserves them; actual classification selects U.
   :'(1=1)');
 }else if(phase!==undefined)throw Error('ajes_invalid_query');
 if(input.body){
  const body=input.body;
  if(!record(body)||!exactKeys(body,['models','ids','sourceBody','pickupCandidates','modelTokens'])||typeof body.pickupCandidates!=='boolean')throw Error('ajes_invalid_query');
  const bodyClauses=[...modelSql(body.models,true,modelMode),...idsSql(body.ids),...(body.modelTokens===undefined?[]:tokenModelsSql(body.modelTokens,mode))];
  if(body.sourceBody){
   const source=body.sourceBody;
   if(!record(source)||!exactKeys(source,['field','labels'])||source.field!=='BODY_TYPE'||!Array.isArray(source.labels)||!source.labels.length)throw Error('ajes_invalid_query');
   // The local parser normalizes NFKC/case/internal whitespace. Literal IN
   // cannot prove the same body set from unnormalised wire labels. Preserve
   // every supplied body candidate; the normal local matcher selects its type.
   source.labels.forEach(literal);
   bodyClauses.push("(body_type is not null and body_type!='')");
  }
  if(body.pickupCandidates)bodyClauses.push(pickupSourceCandidateSql(false));
  bodyAlternatives=bodyClauses;
  clauses.push(bodyClauses.length?union(bodyClauses):'(1=0)');
 }
 const combined=clauses.length===1?clauses[0]:'('+clauses.join(' and ')+')';
 if(powerAlternatives&&bodyAlternatives){
  const common=orderedStrings(powerAlternatives.filter(clause=>bodyAlternatives.includes(clause)));
  if(common.length){
   const powerRest=powerAlternatives.filter(clause=>!common.includes(clause));
   const bodyRest=bodyAlternatives.filter(clause=>!common.includes(clause));
   // Positive SQL AND/OR distribute even with NULL: (X OR P) AND (X OR B)
   // equals X OR (P AND B). Only byte-identical clauses may share X; an empty
   // residual absorbs the other side. This avoids paying twice for the same
   // exact normalizer and widening to a subsequence solely due to duplication.
   const factored=union([...common,...(powerRest.length&&bodyRest.length?['('+union(powerRest)+' and '+union(bodyRest)+')']:[])]);
   return shortest([combined,factored]);
  }
 }
 return combined;
}

/** Prefer the most selective representable LIKE form. The caller reserves the
 * same worst-case SQL header/tail for LIST and its empty COUNT confirmation,
 * so page number, aggregation and sort cannot change candidate membership. */
export function japanSourceSelectionSql(input:AjesSourceSelection,phase?:'k'|'u',maxEncodedBytes=6000):string {
 if(!Number.isSafeInteger(maxEncodedBytes)||maxEncodedBytes<0)throw Error('ajes_invalid_query');
 const normalized=input?.power?.modelTokens!==undefined||input?.body?.modelTokens!==undefined;
 // Mixed legacy/normalized descriptors cannot reach the legacy unrestricted
 // mode either. Mode6 retains a positive two-character prefix for each token.
 for(let mode=0;mode<=(normalized?6:7);mode++){
  const sql=compileSelection(input,phase,mode);
  if(encodedLength(sql)-4<=maxEncodedBytes)return sql;
 }
 // Local normalized cohorts must never grant scoped traversal to an
 // unrestricted fallback. The caller reports an unrepresentable plan as
 // incomplete and retains the unchanged bounded ordinary reader.
 if(normalized)throw new JapanSourceSelectionTooLarge();
 // Every descriptor branch was validated above. When even the broad forms
 // cannot fit, leave admission to the bounded local reader instead of losing
 // selected identities. Outer user filters and source safeguards stay intact.
 return '(1=1)';
}

/** Directory-resolved source spellings only. All normalization stays in the
 * existing JS admission/resolver; this path emits the native scalar grammar.
 * Directory names have trimmed edges, so literal LIKE retains those wire
 * spellings. An underscore only broadens candidates; admission stays exact.
 *
 * Editorial IN covers canonical wire IDs. It does not prove coverage of an
 * entity/NFKC spelling of an ID, nor turn a candidate COUNT into admitted COUNT.
 * The caller owns directory/schema completeness and the bounded broad fallback.
 */
export function japanLiteralSourceSelectionSql(input:AjesSourceSelection,phase?:'k'|'u',maxEncodedBytes=6000):string {
 if(!Number.isSafeInteger(maxEncodedBytes)||maxEncodedBytes<0||!record(input)||input.version!==1
  ||!exactKeys(input,['version','power','body'])||!input.power&&!input.body)throw Error('ajes_invalid_query');
 const names=(column:'marka_name'|'model_name',values:string[])=>any(orderedStrings(values).map(value=>`${column} like '%${value}%'`));
 const models=(rows:unknown,annual:boolean):string[][]=>{
  if(!Array.isArray(rows))throw Error('ajes_invalid_query');
  const byMake=new Map<string,{make:string;models:string[];years?:number[]}>();
  for(const row of rows){
   if(!record(row)||!exactKeys(row,annual?['make','model','years']:['make','model'])
    ||!sourceName(row.make)||!sourceName(row.model))throw Error('ajes_invalid_query');
   if(annual&&(!Array.isArray(row.years)||!row.years.length
    ||row.years.some(year=>!Number.isInteger(year)||year<2008||year>2100)))throw Error('ajes_invalid_query');
   const years=annual?[...new Set(row.years as number[])].sort((a,b)=>a-b):undefined;
   const key=JSON.stringify([row.make,years]),group=byMake.get(key)||{make:row.make,models:[],years};
   group.models.push(row.model);byMake.set(key,group);
  }
  // Share makes only when their full model list and annual set are identical.
  const grouped=new Map<string,{makes:string[];models:string[];years?:number[]}>();
  for(const row of byMake.values()){
   const models=orderedStrings(row.models),key=JSON.stringify([models,row.years]);
   const group=grouped.get(key)||{makes:[],models,years:row.years};
   group.makes.push(row.make);grouped.set(key,group);
  }
  const exact=[...grouped.values()].map(group=>'('+names('marka_name',group.makes)+' and '+names('model_name',group.models)
   +(group.years?' and '+yearsSql(group.years):'')+')').sort();
  // First factor a repeated make without changing any model/year association.
  const factored=new Map<string,string[]>(),makeUnions=new Map<string,{models:string[];years:number[]}>();
  for(const group of byMake.values()){
   const clauses=factored.get(group.make)||[];
   clauses.push('('+names('model_name',group.models)+(group.years?' and '+yearsSql(group.years):'')+')');
   factored.set(group.make,clauses);
   const combined=makeUnions.get(group.make)||{models:[],years:[]};
   combined.models.push(...group.models);combined.years.push(...(group.years??[]));makeUnions.set(group.make,combined);
  }
  const sharedMakes=[...factored].map(([make,clauses])=>'('+names('marka_name',[make])+' and '+any(clauses.sort())+')').sort();
  // If exact associations cannot fit, retain every full observed model name
  // and the complete union of its candidate years. These are supersets only;
  // local annual evidence/admission still decides membership. Never truncate a
  // cohort, shorten a spelling, drop an edited ID or use an unrestricted scope.
  const candidate=(values:string[],years:number[])=>names('model_name',values)
   +(annual?' and '+yearsSql([...new Set(years)].sort((a,b)=>a-b)):'');
  const byMakeUnion=[...makeUnions].map(([make,group])=>'('+names('marka_name',[make])+' and '+candidate(group.models,group.years)+')').sort();
  const all=[...makeUnions.values()];
  const allModels=all.length?['('+candidate(all.flatMap(group=>group.models),all.flatMap(group=>group.years))+')']:[];
  return [exact,sharedMakes,byMakeUnion,allModels];
 };
 const ids=(value:unknown):string[]=>{
  if(!Array.isArray(value)||value.some(id=>!validId(id)))throw Error('ajes_invalid_query');
  return orderedStrings(value);
 };
 const idClause=(values:string[])=>values.length?[`id in (${values.map(id=>`'${id}'`).join(',')})`]:[];
 let powerModels:string[][]=[[],[],[],[]],ownerModels:string[][]=[[],[],[],[]],bodyModels:string[][]=[[],[],[],[]];
 let powerIds:string[]=[],bodyIds:string[]=[],bodyClauses:string[]=[];
 if(input.power){
  const power=input.power;
  // Even an undefined normalized key is not a directory-resolved descriptor.
  if(!record(power)||!exactKeys(power,['from','to','models','ids','ownerModels'])
   ||!powerRange(power.from,power.to)||!['k','u'].includes(String(phase)))throw Error('ajes_invalid_query');
  powerModels=models(power.models,true);ownerModels=models(power.ownerModels,false);powerIds=ids(power.ids);
 }else if(phase!==undefined)throw Error('ajes_invalid_query');
 if(input.body){
  const body=input.body;
  if(!record(body)||!exactKeys(body,['models','ids','sourceBody','pickupCandidates'])
   ||typeof body.pickupCandidates!=='boolean')throw Error('ajes_invalid_query');
  bodyModels=models(body.models,true);bodyIds=ids(body.ids);bodyClauses.push(...idClause(bodyIds));
  if(body.sourceBody!==undefined){
   const source=body.sourceBody;
   if(!record(source)||!exactKeys(source,['field','labels'])||source.field!=='BODY_TYPE'
    ||!Array.isArray(source.labels)||!source.labels.length||source.labels.some(label=>!sourceName(label)))throw Error('ajes_invalid_query');
   // This branch is permitted only for an explicitly observed source field.
   // Labels remain an overinclusive source candidate; local body matching wins.
   bodyClauses.push("(body_type is not null and body_type!='')");
  }
  if(body.pickupCandidates)bodyClauses.push(pickupSourceCandidateSql(false));
 }
 for(let mode=0;mode<4;mode++){
  const clauses:string[]=[];
  if(input.power){
   // Zero numeric prefixes can normalize into valid hp. Retain them and leave
   // the lower bound plus strict integer validity to the unchanged local matcher.
   const bounds=['pw>=0',...(input.power.to===undefined?[]:[`pw<=${input.power.to}`]),"pw!=''","pw!='0'","pw not like '%,%'"];
   clauses.push(phase==='u'?'(1=1)':union([`(${bounds.join(' and ')})`,...powerModels[mode],...ownerModels[mode],
    ...idClause(orderedStrings([...powerIds,...bodyIds]))]));
  }
  if(input.body){const body=[...bodyModels[mode],...bodyClauses];clauses.push(body.length?union(body):'(1=0)');}
  const sql=clauses.length===1?clauses[0]:'('+clauses.join(' and ')+')';
  if(encodedLength(sql)-4<=maxEncodedBytes)return sql;
 }
 throw new JapanSourceSelectionTooLarge();
}
