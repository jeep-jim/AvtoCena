import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {attachKoreaSavedPhotos} from '../scripts/catalog-next/korea-offer-photos.mjs';

const id='41000001';
const offer=()=>({id:'synthetic-offer',market:'korea',sourceId:'encar_direct',sourceOfferId:id,images:[],
  operational:{provider:'auto_api_encar',exactDetail:true,detailIdentityVerified:true,sourcePower:{preserved:true}}});
const cover=`https://ci.encar.com/carpicture04/pic4100/${id}_001.jpg`;
const second=`https://ci.encar.com/carpicture04/pic4100/${id}_002.jpg`;
const invalid=[`http://ci.encar.com/${id}_1.jpg`,`https://other.example/${id}_1.jpg`,
  `https://ci.encar.com.evil.example/${id}_1.jpg`,`https://ci.encar.com@evil.example/${id}_1.jpg`,
  `https://user:password@ci.encar.com/${id}_1.jpg`,`https://ci.encar.com/41000002_1.jpg`,
  `https://ci.encar.com/${id}0_1.jpg`,`https://ci.encar.com/${id}.jpg`,
  `https://ci.encar.com/path/${id}_1.jpg/foreign.jpg`,'not-a-url',null,42];

test('saved Korea photos retain the exact working paid-restorer host, vehicle identity, source order and evidence rules',()=>{
  const data={inner_id:id,photos:[cover,cover,...invalid,second]},before=structuredClone(data),actual=offer();
  assert.equal(attachKoreaSavedPhotos(actual,data),actual);
  assert.deepEqual(actual.images.map(row=>row.url),[cover,second]);
  assert.deepEqual(actual.images.map(({url,...metadata})=>metadata),Array(2).fill({id:'',objectKey:'',checksum:'',size:0,mimeType:'image/jpeg'}));
  assert.equal(actual.operational.photoIdentityVerified,true);assert.equal(actual.operational.exactPhotos,true);
  assert.equal(actual.operational.galleryImageCount,2);assert.deepEqual(actual.operational.sourcePower,{preserved:true});
  assert.deepEqual(data,before,'source evidence is not rewritten');
  // Execute the actual old restorer's bounded mapping block, rather than
  // restating its expected behavior in a second implementation.
  const old=fs.readFileSync(new URL('../scripts/catalog-restore-encar-snapshot.mjs',import.meta.url),'utf8');
  const from=old.indexOf('    offer.images = [...new Set(Array.isArray(d.photos)'),to=old.indexOf('    independentInput.recordOffer(row, offer);',from);
  assert(from>=0&&to>from);const legacy=offer();
  new Function('offer','d','id',old.slice(from,to))(legacy,data,id);
  assert.deepEqual(actual,legacy);
});

test('missing, invalid-only and unrelated fields remain no photo; non-string URL coercion is never used',()=>{
  for(const photos of [undefined,null,[],{},invalid]){
    const value=offer();attachKoreaSavedPhotos(value,{inner_id:id,photos,images:[cover],photo:cover});
    assert.deepEqual(value.images,[]);assert.equal(value.operational.exactPhotos,false);
    assert.equal(value.operational.photoIdentityVerified,false);assert.equal(value.operational.galleryImageCount,0);
  }
  let coerced=false;const value=offer();
  attachKoreaSavedPhotos(value,{inner_id:id,photos:[{toString(){coerced=true;return cover;}}]});
  assert.equal(coerced,false);assert.deepEqual(value.images,[]);
});

test('another market, source, provider or vehicle cannot acquire paid Korea photo evidence',()=>{
  for(const change of [{market:'china'},{sourceId:'other'},{sourceOfferId:'41000002'},
    {operational:{provider:'other'}}]){
    const value={...offer(),...change},before=structuredClone(value);
    assert.throws(()=>attachKoreaSavedPhotos(value,{inner_id:id,photos:[cover]}),/photo_identity/);
    assert.deepEqual(value,before);
  }
});
