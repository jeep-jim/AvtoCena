import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {createAjesGroupedCountReader} from '../apps/web/lib/catalog/ajes-grouped-count';
import {compileJapanDriveGroupedCount,JAPAN_GROUP_SCHEMA_SHA256} from '../apps/web/lib/catalog/ajes-grouped-count-query';
import {ajesGroupedCountEnabled} from '../apps/web/lib/catalog/ajes-grouped-count-acceptance';
import {ajesGroupedCountSelection,isAjesGroupedCountSummary,AJES_GROUPED_COUNT_FRESH_MS} from '../apps/web/lib/catalog/ajes-grouped-count-proof';
import {AJES_CENSUS_REQUIRED_FIELDS} from '../apps/web/lib/catalog/ajes-query';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';
import {ajesCountForSelection,ajesCountText,exactAjesCount,latestAjesCountSummary} from '../apps/web/lib/catalog/ajes-count-display';
import {readJapanCountSummary,japanCountQueryKey,rememberJapanCountSummary} from '../apps/web/components/catalog/japan-count-request';

const start=Date.parse('2026-12-10T08:00:00Z');
const params={market:'japan',drive:'awd',city:'Новокузнецк'};
const fields=['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS,'BODY_TYPE','VEHICLE_CATEGORY','FUEL'];
const snapshot=()=>({calculationIndex:{version:1,digest:createHash('sha256').update('{}').digest('hex'),manifestDigest:'fixture',createdAt:'fixture',models:{}},
 editorial:{revision:'fixture',entries:{}}}) as any;
const aggregate=(total=83)=>[
 {membership:'K',weight:1000,admitted:total,canonical_ids:1000,distinct_ids:1000,valid_finishes:1000,key_bytes:1,sort_bytes:1024},
 {membership:null,weight:1000,admitted:total,canonical_ids:1000,distinct_ids:1000,valid_finishes:1000,key_bytes:1,sort_bytes:1024},
];
function fixture(){
 const state={enabled:true,accepted:true,epoch:'a'.repeat(64),snapshot:snapshot(),fields:[...fields],body:aggregate() as unknown,status:200,
  requests:[] as any[],schemaReads:[] as string[],reserves:[] as string[],writes:[] as string[],afterSource:null as null|(()=>void)};
 const assertEnabled=async()=>{if(!state.enabled)throw Error('source_disabled');};
 const client=createAjesClient({calculationIndex:()=>state.snapshot.calculationIndex,password:()=> 'private-fixture',assertEnabled,
  reserve:async(table,kind)=>{state.reserves.push(table+':'+kind);},endpoint:()=> 'https://supplier.invalid/api/',
  readQuery:async sql=>{
   assert.ok(sql.startsWith('select * from stats where '),'only previously requested first-page LIST metadata may read storage');
   state.schemaReads.push(sql);const pageSize=Number(/limit 0,(24|48)$/.exec(sql)?.[1]);assert.ok(pageSize);
   return {schemaVersion:2,items:[],page:1,pageSize,observedAt:new Date().toISOString(),sourceFields:state.fields};
  },
  readDetail:async()=>{assert.fail('grouped count must not read details');},
  saveQuery:async()=>{state.writes.push('query');},saveDetail:async()=>{state.writes.push('detail');},
  saveEvidence:async()=>{state.writes.push('evidence');},saveAggregateEvidence:async()=>{state.writes.push('aggregate');},
  fetcher:async(url,options)=>{
   state.requests.push({url:new URL(String(url)),options});state.afterSource?.();
   return state.body instanceof Uint8Array?new Response(state.body,{status:state.status})
    :new Response(typeof state.body==='string'?state.body:JSON.stringify(state.body),{status:state.status});
  },
 });
 const makeReader=()=>createAjesGroupedCountReader({client,enabled:()=>state.accepted,assertEnabled,rate:async()=>null});
 let reader=makeReader();
 const request=(extra:Record<string,unknown>={},clientIp='192.0.2.7')=>{
  const epoch=state.epoch;
  return reader({params:{...params,...extra},snapshot:state.snapshot,localEpoch:epoch,clientIp,
   assertCurrent:async()=>{if(state.epoch!==epoch)throw Error('snapshot_changed');}});
 };
 return {state,client,request,restartSummaryCache:()=>{reader=makeReader();}};
}

test('broad AWD uses one opaque native COUNT POST and publishes only a validated numeric proof',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 const f=fixture(),summary=await f.request();assert.ok(summary);
 assert.equal(summary.total,83);assert.equal(summary.countProof.sourceTotal,1000);
 assert.equal(summary.countProof.knownWeight,1000);assert.equal(summary.countProof.unknownWeight,0);
 assert.equal(summary.countProof.knownAdmittedTotal,83);assert.equal(summary.countProof.unknownAdmittedTotal,0);
 assert.equal(isAjesGroupedCountSummary(summary),true);assert.equal(exactAjesCount(summary),83);
 assert.equal(summary.countProof.requestedQueryHash,ajesRequestedCountQueryHash(params));
 assert.equal(f.state.schemaReads.length,2);assert.deepEqual(f.state.reserves,['stats:count']);assert.equal(f.state.requests.length,1);
 const call=f.state.requests[0];assert.equal(call.options.method,'POST');assert.equal(call.options.redirect,'error');assert.equal(call.options.cache,'no-store');
 assert.equal(call.url.searchParams.get('ip'),'192.0.2.7');assert.equal(call.url.searchParams.has('sql'),false);
 assert.match(new URLSearchParams(call.options.body).get('sql')!,/group by 1 with rollup limit 0,500$/);
 assert.deepEqual(f.state.writes,[]);
 assert.doesNotMatch(JSON.stringify(summary),/private-fixture|192\.0\.2\.7|membership|canonical_ids|select /i);
 assert.ok(Object.isFrozen(summary)&&Object.isFrozen(summary.countProof));
});

