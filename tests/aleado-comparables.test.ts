import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {matchedSales,auctionCalculationBasis} from '../apps/web/lib/catalog/aleado-comparables';
test('auction: same chassis, grade, model year, drive, fuel, mileage, volume, window; exclude self',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`create table sales(id text, section text, make text,model text,chassis text,year integer,grade text,drive text,mileage integer,cc integer,fuel text,day text,yen integer);
 create index siblings on sales(section,make,model,chassis,year,grade,drive,mileage)`);
 const add=(id:string,values={})=>db.prepare('insert into sales values(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...Object.values({id,section:'sold',make:'NISSAN',model:'SERENA',chassis:'HFC26',year:2015,grade:'4',drive:'fwd',mileage:86000,cc:2000,fuel:'petrol',day:'2026-12-25',yen:100,...values}));
 add('target',{section:'trades',yen:null});
 for(const [i,v] of [{drive:'awd'},{grade:'R'},{year:2014},{day:'2026-12-26'},{day:'2026-06-01'},{mileage:116001},{fuel:'hybrid'},{cc:2051},{chassis:'HC26'},{section:'trades'},{yen:0}].entries())add('other'+i,v);
 for(let n=1;n<=4;n++)add(String(n),{yen:n*100});
 assert.equal(matchedSales(db,'target'),null);
 add('5',{yen:500,cc:1950,mileage:56000});
 const r=matchedSales(db,'target')!;
 assert.deepEqual([r.count,r.low,r.median,r.high],[5,200,300,400]);
 db.close();
});
test('unrelated sales remain unchanged',()=>{const offer={id:'other',market:'korea'} as any;assert.equal(auctionCalculationBasis(offer),offer)});
