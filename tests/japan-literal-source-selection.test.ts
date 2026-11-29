import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {japanLiteralSourceSelectionSql,JapanSourceSelectionTooLarge} from '../apps/web/lib/catalog/japan-source-selection-sql';
import type {AjesSourceSelection} from '../apps/web/lib/catalog/japan-source-selection';
import {japanLocalPowerHp,japanSupplierPower,japanUnknownPower} from '../apps/web/lib/catalog/japan-source-power';
import {japanSourceBody} from '../apps/web/lib/catalog/japan-source-body';
import {ajesQuery} from '../apps/web/lib/catalog/ajes-query';

const power=(patch:Record<string,unknown>={}):AjesSourceSelection=>({version:1,power:{to:160,models:[],ids:[],ownerModels:[],...patch}} as AjesSourceSelection);
const body=(patch:Record<string,unknown>={}):AjesSourceSelection=>({version:1,body:{models:[],ids:[],pickupCandidates:false,...patch}} as AjesSourceSelection);
type Row={id:string;marka_name?:string;model_name?:string;year?:number;pw?:string;body_type?:string;grade?:string};
/** Execute the actual boolean/LIKE/IN/year predicates. Only numeric PW affinity
 * is adapted to SQLite; this finite oracle does not prove AJ parser/collation. */
function selected(sql:string,rows:Row[]):string[]{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table stats(id text,marka_name text,model_name text,year integer,pw text,body_type text,grade text)');
  const insert=db.prepare('insert into stats values(?,?,?,?,?,?,?)');
  for(const row of rows)insert.run(row.id,row.marka_name??'TOYOTA',row.model_name??'OTHER',row.year??2023,row.pw??'220',row.body_type??'',row.grade??'');
  const numeric=sql.replace(/\bpw\s*(>=|<=|>|<)\s*(\d+)/g,'cast(pw as real)$1$2');
  return (db.prepare('select id from stats where '+numeric+' order by id').all() as Array<{id:string}>).map(row=>row.id);
 }finally{db.close();}
}
const forbidden=/\b(?:cast|regexp|replace|length|char_length|case)\b/i;

test('literal raw directory names retain spelling, trimmed wire edges and exact annual associations',()=>{
 const selection=power({models:[
  {make:'AUDI',model:'A4',years:[2023]},
  {make:'AUDI',model:'A 4',years:[2022]},
  {make:'ＡＵＤＩ',model:'Ａ４',years:[2023]},
 ]});
 const sql=japanLiteralSourceSelectionSql(selection,'k');
 assert.doesNotMatch(sql,forbidden);assert(sql.includes("'%Ａ４%'"));
 assert.deepEqual(selected(sql,[
  {id:'trim',marka_name:' AUDI ',model_name:' A4 ',year:2023},
  {id:'space',marka_name:'AUDI',model_name:'A 4',year:2022},
  {id:'wide',marka_name:'ＡＵＤＩ',model_name:'Ａ４',year:2023},
  {id:'wrong-year',marka_name:'AUDI',model_name:'A4',year:2022},
  {id:'wrong-make',marka_name:'TOYOTA',model_name:'A4',year:2023},
 ]),['space','trim','wide']);
});

test('manual and annual candidates survive contrary PW while canonical IDs use IN',()=>{
 const sql=japanLiteralSourceSelectionSql(power({ids:['manual'],models:[{make:'AUDI',model:'A4',years:[2023]}]}),'k');
 const local={id:'ajes-stats-manual',market:'japan',sourceId:'ajes_japan_feed',powerHp:150,operational:{raw:{sourcePower:'220'}}};
 assert.equal(japanLocalPowerHp(local),150);assert.equal(japanSupplierPower(local),undefined);
 assert.deepEqual(selected(sql,[{id:'manual'},{id:'manual-other'},{id:'annual',marka_name:'AUDI',model_name:'A4'},{id:'ordinary'}]),['annual','manual']);
 assert.match(sql,/id in \('manual'\)/);assert.doesNotMatch(sql,forbidden);
});

