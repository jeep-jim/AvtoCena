import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {aleadoOffer,type AleadoLot} from '../apps/web/lib/catalog/aleado-lot';
import {japanSectionLinks} from '../apps/web/lib/catalog/aleado-tabs';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
const now='2026-12-24T04:00:00Z';
const base={day:'2026-12-24',auctionId:'73',auction:'Example',lot:'3041',make:'Honda',
 model:'CR-V',year:2016,chassisCode:'RE4',photoNumbers:[1,1,2],sheet:true};
const sold:AleadoLot={...base,section:'sold',confirmedSold:true,endJpy:999000};
const trades:AleadoLot={...base,section:'trades',startJpy:100000};
for(const row of [sold,trades]){
 test(row.section+' uses the same drive resolution and multi-chassis filter',()=>{
   const offer=aleadoOffer(row,now);
   assert.equal(offer.drive,'awd');
   const f=ajesResultFilter({market:'japan',drive:'awd',chassis:'RE3|RE4'});
   assert.equal(f.matches(offer),true);
   assert.equal(f.matches(aleadoOffer({...row,chassisCode:'RE3'},now)),false);
   assert.equal(f.matches(aleadoOffer({...row,sourceDrive:'FF'},now)),false);
   assert.equal(f.matches(aleadoOffer({...row,chassisCode:undefined},now)),false);
   assert.equal(aleadoOffer({...row,chassisCode:'DBA-RE4'},now).drive,'awd');
   assert.equal(aleadoOffer({...row,trim:'2WD'},now).drive,undefined);
 });
}
test('sale and start prices stay separate',()=>{
 const s=aleadoOffer(sold,now), t=aleadoOffer(trades,now);
 assert.notEqual(s.id,t.id);
 assert.equal(s.sourcePrice,999000);
 assert.equal(t.sourcePrice,100000);
 assert.equal(t.priceMode,'auction_start');
 assert.equal(t.auctionResult,undefined);
 assert.equal(t.totalRub,null);
 assert.throws(()=>aleadoOffer({...sold,endJpy:0},now));
 assert.throws(()=>aleadoOffer({...trades,closesAt:now},now));
});
test('sheet follows unique direct photos and is never the first car photo',()=>{
 const {images}=aleadoOffer(sold,now);
 assert.deepEqual(images.map(x=>x.role),['vehicle','vehicle','auction_sheet']);
 assert.equal(images[2].url,'https://i.aleado.ru/pic/?system=auto&date=2026-12-24&auct=73&bid=3041&number=0');
 assert.throws(()=>aleadoOffer({...sold,photoNumbers:[0]},now));
});
test('navigation retains multi-chassis, AWD, sanctions, city and dealer but resets paging',()=>{
 const params={drive:'awd',chassis:'RP6|RP7',city:'Омск',hideSanctioned:'1',dealer:'abc'};
 const links=japanSectionLinks({...params,after:'old',page:'9',salePeriod:'week',stock:'green'});
 const q=new URL(links.trades,'https://avtocena.com').searchParams;
 assert.deepEqual(Object.fromEntries(q),{...params,market:'japan',stock:'trades'});
 assert.match(links.auction,/salePeriod=week/);
 assert.match(links.green,/^\/cars\/green\?/);
});
import {DatabaseSync} from 'node:sqlite';
import {buildAleadoIndex,aleadoPage} from '../apps/web/lib/catalog/aleado-index';
test('separate exact counts, OR chassis, grade, expiry, paging and failed snapshot rollback',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  assert.throws(()=>buildAleadoIndex(db,[aleadoOffer(sold,now)]),/incomplete/);
  const rows=Array.from({length:55},(_,i)=>aleadoOffer({...trades,lot:String(i+1),
    grade:i%2?'4':'5',chassisCode:i<50?'RE4':'RE3'},now));
  buildAleadoIndex(db,[...rows,aleadoOffer(sold,now)]);
  const p={market:'japan',stock:'trades',drive:'awd',chassis:'RE3%7CRE4'};
  const load=(params:Record<string,string>)=>aleadoPage(db,{...p,...params},new Date(now));
  assert.equal(load({}).total,50);
  assert.equal(load({page:'3'}).items.length,2);
  assert.equal(load({page:'4'}).total,50);
  assert.equal(load({auctionGrade:'4'}).total,25);
  assert.equal(load({stock:''}).total,1);
  assert.equal(load({drive:'fwd'}).total,5);
  assert.equal(aleadoPage(db,p,new Date('2026-12-24T15:00:00Z')).total,0);
 }finally{db.close()}
});
import {admitAleadoLot} from '../apps/web/lib/catalog/aleado-admission';
test('Japanese admission uses CBR in JPY, without substituting the start for a final quote',()=>{
 const snapshot={calculationIndex:null,editorial:{revision:'test',entries:{}}};
 const rate={currency:'JPY',cbrRate:50,nominal:100,effectiveRate:0.5,rateDate:'2026-12-24',rateSource:'cbr' as const};
 assert.equal(admitAleadoLot(sold,now,snapshot,rate)?.sellerPriceRub,499500);
 const archival=admitAleadoLot({...sold,auction:'USS Tokyo',photoNumbers:[],sheet:false},now,snapshot,rate);
 assert.equal(archival?.sellerPriceRub,499500);
 assert.deepEqual(archival?.images,[]);
 assert.equal(admitAleadoLot({...trades,auction:'USS Tokyo',photoNumbers:[]},now,snapshot,rate),null);
 assert.equal(admitAleadoLot(trades,now,snapshot,rate)?.calculationStatus,'auction_start');
 assert.equal(admitAleadoLot(trades,now,snapshot,rate)?.drive,'awd');
 assert.throws(()=>admitAleadoLot(sold,now,snapshot,{...rate,currency:'USD'}));
});
import {publicationWithdrawn} from '../apps/web/lib/catalog/publication-policy';
test('only the confirmed Aleado namespace is admitted, retired Japan providers remain withdrawn',()=>{
 const o=aleadoOffer(trades,now);
 assert.equal(publicationWithdrawn(o),false);
 assert.equal(publicationWithdrawn({id:o.id,market:'japan'}),false);
 assert.equal(publicationWithdrawn({...o,sourceId:'other'}),true);
 assert.equal(publicationWithdrawn({...o,sourceId:'proauctions'}),true);
 assert.equal(publicationWithdrawn({...o,id:'japan-old-1'}),true);
 assert.equal(publicationWithdrawn({...o,imageUrl:'https://jptrade.ru/old'}),true);
});
import {mapAleadoSource} from '../apps/web/lib/catalog/aleado-reader';
import {publicJapanChassisEvidence,japanObservedChassis} from '../apps/web/lib/catalog/japan-observed-chassis';
import {japanUnknownPower} from '../apps/web/lib/catalog/japan-source-power';
test('REG source bridge retains chassis evidence and never invents power or starting price',()=>{
 const row=mapAleadoSource({...base,section:'trades',sourceDrive:null,gearRaw:'AT',timeRaw:'',
  grade:'4',color:'White',pictures:'0,1,2',engineCc:2400,mileageRaw:null,priceJpy:null,trim:''});
 const offer=aleadoOffer(row,now);
 assert.equal(offer.sourcePrice,null);
 assert.equal(offer.drive,'awd');
 assert.equal(japanUnknownPower(offer),true);
 const ts=Date.parse(now);
 const proof=publicJapanChassisEvidence(offer,'RE4',ts);
 assert.equal(proof?.code,'RE4');
 assert.equal(publicJapanChassisEvidence({...offer,sourceId:'ajes_japan_feed'},'RE4',ts),undefined);
 assert.equal(japanObservedChassis({...offer,sourceId:undefined,japanChassisEvidence:proof},ts)?.code,'RE4');
});
test('auction day is scoped to trades, multi-sort retains items with unavailable starting price',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  buildAleadoIndex(db,[sold,trades,{...trades,lot:'3',startJpy:null},{...trades,day:'2026-12-25',lot:'2',startJpy:99000}].map(row=>aleadoOffer(row,now)));
  const params={market:'japan',stock:'trades',sort:'totalRub,year'};
  assert.deepEqual(aleadoPage(db,params,new Date(now)).items.map(o=>o.sourcePrice),[99000,100000,null]);
  assert.equal(aleadoPage(db,{...params,tradeDay:'2026-12-25'},new Date(now)).total,1);
  assert.equal(aleadoPage(db,{...params,stock:'',tradeDay:'2026-12-25'},new Date(now)).total,1);
 }finally{db.close()}
});
test('Reject unclassified trucks before counting sold and upcoming lots',()=>{
 const context={calculationIndex:null,editorial:{revision:'test',entries:{}}};
 const fx={currency:'JPY',cbrRate:50,nominal:100,effectiveRate:0.5,rateDate:'2026-12-24',rateSource:'cbr' as const};
 for(const row of [sold,trades]){
  for(const model of ['KA Z 2.0T BOTTLE CAR','CANTER','HIJET_TRUCK','エルフトラック'])
   assert.equal(admitAleadoLot({...row,model},now,context,fx),null);
  assert.equal(admitAleadoLot({...row,photoNumbers:[]},now,context,fx),null);
  assert.ok(admitAleadoLot({...row,make:'TOYOTA',model:'HIACE',chassisCode:undefined},now,context,fx));
 }
});
import {tradingCutoff} from '../apps/web/lib/catalog/aleado-reader';
test('Japan trade cutoff respects JST and keeps date-only lots through the Japanese auction day',()=>{
 assert.equal(tradingCutoff('2026-12-25','2026-12-25 14:35:00'),'2026-12-25T05:35:00.000Z');
 for(const raw of ['','2026-12-25 00:00:00','2026-12-24 23:00:00','2026-12-25 25:00:00'])
  assert.equal(tradingCutoff('2026-12-25',raw),'2026-12-25T15:00:00.000Z');
});
test('Aleado uses verified kilometres only and decodes Japanese gearbox positions',()=>{
 const source={...base,section:'sold' as const,sourceDrive:null,gearRaw:'IAT',timeRaw:'',
  grade:'4',color:'White',pictures:'0,1',engineCc:2400,mileageRaw:42,priceJpy:500000,trim:''};
 const dayOnly=mapAleadoSource({...source,section:'trades',priceJpy:null});
 assert.equal(aleadoOffer(dayOnly,'2026-12-24T14:59:59Z').expiresAt,'2026-12-24T15:00:00.000Z');
 assert.throws(()=>aleadoOffer(dayOnly,'2026-12-24T15:00:00Z'));
 assert.equal(mapAleadoSource(source).mileageKm,undefined);
 assert.equal(mapAleadoSource({...source,mileageKm:42000}).mileageKm,42000);
 for(const gearRaw of ['FAT','FA','CA','IAT','IA','AT','DAT'])assert.equal(mapAleadoSource({...source,gearRaw}).transmission,'automatic');
 assert.equal(mapAleadoSource({...source,gearRaw:'F5'}).transmission,'manual');
 assert.equal(mapAleadoSource({...source,gearRaw:'?'}).transmission,undefined);
});
import {catalogAuctionSheetUrls,rankedCatalogImageUrls,isLikelyVehicleImage} from '../apps/web/lib/catalog/image-quality';
test('Aleado direct photos keep numeric query identity and sheet after cover',()=>{
 for(const row of [sold,trades]){
  const o=aleadoOffer(row,now);
  const client={id:o.id,market:o.market,images:o.images};
  assert.deepEqual(rankedCatalogImageUrls(client).map(url=>new URL(url).searchParams.get('number')),['1','2','0']);
  assert.deepEqual(catalogAuctionSheetUrls(client),[o.images[2].url]);
  assert.equal(isLikelyVehicleImage({url:o.images[0].url+'&untrusted=1'}),false);
 }
});
import {assessJapanExportRestriction} from '../apps/web/lib/catalog/japan-export-restriction';
test('Rounded volumes trigger review without claiming a certified displacement',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const a=aleadoOffer({...sold,engineCc:2000},now);
  assert.equal(assessJapanExportRestriction(a)?.status,'needs_review');
  assert.equal(assessJapanExportRestriction({...a,id:a.id+'1'}),undefined);
  buildAleadoIndex(db,[a,aleadoOffer({...sold,lot:'42',engineCc:1500},now),aleadoOffer({...trades,engineCc:2500},now)]);
  assert.equal(aleadoPage(db,{market:'japan',hideSanctioned:'1'},new Date(now)).total,1);
  assert.equal(aleadoPage(db,{market:'japan',stock:'trades',hideSanctioned:'1'},new Date(now)).total,0);
 }finally{db.close()}
});
import {upcomingAleado} from '../apps/web/lib/catalog/aleado-identity';
test('Only an active Japanese auction with matching lot identity can show a missing starting price',()=>{
 const o=aleadoOffer({...trades,startJpy:null},now);
 assert.equal(upcomingAleado({...o,sourceId:undefined}),true);
 for(const invalid of [{market:'china'},{sourceId:'legacy'},{auctionDate:'2021-09-01'},{offerType:'sale'},{priceMode:'fixed'},{status:'sold'},{id:aleadoOffer(sold,now).id}])
  assert.equal(upcomingAleado({...o,...invalid}),false);
});

