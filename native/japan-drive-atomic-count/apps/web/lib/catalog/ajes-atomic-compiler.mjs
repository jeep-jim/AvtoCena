// Scratch-only atomic COUNT compiler and independent SQL-expression emulator.
// No IO. SQL is returned only to its caller; no provider query is executed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {compileJapanDriveCore} from './ajes-atomic-drive-core.mjs';

const compiledPrograms=new WeakSet();
export const isCompiledJapanAtomicCountProgram=value=>Boolean(value&&compiledPrograms.has(value));
const sha=value=>createHash('sha256').update(value).digest('hex');
const encoded=value=>new URLSearchParams({sql:value}).toString().length;
const quote=value=>"'"+value.replaceAll('\\','\\\\').replaceAll("'","''")+"'";
const escape=value=>value.replace(/[\\^$.*+?()[\]{}|]/g,'\\$&');
const word=value=>'(^|[^A-Z0-9_])('+value+')($|[^A-Z0-9_])';
const sorted=values=>[...new Set(values)].sort();
function exactPattern(values){
 values=sorted(values);if(!values.length)return null;
 const root={end:false,next:new Map()};
 for(const value of values){let at=root;for(const ch of value){if(!at.next.has(ch))at.next.set(ch,{end:false,next:new Map()});at=at.next.get(ch);}at.end=true;}
 const emit=node=>{const pieces=[...node.next].map(([ch,child])=>escape(ch)+emit(child));if(!pieces.length)return '';
  const part=pieces.length===1?pieces[0]:'('+pieces.join('|')+')';return node.end?'('+part+')?':part;};
 return '^('+emit(root)+')$';
}
const bodyLabels=['SUV','CROSSOVER','OFFROAD','OFF-ROAD','SEDAN','SALOON','HATCHBACK','WAGON','ESTATE','STATION WAGON',
 'MINIVAN','MPV','COUPE','CONVERTIBLE','CABRIOLET','PICKUP','PICK-UP','PICK UP','VAN'];
const pickupLabels=['PICKUP','PICK-UP','PICK UP'];
const neutralAnnualBodies=new Set(['sedan','saloon','седан','hatchback','хэтчбек','wagon','estate','универсал',
 'suv','crossover','кроссовер','offroad','minivan','coupe','convertible','van']);
const token=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
const present=value=>value!==undefined&&value!==null&&value!==''&&value!==0&&token(value)!=='unknown';
const pickupWord=/\bpick[ -]?up\b|пикап|皮卡/i;
/** Exact final-admission effects of a normalized annual body label. A native
 * annual body is tokenized before insertion, so labels such as "station wagon"
 * and "sport utility vehicle" cannot create a bus/truck assertion. Keep the
 * one possible cross-field pickup completion: a trim ending PICK plus body UP.
 */
export function annualBodyEffects(value){
 const b=token(value);
 const excluded=/\b(?:coach|bus|minibus|microbus|motorcycle|motorbike|scooter|moped|quadbike|atv|truck|lorry)\b|автобус|мотоцикл|мотороллер|скутер|мопед|квадроцикл|摩托车|摩托車|オートバイ|二輪|오토바이|forklift|excavator|bulldozer|tractor|machinery|погрузчик|экскаватор|трактор|工程机械|грузов|货车|卡车|轻卡|微卡/i.test(b)
  ||/^(?:マイクロ)?バス$/.test(b);
 const pickup=pickupWord.test(b)||/^up($|[^A-Za-z0-9_])/i.test(b);
 return {body:excluded,pickup};
}

/** A superset of keys where annual enrichment can affect final admission.
 * No source-market, fact.make/model, donor-choice or missing-sibling shortcut.
 * Runtime callers must validate and bind this same index before compilation.
 */
