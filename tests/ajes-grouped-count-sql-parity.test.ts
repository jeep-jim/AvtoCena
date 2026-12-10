import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {compileJapanDriveGroupedCount,JAPAN_GROUP_SCHEMA_SHA256,JAPAN_GROUP_FIELDS,isGroupedTechnicalAstraFact,type GroupedCompilerRefusal} from '../apps/web/lib/catalog/ajes-grouped-count-query';
import {evaluateJapanGroupedCount} from '../apps/web/lib/catalog/ajes-grouped-count-evaluator';
import {ajesLot} from '../apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {compileModelFacts,modelKey,checksum} from '../apps/web/lib/encyclopedia/calculation-index';
import {compileAstraPower30Facts,astraPower30Key} from '../apps/web/lib/encyclopedia/astra-power30';
import {compileJapanDriveGroupedCount as compileFlatV2} from './helpers/ajes-grouped-count-v2-reference';

// This executes the generated expression tree, not a handwritten K/U result.
// MySQL string literal escaping, unary BINARY and one explicit sort-limit
// fixture value are adapted. HEX models MySQL's numeric/string overload.
// Explicit scalar adapters model the functions used by this compiler. This is
// a differential semantic test, NOT proof of a provider dialect/collation,
// max_sort_length, source contract, transport capability or query latency.
function sqliteSql(mysql:string,sortBytes=8192){
 assert.ok(Number.isSafeInteger(sortBytes)&&sortBytes>=4);
 return mysql.replace(/'(?:\\.|''|[^'])*'|\bbinary id\b|@@max_sort_length/g,part=>{
  if(part==='binary id')return '(id collate binary)';
  if(part==='@@max_sort_length')return String(sortBytes);
  const text=part.slice(1,-1).replace(/''/g,"'").replace(/\\([\s\S])/g,(_all,char)=>({0:'\0',b:'\b',n:'\n',r:'\r',t:'\t',Z:'\x1a'} as Record<string,string>)[char]??char);
  return "'"+text.replaceAll("'","''")+"'";
 });
}
const columns=[...JAPAN_GROUP_FIELDS,'FINISH','MILEAGE','AUCTION_DATE'];
function database(rows:Record<string,unknown>[],collation='BINARY',options:{primaryKey?:boolean;omit?:string[]}={}){
 const db=new DatabaseSync(':memory:');
 db.function('regexp',(pattern,value)=>value===null?null:Number(new RegExp(String(pattern),'i').test(String(value))));
 db.function('concat',{varargs:true},(...values)=>values.some(value=>value===null)?null:values.join(''));
 db.function('concat_ws',{varargs:true},(separator,...values)=>values.filter(value=>value!==null).join(String(separator)));
 db.function('locate',(needle,haystack)=>haystack===null||needle===null?null:String(haystack).indexOf(String(needle))+1);
 db.function('upper',value=>value===null?null:String(value).toUpperCase());
 db.function('hex',value=>value===null?null:typeof value==='number'||typeof value==='bigint'
  ?BigInt.asUintN(64,BigInt(Math.round(Number(value)))).toString(16).toUpperCase()
  :Buffer.from(value instanceof Uint8Array?value:String(value)).toString('hex').toUpperCase());
 const numeric=new Set(['YEAR','FINISH','AUCTION_TYPE','ENG_V','MILEAGE']);
 const actual=columns.filter(name=>!options.omit?.includes(name));
 db.exec('create table stats('+actual.map(name=>name+' '+(numeric.has(name)?'numeric':'text collate '+collation)+(name==='ID'&&options.primaryKey!==false?' primary key':'')).join(',')+')');
 const insert=db.prepare('insert into stats('+actual.join(',')+') values('+actual.map(()=>'?').join(',')+')');
 for(const row of rows)insert.run(...actual.map(key=>row[key]??null) as any);
 return db;
}

