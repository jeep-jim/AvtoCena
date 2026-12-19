import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryKey,facts} from '../scripts/catalog-next/inspect-georgia-43-pricing.mjs';
const root='catalog/market-rebuild/v1/georgia/runs/48038561152/1/generation/';
test('prior generation and file capability are both mandatory',()=>{
 const names=['GENERATION.json'],key=root+'files/GENERATION.json/0-'+'a'.repeat(64);
 assert.ok(galleryKey(root+'complete.json',names));assert.ok(galleryKey(key,names));
 for(const other of [root+'accepted.json',key+'?acl=',key.slice(0,-1),key.replace('48038561152','50369168866'),
  key.replace('GENERATION.json','details.sqlite'),key.replace('/0-','/../0-')])assert.equal(galleryKey(other,names),false);
});
test('audit samples retain zero mileage and unknown power, no source HTML or arbitrary strings',()=>{
 const sample=facts({year:2026,sourcePrice:34500,mileageKm:0,images:['private'],drive:'awd',fuel:'private',
  operational:{secret:'private'},sourceCurrency:'USD'});
 assert.equal(sample.mileageKm,0);assert.equal(sample.powerHp,null);assert.equal(sample.images,1);
 assert.equal(sample.usd,true);assert.equal(sample.drive,'awd');assert.equal(JSON.stringify(sample).includes('private'),false);
});
