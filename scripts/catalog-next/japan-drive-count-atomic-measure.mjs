// Pure scratch-only measurement helper; no IO or logging. Not production COUNT.
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
export function measureJapanDriveAtomicPrototype(input){
 if(!input||input.registryComplete!==true||input.groupsComplete!==true||input.editorialComplete!==true||!Array.isArray(input.registryPairs)||!Array.isArray(input.groups)||!Array.isArray(input.editorialExceptions)||!Array.isArray(input.sourceExcludedMakes)||!Array.isArray(input.heavyFamilies)||!Number.isInteger(input.yearFrom)||!Number.isInteger(input.yearTo)||input.yearFrom<1900||input.yearTo>2100||input.yearFrom>input.yearTo)throw Error('incomplete_atomic_measurement_inputs');
 const japanChassisDriveMakeKey=value=>{
  const key=String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  return ({HONDAOFTHAILAND:'HONDA',NISSANMT:'NISSAN'})[key]||key;
 };
 const japanChassisCode=value=>String(value||'').normalize('NFKC').trim().toUpperCase().replace(/^[A-Z0-9]{1,3}-/,'');
 const registryMap=new Map();
 for(const row of input.registryPairs){
  if(!row||typeof row.make!=='string'||typeof row.chassis!=='string'||![null,'awd','fwd','rwd'].includes(row.drive)||japanChassisDriveMakeKey(row.make)!==row.make||japanChassisCode(row.chassis)!==row.chassis)throw Error('invalid_normalized_registry_pair');
  const key=row.make+'\0'+row.chassis;if(registryMap.has(key))throw Error('duplicate_registry_pair');registryMap.set(key,row.drive);
 }
 const lookupJapanChassisDrive=(make,chassis)=>registryMap.get(japanChassisDriveMakeKey(make)+'\0'+japanChassisCode(chassis))??undefined;
 const japanChassisDriveRows=()=>input.registryPairs.map(row=>({make:row.make,chassisCode:row.chassis}));
 const JAPAN_MIN_MODEL_YEAR=input.yearFrom,heavyVehicleFamilies=input.heavyFamilies;
 if(input.sourceExcludedMakes.some(v=>typeof v!=='string'||!/^[A-Z0-9 -]+$/.test(v))||heavyVehicleFamilies.some(v=>!v||typeof v.make!=='string'||!Array.isArray(v.models)||v.models.some(m=>typeof m!=='string')))throw Error('invalid_source_policy_inputs');
 const japanMakeSqlExclusion=()=>`marka_name not in (${input.sourceExcludedMakes.map(v=>"'"+v+"'").join(',')})`;
 const motorcycleSqlExclusion=()=>'';
const encoded=s=>new URLSearchParams({sql:s}).toString().length;
const quote=s=>"'"+s.replace(/\\/g,'\\\\').replace(/'/g,"''")+"'";
const escape=s=>s.replace(/[\\^$.*+?()[\]{}|]/g,'\\$&');
const group=s=>s.length===1?s[0]:'('+s.join('|')+')';
function atom(chars){
 chars=[...new Set(chars)].sort();if(chars.length===1)return escape(chars[0]);
 let out='';for(let i=0;i<chars.length;){let j=i;
  while(j+1<chars.length&&chars[j+1].charCodeAt(0)===chars[j].charCodeAt(0)+1)j++;
  if(j-i>=2&&/^[A-Z0-9]$/.test(chars[i])&&/^[A-Z0-9]$/.test(chars[j]))out+=chars[i]+'-'+chars[j];
  else out+=chars.slice(i,j+1).map(x=>/[\]\\^\-]/.test(x)?'\\'+x:x).join('');i=j+1;
 }return '['+out+']';
}
const memo=new Map();
function compress(input){
 const values=[...new Set(input)].sort(),key=values.join('\0');if(memo.has(key))return memo.get(key);
 if(values.length===1)return escape(values[0]);
 if(values[0]===''){const out='('+compress(values.slice(1))+')?';memo.set(key,out);return out;}
 let prefix=values[0],suffix=values[0];
 for(const value of values){while(!value.startsWith(prefix))prefix=prefix.slice(0,-1);while(!value.endsWith(suffix))suffix=suffix.slice(1);}
 if(prefix){const out=escape(prefix)+compress(values.map(v=>v.slice(prefix.length)));memo.set(key,out);return out;}
 if(suffix){const out=compress(values.map(v=>v.slice(0,-suffix.length)))+escape(suffix);memo.set(key,out);return out;}
 const variants=[];
 for(const reverse of [false,true]){
  const groups=new Map();for(const value of values){const ch=reverse?value.at(-1):value[0],rest=reverse?value.slice(0,-1):value.slice(1);if(!groups.has(ch))groups.set(ch,[]);groups.get(ch).push(rest);}
  const same=new Map();for(const[ch,rest]of groups){const part=compress(rest);if(!same.has(part))same.set(part,[]);same.get(part).push(ch);}
  variants.push(group([...same].map(([part,chars])=>reverse?part+atom(chars):atom(chars)+part)));
 }
 const out=variants.sort((a,b)=>a.length-b.length||a.localeCompare(b))[0];memo.set(key,out);return out;
}

const aliases=make=>make==='HONDA'?[make,'HONDAOFTHAILAND']:make==='NISSAN'?[make,'NISSANMT']:[make];
const canonicalPairs=new Map(),keys=new Set();
for(const row of japanChassisDriveRows()){
 const make=japanChassisDriveMakeKey(row.make),code=japanChassisCode(row.chassisCode);
 if(lookupJapanChassisDrive(make,code)!=='awd')continue;
 canonicalPairs.set(make+'&'+code,{make,code});for(const a of aliases(make))keys.add(a+'&'+code);
}
const registry=compress([...keys]);
const rx=new RegExp('^('+registry+')$');let registryChecks=0;
const knownMakes=[...new Set([...canonicalPairs.values()].flatMap(x=>aliases(x.make))), 'NOTAREGISTRYMAKE'];
for(const {code}of canonicalPairs.values())for(const make of knownMakes){
 registryChecks++;assert.equal(rx.test(make+'&'+code),lookupJapanChassisDrive(make,code)==='awd');
}

// Intersecting these fixed expressions with printable ASCII is exact only
// after the row-level no-entity/ASCII coverage gate succeeds.
const l='(^|[^A-Z0-9])',r='($|[^A-Z0-9])';
const awd='4WD|AWD|4X4|FULL[ -]?TIME[ -]?4WD|ALL[ -]WHEEL[ -]DRIVE|XDRIVE([0-9]{2}[A-Z]?)?|QUATTRO|4MATIC|E[ -]?(FOUR|4ORCE)|DRIVE[ :=-]+4W';
const fwd='FWD|FRONT[ -]WHEEL[ -]DRIVE',rwd='RWD|REAR[ -]WHEEL[ -]DRIVE';
const all=awd+'|'+fwd+'|FF|'+rwd+'|FR';
const negative=l+'(NO|NOT|NON|WITHOUT)[ -]*((EQUIPPED|FITTED)[ -]+WITH[ -]+|(HAVE|HAS)[ -]+)?((AN?|THE|ANY)[ -]+)?('+all+')'+r
 +'|'+l+'('+all+')[ :=-]*((IS|ARE|WAS|WERE)[ -]+)?(NOT([ -]AVAILABLE)?|UNAVAILABLE|ABSENT)'+r;
const conditional=l+'(OPTIONAL(LY)?|POSSIBLE|AVAILABLE[ -]WITH)[ -]+('+all+')'+r
 +'|'+l+'('+all+')[ -]*([?]|[ -](MODELS?|VEHICLES?)([ -]|$))'
 +'|'+l+'('+all+')[ ():-]+((IS|ARE|WAS|WERE|AS)[ -]+)?((AN?|THE)[ -]+)?(OPTION(AL)?|POSSIBLE|AVAILABLE)'+r;
// '&' cannot occur in a covered source field. All internal token syntax also
// excludes it; field-end anchors must additionally recognize the separator.
const across=pattern=>pattern.replaceAll('([ -]|$)','([ -]|&|$)');
const patterns={r:'^('+registry+')$',x:l+'('+awd+')'+r,o:l+'('+fwd+'|FF|'+rwd+'|FR)'+r,
 v:l+'('+fwd+'|'+rwd+')'+r,w:l+'(2WD|4X2|TWO[ -]WHEEL[ -]DRIVE)'+r,n:across('('+negative+')|('+conditional+')')};

const excluded=[...new Set([...japanMakeSqlExclusion().matchAll(/'([^']+)'/g),...motorcycleSqlExclusion().matchAll(/'([^']+)'/g)].map(x=>x[1]))];
const families=new Map();
for(const family of [...heavyVehicleFamilies.filter(x=>!excluded.includes(x.make)),{make:'MAZDA',models:['TITAN']},{make:'NISSAN',models:['CIVILIAN']}]){
 const id=family.models.join('|');if(!families.has(id))families.set(id,{makes:[],models:family.models});families.get(id).makes.push(family.make);
}
patterns.e='^('+compress(excluded)+')&|'+[...families.values()].map(g=>'^('+compress(g.makes)+')&('+compress(g.models)+')($|[ /-])').join('|');
patterns.b='(^|[^A-Z0-9_])(BUS|MINIBUS|MICROBUS|MOTORCYCLE|MOTORBIKE|SCOOTER|MOPED|QUADBIKE|ATV)($|[^A-Z0-9_])';
patterns.h='FORKLIFT|EXCAVATOR|BULLDOZER|TRACTOR|MACHINERY';


const add=[],veto=[];let same=0,outsideAsciiDomain=0,outsideYearScope=0,additionGroups=0,vetoGroups=0;
for(const g of input.groups){
 if(!g||typeof g.make!=='string'||typeof g.model!=='string'||typeof g.chassis!=='string'||!Number.isInteger(g.year))throw Error('invalid_drive_group');
 const prior=lookupJapanChassisDrive(g.make,g.chassis)??null,consensus=g.consensusDrive;
 if(![null,'awd','fwd','rwd'].includes(consensus)||g.registryDrive!==prior)throw Error('drive_group_registry_mismatch');
 const resolved=!consensus||prior&&prior!==consensus?null:consensus;
 if(g.resolvedDrive!==resolved||g.awdBefore!==(prior==='awd')||g.awdAfter!==(resolved==='awd'))throw Error('drive_group_decision_mismatch');
 if(g.year<input.yearFrom||g.year>input.yearTo){outsideYearScope++;continue;}
 if((prior==='awd')===(resolved==='awd')){same++;continue;}
 if(!/^[\x20-\x25\x27-\x7e]*$/.test(g.model+g.chassis)){outsideAsciiDomain++;continue;}
 if(resolved==='awd')additionGroups++;else vetoGroups++;
 for(const make of aliases(g.make))(resolved==='awd'?add:veto).push([make,g.model,g.year,g.chassis].join('&'));
}
if(add.length)patterns.fa='^('+compress(add)+')$';if(veto.length)patterns.fv='^('+compress(veto)+')$';
const modelYearDelta={groups:input.groups.length,sameAwdOutcome:same,additionGroups,vetoGroups,additionPatternEntries:add.length,vetoPatternEntries:veto.length,outsideAsciiDomain,outsideYearScope};
const editorial={hidden:[],awd:[],nonAwd:[],body:[]};
for(const e of input.editorialExceptions){
 if(!e||e.market!=='japan'||e.sourceId!=='ajes_japan_feed'||typeof e.sourceOfferId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(e.sourceOfferId)||e.id!==`ajes-stats-${e.sourceOfferId}`||!['visible','hidden','archived'].includes(e.status)||![null,'awd','fwd','rwd'].includes(e.drive)||e.bodyType!==null&&typeof e.bodyType!=='string')throw Error('invalid_editorial_identity_or_values');
 const h=Buffer.from(e.sourceOfferId).toString('hex').toUpperCase();
 if(e.status!=='visible'){editorial.hidden.push(h);continue;}
 if(e.bodyType!==null)editorial.body.push(h);
 if(e.drive!==null)(e.drive==='awd'?editorial.awd:editorial.nonAwd).push(h);
}
for(const [name,values]of Object.entries(editorial))if(values.length)patterns['ed_'+name]='^('+compress(values)+')$';
const editorialCounts=Object.fromEntries(Object.entries(editorial).map(([name,values])=>[name,values.length]));

const constantsBytes=Buffer.from(JSON.stringify(patterns));
const len=Buffer.alloc(4);len.writeUInt32LE(constantsBytes.length);
const packed=Buffer.concat([len,zlib.deflateSync(constantsBytes,{level:9})]);
assert.deepEqual(zlib.inflateSync(packed.subarray(4)),constantsBytes);
const base64=packed.toString('base64'),url64=base64.replaceAll('+','-').replaceAll('/','_');
const standardDecode=`uncompress(from_base64(${quote(base64)}))`;
const urlDecode=`uncompress(from_base64(replace(replace(${quote(url64)},'-','+'),'_','/')))`;
const decode=[standardDecode,urlDecode].sort((a,b)=>encoded(a)-encoded(b))[0];

const broad=`year>=${JAPAN_MIN_MODEL_YEAR} and year<=${input.yearTo} and auction_type!=1 and status='Sold' and finish>0 and marka_name!='' and model_name!=''`;
const source=`select id i,year y,finish f,status ss,marka_name b,model_name m,grade g,priv p,kuzov c,concat_ws('',id,year,finish,status,marka_name,model_name,grade,priv,kuzov) a from stats where ${broad}`;
const norm=['b','m','g','p','c'].map(k=>`upper(trim(ifnull(${k},''))) ${k}`).join(',');
const covered="hex(a) regexp '^(2[0-57-9A-F]|[3-6][0-9A-F]|7[0-E])*$' and length(a)<1024 and trim(y) regexp '^[0-9]{4}$' and trim(f) regexp '^[0-9]{1,15}([.][0-9]{1,2})?$'";
const normalized=`select ifnull(trim(i),'') i,trim(y) y,upper(trim(ifnull(ss,''))) ss,${norm},${covered} z from (${source})s`;
const prepared=`select s.*,concat(p,'&',g) u,concat(m,'&',trim(concat(b,' ',m,' ',g))) v,regexp_replace(b,'[^A-Z0-9]','') k,regexp_replace(c,'^[A-Z0-9]{1,3}-','') cc from (${normalized})s`;
const vectors=`select s.*,concat(u,'&',v) w from (${prepared})s`;
const constantColumns=Object.keys(patterns).map(k=>`json_unquote(json_extract(j,'$.${k}')) ${k}0`).join(',');
const constants=`select j,${constantColumns} from (select ${decode} j)d`;
const asHex=values=>values.map(v=>quote(Buffer.from(v).toString('hex').toUpperCase())).join(',');
const awdHex=asHex(['4WD','AWD','FULLTIME4WD','4W','4X4']),knownHex=asHex(['4WD','AWD','FULLTIME4WD','4W','4X4','FF','FWD','FR','RWD']);
let resolved="concat(k,'&',regexp_replace(cc,'^[A-Z0-9]{1,3}-','')) regexp r0";
const groupKey="concat(k,'&',m,'&',y,'&',cc)";
if(patterns.fv)resolved=`(${resolved} and not (${groupKey} regexp fv0))`;
if(patterns.fa)resolved=`(${resolved} or ${groupKey} regexp fa0)`;
// Final body/mass/editorial/publication rules require the same actual runtime
// snapshots. This experiment measures source admission + drive only and cannot
// be installed as an exact final catalog count without those bindings.
const editorialControl=(editorial.hidden.length?'when hex(i) regexp ed_hidden0 then 0 ':'')
 +(editorial.body.length?'when hex(i) regexp ed_body0 then null ':'')
 +(editorial.awd.length?'when hex(i) regexp ed_awd0 then 1 ':'')
 +(editorial.nonAwd.length?'when hex(i) regexp ed_nonAwd0 then 0 ':'');
const decision=`case when not z then null when b='' or m='' or i not regexp '^[A-Za-z0-9_-]{1,64}$' or hex(ss)!='534F4C44' then 0 when concat(b,'&',m) regexp e0 or concat(m,' ',g) regexp b0 or concat(b,' ',m,' ',g) regexp h0 then 0 ${editorialControl}when hex(p) in (${knownHex}) then hex(p) in (${awdHex}) when w regexp n0 or u regexp o0 or v regexp v0 or w regexp w0 then 0 when w regexp x0 then 1 else ${resolved} end`;
const query=`select count(*) s,count(case when d=1 then 1 end) m,count(case when d is null then 1 end) u,min(sha2(j,256)) h from (select ${decision} d,j from (${vectors})s cross join (${constants})p)t`;

const report={experiment:'japan-drive-atomic-count-ascii-witness',productionReady:false,providerRequests:0,
 sourcePolicyYearFrom:JAPAN_MIN_MODEL_YEAR,pairs:canonicalPairs.size,aliasExpandedPairs:keys.size,registryChecks,
 registryRegexChars:registry.length,compilerMemoStates:memo.size,constantsRawBytes:constantsBytes.length,
 constantsSha256:createHash('sha256').update(constantsBytes).digest('hex'),compressedBytes:packed.length,
 standardDecoderEncodedBytes:encoded(standardDecode),urlDecoderEncodedBytes:encoded(urlDecode),selectedDecoder:decode===urlDecode?'base64url-replace':'standard-base64',
 queryBytes:Buffer.byteLength(query),encodedQueryBytes:encoded(query),exploratoryBudgetBytes:6000,remainingBudget:6000-encoded(query),withinExploratoryBudget:encoded(query)<=6000,modelYearDelta,editorialCounts,
 sourceAndDriveCompileComplete:false,finalMembershipComplete:false,
 querySha256:createHash('sha256').update(query).digest('hex'),
 unresolved:['Drive groups and drive/hide editorial are measured; publication and final body/mass admission remain outside this prototype',
  'SQL function/dialect support and normalization parity are not tested against AJ',
  'No live uncoveredCount observation exists; positive uncoveredCount must reject an exact total',
  'A production integration must bind every admission input and preserve refusal/414 policy; 6000 here is exploratory, not a generic client or vendor limit']};
return Object.freeze(report);
}

