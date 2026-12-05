import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {normalizeGreenCorner,normalizeGreenCornerSaved} from '../apps/web/lib/catalog/green-corner-normalize.ts';
import {collectGreenSavedSource,greenSavedSourceRoot} from '../scripts/catalog-next/green-saved-source.mjs';
import {openGreenNormalizedSource} from '../scripts/catalog-next/green-normalized-source.mjs';

const at='2026-12-05T14:00:00.000Z';
const owner={runId:'173456',attempt:'1',revision:'e'.repeat(40)};
const rate={currency:'JPY',effectiveRate:.6,cbrRate:60,nominal:100,rateDate:'2026-12-05',rateSource:'cbr'};
const terms={cifFreightJpy:74000,paymentQuote:{sell:56.7,nominal:100,fetchedAt:'2026-12-05T13:59:00.000Z'}};
const digest=value=>createHash('sha256').update(value).digest('hex');
const copy=value=>structuredClone(value);
const lot=(id,change={})=>({id,isSold:false,location:'japan',subgroup:'auto',company:'HONDA',model:'FIT',modelGrade:'RS',
 year:2020,priceInJapan:1000000,priceInJapanCurrency:'JPY',engineVolumeNum:1500,horsepower:110,mileageNum:20,
 fuel:'petrol',media:['https://img.akebono.world/stock/'+id+'.JPG'],createdAt:'2026-12-01T00:00:00.000Z',...change});
const normalize=(row,now=at)=>normalizeGreenCornerSaved({...row,...copy(terms)},copy(rate),now);
const baseline=(items,change={})=>{
 const bytes=Buffer.from(JSON.stringify({version:1,updatedAt:'2026-12-04T14:00:00.000Z',sourceCount:items.length,items,...change}));
 return {bytes,expectedSha256:digest(bytes)};
};
async function capture(items) {
 const values=new Map(),calls=[];let tick=Date.parse(at),writes=0;
 const storage={root:greenSavedSourceRoot(owner),async assertPrivateBucket(){},
  async read(key){return values.has(key)?Buffer.from(values.get(key)):null;},
  async create(key,bytes,condition){assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(!values.has(key));writes++;values.set(key,Buffer.from(bytes));}};
 const result=await collectGreenSavedSource({identity:owner,storage,assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),pause:async()=>{},
  request:async(url,options)=>{
   calls.push(url);const request=JSON.parse(options.body);
   const body=url.includes('/auto/calculator')?{data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}}
    :url.includes('/exchange-rate/')?{data:{exchangeRate:{sell:'56.7',nominal:'100'}}}
    :{data:{lotsPaginatedList:{totalCount:items.length,items:items.slice(request.variables.offset,request.variables.offset+50)}}};
   return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
  }});
 return {values,calls,result,storage,writes:()=>writes,
  input:{identity:owner,storage,expectedCollectionSha256:result.collection.sha256,unitRate:copy(rate),normalize:normalizeGreenCornerSaved,baseline:null}};
}
async function all(stream){const rows=[];for await(const row of stream.rows)rows.push(row);return rows;}

test('accepted1d legacy normalizer bytes are unchanged and complete rows preserve normalization/pricing parity',async()=>{
 const source=await readFile(new URL('../apps/web/lib/catalog/green-corner-normalize.ts',import.meta.url),'utf8');
 const prefix=source.slice(0,source.indexOf('\n// Saved-source normalization deliberately'));
 assert.equal(digest(prefix),'d9a1c0bfc4df191886b86f287eb1f147125e9b0d9ad66516eeea039105c129cd');
 const rows=[lot(1),lot(2,{company:'MERCEDES - BENZ',model:'E 200',mileageNum:0,dateOfManufacture:'2020-02-29',driveType:'FR'}),
  lot(3,{discount:5,discountExpiresAt:'2026-12-06T00:00:00.000Z'}),
  lot(4,{discountPrice:850000,discountExpiresAt:'2026-12-06T00:00:00.000Z'}),
  lot(5,{discountPrice:850000,discountExpiresAt:'2026-12-04T00:00:00.000Z',transmission:'AT',hasExportCertificate:false})];
 for(const row of rows)assert.deepEqual(normalize(row),normalizeGreenCorner({...row,...terms},rate,at));
});

