import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalCatalogHref,catalogRouteParams} from '../apps/web/lib/catalog/catalog-routes';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {selectionQuery,selectionTarget} from '../apps/web/lib/dealers/selection-share';
import {cleanShareTarget,createShortShare,readShortShare} from '../apps/web/lib/catalog/short-share';

const origin='https://avtocena.com';
const grades='3.5|4|5|4.5';
const other={chassis:'RP7',mileageTo:'60000',engineTo:'1500',sort:'totalRub',city:'Владивосток'};
const legacy='/cars/japan/Honda/STEP%20WAGON?'+new URLSearchParams({...other,auctionGrade:encodeURIComponent(grades)});
function parameters(href:string){const u=new URL(href,origin);return {...Object.fromEntries(u.searchParams),...catalogRouteParams(u.pathname)};}

test('the reported Japanese shared URL canonicalizes once and retains its entire selection',()=>{
 const result=canonicalCatalogHref(legacy),u=new URL(result,origin);
 assert.equal(u.pathname,'/cars/japan/Honda/STEP%20WAGON');
 assert.equal(u.searchParams.get('auctionGrade'),grades);
 for(const [key,value] of Object.entries(other))assert.equal(u.searchParams.get(key),value,key);
 assert.doesNotMatch(result,/%257c/i);
 assert.equal(canonicalCatalogHref(result),result,'a reload cannot encode the filters again');
 const restored=parameters(result),raw=parameters(legacy);
 assert.equal(ajesQuery(ajesCatalogQuery(raw)).sql,ajesQuery(ajesCatalogQuery(restored)).sql);
 assert.deepEqual(normalizeJapanCatalogParams(raw),restored);
});

test('query routes, friendly routes and repeated categorical parameters keep the same filters',()=>{
 const query=new URLSearchParams({market:'japan',make:'Honda',model:'STEP WAGON',...other});
 query.append('auctionGrade','3.5%7C4');query.append('auctionGrade','5%7C4.5');
 query.append('tag','first');query.append('tag','second');query.set('after','opaque%7Ccursor');
 const href=canonicalCatalogHref('/cars?'+query+'#catalog'),u=new URL(href,origin);
 assert.deepEqual(u.searchParams.getAll('auctionGrade'),['3.5|4','5|4.5']);
 assert.deepEqual(u.searchParams.getAll('tag'),['first','second']);
 assert.equal(u.searchParams.get('after'),'opaque%7Ccursor');
 assert.equal(u.hash,'#catalog');
 assert.equal(canonicalCatalogHref(href),href);
 const selected=selectionQuery(query);
 assert.equal(selected.get('auctionGrade'),grades);
 assert.equal(selected.get('city'),other.city);
 assert.equal(selected.has('after'),false,'private/navigation parameters do not enter a new selection');
});

test('new dealer links and previously stored links reopen all Japanese filters',async()=>{
 const query=new URLSearchParams({market:'japan',make:'Honda',model:'STEP WAGON',...other,auctionGrade:encodeURIComponent(grades),fuel:'petrol%7Chybrid',transmission:'automatic%7Ccvt',drive:'awd%7Cfwd',bodyType:'minivan%7Cvan',sort:'mileage%2CtotalRub',preview:'1',token:'private'});
 const target=cleanShareTarget(selectionTarget('dealer_topavto',query.toString()),false);
 const output=new URL(target.path,origin).searchParams;
 for(const [key,value] of Object.entries({auctionGrade:grades,fuel:'petrol|hybrid',transmission:'automatic|cvt',drive:'awd|fwd',bodyType:'minivan|van',sort:'mileage,totalRub',city:other.city,chassis:other.chassis,model:'STEP WAGON',engineTo:other.engineTo,mileageTo:other.mileageTo}))assert.equal(output.get(key),value,key);
 assert.equal(output.has('token'),false);assert.equal(output.has('preview'),false);
 const records=new Map<string,unknown>();
 const storage:any={readJson:async(key:string,fallback:unknown)=>records.get(key)??fallback,writeJson:async(key:string,value:unknown)=>records.set(key,value)};
 const short=await createShortShare(target,storage);
 assert.deepEqual(await readShortShare(short.slice(3),storage),target);
 const oldToken='OldJapanLink0001';
 records.set('public-share-links/Ol/'+oldToken+'.json',{version:2,kind:'dealer-selection',dealerId:'dealer_topavto',mini:false,path:'/dealers/dealer_topavto?'+query});
 const old=await readShortShare(oldToken,storage);
 assert.ok(old,'already issued tokens remain readable');
 assert.equal(new URL(old.path,origin).searchParams.get('auctionGrade'),grades);
 assert.equal(new URL(old.path,origin).searchParams.get('sort'),'mileage,totalRub');
});