test('opaque mode rejects copied plans, caller SQL, oversized bodies and preserves native refusal cooldown',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 const f=fixture(),plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},snapshot(),{
  requestedQueryHash:'c'.repeat(64),localEpoch:'d'.repeat(64),sourceFields:fields,schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
 })!;
 await assert.rejects(f.client.readGroupedCount(JSON.parse(JSON.stringify(plan)),'192.0.2.7'),/ajes_invalid_query/);
 await assert.rejects(f.client.read({table:'stats',sql:plan.sql},'192.0.2.7'),/ajes_invalid_query/);
 assert.equal(f.state.requests.length,0);
 for(const body of ['x'.repeat(512*1024+1),gzipSync(Buffer.from('x'.repeat(512*1024+1)))]){
  const limited=fixture();limited.state.body=body;
  await assert.rejects(limited.request(),error=>['response_too_large','invalid_response'].includes((error as any).reason));
  assert.equal(limited.state.requests.length,1);assert.deepEqual(limited.state.writes,[]);
 }
 f.state.body='bot fixture';
 for(let i=0;i<2;i++)await assert.rejects(f.request(),{reason:'visitor_restricted'});
 assert.equal(f.state.requests.length,1);assert.deepEqual(f.state.reserves,['stats:count']);assert.deepEqual(f.state.writes,[]);
});

test('unaccepted, unsupported or unavailable-schema requests never start the grouped supplier operation',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 assert.equal(ajesGroupedCountEnabled(),false,'activation awaits the real fixed observation');
 const f=fixture();f.state.accepted=false;assert.equal(await f.request(),null);f.state.accepted=true;
 for(const extra of [{hideSanctioned:'1'},{powerTo:'160'},{bodyType:'sedan'},{budget:'2000000'},{make:'TOYOTA'},
  {yearFrom:'2020'},{fuel:'diesel'},{drive:'fwd'},{drive:['awd','fwd']},{stock:'green'},{market:'europe'}])
  assert.equal(await f.request(extra),null,JSON.stringify(extra));
 assert.equal(f.state.schemaReads.length,0);assert.equal(f.state.requests.length,0);
 f.state.fields=['ID'];await assert.rejects(f.request(),{reason:'group_count_schema_unavailable'});
 assert.equal(f.state.schemaReads.length,2);assert.equal(f.state.requests.length,0);assert.deepEqual(f.state.reserves,[]);
});

test('cache is keyed to selection and local epoch and expires thirty minutes from the original source observation',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 const f=fixture(),first=await f.request();assert.ok(first);
 assert.equal(await f.request(),first,'warm summary is reused without provider or metadata I/O');
 assert.equal(f.state.requests.length,1);assert.equal(f.state.schemaReads.length,2);
 t.mock.timers.setTime(start+29*60_000);f.restartSummaryCache();
 const recovered=await f.request();assert.ok(recovered);assert.equal(recovered.observedAt,first.observedAt);
 assert.equal(f.state.requests.length,1,'a new summary cache accepts the native fresh memory receipt');
 f.state.epoch='b'.repeat(64);f.state.snapshot={...f.state.snapshot,editorial:{revision:'updated',entries:{}}};
 const changed=await f.request();assert.ok(changed);assert.notEqual(changed.countProof.evidenceEpoch,first.countProof.evidenceEpoch);
 assert.equal(changed.observedAt,first.observedAt);assert.equal(f.state.requests.length,1,'same exact aggregate can be reevaluated under the new local epoch');
 const city=await f.request({city:'Томск'});assert.ok(city);assert.notEqual(city.countProof.requestedQueryHash,changed.countProof.requestedQueryHash);
 assert.equal(city.observedAt,first.observedAt);assert.equal(f.state.requests.length,1);
 t.mock.timers.setTime(start+AJES_GROUPED_COUNT_FRESH_MS);f.state.body=aggregate(84);
 const fresh=await f.request();assert.ok(fresh);assert.equal(fresh.total,84);assert.equal(f.state.requests.length,2);
 assert.equal(fresh.observedAt,new Date(start+AJES_GROUPED_COUNT_FRESH_MS).toISOString());
});

