import test from 'node:test';
import assert from 'node:assert/strict';
import {findSavedAjesSearch} from '../apps/web/lib/catalog/ajes-saved-search';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {ajesQuery,ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';
import {compileModelFacts,checksum,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';
const now=Date.now();
function snapshot(id:string,patch:Record<string,unknown>={}){
 return {observedAt:new Date(now).toISOString(),items:[{id,table:'stats',make:'HONDA',model:'CR-V',year:2013,status:'Sold',finalPriceJpy:500000,auctionDate:'2026-10-24',chassisCode:'DBA-RE4',sourceDrive:'',trim:'',...patch}]};
}
test('saved Japan drive search uses local chassis proof before page slicing with no supplier drive',()=>{
 const snapshots={first:snapshot('01',{chassisCode:'RE3'}),unknown:snapshot('02',{chassisCode:'UNKNOWN'}),match:snapshot('03'),next:snapshot('04')};
 const result=findSavedAjesSearch({make:'Honda',drive:'awd',pageSize:1},snapshots,now)!;
 assert.deepEqual(result.items.map(l=>l.id),['03']);
 assert.equal(result.partial,true);assert.equal(result.stale,true);assert.equal('total' in result,false);
 assert.equal(findSavedAjesSearch({make:'Porsche',drive:'awd'},snapshots,now),null);
 assert.equal(findSavedAjesSearch({drive:'awd',page:2},snapshots,now),null);
 assert.equal(findSavedAjesSearch({drive:'awd',fuel:'diesel'},snapshots,now),null);
 assert.equal(findSavedAjesSearch({drive:'awd'},{expired:{...snapshot('old'),observedAt:new Date(now-8*86400000).toISOString()}},now),null);
});
test('shared or conflicting chassis stay unknown; source and explicit grade retain their precedence',()=>{
 const snapshots={shared:snapshot('01',{make:'SUZUKI',model:'ALTO',chassisCode:'HA36S'}),two:snapshot('02',{trim:'2WD'}),conflict:snapshot('03',{trim:'AWD FWD'}),source:snapshot('04',{sourceDrive:'FF'}),explicit:snapshot('05',{chassisCode:'UNKNOWN',trim:'L 4WD'}),known:snapshot('06')};
 assert.deepEqual(findSavedAjesSearch({drive:'awd'},snapshots,now)!.items.map(l=>l.id),['05','06']);
 assert.deepEqual(findSavedAjesSearch({drive:'fwd'},snapshots,now)!.items.map(l=>l.id),['04']);
});
test('saved model family selection and verified annual index use the same drivetrain resolution',()=>{
 const models={x:compileModelFacts({id:'m',make:'Suzuki',model:'Alto Lapin',revision:'r',variants:[{id:'v',trim:'L',year:2023,status:'review',chassisCode:'HA37S',drive:'fwd',
  researchEvidence:{checkedIdentity:{make:'Suzuki',model:'Alto Lapin',year:2023,trim:'L'},fields:['drive'],values:{drive:'fwd'},source:{type:'manufacturer',url:'https://example.invalid/japan-fixture',markets:['japan']}},
 }]})};
 const index:CalculationIndex={version:1,digest:checksum(models),manifestDigest:'m',createdAt:'now',models};
 const snapshots={one:snapshot('01',{make:'SUZUKI',model:'ALTO LAPIN',year:2023,chassisCode:'HA37S'}),other:snapshot('02',{make:'SUZUKI',model:'ALTOX',year:2023,chassisCode:'HA37S'})};
 const q={make:'Suzuki',model:'Alto',modelFamilies:'Alto',drive:'fwd'};
 assert.deepEqual(findSavedAjesSearch(q,snapshots,now,index)!.items.map(l=>l.id),['01']);
 assert.equal(findSavedAjesSearch(q,snapshots,now),null);
 const foreign=structuredClone(index);foreign.models.x[0].sources.drive!.markets=['china'];
 assert.deepEqual(findSavedAjesSearch(q,snapshots,now,foreign)!.items.map(l=>l.id),['01'],'reviewed exact chassis facts follow the model across markets');
});

test('saved explicit descriptions and source 2WD constraints use the same final decision before slicing',()=>{
 const snapshots={
  sourceTwo:snapshot('01',{sourceDrive:'2WD'}),
  mixed:snapshot('02',{sourceDrive:'FF,FULLTIME4WD'}),
  description:snapshot('03',{chassisCode:'UNKNOWN',info:'Полный привод'}),
  negative:snapshot('04',{chassisCode:'UNKNOWN',info:'NOT AWD'}),
  shared:snapshot('05',{make:'SUZUKI',model:'ALTO',chassisCode:'HA36S',info:'4WD車'}),
  source:snapshot('06',{sourceDrive:'FF',info:'AWD'}),
 };
 const result=findSavedAjesSearch({drive:'awd',pageSize:1},snapshots,now)!;
 assert.deepEqual(result.items.map(l=>l.id),['03']);
 assert.equal(result.partial,true);assert.equal(result.stale,true);assert.equal('total' in result,false);
 assert.deepEqual(findSavedAjesSearch({drive:'fwd'},snapshots,now)!.items.map(l=>l.id),['06']);
});
test('saved recovery retains every server-resolved Audi alias beyond twenty choices with the live model predicate',()=>{
 const exact=['A4',...Array.from({length:26},(_,index)=>`A4${String.fromCharCode(65+index)}`)];
 const models=[...exact,'A  4 AVANT','A  4 ALLROAD','A40','A4Z2','OTHER A4'];
 const snapshots=Object.fromEntries(models.map((model,index)=>[String(index),snapshot(String(index).padStart(2,'0'),{make:'AUDI',model})]));
 const result=findSavedAjesSearch({make:'Audi',resolvedModels:{exact,families:['A  4']},pageSize:48},snapshots,now)!;
 assert.deepEqual(result.items.map(l=>l.model),models.slice(0,29));
 assert.equal(result.partial,true);assert.equal(result.stale,true);assert.equal('total' in result,false);
 assert.throws(()=>findSavedAjesSearch({make:'Audi',model:'A40',resolvedModels:{exact,families:[]}},snapshots,now),/ajes_invalid_query/);
});
test('client returns labelled saved drive matches after refusal without retries or clearing cooldown',async()=>{
 let requests=0;
 const snapshots={one:snapshot('01')};
 const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{},fetcher:async()=>{requests++;return new Response('ban2 fixture');},readSavedSearch:async q=>findSavedAjesSearch(q,snapshots,now)});
 const result=await client.read({make:'Honda',drive:'awd'},'127.0.0.1');
 assert.deepEqual(result.items.map((l:any)=>l.id),['01']);assert.equal(result.partial,true);assert.equal(result.stale,true);
 await assert.rejects(()=>client.read({make:'Porsche',drive:'awd'},'127.0.0.1'),/visitor_restricted/);
 assert.equal(requests,1);
});