import {prepareSoldPrices} from '../tools/aleado/price';
test('Aleado prices completed sales before filtering and never reprices a bid',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  buildAleadoIndex(db,[aleadoOffer(sold,now),aleadoOffer({...sold,lot:'22',endJpy:100},now),aleadoOffer(trades,now)]);
  const before=db.prepare("select * from lots where section='trades'").get();
  await assert.rejects(prepareSoldPrices(db,async rows=>rows.reverse(),'fixture'),/identity/);
  await assert.rejects(prepareSoldPrices(db,async rows=>rows,'fixture'),/missing/);
  const out=await prepareSoldPrices(db,async rows=>rows.map(o=>({...o,japanDeliveredPreview:{totalRub:o.lotNumber==='22'?2000000:1000000}} as typeof o)),'fixture');
  assert.deepEqual(out,{seen:2,priced:2});
  const r=aleadoPage(db,{market:'japan',budgetTo:'1200000',drive:'awd',chassis:'RE4'},new Date(now));
  assert.equal(r.total,1);
  assert.equal(r.items[0].lotNumber,'3041');
  assert.deepEqual(db.prepare("select * from lots where section='trades'").get(),before);
 }finally{db.close()}
});

import {assertAjesJapanTable,retiredAjesOffer} from '../apps/web/lib/catalog/ajes-access-policy';
test('AJ is unavailable after cutover, including its old ids, but recoverable on rollback',()=>{
 const saved=process.env.JAPAN_CATALOG_PROVIDER;
 try{
  process.env.JAPAN_CATALOG_PROVIDER='aleado';
  for(const table of [undefined,'stats','main'])assert.throws(()=>assertAjesJapanTable(table),/source_retired/);
  assert.equal(retiredAjesOffer('ajes-stats-13'),true);
  assert.equal(retiredAjesOffer('13','ajes_japan_feed'),true);
  assert.equal(retiredAjesOffer('13','akebono_green'),false);
  assert.equal(retiredAjesOffer('13','aleado_japan'),false);
  delete process.env.JAPAN_CATALOG_PROVIDER;
  assert.doesNotThrow(()=>assertAjesJapanTable('stats'));
  assert.equal(retiredAjesOffer('ajes-stats-13'),false);
 }finally{if(saved===undefined)delete process.env.JAPAN_CATALOG_PROVIDER;else process.env.JAPAN_CATALOG_PROVIDER=saved}
});