// SQLite has no WITH ROLLUP. On this immutable in-memory table, execute the
// generated grouped expressions and the same generated global aggregates
// separately, then emulate the one response's LIMIT. This tests aggregate and
// validator semantics; it is NOT provider ROLLUP/dialect/snapshot evidence.
function executeRollup(db:DatabaseSync,mysql:string,sortBytes=8192,prefixBytes?:number){
 const sql=sqliteSql(mysql,sortBytes),suffix=' group by 1 with rollup limit 0,500';
 assert.ok(sql.endsWith(suffix));const source=sql.slice(0,-suffix.length);
 const grouping=prefixBytes===undefined?'1':`substr(membership,1,${prefixBytes})`;
 const groups=db.prepare(source+' group by '+grouping).all();
 const global=source.startsWith('select membership, ')
  ?source.replace(/^select membership, /,'select null as membership, ')
  :source.replace(/^select [\s\S]*? as membership, /,'select null as membership, ');
 assert.notEqual(global,source);
 const grand=db.prepare(global).get()!;
 return {groups,grand,rows:[...groups,grand].slice(0,500)};
}
const now=Date.parse('2026-12-10T08:00:00Z'),observedAt=new Date(now-1000).toISOString();
const params={market:'japan',drive:'awd',city:'Новокузнецк'};
const binding={requestedQueryHash:'a'.repeat(64),localEpoch:'b'.repeat(64),schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,sourceFields:[...columns]};
const snapshot=()=>({calculationIndex:{version:1,digest:'f'.repeat(64),manifestDigest:'fixture',createdAt:'fixture',models:{}},editorial:{revision:'fixture',entries:{}}}) as any;
const rate=async(sourcePrice:number)=>({currency:'JPY',sourcePrice,sourcePriceRub:sourcePrice*0.6,effectiveRate:0.6,cbrRate:60,nominal:100,rateDate:'2026-12-10',rateSource:'cbr'} as const);
const base={ID:'base',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:2023,GRADE:'X',KUZOV:'RE4',ENG_V:1490,PRIV:'',KPP:'AT',TIME:'P',PW:'150',STATUS:'Sold',COLOR:'white',BODY_TYPE:'',VEHICLE_CATEGORY:'',FUEL:'',AUCTION_TYPE:2,FINISH:935000};
async function nativeMatches(raw:Record<string,unknown>,state:any){
 const lot=ajesLot(raw,'stats',false);if(!lot)return false;
 const offer=applyAjesLotAdmission(lot,await rate(lot.finalPriceJpy!),observedAt,state);
 return Boolean(offer&&ajesResultFilter(params).matches(offer));
}
async function compare(rows:Record<string,unknown>[],state=snapshot(),collation='BINARY',sortBytes=8192){
 const plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,binding)!;
 const flat=compileFlatV2({table:'stats',drive:'awd'},state,binding)!;
 assert.ok(flat);assert.equal(plan.sourceWhere,flat.sourceWhere,'the indexed source selection is byte-identical');
 assert.ok(plan);const db=database(rows,collation);
 try{
  const candidates=db.prepare(sqliteSql('select * from stats where '+plan.sourceWhere)).all();
  const expected=(await Promise.all(candidates.map(row=>nativeMatches(row,state)))).filter(Boolean).length;
  const {groups,grand,rows:response}=executeRollup(db,plan.sql,sortBytes);
  const legacy=executeRollup(db,flat.sql,sortBytes);
  const byKey=(input:any[])=>[...input].sort((a,b)=>String(a.membership).localeCompare(String(b.membership)));
  assert.deepEqual(byKey(groups),byKey(legacy.groups),'derived projection preserves every flat aggregate');
  assert.deepEqual(grand,legacy.grand,'global identity and complete-response witnesses are unchanged');
  const evaluated=await evaluateJapanGroupedCount(plan,{rows:response,observedAt,queryHash:plan.proof.queryHash,stale:false,partial:false},{snapshot:state,localEpoch:binding.localEpoch,params,rate,assertCurrent:async()=>{},now:()=>now});
  assert.equal(evaluated.total,expected,JSON.stringify({ids:rows.map(row=>row.ID),groups}));
  assert.equal(evaluated.sourceTotal,candidates.length);
  return {evaluated,groups,grand,expected};
 }finally{db.close();}
}

