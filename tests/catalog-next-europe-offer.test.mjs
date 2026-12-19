import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {normalizeSavedEuropeOffer,europeOfferId} from '../scripts/catalog-next/europe-offer.mjs';
import {europeSyntheticRow} from './fixtures/catalog-next-europe-generation-fixture.mjs';

const observedAt='2026-12-09T06:00:00.000Z';
const normalize=extra=>normalizeSavedEuropeOffer(europeSyntheticRow('000012',extra),observedAt);

test('paid mobile.de identity matches the existing stable mobile_de_open ID, including lexical IDs',()=>{
  const offer=normalize({year:2022,price_eur:'14995',price_eur_nt:'12601'});
  assert.equal(offer.id,createHash('sha256').update('mobile_de_open:000012').digest('hex').slice(0,24));
  assert.equal(offer.sourceId,'mobile_de_open');assert.equal(offer.sourceOfferId,'000012');
  assert.notEqual(offer.id,europeOfferId('12'));assert.equal(offer.operational.provider,'auto_api_mobilede');
  assert.equal(offer.sourcePrice,14995);assert.equal(offer.sourceCurrency,'EUR');
});

test('supplier cubic centimetres and horsepower are retained exactly; rounded litres do not override cc',()=>{
  const offer=normalize({displacement_orig:'1498',displacement:'1.5',horse_power:'150',engine_type:'petrol'});
  assert.equal(offer.engineCc,1498);assert.equal(offer.powerHp,150);assert.equal(offer.powertrainKind,'combustion');
  assert.equal(offer.operational.semanticEvidence.engineCc.source,'auto_api_mobilede:displacement_orig');
  assert.equal(offer.operational.semanticEvidence.powerHp.status,'exact');assert.equal(offer.powerDataConfidence,'source_exact');
  assert.equal(normalize({displacement_orig:'',displacement:'1.5'}).engineCc,1500);
});

test('no year, engine, power, mileage, price or photograph admission restriction is added',()=>{
  const offer=normalize({year:1900,horse_power:'900',displacement_orig:'9000',km_age:'999999',price_eur:null,image_urls:'[]'});
  assert.equal(offer.year,1900);assert.equal(offer.powerHp,900);assert.equal(offer.engineCc,9000);
  assert.equal(offer.mileageKm,999999);assert.equal(offer.sourcePrice,undefined);assert.deepEqual(offer.images,[]);
  assert.equal(offer.status,'active');assert.equal(offer.calculationStatus,'needs_data');
});

test('the supplier publication date reaches the operational projection field unchanged and invalid dates remain absent',()=>{
  const published='2026-12-08T14:05:06+01:00',offer=normalize({mobilede_created_at:published});
  assert.equal(offer.sourcePublishedAt,published);assert.equal(offer.operational.sourcePublishedAt,published);
  assert.equal(offer.firstSeenAt,observedAt);assert.equal(offer.updatedAt,observedAt);
  for(const mobilede_created_at of [undefined,'','not a date']){
    const invalid=normalize({mobilede_created_at});
    assert.equal(Object.hasOwn(invalid,'sourcePublishedAt'),false);
    assert.equal(Object.hasOwn(invalid.operational,'sourcePublishedAt'),false);
  }
});

test('unknown inputs never acquire a model year, manufacture date or certified electric power',()=>{
  const offer=normalize({year:'',first_registration:'04/2022',horse_power:'',displacement_orig:'',displacement:''});
  assert.equal(offer.year,0);assert.equal(offer.engineCc,undefined);assert.equal(offer.powerHp,undefined);
  for (const name of ['productionDate','productionMonth','yearMonth','powerKw','utilizationPowerKw','power30MinKw'])
    assert.equal(offer[name],undefined);
  assert.equal(offer.operational.firstRegistration,'04/2022');
  assert.equal(offer.operational.semanticEvidence.year.status,'missing');
  const electric=normalize({engine_type:'electric',full_fuel_type:'electric',horse_power:'11',displacement_orig:'999'});
  assert.equal(electric.engineCc,undefined);assert.equal(electric.powerHp,11);assert.equal(electric.powertrainKind,'electric');
  assert.equal(electric.utilizationPowerKw,undefined);assert.equal(electric.operational.semanticEvidence.certifiedPower.status,'missing');
});

