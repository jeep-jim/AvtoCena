import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {buildJapanPowerCandidatePlan,resolveJapanSourceSelection,resolveJapanLocalSourceSelection,japanSourceSelectionSql} from '../apps/web/lib/catalog/japan-source-selection';
import {japanSourceHeavyCandidateSql} from '../apps/web/lib/catalog/japan-source-selection-sql';
import {ajesQuery,ajesLot,ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';
import {heavyVehicleFamilies,heavyVehicleSqlExclusion} from '../apps/web/lib/catalog/heavy-vehicle-families';
import {japanHeavyVehicleSqlExclusion} from '../apps/web/lib/catalog/japan-vehicle-policy';
import type {CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';

/** SQLite's local oracle has TEXT but no CHARACTER SET casts/introducers.
 * Translate only the fixed operands and ASCII literals, retaining text casts.
 * This does not emulate MySQL charset/collation or prove AJ compatibility. */
const sqliteSelectionSql=(sql:string)=>sql
 .replace(/cast\((id|model_name) as char character set utf8mb4\)/g,'cast($1 as text)')
 .replace(/ regexp _utf8mb4'/g," regexp '")
 .replace(/\bpw\s*(>=|<=|>|<)\s*(\d+(?:\.\d+)?)/g,'cast(pw as real)$1$2');

const editorial={revision:'e1',entries:{}};
const index={version:1,digest:'d1',manifestDigest:'m1',createdAt:'2026-11-28T00:00:00Z',models:{
 'audi:a4':[
  {make:'Audi',model:'A4',year:2020,values:{powerHp:150}},
  {make:'Audi',model:'A4',year:2021,values:{powerHp:200}},
  {make:'Audi',model:'A4',year:2020,values:{powerKw:110}},
 ],
 '@astra-power30:audi:a4':[{year:0,values:{power30MinKw:100}}],
}} as unknown as CalculationIndex;

test('power plan retains only annual hp donors in range and the owner policy',()=>{
 const plan=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 assert.equal(plan.complete,true);assert.equal(plan.ownerStepwgn,true);
 assert.deepEqual(plan.models,[{modelKey:'audi:a4',make:'Audi',model:'A4',year:2020}]);
 const high=buildJapanPowerCandidatePlan({powerFrom:170,powerTo:210,index,editorial});
 assert.equal(high.ownerStepwgn,false);assert.equal(high.models[0].year,2021);
});
test('complete wire directory keeps every canonical spelling without manufacturing aliases',()=>{
 const plan=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 const sourceModels=[{make:'AUDI',model:'A4'},{make:'AUDI',model:'A 4'},{make:'AUDI',model:'A-4'},
  {make:'ＡＵＤＩ',model:'Ａ４'},{make:'HONDA',model:'STEP WGN'},{make:'TOYOTA',model:'A4'}];
 const resolved=resolveJapanSourceSelection({power:plan,sourceModels,directoryComplete:true});
 assert.equal(resolved.complete,true);assert.equal(resolved.selection!.power!.models.length,4);
 const known=japanSourceSelectionSql(resolved.selection!,'k'),unknown=japanSourceSelectionSql(resolved.selection!,'u');
 for(const name of ['A4','A 4','A-4','Ａ４','STEP WGN'])assert(known.includes(`'%${name}%'`));
 assert(known.includes('year=2020'));assert(!known.includes('year=2021'));assert(!known.includes("marka_name like '%TOYOTA%'"));
 assert(known.includes("pw>=0 and pw<=160 and pw!='' and pw!='0' and pw not like '%,%'"));
 assert(!known.includes('pw is null'));assert(!known.includes('pw+'));assert(!known.includes('pw*'));assert(!known.includes('regexp'));
 assert.equal(unknown,'(1=1)');
});
test('a stale or missing directory cannot establish complete local override coverage',()=>{
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 const result=resolveJapanSourceSelection({power,sourceModels:[],directoryComplete:false});
 assert.equal(result.complete,false);assert.equal(result.selection,null);assert(result.unresolved.includes('source_model_directory_incomplete'));
});
test('an unsupported exact entity spelling is reported, never silently removed or expanded to all models',()=>{
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 const result=resolveJapanSourceSelection({power,sourceModels:[{make:'AUDI',model:'A&#52;'}],directoryComplete:true});
 assert.equal(result.complete,false);assert.equal(result.selection,null);assert(result.unresolved.includes('source_model_spelling_unsupported'));
});
test('no index means no annual hp contribution and no extra directory needed outside owner range',()=>{
 const power=buildJapanPowerCandidatePlan({powerFrom:170,powerTo:210,index:null,editorial});
 const result=resolveJapanSourceSelection({power,sourceModels:[],directoryComplete:false});
 assert.equal(result.complete,true);assert.deepEqual(result.selection!.power!.models,[]);
});
test('body cohorts use the same exact alias resolution and combine with power, not a page-local sort',()=>{
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 const body={models:[{modelKey:'audi:a4',make:'Audi',model:'A4',year:2020}],ids:['saved-1'],sourceBody:{field:'BODY_TYPE' as const,labels:['SUV','Кроссовер']},pickupCandidates:false,complete:true,unresolved:[]};
 const result=resolveJapanSourceSelection({power,body,sourceModels:[{make:'AUDI',model:'A 4'}],directoryComplete:true});
 const sql=japanSourceSelectionSql(result.selection!,'k');
 assert.deepEqual(result.selection!.body!.ids,['saved-1']);
 assert(sql.includes("cast(id as char character set utf8mb4) regexp _utf8mb4'^(saved-1)$|[^A-Za-z0-9_-]'"),'canonical and normalized manual IDs remain source candidates');
 const withoutManual=japanSourceSelectionSql({...result.selection!,body:{...result.selection!.body!,ids:[]}},'k');
 assert(withoutManual.includes("body_type is not null and body_type!=''"));assert(withoutManual.includes(') and ('));
 assert(!sql.includes('body_type) in'),'source body aliases cannot silently narrow NFKC/whitespace variants');
});
test('missing body schema keeps representable known candidates explicitly incomplete',()=>{
 const body={models:[{modelKey:'audi:a4',make:'Audi',model:'A4',year:2020}],ids:['saved-1'],pickupCandidates:false,
  complete:false,unresolved:['body_source_schema_unobserved']};
 const result=resolveJapanSourceSelection({body,sourceModels:[{make:'AUDI',model:'A 4'}],directoryComplete:true});
 assert.equal(result.complete,false);assert(result.selection);assert.deepEqual(result.unresolved,['body_source_schema_unobserved']);
 const sql=japanSourceSelectionSql(result.selection);
 assert(sql.includes("cast(id as char character set utf8mb4) regexp _utf8mb4'^(saved-1)$|[^A-Za-z0-9_-]'"));
 assert(sql.includes("model_name like '%A 4%'"),'the model cohort remains selective alongside the manual exception');
 const modelOnly=japanSourceSelectionSql({...result.selection!,body:{...result.selection!.body!,ids:[]}});
 assert(modelOnly.includes("model_name like '%A 4%'"));assert(!modelOnly.includes('body_type'));
 const noIndex=resolveJapanSourceSelection({body:{...body,models:[],unresolved:['body_source_schema_unobserved','body_encyclopedia_unavailable']},sourceModels:[],directoryComplete:false});
 assert.equal(noIndex.complete,false);assert(noIndex.selection);
 assert.equal(japanSourceSelectionSql(noIndex.selection),"(cast(id as char character set utf8mb4) regexp _utf8mb4'^(saved-1)$|[^A-Za-z0-9_-]')");
 const invalid=resolveJapanSourceSelection({body:{...body,unresolved:['body_evidence_identity_invalid']},sourceModels:[{make:'AUDI',model:'A 4'}],directoryComplete:true});
 assert.equal(invalid.selection,null);
});
test('typed SQL descriptors reject injected fields, invalid ids, phases and raw SQL names',()=>{
 const power=buildJapanPowerCandidatePlan({powerTo:160,index:null,editorial});
 const {selection}=resolveJapanSourceSelection({power,sourceModels:[],directoryComplete:true});
 assert.throws(()=>japanSourceSelectionSql(selection!),/ajes_invalid_query/);
 assert.throws(()=>japanSourceSelectionSql({...selection!,sql:'1=1'} as any,'k'),/ajes_invalid_query/);
 assert.throws(()=>japanSourceSelectionSql({...selection!,power:{...selection!.power!,ids:["x' or 1=1"]}},'k'),/ajes_invalid_query/);
 assert.throws(()=>japanSourceSelectionSql({...selection!,power:{...selection!.power!,ids:123}} as any,'k'),/ajes_invalid_query/);
 assert.throws(()=>japanSourceSelectionSql({...selection!,power:{...selection!.power!,models:[{make:'AUDI',model:"A4'",years:[2020]}]}},'k'),/ajes_invalid_query/);
 assert.throws(()=>japanSourceSelectionSql({...selection!,power:{...selection!.power!,models:[{make:"AUDI' OR 1=1",model:'A4',years:[2020]}]}},'k'),/ajes_invalid_query/);
 assert.throws(()=>japanSourceSelectionSql({...selection!,power:{...selection!.power!,from:0}},'k'),/ajes_invalid_query/);
});
test('local-only body scope intersects annual power exceptions while manual clauses retain normalized identities',()=>{
 const selection:any={version:1,power:{from:1,to:160,models:[
  {make:'AUDI',model:'A4',years:[2020,2021]},{make:'TOYOTA',model:'POWER ONLY',years:[2020]},
 ],ids:['manual-power'],ownerModels:[]},body:{models:[{make:'AUDI',model:'A4',years:[2021,2022]}],ids:['manual-body'],pickupCandidates:false}};
 const before=JSON.stringify(selection),manual=japanSourceSelectionSql(selection,'k');
 assert(manual.includes("cast(id as char character set utf8mb4) regexp _utf8mb4'^(manual-body|manual-power)$|[^A-Za-z0-9_-]'"));
 assert(manual.includes("cast(id as char character set utf8mb4) regexp _utf8mb4'^(manual-body)$|[^A-Za-z0-9_-]'"));
 assert(!manual.includes('POWER ONLY'));assert(manual.includes("model_name like '%A4%' and year=2021"));
 const unedited={...selection,power:{...selection.power,ids:[]},body:{...selection.body,ids:[]}},sql=japanSourceSelectionSql(unedited,'k');
 assert(!sql.includes('POWER ONLY'));assert(!sql.includes('2020'));assert(sql.includes("model_name like '%A4%' and year=2021"));
 assert(sql.includes('pw>=0 and pw<=160'));
 assert.equal(JSON.stringify(selection),before,'SQL compilation does not mutate cursor identity');
 for(const patch of [{sourceBody:{field:'BODY_TYPE',labels:['suv']}},{pickupCandidates:true}]){
  const broad=japanSourceSelectionSql({...unedited,body:{...unedited.body,...patch}},'k');assert(broad.includes('POWER ONLY'));
 }
});
test('year compression preserves gaps and uses a range only for consecutive years',()=>{
 const base={version:1 as const,body:{models:[{make:'AUDI',model:'A4',years:[2023,2021,2022,2020,2020]}],ids:[],pickupCandidates:false}};
 const compact=japanSourceSelectionSql(base);assert(compact.includes('year>=2020 and year<=2023'));
 const gaps=japanSourceSelectionSql({...base,body:{...base.body,models:[{make:'AUDI',model:'A4',years:[2020,2022,2023]}]}});
 assert(gaps.includes('year in (2020,2022,2023)'));assert(!gaps.includes('year>=2020'));
 const pair=japanSourceSelectionSql({...base,body:{...base.body,models:[{make:'AUDI',model:'A4',years:[2020,2021]}]}});
 assert(pair.includes('year in (2020,2021)'));
});
test('small model descriptors retain their make and year associations before broadening',()=>{
 const selection:any={version:1,power:{from:1,to:160,models:[
  {make:'AUDI',model:'COMMON',years:[2020,2022]},
  {make:'TOYOTA',model:'COMMON',years:[2020,2022]},
  {make:'HONDA',model:'OTHER',years:[2021]},
 ],ids:[],ownerModels:[{make:'HONDA',model:'STEP WGN'},{make:'HONDA',model:'STEPWGN'}]}};
 const before=JSON.stringify(selection),sql=japanSourceSelectionSql(selection,'k');
 assert(sql.includes("model_name like '%COMMON%' and year in (2020,2022)"));
 assert(sql.includes("model_name like '%OTHER%' and year=2021"));
 for(const make of ['AUDI','TOYOTA','HONDA'])assert(sql.includes(`marka_name like '%${make}%'`));
 assert(sql.includes("model_name like '%STEP WGN%' or model_name like '%STEPWGN%'"));
 assert.equal(JSON.stringify(selection),before);
});

test('source power grammar preserves the normalization namespace and leaves the lower bound to local filtering',()=>{
 const selection={version:1 as const,power:{from:100,to:160,models:[],ids:[],ownerModels:[]}};
 const known=japanSourceSelectionSql(selection,'k');
 assert.match(known,/pw>=0 and pw<=160/);
 assert.doesNotMatch(known,/pw>=100|regexp|trim\(|pw[+*]|%&%/);
 assert.equal(japanSourceSelectionSql(selection,'u'),'(1=1)','U must preserve every malformed or absent wire value');
 const withBody={...selection,body:{models:[],ids:['body-only'],pickupCandidates:false}};
 const unknownBody=japanSourceSelectionSql(withBody,'u');
 assert.equal(unknownBody,"((1=1) and (cast(id as char character set utf8mb4) regexp _utf8mb4'^(body-only)$|[^A-Za-z0-9_-]'))");
 assert.doesNotMatch(unknownBody,/\bpw\b/);
});

test('exact-family source exclusion covers the complete existing make/model roster without suffix guesses',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('create table stats(marka_name text,model_name text)');
 const insert=db.prepare('insert into stats values (?,?)');
 for(const group of heavyVehicleFamilies)for(const model of group.models){insert.run(group.make,model);insert.run(group.make,model+' CUSTOM');}
 insert.run('TOYOTA','SIENTA');insert.run('HONDA','STEP WGN');
 const exclusion=japanSourceHeavyCandidateSql();
 assert.doesNotMatch(exclusion,/regexp|like/);
 const candidates=db.prepare(`select * from stats where ${exclusion}`).all();
 assert.equal(candidates.length,heavyVehicleFamilies.reduce((sum,group)=>sum+group.models.length,0)+2);
 assert(candidates.every(row=>String(row.model_name).endsWith(' CUSTOM')||['SIENTA','STEP WGN'].includes(String(row.model_name))));
});

test('a broad heavy-family suffix is only a source candidate and never becomes an admitted lot',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('create table stats(ID text,YEAR integer,AUCTION_TYPE integer,STATUS text,FINISH integer,MARKA_NAME text,MODEL_NAME text,AUCTION_DATE text,PW text)');
 const insert=db.prepare('insert into stats values (?,2023,2,\'Sold\',1000000,?,?,\'2026-11-28\',\'150\')');
 for(const [id,make,model] of [['exact','TOYOTA','COASTER'],['suffix','TOYOTA','COASTER PREMIUM'],['van','TOYOTA','SIENTA'],['owner','HONDA','STEP WGN']])insert.run(id,make,model);
 const selection={version:1 as const,power:{from:1,to:160,models:[],ids:[],ownerModels:[]}};
 const query=ajesQuery({table:'stats',sourceSelection:selection,sourcePhase:'k'});
 // Adapt numeric affinity and the exact text operand/ASCII-literal syntax;
 // this fixture is not evidence of AJ charset or server grammar acceptance.
 const sql=sqliteSelectionSql(query.sql);
 const candidates=db.prepare(sql).all();
 assert.deepEqual(candidates.map(row=>row.ID),['owner','suffix','van']);
 const admitted=candidates.map(row=>ajesLot(row,'stats',false)).filter(value=>value!==null);
 assert.deepEqual(admitted.map(value=>value.id),['owner','van']);
});

test('selection heavy scope stays distinct in cache while ordinary and drive predicates remain unchanged',()=>{
 const selection={version:1 as const,power:{from:1,to:160,models:[],ids:[],ownerModels:[]}};
 const coarse=japanSourceHeavyCandidateSql(),ordinary=japanHeavyVehicleSqlExclusion(),drive=heavyVehicleSqlExclusion(false,false,true);
 for(const phase of ['k','u'] as const){
  const sql=ajesQuery({table:'stats',sourceSelection:selection,sourcePhase:phase}).sql;
  assert(sql.includes(coarse));assert(!sql.includes(ordinary));assert(!sql.includes(drive));assert.doesNotMatch(sql,/regexp/);
  const cached=ajesSourceCacheSql(sql);assert(cached.includes(coarse));assert(!cached.includes(heavyVehicleSqlExclusion()),'coarse candidate rows cannot share the exact-family cache');
  const counted=ajesQuery({table:'stats',sourceSelection:selection,sourcePhase:phase,aggregate:'count'}).sql;
  assert(counted.includes(coarse));assert.doesNotMatch(counted,/regexp/);
 }
 assert(ajesQuery({table:'stats'}).sql.includes(ordinary));
 assert(ajesQuery({table:'stats',drive:'awd'}).sql.includes(drive));
});

for(const count of [25,50,100])test(`${count} model cohorts fit the shared SQL budget without losing a raw candidate`,t=>{
 const makes=['TOYOTA','HONDA','NISSAN','SUZUKI','MAZDA','SUBARU','MITSUBISHI','DAIHATSU','AUDI','BMW'];
 const models=Array.from({length:count},(_,i)=>({make:makes[i%makes.length],model:'MODEL '+Math.floor(i/makes.length),years:[2008+i%19]}));
 const selection={version:1 as const,power:{to:160,models,ids:[],ownerModels:[]}};
 const scope={table:'stats' as const,powerTo:160,sourceSelection:selection,sourcePhase:'k' as const};
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 const variants=[{}, {page:1000000,pageSize:48}, {sort:'auctionDateDesc,mileageDesc,totalRubDesc,year'},
  {aggregate:'count' as const}, {aggregate:'count' as const,countIdentity:true as const}];
 const emitted=variants.map(patch=>ajesQuery({...scope,...patch}).sql);
 for(const sql of emitted){
  assert(new URLSearchParams({sql}).toString().length<=6000,'one fixed reserve covers both LIST and COUNT');
  assert.equal(where(sql),where(emitted[0]),'page, sort and count projection must not choose a different candidate set');
  assert.doesNotMatch(sql,/regexp|trim\(|replace\(/i);
 }
 if(count===25)assert(where(emitted[0]).includes('marka_name like'),'make restriction is kept while it fits');
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('create table stats(id text,year integer,auction_type integer,status text,finish integer,marka_name text,model_name text,auction_date text,pw text,mileage integer)');
 const insert=db.prepare("insert into stats values(?,?,2,'Sold',1000000,?,?,'2026-11-28','400',1000)");
 models.forEach((row,i)=>insert.run('cohort-'+i,row.years[0],' '+row.make+' ', '\t'+row.model+'　'));
 const sql=sqliteSelectionSql(where(emitted[0]));
 const actual=db.prepare('select id from stats where '+sql+' order by id').all().map(row=>row.id);
 assert.deepEqual(actual,models.map((_,i)=>'cohort-'+i).sort());
});

test('tiny budgets broaden complete validated model sets, including Unicode code-point prefixes',t=>{
 const names=['𝟙XX','ＡＢ','АБ','A_B','1','.','A+B','X/Y'];
 const models=Array.from({length:40},(_,i)=>({make:'FIXTURE '+i,model:names[i%names.length]+i,years:[2023]}));
 const selection={version:1 as const,power:{to:160,models,ids:[],ownerModels:[]}};
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('create table stats(marka_name text,model_name text,year integer,pw text)');
 const insert=db.prepare("insert into stats values(?,?,2023,'400')");
 for(const row of models)insert.run(' '+row.make+' ', '\t'+row.model+'　');
 const compiled=[];
 for(const budget of [2000,800,350,0]){
  const sql=japanSourceSelectionSql(selection,'k',budget);compiled.push(sql);
  assert.doesNotMatch(sql,/regexp|trim\(|replace\(/i);
  assert(sql==='(1=1)'||new URLSearchParams({sql}).toString().length-4<=budget);
  const sqlite=sqliteSelectionSql(sql);
  assert.equal(db.prepare('select count(*) as total from stats where '+sqlite).get()!.total,models.length);
 }
 assert(compiled.some(sql=>sql.includes('model_name like')),'the test exercises a compressed pattern stage before broad fallback');
 assert.equal(compiled.at(-1),'(1=1)');
 assert.throws(()=>japanSourceSelectionSql({...selection,power:{...selection.power,models:[{make:'BAD',model:"x'",years:[2023]}]}},'k',0),/ajes_invalid_query/,'a small budget never bypasses descriptor validation');
});

for(const count of [100,500,1500])test(`${count} canonical cohorts retain all candidates within one LIST/COUNT URI budget`,t=>{
 const modelTokens=Array.from({length:count},(_,i)=>({token:'cohort'+String(i).padStart(4,'0')+'variant',years:[2008+i%19,2026]}));
 const selection={version:1 as const,power:{to:160,models:[],modelTokens,ids:[],ownerModels:[],ownerStepwgn:false},
  body:{models:[],modelTokens,ids:[],pickupCandidates:false}};
 const scope={table:'stats' as const,powerTo:160,sourceSelection:selection,sourcePhase:'k' as const};
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 const emitted=[{}, {page:1000000,pageSize:48}, {sort:'auctionDateDesc,mileageDesc,totalRubDesc,year'},
  {aggregate:'count' as const}, {aggregate:'count' as const,countIdentity:true as const}].map(patch=>ajesQuery({...scope,...patch}).sql);
 for(const sql of emitted){
  assert(new URLSearchParams({sql}).toString().length<=6000);
  assert.equal(where(sql),where(emitted[0]),'sort, offset and COUNT retain the exact same candidate predicate');
  assert.doesNotMatch(sql,/1=1|model_name like '%|\b(?:trim|replace|lower|upper)\(/i);
 }
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.function('regexp',(pattern:any,value:any)=>value==null?null:Number(new RegExp(pattern,'iu').test(String(value))));
 db.exec('create table stats(id text,year integer,auction_type integer,status text,finish integer,marka_name text,model_name text,auction_date text,pw text,mileage integer)');
 const insert=db.prepare("insert into stats values(?,?,2,'Sold',1000000,'TOYOTA',?,'2026-11-28','400',1000)");
 modelTokens.forEach((row,i)=>insert.run('cohort-'+i,row.years[0],row.token.toUpperCase().split('').join(' ')));
 insert.run('unrelated-K-S',2023,'K SUV S');
 const predicate=sqliteSelectionSql(where(emitted[0]));
 const actual=db.prepare('select id from stats where '+predicate+' order by id').all().map(row=>row.id);
 assert.deepEqual(actual,modelTokens.map((_,i)=>'cohort-'+i).sort());
});

test('canonical compiler uses full token subsequences only when exact separators exceed the budget',t=>{
 const modelTokens=Array.from({length:40},(_,i)=>({token:'model'+String(i).padStart(2,'0')+'longvariant',years:[2023]}));
 const selection={version:1 as const,power:{to:160,models:[],modelTokens,ids:[],ownerModels:[],ownerStepwgn:false}};
 const exact=japanSourceSelectionSql(selection,'k');
 assert(exact.includes('[^A-Za-z0-9]*'));assert.doesNotMatch(exact,/\.\*/);
 const exactBytes=new URLSearchParams({sql:exact}).toString().length-4;
 const compact=japanSourceSelectionSql(selection,'k',exactBytes-1);
 assert.doesNotMatch(compact,/\.\*/,'subsequence gaps must not overlap their following character');
 assert.doesNotMatch(compact,/1=1/);assert(new URLSearchParams({sql:compact}).toString().length-4<exactBytes);
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.function('regexp',(pattern:any,value:any)=>Number(new RegExp(pattern).test(String(value))));
 db.exec('create table stats(model_name text,year integer,pw text)');
 const insert=db.prepare("insert into stats values(?,2023,'400')");
 modelTokens.forEach(row=>insert.run(row.token.toUpperCase().split('').join('-')));
 for(const sql of [exact,compact]){
  const predicate=sqliteSelectionSql(sql);
  assert.equal(db.prepare('select count(*) as total from stats where '+predicate).get()!.total,modelTokens.length);
 }
 assert.throws(()=>japanSourceSelectionSql(selection,'k',0),/ajes_source_selection_too_large/,'an unrepresentable local set never becomes an unrestricted scoped query');
 const mixed={...selection,power:{...selection.power,models:[{make:'TOYOTA',model:'RAV4',years:[2020]}],modelTokens:[{token:'rav4',years:[2020]}]}};
 for(const budget of [100,30])assert.throws(()=>japanSourceSelectionSql(mixed,'k',budget),/ajes_source_selection_too_large/,'legacy mode7 cannot turn a mixed normalized descriptor into TRUE');
});

test('anchored broad cohorts preserve subsequences through branches, prefix terminals and case modes',()=>{
 const sets=[['ab','ac'],['a','ab','ac','bx','by'],['abx','acy'],['aaab','aba','abc','bac'],['1a','1b','a1','b1']];
 const alphabet=['a','b','c','x','1','-'],words=[''];let layer=[''];
 for(let length=1;length<=5;length++){layer=layer.flatMap(prefix=>alphabet.map(character=>prefix+character));words.push(...layer);}
 const contains=(word:string,token:string)=>{let next=0;for(const character of word.toLowerCase())if(character===token[next])next++;return next===token.length;};
 for(const tokens of sets){
  const selection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:tokens.map(token=>({token,years:[2023]}))}};
  const exact=japanSourceSelectionSql(selection,'k'),budget=new URLSearchParams({sql:exact}).toString().length-5;
  const compact=japanSourceSelectionSql(selection,'k',budget),pattern=/cast\(model_name as char character set utf8mb4\) regexp _utf8mb4'([^']*)'/.exec(compact)![1];
  assert.doesNotMatch(pattern,/\.\*/);assert(pattern.startsWith('^('));
  assert(new URLSearchParams({sql:compact}).toString().length-4<=budget);
  for(const flags of ['','i','iu']){
   const matcher=new RegExp(pattern,flags);
   for(const word of words){const expected=tokens.some(token=>contains(word,token));
    assert.equal(matcher.test(word),expected,JSON.stringify({tokens,flags,word}));
    assert.equal(matcher.test(word.toUpperCase()),expected,JSON.stringify({tokens,flags,word:word.toUpperCase()}));
   }
  }
 }
 // An early B whose X tail fails must not hide the later successful C/Y path.
 const branching={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:['abx','acy'].map(token=>({token,years:[2023]}))}};
 const exact=japanSourceSelectionSql(branching,'k'),sql=japanSourceSelectionSql(branching,'k',new URLSearchParams({sql:exact}).toString().length-5);
 const matcher=new RegExp(/cast\(model_name as char character set utf8mb4\) regexp _utf8mb4'([^']*)'/.exec(sql)![1]);
 assert(matcher.test('abcy'));assert(matcher.test('ABACY'));assert(!matcher.test('abc'));
});

test('broad matching keeps normalization anomalies and bounded failed repeated-character paths',()=>{
 const selection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:[{token:'aaaaaaaaaab',years:[2023]}]}};
 // Preserve this fixture's former 450-byte pattern budget plus the exact
 // 48-byte argument typing overhead; the production URI ceiling stays 6000.
 const budget=450+48;
 const sql=japanSourceSelectionSql(selection,'k',budget),pattern=/cast\(model_name as char character set utf8mb4\) regexp _utf8mb4'([^']*)'/.exec(sql)![1];
 // The former overlapping expression times out on ICU for this synthetic
 // token and short nonmatching runs. Reject that form before exercising it.
 assert.doesNotMatch(pattern,/\.\*/);assert(pattern.startsWith('^('));
 assert(new URLSearchParams({sql}).toString().length-4<=budget);
 for(const flags of ['','i','iu']){
  const matcher=new RegExp(pattern,flags);
  for(const length of [20,40,80,10000]){
   assert(!matcher.test('A'.repeat(length)));
   assert(matcher.test('A'.repeat(length)+'B'));
  }
  for(const value of ['unrelated\nname','&irrelevant;','Ａ'])assert(matcher.test(value),'existing anomaly '+value);
 }
 for(const [token,value] of [['akb','AKB'],['asb','AſB']]){
  const unicode={...selection,power:{...selection.power,modelTokens:[{token,years:[2023]}]}};
  const exact=japanSourceSelectionSql(unicode,'k'),compact=japanSourceSelectionSql(unicode,'k',new URLSearchParams({sql:exact}).toString().length-5);
  const pattern=/cast\(model_name as char character set utf8mb4\) regexp _utf8mb4'([^']*)'/.exec(compact)![1];
  for(const flags of ['','i','iu'])assert(new RegExp(pattern,flags).test(value),'same-engine folded class '+flags);
 }
 assert.throws(()=>japanSourceSelectionSql(selection,'k',200),/ajes_source_selection_too_large/,
  'a larger safe expression retains the fixed budget and explicit fallback, never an unrestricted query');
});