test('executed generated SQL matches native ordinary admission for ASCII, Unicode and HTML drive/body cases',async()=>{
 const variants:Record<string,unknown>[]=[{},
  ...['4WD','AWD','FULLTIME4WD','4W','4X4','FF','FWD','FR','RWD','2WD','4X2','4WD FWD','AWD?','NOT AWD','ＡＷＤ','\tＦＦ\n'].map(PRIV=>({PRIV})),
  ...['4WD','NO AWD','AWD ABSENT','OPTIONAL AWD','AWD?','AWD MODELS','AWD (OPTION)','2WD','4WD FWD','４ＷＤ','4WDなし','4WD&nbsp;Special','xDrive20d','FR','COACH EDITION','TRUCK','BUS','BUSINESS','PICK UP','PICK','FORKLIFT'].map(GRADE=>({GRADE})),
  ...['suv','SUV','PICKUP','PICK UP','TRUCK','BUS','バス','COACH','MOTORCYCLE'].map(BODY_TYPE=>({BODY_TYPE})),
  ...['N1','N2','M1','M2','L3','Ｌ３'].map(VEHICLE_CATEGORY=>({VEHICLE_CATEGORY})),
  {MODEL_NAME:'CR-V_4WD',KUZOV:''},{MODEL_NAME:'CR-V4WD',KUZOV:''},{MODEL_NAME:'4WD',KUZOV:''},
  {PRIV:'FF',GRADE:'４ＷＤ'},{PRIV:'4WD',GRADE:'NOT AWD'},{MARKA_NAME:'HINO',MODEL_NAME:'DUTRO',PRIV:'4WD'},
  {AUCTION_TYPE:1},{STATUS:'not sold'},{YEAR:2007},{YEAR:2100},
 ];
 for(const [index,patch]of variants.entries())await compare([{...base,...patch,ID:'case-'+index}]);
 const rows=variants.map((patch,index)=>({...base,...patch,ID:'case-'+index}));
 for(const collation of ['BINARY','NOCASE'])await compare(rows,snapshot(),collation);
});

test('single-statement derived expressions fit the unchanged form cap where repeated flat expressions exceed it',async()=>{
 const state=snapshot();
 for(let index=0;index<1800;index++){
  const key=checksum('risk-fixture-'+index).slice(0,24);
  state.calculationIndex.models['honda:'+key]=[{year:2023,values:{grossVehicleWeightKg:4000},constraints:{},sources:{}}];
 }
 const missing=['BODY_TYPE','VEHICLE_CATEGORY','FUEL'];
 const options={...binding,sourceFields:columns.filter(field=>!missing.includes(field))};
 const flat=compileFlatV2({table:'stats',drive:'awd'},state,options)!;
 const compact=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,options)!;
 const formBytes=(sql:string)=>Buffer.byteLength(new URLSearchParams({sql}).toString());
 assert.ok(formBytes(flat.sql)>256*1024);
 assert.ok(formBytes(compact.sql)<128*1024);
 assert.equal(compact.sourceWhere,flat.sourceWhere);
 assert.doesNotMatch(compact.sql,/select\s+\*/i);
 assert.equal((compact.sql.match(/\bfrom stats\b/g)||[]).length,1);
 assert.equal((compact.sql.match(/ as native_decision\b/g)||[]).length,1);
 assert.equal((compact.sql.match(/ as membership\b/g)||[]).length,1);
 const db=database([{...base,ID:'typed-001',GRADE:'４ＷＤ'},{...base,ID:'001',PRIV:'FF'}],'BINARY',{omit:missing});
 try{
  const before=executeRollup(db,flat.sql),after=executeRollup(db,compact.sql);
  assert.deepEqual(after,before);
 }finally{db.close();}
});

