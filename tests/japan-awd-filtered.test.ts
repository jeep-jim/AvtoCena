import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-access-policy';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {collectAwdGroups,type JapanAwdPage} from '../apps/web/lib/catalog/japan-awd-engine';
import {createFilteredDriveObservation} from '../apps/web/lib/catalog/japan-awd-filtered';
import {countJapanAwdBins} from '../apps/web/lib/catalog/japan-awd-facets';
import {ajesCatalogQuery,ajesLot,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';

const at=Date.parse('2026-12-13T12:00:00Z'),now=()=>at;
const epoch='a'.repeat(64),ip='192.0.2.44';
const p={market:'japan',city:'Новокузнецк',drive:'awd',powerTo:'160',hideSanctioned:'1'};
const base={market:'japan',drive:'awd'};
const query=ajesCatalogQuery(p);
const record={MARKA_NAME:'TOYOTA',MODEL_NAME:'TEST',KUZOV:'ZZ1',YEAR:2020,GRADE:'G',PRIV:'AWD',ENG_V:1500,
 TIME:'P',KPP:'AT',PW:'153',COLOR:'WHITE',STATUS:'Sold',FINISH:200000,AUCTION_TYPE:2,MILEAGE:4444};
const entries=[
 {},{},{PW:'160'},{PW:'161'},{PW:'188',ENG_V:2100},{PW:'0'},{PW:'N/A'},{PW:null},{PW:' 123 '},
 {TIME:'H'},{TIME:'HE'},{TIME:'E'},{TIME:'D',ENG_V:1900},{TIME:'D',ENG_V:1901},
 {PRIV:'FF'},{PRIV:'FR'},{PRIV:'2WD',GRADE:'4WD'},{PRIV:'',GRADE:'4WD Sport'},
 {PRIV:'',GRADE:'Sport AWD package',PW:'144'},{PRIV:'',GRADE:'Sport AWD optional',PW:'144'},
 {PRIV:'',GRADE:'4WD ?'},{PRIV:'',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',KUZOV:'RE4'},
 {MARKA_NAME:'HONDA',MODEL_NAME:'STEPWGN',TIME:'P',PW:'222',KUZOV:'RP1'},
 {MARKA_NAME:'HONDA',MODEL_NAME:'STEPWGN',TIME:'H',PW:'222',KUZOV:'RP5'},
 {MODEL_NAME:'EVIDENCE',PW:'222'},{MODEL_NAME:'EVIDENCE',PW:'222',YEAR:2021},
 {MODEL_NAME:'HYBRID',KUZOV:'AA1',PW:'99',TIME:''},
 {MODEL_NAME:'MANUAL',PW:'50'},{MODEL_NAME:'HIDDEN'},{MODEL_NAME:'RECLASSIFIED',PRIV:'FF'},
].map((v,i)=>({...record,...v,ID:'AJ'+i}));
const snapshot:any={editorial:{revision:'fixture',entries:{}},calculationIndex:{digest:'c'.repeat(64),models:{}}};
for(const row of entries){
 if(!['MANUAL','HIDDEN','RECLASSIFIED'].includes(row.MODEL_NAME))continue;
 const id='ajes-stats-'+row.ID;
 snapshot.editorial.entries[id]={id,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:row.ID,
  status:row.MODEL_NAME==='HIDDEN'?'hidden':'visible',specifications:row.MODEL_NAME==='RECLASSIFIED'?{drive:'awd'}:{powerHp:205}};
}
for(const [key,chassis,values] of [['evidence','ZZ1',{powerHp:145}],['hybrid','AA1',{fuel:'petrol',powertrainKind:'combustion'}]] as const){
 snapshot.calculationIndex.models['toyota:'+key]=[{modelId:key,variantId:'v',revision:'1',year:2020,trims:['g'],
  constraints:{chassisCode:chassis},values,sources:Object.fromEntries(Object.keys(values).map(k=>[k,{kind:'manufacturer'}]))}];
}
function expected(params:Record<string,unknown>,rows:Record<string,unknown>[]=entries){
 const f=ajesResultFilter(params),q=ajesCatalogQuery(params);
 const cars=rows.filter(row=>(!q.make||row.MARKA_NAME===q.make)&&(!q.yearFrom||Number(row.YEAR)>=q.yearFrom)).map(row=>{
  const lot=ajesLot(row,'stats',false);if(!lot)return null;
  const rate:any={currency:'JPY',sourcePrice:lot.finalPriceJpy,sourcePriceRub:120000,cbrRate:0.6,nominal:1,
   effectiveRate:0.6,rateSource:'cbr',rateDate:'2026-12-12'};
  const offer=applyAjesLotAdmission(lot,rate,new Date(at).toISOString(),snapshot);
  if(!offer||!f.matchesSanctions(offer))return null;
  const candidate=f.powerFilter?safePublicPricing(offer):offer;
  return f.matches(candidate)?candidate:null;
 }).filter(Boolean);
 return cars.length;
}
function fixture(input:Record<string,unknown>[]=entries,options:{mysqlHex?:boolean;scalarStrings?:boolean}={}){
 const db=new DatabaseSync(':memory:');
 // Explicit MySQL scalar examples keep the fixture independent of the
 // production conversion instead of repeating the validator's algorithm.
 const numericHex=new Map([[0,'0'],[1,'1'],[49,'31'],[65,'41'],[68,'44'],[80,'50'],[153,'99'],
  [160,'A0'],[161,'A1'],[255,'FF'],[4095,'FFF'],[-1,'FFFFFFFFFFFFFFFF']]);
 db.function('hex',s=>{
  if(s===null)return null;
  if(options.mysqlHex&&typeof s==='number'){
   assert.ok(numericHex.has(s),'missing native HEX fixture for '+s);return numericHex.get(s)!;
  }
  return Buffer.from(String(s)).toString('hex').toUpperCase();
 });
 db.function('concat',{varargs:true},(...parts)=>parts.includes(null)?null:parts.join(''));
 const names=Object.keys(input[0]);
 db.exec('create table stats ('+names.join(',')+')');
 const insert=db.prepare('insert into stats values ('+names.map(()=>'?').join(',')+')');
 for(const row of input)insert.run(...names.map(k=>row[k] as string|number|null));
 let reads=0;
 const read=async (part:JapanAwdPage)=>{
  reads++;
  assert.match(part.sql,/^select count\(\*\)/);
  assert.doesNotMatch(part.sql,/select \*|Новокузнецк|images|serial|auction_date/i);
  const rows=db.prepare(part.sql).all().map(row=>Object.fromEntries(Object.entries(row).map(([key,v],i)=>[
   'TAG'+i,options.scalarStrings&&/^(pw|time)$/i.test(key)&&typeof v==='number'?String(v):v])));
  return {driveGroups:rows,observedAt:new Date(at).toISOString(),stale:false,sourceReceipt:{
   outcome:'fresh',stage:'supplier',supplierAttempted:true,queryHash:part.proof.queryHash,table:'stats',
   kind:'count',page:part.page,pageSize:500,observedAt:new Date(at).toISOString()}};
 };
 return {read,reads:()=>reads,close:()=>db.close()};
}
test('the actual dictionary SQL and signed corrections match card admission, power uncertainty and sanctions together',async t=>{
 const f=fixture();t.after(f.close);
 const result=await collectAwdGroups({query:{table:'stats',drive:'awd'},filters:base,snapshot,read:f.read,assertCurrent:async()=>{},now});
 assert.ok(result?.bins);assert.equal(result.sourceTotal,entries.length);
 assert.equal(result.total,expected(base));assert.ok(result.pages<=96);
 for(const extra of [{},{powerFrom:130},{powerFrom:125,powerTo:160},{powerTo:160},{powerTo:100},{powerFrom:200}]){
  for(const hideSanctioned of [0,1]){
   const test={...base,...extra,hideSanctioned};
   assert.equal(countJapanAwdBins(result.bins,test).total,expected(test),JSON.stringify(test));
  }
 }
 assert.doesNotMatch(JSON.stringify(result.bins),/TOYOTA|grade|KUZOV|AJ\d|VIN|sourceOfferId/);
});
test('native integer HEX and varchar HEX retain exact power/fuel groups and match the actual card filters',async t=>{
 // SQLite's builtin HEX always treats numbers as strings. Exercise MySQL's
 // actual numeric branch as well, including odd-length HEX(0) and HEX(4095).
 // Integer 49 / varchar "1" and integer 80 / varchar "P" deliberately have
 // the same HEX but distinct raw values and must remain separate SQL groups.
 const rows:Record<string,unknown>[]=[
  ...[0,1,49,65,153,160,161,255,4095,-1,'0','1','A','153',' 153 ','0153','N/A','',null].map(PW=>({PW})),
  ...[0,80,68,'0','P','D','',null].map(TIME=>({TIME,PW:153,ENG_V:1901})),
  // The same collision must remain distinct in spelling/text corrections.
  {PW:49,PRIV:'',GRADE:'AWD &amp; Sport'},
  {PW:'1',PRIV:'',GRADE:'AWD &amp; Sport'},
 ].map((row,i)=>({...record,...row,ID:'NATIVE'+i}));
 for(const scalarStrings of [false,true]){
  const f=fixture(rows,{mysqlHex:true,scalarStrings});t.after(f.close);
  const result=await collectAwdGroups({query:{table:'stats',drive:'awd'},filters:base,snapshot,
   read:async part=>{
    assert.doesNotMatch(part.sql,/hex\(concat\([^)]*\b(?:pw|time)\b|(?:cast|convert)\(\s*(?:pw|time)\b/i);
    if(part.sql.includes(', pw'))assert.match(part.sql,/, hex\(pw\), pw/);
    if(part.sql.includes(', time'))assert.match(part.sql,/, hex\(time\), time/);
    return f.read(part);
   },assertCurrent:async()=>{},now});
  assert.ok(result?.bins);assert.equal(result.sourceTotal,rows.length);
  assert.equal(result.total,expected(base,rows));
  for(const extra of [{},{powerTo:1},{powerTo:49},{powerTo:100},{powerTo:160},{powerFrom:160},{powerFrom:200}]){
   for(const hideSanctioned of [0,1]){
    const params={...base,...extra,hideSanctioned};
    assert.equal(countJapanAwdBins(result.bins,params).total,expected(params,rows),JSON.stringify({scalarStrings,params}));
   }
  }
 }
});
test('numeric HEX acceptance rejects mismatched, padded and malformed paired source values',async t=>{
 const rows=[{...record,ID:'NATIVE',PW:153}];
 const f=fixture(rows,{mysqlHex:true});t.after(f.close);
 for(const [field,key,value] of [
  ['PW','0',153],['PW','99',154],['PW','AA','153'],['PW','313534',153],
  ['PW','099',153],['PW','00',0],['PW','99',' 153 '],['PW','99','0153'],
  ['PW','0',''],['PW','',null],['PW',null,153],['PW','99',true],
  ['PW','99',Number.MAX_SAFE_INTEGER+1],['PW','99',153.5],['PW','99','1e2'],
  ['TIME','50',81],['TIME','0',''],['TIME','4G',80],
 ] as const){
  let lane='';
  await assert.rejects(collectAwdGroups({query:{table:'stats',drive:'awd'},filters:base,snapshot,now,
   assertCurrent:async()=>{},onPart:part=>lane=part.key,read:async part=>{
    const response=await f.read(part);
    if(lane==='facets'){
     const columns=part.sql.slice(0,part.sql.indexOf(' from stats')).split(', ');
     const index=columns.indexOf('hex('+field.toLowerCase()+')');
     assert.ok(index>0);
     response.driveGroups[0]['TAG'+index]=key;
     response.driveGroups[0]['TAG'+(index+1)]=value;
    }
    return response;
   }}),/ajes_drive_dictionary_(binary_key|null_|type_|identity_)/,JSON.stringify([field,key,value]));
 }
});
test('transport number/string changes cannot disguise duplicate numeric groups',async t=>{
 const f=fixture([{...record,ID:'NATIVE',PW:153}],{mysqlHex:true});t.after(f.close);
 let lane='';
 await assert.rejects(collectAwdGroups({query:{table:'stats',drive:'awd'},filters:base,snapshot,now,
  assertCurrent:async()=>{},onPart:part=>lane=part.key,read:async part=>{
   const response=await f.read(part);
   if(lane==='facets'){
    const columns=part.sql.slice(0,part.sql.indexOf(' from stats')).split(', ');
    const index=columns.indexOf('pw');assert.ok(index>0);
    response.driveGroups.push({...response.driveGroups[0],['TAG'+index]:'153'});
   }
   return response;
  }}),/ajes_drive_dictionary_duplicate/);
});
test('other drives and no drive over a resolved selection reproduce the same local matcher',async t=>{
 const f=fixture();t.after(f.close);
 for(const drive of ['fwd','rwd','awd|fwd','']){
  const params={...p,drive,make:'TOYOTA'};
  const q=ajesCatalogQuery(params);delete q.powerTo;
  const result=await collectAwdGroups({query:q,filters:params,snapshot,read:f.read,assertCurrent:async()=>{},now});
  assert.ok(result?.bins);assert.equal(countJapanAwdBins(result.bins,params).total,expected(params));
 }
});
test('incomplete, duplicate or stale weights cannot become a published filtered proof',async t=>{
 const f=fixture();t.after(f.close);
 for(const mode of ['empty','duplicate','mismatch','stale']){
  let lane='';
  await assert.rejects(collectAwdGroups({query:{table:'stats',drive:'awd'},filters:base,snapshot,now,assertCurrent:async()=>{},
   onPart:part=>lane=part.key,read:async part=>{
    const result=await f.read(part);
    if(lane==='facets'){
     if(mode==='empty')result.driveGroups=[];
     if(mode==='duplicate')result.driveGroups.push(result.driveGroups[0]);
     if(mode==='mismatch')result.driveGroups[0].TAG0=999;
     if(mode==='stale')result.stale=true;
    }
    return result;
   }}));
 }
});
test('a single fresh weighted source supports every threshold, sanctions and a city-only change with separate public bindings',async t=>{
 const f=fixture();t.after(f.close);
 let clock=at,calls=0,scalar:number|undefined;
 const cache=createFilteredDriveObservation<typeof snapshot>({now:()=>clock,source:()=>scalar,async observe(e,s,visitor,q,filters){
  calls++;assert.equal(visitor,ip);assert.equal(e,epoch);assert.equal(q.powerTo,undefined);
  assert.deepEqual(filters,base);
  const result=await collectAwdGroups({query:q,filters,snapshot:s,read:f.read,assertCurrent:async()=>{},now});
  return result&&{...result,sourceObservedAt:new Date(clock).toISOString(),sourceCompletedAt:new Date(clock).toISOString()};
 }});
 assert.equal(cache.get(p,epoch),null);assert.equal(calls,0);
 await Promise.all([p,{...p,powerTo:'175'},{...p,hideSanctioned:'0'},{...p,city:'Омск'}]
  .map(v=>cache.schedule(v,epoch,snapshot,ip,ajesCatalogQuery(v))));
 assert.equal(calls,1);
 for(const selection of [p,{...p,hideSanctioned:'0'},{...p,powerTo:''},{...p,powerTo:80,city:'Омск'},base]){
  const value=cache.get(selection,epoch);assert.ok(value);
  assert.equal(value.total,expected(selection));
  assert.equal(value.driveProof.requestedQueryHash,ajesRequestedCountQueryHash(selection));
  assert.equal(value.driveProof.evidenceEpoch,epoch);
  assert.equal(value.driveProof.sourceTotal,entries.length);
  assert.equal(value.driveProof.complete,true);
  assert.equal(Object.hasOwn(value,'bins'),false);
 }
 for(const patch of [{market:'korea'},{make:'TOYOTA'},{yearFrom:'2022'},{drive:'fwd'},{budgetTo:'20000'},{unknown:1},{stock:'green'}])
  assert.equal(cache.get({...p,...patch},epoch),null);
 assert.equal(cache.get(p,'b'.repeat(64)),null);
 assert.equal(cache.get(p,epoch,{...query,make:'TOYOTA'}),null);
 clock+=900000-1;await cache.schedule(p,epoch,snapshot,ip,query);assert.equal(calls,1);
 clock++;await cache.schedule(p,epoch,snapshot,ip,query);assert.equal(calls,2);
 scalar=entries.length+1;assert.equal(cache.get(p,epoch),null);
 scalar=undefined;await cache.schedule(p,epoch,snapshot,ip,query);assert.equal(calls,2);
 clock+=5*60_000;await cache.schedule(p,epoch,snapshot,ip,query);assert.equal(calls,3);
 clock+=30*60_000;assert.equal(cache.get(p,epoch),null);
});
test('a changed alias, invalid IP or missing coverage cannot turn raw COUNT into a filtered total',async t=>{
 const f=fixture();t.after(f.close);
 const selected={...p,make:'TOYOTA'},resolved=ajesCatalogQuery(selected);
 let calls=0;
 const cache=createFilteredDriveObservation<typeof snapshot>({source:()=>undefined,now,async observe(e,s,visitor,q,filters){
  calls++;return collectAwdGroups({query:q,filters,snapshot:s,read:f.read,assertCurrent:async()=>{},now});
 }});
 await cache.schedule(selected,epoch,snapshot,'',resolved);
 await cache.schedule({...selected,budgetFrom:1},epoch,snapshot,ip,resolved);
 assert.equal(calls,0);assert.equal(cache.get(selected,epoch),null);
 await cache.schedule(selected,epoch,snapshot,ip,resolved);
 assert.equal(calls,1);
 assert.equal(cache.get(selected,epoch,resolved)?.total,expected(selected));
 assert.equal(cache.get(selected,epoch,{...resolved,make:'HONDA'}),null);
});
test('a blocked visitor and a superseded alias cannot poison the latest filtered proof',async t=>{
 const f=fixture();t.after(f.close);
 const selected={...p,make:'TOYOTA'},first=ajesCatalogQuery(selected),second={...first,make:'HONDA'};
 const seen:string[]=[];
 let release!:()=>void;
 const delay=new Promise<void>(done=>release=done);
 const cache=createFilteredDriveObservation<typeof snapshot>({source:()=>undefined,now,async observe(e,s,visitor,q,filters){
  seen.push(visitor);
  if(visitor===ip)throw new AjesUnavailable('visitor_restricted');
  if(q.make==='TOYOTA')await delay;
  return collectAwdGroups({query:q,filters,snapshot:s,read:f.read,assertCurrent:async()=>{},now});
 }});
 await cache.schedule(selected,epoch,snapshot,ip,first);
 assert.deepEqual(seen,[ip]);assert.equal(cache.get(selected,epoch),null);
 const old=cache.schedule(selected,epoch,snapshot,'192.0.2.99',first);
 await cache.schedule(selected,epoch,snapshot,'192.0.2.99',second);
 release();await old;
 assert.deepEqual(seen,[ip,'192.0.2.99','192.0.2.99']);
 assert.equal(cache.get(selected,epoch,first),null);
 assert.equal(cache.get(selected,epoch,second)?.total,expected({...selected,make:'HONDA'}));
 assert.deepEqual(cache.get(selected,epoch),cache.get(selected,epoch,second));
});
test('large weights remain exact without enumerating or scaling the number of source reads',async t=>{
 const f=fixture();t.after(f.close);
 const uniform={...snapshot,editorial:{revision:'uniform',entries:{}}},scale=10000;
 const collect=(factor:number)=>collectAwdGroups({query:{table:'stats',drive:'awd'},filters:base,snapshot:uniform,now,
  assertCurrent:async()=>{},read:async part=>{
   const response=await f.read(part);
   for(const item of response.driveGroups)item.TAG0=Number(item.TAG0)*factor;
   return response;
  }});
 const result=await collect(1),larger=await collect(scale);
 assert.ok(result?.bins&&larger?.bins);
 assert.equal(larger.pages,result.pages);assert.equal(larger.groupCount,result.groupCount);
 assert.equal(larger.sourceTotal,entries.length*scale);
 assert.equal(countJapanAwdBins(larger.bins,p).total,countJapanAwdBins(result.bins,p).total*scale);
});