test('exact normalized token expression retains its prior wire bytes',()=>{
 const selection={version:1 as const,power:{to:160,models:[],ids:[],ownerModels:[],modelTokens:['a','ab','ac','bx','by'].map(token=>({token,years:[2023]}))}};
 const pattern=/cast\(model_name as char character set utf8mb4\) regexp _utf8mb4'([^']*)'/.exec(japanSourceSelectionSql(selection,'k'))![1];
 assert.equal(pattern,'^[^A-Za-z0-9]*(([Aa][^A-Za-z0-9]*([BCbc])?|[Bb][^A-Za-z0-9]*[XYxy]))[^A-Za-z0-9]*$|[^ -~]|&');
});

test('canonical descriptor validates every cohort and preserves unknown body coverage',()=>{
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 const body={models:[...power.models],ids:[],pickupCandidates:false,complete:false,unresolved:['body_source_schema_unobserved']};
 const result=resolveJapanLocalSourceSelection({power,body});assert(result.selection);assert.equal(result.complete,false);
 assert.deepEqual(result.selection.power!.modelTokens,[{token:'a4',years:[2020]}]);
 assert.deepEqual(result.selection.body!.modelTokens,[{token:'a4',years:[2020]}]);
 for(const invalid of [{token:"a'4",years:[2020]},{token:'A4',years:[2020]},{token:'a4',years:[]},{token:'a4',years:[2007]},
  {token:'a4',years:[2020],sql:'1=1'}]){
  assert.throws(()=>japanSourceSelectionSql({...result.selection,power:{...result.selection.power!,modelTokens:[invalid] as any}},'k'),/ajes_invalid_query/);
 }
 const broken=resolveJapanLocalSourceSelection({power:{...power,models:[{...power.models[0],modelKey:'audi:A4'}]}});
 assert.equal(broken.selection,null);assert.equal(broken.complete,false);
});