test('executed grouped SQL respects annual mass constraints and individual editorial overrides',async()=>{
 const state=snapshot(),facts=compileModelFacts({id:'heavy',make:'HONDA',model:'HEAVY',revision:'r1',variants:[
  {id:'v1',year:2023,trim:'1.5 4WD',status:'observed',markets:['europe'],fuel:'petrol',engineCc:1490,powerHp:150,powertrainKind:'combustion',transmission:'automatic',drive:'awd',bodyType:'van',grossVehicleWeightKg:4000},
 ]});
 state.calculationIndex.models[modelKey('HONDA','HEAVY')]=facts;state.calculationIndex.digest=checksum(state.calculationIndex.models);
 const entry=(id:string,specifications:any,status='visible')=>({id:'ajes-stats-'+id,sourceOfferId:id,sourceId:'ajes_japan_feed',market:'japan',status,specifications});
 state.editorial.entries={'ajes-stats-in':entry('in',{drive:'awd'}),'ajes-stats-out':entry('out',{drive:'fwd'}),'ajes-stats-hidden':entry('hidden',{},'hidden'),'ajes-stats-body':entry('body',{bodyType:'pickup'})};
 const rows=[{...base,ID:'in',PRIV:'FF'},{...base,ID:'out'},{...base,ID:'hidden'},
  {...base,ID:'body',GRADE:'４ＷＤ TRUCK',MODEL_NAME:'TEST'},
  ...[{}, {ENG_V:2500},{TIME:'D'},{KPP:'MT'}].map((patch,index)=>({...base,MODEL_NAME:'HEAVY',GRADE:'1.5 4WD',...patch,ID:'mass-'+index})),
 ];
 for(const row of rows)await compare([row],state);
 await compare(rows,state);
});

test('numeric source columns are explicitly string encoded before HEX, preserving ordinary native values',async()=>{
 const {groups}=await compare([{...base,ID:'numeric-hex',GRADE:'４ＷＤ',YEAR:2023,ENG_V:1490,AUCTION_TYPE:2}]);
 assert.equal(groups.length,1);
 const values=String(groups[0].membership).slice(2).split('|');
 for(const [key,value]of Object.entries({YEAR:'2023',ENG_V:'1490',AUCTION_TYPE:'2'})){
  const encoded=values[JAPAN_GROUP_FIELDS.indexOf(key as any)];
  assert.equal(encoded,Buffer.from(value).toString('hex').toUpperCase());
 }
});

test('same-statement full-key witnesses refuse a simulated prefix GROUP BY collision',async()=>{
 const prefix='Ｘ'.repeat(600),rows=[{...base,ID:'long-a',GRADE:prefix,PRIV:'AWD'},{...base,ID:'long-b',GRADE:prefix+' 2WD',PRIV:''}];
 const {groups,expected,evaluated}=await compare(rows);
 assert.equal(expected,1);assert.equal(evaluated.total,1);assert.equal(groups.length,2);
 const keys=groups.map(row=>String(row.membership));
 assert.ok(keys.every(key=>key.length>1024));assert.equal(keys[0].slice(0,1024),keys[1].slice(0,1024));
 await assert.rejects(compare(rows,snapshot(),'BINARY',1024),/group_key_prefix/);
 const state=snapshot(),plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,binding)!,db=database(rows);
 try{
  // SQLite sorts whole strings. Force only its grouping step to compare the
  // same 1024-byte prefix; the generated MAX witness still sees full values.
  const merged=executeRollup(db,plan.sql,1024,1024);assert.equal(merged.groups.length,1);assert.equal(merged.groups[0].weight,2);
  assert.ok(Number(merged.groups[0].key_bytes)>Number(merged.groups[0].sort_bytes));
  await assert.rejects(evaluateJapanGroupedCount(plan,{rows:merged.rows,observedAt,queryHash:plan.proof.queryHash,stale:false,partial:false},{snapshot:state,localEpoch:binding.localEpoch,params,rate,assertCurrent:async()=>{},now:()=>now}),/group_key_prefix/);
 }finally{db.close();}
});

