import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {GEORGIA_RAW_ROW_KIND,normalizeGeorgiaSavedRow,georgiaStableOfferId,openGeorgiaNormalizedSource} from '../scripts/catalog-next/georgia-normalized-source.mjs';
import {stableOfferId} from '../apps/web/lib/catalog/storage.ts';
import {parseAutoPapaSavedPage,autoPapaSourceUrl} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),at='2026-12-05T19:00:00.000Z';
const exact=value=>({status:'exact',value,rawValues:[String(value)]}),missing=()=>({status:'missing',value:null,rawValues:[]});
function row(changes={}) {return {version:1,kind:GEORGIA_RAW_ROW_KIND,sourceId:'autopapa_georgia_open',sourceOfferId:'1234567',
  detailUrl:'https://autopapa.ge/en/usd/toyota/camry/1234567',listingStatus:'present',imageUrls:[],
  facts:{make:exact('Toyota'),model:exact('Camry'),title:exact('Toyota Camry'),year:exact(2015),sourcePrice:exact(10000),sourceCurrency:exact('USD')},...changes};}
function savedCard(km='144 000',body='sedan'){
  const layout='<div><div><h3><a href="/en/usd/toyota/camry/1234567">Toyota Camry</a><span>'+body+'</span></h3></div>'
    +'<ul><li><svg><path></path></svg>'+km+' K. km / <i>90 000 Miles</i></li><li>automatic</li></ul></div>';
  const html=autoPapaHtml({last:1,rows:[{id:'1234567',year:2021,price:10000}]}).replace('</article>',layout+'</article>');
  return parseAutoPapaSavedPage(Buffer.from(html),autoPapaSourceUrl(1)).items[0];
}
test('ordinary saved normalization retains primary kilometres and separate body badge without changing historical parser facts',()=>{
  const raw=savedCard(),before=JSON.stringify(raw),value=normalizeGeorgiaSavedRow(raw,at),offer=value.offer;
  assert.equal(raw.facts.mileageKm.status,'missing');assert.equal(raw.facts.bodyType.status,'missing');
  assert.equal(raw.facts.transmission.status,'missing');assert.equal(JSON.stringify(raw),before);
  assert.equal(offer.mileageKm,144000);assert.equal(offer.bodyType,'sedan');assert.equal(offer.transmission,'automatic');
  assert.equal(offer.drive,undefined);assert.equal(offer.operational.savedFieldEvidence.rawCardSha256,raw.rawCard.sha256);
  assert.deepEqual(offer.operational.semanticEvidence.mileageKm.rawValues,['144 000 K. km']);
  assert.equal(offer.operational.semanticEvidence.bodyType.witness.separateFromCanonicalTitleLink,true);
  assert.equal(offer.operational.semanticEvidence.mileageKm.witness.conversion,null);
  const baseline=normalizeGeorgiaSavedRow({...raw,rawCard:undefined},at).offer;
  for(const key of ['id','sourceId','sourceOfferId','make','model','year','sourcePrice','sourceCurrency','totalRub',
    'calculationStatus','powerHp','powerKw','engineCc','firstSeenAt','updatedAt','images'])assert.deepEqual(offer[key],baseline[key],key);
});
test('zero remains a real source mileage and parsed field evidence can survive the existing matching-baseline rule',()=>{
  const raw=savedCard('0'),offer=normalizeGeorgiaSavedRow(raw,at).offer;assert.equal(offer.mileageKm,0);
  const next=normalizeGeorgiaSavedRow({...raw,rawCard:undefined},'2026-12-06T19:00:00.000Z',{baselineOffer:offer});
  assert.equal(next.offer.mileageKm,0);assert.ok(next.preservation.fields.includes('mileageKm'));
  assert.deepEqual(next.offer.operational.semanticEvidence.mileageKm,offer.operational.semanticEvidence.mileageKm);
});
test('accepted exact source fields survive the next matching native source cycle without guesses',()=>{
  const raw=row(),baseline=structuredClone(normalizeGeorgiaSavedRow(raw,at).offer);
  Object.assign(baseline,{fuel:'petrol',powertrainKind:'combustion',transmission:'automatic',bodyType:'suv',drive:'awd'});
  Object.assign(baseline.operational.semanticEvidence,{
    fuel:exact('petrol'),transmission:exact('automatic'),bodyType:exact('suv'),drive:{status:'exact',value:'awd',rawValues:['Four-wheel drive']}
  });
  const next=normalizeGeorgiaSavedRow(raw,'2026-12-06T19:00:00.000Z',{baselineOffer:baseline});
  assert.deepEqual([next.offer.fuel,next.offer.powertrainKind,next.offer.transmission,next.offer.bodyType,next.offer.drive],
    ['petrol','combustion','automatic','suv','awd']);
  assert.deepEqual(next.offer.operational.semanticEvidence.drive,baseline.operational.semanticEvidence.drive);
  assert.ok(['fuel','transmission','bodyType','drive'].every(field=>next.preservation.fields.includes(field)));
  assert.ok(!next.reasons.includes('unknown_fuel'));

  const nonCanonical=structuredClone(baseline);
  nonCanonical.drive='4wd';nonCanonical.operational.semanticEvidence.drive=exact('4wd');
  const rejected=normalizeGeorgiaSavedRow(raw,'2026-12-06T19:00:00.000Z',{baselineOffer:nonCanonical});
  assert.equal(rejected.offer.drive,undefined);
  assert.ok(!rejected.preservation.fields.includes('drive'));
});
test('existing exact specifications and power facts retain their values when a supplemental saved card conflicts',()=>{
  const raw=structuredClone(savedCard());Object.assign(raw.facts,{mileageKm:exact(9000),bodyType:exact('suv'),
    transmission:exact('manual'),powerHp:exact(160)});const before=JSON.stringify(raw),offer=normalizeGeorgiaSavedRow(raw,at).offer;
  assert.equal(offer.mileageKm,9000);assert.equal(offer.bodyType,'suv');assert.equal(offer.transmission,'manual');
  assert.equal(offer.powerHp,160);assert.deepEqual(offer.operational.semanticEvidence.powerHp,raw.facts.powerHp);
  assert.equal(offer.operational.savedFieldEvidence,undefined);assert.equal(JSON.stringify(raw),before);
});
test('supplemental saved fields retain the existing exact matching-baseline precedence without changing fresh parser facts',()=>{
  const raw=savedCard('20'),baseline=structuredClone(normalizeGeorgiaSavedRow({...raw,rawCard:undefined},at).offer);
  baseline.mileageKm=70000;baseline.operational.semanticEvidence.mileageKm=exact(70000);
  const result=normalizeGeorgiaSavedRow(raw,at,{baselineOffer:baseline});
  assert.equal(result.offer.mileageKm,70000);assert.ok(result.preservation.fields.includes('mileageKm'));
  assert.deepEqual(result.offer.operational.semanticEvidence.mileageKm,baseline.operational.semanticEvidence.mileageKm);
  assert.equal(result.offer.operational.savedFieldEvidence.fields.mileageKm,undefined);
  const fresh=structuredClone(raw);fresh.facts.mileageKm=exact(20000);
  assert.equal(normalizeGeorgiaSavedRow(fresh,at,{baselineOffer:baseline}).offer.mileageKm,20000);
});
test('ambiguous saved measurements and unproven body aliases remain unknown during ordinary normalization',()=>{
  const offer=normalizeGeorgiaSavedRow(savedCard('12,345','crossover'),at).offer;
  assert.equal(offer.mileageKm,undefined);assert.equal(offer.bodyType,undefined);assert.equal(offer.transmission,undefined);
  assert.equal(offer.operational.savedFieldEvidence,undefined);
  const foreign=row({sourceId:'myauto_georgia_list',detailUrl:'https://myauto.ge/en/pr/1234567',rawCard:{unrelated:true}});
  assert.equal(normalizeGeorgiaSavedRow(foreign,at).offer.mileageKm,undefined);
});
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