test('canonical ID IN does not claim an entity or NFKC wire identity preimage',()=>{
 const sql=japanLiteralSourceSelectionSql(power({ids:['1']}),'k');
 assert.deepEqual(selected(sql,[{id:'1'},{id:'&#49;'},{id:'１'},{id:'11'}]),['1']);
});

test('directory owner models remain candidates without claiming hybrid or exact power admission',()=>{
 const sql=japanLiteralSourceSelectionSql(power({ownerModels:[{make:'HONDA',model:'STEP WGN'}]}),'k');
 assert.deepEqual(selected(sql,[{id:'owner',marka_name:'HONDA',model_name:'STEP WGN',year:2009},
  {id:'other-make',marka_name:'TOYOTA',model_name:'STEP WGN'}]),['owner']);
 assert.doesNotMatch(sql,forbidden);
});

test('U keeps malformed positive prefixes and all other unknown PW under the same body selection',()=>{
 const selection={...power(),body:{models:[{make:'AUDI',model:'A4',years:[2023]}],ids:[],pickupCandidates:false}};
 const sql=japanLiteralSourceSelectionSql(selection,'u');
 const rows=[{id:'malformed',marka_name:'AUDI',model_name:'A4',pw:'400x'},
  {id:'empty',marka_name:'AUDI',model_name:'A4',pw:''},
  {id:'known-high',marka_name:'AUDI',model_name:'A4',pw:'220'},
  {id:'wrong-body',model_name:'OTHER',pw:''}];
 assert.deepEqual(selected(sql,rows),['empty','known-high','malformed']);
 const unknown=rows.filter(row=>japanUnknownPower({id:'ajes-stats-'+row.id,market:'japan',sourceId:'ajes_japan_feed',operational:{raw:{sourcePower:row.pw}}}));
 assert.deepEqual(selected(sql,unknown),['empty','malformed']);
 assert.doesNotMatch(sql,forbidden);
});

test('body without an observed field emits no invented body column and retains manual exceptions in K',()=>{
 const selection={...power(),body:{models:[{make:'AUDI',model:'Q3',years:[2023]}],ids:['body-edit'],pickupCandidates:false}};
 const sql=japanLiteralSourceSelectionSql(selection,'k');
 assert.doesNotMatch(sql,/body_type/i);
 assert.deepEqual(selected(sql,[{id:'body-edit'},{id:'no-body'},{id:'body-only',marka_name:'AUDI',model_name:'Q3'}]),['body-edit']);
});

test('observed BODY_TYPE is an overinclusive candidate; SUV and offroad stay distinct locally',()=>{
 const sql=japanLiteralSourceSelectionSql(body({sourceBody:{field:'BODY_TYPE',labels:['suv','crossover']}}));
 const rows=[{id:'suv',body_type:'SUV'},{id:'offroad',body_type:'OFFROAD'},{id:'empty',body_type:''}];
 assert.deepEqual(selected(sql,rows),['offroad','suv']);
 const accepted=rows.filter(row=>japanSourceBody(row.body_type)==='suv');
 assert.deepEqual(selected(sql,accepted),['suv']);assert.doesNotMatch(sql,forbidden);
});

test('empty body candidates stay empty and pickup candidates keep established literal LIKE grammar',()=>{
 assert.equal(japanLiteralSourceSelectionSql(body()),'(1=0)');
 const sql=japanLiteralSourceSelectionSql(body({pickupCandidates:true}),undefined,20000);
 assert.doesNotMatch(sql,forbidden);assert.doesNotMatch(sql,/body_type/);
 assert.deepEqual(selected(sql,[{id:'pickup',model_name:'HILUX'},{id:'other',model_name:'COROLLA'}]),['pickup']);
});

test('all full names and independent year groups survive compact grouping',()=>{
 const models=Array.from({length:12},(_,i)=>({make:i%2?'MAKER B':'MAKER A',model:'MODEL '+String(i).padStart(2,'0'),years:[2010+i]}));
 const sql=japanLiteralSourceSelectionSql(power({models}),'k');
 const rows=models.map((row,i)=>({id:'row-'+String(i).padStart(2,'0'),marka_name:row.make,model_name:row.model,year:row.years[0]}));
 assert.deepEqual(selected(sql,rows),rows.map(row=>row.id));
 assert.deepEqual(selected(sql,rows.map(row=>({...row,year:2008}))),[]);
 for(const row of models)assert(sql.includes(`'%${row.model}%'`));
});

