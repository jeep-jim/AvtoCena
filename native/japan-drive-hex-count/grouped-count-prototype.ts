// ISOLATED PROTOTYPE: disjoint WHERE partitions on the published stats schema.
// Membership is extracted from v6 unchanged. No source execution or exact-total claim.
export const JAPAN_GROUP_SCHEMA_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
export const JAPAN_GROUP_FIELDS=Object.freeze(['ID','MARKA_NAME','MODEL_NAME','YEAR','GRADE','KUZOV','ENG_V','PRIV','KPP','TIME','PW','STATUS','COLOR','BODY_TYPE','VEHICLE_CATEGORY','FUEL','AUCTION_TYPE'] as const);
const groupedPrograms=new WeakSet<object>();
export const isJapanGroupedCountQuery=(value:unknown):value is NonNullable<ReturnType<typeof compileJapanDriveGroupedPrototype>>=>Boolean(value&&typeof value==='object'&&groupedPrograms.has(value));
import {createHash} from 'node:crypto';
import type {CalculationIndex} from '/__verified_japan_release__/apps/web/lib/encyclopedia/calculation-index';
import {modelKey} from '/__verified_japan_release__/apps/web/lib/encyclopedia/calculation-index';
import {japanChassisCode,japanChassisDriveMakeKey,japanChassisDriveRows,lookupJapanChassisDrive} from '/__verified_japan_release__/apps/web/lib/encyclopedia/japan-chassis-drive';
import {japanDriveCountRules,japanDriveGroups} from './inherited-drive';
import {catalogBrandCanonicalSamples} from './inherited-brands';
import {heavyVehicleFamilies} from '/__verified_japan_release__/apps/web/lib/catalog/heavy-vehicle-families';
import {japanMakeSqlExclusion} from '/__verified_japan_release__/apps/web/lib/catalog/japan-vehicle-policy';
import {motorcycleSqlExclusion} from '/__verified_japan_release__/apps/web/lib/catalog/motorcycle-policy';
import {editorialSpecificationOptions} from '/__verified_japan_release__/apps/web/lib/catalog/editorial-specifications';

import {ajesQuery,type AjesQuery} from '/__verified_japan_release__/apps/web/lib/catalog/ajes-query';
import type {AjesAdmissionSnapshot} from '/__verified_japan_release__/apps/web/lib/catalog/ajes-admission';


export const JAPAN_DRIVE_COUNT_PREDICATE='japan-drive-unknown-weight-diagnostic-v2';
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const quoted=(value:string)=>"'"+value.replaceAll('\\','\\\\').replaceAll("'","''")+"'";
const escaped=(value:string)=>value.replace(/[\\^$.*+?()[\]{}|]/g,'\\$&');
const word=(value:string)=>'(^|[^A-Z0-9_])('+value+')($|[^A-Z0-9_])';
const ascii=(value:string)=>/^[\x20-\x25\x27-\x7e]*$/.test(value);
const hex=(value:string)=>Buffer.from(value).toString('hex').toUpperCase();

/** Literal alternatives share prefixes without SQL subqueries or a codec. */
function exactPattern(values:string[]):string|undefined {
 type Node={end:boolean;next:Map<string,Node>};
 const root:Node={end:false,next:new Map()};
 for(const value of [...new Set(values)].sort()){
  let node=root;
  for(const char of value){if(!node.next.has(char))node.next.set(char,{end:false,next:new Map()});node=node.next.get(char)!;}
  node.end=true;
 }
 if(!root.next.size&&!root.end)return;
 const emit=(node:Node):string=>{
  const choices=[...node.next].map(([char,child])=>escaped(char)+emit(child));
  if(!choices.length)return '';
  const expression=choices.length===1?choices[0]:'('+choices.join('|')+')';
  return node.end?'('+expression+')?':expression;
 };
 return '^('+emit(root)+')$';
}

