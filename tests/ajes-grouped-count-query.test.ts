import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {compileJapanDriveGroupedCount,JAPAN_GROUP_SCHEMA_SHA256,JAPAN_GROUP_FIELDS,type GroupedCompilerRefusal} from '../apps/web/lib/catalog/ajes-grouped-count-query';
import {evaluateJapanGroupedCount,type GroupedCountResponse} from '../apps/web/lib/catalog/ajes-grouped-count-evaluator';
import {ajesLot,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {compileModelFacts,modelKey,checksum} from '../apps/web/lib/encyclopedia/calculation-index';

const now=Date.parse('2026-12-10T08:00:00Z'),observedAt=new Date(now-1000).toISOString();
const binding={requestedQueryHash:'a'.repeat(64),localEpoch:'b'.repeat(64),schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
 sourceFields:['ID','BODY_TYPE','VEHICLE_CATEGORY','FUEL']};
const params={market:'japan',drive:'awd',city:'Новокузнецк'};
const snapshot=()=>({calculationIndex:{version:1,digest:'f'.repeat(64),manifestDigest:'fixture',createdAt:'fixture',models:{}},editorial:{revision:'fixture',entries:{}}}) as any;
const compiled=(state=snapshot())=>compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,binding)!;
const rate=async(sourcePrice:number)=>({currency:'JPY',sourcePrice,sourcePriceRub:sourcePrice*0.6,effectiveRate:0.6,cbrRate:60,nominal:100,rateDate:'2026-12-10',rateSource:'cbr'} as const);
const base={ID:'x',MARKA_NAME:'TOYOTA',MODEL_NAME:'TEST',YEAR:2023,GRADE:'４ＷＤ',KUZOV:'',ENG_V:1490,PRIV:'',KPP:'AT',TIME:'P',PW:'150',STATUS:'Sold',COLOR:'white',BODY_TYPE:'',VEHICLE_CATEGORY:'',FUEL:'',AUCTION_TYPE:2,FINISH:935000};
function group(raw:Record<string,unknown>,weight=1,identity=''){
 const values={...raw,ID:identity};
 const membership='U|'+JAPAN_GROUP_FIELDS.map(field=>Buffer.from(String(values[field]??'')).toString('hex').toUpperCase()).join('|');
 return {membership,weight,admitted:0,canonical_ids:weight,distinct_ids:weight,valid_finishes:weight,key_bytes:Buffer.byteLength(membership),sort_bytes:1024};
}
const response=(plan:ReturnType<typeof compiled>,rows:Record<string,unknown>[]):GroupedCountResponse=>{
 const sum=(field:string,tag:number)=>rows.reduce((total,row)=>total+Number(row[field]??row['TAG'+tag]),0);
 const grand={membership:null,weight:sum('weight',1),admitted:sum('admitted',2),canonical_ids:sum('canonical_ids',3),distinct_ids:sum('distinct_ids',4),valid_finishes:sum('valid_finishes',5),
  key_bytes:rows.length?Math.max(...rows.map(row=>Number(row.key_bytes??row.TAG6))):null,sort_bytes:rows.length?Number(rows[0].sort_bytes??rows[0].TAG7):null};
 return {rows:[...rows,grand],observedAt,queryHash:plan.proof.queryHash,stale:false,partial:false};
};
const evaluate=(plan:ReturnType<typeof compiled>,rows:Record<string,unknown>[],state=snapshot(),extra:Record<string,unknown>={})=>evaluateJapanGroupedCount(plan,response(plan,rows),{
 snapshot:state,localEpoch:binding.localEpoch,params,rate,assertCurrent:async()=>{},now:()=>now,...extra,
});
async function listed(raw:Record<string,unknown>,state=snapshot()){
 const lot=ajesLot(raw,'stats',false);if(!lot)return false;
 const offer=applyAjesLotAdmission(lot,await rate(lot.finalPriceJpy!),observedAt,state);
 return Boolean(offer&&ajesResultFilter(params).matches(offer));
}

test('single aggregate retains ordinary source WHERE and native metadata budget, with no identity/price walk',async()=>{
 const plan=compiled(),ordinary=ajesQuery({table:'stats',drive:'awd',aggregate:'count'});
 assert.equal(plan.sourceWhere,ordinary.sql.slice(ordinary.sql.indexOf(' where ')+7));
 const structure=plan.sql.replace(/'(?:\\.|''|[^'])*'/g,"''");
 // Derived projections share one source scan and one aggregate response. Counting
 // SELECT tokens would incorrectly reject the compact statement's two wrappers.
 assert.equal((structure.match(/\bfrom stats\b/gi)||[]).length,1);
 assert.equal((structure.match(/\bgroup by\b/gi)||[]).length,1);
 assert.doesNotMatch(structure,/\b(join|union|json_extract|regexp_replace|uncompress|images|info|serial|sourceprice)\b|;/i);
 assert.match(plan.sql,/group by 1 with rollup limit 0,500$/);assert.equal(plan.fields.length,17);
 assert.match(plan.sql,/count\(distinct binary id\)/);assert.match(plan.sql,/canonical_ids/);
 const metrics={sqlBytes:Buffer.byteLength(plan.sql),encodedSqlParameterBytes:new URLSearchParams({sql:plan.sql}).toString().length,
  membershipFields:plan.fields.length,maxAcceptedGroups:499,maxResponseBytes:512*1024,providerRequests:0,sqlExecuted:false};
 assert.ok(metrics.sqlBytes>0&&metrics.encodedSqlParameterBytes<256*1024,'bounded representative query');
});