import {aleadoReportedVolume} from '../apps/web/lib/catalog/japan-preview-parameters';
test('editable Aleado volume is limited to its sold lot without conflicting evidence',()=>{
 const a={...aleadoOffer({...sold,engineCc:2000},now),engineCc:undefined};
 assert.equal(aleadoReportedVolume(a),2000);
 assert.equal(aleadoReportedVolume({...a,id:a.id+'2'}),undefined);
 assert.equal(aleadoReportedVolume({...a,engineCc:1998}),undefined);
 assert.equal(aleadoReportedVolume({...a,operational:{...a.operational,semanticEvidence:{engineCc:{status:'conflict'}}} as any}),undefined);
 assert.equal(aleadoReportedVolume({...aleadoOffer({...trades,engineCc:2000},now),engineCc:undefined}),undefined);
});

test('price batches cross the 128 boundary exactly once in physical order',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const sales=Array.from({length:260},(_,i)=>aleadoOffer({...sold,lot:String(700-i)},now));
  buildAleadoIndex(db,[...sales,aleadoOffer(trades,now)]);
  const ids:string[]=[];
  const out=await prepareSoldPrices(db,async rows=>rows.map(o=>{
   ids.push(o.id);return {...o,japanDeliveredPreview:{totalRub:1400000}} as typeof o;
  }),'fixture');
  assert.deepEqual(ids,sales.map(o=>o.id));
  assert.deepEqual(out,{seen:260,priced:260});
 }finally{db.close()}
});

