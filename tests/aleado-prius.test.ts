import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {aleadoPage} from '../apps/web/lib/catalog/aleado-index';
test('existing sold lots filter and count Prius hybrids without marking all Toyota as hybrids',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec('CREATE TABLE lots(id TEXT,section TEXT,day TEXT,make TEXT,model TEXT,chassis TEXT,year INTEGER,cc INTEGER,fuel TEXT,offer TEXT)');
 for(const [i,chassis] of ['DAA-ZVW30','ZVW51','MXWH60','MXWH61','ZVW52','ZVW60','ZVW65','OTHER'].entries()){
 const o={id:String(i),sourceId:'aleado_japan',market:'japan',make:'Toyota',model:'Prius',fuel:'petrol',year:2023,engineCc:1800,operational:{chassisCode:chassis}};
 db.prepare("INSERT INTO lots VALUES(?,'sold','2026-12-21','TOYOTA','PRIUS',?,2023,1800,'petrol',?)").run(o.id,chassis,JSON.stringify(o));
 }
 const q={market:'japan',make:'Toyota',model:'PRIUS',yearFrom:'2022',yearTo:'2024'};
 const h=aleadoPage(db,{...q,fuel:'hybrid'});
 assert.equal(h.total,7);
 assert.ok(h.items.every(x=>x.fuel==='hybrid'&&safePublicPricing(x).fuel==='hybrid'));
 assert.equal(aleadoPage(db,{...q,fuel:'petrol'}).total,1);
 assert.equal(aleadoPage(db,q).total,8);
 const rules=new Map([['TOYOTA|PRIUS|2023|OTHER|1800','hybrid']]);
 assert.equal(aleadoPage(db,{...q,fuel:'hybrid'},new Date(),false,rules).total,8);
 assert.equal(aleadoPage(db,{...q,fuel:'petrol'},new Date(),false,rules).total,0);
 }finally{db.close()}
});