test('unknown Unicode/HTML cohorts use unchanged LIST membership and weights; no price or INFO becomes an input',async()=>{
 const state=snapshot(),plan=compiled(state);
 const cases=[{...base},{...base,GRADE:'4WDなし'},{...base,GRADE:'４ＷＤ',PRIV:'ＦＦ'},
  {...base,GRADE:'4WD&nbsp;Special'},{...base,GRADE:'4WD',BODY_TYPE:'バス'},
  {...base,GRADE:'４ＷＤ',MARKA_NAME:'HINO',MODEL_NAME:'DUTRO'},
  {...base,GRADE:'４ＷＤ',AUCTION_TYPE:1},{...base,GRADE:'４ＷＤ',STATUS:'not sold'},
  {...base,GRADE:'なし',INFO:'4WD'},{...base,GRADE:'４ＷＤ',PRIV:'',ENG_V:null,TIME:'',FUEL:'P'}];
 for(let i=0;i<cases.length;i++){
  const raw={...cases[i],ID:'case-'+i},expected=await listed(raw,state);
  const value=await evaluate(plan,[group(raw,7)],state);
  assert.equal(value.total,expected?7:0,'case '+i);assert.equal(value.sourceTotal,7);
 }
 assert.equal(await listed(cases[0],state),true);assert.equal(await listed(cases[1],state),false);
 const known={membership:'K',weight:100000,admitted:20000,canonical_ids:100000,distinct_ids:100000,valid_finishes:100000,key_bytes:1,sort_bytes:1024};
 const combined=await evaluate(plan,[known,group(cases[0],7),group(cases[1],9)],state);
 assert.equal(combined.total,20007);assert.equal(combined.groupCount,3);assert.equal(combined.sourceTotal,100016);
});

test('source engine/fuel/gearbox constraints preserve annual mass admission for otherwise identical unknown cohorts',async()=>{
 const state=snapshot();
 const facts=compileModelFacts({id:'heavy',make:'TOYOTA',model:'HEAVY',revision:'r1',variants:[
  {id:'v1',year:2023,trim:'1.5 4WD',status:'observed',markets:['europe'],fuel:'petrol',engineCc:1490,powerHp:150,powertrainKind:'combustion',transmission:'automatic',drive:'awd',bodyType:'van',grossVehicleWeightKg:4000},
 ]});
 state.calculationIndex.models[modelKey('TOYOTA','HEAVY')]=facts;state.calculationIndex.digest=checksum(state.calculationIndex.models);
 const plan=compiled(state);
 const rows=[{...base,MODEL_NAME:'HEAVY',GRADE:'1.5 ４ＷＤ'},
  {...base,MODEL_NAME:'HEAVY',GRADE:'1.5 ４ＷＤ',ENG_V:2500},
  {...base,MODEL_NAME:'HEAVY',GRADE:'1.5 ４ＷＤ',TIME:'D'},
  {...base,MODEL_NAME:'HEAVY',GRADE:'1.5 ４ＷＤ',KPP:'MT'}];
 const reference=await Promise.all(rows.map((raw,i)=>listed({...raw,ID:'row-'+i},state)));
 assert.equal(reference[0],false);assert(reference.slice(1).some(Boolean));
 const value=await evaluate(plan,rows.map((raw,i)=>group(raw,i+1)),state);
 assert.equal(value.total,reference.reduce((sum,yes,i)=>sum+(yes?i+1:0),0));
});

test('editorial exceptions stay individual in the same response and preserve hidden/manual drive/body priority',async()=>{
 const state=snapshot(),entry=(id:string,specifications:any,status='visible')=>({id:'ajes-stats-'+id,sourceOfferId:id,sourceId:'ajes_japan_feed',market:'japan',status,specifications});
 state.editorial.entries={'ajes-stats-in':entry('in',{drive:'awd'}),'ajes-stats-out':entry('out',{drive:'fwd'}),'ajes-stats-hidden':entry('hidden',{},'hidden'),'ajes-stats-body':entry('body',{bodyType:'pickup'})};
 const plan=compiled(state),rows=[{...base,ID:'in',PRIV:'FF'},{...base,ID:'out'},{...base,ID:'hidden'},
  {...base,ID:'body',GRADE:'４ＷＤ TRUCK',MODEL_NAME:'TEST'}];
 for(const raw of rows){
  assert.equal((await evaluate(plan,[group(raw,1,raw.ID)],state)).total,Number(await listed(raw,state)),raw.ID);
 }
 assert.equal(await listed(rows[0],state),true);assert.equal(await listed(rows[1],state),false);
 await assert.rejects(evaluate(plan,[group(rows[0],2,'in')],state),/editorial_identity/);
 await assert.rejects(evaluate(plan,[group(rows[0],1,'non-editorial')],state),/editorial_identity/);
});