export function annualRiskRules(index,yearFrom,yearTo){
 if(!index||index.version!==1||!index.models)throw Error('annual_index_required');
 const map=new Map();
 for(const [key,rows]of Object.entries(index.models))for(const fact of rows){
  if(!Number.isSafeInteger(fact.year)||fact.year<yearFrom||fact.year>yearTo||!(/^[a-z0-9]*:[a-z0-9]*$/).test(key))continue;
  const b=fact.values?.bodyType,g=fact.values?.grossVehicleWeightKg;
  const mass=present(g)&&Number.isFinite(Number(g))&&Number(g)>3500;
  const effect=annualBodyEffects(b),body=present(b)&&(effect.body||effect.pickup);
  if(!mass&&!body)continue;
  const id=key.toUpperCase()+'&'+fact.year,row=map.get(id)||{key:key.toUpperCase(),year:fact.year,mass:false,body:false,pickup:false};
  row.mass ||= mass;
  // A pickup-only donor can affect eligibility only by rescuing an existing
  // truck assertion. Other possible body effects remain uncovered broadly.
  if(body){row.body ||= effect.body;row.pickup ||= effect.pickup;}
  map.set(id,row);
 }
 return [...map.values()].sort((a,b)=>(a.key+'&'+a.year).localeCompare(b.key+'&'+b.year));
}