for(const flags of ['','i','iu'])test(`explicit text REGEXP candidates preserve binary, numeric, Unicode and null inputs /${flags||'case-sensitive'}`,t=>{
 // A strict local REGEXP callback rejects non-text arguments. BLOB columns
 // and a synthetic binary-default literal model exercise both text contracts,
 // not AJ's actual schema, connection charset or regular-expression engine.
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.function('regexp',(pattern:any,value:any)=>{
  if(value===null)return null;
  assert.equal(typeof pattern,'string','offline REGEXP requires a text pattern');
  assert.equal(typeof value,'string','offline REGEXP requires a text operand');
  return Number(new RegExp(pattern,flags).test(value));
 });
 db.exec('create table stats(label text,id,model_name,year integer,pw text)');
 const rows:Array<[string,string|number|Buffer|null,string|Buffer|null]>=[
  ['manual-text','manual-K','UNRELATED'],
  ['manual-binary',Buffer.from('manual-K'),'UNRELATED'],
  ['manual-normalized',Buffer.from('ｍａｎｕａｌ-K'),'UNRELATED'],
  ['manual-number',123,'UNRELATED'],
  ['model-text','model-text','A-4'],
  ['model-binary','model-binary',Buffer.from('Ａ４')],
  ['model-unicode','model-unicode',Buffer.from('東京')],
  ['owner-binary','owner-binary',Buffer.from('STEP WGN')],
  ['null-id',null,Buffer.from('A4')],
  ['null-model',Buffer.from('manual-K'),null],
  ['null-both',null,null],
  ['empty','',''],
  ['unrelated','unrelated-K','K SUV S'],
 ];
 const insert=db.prepare("insert into stats values(?,?,?,2023,'400')");
 for(const row of rows)insert.run(...row);
 const selection={version:1 as const,power:{to:160,models:[],ids:['manual-K','123'],ownerModels:[],ownerStepwgn:true,
  modelTokens:[{token:'a4',years:[2023]},{token:'東京',years:[2023]}]}};
 const known=japanSourceSelectionSql(selection,'k');
 // Only an unintroduced literal is binary in this deliberately strict model.
 const binaryDefault=known.replace(/ regexp '([^']*)'/g," regexp cast('$1' as blob)");
 const actual=db.prepare('select label from stats where '+sqliteSelectionSql(binaryDefault)+' order by label').all().map(row=>row.label);
 assert.deepEqual(actual,rows.slice(0,10).map(row=>row[0]).sort());
 assert.equal(db.prepare('select cast(null as text) regexp ? as matched').get('a')!.matched,null);
 const unknown=japanSourceSelectionSql(selection,'u');
 assert.equal(unknown,'(1=1)','unknown traversal retains all raw candidates for the actual local classifier');
 assert.equal(db.prepare('select count(*) as total from stats where '+unknown).get()!.total,rows.length);
});