test('all supplier image_urls objects survive decoding, without a gallery count cap or size rewrite',()=>{
  const urls=Array.from({length:73},(_,i)=>'https://img.classistatic.de/api/v1/mo-prod/images/synthetic-'+i+'?rule=mo-1024');
  const image_urls=JSON.stringify(urls.map(url=>({url})));
  const offer=normalize({image_urls});assert.deepEqual(offer.images.map(row=>row.url),urls);
  assert.equal(offer.operational.galleryImageCount,73);assert.equal(offer.operational.galleryVerified,true);
  assert.deepEqual(normalize({image_urls:[{url:urls[0]},urls[1],{url:urls[0]}]}).images.map(row=>row.url),urls.slice(0,2));
});

test('invalid photo schemes and credentials are not rendered; valid provider photos remain',()=>{
  const good='https://img.classistatic.de/api/v1/mo-prod/images/synthetic?rule=mo-1024';
  const offer=normalize({image_urls:JSON.stringify([{url:'javascript:alert(1)'},{url:'https://other.example/photo.jpg'},
    {url:'https://user:pass@img.classistatic.de/image.jpg'},{url:good}])});
  assert.deepEqual(offer.images.map(row=>row.url),[good]);
});

test('cross-listing URLs, foreign currency and mismatched identities cannot be silently normalized',()=>{
  for (const extra of [{inner_id:'2'},{url:'https://suchen.mobile.de/auto-inserat/synthetic/2.html'},
    {url:'https://other.example/000012.html'},{currency:'USD'}])
    assert.throws(()=>normalize(extra),/^Error: europe_offer_/);
  assert.equal(normalize({url:''}).operational.sourceUrl,'https://suchen.mobile.de/fahrzeuge/details.html?id=000012');
});

test('verified same-ID supplier section paths produce the fixed canonical details route without changing vehicle data',()=>{
  const base=normalize({year:1900,horse_power:900,price_eur:null});
  // lkw-inserat was observed in the verified source. The other path is an
  // explicitly synthetic unspecified section, not an inferred supplier route.
  for(const route of ['lkw-inserat','synthetic-unspecified-section']){
    const url='https://suchen.mobile.de/'+route+'/synthetic/000012.html?synthetic_tracking=discarded';
    const offer=normalize({url,year:1900,horse_power:900,price_eur:null});
    assert.equal(offer.operational.sourceUrl,'https://suchen.mobile.de/fahrzeuge/details.html?id=000012');
    assert.deepEqual({...offer,operational:{...offer.operational,sourceUrl:base.operational.sourceUrl}},base);
    assert.equal(offer.sourceOfferId,'000012');assert.equal(offer.status,'active');
  }
});

test('previously supported auto-inserat and details URLs keep their original normalized value',()=>{
  for(const url of ['https://suchen.mobile.de/auto-inserat/synthetic/000012.html?lang=de',
    'https://suchen.mobile.de/fahrzeuge/details.html?id=000012&lang=de'])
    assert.equal(normalize({url}).operational.sourceUrl,url);
});

test('section canonicalization requires the exact trusted origin, literal same-ID suffix and no ambiguous query ID',()=>{
  const path='/synthetic-unspecified-section/synthetic/000012.html';
  for(const url of [
    'http://suchen.mobile.de'+path,
    'https://www.mobile.de'+path,
    'https://suchen.mobile.de.other.invalid'+path,
    'https://suchen.mobile.de:444'+path,
    'https://user@suchen.mobile.de'+path,
    'https://user:password@suchen.mobile.de'+path,
    'https://suchen.mobile.de'+path+'#fragment',
    'https://suchen.mobile.de'+path+'?id=000012',
    'https://suchen.mobile.de'+path+'?id=2',
    'https://suchen.mobile.de'+path+'?id=',
    'https://suchen.mobile.de'+path.replace('000012.html','2.html'),
    'https://suchen.mobile.de'+path.replace('000012.html','12.html'),
    'https://suchen.mobile.de'+path.replace('000012.html','%30%30%30%30%31%32.html'),
    'https://suchen.mobile.de'+path+'/',
    'https://suchen.mobile.de'+path.replace('.html',''),
    'javascript:synthetic',
  ])assert.throws(()=>normalize({url}),/^Error: europe_offer_source_url$/);
});