test('all known years are retained, unknown and invalid years never become manufactured years',()=>{
 for(const year of [1,1929,1949,1950,1980,2007,2027,'1929'])assert.equal(normalize(lot(1,{year})).year,Number(year));
 for(const year of [null,undefined,'',false,0,-1,2028,'unknown',2020.5,[],[2020]]) {
  const offer=normalize(lot(1,{year,dateOfManufacture:'2020-01-01'}));
  assert.equal(offer.year,null);assert.equal(offer.productionDate,undefined);assert.equal(offer.sourcePrice,1074000);
 }
});

test('null, blank, invalid and non-JPY prices remain unpriced despite nonzero freight',()=>{
 for(const priceInJapan of [null,undefined,'',' ',false,0,-1,'unknown',[],[1000000],{}]) {
  const offer=normalize(lot(1,{priceInJapan}));
  assert.equal(offer.sourcePrice,null);assert.equal(offer.sellerPriceRub,undefined);assert.equal(offer.calculationSnapshot,undefined);
  assert.equal(offer.totalRub,null);assert.equal(offer.greenCornerInvoice.freightJpy,74000);
 }
 for(const priceInJapanCurrency of [null,undefined,'','USD'])assert.equal(normalize(lot(1,{priceInJapanCurrency})).sourcePrice,null);
 assert.equal(normalize(lot(1,{priceInJapan:'1000000'})).sourcePrice,1074000);
 assert.equal(normalize(lot(1,{discountPrice:[800000],discount:[10]})).sourcePrice,1074000);
});

test('unknown source fields stay unknown while only unsupported fuel blocks the accepted calculation policy',()=>{
 for(const value of [null,undefined,'',' ',false,[],{}]) {
  const offer=normalize(lot(1,{mileageNum:value,engineVolumeNum:value,horsepower:value,fuel:value}));
  for(const field of ['mileageKm','engineCc','powerHp','powerDataConfidence','fuel'])assert.equal(offer[field],undefined);
  assert.equal(offer.operational.fuelDefaultBlocked,value==null||typeof value==='string'&&!value.trim()?undefined:true);
 }
 for(const fuel of ['unknown','N/A','неизвестно','—']) {
  const offer=normalize(lot(1,{fuel}));assert.equal(offer.fuel,undefined);assert.equal(offer.operational.fuelDefaultBlocked,fuel==='unknown'?undefined:true);
 }
 assert.equal(normalize(lot(1,{mileageNum:0})).mileageKm,0);
 assert.equal(normalize(lot(1,{fuel:'diesel'})).operational.fuelDefaultBlocked,undefined);
 const malformed=normalize(lot(1,{company:12,model:false,media:['https://evil.example/a.jpg','javascript:alert(1)'],createdAt:'yesterday-ish'}));
 assert.equal(malformed.make,'');assert.equal(malformed.model,'');assert.deepEqual(malformed.images,[]);
 assert.equal(malformed.operational.sourcePublishedAt,undefined);
});

test('invalid common invoice/rate context fails instead of fabricating a row price',()=>{
 assert.throws(()=>normalizeGreenCornerSaved({...lot(1),...terms,cifFreightJpy:null},rate,at),/invalid_saved_listing/);
 assert.throws(()=>normalizeGreenCornerSaved({...lot(1),...terms,paymentQuote:{sell:null,nominal:100,fetchedAt:at}},rate,at),/invalid_payment_quote/);
 assert.throws(()=>normalizeGreenCornerSaved({...lot(1),...terms}, {...rate,rateDate:'2020-01-01'},at),/invalid_currency_rate/);
 assert.throws(()=>normalizeGreenCornerSaved({...lot(1),...terms,paymentQuote:{...terms.paymentQuote,fetchedAt:'2027-01-01'}},rate,at),/invalid_payment_quote/);
});

