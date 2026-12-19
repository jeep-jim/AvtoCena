import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {ajesQuery,ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';

test('ordinary Japan catalog pages keep the accepted supplier order',()=>{
 const source=readFileSync(new URL('../apps/web/lib/catalog/ajes-catalog.ts',import.meta.url),'utf8');
 assert.doesNotMatch(source,/sourceTruckTail\s*:/);
 assert.doesNotMatch(ajesQuery({drive:'awd'}).sql,/case when/);
});

test('bounded optional Japan ranking puts admitted truck aliases after passenger cars across pages',()=>{
 const db=new DatabaseSync(':memory:');
 try {
  db.exec('create table lots(id integer primary key,marka_name text,model_name text,auction_date integer)');
  const put=db.prepare('insert into lots values(?,?,?,?)');
  const rows=[['NISSAN','ATLAS'],['NISSAN','CONDOR Van'],['NISSAN','UD SERIES/Refrigerator'],
   ['MITSUBISHI','FUSO FIGHTER-Flat body'],['HONDA','INSIGHT'],['NISSAN','NOTE'],
   ['VOLKSWAGEN','ATLAS'],['NISSAN','ATLASX'],['TOYOTA','LAND CRUISER']];
  rows.forEach(([brand,model],i)=>put.run(i+1,brand,model,i<4?2026:2022));
  for(const table of ['stats','main']){
   const ids=[];
   for(let page=1;page<=3;page++){
    const sql=ajesQuery({sourceTruckTail:true,table,page,pageSize:3}).sql;
    const order=sql.slice(sql.lastIndexOf(' order by '));
    ids.push(...db.prepare('select id from lots'+order).all().map(row=>row.id));
    assert.ok(ajesSourceCacheSql(sql).includes('case when'));
   }
   assert.deepEqual(ids,[5,6,7,8,9,1,2,3,4]);
   const last=ajesQuery({sourceTruckTail:true,table,page:1000000,pageSize:48}).sql;
   assert.ok(last.includes('case when')&&new URLSearchParams({sql:last}).toString().length<=6000);
  }
 }finally{db.close();}
});

test('Japan ranking leaves explicit sorts and count predicates alone',()=>{
 const list=ajesQuery({sourceTruckTail:true}).sql;
 assert.doesNotMatch(ajesQuery({}).sql,/case when/);
 assert.equal(ajesQuery({sourceTruckTail:true,drive:'awd'}).sql,list);
 assert.equal(ajesQuery({sourceTruckTail:true,aggregate:'count'}).sql,ajesQuery({aggregate:'count'}).sql);
 const filter=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 assert.equal(filter(list),filter(ajesQuery({aggregate:'count'}).sql));
 for(const sort of ['auctionDateDesc','year','mileage','totalRub','totalRubDesc']){
  const sql=ajesQuery({sourceTruckTail:true,sort}).sql;
  assert.equal(filter(sql),filter(list));
  assert.doesNotMatch(sql.split(' order by ')[1],/case when/);
 }
});
