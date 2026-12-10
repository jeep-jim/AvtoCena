// ISOLATED PROTOTYPE: inherited guarded decision, one derived aggregate query.
// This module is not installed in native. See INSTALL.md for proof boundaries.
export const JAPAN_GROUP_SCHEMA_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
export const JAPAN_GROUP_FIELDS=Object.freeze(['ID','MARKA_NAME','MODEL_NAME','YEAR','GRADE','KUZOV','ENG_V','PRIV','KPP','TIME','PW','STATUS','COLOR','BODY_TYPE','VEHICLE_CATEGORY','FUEL','AUCTION_TYPE'] as const);
const groupedPrograms=new WeakSet<object>();
export const isJapanGroupedCountQuery=(value:unknown):value is NonNullable<ReturnType<typeof compileJapanDriveGroupedPrototype>>=>Boolean(value&&typeof value==='object'&&groupedPrograms.has(value));
import {createHash} from 'node:crypto';
import type {CalculationIndex} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/encyclopedia/calculation-index';
import {modelKey} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/encyclopedia/calculation-index';
import {japanChassisCode,japanChassisDriveMakeKey,japanChassisDriveRows,lookupJapanChassisDrive} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/encyclopedia/japan-chassis-drive';
import {japanDriveCountRules,japanDriveGroups} from './inherited-drive';
import {catalogBrandCanonicalSamples} from './inherited-brands';
import {heavyVehicleFamilies} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/heavy-vehicle-families';
import {japanMakeSqlExclusion} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/japan-vehicle-policy';
import {motorcycleSqlExclusion} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/motorcycle-policy';
import {editorialSpecificationOptions} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/editorial-specifications';
import {japanSourceBodyLabels} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/japan-source-body';
import {ajesQuery,type AjesQuery} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/ajes-query';
import type {AjesAdmissionSnapshot} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/ajes-admission';
import {AjesUnavailable} from '/workspace/scratch/cc9df2a4e4e2/native/apps/web/lib/catalog/ajes-access-policy';

export const JAPAN_DRIVE_COUNT_PREDICATE='japan-drive-flat-v1';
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

/** Expand generated identifiers only; literals (including quotes/backslashes)
 * retain their exact bytes. The native source predicate is never rewritten. */
function substitute(sql:string,names:Record<string,string>):string {
 let output='';
 for(let at=0;at<sql.length;){
  if(sql[at]==="'"){
   const start=at++;
   while(at<sql.length){
    if(sql[at]==='\\'){at+=2;continue;}
    if(sql[at]==="'"){if(sql[at+1]==="'"){at+=2;continue;}at++;break;}
    at++;
   }
   output+=sql.slice(start,at);continue;
  }
  const match=/^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(at));
  if(match){const key=match[0];output+=Object.hasOwn(names,key)?'('+names[key]+')':key;at+=key.length;}
  else output+=sql[at++];
 }
 return output;
}
const normalized=(value:string)=>`upper(trim(ifnull(${value},'')))`;
const asciiKey=(value:string)=>Array.from({length:95},(_,i)=>String.fromCharCode(i+32))
 .filter(char=>!/[A-Za-z0-9]/.test(char)&&char!=='&')
 .reduce((sql,char)=>`replace(${sql},${quoted(char)},'')`,value);
