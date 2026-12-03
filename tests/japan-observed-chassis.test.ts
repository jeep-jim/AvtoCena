import test from 'node:test';
import assert from 'node:assert/strict';
import {japanObservedChassis,observedJapanChassisCodes} from '../apps/web/lib/catalog/japan-observed-chassis';
import {publicOffer} from '../apps/web/lib/catalog/storage';

const at=Date.parse('2026-12-02T11:00:00.000Z');
const offer=(extra:any={})=>({id:'ajes-stats-fixture',market:'japan',sourceId:'ajes_japan_feed',make:'Honda',model:'Fit',
 firstSeenAt:new Date(at-60_000).toISOString(),updatedAt:new Date(at).toISOString(),operational:{chassisCode:'GS6'},...extra});
const publicDto=(input:any)=>JSON.parse(JSON.stringify(publicOffer(input)));
const currentOffer=(now:number,extra:any={})=>offer({images:[],firstSeenAt:new Date(now-60_000).toISOString(),updatedAt:new Date(now).toISOString(),...extra});

test('actual JSON publicOffer DTO preserves observed chassis without publishing private source fields',()=>{
 const now=Date.now(),input=currentOffer(now,{vin:'private-vin',frameNumber:'private-frame',operational:{chassisCode:'GS6',sourceUrl:'https://private.invalid/fixture',raw:{private:true}}});
 const before=JSON.stringify(input),dto=publicDto(input);
 for(const field of ['sourceId','operational','vin','frameNumber'])assert.equal(Object.hasOwn(dto,field),false,field);
 assert.equal(dto.chassisCode,'GS6');
 assert.deepEqual(japanObservedChassis(dto,now),{make:'Honda',model:'Fit',code:'GS6',observedAt:input.firstSeenAt});
 assert.deepEqual(Object.keys(dto.japanChassisEvidence).sort(),['code','make','model','observedAt','offerId','version']);
 assert.doesNotMatch(JSON.stringify(dto.japanChassisEvidence),/private|sourceId|ajes_japan_feed|sourceUrl|raw/);
 assert.equal(JSON.stringify(input),before);
 // These explicit synthetic codes test projection/scoping, not supplier coverage.
 for(const [make,model,code] of [['BMW','MINI','FIXTURE-MINI'],['Honda','N BOX','FIXTURE-NBOX']]){
  const projected=publicDto(currentOffer(now,{make,model,operational:{chassisCode:code}}));
  for(const field of ['sourceId','operational','vin','frameNumber'])assert.equal(Object.hasOwn(projected,field),false,field);
  const row=japanObservedChassis(projected,now)!;
  assert.deepEqual(row,{make,model,code,observedAt:projected.firstSeenAt});
  assert.deepEqual(observedJapanChassisCodes([row],make,model,now),[code]);
  assert.deepEqual(observedJapanChassisCodes([row],'Toyota',model,now),[]);
  assert.deepEqual(observedJapanChassisCodes([row],make,'OTHER MODEL',now),[]);
 }
});

test('public chassis proof is rebuilt from source provenance and cannot be inherited by another source',()=>{
 const now=Date.now(),input=currentOffer(now),proof=publicDto(input).japanChassisEvidence;
 for(const patch of [{sourceId:'akebono_green'},{sourceId:undefined},{sourceId:null},{market:'china'},{id:'manual-offer'},
  {operational:{},chassisCode:undefined},{firstSeenAt:new Date(now-7*86400000).toISOString()}]){
  const dto=publicDto({...input,japanChassisEvidence:proof,...patch});
  assert.equal(dto.japanChassisEvidence,undefined,JSON.stringify(patch));
  assert.equal(japanObservedChassis(dto,now),null,JSON.stringify(patch));
 }
 const dto=publicDto(input);
 assert.equal(japanObservedChassis({...dto,japanChassisEvidence:undefined},now),null);
 assert.equal(japanObservedChassis({...dto,sourceId:'akebono_green'},now),null);
 // The proof must not expose an operational code omitted by publicOffer.
 const privateCode=publicDto({...input,operational:{chassisCode:'GS6/GT'}});
 assert.equal(privateCode.chassisCode,undefined);assert.equal(privateCode.japanChassisEvidence,undefined);
});

test('public observation evidence stays bound to the exact card fields across serialization and edits',()=>{
 const now=Date.now(),dto=publicDto(currentOffer(now));
 for(const patch of [{id:'ajes-stats-another'},{make:'Toyota'},{model:'N BOX'},{chassisCode:'GK5'},
  {firstSeenAt:new Date(now-1000).toISOString()}])assert.equal(japanObservedChassis({...dto,...patch},now),null,JSON.stringify(patch));
 for(const patch of [{version:2},{offerId:'ajes-stats-another'},{make:'Toyota'},{model:'N BOX'},{code:'GK5'},{observedAt:new Date(now).toISOString()}])
  assert.equal(japanObservedChassis({...dto,japanChassisEvidence:{...dto.japanChassisEvidence,...patch}},now),null,JSON.stringify(patch));
 const date=Date.parse(dto.firstSeenAt);
 assert.equal(japanObservedChassis(dto,date+7*86400000-1)?.code,'GS6');
 assert.equal(japanObservedChassis(dto,date+7*86400000),null);
 assert.equal(japanObservedChassis(dto,date-1),null);
 assert.equal(japanObservedChassis({...dto,updatedAt:new Date(date+7*86400000).toISOString()},date+7*86400000),null);
});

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