test('a repeated make is factored before model/year associations are broadened',()=>{
 const models=Array.from({length:8},(_,i)=>({make:'TOYOTA',model:'MODEL '+i,years:[2010+i]}));
 const selection=power({models}),exact=japanLiteralSourceSelectionSql(selection,'k');
 assert(new URLSearchParams({sql:exact}).toString().length-4>900);
 const compact=japanLiteralSourceSelectionSql(selection,'k',900);
 const rows=models.map((row,i)=>({id:'row-'+i,marka_name:row.make,model_name:row.model,year:row.years[0]}));
 assert.deepEqual(selected(compact,rows),rows.map(row=>row.id));
 assert.deepEqual(selected(compact,rows.map(row=>({...row,year:row.year===2017?2010:row.year+1}))),[]);
 assert.deepEqual(selected(compact,rows.map(row=>({...row,marka_name:'OTHER'}))),[]);
 assert.doesNotMatch(compact,forbidden);
});

test('encoded budget keeps an exact fit and compaction retains candidates before rejecting an impossible budget',()=>{
 const selection=power({models:[{make:'ＡＵＤＩ',model:'Ａ４',years:[2022,2023]}]});
 const sql=japanLiteralSourceSelectionSql(selection,'k');
 const budget=new URLSearchParams({sql}).toString().length-4;
 assert.equal(japanLiteralSourceSelectionSql(selection,'k',budget),sql);
 const compact=japanLiteralSourceSelectionSql(selection,'k',budget-1);
 assert(new URLSearchParams({sql:compact}).toString().length-4<=budget-1);
 assert.deepEqual(selected(compact,[{id:'candidate',marka_name:'ＡＵＤＩ',model_name:'Ａ４',year:2022},
  {id:'unrelated',model_name:'OTHER',year:2022}]),['candidate']);
 assert.doesNotMatch(compact,/1=1/);
 assert.throws(()=>japanLiteralSourceSelectionSql(selection,'k',0),JapanSourceSelectionTooLarge);
});

test('55 observed models keep every annual candidate, owner and edited ID within the shared LIST/COUNT reserve',()=>{
 const makes=['TOYOTA','HONDA','NISSAN','SUZUKI','MAZDA','SUBARU','MITSUBISHI','DAIHATSU'];
 const models=Array.from({length:55},(_,i)=>({make:makes[i%makes.length],model:'MODEL '+String(i).padStart(2,'0')+' TOURING',
  years:Array.from({length:19},(_,j)=>2008+j).filter(year=>(year+i)%4!==0)}));
 const selection=power({models,ids:['manual'],ownerModels:[{make:'HONDA',model:'STEP WGN'}]});
 const original=JSON.stringify(selection),exact=japanLiteralSourceSelectionSql(selection,'k',30000);
 assert(new URLSearchParams({sql:exact}).toString().length-4>4010,'the uncompressed real-query reserve is insufficient');
 const compact=japanLiteralSourceSelectionSql(selection,'k',4010);
 assert.doesNotMatch(compact,forbidden);assert.doesNotMatch(compact,/1=1/);
 for(const row of models)assert(compact.includes(`'%${row.model}%'`),'every full source spelling remains present');
 const rows=models.flatMap((row,i)=>row.years.map(year=>({id:`row-${i}-${year}`,marka_name:' '+row.make+' ',model_name:' '+row.model+' ',year})));
 rows.push({id:'owner',marka_name:'HONDA',model_name:'STEP WGN',year:2009},
  {id:'manual',marka_name:'OTHER',model_name:'OTHER',year:2023});
 assert.deepEqual(selected(compact,[...rows,{id:'unrelated',model_name:'UNRELATED'}]),rows.map(row=>row.id).sort());
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 const scope={table:'stats' as const,powerTo:160,sourceSelection:selection,sourceSelectionMode:'literal' as const,sourcePhase:'k' as const};
 const queries=[{}, {page:1000000,pageSize:48}, {sort:'auctionDateDesc,mileageDesc,totalRubDesc,year'},
  {aggregate:'count' as const}, {aggregate:'count' as const,countIdentity:true as const}].map(patch=>ajesQuery({...scope,...patch}).sql);
 for(const sql of queries){
  assert(new URLSearchParams({sql}).toString().length<=6000);
  assert.equal(where(sql),where(queries[0]),'LIST, COUNT and continuation use identical candidate membership');
  assert(sql.includes(compact));
 }
 assert.equal(JSON.stringify(selection),original,'compilation does not change descriptor/cursor identity');
});