test('ordinary and drive reads reuse the same fresh raw page in either order while owner checks remain authoritative',async()=>{
 const ordinary={table:'stats' as const,make:'Honda',page:1,pageSize:24},drive={...ordinary,drive:'awd'};
 assert.equal(ajesQuery(drive).sql,ajesQuery(ordinary).sql);
 const cacheSql=ajesSourceCacheSql(ajesQuery(ordinary).sql);
 for(const order of [[ordinary,drive],[drive,ordinary]]){
  const raw={schemaVersion:2,items:[snapshot('awd').items[0],snapshot('fwd',{chassisCode:'RE3',sourceDrive:'FF'}).items[0]],
   page:1,pageSize:24,received:2,rejected:0,observedAt:new Date().toISOString(),stale:false};
  let storageReads=0,sourceReads=0,reservations=0,ownerChecks=0,enabled=true;
  const denied=Error('fixture_owner_disabled');
  const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{ownerChecks++;if(!enabled)throw denied;},
   reserve:async()=>{reservations++;assert.fail('fresh raw cache cannot reserve supplier quota');},
   fetcher:async()=>{sourceReads++;throw Error('unexpected_fixture_source_read');},
   readQuery:async sql=>{storageReads++;assert.equal(sql,cacheSql);return raw;},
  });
  for(const [index,query] of order.entries()){
   const before=ownerChecks,result=await client.read(query,'203.0.113.'+(10+index));
   assert(ownerChecks>before,'cache reuse still checks the owner switch');
   assert.deepEqual(result.items,raw.items,'the shared raw cache does not store local drive-filtered membership');
   assert.equal(result.received,2);assert.equal(result.observedAt,raw.observedAt);assert.equal(result.stale,false);
  }
  assert.equal(storageReads,1);assert.equal(sourceReads,0);assert.equal(reservations,0);
  enabled=false;const before=ownerChecks;
  await assert.rejects(()=>client.read(drive,'203.0.113.12'),error=>error===denied);
  assert(ownerChecks>before);assert.equal(storageReads,1);assert.equal(sourceReads,0);assert.equal(reservations,0);
 }
});

test('sharing ordinary raw cache never renews stale observations or bypasses refusal cooldown and the retained age bound',async()=>{
 const ordinary={table:'stats' as const,make:'Honda',page:1,pageSize:24},drive={...ordinary,drive:'awd'};
 for(const age of [31*60000,8*86400000]){
  const raw={schemaVersion:2,items:[snapshot('awd').items[0],snapshot('fwd',{chassisCode:'RE3',sourceDrive:'FF'}).items[0]],
   page:1,pageSize:24,received:2,rejected:0,observedAt:new Date(Date.now()-age).toISOString(),stale:false};
  let requests=0;
  const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{},
   fetcher:async()=>{requests++;return new Response('ban2 fixture');},readQuery:async()=>raw,
  });
  for(const query of [drive,ordinary]){
   if(age<7*86400000){
    const result=await client.read(query,'203.0.113.20');
    assert.deepEqual(result.items,raw.items);assert.equal(result.stale,true);
    assert.equal(result.observedAt,raw.observedAt,'reuse cannot refresh the source observation date');
   }else await assert.rejects(()=>client.read(query,'203.0.113.20'),/visitor_restricted/);
  }
  assert.equal(requests,1,'the second drive/ordinary read keeps the existing refusal cooldown');
 }
});