export function compileJapanAtomicCountV2(input){
 if(input?.annualRulesComplete!==true||input?.brandAliasesComplete!==true||input?.sourceSchemaComplete!==true
  ||!Array.isArray(input.annualRiskRules)||!Array.isArray(input.brandAliases)
  ||typeof input.sourceHasBodyType!=='boolean'||typeof input.sourceHasVehicleCategory!=='boolean'
  ||typeof input.ordinaryWhere!=='string'||!input.ordinaryWhere||input.ordinaryWhere.length>20000)throw Error('incomplete_final_count_inputs');
 const sourceMode=input.sourceEligibilityMode??'ordinary-where-byte-for-byte';
 if(!['ordinary-where-byte-for-byte','native-admission-superset'].includes(sourceMode))throw Error('invalid_source_eligibility_mode');
 const sqlTarget=input.sqlTarget??'compressed-json';
 if(!['compressed-json','literal-basic'].includes(sqlTarget))throw Error('invalid_sql_target');
 const literal=sqlTarget==='literal-basic';
 const registryLayout=input.registryLayout??'global-regexp';
 if(!['global-regexp','make-case-locate','make-case-in','make-dictionary-locate'].includes(registryLayout)
  ||registryLayout==='make-dictionary-locate'&&literal)throw Error('invalid_registry_layout');
 const ownerBase=`year>=${input.yearFrom} and year<=${input.yearTo} and auction_type!=1 and status='Sold' and finish>0 and marka_name!='' and model_name!=''`;
 // Only the verified owner default query may use this smaller source superset.
 // Removed make/family clauses are repeated by native pre-offer admission on
 // the covered ASCII domain. AJ collation/LIKE parity is still an external
 // capability proof; the exact ordinary-WHERE variant remains available.
 if(sourceMode==='native-admission-superset'&&(input.ownerDefaultQueryVerified!==true
  ||!input.ordinaryWhere.startsWith(ownerBase+' and not (')))throw Error('unverified_owner_default_query');
 const sourceWhere=sourceMode==='native-admission-superset'?ownerBase:input.ordinaryWhere;
 const core=compileJapanDriveCore(input),patterns={...core.patterns};
 const registryByMake=new Map(),registryExact=new Set();
 for(const row of input.registryPairs)if(row.drive==='awd'){
  if(!/^[A-Z0-9]+$/.test(row.make)||!row.chassis||row.chassis.includes(','))throw Error('registry_delimiter_domain');
  const codes=registryByMake.get(row.make)||[];codes.push(row.chassis);registryByMake.set(row.make,codes);
  registryExact.add(row.make+'&'+row.chassis);
 }
 const registryAliases=make=>make==='HONDA'?[make,'HONDAOFTHAILAND']:make==='NISSAN'?[make,'NISSANMT']:[make];
 const registryBuckets=[...registryByMake].sort(([a],[b])=>a.localeCompare(b)).map(([make,codes],i)=>({make,codes:sorted(codes),name:'rr'+i}));
 if(registryLayout!=='global-regexp')delete patterns.r;
 if(registryLayout==='make-case-locate')for(const bucket of registryBuckets)patterns[bucket.name]=','+bucket.codes.join(',')+',';
 if(registryLayout==='make-dictionary-locate')patterns.r=Object.fromEntries(registryBuckets.map(bucket=>[bucket.make,','+bucket.codes.join(',')+',']));
 const aliases={};
 for(const row of input.brandAliases){
  if(!row||!(/^[A-Z0-9]*$/).test(row.key)||!(/^[A-Z0-9]*$/).test(row.canonical)
   ||Object.hasOwn(aliases,row.key)&&aliases[row.key]!==row.canonical)throw Error('invalid_brand_alias');
  if(row.key!==row.canonical)aliases[row.key]=row.canonical;
 }
 const risk={mass:[],body:[],pickup:[]};
 for(const row of input.annualRiskRules){
  if(!row||!(/^[A-Z0-9]*:[A-Z0-9]*$/).test(row.key)||!Number.isSafeInteger(row.year)
   ||!['mass','body','pickup'].every(k=>typeof row[k]==='boolean'))throw Error('invalid_annual_risk_rule');
  for(const key of Object.keys(risk))if(row[key])risk[key].push(row.key+'&'+row.year);
 }
 const riskMakes=new Set(input.annualRiskRules.map(row=>row.key.split(':')[0]));
 for(const key of Object.keys(aliases))if(!riskMakes.has(key)&&!riskMakes.has(aliases[key]))delete aliases[key];
 for(const [key,values]of Object.entries(risk)){const pattern=exactPattern(values);if(pattern)patterns['ar_'+key]=pattern;}
 if(Object.keys(aliases).length)patterns.a=aliases;
 patterns.cb=word('COACH');patterns.tr=word('TRUCK|LORRY');patterns.pw=word('PICK[ -]?UP');
 const labels=values=>'^('+values.map(value=>escape(value).replaceAll(' ',' +')).join('|')+')$';
 patterns.bk=labels(bodyLabels);patterns.bp=labels(pickupLabels);
 patterns.cx='^(N[23]|M[23])G?$|^L[1-7](E(-[A-Z0-9]+)?)?$';
 patterns.ps=word('HILUX +(SURF|SPORT +RUNNER)');
 const pickupFamilies=[
  ['TOYOTA','HILUX|TACOMA|TUNDRA'],['FORD','RANGER|F( +|-)?150'],['VOLKSWAGEN|VW','AMAROK'],
  ['MITSUBISHI','L( +|-)?200|TRITON'],['NISSAN','NAVARA|FRONTIER|NP300|TITAN'],['ISUZU','D( +|-)?MAX|RE( +|-)?MAX|RUIMAI'],
  ['CHEVROLET','COLORADO|SILVERADO|S10'],['GMC','SIERRA|CANYON'],['JEEP','GLADIATOR'],
  ['SSANG *YONG|KGM|KG +MOBILITY','REXTON +SPORTS|MUSSO +(GRAND|SPORTS|KHAN)'],
  ['GREAT +WALL|GWM','POER|PAO|CANNON|WINGLE|KING +KONG'],['HONDA','RIDGELINE'],['HYUNDAI','SANTA +CRUZ'],
  ['RENAULT','ALASKAN'],['MAZDA','BT( +|-)?50'],['PEUGEOT','LANDTREK'],['MAXUS|LDV','T60|T70|T90'],
 ];
 const familyModel=model=>'([^&]*[^A-Z0-9_])?('+model+')($|[^A-Z0-9_])';
 patterns.pf=pickupFamilies.map(([make,model])=>'^([^&]*('+make+')[^&]*)&'+familyModel(model)).join('|')
  +'|^(RAM|DODGE)&'+familyModel('(RAM *)?(1500|2500|3500)');
 patterns.pg=word('PICK( +|-)?UP|DOUBLE +CAB|SINGLE +CAB|CREW +CAB');
 patterns.pm='SSANG *YONG|KGM|KG +MOBILITY';
 const editorialPickup=[],editorialOther=[],editorialIds=new Set();
 for(const e of input.editorialExceptions){if(editorialIds.has(e.id))throw Error('duplicate_editorial_identity');editorialIds.add(e.id);}
 for(const e of input.editorialExceptions)if(e.status==='visible'&&e.bodyType!==null){
  if(!['sedan','hatchback','wagon','suv','offroad','minivan','coupe','convertible','pickup','van'].includes(e.bodyType))throw Error('unsupported_editorial_body');
  (e.bodyType==='pickup'?editorialPickup:editorialOther).push(Buffer.from(e.sourceOfferId).toString('hex').toUpperCase());
 }
 for(const [key,values]of [['ebp',editorialPickup]]){const pattern=exactPattern(values);if(pattern)patterns[key]=pattern;}
 const constants=Buffer.from(JSON.stringify(patterns)),header=Buffer.alloc(4);header.writeUInt32LE(constants.length);
 const packed=Buffer.concat([header,deflateSync(constants,{level:9})]);
 const b64=packed.toString('base64'),u64=b64.replaceAll('+','-').replaceAll('/','_');
 // These are UTF-8 JSON bytes. Make the character set explicit before JSON_*
 // receives the decompressed value; no provider charset default is assumed.
 const decoders=[`convert(uncompress(from_base64(${quote(b64)})) using utf8mb4)`,
  `convert(uncompress(from_base64(replace(replace(${quote(u64)},'-','+'),'_','/'))) using utf8mb4)`];
 const decoder=decoders.sort((a,b)=>encoded(a)-encoded(b))[0];
 const constantCols=Object.entries(patterns).filter(([,value])=>typeof value==='string').map(([k])=>`json_unquote(json_extract(j,'$.${k}')) ${k}0`).join(',')
  +(registryLayout==='make-dictionary-locate'?",json_extract(j,'$.r') rr0":'');
 const constantTable=literal?`select ${quote(sha(constants))} j,${Object.entries(patterns).filter(([,value])=>typeof value==='string').map(([k,v])=>`${quote(v)} ${k}0`).join(',')}`
  :`select j,${constantCols} from (select ${decoder} j)p`;
 const sourceFields=['id i','year y','finish f','status ss','auction_type au','marka_name b','model_name m','grade g','priv p','kuzov c',
  'BODY_TYPE bt','VEHICLE_CATEGORY vc'];
 const rawFields=['id','year','finish','status','auction_type','marka_name','model_name','grade','priv','kuzov','BODY_TYPE','VEHICLE_CATEGORY'];
 // Absence is tested in this very statement, not inferred from a cached page.
 // References MUST remain unqualified in the same scope as stats and each
 // default table: an actual same-name source column must be an ambiguity error.
 const optionalGuards=(input.sourceHasBodyType?'':" cross join (select '' BODY_TYPE) default_body")
  +(input.sourceHasVehicleCategory?'':" cross join (select '' VEHICLE_CATEGORY) default_category");
 const source=`select ${sourceFields.join(',')},concat_ws('',${rawFields.join(',')}) ax from stats${optionalGuards} where ${sourceWhere}`;
 const norm=['ss','au','b','m','g','p','c','bt','vc'].map(k=>`upper(trim(ifnull(${k},''))) ${k}`).join(',');
 const covered="hex(ax) regexp '^(2[0-57-9A-F]|[3-6][0-9A-F]|7[0-E])*$' and length(ax)<1024 and trim(y) regexp '^[0-9]{4}$' and trim(f) regexp '^[0-9]{1,15}([.][0-9]{1,2})?$' and (not trim(ifnull(au,'')) regexp '^[0-9]+([.][0-9]+)?$' or trim(au) regexp '^[0-9]{1,9}([.][0-9]{1,2})?$')";
 const normalized=`select trim(ifnull(i,'')) i,trim(y) y,${norm},hex(ifnull(i,'')) regexp '^(2[0-57-9A-F]|[3-6][0-9A-F]|7[0-E])*$' zi,${covered} z from (${source})s`;
 const asciiKey=value=>literal?Array.from({length:95},(_,i)=>String.fromCharCode(i+32)).filter(c=>!/[A-Z0-9a-z]/.test(c)&&c!=='&')
  .reduce((expression,c)=>`replace(${expression},${quote(c)},'')`,value):`regexp_replace(${value},'[^A-Z0-9]','')`;
 const stripPrefix=value=>literal?`case when ${value} regexp '^[A-Z0-9]{1,3}-' then substr(${value},locate('-',${value})+1) else ${value} end`
  :`regexp_replace(${value},'^[A-Z0-9]{1,3}-','')`;
 const prepared=`select s.*,${asciiKey('b')} k,${stripPrefix('c')} cc,bt bs,trim(concat(m,' ',g)) mi,concat(p,'&',g) u,concat(m,'&',trim(concat(b,' ',m,' ',g))) v from (${normalized})s`;
 const vectors=`select s.*,concat(u,'&',v) w,${stripPrefix('cc')} ccc from (${prepared})s`;
 const hit=(name,expression)=>patterns[name]?`${expression} regexp ${name}0`:'0';
 const groupKey="concat(k,'&',m,'&',y,'&',cc)";
 let resolved=registryLayout==='global-regexp'?"concat(k,'&',ccc) regexp r0":registryLayout==='make-dictionary-locate'
  ?"(locate(',',ccc)=0 and ifnull(locate(concat(',',ccc,','),json_unquote(json_extract(rr0,concat('$.' ,json_quote(case k when 'HONDAOFTHAILAND' then 'HONDA' when 'NISSANMT' then 'NISSAN' else k end))))),0)>0)"
  :`case ${registryBuckets.map(bucket=>`when k in (${registryAliases(bucket.make).map(quote).join(',')}) then `
  +(registryLayout==='make-case-in'?`ccc in (${bucket.codes.map(quote).join(',')})`:`(locate(',',ccc)=0 and locate(concat(',',ccc,','),${bucket.name}0)>0)`)).join(' ')} else 0 end`;
 if(patterns.fv)resolved=`(${resolved} and not (${hit('fv',groupKey)}))`;
 if(patterns.fa)resolved=`(${resolved} or ${hit('fa',groupKey)})`;
 const hexList=values=>values.map(value=>quote(Buffer.from(value).toString('hex').toUpperCase())).join(',');
 const known=hexList(['4WD','AWD','FULLTIME4WD','4W','4X4','FF','FWD','FR','RWD']),awd=hexList(['4WD','AWD','FULLTIME4WD','4W','4X4']);
 const drive=`case when ${hit('ed_awd','hex(i)')} then 1 when ${hit('ed_nonAwd','hex(i)')} then 0 when hex(p) in (${known}) then hex(p) in (${awd}) when w regexp n0 or u regexp o0 or v regexp v0 or w regexp w0 then 0 when w regexp x0 then 1 else ${resolved} end`;
 const inferred="not (mi regexp ps0) and ((concat(b,'&',mi) regexp pf0) or (mi regexp pg0) or (b regexp pm0 and y>=2018 and mi regexp '^MUSSO( |$)') or (hex(b)='464F5244' and y>=2021 and mi regexp '^MAVERICK( |$)'))";
 const needsBodyRisk=Boolean(patterns.ar_body||patterns.ar_pickup),needsAnnualKey=needsBodyRisk||Boolean(patterns.ar_mass);
 const sourcePickup='sp or (not sk and ip)';
 const bodyKnown='sk or ip';
 const bodyOverridden=hit('ed_body','hex(i)');
 const finalPickup=`case when ${hit('ebp','hex(i)')} then 1 when ${bodyOverridden} then 0 else ${sourcePickup} end`;
 const aliasTargets=new Map();for(const [key,value]of Object.entries(aliases)){const list=aliasTargets.get(value)||[];list.push(key);aliasTargets.set(value,list);}
 const makeKey=Object.keys(aliases).length?(literal?`case ${[...aliasTargets].map(([value,keys])=>`when k in (${keys.map(quote).join(',')}) then ${quote(value)}`).join(' ')} else k end`
  :`ifnull(json_unquote(json_extract(j,concat('$.a."',k,'"'))),k)`):'k';
 const annualKey=needsAnnualKey?`concat(${makeKey},':',${asciiKey('m')},'&',y)`:"''";
 const flags=`select s.*,p.*,${drive} d,(bs regexp bk0) sk,(bs regexp bp0) sp,(${inferred}) ip,${annualKey} ak from (${vectors})s cross join (${constantTable})p`;
 const s1=`select s.*,(${needsBodyRisk?bodyKnown:'1'}) bk,(${finalPickup}) bp,(${needsBodyRisk?bodyOverridden:'1'}) bo from (${flags})s`;
 const truck="concat(b,' ',m,' ',g) regexp tr0 and not (concat(b,' ',m,' ',g) regexp pw0 or bp)";
 const bodyRisk=needsBodyRisk?`not bk and not bo and (${hit('ar_body','ak')} or (${hit('ar_pickup','ak')} and (${truck})))`:'0';
 const pre="b='' or m='' or i not regexp '^[A-Za-z0-9_-]{1,64}$' or hex(ss)!='534F4C44' or (au regexp '^[0-9]+([.][0-9]+)?$' and au=1) or concat(b,'&',m) regexp e0 or concat(m,' ',g,' ',bt) regexp b0 or bt regexp cb0 or vc regexp cx0";
 const earlyZero=`zi and (i not regexp '^[A-Za-z0-9_-]{1,64}$' or ${hit('ed_hidden','hex(i)')} or ${hit('ed_nonAwd','hex(i)')}
  or (not (${hit('ed_awd','hex(i)')}) and hex(p) in (${hexList(['FF','FWD','FR','RWD'])})))`.replace(/\s+/g,' ');
 const decision=`case when ${earlyZero} then 0 when not z then 2 when ${pre} then 0 when ${hit('ed_hidden','hex(i)')} then 0 when not d then 0 when concat(b,' ',m,' ',g) regexp h0 then 0 when ${bodyRisk} then 3 when ${truck} then 0 when ${hit('ar_mass','ak')} then 4 else 1 end`;
 const decisions=`select i,j,${decision} uc from (${s1})s`;
 const rows=`select i,j,uc,case when uc in (0,1) then uc else null end d from (${decisions})s`;
 const query=`select count(*) s,count(case when d=1 then 1 end) m,count(case when d is null then 1 end) u,count(case when i regexp '^[A-Za-z0-9_-]{1,64}$' then 1 end) vi,count(distinct case when i regexp '^[A-Za-z0-9_-]{1,64}$' then binary i end) di,min(${literal?'j':'sha2(j,256)'}) h,count(case when uc=2 then 1 end) ud,count(case when uc=3 then 1 end) ub,count(case when uc=4 then 1 end) um from (${rows})r`;
 const predicateHash=sha(JSON.stringify({version:2,sourceWhere,constants:sha(constants),decision,normalized,prepared,registryLayout,sqlTarget}));
 const listQuery=({page=1,pageSize=24}={})=>{
  if(sourceMode!=='ordinary-where-byte-for-byte'||!Number.isSafeInteger(page)||page<1||page>1000000
   ||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>48)throw Error('invalid_atomic_list_window');
  // The source table, policy and default ordering are unchanged. Keeping NULL
  // candidates is mandatory: a previously observed u=0 cannot certify later
  // rows after a provider update. Normal native admission still checks every
  // returned row. IN may admit extra equal-ID rows; it never manufactures an
  // admitted vehicle, and the native dedupe/cursor layer remains authoritative.
  const selection=`from stats where ${sourceWhere} and binary trim(ifnull(id,'')) in (select binary i from (${rows}) ac where d=1 or d is null)`;
  const sql=`select * ${selection} order by auction_date desc, id asc limit ${(page-1)*pageSize},${pageSize}`;
  return {sql,candidateCountSql:'select count(*) '+selection,predicateHash,page,pageSize,includesUncovered:true,sourcePolicySha256:sha(sourceWhere),querySha256:sha(sql),
   queryBytes:Buffer.byteLength(sql),encodedSqlParameterBytes:encoded(sql)};
 };

 // JS expression semantics, used only to compare the compiled branch plan with
 // actual native admission in fixtures. This does not execute or prove AJ SQL.
 const rx=Object.fromEntries(Object.entries(patterns).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,new RegExp(v)]));
 const matches=(k,value)=>Boolean(rx[k]?.test(value));
 const text=v=>v==null?'':String(v),upper=v=>text(v).trim().toUpperCase();
 const emulate=row=>{
  // A physical column collision would reject SQL before any result exists.
  // The JS comparator cannot execute that name-resolution rule and therefore
  // must not claim a covered decision for a contradictory simulated schema.
  if(!input.sourceHasBodyType&&Object.hasOwn(row,'BODY_TYPE')||!input.sourceHasVehicleCategory&&Object.hasOwn(row,'VEHICLE_CATEGORY'))return null;
  const a=rawFields.map(k=>text(row[k.toUpperCase()])).join('');
  const au=upper(row.AUCTION_TYPE);
  const earlyId=text(row.ID).trim(),earlyHex=Buffer.from(earlyId).toString('hex').toUpperCase();
  if(/^[\x20-\x25\x27-\x7e]*$/.test(text(row.ID))&&(!/^[A-Za-z0-9_-]{1,64}$/.test(earlyId)
   ||matches('ed_hidden',earlyHex)||matches('ed_nonAwd',earlyHex)
   ||!matches('ed_awd',earlyHex)&&['FF','FWD','FR','RWD'].includes(upper(row.PRIV))))return 0;
  if(!/^[\x20-\x25\x27-\x7e]*$/.test(a)||a.length>=1024||!/^\d{4}$/.test(text(row.YEAR).trim())
   ||!/^\d{1,15}(\.\d{1,2})?$/.test(text(row.FINISH).trim())
   ||/^\d+(\.\d+)?$/.test(au)&&!/^\d{1,9}(\.\d{1,2})?$/.test(au))return null;
  const i=text(row.ID).trim(),b=upper(row.MARKA_NAME),m=upper(row.MODEL_NAME),g=upper(row.GRADE),p=upper(row.PRIV),c=upper(row.KUZOV);
  const bt=input.sourceHasBodyType?upper(row.BODY_TYPE):'',vc=input.sourceHasVehicleCategory?upper(row.VEHICLE_CATEGORY):'';
  if(!b||!m||!/^[A-Za-z0-9_-]{1,64}$/.test(i)||upper(row.STATUS)!=='SOLD'||/^\d+(\.\d+)?$/.test(au)&&Number(au)===1
   ||Number(row.YEAR)<input.yearFrom||Number(row.YEAR)>input.yearTo||!(Number(row.FINISH)>0)
   ||matches('e',b+'&'+m)||matches('b',m+' '+g+' '+bt)||matches('cb',bt)||matches('cx',vc))return 0;
  const hi=Buffer.from(i).toString('hex').toUpperCase();if(matches('ed_hidden',hi))return 0;
  const k=b.replace(/[^A-Z0-9]/g,''),cc=c.replace(/^[A-Z0-9]{1,3}-/,''),gk=[k,m,text(row.YEAR).trim(),cc].join('&');
  const u=p+'&'+g,v=m+'&'+[b,m,g].filter(Boolean).join(' '),w=u+'&'+v;
  let d;
  if(matches('ed_awd',hi))d=true;else if(matches('ed_nonAwd',hi))d=false;
  else if(['4WD','AWD','FULLTIME4WD','4W','4X4','FF','FWD','FR','RWD'].includes(p))d=['4WD','AWD','FULLTIME4WD','4W','4X4'].includes(p);
  else if(matches('n',w)||matches('o',u)||matches('v',v)||matches('w',w))d=false;
  else if(matches('x',w))d=true;
  else {
   const code=cc.replace(/^[A-Z0-9]{1,3}-/,''),make=({HONDAOFTHAILAND:'HONDA',NISSANMT:'NISSAN'})[k]??k;
   const registered=registryLayout==='global-regexp'?matches('r',k+'&'+code):registryExact.has(make+'&'+code);
   d=(registered&&!matches('fv',gk))||matches('fa',gk);
  }
  if(!d||matches('h',b+' '+m+' '+g))return 0;
  const bs=bt,mi=(m+' '+g).trim();
  const inferred=!matches('ps',mi)&&(matches('pf',b+'&'+mi)||matches('pg',mi)
   ||matches('pm',b)&&Number(row.YEAR)>=2018&&/^MUSSO( |$)/.test(mi)
   ||b==='FORD'&&Number(row.YEAR)>=2021&&/^MAVERICK( |$)/.test(mi));
  const bk=matches('bk',bs)||inferred,bo=matches('ed_body',hi);
  const bp=matches('ebp',hi)||!bo&&(matches('bp',bs)||!matches('bk',bs)&&inferred);
  const truck=matches('tr',b+' '+m+' '+g)&&!(matches('pw',b+' '+m+' '+g)||bp);
  const ak=(aliases[k]??k)+':'+m.replace(/[^A-Z0-9]/g,'')+'&'+text(row.YEAR).trim();
  if(!bk&&!bo&&(matches('ar_body',ak)||matches('ar_pickup',ak)&&truck))return null;
  if(truck)return 0;if(matches('ar_mass',ak))return null;return 1;
 };
 const program={query,listQuery,emulate,metadata:{kind:'japan-atomic-final-witness-v2',providerRequests:0,sqlExecuted:false,productionReady:false,
  finalMembershipEstablished:false,sourceEligibility:sourceMode,sqlTarget,registryLayout,
  sourceSchemaGuardMode:'observed-or-ambiguous-default-v1',
  sourceBodyTypeMode:input.sourceHasBodyType?'observed-column':'ambiguity-default',
  sourceVehicleCategoryMode:input.sourceHasVehicleCategory?'observed-column':'ambiguity-default',
  predicateHash,sourcePolicySha256:sha(sourceWhere),
  queryBytes:Buffer.byteLength(query),encodedSqlParameterBytes:encoded(query),querySha256:sha(query),
  requestLineForApiPathConstant:41+encoded(query)-4,requestLineAdditional:'E(ip)+E(code)',
  constantsBytes:constants.length,constantsSha256:sha(constants),compressedBytes:packed.length,
  registryMakes:registryBuckets.length,registryMaxCodesPerMake:Math.max(...registryBuckets.map(b=>b.codes.length)),
  registryMaxLookupBytes:Math.max(...registryBuckets.map(b=>Buffer.byteLength(','+b.codes.join(',')+','))),
  annualMassKeys:sorted(risk.mass).length,annualBodyKeys:sorted(risk.body).length,annualPickupKeys:sorted(risk.pickup).length,
  exactAcceptance:'one fresh atomic response; u=0; vi=di; same query/code/index/editorial/schema epoch; bound integer fields',
  remainingExternalProofs:['AJ SQL functions/collation and one-statement semantics','source field schema evidence','fresh zero-uncovered response',
   ...(sourceMode==='native-admission-superset'?['Covered-domain source exclusion implication for the retained native pre-admission rules']:[])],
 }};
 Object.freeze(program.metadata);Object.freeze(program);compiledPrograms.add(program);return program;
}
