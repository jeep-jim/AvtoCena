import test from 'node:test';
import assert from 'node:assert/strict';
import {compileJapanDriveCount,createJapanDriveCountSummary,isJapanDriveCountQuery} from '../apps/web/lib/catalog/japan-drive-count';
import {createAjesClient,AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {readAjesScalarCount,unavailableAjesCountResult} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {exactAjesCount,isAjesAdmittedScalarSummary,ajesVisibleCount} from '../apps/web/lib/catalog/ajes-count-display';
import {ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import type {AjesAdmissionSnapshot} from '../apps/web/lib/catalog/ajes-admission';
const snapshot=():AjesAdmissionSnapshot=>({calculationIndex:{version:1,digest:'f'.repeat(64),manifestDigest:'fixture',createdAt:'fixture',models:{}},editorial:{revision:'fixture',entries:{}}});
const binding={requestedQueryHash:'a'.repeat(64),localEpoch:'b'.repeat(64)};
const compiled=(input={},state=snapshot())=>compileJapanDriveCount({table:'stats',drive:'awd',...input},state,binding)!;
const ip='192.0.2.7';
function fixture(body:unknown,status=200){
 const attempts:Array<{url:URL;init?:RequestInit}>=[],reservations:string[]=[],saved:Array<{sql:string;value:any}>=[];
 const client=createAjesClient({password:()=> 'fixture-secret',assertEnabled:async()=>{},reserve:async(table,kind)=>{reservations.push(table+':'+kind);},
  endpoint:()=> 'https://supplier.invalid/api/',fetcher:async(input,init)=>{attempts.push({url:new URL(String(input)),init});return new Response(JSON.stringify(body),{status});},
  saveQuery:async(sql,value)=>{saved.push({sql,value});}});
 return {client,attempts,reservations,saved};
}
test('guarded drive COUNT preserves the ordinary candidate WHERE and has one table and one statement',()=>{
 const q=compiled(),ordinary=ajesQuery({table:'stats',aggregate:'count',drive:'awd'});
 assert.equal(q.sql.slice(q.sql.lastIndexOf(' from stats where ')),ordinary.sql.slice(ordinary.sql.indexOf(' from stats where ')));
 assert.equal((q.sql.match(/\bselect\b/gi)||[]).length,1);assert.equal((q.sql.match(/\bfrom stats\b/gi)||[]).length,1);
 const structure=q.sql.replace(/'(?:\\.|''|[^'])*'/g,"''");
 assert.doesNotMatch(structure,/\b(?:join|json_extract|json_unquote|from_base64|uncompress|regexp_replace)\b|;/i);
 assert.match(q.sql,/else null end from stats where /);assert.match(q.sql,/count\(distinct case/);
 assert.equal(isJapanDriveCountQuery(JSON.parse(JSON.stringify(q))),false);
 assert.equal(ajesQuery({drive:'awd'}).sql,ajesQuery({}).sql,'LIST still uses its ordinary source selection');
});
test('native scalar POST returns positive and known zero proofs without changing ordinary GET counts',async()=>{
 for(const total of [73,0]){
  const q=compiled(),f=fixture([{TAG0:total}]);
  const raw=await f.client.readDriveCount(q,ip),summary=createJapanDriveCountSummary(q,raw);
  assert.equal(exactAjesCount(summary),total);assert.equal(isAjesAdmittedScalarSummary(summary),true);
  assert.equal(summary.countProof.requestedQueryHash,binding.requestedQueryHash);assert.equal(summary.countProof.localEpoch,binding.localEpoch);
  const [{url,init}]=f.attempts;assert.equal(init?.method,'POST');assert.equal(url.searchParams.has('sql'),false);
  assert.equal(url.searchParams.get('ip'),ip);assert.equal(url.searchParams.get('code'),'fixture-secret');
  assert.equal(new URLSearchParams(String(init?.body)).get('sql'),q.sql);assert.equal(init?.redirect,'error');assert.equal(init?.cache,'no-store');
  assert.deepEqual(f.reservations,['stats:count']);
  assert.equal(ajesVisibleCount(summary,0).total,total);
  if(total===0)assert.equal(ajesVisibleCount(summary,24).total,undefined,'known zero cannot erase already visible cards');
  await f.client.read({table:'stats',aggregate:'count'},ip);
  assert.equal(f.attempts.length,2);assert.equal(f.attempts[1].init?.method,undefined);assert.match(f.attempts[1].url.searchParams.get('sql')!,/^select count\(\*\) from stats/);
 }
});
test('NULL, malformed scalars and conflicting cells preserve unknown and native cooldown, without GET retry',async()=>{
 for(const body of [[{TAG0:null}],[{TAG0:'1x'}],[{TAG0:1,TAG1:2}],[],{error:'fixture error'}]){
  const q=compiled(),f=fixture(body);
  const run=()=>readAjesScalarCount(()=>f.client.readDriveCount(q,ip),{queryHash:q.driveCount.queryHash,table:'stats'});
  for(let i=0;i<2;i++){
   let failure:unknown;try{await run();}catch(error){failure=error;}
   assert(failure instanceof AjesUnavailable);assert.equal(failure.reason,'invalid_response');
   const result=unavailableAjesCountResult(failure);assert.equal(result?.total,null);assert.equal(result?.countSummary,null);
  }
  assert.equal(f.attempts.length,1);assert.equal(f.reservations.length,1);assert.equal(f.saved.length,0);
 }
});
test('opaque scalar accepts one numeric expression cell while NULL and numeric error labels remain unavailable',async()=>{
 const q=compiled(),label='case when count(*)>=0 then count(*) else null end';
 for(const total of [73,'0']){
  const f=fixture([{[label]:total}]);
  assert.equal(createJapanDriveCountSummary(q,await f.client.readDriveCount(q,ip)).total,Number(total));
  const ordinary=fixture([{[label]:total}]);
  await assert.rejects(ordinary.client.read({table:'stats',aggregate:'count'},ip),{reason:'invalid_response'});
 }
 for(const row of [{[label]:null},...['error','ERROR','message','status','code','error_code','status-code'].map(key=>({[key]:73}))]){
  const f=fixture([row]);
  let failure:unknown;
  try{await readAjesScalarCount(()=>f.client.readDriveCount(q,ip),{queryHash:q.driveCount.queryHash,table:'stats'});}catch(error){failure=error;}
  assert.equal(unavailableAjesCountResult(failure)?.total,null);
  assert.equal(f.attempts.length,1);assert.equal(f.reservations.length,1);assert.equal(f.saved.length,0);
 }
});
test('visitor/HTTP refusal and opaque program rejection do not create a new transport attempt',async()=>{
 const q=compiled(),f=fixture({error:'fixture'},503);
 await assert.rejects(readAjesScalarCount(()=>f.client.readDriveCount(q,ip),{queryHash:q.driveCount.queryHash,table:'stats'}),{reason:'http_503'});
 assert.equal(f.attempts.length,1);assert.equal(f.reservations.length,1);
 assert.throws(()=>f.client.readDriveCount(JSON.parse(JSON.stringify(q)),ip),/ajes_invalid_query/);
 assert.equal(f.attempts.length,1);
});
test('native source reuse preserves its date; a different editorial predicate has a different SQL cache key',async()=>{
 const q=compiled(),f=fixture([{TAG0:'73'}]);
 const first=await f.client.readDriveCount(q,ip),second=await f.client.readDriveCount(compiled(),ip);
 assert.equal(first.observedAt,second.observedAt);assert.equal(f.attempts.length,1);
 const newer=snapshot();newer.editorial.revision='next';newer.editorial.entries['ajes-stats-X']={id:'ajes-stats-X',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'X',status:'hidden'} as any;
 const changed=compiled({},newer);assert.notEqual(q.sql,changed.sql);assert.notEqual(q.driveCount.queryHash,changed.driveCount.queryHash);
 await f.client.readDriveCount(changed,ip);assert.equal(f.attempts.length,2);
 const summary=createJapanDriveCountSummary(q,first);
 assert.equal(isAjesAdmittedScalarSummary({...summary,countProof:{...summary.countProof,admittedTotal:72}}),false);
 assert.throws(()=>createJapanDriveCountSummary(changed,first),/ajes_invalid_response/);
});
test('unsupported local filters and missing index retain the existing path, while observed optional fields are included',()=>{
 for(const query of [{drive:'fwd'},{drive:'awd|fwd'},{fuel:'diesel'},{color:'WHITE'},{transmission:'manual'},{engineFrom:1000},{powerFrom:100},{pickup:true}])assert.equal(compiled(query),undefined);
 assert.equal(compileJapanDriveCount({drive:'awd'},{...snapshot(),calculationIndex:null},binding),undefined);
 const normal=compiled(),columns=compileJapanDriveCount({drive:'awd'},snapshot(),{...binding,sourceFields:['BODY_TYPE','VEHICLE_CATEGORY']})!;
 assert.notEqual(normal.sql,columns.sql);assert.doesNotMatch(normal.sql,/\bBODY_TYPE\b|\bVEHICLE_CATEGORY\b/);assert.match(columns.sql,/\bBODY_TYPE\b/);assert.match(columns.sql,/\bVEHICLE_CATEGORY\b/);
 const invalid=snapshot();invalid.editorial.entries['ajes-stats-X']={id:'ajes-stats-X',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'X',status:'visible',specifications:{bodyType:'bus'}} as any;
 assert.equal(compiled({},invalid),undefined);
});