test('every retained row receives a disposition; source price availability survives missing specs',async()=>{
 const input=Array.from({length:61},(_,i)=>lot(i+1));
 input[0]=lot('9007199254740993123',{year:1929});input[1]=lot(2,{year:null});
 input[2]=lot(3,{priceInJapan:null});input[3]=lot(4,{priceInJapanCurrency:'USD'});
 input[4]=lot(5,{media:[]});input[5]=lot(6,{company:null,model:null,fuel:null});
 const f=await capture(input),before={calls:f.calls.length,writes:f.writes()},stream=await openGreenNormalizedSource(f.input);
 assert.throws(()=>stream.getCompletion(),/not_exhausted/);
 const rows=await all(stream),done=stream.getCompletion();
 assert.equal(rows.length,61);assert.equal(rows[0].id,'green-9007199254740993123');assert.equal(rows[0].offer.year,1929);
 assert.equal(rows[1].disposition,'source_price_known');assert.equal(rows[1].needsSpecs,true);assert.ok(rows[1].reasons.includes('unknown_year'));
 assert.equal(rows[1].offer.sourcePrice,1074000);assert.equal(rows[2].disposition,'unpriced');assert.equal(rows[2].needsSpecs,false);
 assert.equal(rows[3].offer.sourceCurrency,'USD');assert.ok(rows[3].reasons.includes('unsupported_currency'));
 assert.equal(rows[4].needsSpecs,true);assert.deepEqual(rows[4].raw.media,[]);
 assert.deepEqual(rows.map(row=>row.raw),input);assert.deepEqual(rows.map(row=>row.source.pageNumber),[...Array(50).fill(1),...Array(11).fill(2)]);
 for(const row of rows) {
  assert.equal(row.offer.updatedAt,row.source.observedAt);assert.equal(row.offer.greenCornerInvoice.capturedAt,row.source.observedAt);
  assert.equal(row.offer.greenCornerInvoice.paymentQuote.fetchedAt,f.result.invoiceTerms.paymentQuote.fetchedAt);
  assert.equal(row.source.collectionSha256,f.result.collection.sha256);assert.equal(row.source.rawRowSha256,digest(JSON.stringify(row.raw)));
 }
 assert.deepEqual({calls:f.calls.length,writes:f.writes()},before);
 assert.equal(done.normalizationComplete,true);assert.equal(done.rows,61);assert.equal(done.sourcePriceKnown,59);assert.equal(done.unpriced,2);
 assert.equal(done.publicationAuthority,false);assert.ok(Object.isFrozen(done));assert.ok(Object.isFrozen(rows[0].raw));
});

test('empty complete capture and a real inventory reduction do not inherit legacy headcount guards',async()=>{
 const old=Array.from({length:100},(_,i)=>normalize(lot(i+1)));
 for(const input of [[],[lot(101)]]) {
  const f=await capture(input),stream=await openGreenNormalizedSource({...f.input,baseline:baseline(old)});
  assert.equal((await all(stream)).length,input.length);assert.equal(stream.getCompletion().rows,input.length);
 }
});

test('verified identity retains technical edits/photos but price and source dates always come from the fresh response',async()=>{
 const prior=normalize(lot(1)),image={...prior.images[0],url:'/api/site-media/'+'a'.repeat(64)};
 Object.assign(prior,{powerHp:150,powerDataConfidence:'documented',powerDataSource:'Owner document',engineCc:1498,drive:'awd',
  editorialSpecifications:{drive:'awd'},images:[image],firstSeenAt:'2026-09-01',updatedAt:'2026-12-01T00:00:00.000Z',
  totalRub:999999999,sourcePrice:1,sellerPriceRub:1,savedCalculationPreview:{totalRub:1},priceDeltaRub:99,customsCalculationDate:'2000-01-01'});
 prior.operational.sourceSpecifications.capturedAt='2020-01-01';
 const raw=lot(1,{priceInJapan:2000000,horsepower:99,media:[],createdAt:'2026-12-04T08:00:00.000Z'}),f=await capture([raw]);
 const previous=baseline([prior]),bytes=Buffer.from(previous.bytes),stream=await openGreenNormalizedSource({...f.input,baseline:previous});
 const [row]=await all(stream),offer=row.offer;
 assert.equal(offer.sourcePrice,2074000);assert.equal(offer.sellerPriceRub,Math.round(2074000*.567));
 assert.equal(offer.totalRub,null);assert.equal(offer.savedCalculationPreview,undefined);assert.equal(offer.priceDeltaRub,undefined);
 assert.equal(offer.customsCalculationDate,undefined);assert.equal(offer.powerHp,150);assert.equal(offer.engineCc,1498);assert.equal(offer.drive,'awd');
 assert.equal(offer.powerDataSource,'Owner document');assert.deepEqual(offer.images,[image]);assert.equal(offer.firstSeenAt,'2026-09-01');
 assert.equal(offer.updatedAt,row.source.observedAt);assert.equal(offer.operational.sourcePublishedAt,raw.createdAt);
 assert.equal(offer.operational.sourceSpecifications.capturedAt,row.source.observedAt);assert.equal(row.preservation.photos,'baseline');
 assert.equal(row.preservation.baselineMatched,true);assert.deepEqual(previous.bytes,bytes);assert.equal(stream.getCompletion().baselineMatched,1);
});

