import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {AjesInputError,ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {normalizeCatalogFilterValue,normalizeJapanCatalogParams,japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {AUCTION_GRADE_VALUES,auctionGradeSelections} from '../apps/web/lib/catalog/auction-grade-filter';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';

const ownerQuery = 'chassis=RP7&auctionGrade=3.5%257C4%257C5%257C4.5&mileageTo=60000&engineTo=1500&sort=totalRub&city=%D0%92%D0%BB%D0%B0%D0%B4%D0%B8%D0%B2%D0%BE%D1%81%D1%82%D0%BE%D0%BA';
const ownerParams = {...Object.fromEntries(new URLSearchParams(ownerQuery)),market:'japan',make:'Honda',model:'STEP WAGON'};
const canonicalOwner = {...ownerParams,auctionGrade:'3.5|4|5|4.5'};

test('the reported legacy Japan selection restores every grade and retains all other constraints',()=>{
 assert.equal(ownerParams.auctionGrade,'3.5%7C4%7C5%7C4.5');
 const input=structuredClone(ownerParams),query=ajesCatalogQuery(input);
 assert.deepEqual(query,ajesCatalogQuery(canonicalOwner));
 assert.deepEqual(input,ownerParams,'normalizing a request must not mutate its caller');
 assert.deepEqual(auctionGradeSelections(normalizeJapanCatalogParams(ownerParams).auctionGrade),['3.5','4','5','4.5']);
 const sql=ajesQuery(query).sql;
 assert.match(sql,/rate in \('3\.5','4','5','4\.5'\)/);
 assert.match(sql,/kuzov='RP7'/);assert.match(sql,/mileage<=60000/);assert.match(sql,/eng_v<=1500/);
 assert.match(sql,/order by finish asc, auction_date desc, id asc/);
 assert.equal(normalizeJapanCatalogParams(input).city,'Владивосток');
 assert.equal(ajesRequestedCountQueryHash(input),ajesRequestedCountQueryHash(canonicalOwner));
});

test('ordinary, escaped and legacy nested selections compile identical list and aggregate queries',()=>{
 const fields={make:'Honda,Toyota',model:'STEP WAGON|LAND CRUISER',color:'red|black',fuel:'petrol|hybrid',transmission:'automatic|cvt',drive:'fwd|awd',auctionGrade:'3.5|4.5|RA',salePeriod:'week|month',sort:'totalRub,year'};
 for(const [field,value] of Object.entries(fields))for(let depth=0;depth<=4;depth++){
  let restored=value;for(let i=0;i<depth;i++)restored=encodeURIComponent(restored);
  const params={market:'japan',[field]:restored},canonical={market:'japan',[field]:value};
  assert.deepEqual(ajesCatalogQuery(params),ajesCatalogQuery(canonical),`${field} depth ${depth}`);
  for(const aggregate of [undefined,'count','makes','models','colors'] as const){
   assert.equal(ajesQuery({...ajesCatalogQuery(params),aggregate}).sql,ajesQuery({...ajesCatalogQuery(canonical),aggregate}).sql,`${field} ${aggregate} depth ${depth}`);
  }
  const once=normalizeJapanCatalogParams(params);
  assert.deepEqual(normalizeJapanCatalogParams(once),once,'compatibility decoding is idempotent');
 }
});

test('Japan local filters use the same restored OR selections as the source query',()=>{
 const params={market:'japan',bodyType:'minivan%7Csuv',drive:'awd%7Cfwd',fuel:'petrol%7Chybrid',color:'red%7Cblack'};
 const canonical={market:'japan',bodyType:'minivan|suv',drive:'awd|fwd',fuel:'petrol|hybrid',color:'red|black'};
 const restored=ajesResultFilter(params),plain=ajesResultFilter(canonical);
 const rows=[
  {market:'japan',bodyType:'minivan',drive:'awd',fuel:'petrol',color:'red'},
  {market:'japan',bodyType:'suv',drive:'fwd',fuel:'hybrid',color:'black'},
  {market:'japan',bodyType:'sedan',drive:'awd',fuel:'petrol',color:'red'},
  {market:'japan',bodyType:'minivan',drive:'rwd',fuel:'diesel',color:'white'},
 ];
 assert.deepEqual(rows.map(restored.matches),rows.map(plain.matches));
 assert.deepEqual(rows.map(restored.matches),[true,true,false,false]);
 assert.equal(ajesRequestedCountQueryHash(params),ajesRequestedCountQueryHash(canonical));
});

test('repeated categorical fields preserve all selections without changing scalar or private parameters',()=>{
 const input={market:'japan',make:['Honda','Toyota'],model:['STEP WAGON','FIT'],auctionGrade:['3.5','4.5'],drive:['awd','fwd'],sort:['totalRub','year'],yearFrom:['2020','2021'],after:'j1.%7C.private',city:'Владивосток'};
 const normalized=normalizeJapanCatalogParams(input);
 assert.deepEqual(normalized,{...input,make:'Honda,Toyota',model:'STEP WAGON|FIT',auctionGrade:'3.5|4.5',drive:'awd|fwd',sort:'totalRub,year'});
 assert.doesNotThrow(()=>ajesQuery(ajesCatalogQuery(input)));
 assert.equal(ajesCatalogQuery(input).yearFrom,2020,'scalar parameters retain their previous first-value contract');
 assert.equal(normalized.after,input.after);
 for(const make of ['Honda|Toyota','Honda%7CToyota','Honda%257CToyota'])assert.equal(ajesCatalogQuery({market:'japan',make}).make,'Honda,Toyota');
});

test('Japan API and SSR retain the same repeated categories, while API scalars and other markets stay unchanged',()=>{
 const search=new URLSearchParams('market=japan&make=Honda&make=Toyota&model=STEP+WAGON&model=FIT&auctionGrade=4&auctionGrade=5%257CRA&yearFrom=2020&yearFrom=2021&after=j1.%257C.private');
 const api=japanCatalogSearchParams(search);
 assert.equal(api.make,'Honda,Toyota');assert.equal(api.model,'STEP WAGON|FIT');assert.equal(api.auctionGrade,'4|5|RA');
 assert.equal(api.yearFrom,'2021');assert.equal(api.after,'j1.%7C.private');
 const ssr=normalizeJapanCatalogParams({market:'japan',make:search.getAll('make'),model:search.getAll('model'),auctionGrade:search.getAll('auctionGrade')});
 for(const key of ['make','model','auctionGrade'] as const)assert.equal(api[key],ssr[key]);
 for(const market of ['china','korea','uae','europe','georgia']){
  search.set('market',market);assert.deepEqual(japanCatalogSearchParams(search),Object.fromEntries(search));
 }
 search.set('market','japan');search.set('stock','green');
 assert.deepEqual(japanCatalogSearchParams(search),Object.fromEntries(search));
});

test('every picker grade can be selected together within a finite safe supplier predicate',()=>{
 assert.equal(AUCTION_GRADE_VALUES.length,31);
 const query=ajesCatalogQuery({market:'japan',auctionGrade:AUCTION_GRADE_VALUES.join('%7C')});
 const sql=ajesQuery(query).sql;
 assert.match(sql,/rate in \(/);
 for(const grade of AUCTION_GRADE_VALUES)assert.ok(sql.includes(`'${grade}'`),grade);
 assert.deepEqual(auctionGradeSelections(query.auctionGrade),[...AUCTION_GRADE_VALUES]);
 assert.throws(()=>ajesQuery({auctionGrade:Array(AUCTION_GRADE_VALUES.length+1).fill('5').join('|')}),AjesInputError);
});

test('compatibility repair leaves malformed values rejected and does not admit SQL syntax',()=>{
 for(const input of [
  {auctionGrade:'4%7C5%27'}, {auctionGrade:'4%7C%00'}, {auctionGrade:'4%7C'},
  {auctionGrade:'4%7C%E0%A4%A'}, {auctionGrade:'4%7C11'},
  {model:'STEP%20WAGON%7C%27%20or%201%3D1'}, {model:'FIT%7C*'},
  {make:'Honda%2CToyota%27'}, {fuel:'petrol%7Cunknown'}, {sort:'totalRub%2Cunknown'},
 ])assert.throws(()=>ajesQuery(ajesCatalogQuery({market:'japan',...input})),AjesInputError,JSON.stringify(input));
 let excessive='4|5';for(let i=0;i<5;i++)excessive=encodeURIComponent(excessive);
 assert.equal(normalizeCatalogFilterValue('auctionGrade',excessive),excessive);
 assert.equal(normalizeCatalogFilterValue('auctionGrade',normalizeCatalogFilterValue('auctionGrade',excessive)),excessive);
 assert.throws(()=>ajesQuery(ajesCatalogQuery({market:'japan',auctionGrade:excessive})),AjesInputError);
 assert.throws(()=>ajesResultFilter({market:'japan',bodyType:'minivan%7Cinvalid'}),AjesInputError);
});

test('ordinary percent literals, single values, path-like values and other markets stay untouched',()=>{
 for(const [field,value] of [['model','LITERAL%20NAME'],['chassis','RP%207'],['city','City%20Name'],['after','j1.%7C.private'],['path','/cars/japan/STEP%2520WAGON']] as const){
  assert.equal(normalizeCatalogFilterValue(field,value),value);
 }
 for(const market of ['china','korea','uae','georgia','europe']){
  const input={market,auctionGrade:'4%7C5',model:'A%7CB'};
  assert.equal(normalizeJapanCatalogParams(input),input);
  assert.throws(()=>ajesCatalogQuery(input),/market_not_supported/);
 }
 const input={market:'japan',auctionGrade:'4|5',sort:'totalRub',make:'Honda',after:'j1.%7C.private'};
 assert.equal(normalizeJapanCatalogParams(input),input);
 const green={...input,stock:'green',auctionGrade:'4%7C5'};
 assert.equal(normalizeJapanCatalogParams(green),green);
});
