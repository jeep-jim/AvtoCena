import {createJapanAwdFacets,type JapanAwdBins} from './japan-awd-facets';
import {additionalChassisRisks,sharedChassisCode as annualCode} from '../encyclopedia/shared-chassis-drive';
import {heavyVehicleFamilies} from './heavy-vehicle-families';
import {ajesLot,ajesQuery,ajesText,type AjesQuery} from './ajes-query';
import {applyAjesLotAdmission,type AjesAdmissionSnapshot} from './ajes-admission';
import {resolveJapanDrive,japanDriveGroups,JAPAN_DRIVE_TEXT_LIMIT} from './japan-drive';
import {catalogChassisSelections} from './catalog-filter-query';
import {catalogVehicleExcluded} from './inventory-admission';
import {token,normalizeCalculationFactValue,type CalculationIndex} from '../encyclopedia/calculation-index';
import type {CurrencyRateSnapshot} from './rates';

/**
 * Only counters and dictionaries. A component never needs the full lot catalogue.
 * Each separate aggregate is checked for coverage. This is a complete set of
 * observations over an interval, not an atomic database transaction.
 *
 * Partition each offer's contribution into successive differences.
 *   D = direct source code, 0 for unresolved
 *   C = chassis only on unresolved source codes
 *   T = full text and admission minus D+C, only at possible differences
 *   R = actual year/index minus T's reference year without the index
 *   E = final edited admission minus unedited admission
 * Therefore even an edited, overweight text match contributes exactly once.
 * No aliases, packed data, session variables or user SQL
 * are submitted to the source. Drive and admission decisions run locally.
 */
export const AJES_DRIVE_DICTIONARY_VERSION='japan-awd-dictionaries-v1';
export type AjesDriveDictionaryLane={
 readonly key:string; readonly scalar:boolean; readonly fields:readonly string[];
 sql(page:number):string;
};
export type AjesDriveDictionary={
 weights():Record<string,number>; readonly lanes:readonly AjesDriveDictionaryLane[]; readonly sourceTotal:number|undefined;
 accept(key:string,rows:readonly unknown[]):number; done(key:string):boolean; finish():number; bins?():JapanAwdBins;
};
const fail=(name:string):never=>{throw Error('ajes_drive_dictionary_'+name);};
const need=(ok:unknown,name:string)=>{if(!ok)fail(name);};
const count=(value:unknown)=>{
 need((typeof value==='string'||typeof value==='number')&&/^\d+$/.test(String(value))&&Number.isSafeInteger(Number(value)),'count');
 return Number(value);
};
// The accepted endpoint returned 250 rows for LIMIT 500. Request a
// matching stride. This is a transport size, never proof of exhaustion.
// Only a sum equal to the independently observed weight closes a lane.
const stride=250;
const plus=(a:number,b:number)=>{const n=a+b;need(Number.isSafeInteger(n),'overflow');return n;};
const hex=(s:string)=>Buffer.from(s,'utf8').toString('hex').toUpperCase();
const upperName=(s:string)=>s.toUpperCase().replace(/\s+/g,'');
const maxLength:Record<string,number>={ID:64,MARKA_NAME:13,MODEL_NAME:29,GRADE:JAPAN_DRIVE_TEXT_LIMIT,KUZOV:128,PRIV:20,KPP:20,TIME:16,STATUS:80,PW:30,COLOR:128};
type Group=Record<string,unknown>;
const cols=(fields:readonly string[])=>fields.flatMap(field=>{
 const name=field.toLowerCase();return maxLength[field]?['hex('+name+')',name]:[name];
});
// HEX(integer) is the integer's hexadecimal value, whereas HEX(varchar)
// contains the string's bytes. The endpoint can serialize either raw scalar
// as a JSON number or a decimal string. Only accept the exact paired value;
// do not coerce blank, padded, fractional or malformed text into an integer.
function integerHex(field:string,value:unknown):string|null{
 if(field!=='PW'&&field!=='TIME')return null;
 if(typeof value!=='number'&&typeof value!=='string')return null;
 const raw=String(value);
 if(!/^-?(?:0|[1-9]\d*)$/.test(raw)||!Number.isSafeInteger(Number(raw)))return null;
 return BigInt.asUintN(64,BigInt(raw)).toString(16).toUpperCase();
}
function readGroup(raw:unknown,fields:readonly string[],projection:string[]){
 need(raw&&!Array.isArray(raw)&&typeof raw==='object','shape');
 const entries=Object.entries(raw as Group);
 need(entries.length===projection.length+1,'length');
 const slots=new Map<number,unknown>();
 for(const [key,value] of entries){
  const name=upperName(key);
  const position=name==='COUNT(*)'||name==='COUNT'?0:/^TAG(0|[1-9]\d*)$/.test(name)?Number(name.slice(3)):
   1+projection.indexOf(name.toLowerCase());
  need(position>=0&&position<=projection.length&&!slots.has(position)
   &&(position!==0||['COUNT(*)','COUNT','TAG0'].includes(name)),'shape');
  slots.set(position,value);
 }
 const weight=count(slots.get(0)),row:Group={},keys:string[]=[];
 let i=1;
 for(const field of fields){
  const first=slots.get(i++);
  if(!maxLength[field]){
   if(field==='ENG_V'&&first===null){row[field]=null;keys.push('null');continue;}
   const value=count(first);if(field==='YEAR')need(value>=2008&&value<=2100,'year');
   row[field]=value;keys.push(String(value));continue;
  }
  const second=slots.get(i++);
  if(first===null&&second===null){row[field]=null;keys.push('-');continue;}
  const numeric=integerHex(field,second);
  const identity=String(first).toUpperCase();
  const integer=numeric!==null&&identity===numeric;
  need((typeof first==='string'||typeof first==='number'&&Number.isSafeInteger(first))&&
   (integer||/^(?:[0-9A-F]{2})*$/i.test(String(first)))&&String(first).length<=maxLength[field]*8,'binary_key');
  const label=field.toLowerCase();
  need(second!==null,'null_'+label);
  need(typeof second==='string'||typeof second==='number'&&Number.isSafeInteger(second),'type_'+label);
  need([...String(second)].length<=maxLength[field]||[...ajesText(second)].length<=maxLength[field]&&
    hex(ajesText(second))===String(first).toUpperCase(),'long_'+label);
  // The paired raw column is the native AJ wire text. HEX is a stable group key,
  // not a demand that the provider store non-ASCII strings in UTF-8.
  if(/^[\x00-\x7f]*$/.test(String(second)))need(integer||hex(String(second))===identity||hex(ajesText(second))===identity,'identity_'+label);
  row[field]=second;keys.push(identity);
 }
 // Numeric 49 and text "1" both have HEX '31', but are different SQL
 // groups and power/fuel inputs. Preserve that distinction in duplicate
 // detection and the spelling/text overlap keys. The original HEX keys
 // remain unchanged for selectors and the existing text classifiers.
 const groupKey=keys.map((key,i)=>integerHex(fields[i],row[fields[i]])===key?'N'+key:key).join(':');
 return {row,weight,groupKey,keys};
}
const positive=['4WD','AWD','4W','FULLTIME4WD','4X4'];
const negative=['FF','FWD','FR','RWD','2WD','4X2','TWO WHEEL DRIVE'];