test('executed SQL refuses noncanonical native-ID collisions instead of counting distinct source bytes',async()=>{
 for(const ID of [' padded ','Ａ','&#65;'])await assert.rejects(compare([{...base,ID}]),/identity_or_finish/);
 await assert.rejects(compare([{...base,ID:'padded'},{...base,ID:' padded '}]),/identity_or_finish/);
});

test('global DISTINCT refuses a repeated canonical ID across different groups without relying on a table primary key',async()=>{
 const state=snapshot(),plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,binding)!;
 const db=database([{...base,ID:'duplicate',GRADE:'４ＷＤ'},{...base,ID:'duplicate',PRIV:'FF'}],'BINARY',{primaryKey:false});
 try{
  const {groups,grand,rows}=executeRollup(db,plan.sql);
  assert.equal(groups.length,2);assert.ok(groups.every(group=>group.distinct_ids===group.weight));
  assert.equal(grand.weight,2);assert.equal(grand.distinct_ids,1);
  await assert.rejects(evaluateJapanGroupedCount(plan,{rows,observedAt,queryHash:plan.proof.queryHash,stale:false,partial:false},{snapshot:state,localEpoch:binding.localEpoch,params,rate,assertCurrent:async()=>{},now:()=>now}),/identity_or_finish/);
 }finally{db.close();}
});

test('literal optional-field defaults work only for actual absence and refuse hidden real source columns',async()=>{
 const state=snapshot(),missing=['BODY_TYPE','VEHICLE_CATEGORY','FUEL'];
 const missingBinding={...binding,sourceFields:columns.filter(field=>!missing.includes(field))};
 const plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,missingBinding)!;
 const raw={...base,ID:'optional',GRADE:'４ＷＤ'},absent=database([raw],'BINARY',{omit:missing});
 try{
  const {rows}=executeRollup(absent,plan.sql);
  const result=await evaluateJapanGroupedCount(plan,{rows,observedAt,queryHash:plan.proof.queryHash,stale:false,partial:false},{snapshot:state,localEpoch:binding.localEpoch,params,rate,assertCurrent:async()=>{},now:()=>now});
  assert.equal(result.total,1);
  const observedPlan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,binding)!;
  assert.throws(()=>executeRollup(absent,observedPlan.sql),/no such column/i);
 }finally{absent.close();}
 for(const present of missing){
  const db=database([raw],'BINARY',{omit:missing.filter(field=>field!==present)});
  try{assert.throws(()=>executeRollup(db,plan.sql),/ambiguous column name/i,present);}finally{db.close();}
 }
});

test('global row proves complete 499-cohort boundary and refuses a truncated 500-cohort response',async()=>{
 const rows=Array.from({length:500},(_,index)=>({...base,ID:'boundary-'+index,GRADE:'４ＷＤ '+index}));
 const accepted=await compare(rows.slice(0,499));
 assert.equal(accepted.evaluated.total,499);assert.equal(accepted.groups.length,499);assert.equal(accepted.grand.weight,499);
 await assert.rejects(compare(rows),/group_cap/);
 const empty=await compare([]);assert.equal(empty.evaluated.total,0);assert.equal(empty.groups.length,0);assert.equal(empty.grand.weight,0);
});

