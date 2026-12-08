import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {japanDriveSql,enrichJapanDrive} from '../apps/web/lib/catalog/japan-drive';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {ajesCatalogQuery,ajesQuery,AjesCursorRefreshRequired} from '../apps/web/lib/catalog/ajes-query';
import {ajesSourceScopeSupportsExactCount} from '../apps/web/lib/catalog/ajes-census';
import {readFilteredAjesPage} from '../apps/web/lib/catalog/ajes-filtered-page';
import type {CalculationIndex,CalculationFact} from '../apps/web/lib/encyclopedia/calculation-index';

type Row={id:number;make:string;model:string;chassis:string;grade:string;priv:string|null;description?:string};
function database(rows:Row[]){
 const db=new DatabaseSync(':memory:');
 db.function('regexp',(pattern,value)=>value===null?null:Number(new RegExp(String(pattern).replaceAll('[:alnum:]','\\p{L}\\p{N}'),'iu').test(String(value))));
 db.function('concat_ws',{varargs:true},(separator,...values)=>values.filter(value=>value!==null).join(String(separator)));
 db.exec('create table cars(id integer primary key,marka_name text,model_name text,kuzov text,grade text,priv text)');
 const insert=db.prepare('insert into cars values(?,?,?,?,?,?)');
 for(const row of rows)insert.run(row.id,row.make,row.model,row.chassis,row.grade,row.priv);
 return db;
}
const offer=(row:Row)=>enrichJapanDrive({id:String(row.id),market:'japan',make:row.make,model:row.model,year:2023,
 trim:row.grade,chassisCode:row.chassis,operational:{sourceDescription:row.description,raw:{sourceDrive:row.priv}}});
const row=(id:number,chassis='RE3',patch:Partial<Row>={}):Row=>({id,make:'HONDA',model:'CR-V',chassis,grade:'X',priv:null,...patch});
const at='2026-12-08T00:00:00.000Z';

test('candidate SQL keeps description-only and ambiguous rows as candidates; final local drive is exact',()=>{
 const rows=[
  row(1,'UNKNOWN',{description:'Полный привод'}),row(2,'UNKNOWN',{description:'NOT AWD'}),
  row(3,'HA36S',{make:'SUZUKI',model:'ALTO'}),row(4,'RE4',{priv:'FF'}),row(5,'RE4',{priv:'2WD'}),
  row(6,'UNKNOWN',{grade:'4WD車'}),row(7,'UNKNOWN',{model:'Fixture xDrive20d'}),row(8,'RE4',{priv:'---'}),
  row(9,'UNKNOWN',{priv:'4WD',description:'2WD / FWD'}),row(10,'RE4',{priv:'FF,FULLTIME4WD'}),
 ];
 const db=database(rows);
 try{
  const candidates=db.prepare('select id from cars where '+japanDriveSql('awd')+' order by id').all().map(value=>Number(value.id));
  assert.deepEqual(candidates,[1,2,3,6,7,8,9,10]);
  const filter=ajesResultFilter({market:'japan',drive:'awd'});
  assert.deepEqual(candidates.filter(id=>filter.matches(offer(rows.find(value=>value.id===id)!))),[1,7,8,9]);
  assert.equal(ajesSourceScopeSupportsExactCount(ajesCatalogQuery({market:'japan',drive:'awd'})),false);
 }finally{db.close();}
});

test('real filtered-page continuation reaches late AWD rows, keeps order and never exposes candidate count as exact',async()=>{
 const rows=[row(0,'RE4',{priv:'FF'}),row(1,'RE4',{priv:'2WD'})];
 for(let i=0;i<48;i++)rows.push(row(rows.length));
 for(let i=0;i<72;i++)rows.push(row(rows.length,i%3===0?'RE4':i%3===1?'HA36S':'UNKNOWN',i%3===1?{make:'SUZUKI',model:'ALTO'}:{}));
 for(let i=0;i<60;i++)rows.push(row(rows.length,i%2===0?'RE4':'RE3'));
 const db=database(rows),filter=ajesResultFilter({market:'japan',drive:'awd'});
 const expected=rows.filter(value=>filter.matches(offer(value))).map(value=>String(value.id));
 const visited:number[]=[];
 const read=async(page:number)=>{
  visited.push(page);
  const source=db.prepare('select id from cars where '+japanDriveSql('awd')+' order by id limit 24 offset ?').all((page-1)*24)
   .map(value=>rows.find(row=>row.id===Number(value.id))!);
  return {items:source.map(offer).filter(value=>filter.matches(value)),received:source.length,observedAt:at};
 };
 const base={pageSize:24,read,fillRequestedPage:true,cursorKey:'japan-drive-candidates-v1:awd:fixture-epoch',itemKey:(value:{id:string})=>value.id};
 try{
  assert.ok(Number(db.prepare('select count(*) as n from cars where '+japanDriveSql('awd')).get()!.n)>expected.length);
  const first=await readFilteredAjesPage({...base,page:1});
  assert.deepEqual(first.items.map(value=>value.id),expected.slice(0,24));
  assert.deepEqual(visited,[1,2,3,4,5],'AWD membership may begin beyond the first source page');
  assert.equal(first.reads,5);assert.equal(first.hasMore,true);assert.equal('total' in first,false);
  assert.equal(first.partial,false);assert.equal(first.scanLimited,false);
  const second=await readFilteredAjesPage({...base,page:2,after:first.nextCursor});
  assert.deepEqual(second.items.map(value=>value.id),expected.slice(24,48));
  assert.equal(second.reads,2);assert.equal(second.hasMore,true);
  const third=await readFilteredAjesPage({...base,page:3,after:second.nextCursor});
  assert.deepEqual(third.items.map(value=>value.id),expected.slice(48));
  assert.equal(third.hasMore,false);
  assert.equal(new Set([...first.items,...second.items,...third.items].map(value=>value.id)).size,expected.length);
  const before=visited.length;
  await assert.rejects(()=>readFilteredAjesPage({...base,page:2,after:first.nextCursor,cursorKey:'japan-drive-candidates-v1:fwd:fixture-epoch'}),AjesCursorRefreshRequired);
  assert.equal(visited.length,before,'a changed drive cannot read using an old cursor');
 }finally{db.close();}
});

