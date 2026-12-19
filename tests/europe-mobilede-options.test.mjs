import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSavedEuropeOffer} from '../scripts/catalog-next/europe-offer.mjs';

function offer(fields) {
  const inner_id = '123456';
  return normalizeSavedEuropeOffer({inner_id,data:{inner_id,...fields}},'2026-12-19T00:00:00Z');
}

test('mobile.de options and explicit drive take precedence over title', () => {
  for (const [label,drive] of [['Four-wheel drive','awd'],['Front wheel drive','fwd'],['Rear wheel drive','rwd']]) {
    for (const options of [[label],JSON.stringify(['ABS',label])])
      assert.equal(offer({options,title:'4Matic'}).drive,drive);
  }
  assert.equal(offer({drive_type:'RWD',title:'4Motion'}).drive,'rwd');
  assert.equal(offer({options:['Rear wheel drive','Four-wheel drive']}).drive,undefined);
});

test('mobile.de fallback uses model and title markers only', () => {
  for (const sub_title of ['4x4','Quattro','xDrive30d','xDrive','4MATIC+','4Motion'])
    assert.equal(offer({options:'[',sub_title}).drive,'awd');
  assert.equal(offer({title:'Quattroporte',description:'4x4'}).drive,undefined);
});

test('mobile.de preserves high power and JSON gallery links', () => {
  const urls = [1,2,3].map(i => 'https://img.classistatic.de/api/v1/mo-prod/images/'+i+'?rule=mo-1024.jpg');
  const car = offer({horse_power:'585',image_urls:JSON.stringify(urls.map(url=>({url})))});
  assert.equal(car.powerHp,585);
  assert.deepEqual(car.images.map(image=>image.url),urls);
});