test('the new section route does not conceal subsequent currency, observed-time or primary identity failures',()=>{
  const url='https://suchen.mobile.de/lkw-inserat/synthetic/000012.html';
  assert.throws(()=>normalize({url,currency:'GBP'}),/^Error: europe_offer_currency$/);
  assert.throws(()=>normalize({url,currency:'USD'}),/^Error: europe_offer_currency$/);
  assert.throws(()=>normalizeSavedEuropeOffer(europeSyntheticRow('000012',{url}),'invalid'),/^Error: europe_offer_observed_at$/);
  assert.throws(()=>normalize({url,inner_id:'2'}),/^Error: europe_offer_identity$/);
  assert.equal(normalize({url,currency:'EUR',price_eur:'14995'}).sourcePrice,14995);
});

test('paid feed drive disagreements cannot be resolved by option order or a title badge',()=>{
 const mixed=normalize({drive_type:'Rear-wheel drive',options:['Four-wheel drive'],title:'quattro'});
 assert.equal(mixed.drive,undefined);
 assert.equal(normalize({drive_type:'FWD / AWD',options:[]}).operational.semanticEvidence.drive.status,'conflict');
 assert.equal(normalize({drive_type:'2WD',options:['RWD']}).drive,'rwd');
 assert.equal(mixed.operational.semanticEvidence.drive.status,'conflict');
 assert.equal(normalize({drive_type:'2WD',options:[],title:'xDrive'}).drive,undefined);
 assert.equal(normalize({drive_type:'2WD',options:['Rear wheel drive']}).drive,'rwd');
 assert.equal(normalize({drive_type:'2WD',options:['Four-wheel drive']}).drive,undefined);
 assert.equal(normalize({drive_type:'',options:['Front wheel drive','Rear wheel drive']}).drive,undefined);
 assert.equal(normalize({drive_type:'Задний',options:[]}).drive,'rwd');
 assert.equal(normalize({drive_type:'Передний',options:['Front-wheel drive']}).drive,'fwd');
 assert.equal(normalize({drive_type:'AWD',options:'["Four-wheel drive"]'}).drive,'awd');
});

test('decorated 2WD and typographic 4×2 do not turn into front drive or a title-based AWD claim',()=>{
 for(const drive_type of ['2WD (4x2)','2WD (standard)','4×2','2-WD','两驱版']){
  const row=normalize({drive_type,options:[],title:'4MATIC'});
  assert.equal(row.drive,undefined,drive_type);
  assert.equal(row.operational.semanticEvidence.drive.status,'ambiguous',drive_type);
 }
 assert.equal(normalize({drive_type:'2WD (rear wheel drive)',options:[]}).drive,'rwd');
});

test('drive alternatives inside one option and structured labels cannot hide an axle conflict',()=>{
 for(const [drive_type,options] of [['', ['FWD / AWD']],['AWD (rear wheel drive)',[]],
  ['2WD (standard)',['Four-wheel drive']],['后驱',['Front wheel drive']],['', '["Rear wheel drive / AWD"]']]){
  const row=normalize({drive_type,options,title:'quattro'});
  assert.equal(row.drive,undefined,JSON.stringify([drive_type,options]));
  assert.equal(row.operational.semanticEvidence.drive.status,'conflict');
 }
 assert.equal(normalize({drive_type:'rwd',options:['All-wheel steering','AWD warning light']}).drive,'rwd');
});