test('unpriced sales remain in the catalog but never count as delivered prices',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const a=aleadoOffer(sold,now),b=aleadoOffer({...sold,lot:'77'},now);
  buildAleadoIndex(db,[a,b,aleadoOffer(trades,now)]);
  await prepareSoldPrices(db,async rows=>rows.map(o=>o.id===a.id?{...o,japanDeliveredPreview:{totalRub:1000000}} as typeof o:o),'fixture');
  const page=(params={})=>aleadoPage(db,{market:'japan',...params},new Date(now));
  assert.equal(page().total,2);
  assert.deepEqual(page({hasPrice:'no'}).items.map(x=>x.id),[b.id]);
  assert.deepEqual(page({budgetFrom:'1'}).items.map(x=>x.id),[a.id]);
  assert.equal(page({budgetTo:'900000'}).total,0);
 }finally{db.close()}
});

test('Aleado resolves a missing emissions prefix only for one consistent annual modification',()=>{
 const rate={currency:'JPY',cbrRate:50,nominal:100,effectiveRate:0.5,rateDate:'2026-12-24',rateSource:'cbr' as const};
 const fact={modelId:'m',variantId:'a',year:2016,trims:[],revision:'r',constraints:{fuel:'petrol',engineCc:2000,chassisCode:'DBA-RE4'},values:{powerHp:145},sources:{powerHp:{kind:'manufacturer',batchId:'test'}}};
 for(const row of [sold,trades]){
  const run=(patch:Partial<AleadoLot>={},facts=[fact])=>admitAleadoLot({...row,engineCc:2000,fuel:'petrol',...patch},now,
   {editorial:{revision:'test',entries:{}},calculationIndex:{digest:'test',models:{'honda:crv':facts}} as any},rate)?.powerHp;
  assert.equal(run(),145);
  for(const change of [{year:2015},{make:'Other'},{model:'Other'},{fuel:'diesel'},{fuel:undefined},{engineCc:2400},{chassisCode:'ABA-RE4'}])assert.ok(!run(change));
  assert.ok(!run({},[fact,{...fact,variantId:'b',values:{powerHp:155}}]));
 }
});
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
test('indexed city budgets agree with full card pricing including percentages and exact edges',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const offers=Array.from({length:40},(_,i)=>aleadoOffer({...sold,lot:String(i+1)},now));
  buildAleadoIndex(db,[...offers,aleadoOffer(trades,now)]);
  const priced=offers.map((o,i)=>({...o,japanDeliveredPreview:{totalRub:1000000+1000*i,deliveryPricingBasis:{subtotalRub:955001+1000*i,deliveryRub:35200,percents:[1.2,2.5]}}}));
  await prepareSoldPrices(db,async rows=>rows.map(o=>priced.find(v=>v.id===o.id) as typeof o),'fixture');
  const city='Новокузнецк';
  const edge=priceCardForCity(priced[20],city).offer.japanDeliveredPreview.totalRub;
  const queries=[{city,budgetTo:String(edge)},{city,budgetFrom:String(edge),budgetTo:String(edge)},{city,budgetFrom:String(edge),page:'2'},{city:'Владивосток',budgetTo:'1100000'},{city:'Неизвестный город',budgetTo:'1100000'},{budgetTo:'1010000'}];
  const read=()=>queries.map(q=>{const r=aleadoPage(db,{market:'japan',...q},new Date(now));return [r.total,r.items.map(o=>o.id)]});
  const indexed=read();
  assert.equal(indexed[1][0],1);
  db.exec('DROP TABLE aleado_delivery');
  assert.deepEqual(indexed,read());
 }finally{db.close()}
});