const hexSet=(field:string,values:string[])=>"ifnull(hex("+field+"),'') in ("+values.map(value=>"'"+hex(value)+"'").join(',')+')';
// Each REPLACE is length non-increasing. The first match shortens
// the string, so later replacements cannot undo its presence.
const remove=(s:string,tokens:string[])=>tokens.reduce((x,k)=>"replace("+x+","+k+",'')",s);
const has=(expression:string,fragments:string[],embedded:string[]=[])=>{
 need(fragments.length&&fragments.every(t=>/^[A-Z0-9 -]+$/.test(t)),'shape');
 // Mask only fixed whole substrings which cannot be native tokens.
 // Equal byte length matters because the comparison uses the original.
 need(embedded.every(t=>/^[A-Z]+$/.test(t)),'shape');
 const target=embedded.reduce((x,t)=>"replace("+x+",upper('"+t+"'),'"+'Z'.repeat(t.length)+"')",expression);
 return 'length('+remove(target,fragments.map(t=>"upper('"+t+"')"))+')<length('+expression+')';
};
type AnnualRisks={direct:Map<string,Set<number>>;pickup:Set<string>;drive:Map<string,Map<number,Set<string>>>};
const riskModels=new WeakMap<CalculationIndex,AnnualRisks>();
function annualRisks(index:CalculationIndex|null):AnnualRisks{
 const direct=new Map<string,Set<number>>(),pickup=new Set<string>();
 const drive=new Map<string,Map<number,Set<string>>>();
 if(!index)return {direct,pickup,drive};
 const saved=riskModels.get(index);if(saved)return saved;
 const add=(model:string,year:number)=>{
  const set=direct.get(model)??new Set<number>();set.add(year);direct.set(model,set);
 };
 const profile=new Map<string,{excluded:boolean,rescues:boolean}>();
 for(const [key,rows] of Object.entries(index.models)){
  const model=key.slice(key.indexOf(':')+1).toUpperCase();
  for(const fact of rows){
   if(fact.year<2008)continue;
   const body=String(normalizeCalculationFactValue('bodyType',fact.values?.bodyType));
   if(!profile.has(body))profile.set(body,{
    excluded:catalogVehicleExcluded({market:'japan',bodyType:body}),
    rescues:!catalogVehicleExcluded({market:'japan',model:'TRUCK',bodyType:body}),
   });
   const p=profile.get(body)!;
   if(Number(fact.values?.grossVehicleWeightKg)>3500||p.excluded||body==='up')add(model,fact.year);
   if(p.rescues)pickup.add(model);
  }
 }
 for(const fact of [...japanDriveGroups(index),...additionalChassisRisks(index)]){
  const key=token(fact.model).toUpperCase();
  const years=drive.get(key)??new Map<number,Set<string>>();
  const codes=years.get(fact.year)??new Set<string>();
  codes.add(fact.chassis);years.set(fact.year,codes);drive.set(key,years);
 }
 const result={direct,pickup,drive};riskModels.set(index,result);return result;
}
const queryKeys=new Set(['table','page','pageSize','sort','make','resolvedMakes','model','modelFamilies','resolvedModels','drive','yearFrom','yearTo','mileageFrom','mileageTo','engineFrom','engineTo','auctionGrade','transmission','chassis','salePeriod','lotNumber','frameNumber']);
// The only rate used by this non-price predicate is an unobservable unit
// conversion. No synthetic quote is returned, saved or used in a price filter.
const unit:CurrencyRateSnapshot={currency:'JPY',sourcePrice:1,sourcePriceRub:1,cbrRate:1,nominal:1,effectiveRate:1,rateSource:'cbr',rateDate:'2000-01-01'};
const empty:AjesAdmissionSnapshot={editorial:{revision:'0',entries:{}},calculationIndex:null};
const baseYear=2014;
function admitted(row:Group,snapshot:AjesAdmissionSnapshot,editorial:boolean,base=false){
 const lot=ajesLot({...row,ID:row.ID??'aggregate',YEAR:base?baseYear:row.YEAR??baseYear,AUCTION_TYPE:2,FINISH:1},'stats',false);
 return lot&&applyAjesLotAdmission(lot,unit,'2000-01-01T00:00:00.000Z',snapshot,editorial)?.drive==='awd'?1:0;
}
function chassisOnly(row:Group){
 return Number(resolveJapanDrive({market:'japan',make:ajesText(ajesText(row.MARKA_NAME)),chassisCode:ajesText(row.KUZOV)},null).drive==='awd');
}
const common=['MARKA_NAME','MODEL_NAME','GRADE','KUZOV','PRIV','STATUS'];
const technical=[...common,'YEAR','ENG_V','KPP','TIME'];
// Each label is read from the complete raw + HEX drive-code dictionary.
// Never inject its wire spelling into SQL. A code may be absent or unlisted.
// Whole-source text (e.g. 'rear wheel drive') cannot become AWD after adding
// other text. An unrecognised neutral label like MR/RR needs no text projection.
function classifyCode(raw:unknown){
 const value=ajesText(raw),normalized=value.toUpperCase();
 // ajesOffer decodes the direct PRIV codes a second time, whereas
 // resolveJapanDrive receives the source label read by ajesLot.
 const decoded=ajesText(value).toUpperCase();
 if(['AWD','4WD','FULLTIME4WD'].includes(decoded))return 'positive';
 if(['FF','FR','FWD','RWD'].includes(decoded))return 'negative';
 if(positive.includes(normalized))return 'positive';
 if(negative.includes(normalized))return 'negative';
 const d=resolveJapanDrive({market:'japan',sourceDrive:value},null);
 if(d.blocked||d.drive==='fwd'||d.drive==='rwd'||d.reason==='two_wheel')return 'negative';
 return d.drive==='awd'||/2WD|4X2|WHEEL/i.test(value)?'text':'neutral';
}
function codeSet(values:Set<string>){
 const keys=[...values].filter(Boolean).sort().map(v=>{
  need(/^(?:[A-F0-9]{2})+$/.test(v),'code_literal');return "upper('"+v+"')";
 });
 const selectors:string[]=[];
 if(values.has(''))selectors.push('priv is null','length(priv)=0');
 if(keys.length)selectors.push('(priv is not null and hex(priv) in ('+keys.join(',')+'))');
 return selectors.length?'('+selectors.join(' or ')+')':'0';
}
// Admission and drive tokens all contain at least one of these contiguous
// fragments inside an individual field. Concatenating fields without spaces
// permits extra candidates, never discards a matching field.
const fields="concat(marka_name,model_name,ifnull(grade,''))";
// A hyphen separates raw fields without depending on a standalone SQL space.
// Both E FOUR and E-FOUR are valid; only the native classifier decides.
const title="upper(concat(marka_name,'-',trim(model_name),'-',trim(ifnull(grade,''))))";
// Spelling and ordinary text both use the same reference year.
const punctuation=" -_./()+:,&*?=!#%[]@~|";
const ordinaryKey=(key:string)=>key==='-'||Buffer.from(key,'hex').every(
 c=>c>=48&&c<=57||c>=65&&c<=90||c>=97&&c<=122||punctuation.includes(String.fromCharCode(c)));
