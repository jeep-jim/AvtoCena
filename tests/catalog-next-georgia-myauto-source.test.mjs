import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseMyAutoSavedPage,myAutoSourceUrl,MYAUTO_SOURCE_HEADERS} from '../scripts/catalog-next/georgia-myauto-json.mjs';
import {MYAUTO_OBSERVED_ENUMS,MYAUTO_ENUM_EVIDENCE} from '../scripts/catalog-next/georgia-myauto-enums.mjs';
import {collectMyAutoSavedSource,openMyAutoSavedSource} from '../scripts/catalog-next/georgia-myauto-saved-source.mjs';
import {parserProviderSourceRoot,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {normalizeGeorgiaSavedRow,openGeorgiaNormalizedSource,georgiaStableOfferId} from '../scripts/catalog-next/georgia-normalized-source.mjs';
import {collectCompleteGeorgiaSavedSource,openCompleteGeorgiaNormalizedSource} from '../scripts/catalog-next/georgia-complete-source.mjs';
import {myAutoJson,myAutoRow} from './helpers/georgia-myauto-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const parse=(options={},page=options.page??1)=>parseMyAutoSavedPage(Buffer.from(myAutoJson(options)),myAutoSourceUrl(page));
function fixture(responseBodies){
  const identity={runId:'1190',attempt:'1',revision:'a'.repeat(40)},root=parserProviderSourceRoot('georgia',identity,'myauto_georgia_list');
  const objects=new Map(),events=[],requests=[];let tick=Date.parse('2026-12-06T00:00:00.000Z');
  const storage={root,assertPrivateBucket:async()=>true,read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
    create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));events.push('create:'+key);}};
  return {identity,storage,objects,events,requests,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;},
    assertAuthority:async sourceId=>{assert.equal(sourceId,'myauto_georgia_list');return true;},
    request:async(url,options)=>{assert.deepEqual(options.headers,MYAUTO_SOURCE_HEADERS);assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');
      assert.equal(options.credentials,'omit');requests.push(url);const page=Number(new URL(url).searchParams.get('Page'));
      assert.equal(url,myAutoSourceUrl(page));return new Response(responseBodies[requests.length-1],{headers:{'content-type':'application/json'}});}};
}