test('rare matches beyond eight source pages remain reachable only on explicit continuation',async()=>{
 const rows=Array.from({length:193},(_,id)=>row(id,id===192?'RE4':'RE3'));
 const db=database(rows),filter=ajesResultFilter({market:'japan',drive:'awd'}),visited:number[]=[];
 const read=async(page:number)=>{
  visited.push(page);
  const source=db.prepare('select id from cars where '+japanDriveSql('awd')+' order by id limit 24 offset ?').all((page-1)*24).map(value=>rows[Number(value.id)]);
  return {items:source.map(offer).filter(value=>filter.matches(value)),received:source.length,observedAt:at};
 };
 const base={pageSize:24,read,fillRequestedPage:true,cursorKey:'japan-drive-candidates-v1:rare-awd',itemKey:(value:{id:string})=>value.id};
 try{
  const first=await readFilteredAjesPage({...base,page:1});
  assert.deepEqual(first.items,[]);assert.equal(first.reads,8);assert.equal(first.scanLimited,true);
  assert.equal(first.hasMore,true);assert.ok(first.nextCursor);assert.equal('total' in first,false);
  assert.deepEqual(visited,[1,2,3,4,5,6,7,8]);
  const second=await readFilteredAjesPage({...base,page:2,after:first.nextCursor});
  assert.deepEqual(second.items.map(value=>value.id),['192']);assert.equal(second.reads,1);assert.equal(second.hasMore,false);
  assert.deepEqual(visited,[1,2,3,4,5,6,7,8,9]);
 }finally{db.close();}
});

test('a stale candidate recovery cannot authorize more source reads or a fresh continuation',async()=>{
 let calls=0;
 const filter=ajesResultFilter({market:'japan',drive:'awd'});
 const result=await readFilteredAjesPage({page:1,pageSize:24,fillRequestedPage:true,cursorKey:'japan-drive-candidates-v1:stale',itemKey:(value:{id:string})=>value.id,
  read:async()=>{calls++;return {items:[row(1,'RE4'),row(2,'RE3')].map(offer).filter(value=>filter.matches(value)),received:24,observedAt:at,partial:true,stale:true};},
 });
 assert.equal(calls,1);assert.deepEqual(result.items.map(value=>value.id),['1']);
 assert.equal(result.partial,true);assert.equal(result.stale,true);assert.equal(result.hasMore,false);assert.equal(result.nextCursor,null);assert.equal('total' in result,false);
});

test('large annual knowledge cannot grow the supplier request and opposite source-drive constraints remain',()=>{
 const facts:CalculationFact[]=Array.from({length:2500},(_,i)=>({make:'Fixture',model:'Car'+i,modelId:'m'+i,variantId:'v'+i,revision:'r',year:2023,
  trims:['X'],constraints:{chassisCode:'T'+i},values:{drive:'awd'},sources:{drive:{kind:'manufacturer',markets:['japan']}},chassisDriveComplete:true}));
 const index:CalculationIndex={version:1,digest:'fixture',manifestDigest:'fixture',createdAt:at,models:{fixture:facts}};
 for(const selection of ['awd','fwd','rwd','awd|fwd|rwd']){
  assert.equal(japanDriveSql(selection,index),japanDriveSql(selection));
  assert.ok(new URLSearchParams({sql:ajesQuery({drive:selection},index).sql}).toString().length<6000);
 }
});