test('compatibility does not reinterpret scalar values, encoded paths or other markets',()=>{
 const literal=canonicalCatalogHref('/cars/japan/Honda/NAME%2520LITERAL?auctionGrade=4%257C5&city=literal%2520city&lotNumber=abc%2520def');
 const u=new URL(literal,origin);
 assert.equal(u.pathname,'/cars/japan/Honda/NAME%2520LITERAL');
 assert.equal(u.searchParams.get('city'),'literal%20city');
 assert.equal(u.searchParams.get('lotNumber'),'abc%20def');
 for(const market of ['china','korea','uae','georgia','europe']){
  const value='/cars/'+market+'?fuel=petrol%257Chybrid';
  assert.equal(canonicalCatalogHref(value),value);
  assert.equal(selectionQuery(new URLSearchParams({market,fuel:'petrol%7Chybrid'})).get('fuel'),'petrol%7Chybrid');
 }
 assert.equal(canonicalCatalogHref('/cars?market=japan&stock=green&fuel=petrol%257Chybrid'),'/cars?market=japan&stock=green&fuel=petrol%257Chybrid');
 assert.equal(selectionQuery(new URLSearchParams('fuel=petrol%257Chybrid')).get('fuel'),'petrol%7Chybrid');
});

test('multiple chassis codes survive canonical URLs, dealer sharing and previously stored tokens',async()=>{
 const query=new URLSearchParams({market:'japan',make:'Honda',model:'STEP WAGON',...other,
  chassis:'rp7%7CRP6',auctionGrade:encodeURIComponent(grades)});
 const canonical=canonicalCatalogHref('/cars?'+query),url=new URL(canonical,origin);
 assert.equal(url.searchParams.get('chassis'),'RP6|RP7');
 assert.equal(url.searchParams.get('auctionGrade'),grades);
 assert.equal(url.searchParams.get('city'),other.city);
 assert.equal(canonicalCatalogHref(canonical),canonical);
 const expected={market:'japan',make:'Honda',model:'STEP WAGON',...other,chassis:'RP6|RP7',auctionGrade:grades};
 assert.equal(ajesQuery(ajesCatalogQuery(parameters(canonical))).sql,ajesQuery(ajesCatalogQuery(expected)).sql);
 const shared=cleanShareTarget(selectionTarget('dealer_topavto',query.toString()),false);
 assert.equal(new URL(shared.path,origin).searchParams.get('chassis'),'RP6|RP7');
 const records=new Map<string,unknown>(),token='OldMultiBody0001';
 records.set('public-share-links/Ol/'+token+'.json',{version:2,kind:'dealer-selection',dealerId:'dealer_topavto',mini:false,path:'/dealers/dealer_topavto?'+query});
 const storage:any={readJson:async(key:string,fallback:unknown)=>records.get(key)??fallback,writeJson:async()=>{throw Error('existing link read must not rewrite storage');}};
 const reopened=await readShortShare(token,storage);
 assert.ok(reopened);
 const restored=new URL(reopened.path,origin).searchParams;
 for(const [key,value]of Object.entries({...other,chassis:'RP6|RP7',auctionGrade:grades}))assert.equal(restored.get(key),value,key);
});
