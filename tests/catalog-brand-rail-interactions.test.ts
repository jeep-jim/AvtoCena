import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {brandRailWheelDelta,brandRailScrollTarget} from '../apps/web/lib/catalog/brand-rail-scroll';
import {brandContextQuery,brandSelectionQuery} from '../apps/web/lib/catalog/brand-navigation';

const wheel=(value:Partial<{deltaX:number;deltaY:number;deltaMode:number;shiftKey:boolean;ctrlKey:boolean}>)=>
 ({deltaX:0,deltaY:0,deltaMode:0,shiftKey:false,ctrlKey:false,...value});

test('horizontal trackpad bursts retain their full displacement and stop exactly at each edge',()=>{
 let left=0;
 for(let i=0;i<30;i++)left=brandRailScrollTarget(left,3000,400,brandRailWheelDelta(wheel({deltaX:8,deltaY:1}),400));
 assert.equal(left,240,'a burst accumulates every input rather than restarting a smooth animation');
 assert.equal(brandRailScrollTarget(left,3000,400,4000),2600);
 assert.equal(brandRailScrollTarget(2600,3000,400,16),2600);
 assert.equal(brandRailScrollTarget(2600,3000,400,-4000),0);
 assert.equal(brandRailScrollTarget(0,3000,400,-16),0);
 assert.equal(brandRailScrollTarget(0,300,400,80),0,'no overflow consumes no movement');
});

test('Shift-wheel works on either axis and pixel, line and page units preserve direction',()=>{
 for(const [event,expected] of [
  [wheel({deltaY:90,shiftKey:true}),90],[wheel({deltaX:90,shiftKey:true}),90],
  [wheel({deltaY:-90,shiftKey:true}),-90],[wheel({deltaX:-90,shiftKey:true}),-90],
  [wheel({deltaX:3,deltaMode:1}),60],[wheel({deltaY:3,deltaMode:1,shiftKey:true}),60],
  [wheel({deltaX:1,deltaMode:2}),400],[wheel({deltaY:-1,deltaMode:2,shiftKey:true}),-400],
 ] as const)assert.equal(brandRailWheelDelta(event,400,20),expected);
});

test('vertical scrolling, equal diagonal gestures and pinch zoom remain native',()=>{
 for(const event of [wheel({deltaY:160}),wheel({deltaX:2,deltaY:160}),wheel({deltaX:40,deltaY:40}),
  wheel({deltaX:80,ctrlKey:true}),wheel({deltaY:80,shiftKey:true,ctrlKey:true}),wheel({deltaX:NaN}),wheel({deltaY:Infinity})])
  assert.equal(brandRailWheelDelta(event,400),0);
});

test('catalog brand hrefs retain all eight route contexts and clear only dependent selection and pagination',()=>{
 const contexts=[{},...['china','japan','korea','uae','europe','georgia'].map(market=>({market})),{market:'japan',stock:'green'}];
 for(const initial of contexts){
  const context=brandContextQuery('city=Новокузнецк&fuel=diesel&yearFrom=2020&powerTo=160&sort=totalRub&source=fixture&preparedCut=gen_fixture_123_1&selection=1&utm_source=rail&model=Old&chassis=OLD&page=4&after=old',initial);
  const selected=new URLSearchParams(brandSelectionQuery(context,['BMW','TOYOTA','Toyota']));
  assert.equal(selected.get('make'),'BMW,Toyota');
  for(const key of ['city','fuel','yearFrom','powerTo','sort','source','preparedCut','selection','utm_source','market','stock'])
   assert.equal(selected.get(key),new URLSearchParams(context).get(key),key);
  for(const key of ['brand','model','chassis','page','after'])assert.equal(selected.has(key),false,key);
  const cleared=new URLSearchParams(brandSelectionQuery(selected.toString(),[]));
  assert.equal(cleared.has('make'),false);assert.equal(cleared.get('city'),'Новокузнецк');
 }
});

test('the catalog rail delegates once to the scoped draft and excludes the route-loader path',()=>{
 const rail=fs.readFileSync(new URL('../apps/web/components/catalog/BrandLogoRail.tsx',import.meta.url),'utf8');
 const filters=fs.readFileSync(new URL('../apps/web/components/catalog/CatalogFilters.tsx',import.meta.url),'utf8');
 const context=fs.readFileSync(new URL('../apps/web/components/catalog/CatalogBrandSelectionContext.tsx',import.meta.url),'utf8');
 assert.match(rail,/if\(selection\)\{selection\.select\(nextBrands\);return;\}/);
 assert.match(filters,/usePublishCatalogBrandSelection\(draft\.make,selectBrands\)/);
 assert.match(filters,/submitted\.current===nextQuery/);assert.match(filters,/startTransition\(\(\)=>router\.push/);
 assert.doesNotMatch(context,/window\.|addEventListener|dispatchEvent|router\./);
 assert.match(rail,/data-no-route-loader=\{!homeBrandDirectory\?'true':undefined\}/);
 assert.match(rail,/prefetch=\{false\}/);assert.doesNotMatch(rail,/router\.replace|scroll-smooth/);
 assert.match(rail,/event\.metaKey\|\|event\.ctrlKey\|\|event\.shiftKey\|\|event\.altKey/);
 assert.match(rail,/scrollTo\(\{left:next,behavior:'instant'\}\)/);
 assert.match(rail,/event\.pointerType !== "mouse"/);
});