test('explicit text operand budget is charged before mode selection and shared by LIST COUNT page and sort',()=>{
 const selection={version:1 as const,power:{to:160,models:[],ids:['manual'],ownerModels:[],modelTokens:[],ownerStepwgn:false}};
 const sql=japanSourceSelectionSql(selection,'k'),operand='cast(id as char character set utf8mb4)';
 assert(sql.includes(operand));assert(sql.includes("regexp _utf8mb4'"));
 const wireBytes=new URLSearchParams({sql}).toString().length-4;
 const withoutTextTypes=sql.replace(operand,'id').replace(" regexp _utf8mb4'"," regexp '");
 assert.equal(wireBytes-(new URLSearchParams({sql:withoutTextTypes}).toString().length-4),48);
 assert.equal(japanSourceSelectionSql(selection,'k',wireBytes),sql);
 assert.throws(()=>japanSourceSelectionSql(selection,'k',wireBytes-1),/ajes_source_selection_too_large/,
  'a normalized descriptor cannot ignore cast overhead or broaden into unrestricted TRUE');
 const modelTokens=Array.from({length:100},(_,i)=>({token:'cohort'+String(i).padStart(4,'0')+'variant',years:[2008+i%19,2026]}));
 const complete={version:1 as const,power:{...selection.power,modelTokens,ownerStepwgn:true},
  body:{models:[],modelTokens,ids:['manual-body'],pickupCandidates:false}};
 const scope={table:'stats' as const,powerTo:160,sourceSelection:complete,sourcePhase:'k' as const};
 const where=(value:string)=>value.split(' where ')[1].split(' order by ')[0];
 const emitted=[{}, {page:1000000,pageSize:48}, {sort:'auctionDateDesc,mileageDesc,totalRubDesc,year'},
  {aggregate:'count' as const}, {aggregate:'count' as const,countIdentity:true as const}].map(patch=>ajesQuery({...scope,...patch}).sql);
 for(const value of emitted){
  assert(new URLSearchParams({sql:value}).toString().length<=6000);
  assert.equal(where(value),where(emitted[0]));
  const explicit=[...value.matchAll(/cast\((id|model_name) as char character set utf8mb4\) regexp _utf8mb4'([^']*)'/g)];
  assert(explicit.some(match=>match[1]==='id'));assert(explicit.some(match=>match[1]==='model_name'));
  assert.equal(explicit.length,(value.match(/\bregexp\b/g)||[]).length,'both arguments of every internal REGEXP are explicitly text');
  for(const match of explicit)assert.match(match[2],/^[\x20-\x7e]*$/,'an introducer labels the unchanged ASCII pattern without transcoding');
  assert.doesNotMatch(value,/\b(?:id|model_name) regexp|\bcast\(pw\b|char\s*\(/i);
 }
});