test('owner switch, visitor identity, evidence races and invalid coverage cannot return a cached exact count',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 const f=fixture();await f.request();f.state.enabled=false;await assert.rejects(f.request(),/source_disabled/);
 f.state.enabled=true;await assert.rejects(f.request({},''),{reason:'client_ip_missing'});assert.equal(f.state.requests.length,1);
 const racing=fixture();racing.state.afterSource=()=>{racing.state.epoch='e'.repeat(64);};
 await assert.rejects(racing.request(),/snapshot_changed/);assert.equal(racing.state.requests.length,1);
 const invalid=fixture();invalid.state.body=aggregate().slice(0,1);
 await assert.rejects(invalid.request(),/rollup_missing/);await assert.rejects(invalid.request(),/rollup_missing/);
 assert.equal(invalid.state.requests.length,1,'an invalid saved response is never upgraded into a public count or retried through scalar COUNT');
});

test('failed refresh preserves the source date and stale display semantics without renewing an exact total',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 const f=fixture(),first=await f.request();assert.ok(first);
 t.mock.timers.setTime(start+AJES_GROUPED_COUNT_FRESH_MS+1);f.state.body='bot fixture';
 for(let i=0;i<2;i++)await assert.rejects(f.request(),{reason:'visitor_restricted'});
 assert.equal(f.state.requests.length,2);
 const retained=latestAjesCountSummary(first,null);assert.equal(retained?.observedAt,first.observedAt);assert.equal(retained?.stale,true);
 assert.equal(ajesCountText(retained),'83');assert.equal(exactAjesCount(retained),undefined);
});

test('UI proof validates cohort totals and binds the full selection, including hideSanctioned and city',async t=>{
 t.mock.timers.enable({apis:['Date'],now:start});
 const f=fixture(),summary=await f.request();assert.ok(summary);
 assert.deepEqual(ajesGroupedCountSelection({...params,page:'2',sort:'price_asc'}),ajesRequestedCountQuery(params));
 assert.equal(ajesCountForSelection(summary,{...params,page:'2',sort:'price_asc'}),summary);
 for(const extra of [{hideSanctioned:'1'},{drive:'fwd'},{city:'Томск'},{market:'europe'},{powerTo:'160'}])
  assert.equal(ajesCountForSelection(summary,{...params,...extra}),null);
 assert.equal(ajesCountForSelection(summary,'not-json'),null);
 for(const patch of [{complete:false},{sourceDistinctTotal:999},{groupedTotal:999},{knownWeight:999},{unknownWeight:1},
  {knownAdmittedTotal:82},{unknownAdmittedTotal:1},{admittedTotal:84},{groupCount:500},{identityMode:'inferred-primary-key'},
  {sourceObservedAt:new Date(start+1000).toISOString()},{selectionKey:JSON.stringify({...params,hideSanctioned:'1'})}]){
  const changed={...summary,countProof:{...summary.countProof,...patch}};
  assert.equal(isAjesGroupedCountSummary(changed),false,JSON.stringify(patch));assert.equal(exactAjesCount(changed as any),undefined);
 }
 const key=japanCountQueryKey({...params,city:'Кемерово'}),bound={...summary,countProof:{...summary.countProof,
  selectionKey:key,requestedQueryHash:ajesRequestedCountQueryHash({...params,city:'Кемерово'})}};
 let requests=0;t.mock.method(globalThis,'fetch',async()=>{requests++;return Response.json({ok:true,countSummary:bound});});
 const received=await readJapanCountSummary({...params,city:'Кемерово'});
 assert.equal(received.total,83);assert.equal(requests,1);
 assert.equal(rememberJapanCountSummary(japanCountQueryKey({...params,hideSanctioned:'1'}),summary),null);
});