const stripPrefix=(value:string)=>`case when ${value} regexp '^[A-Z0-9]{1,3}-' then substr(${value},locate('-',${value})+1) else ${value} end`;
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
 const values:string[]=[];
 for(const row of japanChassisDriveRows()){
  const make=japanChassisDriveMakeKey(row.make),code=japanChassisCode(row.chassisCode);
  if(lookupJapanChassisDrive(make,code)==='awd')for(const alias of makeAliases(make))values.push(alias+'&'+code);
 }
 return exactPattern(values)!;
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
 const bodyField='BODY_TYPE',categoryField='VEHICLE_CATEGORY';
 const patterns:Record<string,string>={r:registryPattern};
 const rules=japanDriveCountRules();
 // Unicode letter/number boundaries coincide with ASCII boundaries inside the
 // covered row domain. '&' separates fields and is forbidden inside that domain.
 const asciiPattern=(value:string)=>value.replaceAll('\\p{L}\\p{N}','A-Z0-9').replaceAll('([ -]|$)','([ -]|&|$)');
 patterns.x=asciiPattern(rules.text.awd);
 patterns.o=asciiPattern('('+rules.grade.fwd+')|('+rules.grade.rwd+')');
 patterns.v=asciiPattern('('+rules.text.fwd+')|('+rules.text.rwd+')');
 patterns.w=asciiPattern(rules.two);
 patterns.n=asciiPattern('('+rules.negative+')|('+rules.conditional+')');
 const add:string[]=[],veto:string[]=[];
 for(const group of japanDriveGroups(snapshot.calculationIndex)){
  if(group.year<yearFrom||group.year>yearTo||!ascii(group.model+group.chassis))continue;
  const prior=lookupJapanChassisDrive(group.make,group.chassis);
  const resolved=!group.drive||prior&&prior!==group.drive?undefined:group.drive;
  if((prior==='awd')===(resolved==='awd'))continue;
  for(const make of makeAliases(group.make))(resolved==='awd'?add:veto).push([make,group.model,group.year,group.chassis].join('&'));
 }
 for(const [name,values] of [['fa',add],['fv',veto]] as const){const expression=exactPattern(values);if(expression)patterns[name]=expression;}
 const excluded=[...new Set([japanMakeSqlExclusion(),motorcycleSqlExclusion()].flatMap(sql=>[...sql.matchAll(/'([^']+)'/g)].map(match=>match[1])))];
 patterns.e=exactPattern(excluded)!.slice(0,-1)+'&|'+[...heavyVehicleFamilies,{make:'MAZDA',models:['TITAN']},{make:'NISSAN',models:['CIVILIAN']}]
  .map(family=>'^'+escaped(family.make)+'&('+family.models.map(escaped).join('|')+')($|[ /-])').join('|');
 patterns.b=word('BUS|MINIBUS|MICROBUS|MOTORCYCLE|MOTORBIKE|SCOOTER|MOPED|QUADBIKE|ATV');
 patterns.h='FORKLIFT|EXCAVATOR|BULLDOZER|TRACTOR|MACHINERY';patterns.cb=word('COACH');patterns.tr=word('TRUCK|LORRY');patterns.pw=word('PICK[ -]?UP');
 const labels=(values:string[])=>'^('+values.map(value=>escaped(value).replaceAll(' ',' +')).join('|')+')$';
 patterns.bk=labels(japanSourceBodyLabels(editorialSpecificationOptions.bodyType.map(([body])=>body)).filter(ascii).map(value=>value.toUpperCase()));
 patterns.bp=labels(japanSourceBodyLabels(['pickup']).filter(ascii).map(value=>value.toUpperCase()));patterns.cx='^(N[23]|M[23])G?$|^L[1-7](E(-[A-Z0-9]+)?)?$';
 patterns.ps=word('HILUX +(SURF|SPORT +RUNNER)');
 const pickupFamilies=[['TOYOTA','HILUX|TACOMA|TUNDRA'],['FORD','RANGER|F( +|-)?150'],['VOLKSWAGEN|VW','AMAROK'],
  ['MITSUBISHI','L( +|-)?200|TRITON'],['NISSAN','NAVARA|FRONTIER|NP300|TITAN'],['ISUZU','D( +|-)?MAX|RE( +|-)?MAX|RUIMAI'],
  ['CHEVROLET','COLORADO|SILVERADO|S10'],['GMC','SIERRA|CANYON'],['JEEP','GLADIATOR'],['SSANG *YONG|KGM|KG +MOBILITY','REXTON +SPORTS|MUSSO +(GRAND|SPORTS|KHAN)'],
  ['GREAT +WALL|GWM','POER|PAO|CANNON|WINGLE|KING +KONG'],['HONDA','RIDGELINE'],['HYUNDAI','SANTA +CRUZ'],['RENAULT','ALASKAN'],['MAZDA','BT( +|-)?50'],['PEUGEOT','LANDTREK'],['MAXUS|LDV','T60|T70|T90']];
 const familyModel=(model:string)=>'([^&]*[^A-Z0-9_])?('+model+')($|[^A-Z0-9_])';
 patterns.pf=pickupFamilies.map(([make,model])=>'^([^&]*('+make+')[^&]*)&'+familyModel(model)).join('|')+'|^(RAM|DODGE)&'+familyModel('(RAM *)?(1500|2500|3500)');
 patterns.pg=word('PICK( +|-)?UP|DOUBLE +CAB|SINGLE +CAB|CREW +CAB');patterns.pm='SSANG *YONG|KGM|KG +MOBILITY';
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
 for(const [key,values] of Object.entries(editorial)){const expression=exactPattern(values);if(expression)patterns[key]=expression;}
 const risks=annualRisks(snapshot.calculationIndex).filter(row=>row.year>=yearFrom&&row.year<=yearTo);
 for(const effect of ['mass','body','pickup'] as const){const expression=exactPattern(risks.filter(row=>row[effect]).map(row=>row.key+'&'+row.year));if(expression)patterns['ar_'+effect]=expression;}
 const riskMakes=new Set(risks.map(row=>row.key.split(':')[0]));
 const aliases=new Map<string,string[]>();
 for(const [key,canonical] of brandAliases)if(riskMakes.has(key)||riskMakes.has(canonical)){
  const values=aliases.get(canonical)||[];values.push(key);aliases.set(canonical,values);
 }
 const hit=(name:string,value:string)=>patterns[name]?`${value} regexp ${name}0`:'0';
 const knownCodes=Object.values(rules.sourceCodes).flat(),hexList=(values:string[])=>values.map(value=>quoted(hex(value))).join(',');
 let resolved="concat(k,'&',ccc) regexp r0";
 const groupKey="concat(k,'&',m,'&',y,'&',cc)";
 if(patterns.fv)resolved=`(${resolved} and not (${hit('fv',groupKey)}))`;
 if(patterns.fa)resolved=`(${resolved} or ${hit('fa',groupKey)})`;
 const drive=`case when ${hit('ed_awd','hex(i)')} then 1 when ${hit('ed_nonAwd','hex(i)')} then 0 when hex(p) in (${hexList(knownCodes)}) then hex(p) in (${hexList(rules.sourceCodes.awd)}) when w regexp n0 or u regexp o0 or v regexp v0 or w regexp w0 then 0 when w regexp x0 then 1 else ${resolved} end`;
 const inferred="not (mi regexp ps0) and ((concat(b,'&',mi) regexp pf0) or (mi regexp pg0) or (b regexp pm0 and y>=2018 and mi regexp '^MUSSO( |$)') or (hex(b)='464F5244' and y>=2021 and mi regexp '^MAVERICK( |$)'))";
 const bodyRisk=Boolean(patterns.ar_body||patterns.ar_pickup),annualKey=bodyRisk||patterns.ar_mass;
 const makeKey=aliases.size?`case ${[...aliases].map(([value,keys])=>`when k in (${keys.map(quoted).join(',')}) then ${quoted(value)}`).join(' ')} else k end`:'k';
 const finalPickup=`case when ${hit('ebp','hex(i)')} then 1 when ${hit('ed_body','hex(i)')} then 0 else sp or (not sk and ip) end`;
 const truck="concat(b,' ',m,' ',g) regexp tr0 and not (concat(b,' ',m,' ',g) regexp pw0 or bp)";
 const bodyUncovered=bodyRisk?`not bk and not bo and (${hit('ar_body','ak')} or (${hit('ar_pickup','ak')} and (${truck})))`:'0';
 const pre="b='' or m='' or i not regexp '^[A-Za-z0-9_-]{1,64}$' or hex(ss)!='534F4C44' or (au regexp '^[0-9]+([.][0-9]+)?$' and au=1) or concat(b,'&',m) regexp e0 or concat(m,' ',g,' ',bt) regexp b0 or bt regexp cb0 or vc regexp cx0";
 const earlyZero=`zi and (i not regexp '^[A-Za-z0-9_-]{1,64}$' or ${hit('ed_hidden','hex(i)')} or ${hit('ed_nonAwd','hex(i)')} or (not (${hit('ed_awd','hex(i)')}) and hex(p) in (${hexList([...rules.sourceCodes.fwd,...rules.sourceCodes.rwd])})))`;
 const decision=`case when ${hit('ed_native','hex(i)')} then 5 when ${earlyZero} then 0 when not z then 2 when ${pre} then 0 when ${hit('ed_hidden','hex(i)')} then 0 when not d then 0 when concat(b,' ',m,' ',g) regexp h0 then 0 when ${bodyUncovered} then 3 when ${truck} then 0 when ${hit('ar_mass','ak')} then 4 else 1 end`;
 let names:Record<string,string>={i:'id',y:'year',f:'finish',ss:'status',au:'auction_type',b:'marka_name',m:'model_name',g:'grade',p:'priv',c:'kuzov',bt:bodyField,vc:categoryField};
 names.ax=`concat_ws('',id,year,finish,status,auction_type,marka_name,model_name,grade,priv,kuzov,${bodyField},${categoryField})`;
 const addNames=(values:Record<string,string>)=>{names={...names,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,substitute(value,names)]))};};
 addNames({i:"trim(ifnull(i,''))",y:'trim(y)',...Object.fromEntries(['ss','au','b','m','g','p','c','bt','vc'].map(key=>[key,normalized(key)])),
  zi:"hex(concat('',ifnull(i,''))) regexp '^(2[0-57-9A-F]|[3-6][0-9A-F]|7[0-E])*$'",
  z:"hex(ax) regexp '^(2[0-57-9A-F]|[3-6][0-9A-F]|7[0-E])*$' and length(ax)<1024 and trim(y) regexp '^[0-9]{4}$' and trim(f) regexp '^[0-9]{1,15}([.][0-9]{1,2})?$' and (not trim(ifnull(au,'')) regexp '^[0-9]+([.][0-9]+)?$' or trim(au) regexp '^[0-9]{1,9}([.][0-9]{1,2})?$')"});
 addNames({k:asciiKey('b'),cc:stripPrefix('c'),bs:'bt',mi:"trim(concat(m,' ',g))",u:"concat(p,'&',g)",v:"concat(m,'&',trim(concat(b,' ',m,' ',g)))"});
 addNames({w:"concat(u,'&',v)",ccc:stripPrefix('cc')});
 for(const [key,value] of Object.entries(patterns))names[key+'0']=quoted(value);
 addNames({d:drive,sk:'bs regexp bk0',sp:'bs regexp bp0',ip:inferred,ak:annualKey?`concat(${makeKey},':',${asciiKey('m')},'&',y)`:"''"});
 addNames({bk:bodyRisk?'sk or ip':'1',bp:finalPickup,bo:bodyRisk?hit('ed_body','hex(i)'):'1'});
 const predicate=substitute(decision,names),id=names.i,validId=`${id} regexp '^[A-Za-z0-9_-]{1,64}$'`;
 // An unknown cohort carries every raw LIST membership input, never a price,
 // image, lot record or detail-only INFO. HEX makes GROUP BY byte-exact under
 // any provider collation, and no separator may be confused with source text.
 const optional=new Set(['BODY_TYPE','VEHICLE_CATEGORY','FUEL']);
 const cohortFields=JAPAN_GROUP_FIELDS;
 const editorialIds=Object.values(snapshot.editorial.entries).filter(entry=>entry.market==='japan'&&entry.sourceId==='ajes_japan_feed')
  .map(entry=>entry.sourceOfferId).sort();
 const identity=editorialIds.length?`case when binary id in (${editorialIds.map(quoted).join(',')}) then id else '' end`:"''";
 const dimensions=cohortFields.map(field=>field==='ID'?identity:field.toLowerCase());
 // HEX(number) encodes the numeric value, whereas HEX(string) encodes bytes.
 // YEAR, ENG_V and AUCTION_TYPE are numeric columns in the published schema.
 const encodedDimensions=dimensions.map(field=>`hex(concat('',ifnull(${field},'')))`);
 const membership=`case when native_decision not in (0,1) then concat('U|',concat_ws('|',${encodedDimensions.join(',')})) else 'K' end`;
 // Raw IDs must already be the exact canonical native IDs: no trim, HTML
 // decoding or Unicode fold may merge distinct source identities. The ROLLUP
 // row verifies uniqueness globally in the same statement; a public schema's
 // primary key is not a substitute for an actual stats identity witness.
 const canonicalId="hex(concat('',ifnull(id,''))) regexp '^((3[0-9])|(4[1-9A-F])|(5[0-9A])|5F|(6[1-9A-F])|(7[0-9A])|2D){1,64}$'";
 const validFinish="trim(finish) regexp '^[0-9]+([.][0-9]+)?$' and finish>0 and finish<=9007199254740991";
 // MySQL may compare only max_sort_length bytes during GROUP BY/DISTINCT.
 // Read the actual bound in this same statement and reject any longer key;
 // neither a documented default nor a hash makes prefix grouping exact.
 // Existing LIST keys attest presence, not absence. If an unobserved optional
 // stats column actually exists, these unqualified same-name references are
 // ambiguous and SQL refuses rather than dropping an admission dimension.
 const missing=[...optional].filter(field=>!fields.has(field));
 const defaults=missing.length?` cross join (select ${missing.map(field=>`'' ${field}`).join(',')}) native_defaults`:'';
 // Name each deterministic scalar expression in a derived SELECT instead of
 // repeating the large decision three times on the wire. Both layers remain
 // in this single aggregate statement. The indexed native WHERE and optional
 // ambiguity guard are unchanged at the actual stats scan; no SELECT * or
 // source-row response is introduced. Raw ID/FINISH types pass through
 // unchanged for the global identity/finish witnesses in the outer aggregate.
 const projected=[...cohortFields.map(field=>field.toLowerCase()),'finish'];
 const decisions=`select ${projected.join(',')}, ${predicate} as native_decision from stats${defaults} where ${sourceWhere}`;
 const cohorts=`select id,finish,native_decision,${membership} as membership from (${decisions}) native_decisions`;
 const sql=`select membership, count(*) as weight, count(case when native_decision=1 then 1 end) as admitted, count(case when ${canonicalId} then 1 end) as canonical_ids, count(distinct binary id) as distinct_ids, count(case when ${validFinish} then 1 end) as valid_finishes, max(length(membership)) as key_bytes, min(@@max_sort_length) as sort_bytes from (${cohorts}) native_cohorts group by 1 with rollup limit 0,500`;
 const program=Object.freeze({table:'stats' as const,kind:'count' as const,driveGroups:true as const,sql,page:1 as const,pageSize:500 as const,empty:Boolean(source.empty),
  fields:cohortFields,editorialIds:Object.freeze(editorialIds),sourceWhere,
  proof:Object.freeze({version:1,kind:'japan-admitted-grouped',predicateVersion:'japan-drive-unknown-groups-v3',
   requestedQueryHash:binding.requestedQueryHash,queryHash:sha(sql),localEpoch:binding.localEpoch,schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
   identityMode:'same-statement-global-distinct',optionalFieldsMode:'same-statement-ambiguity-default'})});
 groupedPrograms.add(program);return program;
}