test('observed JSON bindings preserve every row and explicit USD amounts without interpreting currency_id or coarse engine labels',()=>{
  const row=myAutoRow({car_id:71352619,currency_id:3,price_usd:12345.67,price_value:999999,prod_year:2014,hp:0,engine_volume:2500});
  const saved=parse({total:1,rows:[row]}),raw=saved.items[0],normalized=normalizeGeorgiaSavedRow(raw,'2026-12-06T00:00:00.000Z');
  assert.equal(raw.sourceOfferId,'71352619');assert.equal(raw.detailUrl,'https://myauto.ge/en/pr/71352619');
  assert.equal(raw.facts.sourcePrice.value,12345.67);assert.equal(raw.facts.sourceCurrency.value,'USD');assert.equal(raw.facts.year.value,2014);
  assert.equal(raw.facts.engineCc.status,'ambiguous');assert.equal(raw.facts.powerHp.status,'ambiguous');
  assert.equal(normalized.offer.id,georgiaStableOfferId('myauto_georgia_list','71352619'));assert.equal(normalized.offer.sourcePrice,12345.67);
  assert.equal(normalized.offer.engineCc,undefined);assert.equal(normalized.offer.powerHp,undefined);assert.ok(normalized.reasons.includes('below_owner_year_scope'));
  assert.equal(raw.facts.fuel.value,'Petrol');assert.equal(raw.facts.transmission.value,'Automatic');assert.equal(raw.facts.bodyType.value,'Sedan');
});
test('published public dictionary retains parent and child enums, with unsupported or changed versions kept unknown',()=>{
  assert.deepEqual(MYAUTO_OBSERVED_ENUMS.fuel,{'2':'Petrol','3':'Diesel','5':'Gas/Petrol','6':'Hybrid','7':'Electric','8':'CNG','9':'LPG','10':'Plug-in Hybrid','11':'Hybrid','12':'Hydrogen'});
  assert.equal(MYAUTO_OBSERVED_ENUMS.body['66'],'Сrossover');assert.match(MYAUTO_ENUM_EVIDENCE.sha256,/^[a-f0-9]{64}$/);
  for(const options of [{version:'1.9.27'},{rows:[myAutoRow({fuel_type_id:999,gear_type_id:999,category_id:999})]}]){
    const raw=parse({...options,total:1}).items[0];for(const key of ['fuel','transmission','bodyType'])assert.equal(raw.facts[key].status,'ambiguous');
    assert.equal(normalizeGeorgiaSavedRow(raw,'2026-12-06T00:00:00.000Z').offer.fuel,undefined);
  }
});
test('all declared photos use the source frontend template; no guessed slug, photo, year, amount or power is manufactured',()=>{
  const raw=parse({total:1,rows:[myAutoRow({pic_number:35,price_usd:0,prod_year:null,photo_ver:0})]}).items[0];
  assert.equal(raw.imageUrls.length,35);assert.equal(raw.imageUrls[34],'https://static.tnet.ge/myauto/photos/1/2/3/4/5/large/71352619_35.jpg?v=0');
  assert.equal(raw.facts.year.status,'missing');assert.equal(raw.facts.sourcePrice.status,'ambiguous');
  for(const changes of [{photo:'https://untrusted.invalid/image'},{pic_number:-1},{pic_number:Number.MAX_SAFE_INTEGER},{photo_ver:null}])
    assert.equal(parse({total:1,rows:[myAutoRow(changes)]}).items[0].imageUrls.length,0);
  for(const changes of [{for_rent:true},{vehicle_type:1}])assert.equal(parse({total:1,rows:[myAutoRow(changes)]}).items[0].listingStatus,'unknown');
});
test('only exact source identity routes are kept, source URLs cannot redirect requests or change the car identity',()=>{
  const raw=parse({total:1,rows:[myAutoRow({url:'https://myauto.ge/en/pr/71352619/source-title'})]}).items[0];
  assert.equal(raw.detailUrl,'https://myauto.ge/en/pr/71352619/source-title');
  for(const url of ['https://foreign.invalid/en/pr/71352619/x','https://myauto.ge/en/pr/71352620/x','https://myauto.ge/en/pr/71352619/x?token=PRIVATE'])
    assert.equal(parse({total:1,rows:[myAutoRow({url})]}).items[0].detailUrl,'https://myauto.ge/en/pr/71352619');
  assert.equal(myAutoSourceUrl(3187).endsWith('&Page=3187'),true);
  assert.throws(()=>parseMyAutoSavedPage(Buffer.from(myAutoJson()),myAutoSourceUrl(1).replace('2015','2020')),/request_url/);
});
test('actual meta controls the next page; missing, repeated, short, inconsistent and failed responses cannot become a complete snapshot',()=>{
  const first=parse({page:1,total:95582,perPage:30,rows:Array.from({length:30},(_,i)=>myAutoRow({car_id:71352619+i}))});
  assert.equal(first.pagination.nextUrl,myAutoSourceUrl(2));assert.deepEqual(first.pagination.linkedPages,[1,3187]);
  const last=parse({page:3187,total:95582,perPage:30,rows:[myAutoRow(),myAutoRow({car_id:71352620})]});assert.equal(last.pagination.terminal,true);
  assert.equal(last.pagination.nextUrl,null);assert.equal(parse({total:0,rows:[]}).pagination.terminal,true);
  const base=JSON.parse(myAutoJson());
  for(const mutate of [p=>delete p.data.meta,p=>p.statusCode=0,p=>p.statusMessage='statusError',p=>p.data.meta.current_page=2,
    p=>p.data.meta.last_page=1,p=>p.data.items=[],p=>{p.data.meta.per_page=2;p.data.meta.last_page=1;p.data.items=[myAutoRow(),myAutoRow()];}]){
    const p=structuredClone(base);mutate(p);assert.throws(()=>parseMyAutoSavedPage(Buffer.from(JSON.stringify(p)),myAutoSourceUrl(1)),/georgia_myauto_html_/);
  }
});
test('actual provider composition retains and verifies every page before parsing, deduplicates latest observations and normalizes stable IDs',async()=>{
  const f=fixture([myAutoJson({page:1,total:3,rows:[myAutoRow({car_id:71352619,price_usd:100})]}),
    myAutoJson({page:2,total:3,rows:[myAutoRow({car_id:71352620})]}),myAutoJson({page:3,total:3,rows:[myAutoRow({car_id:71352619,price_usd:200})]})]);
  const original=JSON.parse;let checked=0;
  JSON.parse=function(value,...rest){if(typeof value==='string'&&value.startsWith('{"statusCode":1')){
    checked++;assert.ok(f.events.includes('read:'+f.storage.root+'raw/myauto-list/'+f.requests.length+'.bin'));}return original(value,...rest);};
  let saved;try{saved=await collectMyAutoSavedSource(f);}finally{JSON.parse=original;}
  assert.equal(checked,3);assert.equal(saved.sourceCount,2);assert.equal(saved.providers[1].pageCount,3);assert.equal(saved.providers[1].rawRows,3);
  assert.equal(saved.providers[1].paginationProof.duplicateRows,1);assert.equal(saved.marketCoverageComplete,false);
  const opened=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null,openSource:openMyAutoSavedSource}),rows=[];
  for await(const row of opened.rows)rows.push(row);assert.equal(rows.length,2);assert.equal(rows.find(row=>row.sourceOfferId==='71352619').offer.sourcePrice,200);
  assert.equal(opened.getCompletion().rows,2);assert.equal(f.requests.length,3);
  f.objects.set(f.storage.root+'raw/myauto-list/2.bin',Buffer.from('altered'));
  await assert.rejects(openMyAutoSavedSource({...f,expectedCollectionSha256:saved.collection.sha256}),/raw_changed/);
});
test('declared totals may grow during the live traversal, but no terminal page can silently truncate previously advertised pages',async()=>{
  const f=fixture([myAutoJson({page:1,total:2}),myAutoJson({page:2,total:3}),myAutoJson({page:3,total:3})]);
  const saved=await collectMyAutoSavedSource(f);assert.equal(saved.providers[1].pageCount,3);assert.equal(saved.sourceCount,3);
  const g=fixture([myAutoJson({page:1,total:3}),myAutoJson({page:2,total:2})]);
  await assert.rejects(collectMyAutoSavedSource(g),/terminal_before_advertised_page/);assert.equal(g.requests.length,2);
  assert.equal(g.objects.has(g.storage.root+'collection.json'),false);
});
test('both real provider parsers seal and normalize one physical source generation through the previously missing default MyAuto imports',async()=>{
  const identity={runId:'1191',attempt:'1',revision:'b'.repeat(40)},objects=new Map(),stores=new Map();let tick=Date.parse('2026-12-06T00:00:00.000Z');
  const makeStorage=root=>({root,assertPrivateBucket:async()=>true,read:async key=>objects.get(key)??null,
    create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}});
  const storage=makeStorage(parserSourceRoot('georgia',identity)),source=await collectCompleteGeorgiaSavedSource({identity,storage,
    createProviderStorage:async({sourceId,sourceRoot})=>{const s=makeStorage(sourceRoot);stores.set(sourceId,s);return s;},
    request:async(sourceId,url)=>new Response(sourceId==='myauto_georgia_list'?myAutoJson({total:1}):autoPapaHtml({last:1}),
      {headers:{'content-type':sourceId==='myauto_georgia_list'?'application/json':'text/html'}}),
    assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
  assert.equal(source.captureComplete,true);assert.equal(source.marketCoverageComplete,true);assert.equal(source.sourceCount,2);assert.equal(source.totalPageCount,2);
  const opened=await openCompleteGeorgiaNormalizedSource({identity,storage,expectedCollectionSha256:source.collection.sha256,baseline:null,
    openProviderStorage:async ref=>stores.get(ref.sourceId)}),rows=[];
  for await(const row of opened.rows)rows.push(row);assert.equal(rows.length,2);assert.equal(opened.getCompletion().rows,2);
  for(const row of rows){assert.equal(row.rawRef.collectionSha256,source.collection.sha256);assert.deepEqual(row.rawRef.providerIdentity,identity);}
  assert.equal(hash(objects.get(source.collection.key)),source.collection.sha256);
});