test('normalized descriptors and invalid phase, bounds or root fields are rejected even in broad U',()=>{
 for(const selection of [power({modelTokens:[]}),power({modelTokens:undefined}),power({ownerStepwgn:true}),
  {...body(),body:{...body().body,modelTokens:[]}},power({to:160.5}),power({from:170,to:160}),{...power(),extra:true}]){
  assert.throws(()=>japanLiteralSourceSelectionSql(selection as AjesSourceSelection,'u'),/ajes_invalid_query/);
 }
 assert.throws(()=>japanLiteralSourceSelectionSql(power()),/ajes_invalid_query/);
 assert.throws(()=>japanLiteralSourceSelectionSql(body(),'k'),/ajes_invalid_query/);
 assert.throws(()=>japanLiteralSourceSelectionSql(power(),'k',-1),/ajes_invalid_query/);
});

test('source names, IDs, years and observed fields cannot introduce SQL or silently disappear',()=>{
 const badRows=[
  {make:"AUDI' or 1=1 --",model:'A4',years:[2023]},
  {make:'AUDI',model:'A4\\',years:[2023]},
  {make:'AUDI',model:'A4%',years:[2023]},
  {make:'AUDI',model:' A4',years:[2023]},
  {make:'AUDI',model:'A4',years:[]},
  {make:'AUDI',model:'A4',years:['2023']},
  {make:'AUDI',model:'A4',years:[2023.5]},
  {make:'AUDI',model:'A4',years:[2007]},
  {make:'AUDI',model:'A4',years:[2023],extra:true},
 ];
 for(const row of badRows)assert.throws(()=>japanLiteralSourceSelectionSql(power({models:[row]}),'u'),/ajes_invalid_query/);
 for(const id of ["x' or 1=1",' x','x%','x;drop'])assert.throws(()=>japanLiteralSourceSelectionSql(power({ids:[id]}),'u'),/ajes_invalid_query/);
 for(const sourceBody of [{field:'UNKNOWN',labels:['suv']},{field:'BODY_TYPE',labels:[]},{field:'BODY_TYPE',labels:["suv'"]},null])
  assert.throws(()=>japanLiteralSourceSelectionSql(body({sourceBody})),/ajes_invalid_query/);
 assert.throws(()=>japanLiteralSourceSelectionSql(body({pickupCandidates:'yes'})),/ajes_invalid_query/);
});

test('default body priority changes only ordering while K, U, COUNT and continuation membership stay exact',()=>{
 const sourceSelection=power({models:[{make:'TOYOTA',model:'POWER ONLY',years:[2023]}],ids:['power-edit']});
 const priority={version:1,models:['Q3 PLUS','Q3','RAV4'],ids:['body-edit']};
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 for(const phase of ['k','u'] as const){
  const scope={table:'stats',powerTo:160,sourceSelection,sourceSelectionMode:'literal',sourcePhase:phase};
  for(const patch of [{},{page:1000000,pageSize:48},{aggregate:'count'},{aggregate:'count',countIdentity:true}]){
   const plain=ajesQuery({...scope,...patch}).sql,ranked=ajesQuery({...scope,...patch,sourceBodyPriority:priority}).sql;
   assert.equal(where(ranked),where(plain),'ranking must not intersect or recompact the power WHERE');
   assert(new URLSearchParams({sql:ranked}).toString().length<=6000);
   if(patch.aggregate)assert.equal(ranked,plain,'COUNT validates the same reserve without executing an order');
   else assert.match(ranked,/order by case when .* then 0 else 1 end, auction_date desc, id asc/);
  }
 }
 const ordinary={table:'stats',sourceBodyPriority:priority};
 assert.equal(where(ajesQuery(ordinary).sql),where(ajesQuery({table:'stats'}).sql));
 assert.equal(ajesQuery(ordinary).sql,ajesQuery({...ordinary,sort:''}).sql);
 assert.equal(ajesQuery(ordinary).sql,ajesQuery({...ordinary,sort:'updatedAt'}).sql);
 for(const sort of ['totalRub','totalRubDesc','year','yearAsc','mileage','mileageDesc','auctionDateAsc','auctionDateDesc'])
  assert.equal(ajesQuery({...ordinary,sort}).sql,ajesQuery({table:'stats',sort}).sql);
});

