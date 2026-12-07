import test from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {middleware} from '../apps/web/middleware';
test('an already shared Japan link repairs encoded selections in one redirect without losing its filters',async()=>{
 for(const chassis of ['RP7','RP6|RP7']){
 const url=new URL('https://avtocena.com/cars/japan/Honda/STEP%20WAGON');
 const expected={chassis,auctionGrade:'3.5|4|5|4.5',mileageTo:'60000',engineTo:'1500',sort:'totalRub',city:'Владивосток'};
 for(const [key,value] of Object.entries(expected))url.searchParams.set(key,key==='auctionGrade'||key==='chassis'?encodeURIComponent(value):value);
 const response=await middleware(new NextRequest(url));
 assert.equal(response.status,308);
 const target=new URL(response.headers.get('location')!);
 assert.equal(target.pathname,url.pathname);
 for(const [key,value] of Object.entries(expected))assert.equal(target.searchParams.get(key),value,key);
 assert.doesNotMatch(target.href,/%257C/i);
 const final=await middleware(new NextRequest(target));
 assert.equal(final.status,200);assert.equal(final.headers.get('location'),null);
 }
});
test('paid Japanese auction query links have a single canonical redirect preserving source, grade and page',async()=>{
 for(const [path,target] of [
  ['/cars?market=japan&stock=auction&auctionGrade=4&make=Toyota&page=3','/cars/japan/Toyota?stock=auction&auctionGrade=4&page=3'],
  ['/cars/japan?make=Toyota','/cars/japan/Toyota'],
 ]){
  const response=await middleware(new NextRequest('https://avtocena.com'+path));
  assert.equal(response.status,308);assert.equal(response.headers.get('location'),'https://avtocena.com'+target);
  assert.doesNotMatch(response.headers.get('location')!,/\/green/);
  const final=await middleware(new NextRequest('https://avtocena.com'+target));
  assert.equal(final.status,200);assert.equal(final.headers.get('location'),null);
 }
 const uppercase=await middleware(new NextRequest('https://avtocena.com/cars?market=JAPAN&make=Toyota'));
 assert.equal(uppercase.status,200);assert.equal(uppercase.headers.get('location'),null);
});
test('Green Corner retains its own route; Korea reaches its canonical country page without a loop',async()=>{
 const green=await middleware(new NextRequest('https://avtocena.com/cars/green?market=japan&stock=green'));
 assert.equal(green.status,200);assert.equal(green.headers.get('location'),null);
 const korea=await middleware(new NextRequest('https://avtocena.com/cars?market=korea'));
 assert.equal(korea.status,308);assert.equal(korea.headers.get('location'),'https://avtocena.com/cars/korea');
 const final=await middleware(new NextRequest(korea.headers.get('location')!));
 assert.equal(final.status,200);assert.equal(final.headers.get('location'),null);
});
