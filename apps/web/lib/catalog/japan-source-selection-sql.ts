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

/** Factor an entire finite token set. Explicit ASCII case classes work with
 * case-sensitive and folding regexes. No token is guessed as a source name.
 * In a subsequence, the earliest next matching character leaves every suffix
 * available to a later match. Keep its gap inside that branch: characters
 * from different alternatives may share a gap only when their tails agree. */
function tokenExpression(tokens:string[],exact:boolean):string {
 type Trie={end:boolean;next:Map<string,Trie>};
 const root:Trie={end:false,next:new Map()};
 for(const token of orderedStrings(tokens)){
  let node=root;
  for(const character of token){let child=node.next.get(character);if(!child){child={end:false,next:new Map()};node.next.set(character,child);}node=child;}
  node.end=true;
 }
 const letters=(values:string[])=>orderedStrings(values.flatMap(value=>/[a-z]/.test(value)?[value.toUpperCase(),value]:[value]));
 const compile=(node:Trie):string=>{
  // With no end anchor a completed token already admits every descendant.
  // Exact normalization still needs its existing optional suffix branches.
  if(!exact&&node.end)return '';
  const tails=new Map<string,string[]>();
  for(const [character,child] of node.next){const tail=compile(child),values=tails.get(tail)||[];values.push(character);tails.set(tail,values);}
  const branches=[...tails].map(([tail,values])=>{
   const alphabet=letters(values),character=alphabet.length===1?alphabet[0]:'['+alphabet.join('')+']';
   // The gap cannot consume its following character. Unlike overlapping .*
   // separators, a fixed token path has no combinatorial gap partitions.
   return exact?character+(tail?'[^A-Za-z0-9]*'+tail:''):'[^'+alphabet.join('')+']*'+character+tail;
  }).sort();
  if(!branches.length)return '';
  const joined=branches.length===1?branches[0]:'('+branches.join('|')+')';
  return node.end?'('+joined+')?':joined;
 };
 return compile(root);
}

/** Exact ASCII normalization preimages first; shorter subsequences/prefixes
 * are explicit conservative candidates only when the URI budget requires it.
 * Non-ASCII/entity spellings use the SAME regex engine as the main pattern:
 * if its ASCII range folds Kelvin/long-s, [Kk]/[Ss] also accepts that spelling.
 * A literal LIKE alias would instead broaden unrelated ordinary K/S models.
 * This is not a claim about the supplier's actual regex implementation. */