// A source make key drops punctuation. The SQL uses this only on ASCII
// names without ampersands. Other spellings stay in native evaluation.
const punct='[^A-Z0-9&]*';
const keyPattern=(key:string)=>punct+[...key].join(punct)+punct;
const makeAliases=(make:string)=>make==='HONDA'?[make,'HONDAOFTHAILAND']:make==='NISSAN'?[make,'NISSANMT']:[make];
const token=(value:unknown)=>String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
const present=(value:unknown)=>value!==undefined&&value!==null&&value!==''&&value!==0&&token(value)!=='unknown';
type AnnualRisk={key:string;year:number;mass:boolean;body:boolean;pickup:boolean};
const annualCache=new WeakMap<CalculationIndex,AnnualRisk[]>();
/** These are unresolved admission effects, not invented donor choices. Normal
 * passenger body facts do not alter admission; possible truck/bus/pickup/mass
 * changes stay unknown unless their effect is already excluded by the row. */
function annualRisks(index:CalculationIndex):AnnualRisk[]{
 const saved=annualCache.get(index);if(saved)return saved;
 const rows=new Map<string,AnnualRisk>();
 for(const [key,facts] of Object.entries(index.models))for(const fact of facts){
  if(!Number.isSafeInteger(fact.year)||!(/^[a-z0-9]*:[a-z0-9]*$/).test(key))continue;
  const body=token(fact.values.bodyType),mass=fact.values.grossVehicleWeightKg;
  const excluded=/\b(?:coach|bus|minibus|microbus|motorcycle|motorbike|scooter|moped|quadbike|atv|truck|lorry)\b|автобус|мотоцикл|мотороллер|скутер|мопед|квадроцикл|摩托车|摩托車|オートバイ|二輪|오토바이|forklift|excavator|bulldozer|tractor|machinery|погрузчик|экскаватор|трактор|工程机械|грузов|货车|卡车|轻卡|微卡/i.test(body)||/^(?:マイクロ)?バス$/.test(body);
  const pickup=/\bpick[ -]?up\b|пикап|皮卡|^up($|[^A-Za-z0-9_])/i.test(body);
  const heavy=present(mass)&&Number.isFinite(Number(mass))&&Number(mass)>3500;
  if(!heavy&&!(present(fact.values.bodyType)&&(excluded||pickup)))continue;
  const id=key.toUpperCase()+'&'+fact.year;
  const row=rows.get(id)||{key:key.toUpperCase(),year:fact.year,mass:false,body:false,pickup:false};
  row.mass ||= heavy;row.body ||= excluded;row.pickup ||= pickup;rows.set(id,row);
 }
 const result=[...rows.values()].sort((a,b)=>(a.key+'&'+a.year).localeCompare(b.key+'&'+b.year));
 annualCache.set(index,result);return result;
}

const registryPattern=(()=>{
 const groups=new Map<string,string[]>();
 for(const row of japanChassisDriveRows()){
  const make=japanChassisDriveMakeKey(row.make),code=japanChassisCode(row.chassisCode);
  if(lookupJapanChassisDrive(make,code)!=='awd')continue;
  // Use the brand-bound registry directly. A prefixed source code is
  // normalized twice on the LIST path (resolver, then registry lookup).
  if(!/^[A-Z0-9]+$/.test(make)||!ascii(code))throw Error('japan_count_registry');
  const codes=groups.get(make)??[];codes.push(code);groups.set(make,codes);
 }
 return '^('+[...groups].map(([make,codes])=>'('+makeAliases(make).map(keyPattern).join('|')+')&([A-Z0-9]{1,3}-){0,2}'+exactPattern(codes)!.slice(1,-1)).join('|')+')$';
})();
const brandAliases=(()=>{
 const aliases=new Map<string,string>();
 for(const sample of catalogBrandCanonicalSamples()){
  if(!ascii(sample))continue;
  const key=sample.toUpperCase().replace(/[^A-Z0-9]/g,''),canonical=modelKey(sample,'X').split(':')[0].toUpperCase();
  if(key!==canonical)aliases.set(key,canonical);
 }
 return aliases;
})();
/** The current AJ contract declares required stats fields and no BODY_TYPE or
 * VEHICLE_CATEGORY. An existing saved projection can add either column. No
 * supplier schema query, alternate table or missing-column JOIN is used.
 * Unsupported local filters retain the ordinary unknown/known-zero path. */
