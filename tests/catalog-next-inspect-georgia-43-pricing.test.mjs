import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryKey,facts,readPinnedPredecessor,pricingReview,freshSource} from '../scripts/catalog-next/inspect-georgia-43-pricing.mjs';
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

test('verify bucket privacy before each accepted pointer read, fail closed on an unverified bucket',async()=>{
 const calls=[];
 const storage={
  assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
  read:async key=>{calls.push(key);return {found:false,etag:null,data:null};}
 };
 for(let attempt=0;attempt<2;attempt++)await assert.rejects(readPinnedPredecessor(storage),/georgia_dry_predecessor/);
 assert.deepEqual(calls,['privacy','catalog/market-rebuild/v1/georgia/accepted.json',
  'privacy','catalog/market-rebuild/v1/georgia/accepted.json']);
 storage.assertPrivateBucket=async()=>({verified:false});
 await assert.rejects(readPinnedPredecessor(storage),/georgia_dry_privacy/);
 assert.equal(calls.length,4);
});

test('only fixed stage and field names can leave the isolated worker audit',()=>{
 const row={operational:{powerSanity:{rejected:true},fuelDefaultBlocked:true,georgiaPricingReview:{
  saved_scenario:['powerHp','powerHp','private'],knowledge:['scenarioEvidence','engineCc'],private:['fuel'],business:'powerHp'}}};
 assert.deepEqual(pricingReview(row),['saved_scenario.powerHp','knowledge.engineCc','knowledge.scenarioEvidence','safety.powerRejected','safety.fuelBlocked']);
 assert.deepEqual(pricingReview({}),[]);
});
test('source age uses observation, never the start time of a later pricing check',()=>{
 const at=Date.parse('2026-12-19T06:03:54.634Z');
 assert.equal(freshSource(at-1),false);
 assert.equal(freshSource(at),true);
 assert.equal(freshSource(at+48*3600000-1),true);
 assert.equal(freshSource(at+48*3600000),false);
});