test('identity conflicts retain the new car and current price rather than returning the old offer',async()=>{
 const old=normalize(lot(1,{model:'CIVIC'}));old.powerHp=999;
 const f=await capture([lot(1,{priceInJapan:2000000})]),stream=await openGreenNormalizedSource({...f.input,baseline:baseline([old])});
 const [row]=await all(stream);
 assert.equal(row.offer.model,'FIT');assert.equal(row.offer.sourcePrice,2074000);assert.equal(row.offer.powerHp,110);
 assert.equal(row.offer.updatedAt,row.source.observedAt);assert.equal(row.preservation.baselineMatched,false);
 assert.deepEqual(row.preservation.identityConflicts,['model']);assert.equal(row.needsSpecs,true);
 assert.ok(row.reasons.includes('baseline_identity_conflict'));assert.equal(stream.getCompletion().identityConflicts,1);
});

test('unknown fresh identity does not obtain a previous year or a previous photo',async()=>{
 const old=normalize(lot(1)),f=await capture([lot(1,{year:null,media:[]})]);
 const [row]=await all(await openGreenNormalizedSource({...f.input,baseline:baseline([old])}));
 assert.equal(row.offer.year,null);assert.deepEqual(row.offer.images,[]);assert.equal(row.preservation.baselineMatched,false);
 assert.equal(row.offer.sourcePrice,1074000);assert.equal(row.needsSpecs,true);
});

test('historical calculation-default fuel stays out of normalized source facts while bound fuel evidence is preserved',async()=>{
 const old=normalizeGreenCorner({...lot(1,{fuel:undefined}),...terms},rate,at);
 assert.equal(old.fuel,'petrol');
 const f=await capture([lot(1,{fuel:undefined})]);
 const [unknown]=await all(await openGreenNormalizedSource({...f.input,baseline:baseline([old])}));
 assert.equal(unknown.offer.fuel,undefined);assert.equal(unknown.offer.operational.fuelDefaultBlocked,undefined);
 assert.ok(unknown.preservation.rejectedFields.includes('unproven_fuel_powertrain'));
 old.fuel='hybrid';old.powertrainKind='other_hybrid';
 old.fuelPowertrainEvidence={version:1,identity:JSON.stringify(['id','market','make','model','year','trim'].map(key=>String(old[key]??'').replace(/\s+/g,' ').trim())),
  fuel:old.fuel,powertrainKind:old.powertrainKind};
 const [proven]=await all(await openGreenNormalizedSource({...f.input,baseline:baseline([old])}));
 assert.equal(proven.offer.fuel,'hybrid');assert.equal(proven.offer.powertrainKind,'other_hybrid');
 assert.equal(proven.offer.operational.fuelDefaultBlocked,undefined);assert.deepEqual(proven.offer.fuelPowertrainEvidence,old.fuelPowertrainEvidence);
 old.fuel='UNKNOWN';old.fuelPowertrainEvidence.fuel='UNKNOWN';
 const [unproven]=await all(await openGreenNormalizedSource({...f.input,baseline:baseline([old])}));
 assert.equal(unproven.offer.fuel,undefined);assert.equal(unproven.offer.operational.fuelDefaultBlocked,undefined);
});