/** Pure sizing of a conservative annual-admission coverage boundary.
 *
 * The native Japan pipeline may fill only bodyType and grossVehicleWeightKg
 * in a way that changes default AWD admission after drive has been resolved.
 * It never replaces AJ drive with a generic annual drive fact. A neutral body
 * cannot introduce an exclusion or rescue a truck; pickup and all other body
 * values are deliberately retained as possible effects. No candidate-match or
 * unanimity is invented: every potentially relevant annual sibling contributes.
 *
 * This is not an exact donor projection. Risk keys are a conservative superset
 * to be counted as uncovered until a more specific branch is proved. In-memory
 * model keys, facts, patterns and compressed bytes never leave this function.
 * The caller must supply the exact index that has already passed content-SHA,
 * digest, schema and source-identity validation, including native Astra shapes.
 */
export function measureJapanAnnualAdmissionRisk(index,options){
 const fail=()=>{throw Error('invalid_annual_risk_measurement_input');};
 if(!index||index.version!==1||typeof index.digest!=='string'||!(/^[a-f0-9]{64}$/).test(index.digest)
  ||!index.models||typeof index.models!=='object'||Array.isArray(index.models)
  ||!options||options.indexComplete!==true||!Number.isInteger(options.yearFrom)||!Number.isInteger(options.yearTo)
  ||options.yearFrom<1900||options.yearTo>2100||options.yearFrom>options.yearTo)fail();
 const entries=Object.entries(index.models);if(entries.length>100000)fail();
 const token=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
 const present=v=>v!==undefined&&v!==null&&v!==''&&v!==0&&token(v)!=='unknown';
 // These tokens normalize to passenger/light-van bodies in native69. Unknown
 // spellings are retained in the risk set, rather than silently ignored.
 const neutralBodies=new Set(['sedan','saloon','седан','hatchback','хэтчбек','wagon','estate','универсал',
  'suv','crossover','кроссовер','offroad','minivan','coupe','convertible','van']);
 const bodyKeys=new Set(),massKeys=new Set(),outsideKeys=new Set();
 let facts=0,inScopeFacts=0,outsideYearFacts=0,unreachableBucketFacts=0,bodyPresentFacts=0,massPresentFacts=0,
  bodyRiskFacts=0,massRiskFacts=0,bodyNeutralFacts=0;
 for(const [model,rows]of entries){
  if(typeof model!=='string'||model.length>1024||!Array.isArray(rows))fail();
  for(const fact of rows){
   if(++facts>1000000||!fact||typeof fact!=='object'||Array.isArray(fact))fail();
   // Both native drive grouping and the annual lookup require an integer year.
   // Strings/fractions and numeric years outside the source scope cannot match;
   // do not impose value/source grammar on facts the native lookup never reads.
   if(!Number.isInteger(fact.year)||fact.year<options.yearFrom||fact.year>options.yearTo){outsideYearFacts++;continue;}
   // modelKey(make,model) has exactly one delimiter. Covered source strings
   // are ASCII and canonical catalog brand names/aliases are ASCII as well.
   if(!/^[\p{L}\p{N}]*:[\p{L}\p{N}]*$/u.test(model)){unreachableBucketFacts++;continue;}
   if(!fact.values||typeof fact.values!=='object'||Array.isArray(fact.values))fail();
   inScopeFacts++;
   const body=fact.values.bodyType,mass=fact.values.grossVehicleWeightKg;
   for(const value of [body,mass])if(value!==undefined&&value!==null
    &&typeof value!=='string'&&typeof value!=='number'&&typeof value!=='boolean')fail();
   const hasBody=present(body),hasMass=present(mass);
   if(hasBody)bodyPresentFacts++;if(hasMass)massPresentFacts++;
   const bodyRisk=hasBody&&!neutralBodies.has(token(body));
   const massRisk=hasMass&&Number.isFinite(Number(mass))&&Number(mass)>3500;
   if(hasBody&&!bodyRisk)bodyNeutralFacts++;
   if(bodyRisk)bodyRiskFacts++;if(massRisk)massRiskFacts++;
   if(!bodyRisk&&!massRisk)continue;
   const key=model+'&'+fact.year;
   if(!/^[a-z0-9]*:[a-z0-9]*$/.test(model)){outsideKeys.add(key);continue;}
   if(bodyRisk)bodyKeys.add(key);if(massRisk)massKeys.add(key);
  }
 }
 const sorted=s=>[...s].sort(),body=sorted(bodyKeys),mass=sorted(massKeys),union=new Set([...body,...mass]);
 if([...body,...mass].reduce((sum,value)=>sum+Buffer.byteLength(value)+3,0)>4*1024*1024)fail();
 // A small prefix trie with exact literal leaves. It is a size measurement;
 // no SQL regular-expression dialect is inferred from JavaScript.
 const escape=s=>s.replace(/[\\^$.*+?()[\]{}|]/g,'\\$&');
 let trieNodes=0;
 const trie=values=>{
  const root={end:false,next:new Map()};
  for(const value of values){let at=root;for(const ch of value){if(!at.next.has(ch)){at.next.set(ch,{end:false,next:new Map()});trieNodes++;}at=at.next.get(ch);}at.end=true;}
  const emit=node=>{const terms=[...node.next].map(([ch,child])=>escape(ch)+emit(child));
   if(!terms.length)return '';const part=terms.length===1?terms[0]:'('+terms.join('|')+')';return node.end?'('+part+')?':part;};
  return values.length?'^('+emit(root)+')$':null;
 };
 const bodyPattern=trie(body),massPattern=trie(mass);
 for(const [values,pattern]of [[body,bodyPattern],[mass,massPattern]])if(pattern){const rx=new RegExp(pattern);for(const value of values)assert.equal(rx.test(value),true);}
 const json=Buffer.from(JSON.stringify({version:1,indexDigest:index.digest,yearFrom:options.yearFrom,yearTo:options.yearTo,body,mass}));
 const constants=Buffer.from(JSON.stringify({bodyRisk:bodyPattern,massRisk:massPattern}));
 const compressed=zlib.deflateSync(constants,{level:9}),header=Buffer.alloc(4);header.writeUInt32LE(constants.length);
 const packed=Buffer.concat([header,compressed]),base64=packed.toString('base64'),url64=base64.replaceAll('+','-').replaceAll('/','_');
 const enc=value=>new URLSearchParams({sql:value}).toString().length;
 const standard=`uncompress(from_base64('${base64}'))`;
 const url=`uncompress(from_base64(replace(replace('${url64}','-','+'),'_','/')))`;
 return Object.freeze({
  kind:'japan-annual-admission-risk-sizing-v1',riskSemantics:'conservative-superset',scope:'covered-ascii-source-years',
  providerRequests:0,privateProjectionExported:false,vehicleCountEstablished:false,finalMembershipComplete:false,
  sourcePolicyYearFrom:options.yearFrom,sourcePolicyYearTo:options.yearTo,indexDigest:index.digest,
  modelBuckets:entries.length,facts,inScopeFacts,outsideYearFacts,unreachableBucketFacts,
  bodyPresentFacts,massPresentFacts,bodyNeutralFacts,bodyRiskFacts,massRiskFacts,
  bodyRiskKeys:body.length,massRiskKeys:mass.length,unionRiskKeys:union.size,outsideAsciiRiskKeys:outsideKeys.size,
  canonicalBytes:json.length,canonicalSha256:createHash('sha256').update(json).digest('hex'),
  patternChars:(bodyPattern?.length||0)+(massPattern?.length||0),trieNodes,
  constantsRawBytes:constants.length,constantsSha256:createHash('sha256').update(constants).digest('hex'),
  compressedBytes:packed.length,compressedSha256:createHash('sha256').update(packed).digest('hex'),
  decoderEncodedSqlParameterBytes:Math.min(enc(standard),enc(url)),
 });
}