function actualAstraSnapshot(){
 const state=snapshot(),key=modelKey('Tesla','Model Y');
 state.calculationIndex.models[key]=compileModelFacts({id:'annual',make:'Tesla',model:'Model Y',revision:'fixture',variants:[{
  id:'annual-v',year:2023,trim:'AWD',chassisCode:'TYPE1',status:'verified',sourceUrl:'https://example.invalid/factory',
  fuel:'electric',powertrainKind:'electric',powerKw:100,drive:'awd',transmission:'automatic',
 }]});
 const values={fuel:'electric',powertrainKind:'electric',powerKw:100,motorPeakKw:100,batteryKwh:40,drive:'awd',power30MinKw:40};
 const fact=compileAstraPower30Facts({id:'astra',make:'Tesla',model:'Model Y',revision:'fixture',variants:[{
  id:'astra-v',status:'review',...values,astraIdentity:{approval:'fixture',type:'TYPE1',variant:'fixture',version:'fixture'},
  astraEvidence:{values,sourceUrl:'https://opendata.astra.admin.ch/ivzod/fixture',sourceDataset:'edatenblatt',
   sourceSha256:'a'.repeat(64),corpusDigest:'b'.repeat(64),evidenceIds:['fixture']},
 }]});
 assert.equal(fact.length,1);assert.equal(fact[0].year,0);
 const technicalKey=astraPower30Key(key);state.calculationIndex.models[technicalKey]=fact;
 state.calculationIndex.digest=checksum(state.calculationIndex.models);
 return {state,technicalKey,fact:fact[0],key};
}

test('actual ASTRA producer constraints cease blocking compilation while native ASTRA application remains intact',async()=>{
 const {state,technicalKey,fact}=actualAstraSnapshot();
 assert.equal(isGroupedTechnicalAstraFact(technicalKey,fact),true);
 const original=JSON.stringify(state),without=structuredClone(state);delete without.calculationIndex.models[technicalKey];
 without.calculationIndex.digest=checksum(without.calculationIndex.models);
 const raw={...base,ID:'astra-active',MARKA_NAME:'TESLA',MODEL_NAME:'MODEL Y',YEAR:2023,GRADE:'AWD',KUZOV:'TYPE1',ENG_V:0,PRIV:'4WD',KPP:'AT',TIME:'E',PW:'136',FINISH:1000000};
 const lot=ajesLot(raw,'stats',false)!;
 const before=applyAjesLotAdmission(lot,await rate(lot.finalPriceJpy!),observedAt,without)!;
 const after=applyAjesLotAdmission(lot,await rate(lot.finalPriceJpy!),observedAt,state)!;
 assert.ok(before&&after);assert.equal(before.power30MinKw,undefined);assert.equal(after.power30MinKw,40);
 const membership=['id','year','drive','bodyType','grossVehicleWeightKg','vehicleCategory','make','model'];
 assert.deepEqual(Object.fromEntries(membership.map(key=>[key,after[key]])),Object.fromEntries(membership.map(key=>[key,before[key]])));
 assert.equal(ajesResultFilter(params).matches(after),true);
 const plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,binding)!;
 const noAstraPlan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},without,binding)!;
 assert.ok(plan);assert.equal(plan.sql,noAstraPlan.sql,'only the guard scope changed; technical power30 does not change this membership SQL');
 assert.equal(plan.proof.predicateVersion,'japan-drive-unknown-groups-v3');
 const result=await compare([raw],state);assert.equal(result.evaluated.total,1);
 assert.equal(JSON.stringify(state),original,'neither technical facts nor editorial values are removed from native snapshot');
});

