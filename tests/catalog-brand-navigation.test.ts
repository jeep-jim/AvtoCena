import test from 'node:test';
import assert from 'node:assert/strict';
import {brandContextQuery,brandSelectionQuery} from '../apps/web/lib/catalog/brand-navigation';
import {CATALOG_BRANDS,canonicalCatalogBrand,catalogBrandSelections,catalogBrandMatches} from '../apps/web/lib/catalog/brands';
import {resolveAjesMakeSelection} from '../apps/web/lib/catalog/ajes-make-resolution';
import {ajesQuery,AjesInputError} from '../apps/web/lib/catalog/ajes-query';
import {DatabaseSync} from 'node:sqlite';
test('brand selection on country routes preserves country, source and filters',()=>{
 for(const market of ['china','korea','japan']){
  const context=brandContextQuery('city=Красноярск&page=4',{market,source:'ajes',fuel:'petrol',yearFrom:'2022',model:'Old'});
  const p=new URLSearchParams(brandSelectionQuery(context,['Toyota']));
  assert.equal(p.get('market'),market);assert.equal(p.get('source'),'ajes');assert.equal(p.get('city'),'Красноярск');assert.equal(p.get('fuel'),'petrol');assert.equal(p.get('yearFrom'),'2022');assert.equal(p.get('make'),'Toyota');assert.equal(p.has('model'),false);assert.equal(p.has('page'),false);
  const cleared=new URLSearchParams(brandSelectionQuery(p.toString(),[]));assert.equal(cleared.has('make'),false);assert.equal(cleared.get('market'),market);
 }
});
test('server-resolved route context takes precedence while unrelated query values survive',()=>{
 const p=new URLSearchParams(brandContextQuery('market=korea&dealer=test',{market:'china',make:'Toyota'}));assert.equal(p.get('market'),'china');assert.equal(p.get('dealer'),'test');assert.equal(p.get('make'),'Toyota');
});

test('logo selections collapse brand aliases and retain the actual source selection',()=>{
 const source=[{make:'AUDI'},{make:'Audi'},{make:'BENZ'},{make:'MERCEDES BENZ'},{make:'Mercedes-Benz'},{make:'BMW'}];
 const context='market=japan&city=Test&powerTo=160&bodyType=suv&page=3&after=old&model=old';
 const choice=new URLSearchParams(brandSelectionQuery(context,['AUDI','Audi','audi','MERCEDES BENZ','Mercedes-Benz','BENZ']));
 assert.equal(choice.get('make'),'Audi,Mercedes-Benz');
 for(const key of ['city','powerTo','bodyType'])assert.equal(choice.get(key),new URLSearchParams(context).get(key));
 for(const key of ['page','after','model'])assert.equal(choice.has(key),false);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table stats(id text,year integer,auction_type integer,status text,finish integer,marka_name text collate nocase,model_name text,auction_date text)');
  const insert=db.prepare('insert into stats values (?,?,?,?,?,?,?,?)');
  source.forEach((row,index)=>insert.run('fixture-'+index,2021,2,'Sold',100000,row.make,'A4','2026-11-28'));
  const ids=(make:string)=>db.prepare(ajesQuery({...resolveAjesMakeSelection(make,source),pageSize:48}).sql).all().map(row=>row.id).sort();
  assert.deepEqual(ids(choice.get('make')!),['fixture-0','fixture-1','fixture-2','fixture-3','fixture-4']);
  assert.deepEqual(ids('Audi'),ids('AUDI,Audi'),'old alias URL and one canonical choice select the same source rows');
  assert.deepEqual(ids('Mercedes-Benz'),ids('BENZ,MERCEDES BENZ,Mercedes-Benz'));
 }finally{db.close();}
});

test('brand search and selections are case independent without merging distinct brands or validifying SQL punctuation',()=>{
 for(const brand of CATALOG_BRANDS){
  const expected=canonicalCatalogBrand(brand.name);
  assert.deepEqual(catalogBrandSelections([brand.name,brand.name.toLowerCase(),brand.name.toUpperCase()]),[expected]);
  assert.ok(catalogBrandMatches(brand.name,brand.name.toLowerCase()));
  assert.ok(catalogBrandMatches(brand.name.toUpperCase(),brand.name.toLowerCase()));
 }
 for(const query of ['mercedes benz','MERCEDES-BENZ','MeRcEdEsBeNz','benz'])assert.ok(catalogBrandMatches('Mercedes-Benz',query));
 assert.deepEqual(catalogBrandSelections('LANDROVER,Land Rover,ROLLS ROYCE,Rolls-Royce,BMW'),['Land Rover','Rolls-Royce','BMW']);
 assert.deepEqual(catalogBrandSelections('Audi,BMW'),['Audi','BMW']);
 assert.deepEqual(catalogBrandSelections("AUDI'"),["AUDI'"]);
 assert.throws(()=>ajesQuery({make:catalogBrandSelections("AUDI'").join(',')}),AjesInputError);
});
