import test from 'node:test';
import assert from 'node:assert/strict';
import {japanObservedChassis,observedJapanChassisCodes} from '../apps/web/lib/catalog/japan-observed-chassis';

const at=Date.parse('2026-12-02T11:00:00.000Z');
const offer=(extra:any={})=>({id:'ajes-stats-fixture',market:'japan',sourceId:'ajes_japan_feed',make:'Honda',model:'Fit',
 firstSeenAt:new Date(at-60_000).toISOString(),updatedAt:new Date(at).toISOString(),operational:{chassisCode:'GS6'},...extra});

test('a shown Honda Fit code comes from its actual card field, without a directory or inferred model mapping',()=>{
 const row=japanObservedChassis(offer(),at)!;
 assert.deepEqual(row,{make:'Honda',model:'Fit',code:'GS6',observedAt:'2026-12-02T10:59:00.000Z'});
 assert.deepEqual(observedJapanChassisCodes([row],'HONDA','FIT',at),['GS6']);
 assert.equal(japanObservedChassis(offer({operational:{},chassisCode:undefined}),at),null);
 assert.equal(japanObservedChassis(offer({operational:{},chassisCode:'GK5'}),at)?.code,'GK5');
 assert.equal(japanObservedChassis(offer({chassisCode:'OTHER'}),at)?.code,'GS6');
});

test('viewed codes keep make/model boundaries and do not leak from an earlier selection or another market',()=>{
 const rows=[offer(),offer({model:'FIT SHUTTLE',operational:{chassisCode:'GP2'}}),
  offer({model:'FITNESS',operational:{chassisCode:'NO'}}),offer({make:'Toyota',model:'FIT',operational:{chassisCode:'OTHER'}})]
  .map(value=>japanObservedChassis(value,at)!);
 assert.deepEqual(observedJapanChassisCodes(rows,'Honda','FIT',at),['GP2','GS6']);
 assert.deepEqual(observedJapanChassisCodes(rows,'Honda','FIT SHUTTLE',at),['GP2']);
 assert.deepEqual(observedJapanChassisCodes(rows,'Honda','N BOX',at),[]);
 for(const [make,model] of [['','FIT'],['Honda','']])assert.deepEqual(observedJapanChassisCodes(rows,make,model,at),[]);
 for(const extra of [{market:'china'},{sourceId:'akebono_green'},{id:'manual-offer'},{sourceId:undefined}])assert.equal(japanObservedChassis(offer(extra),at),null);
});

test('original card observation controls the strict seven-day boundary, including after a later editorial update',()=>{
 const date=(age:number)=>new Date(at-age).toISOString();
 assert.equal(japanObservedChassis(offer({firstSeenAt:date(7*86400000-1)}),at)?.code,'GS6');
 for(const firstSeenAt of [date(7*86400000),date(-1),'invalid'])assert.equal(japanObservedChassis(offer({firstSeenAt}),at),null);
 const row=japanObservedChassis(offer(),at)!;
 assert.deepEqual(observedJapanChassisCodes([row],'Honda','Fit',at+7*86400000),[]);
});

test('unknown, unsafe or nontext chassis values never turn into selectable codes; repeated observations deduplicate',()=>{
 for(const code of ['',null,123,'   ',"GS6' OR 1=1",'<GS6>','x'.repeat(81)])
  assert.equal(japanObservedChassis(offer({operational:{chassisCode:code}}),at),null);
 const row=japanObservedChassis(offer({operational:{chassisCode:'  GS6  '}}),at)!;
 assert.equal(row.code,'GS6');assert.deepEqual(observedJapanChassisCodes([row,row],'Honda','Fit',at),['GS6']);
});

test('the same observation rule covers every synthetic make/model spelling without a FIT-specific branch',()=>{
 // Exhaustive across this spelling matrix, not a claim of live supplier coverage.
 const makes=['Honda','TOYOTA','Nissan','Mazda','BMW','Mercedes-Benz','Suzuki','Daihatsu','Subaru','Mitsubishi'];
 const models=['FIT','N BOX','C-HR','CX-5','MAZDA3','STEPWGN','STEP WAGON','A4L','3 SERIES','１２３','E-CLASS','MODEL (HYBRID)'];
 let checked=0;
 for(const make of makes)for(const model of models){
  const row=japanObservedChassis(offer({make,model,operational:{chassisCode:'FIXTURE-CODE'}}),at)!;
  for(const selection of [model,model.toLowerCase(),' '+model+' ']){
   assert.deepEqual(observedJapanChassisCodes([row],make.toLowerCase(),selection,at),['FIXTURE-CODE'],JSON.stringify({make,model,selection}));checked++;
  }
 }
 assert.equal(checked,360);
});
