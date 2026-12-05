import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {GEORGIA_RAW_ROW_KIND,normalizeGeorgiaSavedRow,georgiaStableOfferId,openGeorgiaNormalizedSource} from '../scripts/catalog-next/georgia-normalized-source.mjs';
import {stableOfferId} from '../apps/web/lib/catalog/storage.ts';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),at='2026-12-05T19:00:00.000Z';
const exact=value=>({status:'exact',value,rawValues:[String(value)]}),missing=()=>({status:'missing',value:null,rawValues:[]});
function row(changes={}) {return {version:1,kind:GEORGIA_RAW_ROW_KIND,sourceId:'autopapa_georgia_open',sourceOfferId:'1234567',
  detailUrl:'https://autopapa.ge/en/usd/toyota/camry/1234567',listingStatus:'present',imageUrls:[],
  facts:{make:exact('Toyota'),model:exact('Camry'),title:exact('Toyota Camry'),year:exact(2015),sourcePrice:exact(10000),sourceCurrency:exact('USD')},...changes};}
test('preserves canonical IDs, known 2014/2015/2019/2020 years and every unknown year row without admission',()=>{
  for(const year of [2014,2015,2019,2020,null]) {
    const raw=row();raw.facts.year=year===null?missing():exact(year);const value=normalizeGeorgiaSavedRow(raw,at);
    assert.equal(value.offer.year,year);assert.equal(value.id,stableOfferId(raw.sourceId,raw.sourceOfferId));
    assert.equal(value.offer.updatedAt,at);assert.equal(value.offer.totalRub,null);assert.equal(value.offer.calculationStatus,'needs_data');
    if(year===null)assert.ok(value.reasons.includes('unknown_year'));if(year===2014)assert.ok(value.reasons.includes('below_owner_year_scope'));
  }
  const raw=row(),first=normalizeGeorgiaSavedRow(raw,at),later=normalizeGeorgiaSavedRow(raw,'2027-01-01T00:00:00.000Z');
  assert.equal(first.offer.year,2015);assert.equal(later.offer.year,2015);
});
test('price/photo/engine/power limits never discard raw cars or trim valid observed photo count',()=>{
  for(const price of [1,499,5000001,9999999999]) {
    const raw=row();raw.facts.sourcePrice=exact(price);raw.facts.engineCc=exact(12000);raw.facts.powerHp=exact(3500);
    raw.imageUrls=Array.from({length:47},(_,i)=>'https://autopapa.ge/photos/'+i+'.jpg');
    const value=normalizeGeorgiaSavedRow(raw,at);assert.equal(value.offer.sourcePrice,price);assert.equal(value.offer.engineCc,12000);
    assert.equal(value.offer.powerHp,3500);assert.equal(value.offer.images.length,47);assert.equal(value.offer.powerDataConfidence,'source_exact');
    assert.equal(value.offer.sellerPriceRub,undefined);assert.equal(value.offer.calculationSnapshot,undefined);
  }
});
test('unknown price/currency/fuel/power/photo remains explicit; no legacy defaults or source publication date invented',()=>{
  const raw=row();raw.facts.sourcePrice=missing();raw.facts.sourceCurrency=missing();raw.facts.fuel=missing();
  const value=normalizeGeorgiaSavedRow(raw,at);assert.equal(value.disposition,'unpriced');assert.equal(value.offer.sourcePrice,null);
  assert.equal(value.offer.sourceCurrency,null);assert.equal(value.offer.fuel,undefined);assert.equal(value.offer.powerHp,undefined);
  assert.equal(value.offer.engineCc,undefined);assert.equal(value.offer.powertrainKind,'unknown');assert.equal(value.offer.images.length,0);
  assert.equal(value.offer.operational.fuelDefaultBlocked,true);assert.equal(value.offer.operational.sourcePublishedAt,undefined);
  assert.ok(value.reasons.includes('unknown_source_price'));assert.ok(value.reasons.includes('unknown_currency'));
  raw.facts.sourceCurrency=exact('XXX');raw.facts.sourcePrice=exact(10000);assert.equal(normalizeGeorgiaSavedRow(raw,at).offer.sourcePrice,null);
});
test('invalid, conflicting and future facts remain raw, never rescued from titles or a different baseline vehicle',()=>{
  const raw=row();raw.facts.year=exact(2099);raw.facts.title=exact('Toyota Camry 2020 petrol 250 hp');raw.facts.powerHp={status:'conflict',value:null,rawValues:['200','300']};
  const baseline=normalizeGeorgiaSavedRow(row(),at).offer,original=JSON.stringify(raw);
  const value=normalizeGeorgiaSavedRow(raw,at,{baselineOffer:{...baseline,year:2020,sourcePrice:999,powerHp:250}});
  assert.equal(value.offer.year,null);assert.equal(value.offer.powerHp,undefined);assert.equal(value.offer.fuel,undefined);
  assert.equal(value.preservation.baselineMatched,false);assert.equal(JSON.stringify(raw),original);
  assert.equal(value.offer.sourcePrice,10000);
});
test('verified matching baseline can retain exact specifications/photos/firstSeen but never old source price or undocumented power',()=>{
  const raw=row(),old=structuredClone(normalizeGeorgiaSavedRow(raw,at).offer);old.sourcePrice=999;old.firstSeenAt='2026-11-01';old.powerHp=250;
  old.engineCc=2500;old.operational.semanticEvidence.engineCc=exact(2500);old.images=[{id:'a'.repeat(64),url:'/api/catalog/images/'+'a'.repeat(64)}];
  const value=normalizeGeorgiaSavedRow(raw,at,{baselineOffer:old});assert.equal(value.offer.sourcePrice,10000);assert.equal(value.offer.powerHp,undefined);
  assert.equal(value.offer.engineCc,2500);assert.equal(value.offer.firstSeenAt,'2026-11-01');assert.equal(value.offer.images.length,1);
  assert.equal(value.preservation.baselineMatched,true);
  const unknown=row();unknown.facts.year=missing();const kept=normalizeGeorgiaSavedRow(unknown,at,{baselineOffer:old});
  assert.equal(kept.offer.year,null);assert.equal(kept.offer.engineCc,undefined);assert.equal(kept.offer.images.length,0);
});
test('native IDs stay distinct per provider and foreign detail binding or fabricated exact fact is rejected',()=>{
  assert.notEqual(georgiaStableOfferId('autopapa_georgia_open','1234567'),georgiaStableOfferId('myauto_georgia_list','1234567'));
  assert.throws(()=>normalizeGeorgiaSavedRow(row({detailUrl:'https://autopapa.ge/en/usd/toyota/camry/9999999'}),at),/detail_binding/);
  const raw=row();raw.facts.year={status:'exact',value:2015,rawValues:[]};assert.throws(()=>normalizeGeorgiaSavedRow(raw,at),/fact/);
});
function opened(rows) {
  const identity={runId:'910',attempt:'1',revision:'a'.repeat(40)},root='catalog/market-rebuild/v1/georgia/runs/910/1/source/',sha='b'.repeat(64);
  return {identity,storage:{root},expectedCollectionSha256:sha,baseline:null,openSource:async()=>({market:'georgia',identity,
    sourceObservedAt:at,sourceFinishedAt:at,sourceCount:rows.length,captureComplete:true,marketCoverageComplete:false,
    providers:[{sourceId:'autopapa_georgia_open',status:'captured_complete',sourceCount:rows.length},
      {sourceId:'myauto_georgia_list',status:'not_collected',sourceCount:null}],collection:{sha256:sha},
    pages:(async function*(){yield {sourceId:'autopapa_georgia_open',pageNumber:1,receivedAt:at,receiptSha256:'c'.repeat(64),
      rawPin:{key:root+'raw/autopapa-list/1.bin',bytes:123,sha256:'d'.repeat(64)},items:rows};})()})};
}
test('normalization is exhaustive, pinned to raw and receipts, and incomplete provider does not become a complete empty source',async()=>{
  const a=row(),b=row({sourceOfferId:'1234568',detailUrl:'https://autopapa.ge/en/usd/toyota/camry/1234568'});b.facts={...b.facts,year:missing(),sourcePrice:missing()};
  const input=opened([a,b]),value=await openGeorgiaNormalizedSource(input);assert.throws(()=>value.getCompletion(),/not_exhausted/);
  const items=[];for await(const item of value.rows)items.push(item);
  assert.equal(items.length,2);assert.equal(items[0].rawRef.rawRowSha256,hash(JSON.stringify(a)));
  assert.equal(items[1].offer.year,null);assert.equal(items[1].disposition,'unpriced');assert.equal(value.marketCoverageComplete,false);
  assert.equal(value.providers[1].sourceCount,null);const complete=value.getCompletion();
  assert.equal(complete.rows,2);assert.equal(complete.sourcePriceKnown,1);assert.equal(complete.unpriced,1);assert.equal(complete.unknownYear,1);
  assert.equal(complete.publicationAuthority,false);assert.equal(complete.withdrawalAuthority,false);
});
test('baseline digest, duplicate canonical IDs and incomplete iteration cannot certify normalization completion',async()=>{
  const input=opened([row()]);await assert.rejects(openGeorgiaNormalizedSource({...input,baseline:{bytes:Buffer.from('{}'),expectedSha256:'f'.repeat(64)}}),/baseline_digest/);
  const duplicate=await openGeorgiaNormalizedSource(opened([row(),row()]));await assert.rejects(async()=>{for await(const item of duplicate.rows)void item;},/duplicate_id/);
  assert.throws(()=>duplicate.getCompletion(),/not_exhausted/);
  const partial=await openGeorgiaNormalizedSource(opened([row()]));await partial.rows.next();await partial.rows.return();assert.throws(()=>partial.getCompletion(),/not_exhausted/);
});