test('cap, malformed bytes/aggregates, duplicates and noncanonical primary keys fail closed',async()=>{
 const plan=compiled(),valid=group(base);
 const fixtures=[{rows:Array.from({length:500},(_,i)=>group({...base,GRADE:'４ＷＤ '+i})),reason:/group_cap/},
  {rows:[valid,{...valid}],reason:/cohort_key/},
  {rows:[{...valid,canonical_ids:0}],reason:/identity_or_finish/},
  {rows:[{...valid,distinct_ids:0}],reason:/identity_or_finish/},
  {rows:[{...valid,valid_finishes:0}],reason:/identity_or_finish/},
  {rows:[{...valid,admitted:1}],reason:/cohort_key/},
  {rows:[{...valid,membership:'U|FF'+valid.membership.slice(2),key_bytes:valid.key_bytes+2}],reason:/cohort_encoding/},
  {rows:[{...valid,membership:valid.membership+'|00',key_bytes:valid.key_bytes+3}],reason:/cohort_dimensions/},
  {rows:[{...valid,sort_bytes:4}],reason:/group_key_prefix/},
  {rows:[{...valid,key_bytes:valid.key_bytes+1}],reason:/group_key_prefix/},
  {rows:[{...valid,weight:'1x'}],reason:/aggregate_integer/},
  {rows:[{...valid,weight:[1]}],reason:/aggregate_integer/},
  {rows:[{...valid,extra:1}],reason:/aggregate_shape/}];
 for(const value of fixtures)await assert.rejects(evaluate(plan,value.rows),value.reason);
 const tags=Object.fromEntries(Object.values(valid).map((value,i)=>['TAG'+i,value]));
 assert.equal((await evaluate(plan,[tags])).total,1);
 assert.equal((await evaluate(plan,[])).total,0);
});

test('same-response grand total proves cross-group uniqueness and completeness; optional absence is checked by SQL ambiguity',async()=>{
 const state=snapshot(),plan=compiled(state),rows=[group(base),group({...base,GRADE:'４ＷＤ LTD'})];
 const value=response(plan,rows),options={snapshot:state,localEpoch:binding.localEpoch,params,rate,assertCurrent:async()=>{},now:()=>now};
 assert.equal((await evaluateJapanGroupedCount(plan,value,options)).total,2);
 const collision=structuredClone(value);collision.rows.at(-1)!.distinct_ids=1;
 await assert.rejects(evaluateJapanGroupedCount(plan,collision,options),/identity_or_finish/);
 const missing=structuredClone(value);missing.rows.shift();
 await assert.rejects(evaluateJapanGroupedCount(plan,missing,options),/rollup_incomplete/);
 await assert.rejects(evaluateJapanGroupedCount(plan,{...value,rows:rows},options),/rollup_missing/);
 const absent=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},state,{...binding,sourceFields:['ID']})!;
 assert.match(absent.sql,/from stats cross join \(select '' BODY_TYPE,'' VEHICLE_CATEGORY,'' FUEL\) native_defaults where /);
 assert.match(absent.sql,/hex\(concat\('',ifnull\(fuel,''\)\)\)/);
});

test('unproved schema, future index constraints, additional filters and epoch changes refuse before authority',async()=>{
 const state=snapshot(),plan=compiled(state);
 assert.equal(compileJapanDriveGroupedCount({drive:'awd'},state,{...binding,schemaContractSha256:'0'.repeat(64)}),undefined);
 const future=snapshot();future.calculationIndex.models['toyota:test']=[{year:2023,constraints:{mileageKm:50000},values:{},sources:{},trims:[]}];
 assert.equal(compiled(future),undefined);
 const unsupported=snapshot();unsupported.editorial.entries['ajes-stats-private-id']={id:'ajes-stats-private-id',sourceOfferId:'private-id',sourceId:'ajes_japan_feed',market:'japan',status:'visible',specifications:{year:2023}};
 let refused:GroupedCompilerRefusal|undefined;
 assert.equal(compileJapanDriveGroupedCount({table:'stats',drive:'awd'},unsupported,binding,value=>{refused=value;}),undefined);
 assert.deepEqual(refused,{code:'editorial_specifications',guard:4});
 assert.doesNotMatch(JSON.stringify(refused),/private-id|year|2023/);
 for(const extra of [{hideSanctioned:'1'},{budgetTo:'2000000'},{bodyType:'suv'},{hasPrice:'yes'},{powerTo:'160'}])
  await assert.rejects(evaluate(plan,[group(base)],state,{params:{...params,...extra}}),/unsupported_filter/);
 await assert.rejects(evaluate(plan,[group(base)],state,{localEpoch:'c'.repeat(64)}),/binding/);
 let calls=0;
 await assert.rejects(evaluate(plan,[group(base)],state,{assertCurrent:async()=>{if(++calls===2)throw Error('epoch_changed');}}),/epoch_changed/);
 assert.equal(calls,2);
});