test('a separately captured preexisting fuel block survives matched-identity preservation',async()=>{
 const old=normalize(lot(1,{fuel:undefined}));old.operational.fuelDefaultBlocked=true;
 const f=await capture([lot(1,{fuel:undefined})]);
 const [row]=await all(await openGreenNormalizedSource({...f.input,baseline:baseline([old])}));
 assert.equal(row.offer.fuel,undefined);assert.equal(row.offer.operational.fuelDefaultBlocked,true);
 assert.ok(row.preservation.fields.includes('fuelDefaultBlocked'));
});

test('invalid baseline technical values/photos cannot overwrite fresh source facts',async()=>{
 const old=normalize(lot(1));Object.assign(old,{powerHp:-1,engineCc:'unknown',productionDate:'2020-02-30',firstSeenAt:'2026-02-30',images:[{id:'old',url:'https://other.example/a.jpg'}]});
 const f=await capture([lot(1)]),[row]=await all(await openGreenNormalizedSource({...f.input,baseline:baseline([old])}));
 assert.equal(row.offer.powerHp,110);assert.equal(row.offer.engineCc,1500);assert.equal(row.offer.productionDate,undefined);
 assert.equal(row.preservation.photos,'source');assert.ok(row.preservation.rejectedFields.includes('images'));
 assert.equal(row.offer.firstSeenAt,row.source.observedAt);assert.ok(row.preservation.rejectedFields.includes('firstSeenAt'));
 assert.equal(row.offer.images[0].url,lot(1).media[0]);
});

test('baseline requires its separate digest, valid shape, exact Green identities and unique stable IDs',async t=>{
 const f=await capture([lot(1)]),old=normalize(lot(1));
 for(const [name,value,code] of [
  ['not supplied',undefined,'baseline_input'],
  ['changed bytes',{...baseline([old]),bytes:Buffer.from('{}')},'baseline_digest'],
  ['different market',baseline([{...old,market:'uae'}]),'baseline_identity'],
  ['different source ID',baseline([{...old,sourceId:'another'}]),'baseline_identity'],
  ['duplicate ID',baseline([old,old]),'baseline_identity'],
  ['invalid date',baseline([old],{updatedAt:'today'}),'baseline_shape'],
 ])await t.test(name,async()=>assert.rejects(openGreenNormalizedSource({...f.input,baseline:value}),new RegExp(code)));
});

test('normalizer cannot relabel old data, invent a missing price or replace missing source fuel with a default',async t=>{
 for(const [name,change,code] of [
  ['old observed date',offer=>({...offer,updatedAt:'2020-01-01'}),'normalized_freshness'],
  ['wrong ID',offer=>({...offer,id:'green-999'}),'normalized_identity'],
  ['invented source price',offer=>({...offer,sourcePrice:74000}),'invented_price'],
  ['invented petrol',offer=>({...offer,fuel:'petrol'}),'normalized_unknown_fuel'],
 ])await t.test(name,async()=>{
  const f=await capture([lot(1,{priceInJapan:null,fuel:undefined})]);
  const stream=await openGreenNormalizedSource({...f.input,normalize:(...args)=>change(normalizeGreenCornerSaved(...args))});
  await assert.rejects(all(stream),new RegExp(code));assert.throws(()=>stream.getCompletion(),/not_exhausted/);
 });
});

test('stopping before full exhaustion cannot certify normalization completion',async()=>{
 const f=await capture([lot(1),lot(2)]),stream=await openGreenNormalizedSource(f.input);
 for await(const row of stream.rows){assert.equal(row.id,'green-1');break;}
 assert.throws(()=>stream.getCompletion(),/not_exhausted/);
});

test('a mutated retained raw page is rejected before calling the runtime normalizer',async()=>{
 const f=await capture([lot(1)]);let normalizations=0;
 const stream=await openGreenNormalizedSource({...f.input,normalize:(...args)=>{normalizations++;return normalizeGreenCornerSaved(...args);}});
 f.values.set(f.storage.root+'raw/green-stock/1.bin',Buffer.from('{}'));
 await assert.rejects(all(stream),/raw_missing_or_changed/);assert.equal(normalizations,0);
});