test('body ranking retains full names and IDs, with NULL and unmatched rows in the broad tail',()=>{
 const sourceBodyPriority={version:1,models:['RAV4','Q3 PLUS','Q3','RAV4'],ids:['manual','manual']};
 const sql=ajesQuery({table:'stats',sourceBodyPriority}).sql;
 const order=sql.split(' order by ')[1].split(' limit ')[0];
 assert.match(order,/model_name like '%RAV4%'/);assert.match(order,/model_name like '%Q3%'/);
 assert.match(order,/id in \('manual'\)/);assert.doesNotMatch(order,/year|marka_name/);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table stats(id text,model_name text,auction_date text)');
  const insert=db.prepare('insert into stats values(?,?,?)');
  for(const [id,model,date] of [['null',null,'2026-11-29'],['tail','SOURCE ONLY','2026-11-28'],
   ['full',' Q3 PLUS ','2026-11-27'],['manual','UNKNOWN','2026-11-26'],['second','RAV4','2026-11-25']])insert.run(id,model,date);
  assert.deepEqual(db.prepare('select id from stats order by '+order).all().map(row=>row.id),['full','manual','second','null','tail']);
 }finally{db.close();}
 assert.deepEqual(sourceBodyPriority.models,['RAV4','Q3 PLUS','Q3','RAV4'],'compilation never mutates cursor input');
});

test('priority validates the same combined reserve for every LIST and COUNT and refuses truncation',()=>{
 const sourceSelection=power(),models=Array.from({length:200},(_,i)=>'COMPLETE MODEL '+String(i).padStart(3,'0')+' TOURING');
 const scope={table:'stats',powerTo:160,sourceSelection,sourceSelectionMode:'literal',sourcePhase:'k'};
 let fits=0;
 for(let length=1;length<=models.length;length++){
  try{ajesQuery({...scope,sourceBodyPriority:{version:1,models:models.slice(0,length),ids:[]}});fits=length;}
  catch(error){assert(error instanceof JapanSourceSelectionTooLarge);break;}
 }
 assert(fits>0&&fits<models.length,'a finite combined boundary is enforced before truncating any model');
 for(const patch of [{},{page:1000000,pageSize:48},{aggregate:'count'},{aggregate:'count',countIdentity:true}]){
  const fit=ajesQuery({...scope,...patch,sourceBodyPriority:{version:1,models:models.slice(0,fits),ids:[]}}).sql;
  assert(new URLSearchParams({sql:fit}).toString().length<=6000);
  assert.throws(()=>ajesQuery({...scope,...patch,sourceBodyPriority:{version:1,models:models.slice(0,fits+1),ids:[]}}),JapanSourceSelectionTooLarge);
 }
});

test('priority metadata cannot introduce SQL, invent a source column, or enter detail/directory queries',()=>{
 const valid={version:1,models:['RAV4'],ids:['manual']};
 for(const sourceBodyPriority of [null,{...valid,version:2},{...valid,extra:true},{...valid,models:["RAV4' or 1=1"]},
  {...valid,models:['RAV%']},{...valid,models:[' RAV4']},{...valid,ids:['manual;']},{...valid,ids:null}])
  assert.throws(()=>ajesQuery({table:'stats',sourceBodyPriority}),/ajes_invalid_query/);
 for(const scope of [{table:'main'},{table:'stats',aggregate:'models'},{table:'stats',id:'manual'},
  {table:'stats',sourceModelCandidates:true,aggregate:'models'}])
  assert.throws(()=>ajesQuery({...scope,sourceBodyPriority:valid}),/ajes_invalid_query/);
});
