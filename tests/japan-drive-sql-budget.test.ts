import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {enrichJapanDrive} from '../apps/web/lib/catalog/japan-drive';
import {ajesQuery,ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';
import {heavyVehicleFamilies,heavyVehicleSqlExclusion} from '../apps/web/lib/catalog/heavy-vehicle-families';
import {japanHeavyVehicleSqlExclusion} from '../apps/web/lib/catalog/japan-vehicle-policy';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {ajesErrorResponse} from '../apps/web/lib/catalog/ajes-error-response';
import {japanChassisDriveRows,lookupJapanChassisDrive} from '../apps/web/lib/encyclopedia/japan-chassis-drive';
import {stepwgnOwnerSql} from '../apps/web/lib/catalog/japan-owner-specifications';
function database(){
 const db=new DatabaseSync(':memory:');
 db.function('regexp',(pattern,value)=>value===null?null:Number(new RegExp(String(pattern).replaceAll('[:alnum:]','\\p{L}\\p{N}'),'iu').test(String(value))));
 db.function('concat_ws',{varargs:true},(separator,...values)=>values.filter(value=>value!==null).join(String(separator)));
 return db;
}

function ordinaryCandidates(db:DatabaseSync,drive:string){
 const columns=new Set(db.prepare('pragma table_info(cars)').all().map(row=>String(row.name)));
 const defaults:Record<string,string>={marka_name:"'HONDA'",model_name:"'CR-V'",year:'2023',auction_type:'2',status:"'Sold'",finish:'100000',auction_date:"'2026-12-08'"};
 const extra=Object.entries(defaults).filter(([name])=>!columns.has(name)).map(([name,value])=>value+' as '+name);
 db.exec('drop view if exists stats');
 db.exec('create temp view stats as select cars.*'+(extra.length?', '+extra.join(', '):'')+' from cars');
 const size=Number(db.prepare('select count(*) as n from cars').get()!.n),ids:number[]=[];
 for(let page=1;page<=Math.ceil(size/48);page++){
  const sql=ajesQuery({drive,page,pageSize:48}).sql;
  assert.equal(sql,ajesQuery({page,pageSize:48}).sql,'drive retains the identical ordinary source query');
  ids.push(...db.prepare(sql).all().map(row=>Number(row.id)));
 }
 return ids;
}
test('ordinary source rows retain NULL, explicit opposite codes and manual corrections for exact local drive filtering',()=>{
 type Drive='awd'|'fwd'|'rwd';
 const rows:Array<{priv:string|null;chassis?:string;drive?:Drive;expected?:Drive}>=[
  {priv:null,chassis:'RE4',expected:'awd'},
  {priv:'',chassis:'RE4',expected:'awd'},
  {priv:'---',chassis:'RE4',expected:'awd'},
  {priv:'unknown'},
  ...['4WD','AWD','FULLTIME4WD','4W','4X4'].map(priv=>({priv,expected:'awd' as const})),
  ...['FF','FWD'].map(priv=>({priv,chassis:'RE4',expected:'fwd' as const})),
  ...['FR','RWD'].map(priv=>({priv,chassis:'RE4',expected:'rwd' as const})),
  {priv:'2WD',chassis:'RE4'},
  {priv:'4X2',chassis:'RE4'},
  {priv:'awd',expected:'awd'},
  {priv:' 4wd ',expected:'awd'},
  {priv:'\tff\n',chassis:'RE4',expected:'fwd'},
  {priv:'fr ',chassis:'RE4',expected:'rwd'},
  {priv:' fwd',chassis:'RE4',expected:'fwd'},
  {priv:'rWd',chassis:'RE4',expected:'rwd'},
  {priv:' 2wd ',chassis:'RE4'},
  {priv:' 4x2 ',chassis:'RE4'},
  {priv:'4WD FWD'},
  {priv:'FF,FULLTIME4WD',chassis:'RE4'},
  {priv:'AWD?'},
  {priv:'NOT AWD',chassis:'RE4'},
  {priv:'ＡＷＤ',expected:'awd'},
  {priv:'---',chassis:'RE4',drive:'rwd',expected:'rwd'},
  {priv:'FF',chassis:'RE4',drive:'awd',expected:'awd'},
  {priv:'2WD',chassis:'RE4',drive:'awd',expected:'awd'},
  {priv:'4X2',chassis:'RE4',drive:'awd',expected:'awd'},
  {priv:'2WD'},
 ];
 for(const collation of ['BINARY','NOCASE','RTRIM']){
  const db=database();
  try{
   db.exec('create table cars(id integer,priv text collate '+collation+')');
   const insert=db.prepare('insert into cars values(?,?)');
   rows.forEach((row,id)=>insert.run(id,row.priv));
   for(const selection of ['awd','fwd','rwd','awd|fwd','fwd|rwd','awd|fwd|rwd']){
    const candidates=ordinaryCandidates(db,selection);
    assert.deepEqual(candidates,rows.map((_,id)=>id),'no drive evidence excludes an ordinary source candidate');
    assert.ok(candidates.includes(0),'NULL remains a candidate for every drive');
    assert.ok(candidates.includes(3),'unknown stays a candidate, not an asserted drive');
    if(collation==='BINARY')for(const id of [15,16,17,18,19,20,21,22,27])
     assert.ok(candidates.includes(id),'unnormalised PRIV remains a candidate: '+id);
    const expected=rows.flatMap((row,id)=>row.expected&&selection.split('|').includes(row.expected)?[id]:[]);
    const actual=candidates.filter(id=>{
     const row=rows[id];
     const value=enrichJapanDrive({market:'japan',make:'Honda',model:'CR-V',year:2023,
      chassisCode:row.chassis||'UNKNOWN',trim:'X',drive:row.drive,operational:{raw:{sourceDrive:row.priv}}});
     return selection.split('|').includes(value.drive||'');
    });
    assert.deepEqual(actual,expected,collation+' / '+selection+' final local membership');
    if(selection==='awd')for(const id of [9,10,11,12,13,14])
     assert.ok(!actual.includes(id),'canonical opposite drive / 2WD remains excluded locally: '+id);
   }
  }finally{db.close();}
 }
});
test('ordinary source candidates retain every local match and reject opposite drive before visible pagination',()=>{
 const db=database();
 db.exec('create table cars(id integer,marka_name text,model_name text,year integer,kuzov text,grade text,priv text)');
 const rows:[string,string,string|null,string|null,string|null][]=[
  ['HONDA','DBA-RE4',null,null,'awd'],['HONDA','RE3','',null,'fwd'],
  ['HONDA','RE4','2WD',null,null],['HONDA','RE4','4WD FWD',null,null],
  ['HONDA','RE4','2WD AWD',null,null],['HONDA','RE4','AWD','FF','fwd'],
  ['SUZUKI','HA36S','',null,null],['SUZUKI','HA36S','SPORT-4WD',null,'awd'],
  ['SUZUKI','HA36S','4WD/FWD',null,null],['SUZUKI','HA36S','A4WD',null,null],
  ['OTHER','RE4','',null,null],['OTHER','NONE','(FR)',null,'rwd'],
  ['OTHER','NONE','2WD',null,null],['OTHER','NONE','2WD','FULLTIME4WD','awd'],
  ['HONDA','XRE4','',null,null],['HONDA','RE4X','',null,null],
  ['HONDA','RE4','', '2WD',null],['HONDA','RE4','','FF,FULLTIME4WD',null],
  ['OTHER','NONE','xDrive20d',null,'awd'],['OTHER','NONE','4WS',null,null],
  ['HONDA','RE4','NOT AWD',null,null],['HONDA','RE4','','---','awd'],
 ];
 const insert=db.prepare('insert into cars values(?,?,?,?,?,?,?)');
 rows.forEach(([make,code,grade,priv],id)=>insert.run(id,make,'TEST',2023,code,grade,priv));
 for(const selection of ['awd','fwd','rwd','awd|fwd','fwd|rwd','awd|fwd|rwd']){
  const candidates=ordinaryCandidates(db,selection);
  const expected=rows.flatMap((row,id)=>row[4]&&selection.split('|').includes(row[4])?[id]:[]);
  for(const id of expected)assert.ok(candidates.includes(id),selection+' must retain '+id);
  const result=candidates.filter(id=>{
   const [make,chassisCode,trim,sourceDrive]=rows[id];
   const offer=enrichJapanDrive({market:'japan',make,model:'TEST',year:2023,chassisCode,trim,operational:{raw:{sourceDrive}}});
   return selection.split('|').includes(offer.drive||'');
  });
  assert.deepEqual(result,expected,selection+' final local membership');
  if(selection==='awd')for(const id of [5,16])assert.ok(!result.includes(id),'authoritative FF / 2WD excludes AWD locally '+id);
 }
 db.close();
});
test('compact truck predicate preserves every existing family and separator boundary',()=>{
 const db=database();db.exec('create table cars(id integer,marka_name text,model_name text)');
 const insert=db.prepare('insert into cars values(?,?,?)');let id=0;
 const models=[...new Set(heavyVehicleFamilies.flatMap(g=>[...g.models]))];
 for(const make of [...heavyVehicleFamilies.map(g=>g.make),'FORD','SUZUKI'])for(const model of [...models,'HIACE','CARRY'])for(const suffix of ['',' X','-X','/X','X','_X'])insert.run(id++,make,model+suffix);
 for(const legacy of [false,true])for(const beforeLight of [false,true]){
  const read=(compact:boolean)=>db.prepare('select id from cars where '+heavyVehicleSqlExclusion(legacy,beforeLight,compact)+' order by id').all();
  assert.deepEqual(read(true),read(false));
 }
 db.close();
});
test('every reviewed Porsche type filters without supplier drive, retaining shared types and source conflicts',()=>{
 const db=database();db.exec('create table cars(id integer,marka_name text,model_name text,year integer,kuzov text,grade text,priv text)');
 const rows=japanChassisDriveRows().filter(r=>r.make==='Porsche');
 assert.ok(rows.length>=43,'retain every previously reviewed Porsche type while admitting the expanded corpus');
 const insert=db.prepare('insert into cars values(?,?,?,?,?,?,?)');
 rows.forEach((r,i)=>insert.run(i,'PORSCHE','TEST',2023,'3BA-'+r.chassisCode,'',''));
 for(const drive of ['awd','fwd','rwd']){
  const candidates=ordinaryCandidates(db,drive);
  const expected=rows.flatMap((r,i)=>r.complete!==false&&r.drives.length===1&&r.drives[0]===drive?[i]:[]);
  for(const id of expected)assert.ok(candidates.includes(id));
  const selected=candidates.filter(i=>enrichJapanDrive({market:'japan',make:'PORSCHE',model:'TEST',year:2023,chassisCode:'3BA-'+rows[i].chassisCode}).drive===drive);
  assert.deepEqual(selected,expected);
 }
 for(const code of ['992L30','G2ML1','G2NL1','35','53','EACA'])assert.equal(lookupJapanChassisDrive('Porsche',code),undefined);
 db.close();
});
test('single drivetrain queries remain well below a standard 8 KB request line',()=>{
 for(const drive of ['awd','fwd','rwd']){
  const bytes=new URLSearchParams({sql:ajesQuery({drive}).sql}).toString().length;
  assert.ok(bytes<6000,drive+': '+bytes);
 }
 // Wire compaction must not change the stored identity of equivalent queries.
 assert.ok(ajesSourceCacheSql(ajesQuery({}).sql).includes(heavyVehicleSqlExclusion()));
});
test('Japan power lists and counts fit the supplier URI budget without losing owner power rules',()=>{
 for(const table of ['stats','main'] as const)for(const aggregate of [undefined,'count'] as const)for(const power of [{powerTo:160},{powerFrom:100},{powerFrom:100,powerTo:160}]){
  const sql=ajesQuery({table,aggregate,...power}).sql;
  const bytes=new URLSearchParams({sql}).toString().length;
  assert.ok(bytes<6000,`${table}/${aggregate}: ${bytes}`);
  assert.ok(sql.includes(japanHeavyVehicleSqlExclusion()));
  assert.match(stepwgnOwnerSql(),/RP\[58\]/);
  assert.doesNotMatch(sql,/pw\s*(?:>=|<=|>|<)/i);
 }
 // Neither Japanese auction table may use supplier PW as a specification filter.
 for(const table of ['stats','main'] as const){
  assert.doesNotMatch(ajesQuery({table,powerTo:160}).sql,/pw\s*(?:>=|<=|>|<)/i);
  assert.ok(ajesQuery({table}).sql.includes(japanHeavyVehicleSqlExclusion()));
 }
 for(const table of ['china','korea'])assert.throws(()=>ajesQuery({table,powerTo:160}),/ajes_invalid_query/);
});
test('supplier URI limit is classified without leaking its response or credentials',async()=>{
 const client=createAjesClient({password:()=> 'private-fixture',assertEnabled:async()=>{},reserve:async()=>{},fetcher:async()=>new Response('private provider body',{status:414})});
 let failure:unknown;try{await client.read({drive:'awd'},'127.0.0.1');}catch(error){failure=error;}
 const response=ajesErrorResponse(failure),{sourceReceipt,...body}=response.body;
 assert.deepEqual({status:response.status,body},{status:503,body:{ok:false,error:'japan_search_unavailable',reason:'query_too_large'}});
 assert.equal(sourceReceipt?.outcome,'unavailable');assert.equal(sourceReceipt?.supplierAttempted,true);
 assert.doesNotMatch(JSON.stringify(response),/private-fixture|private provider body/);
});

test('the full registry uses ordinary source candidates and exact local membership after filtering',()=>{
 const db=database();db.exec('create table cars(id integer,marka_name text,model_name text,year integer,kuzov text,grade text,priv text)');
 const rows=japanChassisDriveRows();const insert=db.prepare('insert into cars values(?,?,?,?,?,?,?)');
 rows.forEach((r,i)=>insert.run(i,r.make.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace('MERCEDES-BENZ','MERCEDES BENZ'),'TEST',2023,'DBA-'+r.chassisCode,'',''));
 for(const selection of ['awd','fwd','rwd','awd|fwd|rwd']){
  const expected=rows.flatMap((r,i)=>{const drive=lookupJapanChassisDrive(r.make,r.chassisCode);return drive&&selection.split('|').includes(drive)?[i]:[];});
  const candidates=ordinaryCandidates(db,selection);
  const rawCount=candidates.length;
  assert.ok(rawCount>=expected.length,'candidate count is only an upper bound');
  const exact=candidates.filter(i=>selection.split('|').includes(enrichJapanDrive({market:'japan',make:rows[i].make,model:'TEST',year:2023,chassisCode:'DBA-'+rows[i].chassisCode}).drive||''));
  assert.deepEqual(exact,expected);
  assert.deepEqual(exact.slice(24,48),expected.slice(24,48));
 }
 assert.ok(rows.length>300);db.close();
});
