import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAutoPapaSavedPage,autoPapaSourceUrl} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {normalizeGeorgiaSavedRow} from '../scripts/catalog-next/georgia-normalized-source-v2.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const at='2026-12-19T06:03:54.634Z';
const url='https://autopapa.ge/en/usd/chevrolet/trailblazer/900410';
function fixture(drives=[],extra='1.3 l petrol'){
 const html=autoPapaHtml({last:1,rows:[{id:'900410',year:2022,price:16500,extra}],
  jsonRows:drives.map(driveWheelConfiguration=>({'@type':'Car',url,driveWheelConfiguration}))})
  .replaceAll('/toyota/camry/','/chevrolet/trailblazer/').replaceAll('Toyota Camry','Chevrolet Trailblazer');
 return parseAutoPapaSavedPage(Buffer.from(html),autoPapaSourceUrl(1)).items[0];
}
const normalize=(raw,baselineOffer=null)=>normalizeGeorgiaSavedRow(raw,at,{baselineOffer}).offer;
const exact=value=>({status:'exact',value,rawValues:[String(value)]});
test('900410 fixture preserves the litre label without claiming an exact displacement or power',()=>{
 const raw=fixture(),before=JSON.stringify(raw),offer=normalize(raw);
 assert.equal(raw.facts.engineCc.value,1300);assert.equal(offer.engineCc,undefined);
 assert.deepEqual(offer.operational.semanticEvidence.engineCc,{status:'ambiguous',value:null,
  rawValues:['1.3 l'],source:'autopapa_listing_card_engine'});
 assert.equal(offer.sourcePrice,16500);assert.equal(offer.fuel,'petrol');
 assert.equal(offer.powerHp,undefined);assert.equal(offer.drive,undefined);
 assert.equal(JSON.stringify(raw),before);
 raw.facts.engineCc=exact(1332);assert.equal(normalize(raw).engineCc,1332);
});
test('structured drive requires one consistent vehicle-bound value',()=>{
 assert.equal(normalize(fixture(['https://schema.org/FourWheelDriveConfiguration'])).drive,'awd');
 assert.equal(normalize(fixture(['FrontWheelDriveConfiguration'])).drive,'fwd');
 const conflict=normalize(fixture(['FrontWheelDriveConfiguration','RearWheelDriveConfiguration']));
 assert.equal(conflict.drive,undefined);assert.equal(conflict.operational.semanticEvidence.drive.status,'conflict');
 const wrong=fixture(['FourWheelDriveConfiguration']);wrong.rawCard.structured[0].url=url+'1';
 assert.equal(normalize(wrong).drive,undefined);
 assert.equal(normalize(fixture(['unknown'])).drive,undefined);
});
test('prior power and engine facts cannot erase conflicts or mix measurements from different dates',()=>{
 const raw=fixture([],'petrol'),old=structuredClone(normalize(raw));
 old.powerHp=150;old.engineCc=1500;old.sourcePrice=1;
 Object.assign(old.operational.semanticEvidence,{powerHp:exact(150),engineCc:exact(1500)});
 assert.equal(normalize(raw,old).powerHp,150);
 raw.facts.powerKw=exact(90);const newer=normalize(raw,old);
 assert.equal(newer.powerKw,90);assert.equal(newer.powerHp,undefined);assert.equal(newer.sourcePrice,16500);
 raw.facts.engineCc={status:'conflict',value:null,rawValues:['1500','1600']};
 assert.equal(normalize(raw,old).engineCc,undefined);
 assert.equal(normalize(fixture(),old).engineCc,undefined);
});
test('MyAuto preserves an exact volume but cannot replace a fresh ambiguous label with an old value',()=>{
 const raw={...fixture([],'petrol'),sourceId:'myauto_georgia_list',detailUrl:'https://myauto.ge/en/pr/900410'};
 delete raw.rawCard;
 raw.facts.engineCc=exact(1998);const old=normalize(raw);
 assert.equal(old.engineCc,1998);
 raw.facts.engineCc={status:'ambiguous',value:null,rawValues:['engine_volume=2']};
 const next=normalize(raw,old);assert.equal(next.engineCc,undefined);
 assert.equal(next.operational.semanticEvidence.engineCc.status,'ambiguous');
});

const currentCard=(values,gear='Automatic')=>fixture([],'petrol</p><ul>'+
 values.map(v=>'<li>'+v+' K. km</li>').join('')+'<li>'+gear+'</li></ul><p>');
test('current AutoPapa km, including zero, take precedence over an older exact odometer',()=>{
 const old=normalizeGeorgiaSavedRow(currentCard(['19 000']),'2026-12-06T10:42:25.698Z').offer;
 assert.equal(old.mileageKm,19000);
 for(const value of [20800,0]){
  const raw=currentCard([String(value)]),before=JSON.stringify(raw);
  const {offer,preservation}=normalizeGeorgiaSavedRow(raw,at,{baselineOffer:old});
  assert.equal(offer.mileageKm,value);
  assert.equal(offer.operational.semanticEvidence.mileageKm.savedCardSha256,raw.rawCard.sha256);
  assert.equal(preservation.fields.includes('mileageKm'),false);
  assert.equal(offer.firstSeenAt,old.firstSeenAt);
  assert.equal(JSON.stringify(raw),before);
 }
});
test('conflicting current odometers cannot be hidden by a previous value',()=>{
 const old=normalize(currentCard(['19 000']));
 const current=normalize(currentCard(['20 800','21 200']),old);
 assert.equal(current.mileageKm,undefined);
 assert.equal(current.operational.semanticEvidence.mileageKm.status,'conflict');
 const missing=normalize(fixture(),old);
 assert.equal(missing.mileageKm,19000);
});
test('current transmission blocks inheritance of an incompatible historical engine',()=>{
 const old=structuredClone(normalize(currentCard(['19 000'],'Manual')));
 old.powerHp=155;old.engineCc=1332;
 Object.assign(old.operational.semanticEvidence,{powerHp:exact(155),engineCc:exact(1332)});
 const current=normalize(currentCard(['20 800']),old);
 assert.equal(current.transmission,'automatic');
 assert.equal(current.powerHp,undefined);
 assert.equal(current.engineCc,undefined);
});
test('the existing structured measurement stays primary and ambiguous new markup cannot revive archived km',()=>{
 const old=normalize(currentCard(['19 000']));
 const raw=currentCard(['20 800']);raw.facts.mileageKm=exact(21000);
 assert.equal(normalize(raw,old).mileageKm,21000);
 const uncertain=normalize(currentCard(['not-a-number']),old);
 assert.equal(uncertain.mileageKm,undefined);
 assert.equal(uncertain.operational.semanticEvidence.mileageKm.status,'ambiguous');
});