export type GroupedCompilerRefusal={code:'input'|'constraint_fields'|'editorial_specifications';guard:1|2|3|4};
export const GROUPED_CONSTRAINT_FIELDS=Object.freeze(['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw','transmission','drive','bodyType','engineCode','grossVehicleWeightKg','generation','chassisCode']);
const astraConstraintFields=new Set(['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','motorPeakKw','drive','transmission','bodyType','engineCode','batteryKwh','astraIdentity']);
export const GROUPED_LEGACY_POWER_FIELDS=Object.freeze(['powerHp','powerDataSource','powerDataConfidence']);
/** Native ASTRA references can supply certified power30/pricing metadata. They
 * cannot supply an annual drive/body/mass fact: the producer namespace and
 * year=0 are distinct from ordinary model-year lookup. Leave the original
 * snapshot intact for native evaluation. Only this known shape receives the
 * exemption; every other fact retains the original constraint-field guard. */
export function isGroupedTechnicalAstraFact(key:string,fact:any):boolean {
 const record=(value:any)=>value&&typeof value==='object'&&!Array.isArray(value);
 return key.startsWith('@astra-power30:')&&fact?.year===0
  &&record(fact.constraints)&&Object.keys(fact.constraints).every(field=>astraConstraintFields.has(field))
  &&record(fact.values)&&Object.keys(fact.values).every(field=>field==='power30MinKw')
  &&record(fact.sources)&&Object.keys(fact.sources).every(field=>field==='power30MinKw');
}
export function compileJapanDriveGroupedPrototype(input:AjesQuery,snapshot:AjesAdmissionSnapshot,binding:{requestedQueryHash:string;localEpoch:string;sourceFields?:readonly string[];schemaContractSha256:string},onRefusal?:(value:GroupedCompilerRefusal)=>void) {
 const refuse=(code:GroupedCompilerRefusal['code'],guard:GroupedCompilerRefusal['guard']):undefined=>{onRefusal?.({code,guard});return undefined;};
 if(binding.schemaContractSha256!==JAPAN_GROUP_SCHEMA_SHA256||Object.keys(input).some(key=>!['table','drive','page','pageSize'].includes(key)))return refuse('input',1);
 // Unknown cohorts omit non-membership data such as mileage, prices and IDs.
 // Future index constraints cannot silently turn those omitted facts into
 // membership discriminators. The current index compiler emits this set.
 const constraintFields=new Set(GROUPED_CONSTRAINT_FIELDS);
 if(Object.entries(snapshot.calculationIndex?.models??{}).some(([key,facts])=>facts.some(fact=>
  !isGroupedTechnicalAstraFact(key,fact)&&Object.keys(fact.constraints??{}).some(field=>!constraintFields.has(field)))))return refuse('constraint_fields',2);
 const source=ajesQuery({...input,aggregate:'count'},snapshot.calculationIndex);
 if((input.table??'stats')!=='stats'||input.drive!=='awd'||!snapshot.calculationIndex
  ||input.color||input.fuel||input.transmission||input.pickup||input.engineFrom!==undefined||input.engineTo!==undefined
  ||input.powerFrom!==undefined||input.powerTo!==undefined||input.sourceModelCandidates||input.sourceSelection||input.sourceBodyPriority
  ||input.sourceBodyPartition||input.sourceBodyPartitionLane||input.sourcePhase||input.countIdentity)return refuse('input',3);
 if(!/^[a-f0-9]{64}$/.test(binding.requestedQueryHash)||!/^[a-f0-9]{64}$/.test(binding.localEpoch))throw Error('japan_count_context');
 const sourceWhere=source.sql.slice(source.sql.indexOf(' where ')+7);
 const from=/\byear>=([0-9]+)/.exec(sourceWhere),to=/\byear<=([0-9]+)/.exec(sourceWhere);
 if(!from||!to||!source.sql.startsWith('select count(*) from stats where '))throw Error('japan_count_source');
 const yearFrom=Number(from[1]),yearTo=Number(to[1]);
 const fields=new Set(binding.sourceFields?.map(field=>field.toUpperCase()));
 // Only fields in the provider's published aj_bids schema may be referenced.
 // If the current LIST schema differs, do not discard the extra evidence.
 const extras=new Set(['BODY_TYPE','VEHICLE_CATEGORY','FUEL']);
 if([...extras].some(x=>fields.has(x))||!['ID','MARKA_NAME','MODEL_NAME','YEAR','AUCTION_TYPE','GRADE','PRIV','KUZOV','STATUS','FINISH','ENG_V','PW','KPP','TIME','COLOR'].every(x=>fields.has(x)))return refuse('input',3);
 const patterns:Record<string,string>={};
 const rules=japanDriveCountRules();
 // Unicode letter/number boundaries coincide with ASCII boundaries inside the
 // covered row domain. '&' separates fields and is forbidden inside that domain.
 const asciiPattern=(value:string)=>value.replaceAll('\\p{L}\\p{N}','A-Z0-9').replaceAll('([ -]|$)','([ -]|&|$)');
 patterns.x=asciiPattern(rules.text.awd);
 patterns.o=asciiPattern('('+rules.grade.fwd+')|('+rules.grade.rwd+')');
 patterns.v=asciiPattern('('+rules.text.fwd+')|('+rules.text.rwd+')');
 patterns.w=asciiPattern(rules.two);
 patterns.n=asciiPattern('('+rules.negative+')|('+rules.conditional+')');
 // Any model/year-specific drive consensus changes the native fallback.
 // Keep that make/model in the set of cohorts resolved locally.
 const driveExceptions=japanDriveGroups(snapshot.calculationIndex);
 const excluded=[...new Set([japanMakeSqlExclusion(),motorcycleSqlExclusion()].flatMap(sql=>[...sql.matchAll(/'([^']+)'/g)].map(match=>match[1])))];
 patterns.e=exactPattern(excluded)!.slice(0,-1)+'&|'+[...heavyVehicleFamilies,{make:'MAZDA',models:['TITAN']},{make:'NISSAN',models:['CIVILIAN']}]
  .map(family=>'^'+escaped(family.make)+'&('+family.models.map(escaped).join('|')+')($|[ /-])').join('|');
 patterns.b=word('BUS|MINIBUS|MICROBUS|MOTORCYCLE|MOTORBIKE|SCOOTER|MOPED|QUADBIKE|ATV');
 patterns.h='FORKLIFT|EXCAVATOR|BULLDOZER|TRACTOR|MACHINERY';
 const editorial:Record<string,string[]>={ed_hidden:[],ed_awd:[],ed_nonAwd:[],ed_body:[],ebp:[],ed_native:[]};
 for(const [id,entry] of Object.entries(snapshot.editorial.entries)){
  if(entry.market!=='japan'||entry.sourceId!=='ajes_japan_feed')continue;
  if(entry.id!==id||id!=='ajes-stats-'+entry.sourceOfferId||!/^[A-Za-z0-9_-]{1,64}$/.test(entry.sourceOfferId))throw Error('japan_count_editorial_identity');
  const value=hex(entry.sourceOfferId),specs=entry.specifications;
  if(entry.status!=='visible'){editorial.ed_hidden.push(value);continue;}
  if(specs&&(Object.keys(specs).some(key=>!['drive','bodyType','transmission','color',...GROUPED_LEGACY_POWER_FIELDS].includes(key))
   ||specs.drive!==undefined&&!editorialSpecificationOptions.drive.some(([drive])=>drive===specs.drive)
   ||specs.bodyType!==undefined&&!editorialSpecificationOptions.bodyType.some(([body])=>body===specs.bodyType)))return refuse('editorial_specifications',4);
  // Preserve the exact native ordering of legacy power edits and downstream
  // rules. Keep their IDs outside every SQL early-zero/known branch.
  if(specs&&GROUPED_LEGACY_POWER_FIELDS.some(field=>Object.hasOwn(specs,field)))editorial.ed_native.push(value);
  if(specs?.drive)(specs.drive==='awd'?editorial.ed_awd:editorial.ed_nonAwd).push(value);
  if(specs?.bodyType){editorial.ed_body.push(value);if(specs.bodyType==='pickup')editorial.ebp.push(value);}
 }
 const editorialIds=Object.values(snapshot.editorial.entries).filter(entry=>entry.market==='japan'&&entry.sourceId==='ajes_japan_feed')
  .map(entry=>entry.sourceOfferId).sort();
 // No DDL, session mutations, SQL subqueries, joins or server-side functions
 // supplied by the caller. One GROUP BY returns counts, never ordinary lots.
 const nativeNames=new Set<string>();
 const atRisk=new Map<string,Set<string>>();
 const mark=(make:string,model:string)=>{
  const k=make.toUpperCase(),m=model.toUpperCase();
  if(!/^[A-Z0-9]+$/.test(k)||!/^[A-Z0-9]+$/.test(m))throw Error('japan_count_risk');
  const values=atRisk.get(k)??new Set();values.add(m);atRisk.set(k,values);
 };
 for(const row of annualRisks(snapshot.calculationIndex)){
  if(row.year<yearFrom||row.year>yearTo||!row.body&&!row.mass)continue;
  const [make,model]=row.key.split(':');mark(make,model);
 }
 for(const {make,model} of driveExceptions)for(const alias of makeAliases(make))mark(alias,token(model));
 for(const [make,models] of atRisk){
  const keys=[make,...Array.from(brandAliases).filter(([,to])=>to===make).map(([from])=>from)];
  nativeNames.add('('+keys.map(keyPattern).join('|')+')&('+[...models].map(keyPattern).join('|')+')');
 }
 const norm=(s:string)=>"upper(trim(ifnull("+s+",'')))";
 const b=norm('marka_name'),m=norm('model_name'),p=norm('priv'),g=norm('grade'),c=norm('kuzov');
 const cat=(...n:string[])=>'concat('+n.join(",'&',")+")";
 const mt=cat(b,m),title="trim(concat("+b+",' ',"+m+",' ',"+g+"))",u=cat(p,g),v=cat(m,title),w=cat(u,v);
 const re=(x:string,r:string)=>x+' regexp '+quoted(r);
 const inList=(x:string,values:string[])=>x+' in ('+values.map(quoted).join(',')+')';
 const isEdit=editorialIds.length?inList('hex(id)',editorialIds.map(hex)):'0';
 const clean="concat(marka_name,model_name,grade,priv,kuzov,status) regexp '^[ -%''-~]*$'";
 const recognized=Object.values(rules.sourceCodes).flat();
 // Known outcomes are split into independent K0 and K1 counters. Never
 // conflate a 2WD conflict, negative assertion or ambiguous grade with AWD.
 const fastDrive="case when "+inList(p,recognized)+" then "+inList(p,rules.sourceCodes.awd)
  +" when "+[re(w,patterns.n),re(u,patterns.o),re(v,patterns.v),re(w,patterns.w)].join(" or ")+" then 0"
  +" when "+re(w,patterns.x)+" then 1 else "+re(cat(b,c),registryPattern)+" end";
 const rejected=[b+"=''",m+"=''",norm('status')+"!='SOLD'",re(mt,patterns.e),re(cat(m,g),patterns.b),re(title,patterns.h)].join(' or ');
 const dependsOnNative=[isEdit,"not ("+clean+")",re(title,word('TRUCK|LORRY')),re(c,'^([A-Z0-9]{1,3}-){2}|^[A-Z0-9]{1,3}-($|[ ])'),
  re(mt,'[ ]{2}'),...nativeNames.size?[re(mt,'^('+[...nativeNames].join('|')+')$')]:[]].join(' or ');
 // Year, auction_type and finish are integer columns. Non-empty status,
 // year range and positive finish are fixed in sourceWhere. id is the
 // provider's primary key. Noncanonical ids invalidate the proof entirely.
 const invalidIdentity="id not regexp '^[A-Za-z0-9_-]{1,64}$'";
 const earlyKnownZero="not ("+isEdit+") and "+inList("hex("+p+")",[...rules.sourceCodes.fwd,...rules.sourceCodes.rwd].map(hex));
 const membership="case when "+invalidIdentity+" then '2' when "+earlyKnownZero+" then '0' when "+dependsOnNative+" then 'U'"
  +" when "+rejected+" then '0' when "+fastDrive+" then '1' else '0' end";
 // The original CASE can return U only at its third branch. Keep all three
 // WHEN conditions and their order; later K0/K1 branches can only return 0.
 // Using CASE rather than NOT/AND distribution preserves SQL NULL decisions.
 const minimalUnknownMembership="case when "+invalidIdentity+" then 0 when "+earlyKnownZero
  +" then 0 when "+dependsOnNative+" then 1 else 0 end";
 // Reuse the exact CASE rather than distributing its predicates. This keeps
 // SQL NULL handling, editorial precedence and all early-zero branches.
 const selectWhere=(label:string)=>"("+sourceWhere+") and ("+membership+")="+quoted(label);
 const knownWhere=selectWhere('1'),unknownWhere=selectWhere('U'),invalidWhere=selectWhere('2');
 const ordinaryWhere=unknownWhere+" and not ("+isEdit+")";
 const editorialWhere=unknownWhere+" and ("+isEdit+")";
 // Every string is independently HEX projected; integer fields remain integer.
 // Do not apply HEX(integer): MySQL represents its numeric value, not UTF-8.
 const dimensions=JAPAN_GROUP_FIELDS.filter(field=>field!=='ID'&&!extras.has(field));
 const expression=(field:string)=>['YEAR','ENG_V','AUCTION_TYPE'].includes(field)?field.toLowerCase():"hex("+field.toLowerCase()+")";
 const project=(withId:boolean)=>(withId?['ID',...dimensions]:dimensions).map(expression);
 const query=(name:string,sql:string)=>Object.freeze({name,table:'stats' as const,kind:'count' as const,
  sql,queryHash:sha(sql),page:1 as const,pageSize:500 as const,empty:Boolean(source.empty)});
 const queries=Object.freeze({
  known:query('known',"select count(*) from stats where "+knownWhere),
  fullUnknownWeight:query('fullUnknownWeight',"select count(*) from stats where "+unknownWhere),
  unknownWeight:query('unknownWeight',"select count(*) from stats where ("+sourceWhere+") and ("+minimalUnknownMembership+")=1"),
  ordinaryWeight:query('ordinaryWeight',"select count(*) from stats where "+ordinaryWhere),
  editorialWeight:query('editorialWeight',"select count(*) from stats where "+editorialWhere),
  invalid:query('invalid',"select count(*) from stats where "+invalidWhere),
  ordinary:query('ordinary',"select count(*), "+project(false).join(', ')+" from stats where "+ordinaryWhere+" group by "+project(false).join(', ')+" limit 500"),
  editorial:query('editorial',"select count(*), "+project(true).join(', ')+" from stats where "+editorialWhere+" group by "+project(true).join(', ')+" limit 500")
 });
 const program=Object.freeze({table:'stats' as const,kind:'count' as const,driveGroups:true as const,
  sql:queries.unknownWeight.sql,page:1 as const,pageSize:500 as const,empty:Boolean(source.empty),
  fields:JAPAN_GROUP_FIELDS,dimensions:Object.freeze(dimensions),editorialIds:Object.freeze(editorialIds),
  sourceWhere,membership,minimalUnknownMembership,isEdit,queries,
  proof:Object.freeze({version:1,kind:'japan-admitted-disjoint',predicateVersion:JAPAN_DRIVE_COUNT_PREDICATE,
   coverage:'complete-disjoint-refresh',requestedQueryHash:binding.requestedQueryHash,
   queryHash:queries.unknownWeight.queryHash,partitionHash:sha(JSON.stringify(Object.values(queries).map(q=>q.queryHash))),localEpoch:binding.localEpoch,
   schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,identityMode:'documented-primary-key-canonical-guard',
   optionalFieldsMode:'verified-native-list-schema',atomicSourceSnapshot:false,
   sourceSyntaxVerified:false,groupingEqualityVerified:false})});
 groupedPrograms.add(program);return program;
}