// In GRADE only, the exact decimal references 65377..65439 stand for
// halfwidth kana and Japanese punctuation. They cannot encode a Latin
// drive/admission token or a space. The native Japanese exclusions バス
// and オートバイ both require バ (halfwidth HA + voiced mark). Check this
// pair separately. All foreign/mixed numeric spellings, including hex,
// have their own native pass. Do not modify the raw text used by admission.
const halfwidthGrade=(key:string)=>{
 if(ordinaryKey(key))return true;
 const bytes=Buffer.from(key,'hex');
 if(!bytes.every(c=>c===59||c>=48&&c<=57||c>=65&&c<=90||c>=97&&c<=122||punctuation.includes(String.fromCharCode(c))))return false;
 const value=bytes.toString('latin1');
 if(/&(?:amp|nbsp);|&#65418;&#65438;/i.test(value))return false;
 for(const [match] of value.matchAll(/&#(?:x[0-9a-f]+|\d+);/gi)){
  if(/^&#65(?:37[789]|3[89]\d|4[0-3]\d);$/.test(match))continue;
  // Out-of-range references are inert in ajesText.
  if(/^&#65\d{5,};$/.test(match))continue;
  return false;
 }
 return true;
};
const ordinary=(keys:string[])=>ordinaryKey(keys[0])&&ordinaryKey(keys[1])&&halfwidthGrade(keys[2]);

function sensitiveSpelling(restText:string){
 const grade="hex(ifnull(grade,''))";
 // The six ten-code ranges end in the high nibble of a digit. Ending
 // each mask in '3' (not '2') prevents it from ever consuming the
 // beginning of another numerical marker. Neither '3' nor 'B' can
 // overlap the prefix of the marker 2623. Never join adjacent halves.
 const patterns=[...[65377,65378,65379].map(n=>hex('&#'+n+';')),
  ...[6538,6539,6540,6541,6542,6543].map(n=>hex('&#'+n)+'3')];
 const other=patterns.reduce((s,p)=>"replace("+s+",upper('"+p+"'),'Z')",grade);
 const like=(s:string,k:string)=>s+" like upper('%"+k+"%')";
 const marked=['20','23','26','2B','3B'].reduce((s,p)=>"replace("+s+",upper('"+p+"'),'Z')",'hex(trim('+restText+'))');
 return '('+[
  "length(replace("+marked+",'Z',''))>0",
  like('hex(concat(marka_name,model_name))','3B'),
  like(other,'2623'),
  // Four-digit references have ';' (3B) where the last digit should
  // be. Six digits still fit in Unicode. Seven or more starting with
  // 65 exceed U+10FFFF and are preserved literally by ajesText.
  ...[4,6].map(n=>like(grade,'2623'+'_'.repeat(n*2)+'3B')),
  // Capture every named escape independently of the SQL letter case.
  ...[2,3,4].map(n=>like(grade,'26'+'_'.repeat(n*2)+'3B')),
  like(grade,hex('&#65418;&#65438;')),
 ].join(' or ')+')';
}
const familyTokens=[...new Set(['TITAN','CIVILIAN',...heavyVehicleFamilies.filter(g=>g.make!=='HINO').flatMap(g=>g.models.map(m=>m.split(' ')[0]))])];
// Literal spaces may be stripped inside a standalone quoted token. Model
// keys require removal of internal spaces, so obtain one from a padded word.
const ordinarySymbol=(c:string)=>c===' '?"replace(upper('X X'),upper('X'),'')":"'"+c+"'";
// A byte-exact 4WD token at a grade edge is cheap to count and does
// not need a make/chassis expansion. For uncertain words, negative,
// conditional, oversized, excluded, or irregular titles we still apply
// admitted() minus the SAME preliminary decision, once per group.
const edgeMarker="(hex(ifnull(grade,'')) like upper('34574420%') or hex(ifnull(grade,'')) like upper('%20345744') or hex(ifnull(grade,''))='345744')";
const edgeMatch=(key:string)=>key.startsWith('34574420')||key.endsWith('20345744')||key==='345744';
const textRisk=(unresolved:string,text:string,fast=edgeMarker)=>'('+[
 // The source already excludes commercial families. On ordinary ASCII,
 // changing model case or spacing only matters for the same family names.
 "length(trim(model_name))=0",
 "hex(upper(trim(status)))<>upper('534F4C44')",
 "hex(upper(trim(marka_name)))<>hex(marka_name)",
 "((hex(upper(trim(model_name)))<>hex(model_name) or hex(model_name) like '%2020%') and "+has('upper(model_name)',familyTokens)+')',
 // CANBUS has no standalone bus-class word. Keep BUS, MINIBUS, MICROBUS.
 has(title,['BUS','MOTORCYCLE','MOTORBIKE','SCOOTER','MOPED','QUADBIKE','ATV','FORKLIFT','EXCAVATOR','BULLDOZER','TRACTOR','MACHINERY','TRUCK','LORRY'],['CANBUS']),
 '('+unresolved+' and ('+[
  text,
  // The native evidence bound includes both the title and the trim.
  // Ordinary grade bytes therefore enter the 4096 limit twice.
  "length(ifnull(grade,''))>1900",
  // FF/FR inside these names are never standalone codes. A real
  // front-wheel-drive assertion still contains DRIVE.
  "(not "+fast+" and "+has(title,['WD','4X4'])+")",
  "("+fast+" and ("+has(title,['NO','WITHOUT','ABSENT','POSSIBLE','OPTION','AVAILABLE','MODEL','VEHICLE','2WD','FWD','RWD'])+" or hex("+title+") like upper('%3F%')))",
  has(title,['4X2','DRIVE','QUATTRO','4MATIC','EFOUR','E FOUR','E-FOUR','E4ORCE','E 4ORCE','E-4ORCE','FF','FR'],['FREED','FRONT','OFFROAD'])
 ].join(' or ')+'))'
].join(' or ')+')';
// Drive and mass rules apply even when there are no text candidates. A
// pickup body, however, only changes admission when it rescues a truck.
// Every possible truck spelling occurs in the text or spelling partition.
// Record its *model* only if a pickup donor or native year rule can matter.
// Retain irregular raw model spellings for direct risk keys as well.
function annualPlan(s:AjesAdmissionSnapshot,query:AjesQuery){
 const {direct,pickup,drive}=annualRisks(s.calculationIndex);
 // AJ can rewrite a quoted plus into a space. Strip 2B on the HEX
 // form instead. On ordinary ASCII the high nibble can never be B,
 // so this replacement cannot swallow half of a neighboring letter.
 const normalized=remove('upper(model_name)',[...punctuation].filter(c=>c!=='+').map(ordinarySymbol));
 const model="replace(hex("+normalized+"),upper('2B'),'')";
 const rawModels=new Set<string>(),rawYears=new Set<string>();
 const aliases=new Map<string,Set<string>>();
 const active=(year:number)=>Number.isSafeInteger(year)&&year>=(query.yearFrom??2008)&&year<=(query.yearTo??2100);
 function chassis(row:Group,identity:string){
  // Use the same normalization as the native resolver, including prefixes,
  // NFKC and entity decoding. Send only the verified HEX key back to SQL.
  const code=annualCode(ajesText(row.KUZOV));
  if(!code)return;
  need(/^(?:[A-F0-9]{2})+$/.test(identity),'binary_key');
  const set=aliases.get(code)??new Set<string>();set.add(identity);aliases.set(code,set);
 }
 function observe(row:Group,identity:string,spelling:boolean){
  const decode=(v:unknown)=>ajesText(ajesText(v));
  const make=decode(row.MARKA_NAME),name=decode(row.MODEL_NAME),trim=decode(row.GRADE);
  if(!name)return;
  const key=token(name).toUpperCase();
  const vehicle={market:'japan',make,model:name,trim};
  const mayRescue=pickup.has(key)||/^(MUSSO|MAVERICK)(\s|$)/i.test(name);
  const rescued=mayRescue&&catalogVehicleExcluded(vehicle)&&!catalogVehicleExcluded({...vehicle,bodyType:'pickup'});
  if(rescued){
   need(/^(?:[A-F0-9]{2})+$/.test(identity),'binary_key');rawModels.add(identity);
  }
  // An unusual grade is not an unusual model. Only the model itself
  // can cause the ordinary SQL normalization to miss an annual key.
  if(spelling&&!ordinaryKey(identity)){
   need(/^(?:[A-F0-9]{2})+$/.test(identity),'binary_key');
   for(const k of [key,token(name.toUpperCase()).toUpperCase()]){
    for(const y of direct.get(k)??[])if(active(y))rawYears.add(y+'-'+identity);
    for(const y of drive.get(k)?.keys()??[])if(active(y))rawYears.add(y+'-'+identity);
   }
  }
 }
 function sql(unresolved:string){
  const options:string[]=[],annual=new Set<string>(),axles=new Set<string>();
  const upper=(values:Set<string>)=>[...values].sort().map(t=>"upper('"+t+"')").join(',');
  // Keep the actual model/year pairs. Body and weight can act even on
  // a direct AWD code or on a vehicle without a usable chassis.
  for(const [key,years] of direct)if(/^[A-Z0-9]*$/.test(key)){
   for(const y of years)if(active(y))annual.add("concat("+y+",hex(upper('"+key+"')))");
  }
  if(annual.size)options.push('concat(year,'+model+') in ('+[...annual].sort().join(',')+')');
  // A direct drive assertion always wins over a chassis. Every remaining
  // fallback spelling of KUZOV is known from the fully covered chassis
  // lane. A byte-exact 4WD grade edge resolves or vetoes a drive before
  // the chassis lookup, even when the rest of the grade is contradictory.
  for(const [key,years] of drive)if(/^[A-Z0-9]*$/.test(key)){
   for(const [y,codes] of years)if(active(y)&&!direct.get(key)?.has(y)){
    for(const code of codes)for(const raw of aliases.get(code)??[])axles.add(y+'-'+raw+'-'+hex(key));
   }
  }
  if(axles.size)options.push('('+unresolved+" and concat(year,'-',hex(kuzov),'-',"+model+') in ('+upper(axles)+'))');
  if(rawYears.size)options.push("concat(year,'-',hex(model_name)) in ("+upper(rawYears)+')');
  if(rawModels.size)options.push('hex(model_name) in ('+upper(rawModels)+')');
  return options.length?'('+options.join(' or ')+')':'0';
 }
 return {observe,chassis,sql};
}
// Preserve the raw identifier. Derive both cases of each letter inside
// the expression, so case handling of literals cannot change the alphabet.
const letters=[...'abcdefghijklmnopqrstuvwxyz'];
const allowedExpressions=[...letters.flatMap(c=>["lower('"+c+"')","upper('"+c+"')"]),
 ...[...'0123456789_-'].map(c=>"'"+c+"'")];
const rest=allowedExpressions.reduce((x,c)=>"replace("+x+","+c+",'')",'id');
const identityAnomaly='(id is null or length(id)=0 or length(id)>'+maxLength.ID+')';
export function compileAjesDriveDictionary(input:AjesQuery,snapshot:AjesAdmissionSnapshot,filters?:Record<string,unknown>):AjesDriveDictionary|null{
 if(!input||input.table!=='stats'||!filters&&input.drive!=='awd'||Object.entries(input).some(([key,value])=>
  !queryKeys.has(key)&&value!=null&&!(filters&&['color','fuel','pickup'].includes(key))))return null;
 const facets=filters?createJapanAwdFacets(filters,snapshot):null;
 const full=!!filters&&(input.drive!=='awd'||!!(filters.bodyType||filters.body||filters.fuel||filters.color||filters.chassis));
 const {page:ignoredPage,pageSize:ignoredSize,sort:ignoredSort,...query}=input;
 const source=ajesQuery({...query,aggregate:'count'},snapshot.calculationIndex);
 const prefix='select count(*) from stats where ';
 if(source.empty||!source.sql.startsWith(prefix))return null;
 const base=source.sql.slice(prefix.length);
 const selected=query.chassis?catalogChassisSelections(query.chassis):[];
 if(!selected)return null;
 const include=(row:Group)=>!selected.length||selected.includes(ajesText(row.KUZOV).toUpperCase());
 const edits:string[]=[];
 for(const [id,entry] of Object.entries(snapshot.editorial.entries)){
  if(entry.market!=='japan'||entry.sourceId!=='ajes_japan_feed')continue;
  if(entry.id!==id||id!=='ajes-stats-'+entry.sourceOfferId||!/^[A-Za-z0-9_-]{1,64}$/.test(entry.sourceOfferId))return null;
  edits.push(entry.sourceOfferId);
 }
 const positives=new Set<string>(),negatives=new Set<string>(),fallback=new Set<string>(),textCodes=new Set<string>();
 const codeKey=(key:string)=>key==='-'?'':key;
 const hits=(key:string)=>Number(positives.has(codeKey(key)));
 const fast=selected.length?'0':edgeMarker;
 const preliminary=(row:Group,key:string,grade:string)=>fallback.has(codeKey(key))?(!selected.length&&edgeMatch(grade)?1:chassisOnly(row)):hits(key);
 let marked=0;
 const notNegative=()=>'not ('+codeSet(negatives)+')';
 const lanes:AjesDriveDictionaryLane[]=[],complete=new Set<string>(),seen=new Set<string>();
 const expected=new Map<string,number>(),consumed=new Map<string,number>();
 let all:number|undefined,unknown=0,result=0,failed=false;
 const readers=new Map<string,(rows:readonly unknown[])=>number>();
 function add(key:string,selector:string|(()=>string),fields:string[],evaluate:(row:Group,weight:number,keys:string[],groupKey:string)=>number,checkWeight=true){
  const scalar=!fields.length,projection=cols(fields),columns=projection.join(', ');
  const offsets=[0],makeBounds=[''];
  let trailingMake='',trailingGroups=0;

  if(!scalar&&checkWeight)add(key+'Weight',selector,[],(_r,w)=>{expected.set(key,w);if(!w)complete.add(key);return 0;});
  const order=fields.map(n=>maxLength[n]?'hex('+n.toLowerCase()+')':n.toLowerCase()).join(', ');
  const sql=(page:number)=>{
   need(Number.isSafeInteger(page)&&page>=1&&page<=(scalar?1:1000),'page');
   const offset=offsets[page-1];
   need(offset!==undefined,'coverage_order');
   const selection=typeof selector==='string'?selector:selector();
   const bound=makeBounds[page-1];
   // A new search window starts at a make already observed. Use an
   // inclusive bound, skipping only its own previously consumed groups.
   const condition=bound?"hex(marka_name)>=upper('"+bound+"')"+(selection?" and ("+selection+")":""):selection;
   const sqlWhere=condition?'('+base+') and ('+condition+')':base;
   return 'select count(*)'+(scalar?'':', '+columns)+' from stats where '+sqlWhere+
    (scalar?'':' group by '+columns+' order by '+order+' limit '+offset+','+stride);
  };
  lanes.push(Object.freeze({key,fields:Object.freeze(fields.slice()),scalar,sql}));
  readers.set(key,rows=>{
   need(!complete.has(key)&&Array.isArray(rows)&&rows.length>=1&&rows.length<=(scalar?1:stride),'page_size');
   let delta=0,weight=consumed.get(key)??0;
   const bound=expected.get(key);
   need(scalar||bound!==undefined,'coverage_order');
   for(const raw of rows){
    const item=readGroup(raw,fields,projection);
    if(!scalar){
     need(item.weight>0,'weight');
     const id=key+'|'+item.groupKey;
     need(!seen.has(id),'duplicate');seen.add(id);
     if(fields[0]==='MARKA_NAME'){
      const key=item.keys[0];
      trailingGroups=key===trailingMake?trailingGroups+1:1;
      trailingMake=key;
     }
    }
    weight=plus(weight,item.weight);
    if(key!=='total')need(all!==undefined&&weight<=all,'source_coverage');
    delta=plus(delta,evaluate(item.row,item.weight,item.keys,item.groupKey));
   }
   consumed.set(key,weight);
   // A short page can be a transport cut. Advance only by the distinct
   // groups actually received. A missing tail can never complete a proof.
   need(scalar||weight<=bound!,'partition_coverage');
   if(!scalar){
    const next=plus(offsets[offsets.length-1],rows.length),bound=makeBounds[makeBounds.length-1];
    const advance=next>=2000&&trailingGroups<next&&trailingMake!==bound&&/^(?:[0-9A-F]{2})+$/.test(trailingMake);
    offsets.push(advance?trailingGroups:next);
    makeBounds.push(advance?trailingMake:bound);
   }
   if(scalar||weight===bound)complete.add(key);
   if(key==='total'&&full)expected.set('selection',all!);
   if(key==='total'&&all===0)for(const lane of lanes)complete.add(lane.key);
   if(key==='codes'&&complete.has('codes')){
    expected.set('chassis',unknown);
    if(!unknown){complete.add('chassis');complete.add('chassisWeight');complete.add('markedWeight');}
   }
   return delta;
  });
 }
 add('total','',[],(_r,n)=>{all=n;expected.set('codes',n);return 0;});
 const annual=annualPlan(snapshot,query);
 const remaining=()=>codeSet(fallback)+' and not '+fast;
 const chassisPairs=new Set<string>();
 let preliminaryTotal=0;
 const technicalFields=facets?[...technical,'PW',...(filters?.color?['COLOR']:[])]:technical;
 if(full){
  // Fully selected source: every weighted group carries all inputs to the
  // local predicates. Only edits need an identity, never ordinary cars.
  add('selection','',technicalFields,(row,n)=>facets!.real(row,n),false);
 }else{
 add('codes','',selected.length?['PRIV','KUZOV']:['PRIV'],(row,n,keys)=>{
  const key=codeKey(keys[0]),kind=classifyCode(row.PRIV);
  if(kind==='positive')positives.add(key);
  else if(kind==='negative')negatives.add(key);
  else{fallback.add(key);unknown=plus(unknown,n);if(kind==='text')textCodes.add(key);}
  const delta=include(row)?n*hits(key):0;
  if(facets)preliminaryTotal=plus(preliminaryTotal,delta);
  return delta;
 },false);
 add('markedWeight',()=>codeSet(fallback)+' and '+fast,[],(_r,n)=>{
  need(complete.has('codes')&&n<=unknown&&(!selected.length||n===0),'partition_coverage');
  if(facets)preliminaryTotal=plus(preliminaryTotal,n);
  marked=n;expected.set('chassis',unknown-n);
  if(n===unknown)complete.add('chassis');
  return n;
 });
 add('chassisWeight',remaining,[],(_r,n)=>{need(complete.has('markedWeight')&&n+marked===unknown,'partition_coverage');return 0;});
 add('chassis',remaining,['MARKA_NAME','KUZOV'],(row,n,keys)=>{
  annual.chassis(row,keys[1]);
  const delta=include(row)?n*chassisOnly(row):0;
  if(facets&&delta){
   need(keys.every(k=>/^(?:[A-F0-9]{2})+$/.test(k)),'chassis_key');
   chassisPairs.add(keys.join('-'));preliminaryTotal=plus(preliminaryTotal,delta);
  }
  return delta;
 },false);
 if(facets){
  // Independently reweigh the D+C union, using only byte-exact keys already
  // classified by the complete code and chassis dictionaries.
  const preliminarySource=()=>{
   need(complete.has('codes')&&complete.has('chassis')&&complete.has('markedWeight'),'coverage_order');
   const pairs=[...chassisPairs].sort().map(s=>"upper('"+s+"')").join(',');
   const match=pairs?" or concat(hex(marka_name),'-',hex(kuzov)) in ("+pairs+")":'';
   return codeSet(positives)+' or ('+codeSet(fallback)+' and ('+fast+match+'))';
  };
  add('facets',preliminarySource,['MARKA_NAME','MODEL_NAME','KUZOV','ENG_V','TIME','PW'],(row,n,keys)=>{
   facets.observe(row,keys[1]);facets.raw(row,n);return 0;
  });
 }
 }
 add('invalid',identityAnomaly,[],(_r,n)=>{need(!n,'noncanonical_ids');return 0;});
 // Fixed comparison establishes whether string literals are case-stable.
 add('width',"hex('a')='41' or hex('A')='61'",[],()=>0);
 add('invalid11',"hex(upper('a'))<>'41' or hex(lower('A'))<>'61'",[],(_r,n)=>{need(!n,'noncanonical_ids');return 0;});
 add('invalid1','length('+rest+')>0',[],(_r,n)=>{need(!n,'noncanonical_ids');return 0;});
 if(!full){
 // Preserve double-decoding, text conflicts and Japanese exclusions.
 const signs=[...punctuation].filter(c=>!' _-+&#'.includes(c)).map(ordinarySymbol);
 const restText=remove(fields,[...allowedExpressions,...signs]);
 const nonordinary=sensitiveSpelling(restText);
 const spellingWeights=new Map<string,number>();
 const unindexed=(row:Group,n:number,keys:string[],spelling:boolean)=>{
  annual.observe(row,keys[common.indexOf('MODEL_NAME')],spelling);
  const included=admitted(row,empty,false,true);
  const delta=include(row)?n*(included-preliminary(row,keys[common.indexOf('PRIV')],keys[common.indexOf('GRADE')])):0;
  if(facets){
   if(included)facets.observe(row,keys[1]);
   facets.raw(row,delta);
  }
  return delta;
 };
 const titleFields=facets?[...common,'PW','TIME','ENG_V']:common;
 add('spelling',()=>notNegative()+' and '+nonordinary,titleFields,(row,n,keys,groupKey)=>{
  spellingWeights.set(groupKey,n);
  return unindexed(row,n,keys,true);
 });
 add('text',()=>notNegative()+' and '+textRisk(codeSet(fallback),codeSet(textCodes),fast),titleFields,(row,n,keys,groupKey)=>{
  // Identical projections make the intersection exact. Accept extra safe
  // spelling candidates, but never silently accept a conflicting weight.
  const covered=spellingWeights.get(groupKey);
  if(covered!==undefined){need(covered===n,'partition_coverage');return 0;}
  need(complete.has('spelling')&&ordinary(keys),'identity');
  return unindexed(row,n,keys,false);
 });
 add('annual',()=>{
  need(complete.has('spelling')&&complete.has('text')&&complete.has('chassis'),'coverage_order');
  const baseAnnual=annual.sql(remaining());
  if(!facets)return notNegative()+' and '+baseAnnual;
  need(complete.has('facets')&&consumed.get('facetsWeight')===preliminaryTotal,'facet_weight');
  return notNegative()+' and ('+baseAnnual+' or '+facets.annualSql()+')';
 },technicalFields,(row,n)=>{
  if(!include(row))return 0;
  const prior=n*admitted(row,empty,false,true),actual=n*admitted(row,snapshot,false);
  if(facets){
   facets.raw(row,-prior);
   need(facets.real(row,n)===actual,'annual_membership');
  }
  return actual-prior;
 });
 }
 if(edits.length)add('edited',hexSet('id',edits.sort()),['ID',...technicalFields],(row,n)=>{
  need(n===1&&edits.includes(String(row.ID)),'editor_identity');
  if(facets)return facets.real(row,n,true)+facets.real(row,-n);
  return include(row)?n*(admitted(row,snapshot,true)-admitted(row,snapshot,false)):0;
 });
 // Build the annual selector only after both spelling and text are complete.
 // Verify each independent aggregate weight before its own grouped pass.
 const rank=(key:string)=>key==='total'?0:key.startsWith('invalid')||key==='width'?1:key==='codes'?2:key==='facetsWeight'?5.2:key==='facets'?5.4:key==='annualWeight'?6:key==='annual'?7:key.endsWith('Weight')?3:key==='spelling'?4:5;
 lanes.sort((a,b)=>rank(a.key)-rank(b.key));
 return Object.freeze({
  weights(){return {fallbackWeight:unknown,chassisGrouped:consumed.get('chassis')||0,spellingGrouped:consumed.get('spelling')||0,textGrouped:consumed.get('text')||0,annualGrouped:consumed.get('annual')||0};},
  lanes:Object.freeze(lanes),get sourceTotal(){return all;},
  done:(key:string)=>complete.has(key),
  accept:(key:string,rows:readonly unknown[])=>{
   try{
    const reader=readers.get(key);
    need(!failed&&!!reader,'lane');
    const delta=reader!(rows);result=plus(result,delta);return delta;
   }catch(error){failed=true;throw error;}
  },
  ...(facets?{bins:()=>facets.finish(result)}:{}),
  finish:()=>{
   need(!failed&&all!==undefined&&lanes.every(l=>complete.has(l.key))&&result>=0&&result<=all!,'incomplete');
   return result;
  },
 });
}