import {managementParameters,managementModelKey} from '../apps/web/lib/catalog/management-knowledge';
test('Aleado learning checks hidden chassis and displacement on copies and corrections',()=>{
 const key=managementModelKey('NISSAN','NV150 AD');
 const values={fuel:'petrol',transmission:'automatic',engineCc:1500,powerHp:111,chassisCode:'VY12'};
 const index:any={models:{[key]:{donor:{offerId:'donor',values,year:2020,savedAt:'2026',previousValues:[{fuel:'petrol',transmission:'automatic'}]}}}};
 function match(code:string,cc:number){
  const id='aleado-sold-2026-12-23-133-189';
  return managementParameters({id,sourceId:'aleado_japan',market:'japan',make:'NISSAN',model:'NV150 AD',year:2020,fuel:'petrol',transmission:'automatic',operational:{raw:{chassisCode:code,aleadoVolume:{id,cc}}}},index);
 }
 assert.equal(match('VY12',1500).powerHp,111);
 assert.equal(match('VZNY12',1500).powerHp,undefined);
 assert.equal(match('VY12',1600).powerHp,undefined);
});

import {filterSelection,uniqueOptions,spacedPrice} from '../apps/web/lib/catalog/filter-display';
test('dealer selection keeps all Honda aliases, inclusive RP3 budget and city slug',async()=>{
 const models=['STEPWGN','STEP WGN','Stepwagon','STEPWGN SPADA'];
 assert.equal(filterSelection('Honda',models.join('|')),'STEPWGN');
 assert.equal(uniqueOptions(models.map(model=>({make:'Honda',model}))).length,1);
 assert.equal(filterSelection('Toyota','RAV 4|rav4|Corolla|Corolla Cross'),'RAV 4|Corolla|Corolla Cross');
 assert.equal(spacedPrice('1500000'),'1 500 000');
 const db=new DatabaseSync(':memory:');
 try{
  buildAleadoIndex(db,[aleadoOffer(trades,now),...models.map((model,i)=>aleadoOffer({...sold,model,chassisCode:'RP3',lot:String(200+i)},now))]);
  await prepareSoldPrices(db,async rows=>rows.map(o=>({...o,japanDeliveredPreview:{totalRub:o.lotNumber==='200'?1500001:1500000}} as typeof o)),'fixture');
  const p={market:'japan',make:'Honda',chassis:'RP3',budget:'1500000'};
  for(const model of [...models,models.join('|')])assert.equal(aleadoPage(db,{...p,model},new Date(now)).total,3);
  assert.equal(ajesResultFilter({...p,city:'novokuznetsk'}).priceCity,'Новокузнецк');
 }finally{db.close()}
});

test('FIT family, explicit Shuttle, power threshold and both index paths agree',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const rows=['FIT','FIT SHUTTLE','FIT HYBRID','FITNESS'].map((model,i)=>({...aleadoOffer({...sold,model,lot:String(600+i)},now),powerHp:i===2?161:160}));
  buildAleadoIndex(db,[...rows,aleadoOffer(trades,now)]);
  const p={market:'japan',model:'FIT',make:'Honda'};
  const query=(extra:Record<string,string>,fast=false)=>aleadoPage(db,{...p,...extra},new Date(now),fast).total;
  assert.equal(query({}),3);
  assert.equal(query({make:''}),3);
  assert.equal(query({model:'FIT SHUTTLE'}),1);
  assert.equal(query({powerTo:'160'}),2);
  db.exec('DROP TABLE aleado_power160');
  assert.equal(query({powerTo:'160'}),2);
  (db as DatabaseSync&{function(name:string,fn:(id:number)=>number):void}).function('ac_power160',id=>Number(Number(id)!==3));
  assert.equal(query({powerTo:'160'},true),2);
 }finally{db.close()}
});