function tokenModelsSql(rows:unknown,mode:number):string[]{
 const cohorts=canonicalCohorts(rows);if(!cohorts.length)return [];
 const exact=mode===0,separator='[^A-Za-z0-9]*';
 const pattern=(models:string[])=>{
  const ascii=orderedStrings(models.filter(model=>/^[a-z0-9]+$/.test(model)));
  const prefix=mode>=3?Math.max(2,7-mode):undefined;
  const names=prefix?orderedStrings(ascii.map(value=>value.slice(0,prefix))):ascii;
  const expression=names.length?tokenExpression(names,exact):'';
  // Broad paths consume to their earliest first character as well, so a
  // failed match is not retried from every later occurrence of that character.
  const main=expression?(exact?'^'+separator+'('+expression+')'+separator+'$':'^('+expression+')'):'';
  // Keep the existing control/non-ASCII/entity candidate namespace outside
  // the anchored path; final local normalization still decides membership.
  // Make both REGEXP arguments text independently of column/connection types.
  // Patterns stay ASCII; casts and introducers enter the same fixed URI budget.
  return "cast(model_name as char character set utf8mb4) regexp _utf8mb4'"+[main,'[^ -~]','&'].filter(Boolean).join('|')+"'";
 };
 if(mode>=2){
  const years=[...new Set(cohorts.flatMap(row=>row.years))].sort((a,b)=>a-b);
  return ['('+pattern(cohorts.map(row=>row.token))+' and '+yearsSql(years)+')'];
 }
 const byYears=new Map<string,{years:number[];models:string[]}>(),byYear=new Map<number,string[]>();
 for(const row of cohorts){
  const key=JSON.stringify(row.years),group=byYears.get(key)||{years:row.years,models:[]};group.models.push(row.token);byYears.set(key,group);
  for(const year of row.years){const models=byYear.get(year)||[];models.push(row.token);byYear.set(year,models);}
 }
 const byModels=new Map<string,{years:number[];models:string[]}>();
 for(const [year,models] of byYear){const sorted=orderedStrings(models),key=JSON.stringify(sorted),group=byModels.get(key)||{years:[],models:sorted};group.years.push(year);byModels.set(key,group);}
 return [shortest([byYears,byModels].map(groups=>any([...groups.values()].map(group=>
  '('+pattern(group.models)+' and '+yearsSql(group.years.sort((a,b)=>a-b))+')').sort())))];
}
const ownerTokenSql=()=>"cast(model_name as char character set utf8mb4) regexp _utf8mb4'[Ss][Tt][Ee][Pp]|[^ -~]|&'";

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
 // Exact alternatives and the anomaly class share one REGEXP engine. If that
 // engine folds Kelvin/long-s into ASCII, it also matches their target K/s in
 // the chosen ID. No global LIKE alias can admit unrelated ordinary K/S IDs.
 // Validated IDs contain no regexp operator outside this literal alternation.
 // Actual admission still decides exact case-sensitive editorial identity.
 return value.length?[`cast(id as char character set utf8mb4) regexp _utf8mb4'^(${orderedStrings(value).join('|')})$|[^A-Za-z0-9_-]'`]:[];
}
const union=(clauses:string[])=>clauses.includes('(1=1)')?'(1=1)':'('+clauses.join(' or ')+')';
function compileSelection(input:AjesSourceSelection,phase:'k'|'u'|undefined,mode:number):string {
 if(!record(input)||input.version!==1||!exactKeys(input,['version','power','body'])||!input.power&&!input.body)throw Error('ajes_invalid_query');
 const clauses:string[]=[];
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
  const local=[...modelSql(powerModels,true,mode),...idsSql([...power.ids,...bodyIds]),...modelSql(power.ownerModels,false,mode),
   ...(powerTokens===undefined?[]:tokenModelsSql(powerTokens,mode)),...(power.ownerStepwgn?[ownerTokenSql()]:[])];
  // NFKC/entity values can have numeric prefix zero or a prefix below the
  // requested lower bound. Keep them as candidates; only the local matcher
  // applies that lower bound and strict hp validity. A literal comma cannot
  // normalize into integer hp, but local/manual exceptions remain outside it.
  // Numeric comparison behavior: https://dev.mysql.com/doc/refman/8.4/en/type-conversion.html
  // This does not assert a supplier database version or parser compatibility.
  const wireBounds=['pw>=0',...(power.to===undefined?[]:[`pw<=${power.to}`]),"pw!=''","pw!='0'","pw not like '%,%'"];
  clauses.push(phase==='k'?union([`(${wireBounds.join(' and ')})`,...local])
   // A numeric unknown predicate loses malformed positive numeric prefixes.
   // The broad source preserves them; actual classification selects U.
   :'(1=1)');
 }else if(phase!==undefined)throw Error('ajes_invalid_query');
 if(input.body){
  const body=input.body;
  if(!record(body)||!exactKeys(body,['models','ids','sourceBody','pickupCandidates','modelTokens'])||typeof body.pickupCandidates!=='boolean')throw Error('ajes_invalid_query');
  const bodyClauses=[...modelSql(body.models,true,mode),...idsSql(body.ids),...(body.modelTokens===undefined?[]:tokenModelsSql(body.modelTokens,mode))];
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
  clauses.push(bodyClauses.length?union(bodyClauses):'(1=0)');
 }
 return clauses.length===1?clauses[0]:'('+clauses.join(' and ')+')';
}

/** Prefer the most selective representable LIKE form. The caller reserves the
 * same worst-case SQL header/tail for LIST and its empty COUNT confirmation,
 * so page number, aggregation and sort cannot change candidate membership. */
export function japanSourceSelectionSql(input:AjesSourceSelection,phase?:'k'|'u',maxEncodedBytes=6000):string {
 if(!Number.isSafeInteger(maxEncodedBytes)||maxEncodedBytes<0)throw Error('ajes_invalid_query');
 const normalized=input?.power?.modelTokens!==undefined||input?.body?.modelTokens!==undefined;
 // Mixed legacy/normalized descriptors cannot reach the legacy unrestricted
 // mode either. Mode5 retains a positive two-character prefix for each token.
 for(let mode=0;mode<=(normalized?5:7);mode++){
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