test('the technical exemption cannot hide future annual constraints, ordinary keys, nonzero years or unknown ASTRA field shapes',()=>{
 const {state,technicalKey,fact}=actualAstraSnapshot();
 const examples=[
  ['ordinary:model',fact],
  [technicalKey,{...fact,year:2023}],
  [technicalKey,{...fact,constraints:{...fact.constraints,mileageKm:1000}}],
  [technicalKey,{...fact,values:{...fact.values,grossVehicleWeightKg:5000}}],
  [technicalKey,{...fact,sources:{...fact.sources,bodyType:{kind:'manual'}}}],
 ] as const;
 for(const [key,changed]of examples){
  assert.equal(isGroupedTechnicalAstraFact(key,changed),false);
  const current=structuredClone(state);current.calculationIndex.models={[key]:changed? [changed]:[]};
  let refused:GroupedCompilerRefusal|undefined;
  assert.equal(compileJapanDriveGroupedCount({table:'stats',drive:'awd'},current,binding,value=>{refused=value;}),undefined);
  assert.deepEqual(refused,{code:'constraint_fields',guard:2});
 }
});

test('legacy horsepower metadata uses a separate native ID cohort even for an otherwise known or early-zero row',async()=>{
 const entry=(id:string,specifications:any)=>({id:'ajes-stats-'+id,sourceOfferId:id,sourceId:'ajes_japan_feed',market:'japan',status:'visible',specifications});
 const state=snapshot();state.editorial.entries={
  'ajes-stats-power':entry('power',{powerHp:200,powerDataSource:'manual',powerDataConfidence:'manual'}),
  'ajes-stats-override':entry('override',{powerHp:150,drive:'awd'}),
  'ajes-stats-source':entry('source',{powerDataSource:'legacy-fixture'}),
  'ajes-stats-confidence':entry('confidence',{powerDataConfidence:'source_exact'}),
 };
 const rows=[{...base,ID:'power',PRIV:'4WD'},{...base,ID:'override',PRIV:'FF'},
  {...base,ID:'source',PRIV:'4WD'},{...base,ID:'confidence',PRIV:'4WD'},{...base,ID:'untouched',PRIV:'4WD'}];
 const {groups,evaluated}=await compare(rows,state);
 assert.equal(evaluated.total,5);assert.equal(groups.filter(row=>row.membership==='K').length,1);
 const nativeGroups=groups.filter(row=>String(row.membership).startsWith('U|'));
 assert.equal(nativeGroups.length,4);
 const actualIds=nativeGroups.map(row=>Buffer.from(String(row.membership).slice(2).split('|')[0],'hex').toString());
 assert.deepEqual(actualIds.sort(),['confidence','override','power','source']);
 assert.ok(nativeGroups.every(row=>row.weight===1&&row.admitted===0));
});

test('legacy horsepower cohorts preserve native annual-mass admission and its calculation-before-editorial ordering',async()=>{
 const state=snapshot(),key=modelKey('HONDA','WEIGHT TEST');
 state.calculationIndex.models[key]=compileModelFacts({id:'mass',make:'HONDA',model:'WEIGHT TEST',revision:'fixture',variants:[{
  id:'heavy-v',year:2023,trim:'AWD',status:'verified',sourceUrl:'https://example.invalid/factory',fuel:'petrol',
  engineCc:1490,powerHp:200,powertrainKind:'combustion',transmission:'automatic',drive:'awd',bodyType:'van',grossVehicleWeightKg:4000,
 }]});
 state.calculationIndex.digest=checksum(state.calculationIndex.models);
 const raw={...base,ID:'power-mass',MODEL_NAME:'WEIGHT TEST',GRADE:'AWD',PRIV:'4WD',PW:'150'};
 const before=await nativeMatches(raw,state);
 state.editorial.entries['ajes-stats-power-mass']={id:'ajes-stats-power-mass',sourceOfferId:'power-mass',sourceId:'ajes_japan_feed',market:'japan',status:'visible',specifications:{powerHp:200}};
 const after=await nativeMatches(raw,state);
 assert.equal(before,false);assert.equal(after,false,'legacy power edits occur after annual calculation and do not erase its heavy-vehicle exclusion');
 const {evaluated,groups}=await compare([raw],state);
 assert.equal(evaluated.total,0);assert.equal(groups.length,1);assert.match(String(groups[0].membership),/^U\|/);
});

